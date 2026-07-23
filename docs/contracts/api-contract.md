# API Contract — Physics Lectures Platform

The literal server↔client contract. The UI wires against **this file verbatim** — every field
name, type, casing, and status code below is copy-pasteable and matches the route code in
`src/app/api/**`. A one-character drift here is the #1 cross-layer bug, so read casing carefully.

Owned by `backend-architect`. Data-layer truth is `docs/contracts/db-contract.md`; where a row
shape appears here it mirrors that file.

---

## 0. Conventions that apply to EVERY route

**Casing — read this first.** There are two casing worlds and they do not mix:

- **Database row fields are `snake_case`.** `student_id`, `month_id`, `is_read`, `storage_path`,
  `file_name`, `sort_order`, `bunny_video_id`, `month_number`, `display_name`,
  `is_open_for_requests`, `admin_note`, `sequence_number`, `published_at`, `requested_at`,
  `decided_at`, `decided_by`, `created_at`, `updated_at`. Request bodies that set DB columns use
  `snake_case` too (e.g. you POST `month_number`, not `monthNumber`).
- **Provider / computed payloads are `camelCase`.** The video endpoints only:
  `lectureId`, `videoId`, `tusEndpoint`, `tusHeaders`, `libraryId`, `expiresAt`, `provider`,
  `kind`, `url`. The publish response's `dispatch` object uses `notified` / `emailed`.

If you are unsure, the rule is: **anything that is a database column is snake_case; the Bunny
upload ticket, the playback token, and the notify counters are camelCase.**

**Error shape — locked, every endpoint, every failure:**

```json
{ "error": "human-readable safe message", "code": "STABLE_MACHINE_TOKEN" }
```

`error` is a safe Arabic-or-English string you may show; `code` is a stable token the UI switches
on. `code` is present on every deliberate error below. Never parse `error` text — switch on `code`.

**Auth (applies unless a route says "public" — none here are public):**

- Every route requires a valid Supabase session cookie. Missing/invalid session →
  `401 { error, code: "UNAUTHENTICATED" }`.
- A rare edge: authenticated in `auth.users` but no `profiles` row →
  `401 { error, code: "NO_PROFILE" }`.
- Routes marked **(admin)** additionally require `role='admin'`; a logged-in non-admin →
  `403 { error, code: "ADMIN_ONLY" }`.
- Identity (`student_id`, admin-ness) is **always** derived from the verified session, never from
  the body. Do not send a user id in any request; it would be ignored.

**Universal errors** omitted from each route's table to avoid repetition:

| Status | code | When |
|---|---|---|
| 400 | `INVALID_PARAM` | a `[...]` route/UUID param is not a valid UUID |
| 400 | `VALIDATION` | request body/query failed schema validation (message names the field) |
| 401 | `UNAUTHENTICATED` | no valid session |
| 401 | `NO_PROFILE` | session valid but profile row missing |
| 403 | `ADMIN_ONLY` | admin route called by a non-admin |
| 500 | `INTERNAL` | unexpected server error (detail is logged, never returned) |

**Pagination (list routes):** query `limit` (int 1–100, default 20) and `offset` (int ≥0,
default 0), both coerced from strings. Out-of-range → `400 VALIDATION`.

---

## Row shapes referenced below

These are returned verbatim (snake_case) wherever a route says it returns one.

```ts
MonthRow = {
  id: string; year: number; month_number: number;      // 1..12
  display_name: string; is_open_for_requests: boolean;
  created_at: string; updated_at: string;               // ISO timestamptz
}

LectureRow = {
  id: string; month_id: string; title: string; sequence_number: number;
  bunny_video_id: string | null;                        // null => video not attached yet
  published_at: string | null;                          // null => draft, invisible to students
  created_at: string; updated_at: string;
}

LecturePdfRow = {
  id: string; lecture_id: string; storage_path: string;
  file_name: string; sort_order: number; created_at: string;
}

MonthAccessRequestRow = {
  id: string; student_id: string; month_id: string;
  status: "pending" | "approved" | "rejected";
  requested_at: string; decided_at: string | null;
  decided_by: string | null; admin_note: string | null; created_at: string;
}

NotificationRow = {
  id: string; student_id: string;
  type: "lecture_published" | "request_approved" | "request_rejected";
  lecture_id: string | null; month_id: string | null;
  title: string; body: string | null; is_read: boolean; created_at: string;
}
```

