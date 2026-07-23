// =============================================================================
// Video provider interface + factory.
//
// The route layer NEVER touches Bunny directly — it depends only on this
// interface, and the factory swaps mock/real by env toggle (VIDEO_PROVIDER).
// Video BYTES never pass through our server: the admin's browser uploads
// straight to Bunny via TUS using credentials this provider mints.
//
// Three operations:
//   createVideo(title)            -> reserve a video id (server-side, API key).
//   getUploadTicket(videoId)      -> short-lived TUS creds for the browser.
//   getPlaybackToken(videoId)     -> short-lived playback URL for a student.
// =============================================================================

import "server-only";
import { videoProviderName } from "@/lib/env";

/** Credentials the browser's TUS client uses to upload bytes directly to Bunny. */
export interface VideoUploadTicket {
  provider: "mock" | "bunny";
  videoId: string;
  /** TUS endpoint the browser POSTs to. Null in mock mode. */
  tusEndpoint: string | null;
  /** Headers the browser must send with the TUS upload. Empty in mock mode. */
  tusHeaders: Record<string, string>;
  /** Bunny library id (the TUS client also sends it as upload metadata). */
  libraryId: string | null;
  /** ISO expiry of the signed credentials. Null in mock mode. */
  expiresAt: string | null;
}

/** A short-lived way for a student's browser to play one video. */
export interface PlaybackToken {
  provider: "mock" | "bunny";
  /** "mp4" => plain <video src>. "iframe" => embed the URL in an <iframe>. */
  kind: "mp4" | "iframe";
  url: string;
  /** ISO expiry of the token/URL. Null in mock mode. */
  expiresAt: string | null;
}

export interface VideoProvider {
  readonly name: "mock" | "bunny";
  /** Reserve a video and return its provider id (stored as bunny_video_id). */
  createVideo(title: string): Promise<{ videoId: string }>;
  /** Mint TUS credentials for a direct browser upload to an existing video id. */
  getUploadTicket(videoId: string): Promise<VideoUploadTicket>;
  /** Mint a short-lived playback token/URL for a video id. */
  getPlaybackToken(videoId: string): Promise<PlaybackToken>;
}

let cached: VideoProvider | null = null;

/** Returns the configured video provider (mock unless VIDEO_PROVIDER=bunny). */
export async function getVideoProvider(): Promise<VideoProvider> {
  if (cached) return cached;
  if (videoProviderName() === "bunny") {
    const { BunnyVideoProvider } = await import("./bunny");
    cached = new BunnyVideoProvider();
  } else {
    const { MockVideoProvider } = await import("./mock");
    cached = new MockVideoProvider();
  }
  return cached;
}
