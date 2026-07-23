"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import * as tus from "tus-js-client";
import { cn } from "@/lib/cn";
import { apiFetch } from "@/components/api";
import type { AdminMonthOption } from "@/app/_data/admin";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import {
  CheckCircleIcon,
  CloseIcon,
  PlusIcon,
  SpinnerIcon,
  UploadIcon,
} from "@/components/ui/icons";

type UpStatus = "uploading" | "done" | "error";

interface Upload {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: UpStatus;
  /** For a settled PDF: the server-returned storage path used at publish. */
  storagePath?: string;
  fileName?: string;
}

/** The reservation ticket POST /api/admin/videos returns. */
interface VideoTicket {
  provider: string;
  videoId: string;
  tusEndpoint: string | null;
  tusHeaders: Record<string, string>;
  libraryId: string | null;
  expiresAt: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} م.ب`;
  return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
}

function ProgressBar({ value, tone = "brand" }: { value: number; tone?: "brand" | "error" }) {
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-paper-sunk"
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-150 ease-out",
          tone === "error" ? "bg-rejected" : "bg-brand",
        )}
        style={{ width: `${Math.min(100, value)}%` }}
      />
    </div>
  );
}

export function LectureUploadForm({ months }: { months: AdminMonthOption[] }) {
  const [title, setTitle] = useState("");
  const [monthId, setMonthId] = useState("");
  const [sequence, setSequence] = useState("");
  const [video, setVideo] = useState<Upload | null>(null);
  const [pdfs, setPdfs] = useState<Upload[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  // Stable grouping id for this draft: PDFs upload under lectures/<workingId>/…
  const workingId = useRef<string>(crypto.randomUUID());
  // The provider video id, attached to the lecture at publish.
  const videoIdRef = useRef<string | null>(null);
  // In-flight simulated progress (for the mock/proxy legs that lack byte events).
  const progress = useRef<Record<string, number>>({});
  const timers = useRef<Record<string, number>>({});
  const videoInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach((id) => window.clearInterval(id));
  }, []);

  // Climb toward 90% while a real request is in flight; the response snaps it to
  // 100 (done) or flips to error. Keeping the value in a ref keeps the setState
  // updater pure, so StrictMode's double-invoke can't freeze it.
  const climb = (id: string, apply: (v: number) => void) => {
    progress.current[id] = 0;
    timers.current[id] = window.setInterval(() => {
      const v = Math.min(90, (progress.current[id] ?? 0) + 9);
      progress.current[id] = v;
      apply(v);
    }, 130);
  };
  const stopClimb = (id: string) => {
    if (timers.current[id]) window.clearInterval(timers.current[id]);
    delete timers.current[id];
    delete progress.current[id];
  };

  const patchPdf = (id: string, patch: Partial<Upload>) =>
    setPdfs((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const onVideo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const id = `v_${Date.now()}`;
    if (file.size === 0) {
      setVideo({ id, name: file.name, size: 0, progress: 0, status: "error" });
      return;
    }
    setVideo({ id, name: file.name, size: file.size, progress: 0, status: "uploading" });

    // 1) Reserve the video server-side (secret key stays on the server).
    const res = await apiFetch<VideoTicket>("/api/admin/videos", {
      method: "POST",
      body: JSON.stringify({ title: title.trim() || file.name }),
    });
    if (!res.ok) {
      setVideo((v) => (v && v.id === id ? { ...v, status: "error" } : v));
      return;
    }
    const ticket = res.data;
    videoIdRef.current = ticket.videoId;

    // 2a) Mock mode (no TUS endpoint): bytes are never uploaded; the lecture
    //     still gets a real videoId so publish/notify/playback work end to end.
    if (!ticket.tusEndpoint) {
      setVideo((v) => (v && v.id === id ? { ...v, progress: 100, status: "done" } : v));
      return;
    }

    // 2b) Real Bunny: upload bytes browser→Bunny via TUS (to smoke-test once a
    //     Bunny account exists). Bytes never pass through our server.
    const upload = new tus.Upload(file, {
      endpoint: ticket.tusEndpoint,
      headers: ticket.tusHeaders,
      metadata: { filetype: file.type, title: title.trim() || file.name },
      retryDelays: [0, 1000, 3000, 5000],
      onProgress: (sent, total) => {
        const v = total ? Math.round((sent / total) * 100) : 0;
        setVideo((cur) =>
          cur && cur.id === id ? { ...cur, progress: v, status: "uploading" } : cur,
        );
      },
      onSuccess: () =>
        setVideo((cur) =>
          cur && cur.id === id ? { ...cur, progress: 100, status: "done" } : cur,
        ),
      onError: () =>
        setVideo((cur) => (cur && cur.id === id ? { ...cur, status: "error" } : cur)),
    });
    upload.start();
  };

  const onPdfs = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    files.forEach((file, i) => {
      const id = `p_${Date.now()}_${i}`;
      if (file.size === 0) {
        setPdfs((prev) => [...prev, { id, name: file.name, size: 0, progress: 0, status: "error" }]);
        return;
      }
      setPdfs((prev) => [...prev, { id, name: file.name, size: file.size, progress: 0, status: "uploading" }]);
      void uploadPdf(id, file);
    });
  };

  const uploadPdf = async (id: string, file: File) => {
    climb(id, (v) => patchPdf(id, { progress: v }));
    const form = new FormData();
    form.append("file", file);
    const res = await apiFetch<{ storage_path: string; file_name: string }>(
      `/api/admin/lectures/${workingId.current}/pdfs`,
      { method: "POST", body: form },
    );
    stopClimb(id);
    if (res.ok) {
      patchPdf(id, {
        progress: 100,
        status: "done",
        storagePath: res.data.storage_path,
        fileName: res.data.file_name,
      });
      return;
    }
    patchPdf(id, { status: "error" });
  };

  const removeVideo = () => {
    if (video) stopClimb(video.id);
    videoIdRef.current = null;
    setVideo(null);
  };

  const removePdf = (id: string) => {
    stopClimb(id);
    setPdfs((prev) => prev.filter((p) => p.id !== id));
  };

  const detailsReady = title.trim() !== "" && monthId !== "" && sequence.trim() !== "";
  const videoReady = video?.status === "done";
  const pdfsSettled = pdfs.every((p) => p.status === "done");
  const canPublish = detailsReady && videoReady && pdfsSettled && !publishing;

  const publish = async () => {
    if (!canPublish) return;
    setPublishing(true);
    setPublishError(null);
    const res = await apiFetch<{ dispatch: { notified: number; emailed: number } }>(
      "/api/admin/lectures",
      {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          month_id: monthId,
          sequence_number: Number(sequence),
          bunny_video_id: videoIdRef.current,
          pdfs: pdfs
            .filter((p) => p.status === "done" && p.storagePath && p.fileName)
            .map((p, i) => ({
              storage_path: p.storagePath!,
              file_name: p.fileName!,
              sort_order: i,
            })),
          publish: true,
        }),
      },
    );
    setPublishing(false);
    if (res.ok) {
      setPublished(true);
      return;
    }
    setPublishError(
      res.code === "SEQUENCE_TAKEN"
        ? "رقم المحاضرة مستخدَم لمحاضرة أخرى في هذا الشهر. اختر رقماً غيره."
        : res.code === "MONTH_NOT_FOUND"
          ? "لم يعد هذا الشهر متاحاً."
          : res.code === "PDF_PATH_TAKEN"
            ? "أحد الملفات مُسجّل مسبقاً. أعِد إضافته."
            : "تعذّر نشر المحاضرة. حاول مرّة أخرى.",
    );
  };

  const selectedMonth = months.find((m) => m.id === monthId);

  if (published) {
    return (
      <div className="mt-8 motion-safe:animate-[popIn_0.3s_cubic-bezier(0.16,1,0.3,1)]">
        <div className="graph-paper-fine relative flex flex-col items-center gap-4 overflow-hidden rounded-xl border border-approved/25 bg-surface px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-approved-bg text-approved">
            <CheckCircleIcon size={30} />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="font-display text-2xl font-bold text-ink">نُشِرت المحاضرة</h2>
            <p className="text-[0.92rem] leading-relaxed text-ink-2">
              أصبحت «{title}» متاحةً لطلاب شهر {selectedMonth?.displayName}. وصلهم إشعار داخل المنصّة وبريد
              إلكتروني بذلك.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href={`/admin/months/${monthId}`}
              className="inline-flex h-11 items-center rounded-md bg-brand px-5 text-[0.9rem] font-medium text-white hover:bg-brand-strong"
            >
              عرض محاضرات الشهر
            </Link>
            <button
              type="button"
              onClick={() => {
                setPublished(false);
                setTitle("");
                setSequence("");
                setVideo(null);
                setPdfs([]);
                setPublishError(null);
                videoIdRef.current = null;
                workingId.current = crypto.randomUUID();
              }}
              className="inline-flex h-11 items-center rounded-md px-4 text-[0.9rem] font-medium text-ink-2 hover:bg-paper-sunk hover:text-ink"
            >
              رفع محاضرة أخرى
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-col gap-6">
      {/* 1 — Details */}
      <section className="rounded-xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="mb-5 flex items-baseline gap-2.5">
          <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-brand-tint text-[0.72rem] font-bold text-brand tabular">
            1
          </span>
          <h2 className="font-display text-xl font-bold text-ink">تفاصيل المحاضرة</h2>
        </div>
        <div className="flex flex-col gap-4">
          <Field
            label="عنوان المحاضرة"
            placeholder="مثال: قوانين نيوتن للحركة"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="lecture-month" className="text-[0.82rem] font-medium text-ink-2">
                الشهر
              </label>
              <select
                id="lecture-month"
                value={monthId}
                onChange={(e) => setMonthId(e.target.value)}
                className={cn(
                  "h-11 w-full rounded-md border bg-surface px-3 text-[0.9rem] text-ink transition-colors duration-150",
                  "focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2",
                  monthId ? "border-hairline-strong focus:border-brand" : "border-hairline-strong text-ink-3",
                )}
              >
                <option value="" disabled>
                  اختر الشهر
                </option>
                {months.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
            <Field
              label="رقم المحاضرة"
              type="number"
              min={1}
              placeholder="مثال: 3"
              value={sequence}
              onChange={(e) => setSequence(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* 2 — Video */}
      <section className="rounded-xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="mb-1 flex items-baseline gap-2.5">
          <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-brand-tint text-[0.72rem] font-bold text-brand tabular">
            2
          </span>
          <h2 className="font-display text-xl font-bold text-ink">فيديو المحاضرة</h2>
        </div>
        <p className="mb-4 ps-8 text-[0.82rem] text-ink-3">
          يُرفع الفيديو مباشرةً إلى الخادم الآمن دون المرور بموقعنا، ويمكن إكماله إن انقطع الاتصال.
        </p>

        <input
          ref={videoInput}
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={onVideo}
          aria-label="اختيار ملف الفيديو"
        />

        {!video ? (
          <button
            type="button"
            onClick={() => videoInput.current?.click()}
            className="graph-paper-fine flex w-full flex-col items-center gap-3 rounded-lg border border-dashed border-hairline-strong bg-surface-2 px-6 py-10 text-center transition-colors hover:border-brand hover:bg-brand-tint/30"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-tint text-brand">
              <UploadIcon size={22} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[0.9rem] font-semibold text-ink">اختر ملف الفيديو</span>
              <span className="text-[0.78rem] text-ink-3">MP4 أو MOV — ملفٌ واحد للمحاضرة</span>
            </span>
          </button>
        ) : (
          <div
            className={cn(
              "rounded-lg border p-4",
              video.status === "error" ? "border-rejected/30 bg-rejected-bg/40" : "border-hairline bg-surface-2",
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-md",
                  video.status === "done"
                    ? "bg-approved-bg text-approved"
                    : video.status === "error"
                      ? "bg-rejected-bg text-rejected"
                      : "bg-brand-tint text-brand",
                )}
              >
                {video.status === "done" ? (
                  <CheckCircleIcon size={20} />
                ) : video.status === "error" ? (
                  <CloseIcon size={20} />
                ) : (
                  <SpinnerIcon size={20} className="animate-spin" />
                )}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[0.88rem] font-medium text-ink">{video.name}</span>
                <span className="num text-[0.74rem] text-ink-3 tabular">
                  {video.status === "uploading"
                    ? `جارٍ الرفع · ${Math.round(video.progress)}٪`
                    : video.status === "done"
                      ? `تمّ الرفع · ${formatBytes(video.size)}`
                      : "تعذّر الرفع"}
                </span>
              </div>
              <button
                type="button"
                onClick={removeVideo}
                aria-label="إزالة الفيديو"
                className="shrink-0 rounded-md p-1.5 text-ink-3 hover:bg-paper-sunk hover:text-ink"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            {video.status === "uploading" && (
              <div className="mt-3">
                <ProgressBar value={video.progress} />
              </div>
            )}
            {video.status === "error" && (
              <div className="mt-3">
                <Alert tone="error">
                  تعذّر رفع الفيديو (الملف فارغ أو تالف أو انقطع الاتصال).{" "}
                  <button
                    type="button"
                    onClick={() => videoInput.current?.click()}
                    className="font-semibold underline underline-offset-2"
                  >
                    اختر ملفاً آخر
                  </button>
                </Alert>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3 — PDFs */}
      <section className="rounded-xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="mb-1 flex items-baseline gap-2.5">
          <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-brand-tint text-[0.72rem] font-bold text-brand tabular">
            3
          </span>
          <h2 className="font-display text-xl font-bold text-ink">ملفات المحاضرة (PDF)</h2>
        </div>
        <p className="mb-4 ps-8 text-[0.82rem] text-ink-3">
          يمكنك إضافة أكثر من ملف: الملخّص، المسائل المحلولة، الواجب… تُعرَض للطالب داخل المنصّة فقط.
        </p>

        <input
          ref={pdfInput}
          type="file"
          accept="application/pdf"
          multiple
          className="sr-only"
          onChange={onPdfs}
          aria-label="اختيار ملفات PDF"
        />

        {pdfs.length > 0 && (
          <ul className="mb-3 flex flex-col gap-2.5">
            {pdfs.map((p) => (
              <li
                key={p.id}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3",
                  p.status === "error" ? "border-rejected/30 bg-rejected-bg/40" : "border-hairline bg-surface-2",
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-md",
                    p.status === "done"
                      ? "bg-approved-bg text-approved"
                      : p.status === "error"
                        ? "bg-rejected-bg text-rejected"
                        : "bg-brand-tint text-brand",
                  )}
                >
                  {p.status === "done" ? (
                    <CheckCircleIcon size={18} />
                  ) : p.status === "error" ? (
                    <CloseIcon size={18} />
                  ) : (
                    <SpinnerIcon size={18} className="animate-spin" />
                  )}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[0.85rem] font-medium text-ink">{p.name}</span>
                    <span className="num shrink-0 text-[0.72rem] text-ink-3 tabular">
                      {p.status === "uploading"
                        ? `${Math.round(p.progress)}٪`
                        : p.status === "done"
                          ? formatBytes(p.size)
                          : "خطأ"}
                    </span>
                  </div>
                  {p.status === "uploading" && <ProgressBar value={p.progress} />}
                  {p.status === "error" && (
                    <span className="text-[0.74rem] text-rejected">الملف فارغ أو تالف أو ليس PDF.</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removePdf(p.id)}
                  aria-label={`إزالة ${p.name}`}
                  className="shrink-0 rounded-md p-1.5 text-ink-3 hover:bg-paper-sunk hover:text-ink"
                >
                  <CloseIcon size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => pdfInput.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-dashed border-hairline-strong bg-surface-2 px-4 text-[0.85rem] font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
        >
          <PlusIcon size={16} />
          {pdfs.length > 0 ? "إضافة ملف آخر" : "إضافة ملف PDF"}
        </button>
      </section>

      {/* Publish bar */}
      <div className="mt-1 rounded-xl border border-hairline bg-surface-2 px-5 py-4">
        {publishError && (
          <div className="mb-3">
            <Alert tone="error">{publishError}</Alert>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.82rem] text-ink-2">
            {canPublish ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-approved">
                <CheckCircleIcon size={16} />
                المحاضرة جاهزة للنشر
              </span>
            ) : !detailsReady ? (
              "أكمِل العنوان والشهر ورقم المحاضرة."
            ) : !video ? (
              "أضِف فيديو المحاضرة."
            ) : video.status !== "done" ? (
              "بانتظار اكتمال رفع الفيديو."
            ) : (
              "بانتظار اكتمال رفع الملفات."
            )}
          </p>
          <Button size="lg" disabled={!canPublish} onClick={publish}>
            {publishing ? (
              <>
                <SpinnerIcon size={18} className="animate-spin" />
                جارٍ النشر…
              </>
            ) : (
              "نشر المحاضرة"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
