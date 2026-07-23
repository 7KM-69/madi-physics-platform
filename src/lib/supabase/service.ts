// =============================================================================
// Service-role Supabase client. BYPASSES ALL RLS.
//
// `import 'server-only'` makes importing this into any client bundle a build
// error — the single most important guard in the codebase, because the
// service-role key is a master key to the entire database.
//
// Rules for every caller:
//   * Never pass a client-supplied identity to a query run with this client.
//     Derive the identity from the verified session, then filter by it.
//   * Only three things need this: (1) writing rows clients cannot write
//     (notifications), (2) reading/writing the private lecture-pdfs bucket,
//     (3) minting/inserting on behalf of an already-authorized admin action.
//   * Anything gated by the caller's identity should prefer the SESSION client
//     (./server.ts) so RLS stays a backstop.
// =============================================================================

import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseServiceRoleKey, supabaseUrl } from "@/lib/env";

let cached: SupabaseClient | null = null;

/**
 * Returns a singleton service-role client. Reused across invocations (a new
 * client per request wastes connections). No session persistence — this client
 * has no user and must never adopt one.
 */
export function createServiceSupabase(): SupabaseClient {
  if (cached) return cached;
  cached = createClient(supabaseUrl(), supabaseServiceRoleKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return cached;
}
