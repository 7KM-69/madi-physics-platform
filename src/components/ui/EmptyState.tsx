import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: "neutral" | "locked" | "pending";
  className?: string;
}

const toneMap = {
  neutral: "bg-brand-tint text-brand",
  locked: "bg-locked-bg text-locked",
  pending: "bg-pending-bg text-pending",
};

export function EmptyState({ icon, title, description, action, tone = "neutral", className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "relative flex flex-col items-center gap-4 overflow-hidden rounded-xl border border-hairline bg-surface px-6 py-14 text-center",
        className,
      )}
    >
      <div className="graph-paper-fine pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
      <span className={cn("relative flex h-14 w-14 items-center justify-center rounded-xl", toneMap[tone])}>
        {icon}
      </span>
      <div className="relative flex max-w-sm flex-col gap-1.5">
        <h3 className="font-display text-xl font-bold text-ink">{title}</h3>
        {description && <p className="text-[0.9rem] leading-relaxed text-ink-2">{description}</p>}
      </div>
      {action && <div className="relative mt-1">{action}</div>}
    </div>
  );
}
