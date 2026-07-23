"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Brand } from "./Brand";
import { buttonClass } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { logoutAction } from "@/app/(auth)/actions";
import {
  CalendarIcon,
  CloseIcon,
  LayersIcon,
  LogOutIcon,
  MenuIcon,
  PlusIcon,
  UserIcon,
} from "@/components/ui/icons";

const links = [
  { href: "/admin", label: "لوحة التحكم", icon: LayersIcon, exact: true },
  { href: "/admin/requests", label: "طلبات الوصول", icon: UserIcon },
  { href: "/admin/months", label: "الأشهر", icon: CalendarIcon },
];

export function AdminHeader({ pendingCount }: { pendingCount: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const active = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-hairline bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5">
        <div className="flex items-center gap-3">
          <Brand href="/admin" compact />
          <span className="hidden rounded-full bg-ink px-2 py-0.5 text-[0.62rem] font-semibold tracking-wide text-paper sm:inline">
            لوحة المعلّم
          </span>
        </div>

        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "relative inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[0.88rem] font-medium transition-colors",
                active(l.href, l.exact)
                  ? "bg-brand-tint text-brand-ink"
                  : "text-ink-2 hover:bg-paper-sunk hover:text-ink",
              )}
            >
              <l.icon size={18} />
              {l.label}
              {l.href === "/admin/requests" && pendingCount > 0 && (
                <span className="num flex h-4 min-w-4 items-center justify-center rounded-full bg-pending px-1 text-[0.62rem] font-bold text-white tabular">
                  {pendingCount}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/admin/lectures/new" className={buttonClass("primary", "sm", "hidden sm:inline-flex")}>
            <PlusIcon size={16} />
            رفع محاضرة
          </Link>
          <form action={logoutAction} className="hidden lg:block">
            <button type="submit" aria-label="تسجيل الخروج" className="rounded-md p-2 text-ink-3 hover:bg-paper-sunk hover:text-ink">
              <LogOutIcon size={18} />
            </button>
          </form>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={open}
            className="rounded-md p-2 text-ink-2 hover:bg-paper-sunk lg:hidden"
          >
            {open ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-hairline bg-surface px-5 py-3 lg:hidden">
          <nav className="flex flex-col gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-between rounded-md px-3 py-2.5 text-[0.9rem] font-medium text-ink-2 hover:bg-paper-sunk hover:text-ink"
              >
                <span className="inline-flex items-center gap-2.5">
                  <l.icon size={18} />
                  {l.label}
                </span>
                {l.href === "/admin/requests" && pendingCount > 0 && (
                  <span className="num rounded-full bg-pending px-1.5 text-[0.68rem] font-bold text-white">{pendingCount}</span>
                )}
              </Link>
            ))}
            <Link href="/admin/lectures/new" onClick={() => setOpen(false)} className={buttonClass("primary", "sm", "mt-2 justify-center")}>
              <PlusIcon size={16} /> رفع محاضرة
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="mt-1 inline-flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-[0.9rem] font-medium text-ink-2 hover:bg-paper-sunk hover:text-ink">
                <LogOutIcon size={18} />
                تسجيل الخروج
              </button>
            </form>
          </nav>
        </div>
      )}
    </header>
  );
}
