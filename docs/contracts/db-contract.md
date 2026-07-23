# DB Contract — Physics Lectures Platform

Source of truth for the data layer. Backend and UI consume **this file verbatim**. Column
names, types, nullability, defaults, and function signatures are literal — a one-character
disagreement is a bug. Owned by `database-architect`; do not alter the schema from another lane.

- Migrations: `supabase/migrations/0001_schema.sql`, `0002_rls.sql`, `0003_functions.sql`, `0004_storage.sql`
- Verification: `supabase/tests/verify.sql` (**reviewed, unexecuted** — no Supabase project yet)
- Postgres/Supabase (PG15). All timestamps are `timestamptz`. All ids are `uuid`.
- **Connections:** app traffic goes through the Supabase **pooler in transaction mode**;
  direct connection is for migrations only. In transaction-pooling mode disable prepared
  statements on any custom Postgres client (`prepare: false`). The `supabase-js` client is fine.

---

## Enumerations (text + CHECK, not native enums)

| Column | Allowed values |
|---|---|
| `profiles.role` | `student`, `admin` |
| `months` — n/a | |
| `month_access_requests.status` | `pending`, `approved`, `rejected` |
| `notifications.type` | `lecture_published`, `request_approved`, `request_rejected` |

---

## Table: `profiles` (extends `auth.users`, 1:1)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | — | PK, FK → `auth.users(id)` **on delete cascade** |
| `full_name` | text | no | — | from signup metadata; falls back to email if absent |
| `email` | text | no | — | denormalized from `auth.users.email` (admin views + PDF watermark) |
| `role` | text | no | `'student'` | CHECK in (`student`,`admin`) |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | trigger-maintained |

- **Auto-provisioned**: a `handle_new_user()` trigger on `auth.users` INSERT creates the row.
  `role` is hard-coded `'student'` — no signup path can create an admin.
- **RLS**: SELECT own (`id = auth.uid()`) OR admin-all. UPDATE own row **only `full_name` and
  `email`** (column-level grant; `role`/`id`/timestamps are not client-writable). No client
  INSERT or DELETE.
- **Admin bootstrap (manual, service role):**
  `update public.profiles set role='admin' where email='father@example.com';`

## Table: `months`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `year` | int | no | — | |
| `month_number` | int | no | — | CHECK between 1 and 12 |
| `display_name` | text | no | — | e.g. `سبتمبر 2026` |
| `is_open_for_requests` | boolean | no | `true` | |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | trigger-maintained |

- **Unique**: `(year, month_number)`.
- **RLS**: SELECT any authenticated user. INSERT/UPDATE/DELETE admin only.

## Table: `lectures`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `month_id` | uuid | no | — | FK → `months(id)` **on delete cascade** |
| `title` | text | no | — | |
| `sequence_number` | int | no | — | order within the month |
| `bunny_video_id` | text | **yes** | — | attached after the direct-to-Bunny upload; null = not yet playable |
| `published_at` | timestamptz | **yes** | — | **null = draft, invisible to students** |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | trigger-maintained |

- **Unique**: `(month_id, sequence_number)` (also serves as the `month_id` FK index).
- **RLS SELECT**: admin, **OR** (`published_at is not null` **AND** the caller has an
  `approved` `month_access_requests` row for this `month_id`). INSERT/UPDATE/DELETE admin only.
- **Phase-2 room**: a transcript/summary column will be `ALTER`-added later. It does **not**
  exist now. Do not reference it.

## Table: `lecture_pdfs` (many per lecture)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `lecture_id` | uuid | no | — | FK → `lectures(id)` **on delete cascade** |
| `storage_path` | text | no | — | **unique**; path inside the private `lecture-pdfs` bucket |
| `file_name` | text | no | — | display name |
| `sort_order` | int | no | `0` | |
| `created_at` | timestamptz | no | `now()` | |

- **RLS**: SELECT mirrors `lectures` visibility (joined via `lecture_id`). INSERT/UPDATE/DELETE
  admin only. Governs the **row metadata only** — the PDF bytes are in a private bucket with no
  client access (see Storage).

## Table: `month_access_requests` (core workflow)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `student_id` | uuid | no | — | FK → `profiles(id)` **on delete cascade** |
| `month_id` | uuid | no | — | FK → `months(id)` **on delete cascade** |
| `status` | text | no | `'pending'` | CHECK in (`pending`,`approved`,`rejected`) |
| `requested_at` | timestamptz | no | `now()` | |
| `decided_at` | timestamptz | **yes** | — | null until decided |
| `decided_by` | uuid | **yes** | — | FK → `profiles(id)` **on delete set null** |
| `admin_note` | text | **yes** | — | optional decision note |
| `created_at` | timestamptz | no | `now()` | |

- **Partial unique index** `uq_mar_live_request` on `(student_id, month_id)`
  **WHERE status in ('pending','approved')** — at most one live request per student per month;
  a rejected request is excluded, so re-requesting after a rejection is allowed. A duplicate
  live insert raises `23505` (unique_violation).
