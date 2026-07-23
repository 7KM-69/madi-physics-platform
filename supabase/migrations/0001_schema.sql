-- =============================================================================
-- 0001_schema.sql
-- Physics Lectures Platform — core schema: tables, constraints, indexes,
-- and the two identity/bookkeeping triggers (updated_at, handle_new_user).
--
-- RLS is enabled and policies are defined in 0002_rls.sql.
-- RPCs are defined in 0003_functions.sql.
-- The private storage bucket is defined in 0004_storage.sql.
--
-- Conventions:
--   * timestamptz everywhere (never naive timestamp)
--   * not null is the default; every nullable column is a documented decision
--   * every FK has an explicit on delete rule
--   * gen_random_uuid() is core in Postgres 13+ (Supabase runs PG15) — no extension needed
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Shared trigger function: keep updated_at honest on every UPDATE.
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================================
-- profiles — extends auth.users (1:1). Auto-provisioned by handle_new_user().
-- =============================================================================
create table public.profiles (
  id          uuid        primary key references auth.users (id) on delete cascade,
  full_name   text        not null,
  -- email is denormalized from auth.users for admin list views and the
  -- per-student PDF watermark, so those paths never need to touch auth schema.
  email       text        not null,
  role        text        not null default 'student' check (role in ('student', 'admin')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table  public.profiles is 'Application-level user record, 1:1 with auth.users. Provisioned by handle_new_user(); role always defaults to student — no signup path can set admin.';
comment on column public.profiles.email is 'Denormalized copy of auth.users.email for admin views + PDF watermark. Not auto-synced if the auth email changes; backend must update it on email change.';

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Auto-provision a profiles row whenever an auth user is created.
-- SECURITY DEFINER so it can write public.profiles from the auth insert path;
-- role is HARD-CODED to 'student' — it is never read from client-supplied
-- signup metadata, so no self-service path can mint an admin.
-- Admin is granted out-of-band via SQL (see 0002 header / db-contract.md).
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    -- Backend passes full_name in signup options.data; fall back to email so
    -- full_name (NOT NULL) always has a meaningful value for the watermark.
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), new.email),
    new.email,
    'student'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- months — every month exists by default; students request access per month.
-- =============================================================================
create table public.months (
  id                   uuid        primary key default gen_random_uuid(),
  year                 int         not null,
  month_number         int         not null check (month_number between 1 and 12),
  display_name         text        not null,
  is_open_for_requests boolean     not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (year, month_number)
);

comment on table public.months is 'A subscribable month. All months exist by default but content is gated behind an approved month_access_requests row.';

create trigger trg_months_updated_at
  before update on public.months
  for each row execute function public.set_updated_at();

-- =============================================================================
-- lectures — one video (Bunny) + zero-or-more PDFs, ordered within a month.
-- =============================================================================
create table public.lectures (
  id              uuid        primary key default gen_random_uuid(),
  month_id        uuid        not null references public.months (id) on delete cascade,
  title           text        not null,
  sequence_number int         not null,
  -- Nullable BY DESIGN: a lecture row is created first (title, sequence), then
  -- the admin does the direct browser->Bunny TUS upload and the resulting id is
  -- attached. A lecture with a null bunny_video_id is still being assembled;
  -- combined with published_at IS NULL it is admin-only until ready.
  bunny_video_id  text,
  -- Nullable BY DESIGN: null = still being assembled, invisible to students.
  -- Student visibility requires published_at IS NOT NULL (see RLS in 0002).
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (month_id, sequence_number)
);

comment on table  public.lectures is 'A lecture within a month. Room is intentionally left to ALTER-add a transcript/summary column later (Phase-2 chatbot) — that column is NOT created now because it is unused.';
comment on column public.lectures.bunny_video_id is 'Bunny Stream video id. Nullable: attached after the direct-to-Bunny upload; a null value means the lecture is not yet playable.';
comment on column public.lectures.published_at is 'Null = draft/assembling, invisible to students. Non-null is required (with an approved month request) for student visibility.';

create trigger trg_lectures_updated_at
  before update on public.lectures
  for each row execute function public.set_updated_at();

