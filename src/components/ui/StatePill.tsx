import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "pending" | "approved" | "rejected" | "locked" | "brand" | "neutral";

const tones: Record<Tone, string> = {
  pending: "bg-pending-bg text-pending",
  approved: "bg-approved-bg text-approved",
  rejected: "bg-rejected-bg text-rejected",
  locked: "bg-locked-bg text-locked",
  brand: "bg-brand-tint text-brand-ink",
  neutral: "bg-paper-sunk text-ink-2",
};

interface StatePillProps {
  tone: Tone;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
}

export function StatePill({ tone, children, icon, className }: StatePillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1",
        "text-[0.72rem] font-semibold leading-none tracking-[0.01em]",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
