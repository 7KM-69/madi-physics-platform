import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Adds a hover lift; use only for interactive cards. */
  interactive?: boolean;
}

export function Card({ children, className, interactive, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-hairline bg-surface",
        "[box-shadow:var(--shadow-card)]",
        interactive &&
          "transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:[box-shadow:var(--shadow-lift)] hover:border-hairline-strong",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
