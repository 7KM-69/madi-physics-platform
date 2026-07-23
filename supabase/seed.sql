-- Seed: the 12 months of the school year, Gregorian Arabic display names.
-- All exist by default but stay LOCKED (is_open_for_requests = false); the
-- teacher opens each month from the admin panel when it's ready. Idempotent:
-- re-running does nothing thanks to the (year, month_number) unique constraint.

insert into public.months (year, month_number, display_name, is_open_for_requests)
values
  (2026, 1,  'يناير',   false),
  (2026, 2,  'فبراير',  false),
  (2026, 3,  'مارس',    false),
  (2026, 4,  'أبريل',   false),
  (2026, 5,  'مايو',    false),
  (2026, 6,  'يونيو',   false),
  (2026, 7,  'يوليو',   false),
  (2026, 8,  'أغسطس',   false),
  (2026, 9,  'سبتمبر',  false),
  (2026, 10, 'أكتوبر',  false),
  (2026, 11, 'نوفمبر',  false),
  (2026, 12, 'ديسمبر',  false)
on conflict (year, month_number) do nothing;
