// =============================================================================
// PATCH /api/notifications/[id]   (student)
//
// Mark a notification read/unread. Own row only: the update is filtered by the
// session user id AND backstopped by RLS (notifications_update_own) plus a
// column grant that permits only is_read to change. A student cannot rewrite
// another student's notification, nor any other column of their own.
// =============================================================================

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { Errors, ok, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import type { NotificationRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Ctx {
  params: Promise<{ id: string }>;
}

const bodySchema = z.object({ is_read: z.boolean() });

const NOTIFICATION_COLUMNS =
  "id, student_id, type, lecture_id, month_id, title, body, is_read, created_at";

export const PATCH = withRoute<Ctx>(async (req, { params }) => {
  const { id: rawId } = await params;
  const id = parseUuidParam(rawId);

  const { is_read } = bodySchema.parse(await req.json());

  const { user, supabase } = await requireUser();

  const { data, error } = await supabase
    .from("notifications")
    .update({ is_read })
    .eq("id", id)
    .eq("student_id", user.id) // explicit ownership; RLS also enforces it
    .select(NOTIFICATION_COLUMNS)
    .maybeSingle<NotificationRow>();

  if (error) {
    console.error("[notifications] update failed", {
      id,
      userId: user.id,
      error: error.message,
    });
    throw Errors.badRequest("Could not update the notification", "UPDATE_FAILED");
  }
  if (!data) {
    // Either it does not exist or it is not this student's — same answer.
    throw Errors.notFound("Notification not found");
  }

  return ok(data);
});
