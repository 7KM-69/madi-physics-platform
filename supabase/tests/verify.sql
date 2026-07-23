-- =============================================================================
-- verify.sql  —  STATUS: reviewed, UNEXECUTED (no Supabase project exists yet)
-- =============================================================================
-- Proves the guarantees that matter on this schema:
--   1. RLS isolation       — student B sees ZERO of student A's requests/notifications
--   2. Insert policy        — a student cannot self-insert a non-'pending' request
--   3. Partial-unique dedup — a duplicate live (pending/approved) request is refused
--   4. Post-rejection path  — a fresh request after a rejection IS allowed
--   5. Atomic decision RPC  — a 2nd decide on a decided row returns NULL (409 signal)
--   6. RPC authz + input    — non-admin is refused; bad status is refused
--   7. Universal invariants — single queries that catch ANY violation, cheaply
--   8. TRUE concurrency     — two-session appendix (must be run by hand; see bottom)
--
-- HOW TO RUN (once a Supabase project exists), pick one:
--   * Supabase Studio -> SQL Editor: paste this whole file and Run. It runs as
--     the postgres superuser (required to seed auth.users) and ROLLS BACK at the
--     end, so it leaves no residue.
--   * psql:  psql "$DIRECT_DB_URL" -f supabase/tests/verify.sql
--
-- PREREQUISITES:
--   * Migrations 0001–0004 have been applied.
--   * Runs on a real Supabase DB, where the `authenticated` role already holds
--     Supabase's default base grants on public tables (RLS then filters rows).
--   * A green run prints only `PASS: …` notices and raises NO exception. Any
--     failed guarantee RAISES and aborts — silence at a step is not a pass, the
--     explicit PASS notice is.
--
-- IDENTITY SIMULATION: we switch identity with TOP-LEVEL statements (not helper
-- functions — a SET issued inside a function is reverted at function exit):
--     set local role authenticated;                             -- RLS now applies
--     select set_config('request.jwt.claims',
--                       '{"sub":"<uuid>","role":"authenticated"}', true);  -- auth.uid()
-- and return to superuser between steps with:  reset role;
-- =============================================================================

begin;

-- Fixed fixture UUIDs (readable, collision-free within this transaction).
--   admin=…a1  studentA=…a2  studentB=…a3   month=…b1
--   requestA=…c1  notifA=…d1

-- -----------------------------------------------------------------------------
-- FIXTURES (as superuser). Seeding auth.users fires handle_new_user(), which
-- provisions the matching profiles rows with role='student'.
-- NB: auth.users' required columns can vary slightly by Supabase version; adjust
-- the column list if your version rejects the insert.
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin@example.com', '',
   '{"full_name":"الأستاذ خالد"}', now(), now()),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'studenta@example.com', '',
   '{"full_name":"طالب أ"}', now(), now()),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'studentb@example.com', '',
   '{"full_name":"طالب ب"}', now(), now());

-- Promote the admin (this is the sanctioned service-role bootstrap path).
update public.profiles set role = 'admin'
 where id = '00000000-0000-0000-0000-0000000000a1';

-- A month to request.
insert into public.months (id, year, month_number, display_name)
values ('00000000-0000-0000-0000-0000000000b1', 2026, 9, 'سبتمبر 2026');

-- A notification owned by student A (service-role-written in production).
insert into public.notifications (id, student_id, type, title)
values ('00000000-0000-0000-0000-0000000000d1',
        '00000000-0000-0000-0000-0000000000a2', 'request_approved', 'تم قبول طلبك');

-- =============================================================================
-- TEST 2 — insert policy: student A may insert a PENDING request for herself,
-- but may NOT set status to anything else.
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims',
       '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

do $$
begin
  insert into public.month_access_requests (id, student_id, month_id)
  values ('00000000-0000-0000-0000-0000000000c1',
          '00000000-0000-0000-0000-0000000000a2',
          '00000000-0000-0000-0000-0000000000b1');
  raise notice 'PASS: student A inserted her own pending request';
end $$;

do $$
begin
  -- Forbidden: self-inserting an already-'approved' request (with check blocks it).
  insert into public.month_access_requests (student_id, month_id, status)
  values ('00000000-0000-0000-0000-0000000000a2',
          '00000000-0000-0000-0000-0000000000b1', 'approved');
  raise exception 'TEST FAILED: student self-inserted an approved request';
exception
  when insufficient_privilege or check_violation then
    raise notice 'PASS: student cannot self-insert a non-pending request (RLS with check)';
end $$;

-- =============================================================================
-- TEST 3 — partial unique index refuses a second LIVE request for the same month.
-- =============================================================================
do $$
begin
  insert into public.month_access_requests (student_id, month_id)
  values ('00000000-0000-0000-0000-0000000000a2',
          '00000000-0000-0000-0000-0000000000b1');  -- duplicate pending
  raise exception 'TEST FAILED: duplicate live request was allowed';
exception
  when unique_violation then
    raise notice 'PASS: duplicate live (pending/approved) request rejected by uq_mar_live_request';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

