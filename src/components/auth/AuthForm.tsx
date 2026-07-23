"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import {
  loginAction,
  signupAction,
  resetAction,
  type AuthState,
} from "@/app/(auth)/actions";
import { MailIcon, LockIcon, UserIcon, SpinnerIcon, CheckCircleIcon } from "@/components/ui/icons";

type Mode = "login" | "signup" | "reset";

const initial: AuthState = {};

const actions = {
  login: loginAction,
  signup: signupAction,
  reset: resetAction,
} as const;

// Wired to Supabase Auth via server actions. On success the action establishes
// the SSR session and redirects by role; on failure it returns Arabic errors
// (field-level and form-level) which this form renders. The reset flow returns
// notice === "sent" and shows the check-your-mail confirmation state.
export function AuthForm({ mode }: { mode: Mode }) {
  const [state, formAction, pending] = useActionState(actions[mode], initial);
  const errors = state.fieldErrors ?? {};

  // Controlled inputs — React 19 auto-resets an uncontrolled form after a form
  // action runs, which would wipe the email + password on a failed login. Owning
  // the values here keeps them in place so the user only fixes what's wrong.
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // A wrong password nudges the password box instead of clearing it. Re-trigger
  // on every failed attempt (each action return is a fresh `state` object).
  const [shake, setShake] = useState(false);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (state.error || errors.password) {
      setShake(false);
      // next frame so the class re-adds and the animation restarts
      const raf = requestAnimationFrame(() => setShake(true));
      const off = setTimeout(() => setShake(false), 500);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(off);
      };
    }
  }, [state, errors.password]);

  if (mode === "reset" && state.notice === "sent") {
    return (
      <div className="flex flex-col items-start gap-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-approved-bg text-approved">
          <CheckCircleIcon size={26} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">تفقّد بريدك الإلكتروني</h2>
          <p className="mt-2 text-[0.9rem] leading-relaxed text-ink-2">
            إن كان هذا البريد مسجّلاً لدينا، فقد أرسلنا إليه رابط إعادة تعيين كلمة المرور. إن لم يصلك خلال دقائق، تحقّق من مجلّد الرسائل غير المرغوبة.
          </p>
        </div>
        <Link href="/login" className="text-[0.88rem] font-medium text-brand hover:text-brand-strong">
          العودة إلى تسجيل الدخول
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.notice && state.notice !== "sent" && (
        <Alert tone="success">{state.notice}</Alert>
      )}

      {mode === "signup" && (
        <Field
          label="الاسم الكامل"
          name="full_name"
          placeholder="مثال: يوسف الحاج علي"
          autoComplete="name"
          icon={<UserIcon size={18} />}
          error={errors.full_name}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
      )}

      <Field
        label="البريد الإلكتروني"
        name="email"
        type="email"
        inputMode="email"
        dir="ltr"
        className="text-start"
        placeholder="you@example.com"
        autoComplete="email"
        icon={<MailIcon size={18} />}
        error={errors.email}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      {mode !== "reset" && (
        <Field
          label="كلمة المرور"
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          icon={<LockIcon size={18} />}
          hint={mode === "signup" ? "٨ أحرف على الأقل." : undefined}
          error={errors.password}
          shake={shake}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      )}

      {mode === "login" && (
        <div className="-mt-1 flex justify-start">
          <Link href="/reset-password" className="text-[0.82rem] font-medium text-brand hover:text-brand-strong">
            نسيت كلمة المرور؟
          </Link>
        </div>
      )}

      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending && <SpinnerIcon size={18} className="animate-spin" />}
        {mode === "login" && (pending ? "جارٍ الدخول…" : "تسجيل الدخول")}
        {mode === "signup" && (pending ? "جارٍ إنشاء الحساب…" : "إنشاء الحساب")}
        {mode === "reset" && (pending ? "جارٍ الإرسال…" : "إرسال رابط الاستعادة")}
      </Button>
    </form>
  );
}
