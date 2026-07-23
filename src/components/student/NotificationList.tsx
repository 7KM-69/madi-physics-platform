"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { NotificationItem } from "@/app/_data/student";
import { apiFetch } from "@/components/api";
import { EmptyState } from "@/components/ui/EmptyState";
import { timeAgo } from "@/lib/format";
import {
  BellIcon,
  BookOpenIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  ChevronLeftIcon,
} from "@/components/ui/icons";

function iconFor(type: NotificationItem["type"]) {
  switch (type) {
    case "request_approved":
      return { node: <CheckCircleIcon size={18} />, cls: "bg-approved-bg text-approved" };
    case "request_rejected":
      return { node: <AlertTriangleIcon size={18} />, cls: "bg-rejected-bg text-rejected" };
    default:
      return { node: <BookOpenIcon size={18} />, cls: "bg-brand-tint text-brand" };
  }
}

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [markingAll, setMarkingAll] = useState(false);

  const unread = list.filter((n) => !n.isRead);

  const markRead = async (id: string) => {
    // Optimistic; the PATCH is own-row + is_read-only (RLS/column grant).
    setList((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    const res = await apiFetch(`/api/notifications/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_read: true }),
    });
    if (res.ok) router.refresh();
  };

  const markAll = async () => {
    if (unread.length === 0) return;
    setMarkingAll(true);
    setList((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await Promise.all(
      unread.map((n) =>
        apiFetch(`/api/notifications/${n.id}`, {
          method: "PATCH",
          body: JSON.stringify({ is_read: true }),
        }),
      ),
    );
    setMarkingAll(false);
    router.refresh();
  };

  if (list.length === 0) {
    return (
      <EmptyState
        icon={<BellIcon size={28} />}
        title="لا إشعارات بعد"
        description="ستصلك هنا إشعارات الموافقة على طلباتك وكلّ محاضرة جديدة تُنشر في أشهرك المفتوحة."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-[0.85rem] text-ink-2">
          <span className="num tabular font-semibold text-ink">{unread.length}</span> غير مقروءة
        </p>
        <button
          type="button"
          onClick={markAll}
          disabled={unread.length === 0 || markingAll}
          className="text-[0.82rem] font-medium text-brand transition-colors hover:text-brand-strong disabled:cursor-default disabled:text-ink-3"
        >
          تعليم الكلّ كمقروء
        </button>
      </div>

      <ul className="flex flex-col gap-2.5">
        {list.map((n) => {
          const ic = iconFor(n.type);
          return (
            <li key={n.id}>
              <Link
                href={n.href}
                onClick={() => {
                  if (!n.isRead) void markRead(n.id);
                }}
                className={cn(
                  "group flex items-start gap-3.5 rounded-xl border p-4 transition-colors sm:p-5",
                  n.isRead
                    ? "border-hairline bg-surface hover:border-hairline-strong"
                    : "border-brand/20 bg-brand-tint/40 hover:bg-brand-tint/60",
                )}
              >
                <span className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", ic.cls)}>
                  {ic.node}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    {!n.isRead && (
                      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                    )}
                    <h3 className={cn("truncate text-[0.92rem]", n.isRead ? "font-medium text-ink" : "font-semibold text-ink")}>
                      {n.title}
                    </h3>
                  </div>
                  {n.body && (
                    <p className="text-[0.82rem] leading-relaxed text-ink-2">{n.body}</p>
                  )}
                  <span className="num text-[0.72rem] text-ink-3 tabular">{timeAgo(n.createdAt)}</span>
                </div>
                <ChevronLeftIcon
                  size={18}
                  className="mt-1 shrink-0 text-ink-3 transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:text-brand"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