---

# STUDENT ROUTES

## 1. Request access to a month

`POST /api/months/{monthId}/access-requests` — **(student)**

Creates one `pending` access request for the signed-in student. `student_id` comes from the
session; the body is ignored entirely.

- **Path param:** `monthId` — UUID of the month.
- **Body:** none.
- **Success `201`:** a `MonthAccessRequestRow` (`status` will be `"pending"`).

| Status | code | When |
|---|---|---|
| 404 | `MONTH_NOT_FOUND` | no month with that id |
| 403 | `MONTH_CLOSED` | month exists but `is_open_for_requests = false` |
| 409 | `ALREADY_REQUESTED` | a live (`pending` or `approved`) request already exists for this student+month |
| 400 | `MONTH_LOOKUP_FAILED` / `REQUEST_FAILED` | unexpected DB failure verifying/inserting |

> Race note: `ALREADY_REQUESTED` is enforced by a partial-unique index, not a pre-check — two
> simultaneous double-taps cannot create two live requests; the second gets `409`.

---

## 2. Mark a notification read / unread

`PATCH /api/notifications/{id}` — **(student)**

Own row only. Only `is_read` is writable; any other field is rejected by validation.

- **Path param:** `id` — UUID of the notification.
- **Body:** `{ "is_read": boolean }` (required).
- **Success `200`:** the updated `NotificationRow`.

| Status | code | When |
|---|---|---|
| 404 | `NOT_FOUND` | notification does not exist **or** belongs to another student (same answer, no leak) |
| 400 | `UPDATE_FAILED` | unexpected DB failure |

---

## 3. Get a short-lived video playback token

`GET /api/lectures/{id}/video-token` — **(student; admin also allowed)**

Mints a **short-lived** playback URL. Runs with the service role, so it re-checks entitlement
itself: a student with no `approved` request for the lecture's month gets `404` and **no token**.
No permanent link is ever returned.

- **Path param:** `id` — UUID of the lecture.
- **Body:** none.
- **Success `200`** (note: **camelCase**):

```json
{
  "lectureId": "uuid",
  "title": "عنوان المحاضرة",
  "provider": "mock" | "bunny",
  "kind": "mp4" | "iframe",
  "url": "https://…short-lived…",
  "expiresAt": "2026-07-21T12:00:00.000Z" | null
}
```

`kind: "mp4"` → render a plain `<video src=url>`. `kind: "iframe"` → embed `url` in an `<iframe>`.
`expiresAt` is `null` in mock mode (the mock URL does not expire).

| Status | code | When |
|---|---|---|
| 404 | `NOT_FOUND` | lecture missing, unpublished, or the student has no approved access — **indistinguishable on purpose** |
| 409 | `VIDEO_NOT_READY` | entitled, but `bunny_video_id` is still null (upload not finished) |

---

## 4. View a PDF (watermarked, inline, no download)

`GET /api/lectures/{id}/pdfs/{pdfId}/view` — **(student; admin also allowed)**

The most sensitive route. Reads private bytes with the service role, re-checks entitlement, and
**stamps a per-request watermark carrying THIS caller's own `full_name` + `email`** on every page.
Streams inline with `no-store`; there is no download affordance and no permanent URL. A leaked
file always points back to the account that opened it.

