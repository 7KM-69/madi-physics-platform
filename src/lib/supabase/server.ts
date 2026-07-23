// =============================================================================
// Supabase SSR client bound to the request's auth cookies.
//
// This is the SESSION client: it acts AS THE LOGGED-IN USER, so every query it
// runs is subject to Row Level Security. Use it for anything that should be
// gated by the caller's identity. Identity itself comes from getUser() (see
// src/lib/auth.ts), which re-validates the JWT against the auth server — never
// trust a client-supplied user id.
//
// This is NOT the service-role client. The service-role client (which bypasses
// RLS) lives in ./service.ts and is `import 'server-only'`.
// =============================================================================

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Build a request-scoped Supabase client. Must be called inside a request
 * (route handler / server action) because it reads the cookie store.
 *
 * `setAll` may be a no-op in contexts where the response headers are already
 * sent; that is expected and harmless — the middleware/route that can write
 * cookies will refresh the session.
 */
export async function createServerSupabase() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Called from a context where cookies can't be set (e.g. a plain
            // GET route that never refreshes the session). Safe to ignore.
          }
        },
      },
    },
  );
}
