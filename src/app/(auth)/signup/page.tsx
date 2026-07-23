import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";

export default function SignupPage() {
  return (
    <div className="flex flex-col gap-7">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">أنشئ حسابك</h1>
        <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-2">
          الحساب يُنشأ فوراً. بعد ذلك تطلب الوصول إلى الشهر الذي تريد دراسته.
        </p>
      </div>
      <AuthForm mode="signup" />
      <p className="text-[0.88rem] text-ink-2">
        لديك حساب بالفعل؟{" "}
        <Link href="/login" className="font-semibold text-brand hover:text-brand-strong">
          سجّل الدخول
        </Link>
      </p>
    </div>
  );
}
