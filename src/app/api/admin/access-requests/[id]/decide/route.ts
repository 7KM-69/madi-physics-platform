// =============================================================================
// POST /api/admin/access-requests/[id]/decide   (admin)
// Body: { action: "approve" | "reject" }
//
// The ONE atomic decision path. It calls the decide_month_access_request RPC,
// whose `status = 'pending'` guard makes two concurrent admin clicks safe: the
// first flips the row, the second matches zero rows and the RPC returns NULL,
// which we map to 409. Nothing double-decides.
//
// RPC arg names bind BY NAME (request_id, new_status) — a typed args object
// keeps a rename a compile error instead of a silent runtime miss.
//
// On success we notify the student (in-app + email) best-effort; a mail failure
// never rolls back a decision that has already committed.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { Errors, ok, withRoute, type PostgresError } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import { createServiceSupabase } from "@/lib/supabase/service";
import { dispatchDecision } from "@/lib/notify";
import type { MonthAccessRequestRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Ctx {
  params: Promise<{ id: string }>;
}

const bodySchema = z.object({ action: z.enum(["approve", "reject"]) });

/** Exact RPC argument names — must match public.decide_month_access_request. */
interface DecideArgs {
  request_id: string;
  new_status: "approved" | "rejected";
}

export const POST = withRoute<Ctx>(async (req, { params }) => {
  const { id: rawId } = await params;
  const requestId = parseUuidParam(rawId);
  const { action } = bodySchema.parse(await req.json());
  const newStatus: "approved" | "rejected" =
    action === "approve" ? "approved" : "rejected";

  const { supabase } = await requireAdmin();

  const args: DecideArgs = { request_id: requestId, new_status: newStatus };
  const { data, error } = await supabase.rpc(
    "decide_month_access_request",
    args,
  );

  if (error) {
    const pg = error as PostgresError;
    // Guards inside the RPC RAISE (they do not return): map their SQLSTATEs.
    if (pg.code === "42501") {
      throw Errors.forbidden("Admin access required", "ADMIN_ONLY");
    }
    if (pg.code === "22023") {
      throw Errors.badRequest("Invalid decision", "INVALID_STATUS");
    }
    console.error("[admin/decide] rpc failed", {
      requestId,
      code: pg.code,
      error: pg.message,
    });
    throw Errors.badRequest("Could not record the decision", "DECIDE_FAILED");
  }

  // The RPC returns the updated row, or NULL when the request was not pending.
  const row = (Array.isArray(data) ? (data[0] ?? null) : data) as
    | MonthAccessRequestRow
    | null;

  if (!row) {
    throw Errors.conflict(
      "This request has already been decided",
      "ALREADY_DECIDED",
    );
  }

  // Notify the student (in-app + email), best-effort. Use the service role to
  // read the student/month labels and to write the notification row.
  const service = createServiceSupabase();
  const [{ data: student }, { data: month }] = await Promise.all([
    service
      .from("profiles")
      .select("id, full_name, email")
      .eq("id", row.student_id)
      .maybeSingle<{ id: string; full_name: string; email: string }>(),
    service
      .from("months")
      .select("id, display_name")
      .eq("id", row.month_id)
      .maybeSingle<{ id: string; display_name: string }>(),
  ]);

  if (student && month) {
    await dispatchDecision(service, {
      student,
      month,
      approved: newStatus === "approved",
      note: row.admin_note,
    });
  } else {
    console.error("[admin/decide] could not load student/month for notify", {
      requestId,
      studentId: row.student_id,
      monthId: row.month_id,
    });
  }

  return ok(row);
});