- **Path params:** `id` (lecture UUID), `pdfId` (pdf UUID). The pdf must belong to that exact
  lecture, or it is `404` — this blocks `/lectures/{mine}/pdfs/{someone-elses}/view`.
- **Body:** none.
- **Success `200`:** **raw PDF bytes**, not JSON. Headers: `Content-Type: application/pdf`,
  `Content-Disposition: inline`, `Cache-Control: no-store, private`, `X-Content-Type-Options:
  nosniff`. Point the embedded viewer's `src` straight at this URL.

| Status | code | When |
|---|---|---|
| 404 | `NOT_FOUND` | lecture not viewable, pdf not found, pdf not in this lecture, or bytes missing — all collapse to 404, **zero bytes leaked** |

> On any authorization failure this route returns the 404 error JSON, never a partial/unwatermarked
> file. Success is the only path that emits PDF bytes, and only after the watermark is applied.

---

# ADMIN ROUTES

## 5. List access requests (approval queue)

`GET /api/admin/access-requests?status=&limit=&offset=` — **(admin)**

One query with the student profile and month embedded (no N+1).

- **Query:** `status?` one of `pending` | `approved` | `rejected` (omit = all); `limit`, `offset`
  (see pagination).
- **Success `200`:**

```json
{
  "items": [
    {
      "id": "uuid", "student_id": "uuid", "month_id": "uuid",
      "status": "pending", "requested_at": "…", "decided_at": null,
      "decided_by": null, "admin_note": null, "created_at": "…",
      "student": { "id": "uuid", "full_name": "…", "email": "…" },
      "month":   { "id": "uuid", "display_name": "…", "year": 2026, "month_number": 9 }
    }
  ],
  "limit": 20,
  "offset": 0
}
```

`items` is ordered by `requested_at` descending. `student` and `month` are embedded objects
(never null for a valid row). `items` is `[]` when none match.

| Status | code | When |
|---|---|---|
| 400 | `LIST_FAILED` | unexpected DB failure |

---

## 6. Decide an access request (approve / reject)

`POST /api/admin/access-requests/{id}/decide` — **(admin)**

The single atomic decision path. Calls the `decide_month_access_request` RPC whose
`status = 'pending'` guard makes concurrent clicks safe. On success, notifies the student in-app +
email best-effort (a mail failure never rolls back the committed decision).

- **Path param:** `id` — UUID of the **request** (not the month).
- **Body:** `{ "action": "approve" | "reject" }` (required; exactly those two strings).
- **Success `200`:** the updated `MonthAccessRequestRow` (`status` now `approved`/`rejected`,
  `decided_at` and `decided_by` set).

| Status | code | When |
|---|---|---|
| **409** | **`ALREADY_DECIDED`** | **the request was not `pending` — already decided or nonexistent (RPC returned NULL). This is the key invariant: a second click loses.** |
| 400 | `VALIDATION` | `action` is anything other than `"approve"`/`"reject"` |
| 400 | `INVALID_STATUS` | RPC rejected the derived status (defensive; maps SQLSTATE 22023) |
| 403 | `ADMIN_ONLY` | non-admin (guard both at the route and inside the RPC via SQLSTATE 42501) |
| 400 | `DECIDE_FAILED` | unexpected RPC failure |

> **Invariant to build against:** approve/reject is idempotent-safe. First call → `200` + updated
> row; any subsequent call on the same request → `409 ALREADY_DECIDED`. Non-admin → `403`; bad
> `action` → `400`.

---

## 7. Create a month

`POST /api/admin/months` — **(admin)**

- **Body:**

```json
{
  "year": 2026,                     // int 2000..2100, required
  "month_number": 9,                // int 1..12, required
  "display_name": "سبتمبر 2026",    // 1..120 chars, required
  "is_open_for_requests": true      // boolean, optional (DB default true)
}
```

- **Success `201`:** the created `MonthRow`.

