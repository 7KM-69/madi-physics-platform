// =============================================================================
// POST /api/admin/videos   (admin)
// Body: { title }
//
// Reserves a video with the provider (server-side, using the secret API key)
// and returns the credentials the ADMIN'S BROWSER needs to upload the file
// directly to Bunny via TUS. VIDEO BYTES NEVER TOUCH THIS ROUTE — only metadata
// and short-lived signed credentials pass through the server.
//
// In mock mode (VIDEO_PROVIDER=mock) tusEndpoint is null and provider="mock";
// the admin UI detects that and skips the real upload while still receiving a
// videoId so the rest of the publish flow works end to end.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { ok, withRoute } from "@/lib/http";
import { getVideoProvider } from "@/lib/video/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  title: z.string().trim().min(1).max(200),
});

export const POST = withRoute<unknown>(async (req) => {
  const { title } = bodySchema.parse(await req.json());

  await requireAdmin();

  const provider = await getVideoProvider();
  const { videoId } = await provider.createVideo(title);
  const ticket = await provider.getUploadTicket(videoId);

  // ticket already carries provider, videoId, tusEndpoint, tusHeaders,
  // libraryId, expiresAt.
  return ok(ticket, 201);
});
