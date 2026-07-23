"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { MonthCardData, MonthState } from "@/app/_data/student";
import { apiFetch } from "@/components/api";
import { Button, buttonClass } from "@/components/ui/Button";
import { StatePill, type Tone } from "@/components/ui/StatePill";
import { Dialog } from "@/components/ui/Dialog";
import { Alert } from "@/components/ui/Alert";
import {
  ChevronLeftIcon,
  ClockIcon,
  LockIcon,
  CheckIcon,
  BookOpenIcon,
  SpinnerIcon,
} from "@/components/ui/icons";

function pill(state: MonthState): { tone: Tone; label: string; icon: React.ReactNode } {
  switch (state) {
    case "approved":
      return { tone: "approved", label: "مفتوح", icon: <CheckIcon size={13} /> };
    case "pending":
      return { tone: "pending", label: "قيد المراجعة", icon: <ClockIcon size={13} /> };
    case "rejected":
      return { tone: "rejected", label: "لم يُقبل", icon: null };
    case "locked":
      return { tone: "locked", label: "غير متاح بعد", icon: <LockIcon size={13} /> };
    default:
      return { tone: "neutral", label: "متاح للطلب", icon: null };
  }
}

export function MonthCard({ month }: { month: MonthCardData }) {
  const router = useRouter();
  const [status, setStatus] = useState<MonthState>(month.state);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [justRequested, setJustRequested] = useState(false);

  const state = pill(status);
  const isApproved = status === "approved";

  const confirmRequest = async () => {
    setSubmitting(true);
    setDialogError(null);
    const res = await apiFetch(`/api/months/${month.id}/access-requests`, {
      method: "POST",
    });
    setSubmitting(false);

    if (res.ok || res.code === "ALREADY_REQUESTED") {
      // 201 created, or 409 because a live request already exists — either way
      // the effective state the student should now see is "pending".
      setStatus("pending");
      setDialogOpen(false);
      setJustRequested(true);
      router.refresh();
      return;
    }

    setDialogError(
      res.code === "MONTH_CLOSED"
        ? "أُغلق هذا الشهر للطلبات. تواصَل مع الأستاذ."
        : res.code === "MONTH_NOT_FOUND"
          ? "لم يعد هذا الشهر متاحاً."
          : "تعذّر إرسال الطلب. حاول مرّة أخرى.",
    );
  };

  const closeDialog = () => {
    if (submitting) return;
    setDialogOpen(false);
    setDialogError(null);
  };

  const countLine = (() => {
    if (status === "approved") {
      return (month.lectureCount ?? 0) > 0 ? (
        <span>
          <span className="num tabular font-medium text-ink">{month.lectureCount}</span> محاضرة
        </span>
      ) : (
        <span>لم تُضَف محاضرات بعد</span>
      );
    }
    if (status === "pending") return <span>يُراجع الأستاذ طلبك</span>;
    if (status === "locked") return <span>لم يُفتح هذا الشهر بعد</span>;
    return <span>يُفتح المحتوى بعد موافقة الأستاذ</span>;
  })();

  return (
    <>
      <div
        className={cn(
          "group relative flex flex-col overflow-hidden rounded-lg border bg-surface p-5 transition-[transform,box-shadow,border-color] duration-200",
          isApproved
            ? "border-brand/25 hover:-translate-y-0.5 hover:[box-shadow:var(--shadow-lift)]"
            : status === "locked"
              ? "border-hairline bg-surface-2"
              : "border-hairline hover:-translate-y-0.5 hover:[box-shadow:var(--shadow-card)]",
        )}
      >
        {/* ghost sequence numeral */}
        <span
          aria-hidden="true"
          className={cn(
            "num pointer-events-none absolute -top-3 start-3 select-none text-[4.5rem] font-bold leading-none tabular",
            isApproved ? "text-brand/10" : "text-ink/[0.05]",
          )}
        >
          {String(month.monthNumber).padStart(2, "0")}
        </span>

        <div className="relative flex items-start justify-between">
          <div className="flex flex-col">
            <span className="text-[0.72rem] font-medium text-ink-3">الشهر {month.monthNumber}</span>
            <h3 className="font-display text-2xl font-bold text-ink">{month.displayName}</h3>
          </div>
          <StatePill tone={state.tone} icon={state.icon}>
            {state.label}
          </StatePill>
        </div>

        <div className="relative mt-4 flex items-center gap-1.5 text-[0.82rem] text-ink-2">
          <BookOpenIcon size={16} className="text-ink-3" />
          {countLine}
        </div>

        {status === "rejected" && month.adminNote && (
          <div className="relative mt-4">
            <Alert tone="error" title="ملاحظة الأستاذ">
              {month.adminNote}
            </Alert>
          </div>
        )}

        {justRequested && (
          <div className="relative mt-4">
            <Alert tone="success">تم إرسال طلبك. سيصلك إشعار عند مراجعته.</Alert>
          </div>
        )}

        <div className="relative mt-5 border-t border-hairline pt-4">
          {status === "approved" && (
            <Link href={`/months/${month.id}`} className={buttonClass("secondary", "sm", "w-full justify-between")}>
              <span className="inline-flex items-center gap-2">
                <BookOpenIcon size={16} />
                دخول الشهر
              </span>
              <ChevronLeftIcon size={16} />
            </Link>
          )}

          {status === "none" && (
            <Button size="sm" className="w-full" onClick={() => setDialogOpen(true)}>
              طلب الوصول
            </Button>
          )}

          {status === "pending" && !justRequested && (
            <p className="flex items-center justify-center gap-2 text-[0.82rem] font-medium text-pending">
              <ClockIcon size={16} />
              بانتظار موافقة الأستاذ
            </p>
          )}

          {status === "rejected" && (
            <Button size="sm" variant="secondary" className="w-full" onClick={() => setDialogOpen(true)}>
              إعادة إرسال الطلب
            </Button>
          )}

          {status === "locked" && (
            <p className="flex items-center justify-center gap-2 text-[0.82rem] text-ink-3">
              <LockIcon size={15} />
              يفتح الأستاذ هذا الشهر لاحقاً
            </p>
          )}
        </div>
      </div>

      <Dialog
        open={dialogOpen}
        onClose={closeDialog}
        title={`طلب الوصول إلى ${month.displayName}`}
        description="سيراجع الأستاذ طلبك بعد تأكيد الدفع خارج المنصّة (تحويل بنكي أو محفظة)، ثم يفتح لك محتوى الشهر."
        footer={
          <>
            <Button onClick={confirmRequest} disabled={submitting}>
              {submitting && <SpinnerIcon size={16} className="animate-spin" />}
              {submitting ? "جارٍ الإرسال…" : "تأكيد الطلب"}
            </Button>
            <Button variant="ghost" onClick={closeDialog} disabled={submitting}>
              إلغاء
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {dialogError && <Alert tone="error">{dialogError}</Alert>}
          <Alert tone="info">
            لا يتمّ الدفع داخل المنصّة. بعد إرسال الطلب، تواصَل مع الأستاذ عبر واتساب لتأكيد التحويل.
          </Alert>
        </div>
      </Dialog>
    </>
  );
}
