"use server";

// =============================================================================
// Auth server actions. These run on the server, so signInWithPassword / signUp
// set the Supabase session cookies (Server Actions may write cookies), and the
// SSR session is established before we redirect. Identity + role are read back
// from the DB to route the user to the right home.
// =============================================================================

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { appBaseUrl } from "@/lib/env";

export interface AuthState {
  error?: string;
  fieldErrors?: Record<string, string>;
  notice?: string;
}

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function roleHome(): Promise<string> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/dashboard";
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  return profile?.role === "admin" ? "/admin" : "/dashboard";
}

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const fieldErrors: Record<string, string> = {};
  if (!email) fieldErrors.email = "البريد الإلكتروني مطلوب.";
  else if (!emailRe.test(email)) fieldErrors.email = "صيغة البريد الإلكتروني غير صحيحة.";
  if (!password) fieldErrors.password = "كلمة المرور مطلوبة.";
  if (Object.keys(fieldErrors).length) {
    return { fieldErrors, error: "يرجى تصحيح الحقول المُظلّلة بالأسفل." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const msg =
      error.code === "email_not_confirmed"
        ? "يرجى تأكيد بريدك الإلكتروني قبل تسجيل الدخول."
        : "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
    return { error: msg };
  }

  redirect(await roleHome());
}

export async function signupAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const fieldErrors: Record<string, string> = {};
  if (!fullName) fieldErrors.full_name = "الاسم الكامل مطلوب.";
  if (!email) fieldErrors.email = "البريد الإلكتروني مطلوب.";
  else if (!emailRe.test(email)) fieldErrors.email = "صيغة البريد الإلكتروني غير صحيحة.";
  if (!password) fieldErrors.password = "كلمة المرور مطلوبة.";
  else if (password.length < 8) fieldErrors.password = "يجب ألّا تقلّ كلمة المرور عن ٨ أحرف.";
  if (Object.keys(fieldErrors).length) {
    return { fieldErrors, error: "يرجى تصحيح الحقول المُظلّلة بالأسفل." };
  }

  const supabase = await createServerSupabase();
  // full_name MUST ride in options.data — the handle_new_user trigger reads it
  // to populate profiles.full_name (used for the admin view + PDF watermark).
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

  if (error) {
    const msg =
      error.code === "user_already_exists" || error.message.includes("already")
        ? "هذا البريد الإلكتروني مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك."
        : "تعذّر إنشاء الحساب. حاول مرّة أخرى.";
    return { error: msg };
  }

  // Confirmation disabled → signUp already returns a session. Redirect straight
  // in. Confirmation enabled → no session; tell the student to check their mail.
  if (data.session) {
    redirect("/dashboard");
  }
  return {
    notice:
      "أنشأنا حسابك. تحقّق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول.",
  };
}

export async function resetAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email || !emailRe.test(email)) {
    return { fieldErrors: { email: "أدخل بريداً إلكترونياً صحيحاً." } };
  }

  const supabase = await createServerSupabase();
  // Errors are swallowed on purpose: never reveal whether an email is registered.
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appBaseUrl()}/reset-password`,
  });

  return { notice: "sent" };
}

export async function logoutAction(): Promise<void> {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/login");
}
