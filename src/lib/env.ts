// =============================================================================
// Server-side environment access.
//
// `import 'server-only'` makes this module a BUILD ERROR if it is ever imported
// into a client bundle — the guarantee that the service-role key and provider
// secrets below can never ship to the browser.
//
// Toggles (VIDEO_PROVIDER / EMAIL_PROVIDER) select mock vs. real providers so
// the whole app runs end-to-end with zero external accounts. Provider secrets
// are read LAZILY (only when the real provider is actually selected), so a
// missing Bunny key never breaks a build running entirely in mock mode.
// =============================================================================

import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example.`,
    );
  }
  return value;
}

// --- Supabase (server) -------------------------------------------------------

/** Project URL. Public (also used by the browser client), safe to expose. */
export function supabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL");
}

/** Anon key. Public by design (RLS is the real gate), safe to expose. */
export function supabaseAnonKey(): string {
  return required("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

/**
 * Service-role key. Bypasses every RLS policy — a master key to the database.
 * Read only here, only in server-only modules. Never NEXT_PUBLIC, never logged.
 */
export function supabaseServiceRoleKey(): string {
  return required("SUPABASE_SERVICE_ROLE_KEY");
}

// --- Provider toggles --------------------------------------------------------

export type VideoProviderName = "mock" | "bunny";
export type EmailProviderName = "mock" | "resend";

export function videoProviderName(): VideoProviderName {
  const v = (process.env.VIDEO_PROVIDER ?? "mock").toLowerCase();
  return v === "bunny" ? "bunny" : "mock";
}

export function emailProviderName(): EmailProviderName {
  const v = (process.env.EMAIL_PROVIDER ?? "mock").toLowerCase();
  return v === "resend" ? "resend" : "mock";
}

/** Absolute base URL for links embedded in emails. Defaults to localhost dev. */
export function appBaseUrl(): string {
  return process.env.APP_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
}

// --- Bunny Stream (only when VIDEO_PROVIDER=bunny) ---------------------------

export interface BunnyConfig {
  libraryId: string;
  apiKey: string;
  /** Signing key used to mint short-lived, token-authenticated playback URLs. */
  tokenAuthKey: string;
  /** Pull-zone hostname that serves the HLS playlist, e.g. vz-xxxx.b-cdn.net. */
  cdnHostname: string;
}

export function bunnyConfig(): BunnyConfig {
  return {
    libraryId: required("BUNNY_STREAM_LIBRARY_ID"),
    apiKey: required("BUNNY_STREAM_API_KEY"),
    tokenAuthKey: required("BUNNY_STREAM_TOKEN_AUTH_KEY"),
    cdnHostname: required("BUNNY_STREAM_CDN_HOSTNAME"),
  };
}

// --- Resend (only when EMAIL_PROVIDER=resend) --------------------------------

export interface ResendConfig {
  apiKey: string;
  /** Verified sender, e.g. "أ. خالد ماضي <noreply@yourdomain.com>". */
  from: string;
}

export function resendConfig(): ResendConfig {
  return {
    apiKey: required("RESEND_API_KEY"),
    from: required("EMAIL_FROM"),
  };
}

// --- Mock provider knobs -----------------------------------------------------

/** Placeholder MP4 the mock video provider hands back for playback. */
export function mockVideoPlaybackUrl(): string {
  return (
    process.env.MOCK_VIDEO_PLAYBACK_URL ??
    "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4"
  );
}
