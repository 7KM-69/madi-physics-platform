"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Brand } from "./Brand";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { logoutAction } from "@/app/(auth)/actions";
import {
  BellIcon,
  LayersIcon,
  LogOutIcon,
  MenuIcon,
  CloseIcon,
} from "@/components/ui/icons";

const links = [{ href: "/dashboard", label: "الأشهر", icon: LayersIcon }];

interface StudentHeaderProps {
  studentName: string;
  unread: number;
}

export function StudentHeader({ studentName, unread }: StudentHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname.startsWith(href.split("/").slice(0, 2).join("/"));

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-hairline bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5">
        <Brand compact />

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[0.88rem] font-medium transition-colors",
                  active ? "bg-brand-tint text-brand-ink" : "text-ink-2 hover:bg-paper-sunk hover:text-ink",
                )}
              >
                <l.icon size={18} />
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <Link
            href="/notifications"
            aria-label={`الإشعارات${unread ? ` (${unread} غير مقروءة)` : ""}`}
            className={cn(
              "relative rounded-md p-2 text-ink-2 transition-colors hover:bg-paper-sunk hover:text-ink",
              pathname.startsWith("/notifications") && "bg-brand-tint text-brand-ink",
            )}
          >
            <BellIcon size={20} />
            {unread > 0 && (
              <span className="num absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rejected px-1 text-[0.62rem] font-bold text-white tabular">
                {unread}
              </span>
            )}
          </Link>

          <div className="hidden items-center gap-2 border-s border-hairline ps-3 md:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-sunk text-[0.72rem] font-semibold text-ink-2">
              {studentName.slice(0, 1)}
            </span>
            <span className="text-[0.82rem] font-medium text-ink">{studentName.split(" ")[0]}</span>
            <form action={logoutAction}>
              <button type="submit" aria-label="تسجيل الخروج" className="rounded-md p-1.5 text-ink-3 hover:bg-paper-sunk hover:text-ink">
                <LogOutIcon size={18} />
              </button>
            </form>
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={open}
            className="rounded-md p-2 text-ink-2 hover:bg-paper-sunk md:hidden"
          >
            {open ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-hairline bg-paper px-5 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-2.5 rounded-md px-3 py-2.5 text-[0.9rem] font-medium text-ink-2 hover:bg-paper-sunk hover:text-ink"
              >
                <l.icon size={18} />
                {l.label}
              </Link>
            ))}
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-[0.9rem] font-medium text-ink-2 hover:bg-paper-sunk hover:text-ink"
              >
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
