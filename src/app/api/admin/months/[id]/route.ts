// =============================================================================
// PATCH  /api/admin/months/[id]   (admin) — edit / toggle is_open_for_requests
// DELETE /api/admin/months/[id]   (admin) — delete (cascades to lectures etc.)
//
// Both via the SESSION client (months_update_admin / months_delete_admin RLS)
// under requireAdmin. PATCH takes a partial body and requires at least one
// field. DELETE cascades: lectures, lecture_pdfs, requests and notifications
// for this month go with it (FK on delete cascade).
//
// NOTE: deleting a month leaves that month's PDF OBJECTS in the private bucket
// orphaned (bytes have no FK). At this scale that is acceptable; see RISKS in
// the handoff. Per-lecture delete DOES clean its storage objects.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { Errors, isUniqueViolation, ok, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import type { MonthRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Ctx {
  params: Promise<{ id: string }>;
}

const patchSchema = z
  .object({
    display_name: z.string().trim().min(1).max(120).optional(),
    is_open_for_requests: z.boolean().optional(),
    year: z.number().int().min(2000).max(2100).optional(),
    month_number: z.number().int().min(1).max(12).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, {
    message: "At least one field is required",
  });

const MONTH_COLUMNS =
  "id, year, month_number, display_name, is_open_for_requests, created_at, updated_at";

export const PATCH = withRoute<Ctx>(async (req, { params }) => {
  const { id: rawId } = await params;
  const id = parseUuidParam(rawId);
  const patch = patchSchema.parse(await req.json());

  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("months")
    .update(patch)
    .eq("id", id)
    .select(MONTH_COLUMNS)
    .maybeSingle<MonthRow>();

  if (error) {
    if (isUniqueViolation(error)) {
      throw Errors.conflict(
        "A month with this year and number already exists",
        "MONTH_EXISTS",
      );
    }
    console.error("[admin/months] update failed", {
      id,
      code: error.code,
      error: error.message,
    });
    throw Errors.badRequest("Could not update the month", "UPDATE_FAILED");
  }
  if (!data) {
    throw Errors.notFound("Month not found", "MONTH_NOT_FOUND");
  }

  return ok(data);
});

export const DELETE = withRoute<Ctx>(async (_req, { params }) => {
  const { id: rawId } = await params;
  const id = parseUuidParam(rawId);

  const { supabase } = await requireAdmin();

  // .select() so we can tell "deleted" from "did not exist".
  const { data, error } = await supabase
    .from("months")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error) {
    console.error("[admin/months] delete failed", {
      id,
      error: error.message,
    });
    throw Errors.badRequest("Could not delete the month", "DELETE_FAILED");
  }
  if (!data) {
    throw Errors.notFound("Month not found", "MONTH_NOT_FOUND");
  }

  return ok({ id: data.id, deleted: true });
});
