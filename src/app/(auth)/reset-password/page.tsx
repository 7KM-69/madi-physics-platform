import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";

export default function ResetPasswordPage() {
  return (
    <div className="flex flex-col gap-7">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">إعادة تعيين كلمة المرور</h1>
        <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-2">
          أدخل بريدك الإلكتروني وسنرسل لك رابطاً لإعادة تعيين كلمة المرور.
        </p>
      </div>
      <AuthForm mode="reset" />
      <p className="text-[0.88rem] text-ink-2">
        تذكّرت كلمة المرور؟{" "}
        <Link href="/login" className="font-semibold text-brand hover:text-brand-strong">
          العودة لتسجيل الدخول
        </Link>
      </p>
    </div>
  );
}
