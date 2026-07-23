// =============================================================================
// POST /api/admin/months   (admin)
// Body: { year, month_number(1..12), display_name, is_open_for_requests? }
//
// Create a subscribable month. unique(year, month_number) at the DB makes a
// duplicate a 23505, which we map to 409. Written via the SESSION client, so
// months_insert_admin (RLS) is the backstop under requireAdmin.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { Errors, isUniqueViolation, ok, withRoute } from "@/lib/http";
import type { MonthRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month_number: z.number().int().min(1).max(12),
  display_name: z.string().trim().min(1).max(120),
  is_open_for_requests: z.boolean().optional(),
});

const MONTH_COLUMNS =
  "id, year, month_number, display_name, is_open_for_requests, created_at, updated_at";

export const POST = withRoute<unknown>(async (req) => {
  const body = bodySchema.parse(await req.json());
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("months")
    .insert({
      year: body.year,
      month_number: body.month_number,
      display_name: body.display_name,
      ...(body.is_open_for_requests !== undefined
        ? { is_open_for_requests: body.is_open_for_requests }
        : {}),
    })
    .select(MONTH_COLUMNS)
    .single<MonthRow>();

  if (error) {
    if (isUniqueViolation(error)) {
      throw Errors.conflict(
        "A month with this year and number already exists",
        "MONTH_EXISTS",
      );
    }
    console.error("[admin/months] insert failed", {
      code: error.code,
      error: error.message,
    });
    throw Errors.badRequest("Could not create the month", "CREATE_FAILED");
  }

  return ok(data, 201);
});