| Status | code | When |
|---|---|---|
| 409 | `MONTH_EXISTS` | a month with this `(year, month_number)` already exists |
| 400 | `CREATE_FAILED` | unexpected DB failure |

---

## 8. Edit / delete a month

`PATCH /api/admin/months/{id}` — **(admin)**

- **Path param:** `id` — month UUID.
- **Body:** at least one of `display_name?` (1..120), `is_open_for_requests?` (bool),
  `year?` (2000..2100), `month_number?` (1..12). Empty body → `400 VALIDATION`.
- **Success `200`:** the updated `MonthRow`.

| Status | code | When |
|---|---|---|
| 404 | `MONTH_NOT_FOUND` | no such month |
| 409 | `MONTH_EXISTS` | the new `(year, month_number)` collides with another month |
| 400 | `UPDATE_FAILED` | unexpected DB failure |

`DELETE /api/admin/months/{id}` — **(admin)**

Cascades to the month's lectures, lecture_pdfs, access requests, and notifications (FK on delete
cascade).

- **Path param:** `id` — month UUID.
- **Body:** none.
- **Success `200`:** `{ "id": "uuid", "deleted": true }`.

| Status | code | When |
|---|---|---|
| 404 | `MONTH_NOT_FOUND` | no such month |
| 400 | `DELETE_FAILED` | unexpected DB failure |

> Known limitation: deleting a month orphans that month's PDF **bytes** in the private bucket (the
> bytes have no FK). Acceptable at this scale. Deleting a *lecture* (route 12) does purge its bytes;
> only the month-level cascade skips storage cleanup.

---

## 9. Reserve a video + get a browser upload ticket

`POST /api/admin/videos` — **(admin)**

Reserves a video with the provider server-side (secret API key) and returns the credentials the
admin's **browser** needs to upload the file **directly to Bunny via TUS**. Video bytes never pass
through this route.

- **Body:** `{ "title": "string" }` (1..200 chars, required).
- **Success `201`** (note: **camelCase**):

```json
{
  "provider": "mock" | "bunny",
  "videoId": "guid-string",
  "tusEndpoint": "https://video.bunnycdn.com/tusupload" | null,
  "tusHeaders": { "AuthorizationSignature": "…", "AuthorizationExpire": "…",
                  "VideoId": "…", "LibraryId": "…" },
  "libraryId": "12345" | null,
  "expiresAt": "2026-07-21T15:00:00.000Z" | null
}
```

In **mock mode** `provider: "mock"`, `tusEndpoint: null`, `tusHeaders: {}`, `libraryId: null`,
`expiresAt: null` — the UI detects `provider === "mock"` and skips the real TUS upload while still
receiving a `videoId` so the publish flow works end-to-end. Store the returned `videoId` and pass
it as `bunny_video_id` when creating the lecture (route 10).

---

## 10. Create a lecture (+ attach PDFs, + publish + notify)

`POST /api/admin/lectures` — **(admin)**

Creates the lecture row and its `lecture_pdfs` rows. When `publish` is true, sets
`published_at = now()` and dispatches notifications (in-app + email, best-effort) to every student
with an approved request for the month. If PDF insertion fails, the just-created lecture is deleted
(compensating rollback) — the caller never sees a half-built lecture.

- **Body:**

```json
{
  "title": "string",                 // 1..200, required
  "month_id": "uuid",                // required
  "sequence_number": 1,              // int 1..1000, required
  "bunny_video_id": "guid" | null,   // optional; the videoId from route 9, or null if not ready
  "pdfs": [                          // optional, default []; max 20
    { "storage_path": "lectures/…/x.pdf", "file_name": "الفصل 1.pdf", "sort_order": 0 }
  ],
  "publish": true                    // optional, default TRUE
}
```

`pdfs[].storage_path` and `pdfs[].file_name` come from route 11's response. `sort_order` is an int
≥0 (default 0). **`publish` defaults to `true`** — pass `false` explicitly to save a draft.

