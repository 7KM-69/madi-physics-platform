"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { LecturePdfItem } from "@/app/_data/student";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  ExpandIcon,
  FileTextIcon,
  MinimizeIcon,
  MinusIcon,
  NoDownloadIcon,
  PlusIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";

const MIN_ZOOM = 100;
const MAX_ZOOM = 250;
const STEP = 25;

/**
 * Inline multi-PDF viewer. Each file streams from the watermarked view route
 * (bytes carry THIS student's name/email) — no download button, no permanent
 * URL. Zoom widens the iframe so the browser re-renders the page crisply (no
 * re-fetch of the watermarked bytes); fullscreen gives a full-page read.
 * `#toolbar=0` hides the native PDF chrome (which includes a download button).
 */
export function LecturePdfs({
  lectureId,
  pdfs,
}: {
  lectureId: string;
  pdfs: LecturePdfItem[];
}) {
  const [activeId, setActiveId] = useState<string | null>(pdfs[0]?.id ?? null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [fullscreen, setFullscreen] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.();
  }, []);

  if (pdfs.length === 0) {
    return (
      <EmptyState
        icon={<FileTextIcon size={26} />}
        title="لا ملفات لهذه المحاضرة"
        description="لم يُرفق الأستاذ ملفات PDF لهذه المحاضرة بعد."
      />
    );
  }

  const viewSrc = (pdfId: string) =>
    `/api/lectures/${lectureId}/pdfs/${pdfId}/view#toolbar=0&navpanes=0&view=FitH`;

  return (
    <div className="flex flex-col gap-4">
      {/* file tabs */}
      {pdfs.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {pdfs.map((p) => {
            const active = p.id === activeId;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(p.id);
                    setZoom(MIN_ZOOM);
                  }}
                  aria-current={active}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-[0.84rem] font-medium transition-colors",
                    active
                      ? "border-brand/30 bg-brand-tint text-brand-ink"
                      : "border-hairline bg-surface text-ink-2 hover:border-hairline-strong hover:text-ink",
                  )}
                >
                  <FileTextIcon size={15} />
                  <span className="max-w-[14rem] truncate">{p.fileName}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* viewer */}
      <div
        ref={frameRef}
        className={cn(
          "flex flex-col overflow-hidden rounded-xl border border-hairline bg-surface-2",
          fullscreen && "rounded-none",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-hairline bg-surface px-3 py-2">
          <span className="hidden items-center gap-2 text-[0.76rem] font-medium text-ink-2 sm:inline-flex">
            <ShieldCheckIcon size={15} className="text-brand" />
            كلّ صفحة تحمل اسمك كعلامة مائية
          </span>

          {/* zoom + fullscreen controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - STEP))}
              disabled={zoom <= MIN_ZOOM}
              aria-label="تصغير"
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-paper-sunk hover:text-ink disabled:opacity-40"
            >
              <MinusIcon size={17} />
            </button>
            <span className="num w-12 text-center text-[0.78rem] font-medium text-ink-2 tabular">
              {zoom}٪
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + STEP))}
              disabled={zoom >= MAX_ZOOM}
              aria-label="تكبير"
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-paper-sunk hover:text-ink disabled:opacity-40"
            >
              <PlusIcon size={17} />
            </button>
            <span className="mx-1 h-5 w-px bg-hairline" aria-hidden />
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? "إنهاء ملء الشاشة" : "ملء الشاشة"}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-paper-sunk hover:text-ink"
            >
              {fullscreen ? <MinimizeIcon size={17} /> : <ExpandIcon size={17} />}
            </button>
          </div>
        </div>

        {/* scroll surface: widening the iframe zooms the page crisply */}
        <div className="relative w-full overflow-auto bg-paper-sunk" style={{ height: fullscreen ? "calc(100vh - 45px)" : "min(78vh, 900px)" }}>
          {activeId && (
            <iframe
              key={activeId}
              src={viewSrc(activeId)}
              title="عارض ملف المحاضرة"
              className="h-full border-0 bg-paper-sunk"
              style={{ width: `${zoom}%`, minWidth: "100%" }}
            />
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 border-t border-hairline bg-surface py-1.5 text-[0.72rem] text-ink-3">
          <NoDownloadIcon size={14} />
          للعرض داخل المنصّة فقط — بلا تنزيل
        </div>
      </div>
    </div>
  );
}