-- =============================================================================
-- TEST 1 — RLS isolation: student B sees ZERO of student A's requests and
-- notifications, even when querying explicitly by A's id.
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims',
       '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from public.month_access_requests
   where student_id = '00000000-0000-0000-0000-0000000000a2';
  if n <> 0 then
    raise exception 'TEST FAILED: student B saw % of student A''s requests', n;
  end if;
  raise notice 'PASS: student B sees 0 of student A''s month_access_requests';

  select count(*) into n from public.notifications
   where student_id = '00000000-0000-0000-0000-0000000000a2';
  if n <> 0 then
    raise exception 'TEST FAILED: student B saw % of student A''s notifications', n;
  end if;
  raise notice 'PASS: student B sees 0 of student A''s notifications';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

-- =============================================================================
-- TEST 5 & 4 — atomic decision RPC, then post-rejection re-request.
--   * admin rejects the pending request  -> returns the row
--   * admin decides the SAME row again    -> returns NULL (already decided → 409)
--   * student A re-requests the month      -> allowed (rejected row excluded from
--                                             the partial unique index)
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims',
       '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

do $$
declare decided public.month_access_requests;
begin
  decided := public.decide_month_access_request(
               '00000000-0000-0000-0000-0000000000c1', 'rejected');
  if decided is null then
    raise exception 'TEST FAILED: first decide returned NULL on a pending request';
  end if;
  if decided.status <> 'rejected' or decided.decided_at is null
     or decided.decided_by <> '00000000-0000-0000-0000-0000000000a1' then
    raise exception 'TEST FAILED: decide did not stamp status/decided_at/decided_by';
  end if;
  raise notice 'PASS: admin rejected the request (status=rejected, decided_at/by stamped)';

  -- Second decision on the now-rejected row: guarded by status='pending'.
  if public.decide_month_access_request(
       '00000000-0000-0000-0000-0000000000c1', 'approved') is not null then
    raise exception 'TEST FAILED: second decide on a decided row returned a row (should be NULL)';
  end if;
  raise notice 'PASS: second decide on an already-decided request returns NULL (backend → 409)';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

set local role authenticated;
select set_config('request.jwt.claims',
       '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  insert into public.month_access_requests (student_id, month_id)
  values ('00000000-0000-0000-0000-0000000000a2',
          '00000000-0000-0000-0000-0000000000b1');  -- fresh request after rejection
  raise notice 'PASS: a fresh request after rejection is allowed';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

-- =============================================================================
-- TEST 6 — RPC authorization + input validation.
--   * a non-admin caller is refused (insufficient_privilege → 403)
--   * a bad new_status is refused (invalid_parameter_value → 400)
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims',
       '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  perform public.decide_month_access_request(gen_random_uuid(), 'approved');
  raise exception 'TEST FAILED: non-admin was allowed to call decide';
exception
  when insufficient_privilege then
    raise notice 'PASS: non-admin caller is refused (insufficient_privilege)';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

set local role authenticated;
select set_config('request.jwt.claims',
       '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  perform public.decide_month_access_request(gen_random_uuid(), 'maybe');
  raise exception 'TEST FAILED: invalid new_status was accepted';
exception
  when invalid_parameter_value then
    raise notice 'PASS: invalid new_status is refused';
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

-- =============================================================================
-- TEST 7 — UNIVERSAL INVARIANTS (run as superuser, see all rows). Each check
-- must find ZERO offending rows. These catch ANY violation of the invariant,
-- not just the scenarios above.
-- =============================================================================
do $$
declare bad int;
begin
  -- (a) No student holds more than one LIVE request per month.
  select count(*) into bad from (
    select student_id, month_id
    from public.month_access_requests
    where status in ('pending', 'approved')
    group by student_id, month_id
    having count(*) > 1
  ) t;
  if bad <> 0 then raise exception 'INVARIANT VIOLATED: % student/month pairs have >1 live request', bad; end if;

  -- (b) Every decided request carries a decision timestamp.
  select count(*) into bad from public.month_access_requests
   where status <> 'pending' and decided_at is null;
  if bad <> 0 then raise exception 'INVARIANT VIOLATED: % decided requests missing decided_at', bad; end if;

  raise notice 'PASS: universal invariants hold (no duplicate live requests, all decisions stamped)';
end $$;

-- Non-destructive: undo everything.
rollback;

-- =============================================================================
-- TEST 8 — TRUE CONCURRENCY (cannot be simulated in one session; run by hand).
-- Proves "two concurrent decisions on one pending request → exactly one wins".
--
-- Setup once (any session, committed): a month, a student, an admin, and a
-- PENDING month_access_requests row with a known id (call it '…c9').
--
-- Terminal 1                          Terminal 2
--   begin;                              begin;
--   select decide_month_access_request(  (wait until T1 has run its select)
--     '…c9','approved');
--                                        select decide_month_access_request(
--                                          '…c9','rejected');   -- BLOCKS on T1's row lock
--   commit;   -- returns the row
--                                        -- unblocks: returns NULL (row no longer pending)
--                                        commit;
--
-- EXPECTED: exactly one call returns a non-null row; the other returns NULL.
-- The `where … and status = 'pending'` predicate + the row lock is the guarantee.
-- =============================================================================
