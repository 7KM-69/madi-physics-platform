// =============================================================================
// Bunny Stream video provider (real).
//
// Docs modelled: https://docs.bunny.net/reference/video_createvideo (create),
// https://docs.bunny.net/docs/stream-resumable-uploads-tus (TUS),
// https://docs.bunny.net/docs/stream-embed-token-authentication (playback).
//
// UNVERIFIED against a live account (none exists yet). It is written
// correct-by-construction to the documented API; the exact response fields are
// PARSED with Zod (not asserted with `as`), so a drift fails loudly rather than
// arriving undefined. See the "verified vs unverified" note in the handoff.
// =============================================================================

import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { bunnyConfig } from "@/lib/env";
import type {
  PlaybackToken,
  VideoProvider,
  VideoUploadTicket,
} from "./provider";

const CREATE_API = "https://video.bunnycdn.com";
const TUS_ENDPOINT = "https://video.bunnycdn.com/tusupload";
const EMBED_BASE = "https://iframe.mediadelivery.net/embed";

// How long the browser's TUS credentials stay valid (an upload can be long).
const UPLOAD_TTL_SECONDS = 60 * 60 * 3; // 3h
// How long a student's playback URL stays valid.
const PLAYBACK_TTL_SECONDS = 60 * 60 * 2; // 2h

const createVideoResponse = z.object({ guid: z.string().min(1) });

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export class BunnyVideoProvider implements VideoProvider {
  readonly name = "bunny" as const;

  async createVideo(title: string): Promise<{ videoId: string }> {
    const { libraryId, apiKey } = bunnyConfig();
    const res = await fetch(`${CREATE_API}/library/${libraryId}/videos`, {
      method: "POST",
      headers: {
        AccessKey: apiKey,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ title }),
      cache: "no-store",
    });

    if (!res.ok) {
      // Detail to the log; the route turns the thrown error into a generic 500.
      const detail = await res.text().catch(() => "");
      console.error("[bunny] createVideo failed", { status: res.status, detail });
      throw new Error(`Bunny createVideo failed with status ${res.status}`);
    }

    const parsed = createVideoResponse.parse(await res.json());
    return { videoId: parsed.guid };
  }

  async getUploadTicket(videoId: string): Promise<VideoUploadTicket> {
    const { libraryId, apiKey } = bunnyConfig();
    const expiration = Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS;
    // Bunny TUS signature: SHA256(libraryId + apiKey + expiration + videoId).
    const signature = sha256Hex(`${libraryId}${apiKey}${expiration}${videoId}`);

    return {
      provider: "bunny",
      videoId,
      tusEndpoint: TUS_ENDPOINT,
      tusHeaders: {
        AuthorizationSignature: signature,
        AuthorizationExpire: String(expiration),
        VideoId: videoId,
        LibraryId: String(libraryId),
      },
      libraryId: String(libraryId),
      expiresAt: new Date(expiration * 1000).toISOString(),
    };
  }

  async getPlaybackToken(videoId: string): Promise<PlaybackToken> {
    const { libraryId, tokenAuthKey } = bunnyConfig();
    const expires = Math.floor(Date.now() / 1000) + PLAYBACK_TTL_SECONDS;
    // Bunny embed token: SHA256(tokenAuthKey + videoId + expires).
    const token = sha256Hex(`${tokenAuthKey}${videoId}${expires}`);
    const url = `${EMBED_BASE}/${libraryId}/${videoId}?token=${token}&expires=${expires}`;

    return {
      provider: "bunny",
      kind: "iframe",
      url,
      expiresAt: new Date(expires * 1000).toISOString(),
    };
  }
}
