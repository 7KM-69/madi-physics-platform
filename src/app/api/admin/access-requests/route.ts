// =============================================================================
// GET /api/admin/access-requests?status=&limit=&offset=   (admin)
//
// The approval queue: requests joined to the student profile and the month, so
// the admin dashboard shows "who wants which month" without extra round trips
// (one query, no N+1). Read via the SESSION client — mar_select_admin (RLS)
// backs the admin-only visibility; requireAdmin gives a clean 403 for non-admins.
// Paginated and hard-capped server-side.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { Errors, ok, withRoute } from "@/lib/http";
import { paginationSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
});

// Two FKs point at profiles (student_id, decided_by); disambiguate the embed by
// the column name so PostgREST joins on student_id.
const SELECT = `
  id, student_id, month_id, status, requested_at, decided_at, decided_by, admin_note, created_at,
  student:profiles!student_id ( id, full_name, email ),
  month:months!month_id ( id, display_name, year, month_number )
`;

export const GET = withRoute<unknown>(async (req) => {
  const url = new URL(req.url);
  const { status } = querySchema.parse({
    status: url.searchParams.get("status") ?? undefined,
  });
  const { limit, offset } = paginationSchema.parse({
    limit: url.searchParams.get("limit") ?? undefined,
    offset: url.searchParams.get("offset") ?? undefined,
  });

  const { supabase } = await requireAdmin();

  let query = supabase
    .from("month_access_requests")
    .select(SELECT)
    .order("requested_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) {
    console.error("[admin/access-requests] list failed", {
      status,
      error: error.message,
    });
    throw Errors.badRequest("Could not load requests", "LIST_FAILED");
  }

  return ok({ items: data ?? [], limit, offset });
});
