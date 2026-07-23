import Link from "next/link";
import type { MonthLectureItem } from "@/app/_data/student";
import { ChevronLeftIcon, PlayIcon, FileTextIcon } from "@/components/ui/icons";

export function LectureRow({ lecture }: { lecture: MonthLectureItem }) {
  return (
    <Link
      href={`/lectures/${lecture.id}`}
      className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-brand-tint/40 sm:px-5"
    >
      <span className="num flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface-2 text-[0.95rem] font-semibold text-ink-2 tabular transition-colors group-hover:border-brand/30 group-hover:text-brand">
        {String(lecture.sequenceNumber).padStart(2, "0")}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="truncate text-[0.98rem] font-semibold text-ink">{lecture.title}</h3>
        <div className="flex items-center gap-3 text-[0.78rem] text-ink-3">
          <span className="inline-flex items-center gap-1">
            <PlayIcon size={13} />
            {lecture.hasVideo ? "درس مصوّر" : "قيد التجهيز"}
          </span>
          <span className="inline-flex items-center gap-1">
            <FileTextIcon size={13} />
            <span className="num tabular">{lecture.pdfCount}</span> ملفات
          </span>
        </div>
      </div>

      <ChevronLeftIcon
        size={18}
        className="shrink-0 text-ink-3 transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:text-brand"
      />
    </Link>
  );
}
