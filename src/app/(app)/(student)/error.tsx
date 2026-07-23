"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { AlertTriangleIcon, LockIcon } from "@/components/ui/icons";

/**
 * Student-area error boundary. Distinguishes an auth failure (expired/absent
 * session → send to login) from a transient data/network failure (offer retry),
 * because the two need genuinely different actions.
 */
export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const message = `${error.message} ${error.digest ?? ""}`.toLowerCase();
  const isAuth =
    message.includes("auth") ||
    message.includes("unauthorized") ||
    message.includes("401") ||
    message.includes("session") ||
    message.includes("jwt");

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-16">
      {isAuth ? (
        <EmptyState
          tone="locked"
          icon={<LockIcon size={28} />}
          title="انتهت الجلسة"
          description="لأمان حسابك، انتهت صلاحية جلستك. سجّل الدخول من جديد لمتابعة محاضراتك."
          action={
            <Link
              href="/login"
              className="inline-flex h-11 items-center rounded-md bg-brand px-5 text-[0.9rem] font-medium text-white hover:bg-brand-strong"
            >
              تسجيل الدخول
            </Link>
          }
        />
      ) : (
        <EmptyState
          tone="pending"
          icon={<AlertTriangleIcon size={28} />}
          title="تعذّر تحميل المحتوى"
          description="حدث خطأ في الاتصال أثناء جلب البيانات. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة."
          action={
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={reset}>
                إعادة المحاولة
              </Button>
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center rounded-md px-3.5 text-[0.8rem] font-medium text-ink-2 hover:bg-paper-sunk hover:text-ink"
              >
                العودة إلى الأشهر
              </Link>
            </div>
          }
        />
      )}
    </div>
  );
}
