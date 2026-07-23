// =============================================================================
// Identity + authorization guards.
//
// WHO ARE YOU  -> requireUser(): validated against the auth server, never from
//                 a client-supplied id. supabase.auth.getUser() re-verifies the
//                 JWT; auth.getSession() alone would trust an unverified cookie.
// ARE YOU ADMIN-> requireAdmin(): reads the caller's OWN profile row (allowed by
//                 the profiles_select_own RLS policy) and checks role. Because
//                 the role column is not client-writable (column grants in RLS),
//                 this value is trustworthy.
//
// Both throw HttpError, so route handlers wrapped in withRoute() turn a failed
// guard into the correct 401/403 automatically.
// =============================================================================

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { Errors } from "@/lib/http";
import type { Role } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  full_name: string;
}

/**
 * The verified caller plus a session-scoped Supabase client (RLS applies).
 * Reuse the returned `supabase` for the rest of the request instead of building
 * another one.
 */
export interface AuthContext {
  user: SessionUser;
  supabase: SupabaseClient;
}

/** Authenticated caller, or 401. Loads the profile so role is available. */
export async function requireUser(): Promise<AuthContext> {
  const supabase = await createServerSupabase();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw Errors.unauthorized();
  }

  // profiles_select_own lets a user read exactly their own row.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    // Authenticated in auth.users but no profile row: the handle_new_user
    // trigger should make this impossible. Treat as unauthorized, and log.
    console.error("[auth] authenticated user has no profile row", {
      userId: user.id,
      error: profileError?.message,
    });
    throw Errors.unauthorized("Account is not fully provisioned", "NO_PROFILE");
  }

  return {
    user: {
      id: profile.id,
      email: profile.email,
      role: profile.role as Role,
      full_name: profile.full_name,
    },
    supabase,
  };
}

/** Authenticated AND role=admin, or 403 (401 if not authenticated at all). */
export async function requireAdmin(): Promise<AuthContext> {
  const ctx = await requireUser();
  if (ctx.user.role !== "admin") {
    throw Errors.forbidden("Admin access required", "ADMIN_ONLY");
  }
  return ctx;
}
