"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { apiFetch } from "@/components/api";
import type { AdminMonthCard } from "@/app/_data/admin";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { StatePill } from "@/components/ui/StatePill";
import {
  BookOpenIcon,
  ChevronLeftIcon,
  PlusIcon,
} from "@/components/ui/icons";

function Switch({
  on,
  onToggle,
  disabled,
  label,
}: {
  on: boolean;
  onToggle: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-60",
        on ? "bg-brand" : "bg-hairline-strong",
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white shadow-sm transition-all duration-200",
          on ? "start-[22px]" : "start-[3px]",
        )}
      />
    </button>
  );
}

export function MonthsManager({ months }: { months: AdminMonthCard[] }) {
  const router = useRouter();
  const [list, setList] = useState<AdminMonthCard[]>(months);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNumber, setNewNumber] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Re-sync when the server component hands down fresh data (after refresh).
  useEffect(() => {
    setList(months);
  }, [months]);

  const openCount = list.filter((m) => m.isOpen).length;
  // Keep a new month in the same school year as the existing set.
  const defaultYear = months[0]?.year ?? new Date().getFullYear();

  const toggle = async (m: AdminMonthCard) => {
    const next = !m.isOpen;
    setBusyId(m.id);
    // optimistic
    setList((prev) =>
      prev.map((x) => (x.id === m.id ? { ...x, isOpen: next } : x)),
    );
    const res = await apiFetch(`/api/admin/months/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_open_for_requests: next }),
    });
    setBusyId(null);
    if (res.ok) {
      router.refresh();
      return;
    }
    // revert on failure
    setList((prev) =>
      prev.map((x) => (x.id === m.id ? { ...x, isOpen: m.isOpen } : x)),
    );
  };

  const create = async () => {
    const num = Number(newNumber);
    if (!newName.trim() || !num || num < 1 || num > 12) {
      setCreateError("أدخل اسم الشهر ورقمه (1 إلى 12).");
      return;
    }
    setCreating(true);
    setCreateError(null);
    const res = await apiFetch("/api/admin/months", {
      method: "POST",
      body: JSON.stringify({
        year: defaultYear,
        month_number: num,
        display_name: newName.trim(),
      }),
    });
    setCreating(false);
    if (res.ok) {
      setNewName("");
      setNewNumber("");
      setCreateOpen(false);
      router.refresh();
      return;
    }
    setCreateError(
      res.code === "MONTH_EXISTS"
        ? "هذا الشهر موجود مسبقاً في هذه السنة."
        : "تعذّرت إضافة الشهر. حاول مرّة أخرى.",
    );
  };

  const closeCreate = () => {
    if (creating) return;
    setCreateOpen(false);
    setCreateError(null);
  };

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.85rem] text-ink-2">
          <span className="num tabular font-semibold text-ink">{openCount}</span> من{" "}
          <span className="num tabular">{list.length}</span> شهراً مفتوحة حالياً للطلب.
        </p>
        <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
          <PlusIcon size={16} />
          إضافة شهر
        </Button>
      </div>

      <ul className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((m) => {
          const open = m.isOpen;
          return (
            <li
              key={m.id}
              className={cn(
                "group relative flex flex-col overflow-hidden rounded-lg border bg-surface p-5 transition-colors duration-200",
                open ? "border-brand/25" : "border-hairline bg-surface-2",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "num pointer-events-none absolute -top-3 start-3 select-none text-[4.5rem] font-bold leading-none tabular",
                  open ? "text-brand/10" : "text-ink/[0.05]",
                )}
              >
                {String(m.monthNumber).padStart(2, "0")}
              </span>

              <div className="relative flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="text-[0.72rem] font-medium text-ink-3">
                    الشهر {m.monthNumber}
                  </span>
                  <h3 className="font-display text-2xl font-bold text-ink">
                    {m.displayName}
                  </h3>
                </div>
                <StatePill tone={open ? "brand" : "locked"}>
                  {open ? "مفتوح" : "مغلق"}
                </StatePill>
              </div>

              <div className="relative mt-4 flex items-center gap-1.5 text-[0.82rem] text-ink-2">
                <BookOpenIcon size={16} className="text-ink-3" />
                {m.publishedCount > 0 ? (
                  <span>
                    <span className="num tabular font-medium text-ink">
                      {m.publishedCount}
                    </span>{" "}
                    محاضرة منشورة
                  </span>
                ) : (
                  <span>لا محاضرات بعد</span>
                )}
              </div>

              <div className="relative mt-5 flex items-center justify-between border-t border-hairline pt-4">
                <div className="flex items-center gap-2.5">
                  <Switch
                    on={open}
                    disabled={busyId === m.id}
                    onToggle={() => toggle(m)}
                    label={`فتح شهر ${m.displayName} للطلبات`}
                  />
                  <span className="text-[0.8rem] font-medium text-ink-2">
                    {open ? "يستقبل الطلبات" : "لا يستقبل الطلبات"}
                  </span>
                </div>
                <Link
                  href={`/admin/months/${m.id}`}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.8rem] font-semibold text-brand transition-colors hover:text-brand-strong"
                >
                  المحاضرات
                  <ChevronLeftIcon size={15} />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={createOpen}
        onClose={closeCreate}
        title="إضافة شهر"
        description="أضِف شهراً جديداً إلى السنة الدراسية. يمكنك فتحه للطلبات مباشرةً ثم رفع محاضراته لاحقاً."
        footer={
          <>
            <Button onClick={create} disabled={creating}>
              {creating ? "جارٍ الإضافة…" : "إضافة الشهر"}
            </Button>
            <Button variant="ghost" onClick={closeCreate} disabled={creating}>
              إلغاء
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {createError && <Alert tone="error">{createError}</Alert>}
          <Field
            label="اسم الشهر"
            placeholder="مثال: يناير"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Field
            label="رقم الشهر"
            type="number"
            min={1}
            max={12}
            placeholder="1 إلى 12"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
          />
        </div>
      </Dialog>
    </>
  );
}
