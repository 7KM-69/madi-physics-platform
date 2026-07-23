// =============================================================================
// POST /api/months/[monthId]/access-requests   (student)
//
// A student requests access to one month. Identity comes from the verified
// session; student_id is never taken from the body. The partial unique index
// uq_mar_live_request enforces "one live (pending|approved) request per month"
// at the database — we catch its 23505 and map to 409, so two fast double-taps
// cannot create two live requests (race-safe by construction).
// =============================================================================

import { requireUser } from "@/lib/auth";
import { Errors, isUniqueViolation, ok, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import type { MonthAccessRequestRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Ctx {
  params: Promise<{ monthId: string }>;
}

const REQUEST_COLUMNS =
  "id, student_id, month_id, status, requested_at, decided_at, decided_by, admin_note, created_at";

export const POST = withRoute<Ctx>(async (_req, { params }) => {
  const { monthId: rawMonthId } = await params;
  const monthId = parseUuidParam(rawMonthId, "monthId");

  const { user, supabase } = await requireUser();

  // The month must exist and be open for requests. This is a product rule the
  // DB does not encode, so we enforce it here before inserting.
  const { data: month, error: monthError } = await supabase
    .from("months")
    .select("id, is_open_for_requests")
    .eq("id", monthId)
    .maybeSingle<{ id: string; is_open_for_requests: boolean }>();

  if (monthError) {
    console.error("[access-requests] month lookup failed", {
      monthId,
      error: monthError.message,
    });
    throw Errors.badRequest("Could not verify the month", "MONTH_LOOKUP_FAILED");
  }
  if (!month) {
    throw Errors.notFound("Month not found", "MONTH_NOT_FOUND");
  }
  if (!month.is_open_for_requests) {
    throw Errors.forbidden(
      "This month is not open for requests",
      "MONTH_CLOSED",
    );
  }

  // Insert through the SESSION client: the mar_insert_own policy guarantees
  // student_id = auth.uid() and status = 'pending'. We pass only the two
  // columns the client is allowed to set; status defaults to 'pending'.
  const { data, error } = await supabase
    .from("month_access_requests")
    .insert({ student_id: user.id, month_id: monthId })
    .select(REQUEST_COLUMNS)
    .single<MonthAccessRequestRow>();

  if (error) {
    if (isUniqueViolation(error)) {
      // A live (pending or approved) request already exists for this month.
      throw Errors.conflict(
        "You already have a live request for this month",
        "ALREADY_REQUESTED",
      );
    }
    console.error("[access-requests] insert failed", {
      studentId: user.id,
      monthId,
      code: error.code,
      error: error.message,
    });
    throw Errors.badRequest("Could not create the request", "REQUEST_FAILED");
  }

  return ok(data, 201);
});
