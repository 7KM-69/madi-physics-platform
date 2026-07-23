import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon } from "./icons";

type AlertTone = "error" | "success" | "info" | "pending";

const config: Record<AlertTone, { cls: string; icon: ReactNode }> = {
  error: { cls: "bg-rejected-bg text-rejected border-rejected/25", icon: <AlertTriangleIcon size={18} /> },
  success: { cls: "bg-approved-bg text-approved border-approved/25", icon: <CheckCircleIcon size={18} /> },
  info: { cls: "bg-brand-tint text-brand-ink border-brand/20", icon: <InfoIcon size={18} /> },
  pending: { cls: "bg-pending-bg text-pending border-pending/25", icon: <InfoIcon size={18} /> },
};

interface AlertProps {
  tone: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
}

export function Alert({ tone, title, children, className }: AlertProps) {
  const { cls, icon } = config[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-md border p-3.5", cls, className)}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="flex flex-col gap-0.5 text-[0.85rem] leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="opacity-90">{children}</div>}
      </div>
    </div>
  );
}
