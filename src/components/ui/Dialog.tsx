"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { CloseIcon } from "./icons";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** Visual accent of the header rule. */
  tone?: "brand" | "danger";
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  tone = "brand",
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocused.current = document.activeElement as HTMLElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Focus the panel for keyboard users.
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      lastFocused.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center p-4 sm:items-center"
      role="presentation"
    >
      <div
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px] motion-safe:animate-[fadeIn_0.2s_ease-out]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "relative w-full max-w-md rounded-xl border border-hairline bg-surface p-6 outline-none",
          "[box-shadow:var(--shadow-pop)] motion-safe:animate-[popIn_0.24s_cubic-bezier(0.16,1,0.3,1)]",
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span
              className={cn(
                "h-0.5 w-8 rounded-full",
                tone === "danger" ? "bg-rejected" : "bg-brand",
              )}
            />
            <h2 className="mt-2 font-display text-2xl leading-tight text-ink">{title}</h2>
            {description && (
              <p className="text-[0.88rem] leading-relaxed text-ink-2">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-md p-1.5 text-ink-3 hover:bg-paper-sunk hover:text-ink"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">{footer}</div>}
      </div>
    </div>
  );
}
