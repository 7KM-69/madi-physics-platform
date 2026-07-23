// =============================================================================
// GET /api/lectures/[id]/video-token   (student)
//
// Mint a SHORT-LIVED playback token/URL for a lecture's video. High-risk auth
// endpoint: it runs with the service role (to mint the token), so it re-checks
// entitlement itself via resolveViewableLecture — a student without an approved
// request for the month gets 404 and no token. No permanent link is ever
// returned; the token expires (see the provider).
// =============================================================================

import { requireUser } from "@/lib/auth";
import { Errors, ok, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import { resolveViewableLecture } from "@/lib/access";
import { createServiceSupabase } from "@/lib/supabase/service";
import { getVideoProvider } from "@/lib/video/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Ctx {
  params: Promise<{ id: string }>;
}

export const GET = withRoute<Ctx>(async (_req, { params }) => {
  const { id: rawId } = await params;
  const lectureId = parseUuidParam(rawId);

  const { user } = await requireUser();
  const service = createServiceSupabase();

  // Authorization: throws 404 unless admin, or (published AND approved month).
  const lecture = await resolveViewableLecture(
    service,
    user.id,
    user.role === "admin",
    lectureId,
  );

  if (!lecture.bunny_video_id) {
    // Authorized to view, but the video has not been attached/uploaded yet.
    throw Errors.conflict("The video is not available yet", "VIDEO_NOT_READY");
  }

  const provider = await getVideoProvider();
  const playback = await provider.getPlaybackToken(lecture.bunny_video_id);

  return ok({
    lectureId: lecture.id,
    title: lecture.title,
    ...playback,
  });
});
