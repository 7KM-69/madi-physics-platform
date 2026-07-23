import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";

export default function LoginPage() {
  return (
    <div className="flex flex-col gap-7">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">أهلاً بعودتك</h1>
        <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-2">
          سجّل الدخول لمتابعة محاضرات الأشهر التي اشتركت بها.
        </p>
      </div>
      <AuthForm mode="login" />
      <p className="text-[0.88rem] text-ink-2">
        لا تملك حساباً؟{" "}
        <Link href="/signup" className="font-semibold text-brand hover:text-brand-strong">
          أنشئ حساباً جديداً
        </Link>
      </p>
    </div>
  );
}
