// =============================================================================
// Mock video provider — lets the whole app run with no Bunny account.
//
// createVideo    : returns a deterministic-ish fake id.
// getUploadTicket: returns provider:"mock" with a null TUS endpoint. The admin
//                  UI detects provider==="mock" and SKIPS the real TUS upload
//                  (there is intentionally no mock TUS server — see the task
//                  note; building one would balloon scope for zero product
//                  value). The lecture still gets a bunny_video_id so the rest
//                  of the flow (publish, notify, playback) works end to end.
// getPlaybackToken: hands back a real, publicly-playable placeholder MP4 so a
//                  plain <video> renders during development.
// =============================================================================

import "server-only";
import { randomUUID } from "node:crypto";
import { mockVideoPlaybackUrl } from "@/lib/env";
import type {
  PlaybackToken,
  VideoProvider,
  VideoUploadTicket,
} from "./provider";

export class MockVideoProvider implements VideoProvider {
  readonly name = "mock" as const;

  async createVideo(_title: string): Promise<{ videoId: string }> {
    void _title;
    return { videoId: `mock_video_${randomUUID()}` };
  }

  async getUploadTicket(videoId: string): Promise<VideoUploadTicket> {
    return {
      provider: "mock",
      videoId,
      tusEndpoint: null,
      tusHeaders: {},
      libraryId: null,
      expiresAt: null,
    };
  }

  async getPlaybackToken(_videoId: string): Promise<PlaybackToken> {
    void _videoId;
    return {
      provider: "mock",
      kind: "mp4",
      url: mockVideoPlaybackUrl(),
      expiresAt: null,
    };
  }
}
