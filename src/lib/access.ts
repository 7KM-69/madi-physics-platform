// =============================================================================
// Lecture access gate for the two service-role student routes (video-token,
// pdf-view).
//
// Those routes use the SERVICE ROLE to mint a token / read private bytes, which
// BYPASSES RLS. So they cannot lean on RLS for authorization — this helper does
// the check itself, and it is the only thing standing between a student and
// another month's content. It re-derives the gate exactly as the RLS policy
// does:  admin  OR  (lecture.published_at IS NOT NULL AND an approved
// month_access_requests row exists for this student + this month).
//
// The student id passed here MUST come from the verified session, never from
// the client. On any failure the caller returns 404 (not 403) so the route
// never reveals whether a lecture exists — and never leaks a byte.
// =============================================================================

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Errors } from "@/lib/http";
import type { LectureRow } from "@/lib/types";

const LECTURE_COLUMNS =
  "id, month_id, title, sequence_number, bunny_video_id, published_at, created_at, updated_at";

/**
 * Resolve a lecture the given viewer is allowed to see, or throw 404.
 *
 * @param service  service-role client (bypasses RLS — that is why we check here)
 * @param userId   the VERIFIED session user id (never client-supplied)
 * @param isAdmin  whether that user is an admin
 * @param lectureId the lecture being requested
 */
export async function resolveViewableLecture(
  service: SupabaseClient,
  userId: string,
  isAdmin: boolean,
  lectureId: string,
): Promise<LectureRow> {
  const { data: lecture, error } = await service
    .from("lectures")
    .select(LECTURE_COLUMNS)
    .eq("id", lectureId)
    .maybeSingle<LectureRow>();

  if (error) {
    console.error("[access] lecture lookup failed", {
      lectureId,
      error: error.message,
    });
    throw Errors.notFound("Lecture not found");
  }
  if (!lecture) {
    throw Errors.notFound("Lecture not found");
  }

  // Admin sees everything, including drafts.
  if (isAdmin) return lecture;

  // Students: the lecture must be published AND they must hold an approved
  // request for its month. Anything else is a 404 (never disclose existence).
  if (!lecture.published_at) {
    throw Errors.notFound("Lecture not found");
  }

  const { data: grant, error: grantError } = await service
    .from("month_access_requests")
    .select("id")
    .eq("student_id", userId)
    .eq("month_id", lecture.month_id)
    .eq("status", "approved")
    .maybeSingle<{ id: string }>();

  if (grantError) {
    console.error("[access] access-grant lookup failed", {
      userId,
      monthId: lecture.month_id,
      error: grantError.message,
    });
    throw Errors.notFound("Lecture not found");
  }
  if (!grant) {
    // Authenticated, but not entitled to this month. 404, no bytes, no token.
    throw Errors.notFound("Lecture not found");
  }

  return lecture;
}