- **Success `201`:**

```json
{
  "lecture": { /* LectureRow */ },
  "pdfs":    [ /* LecturePdfRow, in insert order */ ],
  "dispatch": { "notified": 3, "emailed": 2 }   // camelCase; both 0 when publish=false
}
```

`dispatch.notified` = in-app notification rows written; `dispatch.emailed` = emails that reported
success. Both are `0` when `publish` is false or the month has no approved students.

| Status | code | When |
|---|---|---|
| 409 | `SEQUENCE_TAKEN` | `(month_id, sequence_number)` already exists in that month |
| 400 | `MONTH_NOT_FOUND` | `month_id` does not reference an existing month (FK violation) |
| 409 | `PDF_PATH_TAKEN` | one of the `storage_path`s is already registered on another pdf row |
| 400 | `PDF_ATTACH_FAILED` | PDF bulk insert failed (lecture was rolled back) |
| 400 | `CREATE_FAILED` | unexpected DB failure creating the lecture |

---

## 11. Upload one PDF's bytes into the private bucket

`POST /api/admin/lectures/{id}/pdfs` — **(admin, `multipart/form-data`)**

Proxies one PDF through the server into the private `lecture-pdfs` bucket (service role — the only
write path). It **does not create a `lecture_pdfs` row**; it returns the path you then pass into
route 10 (or a future edit route) to create the row.

- **Path param:** `id` — the grouping id for the storage folder. For a **new** lecture the UI
  generates a fresh UUID and reuses it; for an **existing** lecture it passes that lecture's id.
  The path is opaque (no FK), so either is valid. Must be a UUID.
- **Body:** `multipart/form-data` with one field **`file`** = the PDF.
- **Limits:** max **50 MB**; must actually be a PDF (declared `application/pdf` **or** `%PDF`
  magic bytes — extension alone is not trusted).
- **Success `201`:** `{ "storage_path": "lectures/{id}/{uuid}-{safe-name}.pdf", "file_name": "original name.pdf" }`.

| Status | code | When |
|---|---|---|
| 400 | `BAD_FORM` | body was not valid multipart/form-data |
| 400 | `NO_FILE` | no `file` field, or it was not a file |
| 400 | `EMPTY_FILE` | the file is 0 bytes |
| 422 | `FILE_TOO_LARGE` | exceeds 50 MB |
| 422 | `NOT_A_PDF` | not a PDF by declared type or magic bytes |
| 400 | `UPLOAD_FAILED` | storage upload failed |

---

## 12. Edit / delete a lecture

`PATCH /api/admin/lectures/{id}` — **(admin)**

Edits the lecture's fields and, when `pdfs` is supplied, reconciles its `lecture_pdfs` in one call
(add / remove / reorder). A draft→published transition fires the publish notifications once
(best-effort), exactly like route 10.

- **Path param:** `id` — lecture UUID.
- **Body** (all fields optional; **at least one required**, else `400 VALIDATION`):

```json
{
  "title": "string",                 // 1..200
  "sequence_number": 2,              // int 1..1000
  "bunny_video_id": "guid" | null,   // attach/replace the video, or null to clear
  "publish": true,                   // true => publish; false => revert to draft
  "pdfs": [                          // OPTIONAL. When present = the COMPLETE desired set (max 20)
    { "id": "uuid", "sort_order": 0 },                               // keep existing, set order
    { "storage_path": "lectures/…/x.pdf", "file_name": "…", "sort_order": 1 } // insert new
  ]
}
```

**PDF reconcile semantics** (only when `pdfs` is present):
- an entry **with `id`** = keep that existing pdf, update its `sort_order`;
- an entry **without `id`** (must have `storage_path` + `file_name`, from route 11) = insert a new pdf;
- any existing pdf **omitted** from the array = deleted (row **and** its bytes in the private bucket).
- Omit `pdfs` entirely to leave the PDFs untouched.

