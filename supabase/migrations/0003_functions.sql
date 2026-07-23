-- =============================================================================
-- 0003_functions.sql
-- decide_month_access_request — the ONE atomic path by which an admin approves
-- or rejects a request. There is no client UPDATE policy on
-- month_access_requests; every decision flows through here.
--
-- Why an RPC and not read-then-write: two concurrent admin clicks on the same
-- pending request must not both "win". The decision is a single conditional
-- UPDATE guarded by `status = 'pending'`. The first transaction to commit flips
-- the row; the second matches zero rows and returns NULL. The backend maps NULL
-- to HTTP 409 (already decided). Nothing double-decides.
-- =============================================================================

create or replace function public.decide_month_access_request(
  request_id uuid,
  new_status text
)
returns public.month_access_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  decided public.month_access_requests;
begin
  -- Authorization: admin only. Checked inside the function because it is
  -- SECURITY DEFINER and therefore bypasses RLS.
  if not public.is_admin() then
    raise exception 'only an admin may decide access requests'
      using errcode = '42501'; -- insufficient_privilege
  end if;

  -- Input guard: the only valid terminal decisions.
  if new_status not in ('approved', 'rejected') then
    raise exception 'new_status must be approved or rejected, got %', new_status
      using errcode = '22023'; -- invalid_parameter_value
  end if;

  -- Atomic conditional update. The `status = 'pending'` predicate is the race
  -- guard: exactly one concurrent caller can match a given pending row.
  update public.month_access_requests
     set status     = new_status,
         decided_at = now(),
         decided_by = (select auth.uid())
   where id     = request_id
     and status = 'pending'
  returning * into decided;

  -- No row matched => already decided (or nonexistent). `decided` stays NULL;
  -- returning NULL is the "zero rows" signal the backend turns into a 409.
  return decided;
end;
$$;

comment on function public.decide_month_access_request(uuid, text) is
  'Atomically approve/reject a PENDING request. Returns the updated row, or NULL if the request was not pending (already decided / nonexistent) — backend maps NULL to HTTP 409. Admin-only; new_status must be approved|rejected.';

revoke all on function public.decide_month_access_request(uuid, text) from public;
grant execute on function public.decide_month_access_request(uuid, text) to authenticated;