-- The unique(month_id, sequence_number) index has month_id as its leftmost
-- column, so it already serves as the FK index for month_id and for the
-- student "lectures in this month, ordered" query. No separate index needed.

-- =============================================================================
-- lecture_pdfs — multiple private PDFs per lecture (one-to-many from the start).
-- =============================================================================
create table public.lecture_pdfs (
  id           uuid        primary key default gen_random_uuid(),
  lecture_id   uuid        not null references public.lectures (id) on delete cascade,
  -- Path inside the private 'lecture-pdfs' bucket. Unique so the same object is
  -- never registered twice.
  storage_path text        not null unique,
  file_name    text        not null,
  sort_order   int         not null default 0,
  created_at   timestamptz not null default now()
);

comment on table public.lecture_pdfs is 'PDF attachments for a lecture, stored in the private lecture-pdfs bucket. All reads/writes go through backend routes using the service role.';

-- FK + RLS-join index: RLS on lecture_pdfs mirrors lectures visibility via lecture_id.
create index idx_lecture_pdfs_lecture_id on public.lecture_pdfs (lecture_id);

-- =============================================================================
-- month_access_requests — the core approval workflow.
-- =============================================================================
create table public.month_access_requests (
  id           uuid        primary key default gen_random_uuid(),
  student_id   uuid        not null references public.profiles (id) on delete cascade,
  month_id     uuid        not null references public.months (id)   on delete cascade,
  status       text        not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_at   timestamptz,                                          -- null until decided
  decided_by   uuid        references public.profiles (id) on delete set null, -- null until decided; keep row if admin profile is deleted
  admin_note   text,                                                 -- optional free-text note on the decision
  created_at   timestamptz not null default now()
);

comment on table public.month_access_requests is 'Student requests access to a month; admin approves/rejects via the decide_month_access_request RPC (never a direct client UPDATE).';

-- Partial unique index: a student may hold at most ONE live (pending or approved)
-- request per month. This blocks duplicate/spam requests, but a REJECTED request
-- is excluded — so a student may re-request a month after a rejection.
create unique index uq_mar_live_request
  on public.month_access_requests (student_id, month_id)
  where status in ('pending', 'approved');

-- Primary lookup / RLS index: student's own rows (student_id leftmost), the
-- approved-access existence check used by lectures/lecture_pdfs RLS
-- (student_id, month_id, status), and the live-request dedup probe.
create index idx_mar_student_month_status
  on public.month_access_requests (student_id, month_id, status);

-- FK index for cascade deletes from months + admin "requests for this month".
create index idx_mar_month_id on public.month_access_requests (month_id);

-- FK index for decided_by (set null on admin delete).
create index idx_mar_decided_by on public.month_access_requests (decided_by);

-- Admin dashboard hot query: the pending queue, newest first.
create index idx_mar_status_requested_at
  on public.month_access_requests (status, requested_at desc);

-- =============================================================================
-- notifications — in-app notifications; written server-side (service role) only.
-- =============================================================================
create table public.notifications (
  id         uuid        primary key default gen_random_uuid(),
  student_id uuid        not null references public.profiles (id) on delete cascade,
  type       text        not null check (type in ('lecture_published', 'request_approved', 'request_rejected')),
  lecture_id uuid        references public.lectures (id) on delete cascade, -- nullable: not all notifications reference a lecture
  month_id   uuid        references public.months (id)   on delete cascade, -- nullable: not all notifications reference a month
  title      text        not null,
  body       text,                                                          -- optional longer text
  is_read    boolean     not null default false,
  created_at timestamptz not null default now()
);

comment on table public.notifications is 'In-app notifications. Rows are written server-side with the service role only (no client INSERT policy). Students may read own rows and flip is_read.';

-- Primary lookup / RLS index: a student's notifications, newest first.
create index idx_notifications_student_created
  on public.notifications (student_id, created_at desc);

-- FK indexes for cascade deletes.
create index idx_notifications_lecture_id on public.notifications (lecture_id);
create index idx_notifications_month_id   on public.notifications (month_id);
