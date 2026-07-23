import Link from "next/link";
import { cn } from "@/lib/cn";
import { AtomIcon } from "@/components/ui/icons";

interface BrandProps {
  href?: string;
  className?: string;
  /** Hide the subtitle in tight headers. */
  compact?: boolean;
}

export function Brand({ href = "/", className, compact = false }: BrandProps) {
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-2.5", className)}
      aria-label="منصة الأستاذ خالد ماضي التعليمية — الصفحة الرئيسية"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-md border border-brand/25 bg-brand-tint text-brand transition-colors group-hover:bg-brand group-hover:text-white">
        <AtomIcon size={20} />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.15rem] font-bold text-ink">خالد ماضي</span>
        {!compact && (
          <span className="mt-1 text-[0.66rem] font-medium tracking-[0.02em] text-ink-3">
            الفيزياء · منصّة تعليمية
          </span>
        )}
      </span>
    </Link>
  );
}
