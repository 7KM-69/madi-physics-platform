// =============================================================================
// Page-level session + role guards (UI lane).
//
// The API routes use requireUser/requireAdmin from @/lib/auth, which THROW
// HttpError (turned into 401/403 JSON). Pages need to REDIRECT instead, so this
// module wraps the same session client with redirect-based guards.
//
// Identity always comes from supabase.auth.getUser() (re-verifies the JWT), then
// the caller's own profile row (readable under profiles_select_own RLS). Never
// trust a client-supplied id.
// =============================================================================

import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: Role;
}

/**
 * The verified caller, or null when unauthenticated / not yet provisioned.
 * Memoized per request (React cache): safe because it derives identity from the
 * request's own cookies and the memo dies with the request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createServerSupabase();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    role: profile.role as Role,
  };
});

/** Require a signed-in student. Admins are sent to their own dashboard. */
export async function requireStudentPage(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "admin") redirect("/admin");
  return user;
}

/** Require a signed-in admin. Students are sent to their own dashboard. */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