- **RLS**: SELECT own (`student_id = auth.uid()`) OR admin-all. INSERT own only, and the
  `with check` forbids any `status` other than `pending`. **No client UPDATE/DELETE** —
  decisions go through the RPC below.

## Table: `notifications`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `student_id` | uuid | no | — | FK → `profiles(id)` **on delete cascade** |
| `type` | text | no | — | CHECK in (`lecture_published`,`request_approved`,`request_rejected`) |
| `lecture_id` | uuid | **yes** | — | FK → `lectures(id)` **on delete cascade** |
| `month_id` | uuid | **yes** | — | FK → `months(id)` **on delete cascade** |
| `title` | text | no | — | |
| `body` | text | **yes** | — | optional |
| `is_read` | boolean | no | `false` | |
| `created_at` | timestamptz | no | `now()` | |

- **RLS**: SELECT own. UPDATE own **only `is_read`** (column-level grant). **No client INSERT**
  — rows are written server-side with the **service role** only (lecture-publish + decision
  notifications). No client DELETE.

---

## RPC: `decide_month_access_request`

```
public.decide_month_access_request(request_id uuid, new_status text)
  returns public.month_access_requests   -- the whole request row, or NULL
```

- Call via `supabase.rpc('decide_month_access_request', { request_id, new_status })`.
  **Argument names bind by name — spell them exactly** `request_id`, `new_status`.
- Behavior: `update … set status=new_status, decided_at=now(), decided_by=auth.uid()
  where id=request_id and status='pending' returning *`.
- **Returns the updated row on success; returns `NULL` (`data === null`) when the request was
  not `pending`** (already decided or nonexistent) → **backend maps NULL to HTTP 409**.
- Guards (both raise, do not return): caller must be admin → else Postgres error
  `42501` (insufficient_privilege); `new_status` must be `approved`|`rejected` → else `22023`
  (invalid_parameter_value). Map these to 403 and 400 respectively.
- SECURITY DEFINER; execute granted to `authenticated`.

## Helper: `is_admin()`

```
public.is_admin() returns boolean   -- true iff auth.uid() has role='admin'
```

SECURITY DEFINER (reads `profiles` without recursing into its own RLS). Used inside policies and
the RPC. Backend generally does not call it directly — rely on RLS and the RPC.

## Trigger: `handle_new_user()`

Fires `after insert on auth.users`. Inserts `public.profiles (id, full_name, email, role)` with
`full_name = coalesce(raw_user_meta_data->>'full_name', email)`, `email = new.email`, and
`role = 'student'` (hard-coded). **Backend must pass `full_name` in signup `options.data`** so
the watermark/admin views have a real name. `email` is a denormalized copy — if a user changes
their auth email, the backend must also update `profiles.email` (not auto-synced).

## Storage bucket: `lecture-pdfs`

- **Private** bucket, id/name exactly `lecture-pdfs`, `public = false`.
- **Zero client-facing storage policies** — with storage RLS on and no policy, anon/authenticated
  cannot read or write it. **All PDF reads (watermarked, streamed) and writes (admin upload) go
  through backend API routes using the service-role key.** Never expose a direct/permanent PDF
  URL to the client; never make this bucket public; never add a client storage policy.

---

## Indexes (already created — informational for query planning)

| Table | Index | Purpose |
|---|---|---|
| `lectures` | `unique(month_id, sequence_number)` | FK `month_id` + ordering |
| `lecture_pdfs` | `idx_lecture_pdfs_lecture_id` | FK + RLS join |
| `month_access_requests` | `uq_mar_live_request (student_id, month_id) WHERE live` | dedup + approved-access probe |
| `month_access_requests` | `idx_mar_student_month_status (student_id, month_id, status)` | RLS own-rows + lectures visibility check |
| `month_access_requests` | `idx_mar_month_id` | FK cascade from months |
| `month_access_requests` | `idx_mar_decided_by` | FK set-null |
| `month_access_requests` | `idx_mar_status_requested_at (status, requested_at desc)` | admin pending queue |
| `notifications` | `idx_notifications_student_created (student_id, created_at desc)` | RLS own-rows + list |
| `notifications` | `idx_notifications_lecture_id`, `idx_notifications_month_id` | FK cascades |

---

## Assumptions made (flag if wrong)

1. **`lectures.bunny_video_id` is nullable.** A lecture row is created before the direct-to-Bunny
   upload finishes; the id is attached at/before publish. A lecture is student-visible only when
   `published_at is not null`, so a null video id is never exposed to students. (Spec left this to
   the DB to decide.)
2. **Role escalation is closed via column-level grants**, not only RLS: `authenticated` may
   UPDATE only `profiles(full_name, email)` and `notifications(is_read)`. RLS cannot restrict
   which columns an UPDATE touches, and the spec requires "no signup path can grant admin" and
   "update is_read only" — grants enforce both. This is a hardening of the spec's intent, not a
   deviation from its column set.
3. **`months.year` has no range CHECK** (only `month_number` 1–12 was specified). Add one if the
   product wants to bound years.
4. **`profiles.email` is not auto-synced** from `auth.users` after signup; the backend owns
   keeping it current on email change.
