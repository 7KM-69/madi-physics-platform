"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { apiFetch } from "@/components/api";
import type { AdminQueueItem } from "@/app/_data/admin";
import { StatePill, type Tone } from "@/components/ui/StatePill";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { timeAgo } from "@/lib/format";
import {
  CheckIcon,
  CloseIcon,
  ShieldCheckIcon,
  SpinnerIcon,
  ClockIcon,
} from "@/components/ui/icons";

export type QueueItem = AdminQueueItem;

type Outcome = "approved" | "rejected" | "conflict";

const historyPill: Record<"approved" | "rejected", { tone: Tone; label: string }> = {
  approved: { tone: "approved", label: "مقبول" },
  rejected: { tone: "rejected", label: "مرفوض" },
};

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper-sunk text-[0.85rem] font-semibold text-ink-2">
      {name.slice(0, 1)}
    </span>
  );
}

export function RequestQueue({
  pending,
  history,
}: {
  pending: QueueItem[];
  history: QueueItem[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const decide = async (item: QueueItem, next: "approved" | "rejected") => {
    setBusyId(item.id);
    setErrors((prev) => {
      const { [item.id]: _removed, ...rest } = prev;
      return rest;
    });
    // The atomic decide RPC guards on status='pending': a row already decided
    // from another session returns NULL -> backend maps it to 409 ALREADY_DECIDED
    // -> the conflict state below.
    const res = await apiFetch(
      `/api/admin/access-requests/${item.id}/decide`,
      {
        method: "POST",
        body: JSON.stringify({ action: next === "approved" ? "approve" : "reject" }),
      },
    );
    setBusyId(null);

    if (res.ok) {
      setOutcomes((prev) => ({ ...prev, [item.id]: next }));
      // Pull the authoritative state (counts, history) once the row committed.
      router.refresh();
      return;
    }
    if (res.code === "ALREADY_DECIDED") {
      setOutcomes((prev) => ({ ...prev, [item.id]: "conflict" }));
      return;
    }
    setErrors((prev) => ({ ...prev, [item.id]: res.error }));
  };

  const dismiss = (id: string) => {
    setDismissed((prev) => new Set(prev).add(id));
    router.refresh();
  };

  const visiblePending = pending.filter((p) => !dismissed.has(p.id));
  const remaining = useMemo(
    () =>
      pending.filter(
        (p) => !dismissed.has(p.id) && !outcomes[p.id],
      ).length,
    [pending, dismissed, outcomes],
  );

  return (
    <div className="mt-8">
      {/* Tabs */}
      <div
        role="tablist"
        aria-label="حالة الطلبات"
        className="flex items-center gap-1 rounded-lg border border-hairline bg-surface-2 p-1"
      >
        <button
          role="tab"
          aria-selected={tab === "pending"}
          onClick={() => setTab("pending")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-[0.86rem] font-medium transition-colors",
            tab === "pending"
              ? "bg-surface text-ink shadow-[var(--shadow-card)]"
              : "text-ink-2 hover:text-ink",
          )}
        >
          قيد الانتظار
          {remaining > 0 && (
            <span className="num flex h-5 min-w-5 items-center justify-center rounded-full bg-pending px-1 text-[0.66rem] font-bold text-white tabular">
              {remaining}
            </span>
          )}
        </button>
        <button
          role="tab"
          aria-selected={tab === "history"}
          onClick={() => setTab("history")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-[0.86rem] font-medium transition-colors",
            tab === "history"
              ? "bg-surface text-ink shadow-[var(--shadow-card)]"
              : "text-ink-2 hover:text-ink",
          )}
        >
          السجلّ
          <span className="num text-[0.72rem] text-ink-3 tabular">
            {history.length}
          </span>
        </button>
      </div>

      {tab === "pending" ? (
        <div className="mt-5">
          {visiblePending.length === 0 || remaining === 0 ? (
            <div className={visiblePending.length === 0 ? "" : "mb-4"}>
              {visiblePending.length === 0 ? (
                <EmptyState
                  tone="neutral"
                  icon={<ShieldCheckIcon size={28} />}
                  title="لا طلبات قيد الانتظار"
                  description="راجعتَ كلّ الطلبات الحالية. سيظهر أي طلب جديد هنا فور وصوله، ويصلك تنبيه في الأعلى."
                />
              ) : (
                <Alert tone="success" title="تمّت معالجة كلّ الطلبات">
                  لم يعد هناك طلبٌ ينتظر قرارك. يمكنك مراجعة ما قرّرته في تبويب السجلّ.
                </Alert>
              )}
            </div>
          ) : null}

          {visiblePending.length > 0 && (
            <ul className="flex flex-col gap-3">
              {visiblePending.map((item) => {
                const outcome = outcomes[item.id];
                const busy = busyId === item.id;

                return (
                  <li
                    key={item.id}
                    className={cn(
                      "rounded-xl border bg-surface p-4 transition-colors duration-300 sm:p-5",
                      outcome === "approved" && "border-approved/25 bg-approved-bg/50",
                      outcome === "rejected" && "border-rejected/25 bg-rejected-bg/50",
                      outcome === "conflict" && "border-pending/30 bg-pending-bg/40",
                      !outcome && "border-hairline",
                    )}
                  >
                    <div className="flex items-center gap-4">
                      <Avatar name={item.studentName} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[0.95rem] font-semibold text-ink">
                          {item.studentName}
                        </span>
                        <span className="num truncate text-[0.78rem] text-ink-3 tabular">
                          {item.studentEmail}
                        </span>
                      </div>
                      <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                        <span className="text-[0.82rem] font-medium text-ink-2">
                          شهر {item.monthName}
                        </span>
                        <span className="num text-[0.72rem] text-ink-3 tabular">
                          {timeAgo(item.requestedAt)}
                        </span>
                      </div>
                    </div>

                    {/* month row on mobile */}
                    <div className="mt-3 flex items-center justify-between border-t border-hairline/70 pt-3 sm:hidden">
                      <span className="text-[0.82rem] font-medium text-ink-2">
                        شهر {item.monthName}
                      </span>
                      <span className="num text-[0.72rem] text-ink-3 tabular">
                        {timeAgo(item.requestedAt)}
                      </span>
                    </div>

                    {/* Action zone */}
                    <div className="mt-4 border-t border-hairline pt-4">
                      {!outcome ? (
                        <div className="flex flex-col gap-3">
                          {errors[item.id] && (
                            <Alert tone="error">{errors[item.id]}</Alert>
                          )}
                          <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decide(item, "approved")}
                            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-approved/25 bg-approved-bg text-[0.86rem] font-semibold text-approved transition-[transform,background-color,color] duration-150 hover:bg-approved hover:text-white active:scale-[0.98] disabled:opacity-50"
                          >
                            {busy ? (
                              <SpinnerIcon size={17} className="animate-spin" />
                            ) : (
                              <CheckIcon size={17} />
                            )}
                            موافقة
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decide(item, "rejected")}
                            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-rejected/25 bg-rejected-bg text-[0.86rem] font-semibold text-rejected transition-[transform,background-color,color] duration-150 hover:bg-rejected hover:text-white active:scale-[0.98] disabled:opacity-50"
                          >
                            <CloseIcon size={17} />
                            رفض
                          </button>
                          </div>
                        </div>
                      ) : outcome === "conflict" ? (
                        <div className="flex flex-col gap-3">
                          <Alert tone="pending" title="تعذّرت العملية">
                            بُتَّ في هذا الطلب مسبقاً من جلسة أخرى. حدِّث الطابور لعرض حالته الحالية.
                          </Alert>
                          <button
                            type="button"
                            onClick={() => dismiss(item.id)}
                            className="inline-flex h-9 w-fit items-center gap-2 rounded-md border border-hairline-strong bg-surface px-4 text-[0.82rem] font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
                          >
                            تحديث الطابور
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 motion-safe:animate-[popIn_0.24s_cubic-bezier(0.16,1,0.3,1)]">
                          <StatePill
                            tone={outcome}
                            icon={
                              outcome === "approved" ? (
                                <CheckIcon size={13} />
                              ) : (
                                <CloseIcon size={13} />
                              )
                            }
                          >
                            {outcome === "approved" ? "تمّت الموافقة" : "تمّ الرفض"}
                          </StatePill>
                          <span className="text-[0.8rem] text-ink-3">
                            {outcome === "approved"
                              ? "أصبح الشهر متاحاً للطالب الآن."
                              : "لن يُفتح الشهر. يمكن للطالب إعادة الطلب."}
                          </span>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="mt-5">
          {history.length === 0 ? (
            <EmptyState
              tone="neutral"
              icon={<ClockIcon size={28} />}
              title="لا سجلّ بعد"
              description="ستظهر هنا كلّ الطلبات التي وافقتَ عليها أو رفضتها."
            />
          ) : (
            <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
              {history.map((item) => {
                const p = historyPill[item.status as "approved" | "rejected"];
                return (
                  <li key={item.id} className="flex flex-col gap-3 px-4 py-4 sm:px-5">
                    <div className="flex items-center gap-4">
                      <Avatar name={item.studentName} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[0.92rem] font-semibold text-ink">
                          {item.studentName}
                        </span>
                        <span className="truncate text-[0.78rem] text-ink-3">
                          شهر {item.monthName}
                        </span>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {p && <StatePill tone={p.tone}>{p.label}</StatePill>}
                        {item.decidedAt && (
                          <span className="num text-[0.7rem] text-ink-3 tabular">
                            {timeAgo(item.decidedAt)}
                          </span>
                        )}
                      </div>
                    </div>
                    {item.status === "rejected" && item.adminNote && (
                      <div className="ps-[3.75rem]">
                        <Alert tone="error" title="ملاحظة القرار">
                          {item.adminNote}
                        </Alert>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
