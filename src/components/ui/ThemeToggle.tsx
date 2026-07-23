"use client";

import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "@/components/ui/icons";

type Theme = "light" | "dark";

/**
 * Light/dark switch. The actual theme is set before paint by the inline script
 * in the root layout (no flash); this button reads the current value on mount
 * and flips it, persisting the choice to localStorage.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const current = (document.documentElement.getAttribute("data-theme") as Theme) || "light";
    setTheme(current);
    setMounted(true);
  }, []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    const root = document.documentElement;
    root.setAttribute("data-theme", next);
    root.style.colorScheme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* storage blocked — the toggle still works for this session */
    }
  };

  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "التبديل إلى الوضع النهاري" : "التبديل إلى الوضع الليلي"}
      title={dark ? "الوضع النهاري" : "الوضع الليلي"}
      className={
        "flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink-2 transition-colors hover:border-hairline-strong hover:text-ink " +
        (className ?? "")
      }
    >
      {/* Before mount, render a stable neutral icon to avoid hydration mismatch. */}
      {mounted && dark ? <SunIcon size={18} /> : <MoonIcon size={18} />}
    </button>
  );
}
