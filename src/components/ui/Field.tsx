"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { EyeIcon, EyeOffIcon } from "./icons";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  /** Optional leading icon (currentColor). */
  icon?: ReactNode;
  /** When true, plays a short horizontal shake on the input (wrong-value nudge). */
  shake?: boolean;
}

const inputBase =
  "w-full h-11 rounded-md border bg-surface px-3.5 text-[0.9rem] text-ink " +
  "placeholder:text-ink-3 transition-colors duration-150 " +
  "focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2";

export function Field({
  label,
  hint,
  error,
  icon,
  shake = false,
  className,
  type = "text",
  id,
  ...props
}: FieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword && show ? "text" : type;
  const hasIcon = Boolean(icon);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fieldId} className="text-[0.82rem] font-medium text-ink-2">
        {label}
      </label>
      <div className="relative">
        {hasIcon && (
          <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-ink-3">
            {icon}
          </span>
        )}
        <input
          id={fieldId}
          type={resolvedType}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={cn(
            inputBase,
            hasIcon && "ps-10",
            isPassword && "pe-10",
            shake && "animate-shake",
            error
              ? "border-rejected/60 focus-visible:outline-rejected"
              : "border-hairline-strong focus:border-brand",
            className,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            className="absolute inset-y-0 end-2.5 flex items-center rounded-sm px-1 text-ink-3 hover:text-ink-2"
          >
            {show ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
          </button>
        )}
      </div>
      {error ? (
        <p id={errorId} className="text-[0.78rem] text-rejected">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[0.78rem] text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
