// =============================================================================
// Supabase SSR session refresh.
//
// Server Components cannot write cookies, so a rotated access token would never
// persist without this. On every matched request we re-read the session with a
// request/response-bound Supabase client; @supabase/ssr refreshes an expiring
// token and writes the new cookies onto the forwarded response. Route-level auth
// still lives in the page guards (src/app/_data/session.ts) — this only keeps
// the session alive; it does not authorize.
// =============================================================================

import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Touch the session so an expiring token is refreshed and re-set as cookies.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: [
    // All routes except static assets and Next internals.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