**`publish` semantics:** `true` stamps `published_at = now()` **only if the lecture was still a
draft** (an already-published lecture keeps its original timestamp — no re-notify); `false` sets
`published_at = null` (revert to draft). Omit to leave publish state unchanged.

- **Success `200`:** same shape as route 10:

```json
{
  "lecture": { /* LectureRow */ },
  "pdfs":    [ /* LecturePdfRow[], ordered by sort_order then created_at */ ],
  "dispatch": { "notified": 0, "emailed": 0 }   // camelCase; non-zero only on a draft→publish transition
}
```

| Status | code | When |
|---|---|---|
| 404 | `LECTURE_NOT_FOUND` | no lecture with that id |
| 409 | `SEQUENCE_TAKEN` | new `(month_id, sequence_number)` collides with another lecture in the month |
| 409 | `PDF_PATH_TAKEN` | a new pdf's `storage_path` is already registered |
| 400 | `PDF_NOT_FOUND` | a `pdfs[].id` does not belong to this lecture |
| 400 | `PDF_ATTACH_FAILED` / `PDF_REORDER_FAILED` / `PDF_DELETE_FAILED` / `PDF_LOOKUP_FAILED` | a reconcile sub-step failed |
| 400 | `LECTURE_LOOKUP_FAILED` / `UPDATE_FAILED` / `REREAD_FAILED` | unexpected DB failure |

> Reconcile is **not transactional** (supabase-js limitation): writes are ordered additive-first
> (fields → inserts → reorders) then destructive-last (deletes), so a mid-flight failure never
> destroys data before the additive part is confirmed. It can still leave a partial reorder/insert.
> Do not fire two PATCHes for the same lecture concurrently.

`DELETE /api/admin/lectures/{id}` — **(admin)**

Deletes the lecture and everything hanging off it: `lecture_pdfs` rows and this lecture's
notifications go via FK cascade; the actual PDF **bytes** are purged from the private bucket via the
service role; the `bunny_video_id` metadata goes with the row.

- **Path param:** `id` — lecture UUID.
- **Body:** none.
- **Success `200`:** `{ "id": "uuid", "deleted": true, "pdfsDeleted": 2 }` (`pdfsDeleted` = byte
  objects removed from storage; camelCase, a computed count).

| Status | code | When |
|---|---|---|
| 404 | `LECTURE_NOT_FOUND` | no such lecture |
| 400 | `PDF_LOOKUP_FAILED` / `DELETE_FAILED` | unexpected DB failure |

> The **remote Bunny video asset is NOT deleted** — the video-provider interface has no delete
> operation. Only the `bunny_video_id` metadata is removed. If reclaiming Bunny storage matters,
> that needs a provider `deleteVideo` method (flagged in the handoff).

---

## The full publish flow (how routes 9→11→10 compose)

The UI should sequence a new lecture with video + PDFs like this:

1. `POST /api/admin/videos { title }` → keep `videoId` (+ `tusEndpoint`/`tusHeaders` if not mock).
2. If not mock: TUS-upload the video file from the browser straight to `tusEndpoint` with
   `tusHeaders`. (Skipped in mock mode.)
3. For each PDF: `POST /api/admin/lectures/{workingId}/pdfs` (multipart `file`) → collect each
   `{ storage_path, file_name }`. Use one freshly generated `workingId` UUID for all of them.
4. `POST /api/admin/lectures` with `bunny_video_id = videoId`, `pdfs = [{ storage_path, file_name,
   sort_order }]`, `publish = true`. This creates rows and fires notifications.

---

## Not yet built (flagged for the orchestrator)

- **No list/read routes for months, lectures, or lecture PDFs** for the student/admin dashboards.
  The dashboards currently read those directly via the Supabase session client under RLS (months
  are readable by any authenticated user; lectures/pdfs only when published + approved). If the UI
  wants server routes for these instead, request them.
