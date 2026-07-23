-- =============================================================================
-- 0002_rls.sql
-- Row Level Security: the is_admin() helper, RLS enabled on every table,
-- one policy PER OPERATION (never `for all`), and column-level grants that
-- close the two privilege-escalation holes RLS alone cannot (role on profiles,
-- everything-but-is_read on notifications).
--
-- Deny-by-default posture: RLS is enabled, then exactly the intended access is
-- granted. A table with RLS on and no matching policy denies the operation.
--
-- ADMIN BOOTSTRAP (run once, manually, as the postgres/service role — this
-- session has auth.uid() = null, bypasses RLS, and is the ONLY sanctioned way
-- to mint an admin):
--     update public.profiles set role = 'admin' where email = 'father@example.com';
-- =============================================================================

-- -----------------------------------------------------------------------------
-- is_admin() — SECURITY DEFINER so it reads public.profiles WITHOUT triggering
-- the profiles RLS policies (which would recurse if they called back into
-- profiles). Runs as the function owner (table owner), which is exempt from RLS.
-- auth.uid() is wrapped in a scalar subselect so the planner evaluates it once
-- per query (initplan) instead of once per row.
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

comment on function public.is_admin() is 'True if the current auth user has role=admin. SECURITY DEFINER to avoid RLS recursion when used inside profiles policies. Never query profiles directly from a profiles policy.';

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- =============================================================================
-- Enable RLS on EVERY table (including ones only the service role writes).
-- =============================================================================
alter table public.profiles              enable row level security;
alter table public.months                enable row level security;
alter table public.lectures              enable row level security;
alter table public.lecture_pdfs          enable row level security;
alter table public.month_access_requests enable row level security;
alter table public.notifications         enable row level security;

-- =============================================================================
-- profiles
--   read  : own row, OR admin reads all
--   write : own row, LIMITED to full_name + email (column grant below)
--   insert: none for clients (handle_new_user provisions rows)
--   delete: none for clients (cascade from auth.users handles removal)
-- =============================================================================
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_admin on public.profiles
  for select to authenticated
  using (public.is_admin());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Privilege-escalation guard: RLS cannot restrict WHICH columns an UPDATE
-- touches, so column-level grants do it. authenticated may update only
-- full_name and email — never role, id, created_at, or updated_at. Role is
-- therefore immutable via the client API; it changes only through the service
-- role (bootstrap SQL / backend), which bypasses these grants.
revoke update on public.profiles from authenticated;
grant  update (full_name, email) on public.profiles to authenticated;

-- =============================================================================
-- months
--   read  : any authenticated user (students must see all months to request them)
--   write : admin only
-- =============================================================================
create policy months_select_authenticated on public.months
  for select to authenticated
  using (true);

create policy months_insert_admin on public.months
  for insert to authenticated
  with check (public.is_admin());

create policy months_update_admin on public.months
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy months_delete_admin on public.months
  for delete to authenticated
  using (public.is_admin());

-- =============================================================================
-- lectures
--   read  : admin, OR (published AND caller has an approved request for the month)
--   write : admin only
-- =============================================================================
create policy lectures_select_visible on public.lectures
  for select to authenticated
  using (
    public.is_admin()
    or (
      published_at is not null
      and exists (
        select 1
        from public.month_access_requests r
        where r.student_id = (select auth.uid())
          and r.month_id   = lectures.month_id
          and r.status     = 'approved'
      )
    )
  );

create policy lectures_insert_admin on public.lectures
  for insert to authenticated
  with check (public.is_admin());

create policy lectures_update_admin on public.lectures
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy lectures_delete_admin on public.lectures
  for delete to authenticated
  using (public.is_admin());

-- =============================================================================
-- lecture_pdfs
--   read  : mirrors lectures visibility, joined via lecture_id
--   write : admin only
-- (Note: this gates the ROW metadata only. The PDF bytes live in a private
--  bucket with zero client policies — see 0004_storage.sql.)
-- =============================================================================
create policy lecture_pdfs_select_visible on public.lecture_pdfs
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.lectures l
      join public.month_access_requests r on r.month_id = l.month_id
      where l.id            = lecture_pdfs.lecture_id
        and l.published_at is not null
        and r.student_id    = (select auth.uid())
        and r.status        = 'approved'
    )
  );

create policy lecture_pdfs_insert_admin on public.lecture_pdfs
  for insert to authenticated
  with check (public.is_admin());

create policy lecture_pdfs_update_admin on public.lecture_pdfs
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy lecture_pdfs_delete_admin on public.lecture_pdfs
  for delete to authenticated
  using (public.is_admin());

-- =============================================================================
-- month_access_requests
--   select: own rows, OR admin reads all
--   insert: own rows only, and status may only be 'pending'
--   update: none for clients — decisions go through decide_month_access_request()
--   delete: none for clients
-- =============================================================================
create policy mar_select_own on public.month_access_requests
  for select to authenticated
  using (student_id = (select auth.uid()));

create policy mar_select_admin on public.month_access_requests
  for select to authenticated
  using (public.is_admin());

create policy mar_insert_own on public.month_access_requests
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and status = 'pending'
  );

-- =============================================================================
-- notifications
--   select: own rows
--   update: own rows, LIMITED to is_read (column grant below)
--   insert: none for clients (written server-side with the service role)
--   delete: none for clients
-- =============================================================================
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (student_id = (select auth.uid()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

-- Column guard: a student may flip is_read on their own notifications but may
-- not rewrite type/title/body/etc. RLS cannot scope columns; grants do.
revoke update on public.notifications from authenticated;
grant  update (is_read) on public.notifications to authenticated;
