"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { apiFetch } from "@/components/api";
import { uploadPdf, uploadVideo } from "@/components/upload";
import type { AdminLectureItem } from "@/app/_data/admin";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { StatePill } from "@/components/ui/StatePill";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  BookOpenIcon,
  CheckCircleIcon,
  CloseIcon,
  FileTextIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SpinnerIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/ui/icons";

// A PDF in the edit draft: an existing row (has id) or a freshly uploaded file
// (has storagePath, no id yet). The PATCH route treats the two shapes differently.
interface DraftPdf {
  key: string;
  fileName: string;
  id?: string;
  storagePath?: string;
  status: "done" | "uploading" | "error";
}

export function LectureManager({
  monthName,
  lectures,
}: {
  monthName: string;
  lectures: AdminLectureItem[];
}) {
  const router = useRouter();
  const [list, setList] = useState<AdminLectureItem[]>(lectures);
  const [editing, setEditing] = useState<AdminLectureItem | null>(null);
  const [deleting, setDeleting] = useState<AdminLectureItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "info"; msg: string } | null>(null);

  // Edit-form draft state
  const [dTitle, setDTitle] = useState("");
  const [dSeq, setDSeq] = useState("");
  const [dPdfs, setDPdfs] = useState<DraftPdf[]>([]);
  const [videoPresent, setVideoPresent] = useState(false);
  const [newVideoId, setNewVideoId] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>("");
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoPct, setVideoPct] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  const videoInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setList(lectures);
  }, [lectures]);

  const flash = (tone: "success" | "info", msg: string) => {
    setNotice({ tone, msg });
    window.setTimeout(() => setNotice(null), 2800);
  };

  const openEdit = (l: AdminLectureItem) => {
    setEditing(l);
    setEditError(null);
    setDTitle(l.title);
    setDSeq(String(l.sequenceNumber));
    setDPdfs(l.pdfs.map((p) => ({ key: p.id, id: p.id, fileName: p.fileName, status: "done" })));
    setVideoPresent(l.hasVideo);
    setNewVideoId(null);
    setVideoName("");
    setVideoBusy(false);
    setVideoPct(0);
    setVideoError(null);
  };

  const closeEdit = () => {
    if (saving || videoBusy) return;
    setEditing(null);
    setEditError(null);
  };

  const onPickVideo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setVideoBusy(true);
    setVideoError(null);
    setVideoName(file.name);
    setVideoPct(0);
    try {
      const id = await uploadVideo(file, dTitle, (pct) => setVideoPct(pct));
      setNewVideoId(id);
      setVideoPresent(true);
    } catch {
      setVideoError("تعذّر رفع الفيديو. حاول مرّة أخرى.");
    } finally {
      setVideoBusy(false);
    }
  };

  const removeVideo = () => {
    setVideoPresent(false);
    setNewVideoId(null);
    setVideoName("");
    setVideoError(null);
  };

  const onPickPdfs = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!editing) return;
    files.forEach((file) => {
      const key = crypto.randomUUID();
      setDPdfs((prev) => [...prev, { key, fileName: file.name, status: "uploading" }]);
      void (async () => {
        try {
          const { storage_path, file_name } = await uploadPdf(editing.id, file);
          setDPdfs((prev) =>
            prev.map((p) =>
              p.key === key ? { ...p, storagePath: storage_path, fileName: file_name, status: "done" } : p,
            ),
          );
        } catch {
          setDPdfs((prev) => prev.map((p) => (p.key === key ? { ...p, status: "error" } : p)));
        }
      })();
    });
  };

  const removePdf = (key: string) => setDPdfs((prev) => prev.filter((p) => p.key !== key));

  const pdfsBusy = dPdfs.some((p) => p.status === "uploading");
  const canSave = !!editing && dTitle.trim() !== "" && dSeq.trim() !== "" && !saving && !videoBusy && !pdfsBusy;

  const saveEdit = async () => {
    if (!canSave || !editing) return;
    setSaving(true);
    setEditError(null);

    const pdfs = dPdfs
      .filter((p) => p.status === "done")
      .map((p, i) =>
        p.id
          ? { id: p.id, sort_order: i }
          : { storage_path: p.storagePath!, file_name: p.fileName, sort_order: i },
      );

    const videoRemoved = editing.hasVideo && !videoPresent && !newVideoId;
    const body: Record<string, unknown> = {
      title: dTitle.trim(),
      sequence_number: Number(dSeq),
      pdfs,
    };
    if (newVideoId) body.bunny_video_id = newVideoId;
    else if (videoRemoved) body.bunny_video_id = null;

    const res = await apiFetch(`/api/admin/lectures/${editing.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    setSaving(false);

    if (res.ok) {
      setEditing(null);
      router.refresh();
      flash("success", "حُفظت تعديلات المحاضرة.");
      return;
    }
    setEditError(
      res.code === "SEQUENCE_TAKEN"
        ? "رقم المحاضرة مستخدَم لمحاضرة أخرى في هذا الشهر."
        : "تعذّر حفظ التعديلات. حاول مرّة أخرى.",
    );
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setRemoving(true);
    const res = await apiFetch(`/api/admin/lectures/${deleting.id}`, { method: "DELETE" });
    setRemoving(false);
    setDeleting(null);
    if (res.ok) {
      router.refresh();
      flash("info", "حُذفت المحاضرة وملفاتها.");
    } else {
      flash("info", "تعذّر حذف المحاضرة. حاول مرّة أخرى.");
    }
  };

  return (
    <div className="mt-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.85rem] text-ink-2">
          <span className="num tabular font-semibold text-ink">{list.length}</span> محاضرة في هذا الشهر.
        </p>
        <Link
          href="/admin/lectures/new"
          className="inline-flex h-9 items-center gap-2 rounded-md bg-brand px-3.5 text-[0.8rem] font-medium text-white hover:bg-brand-strong"
        >
          <UploadIcon size={16} />
          رفع محاضرة
        </Link>
      </div>

      {notice && (
        <div className="mb-4 motion-safe:animate-[popIn_0.24s_cubic-bezier(0.16,1,0.3,1)]">
          <Alert tone={notice.tone}>{notice.msg}</Alert>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={<BookOpenIcon size={28} />}
          title="لا محاضرات في هذا الشهر بعد"
          description={`ابدأ برفع أول محاضرة لشهر ${monthName}. ستظهر هنا مرتّبةً حسب رقمها، ويصل الطلاب المشتركون إشعارٌ بكلّ محاضرة جديدة.`}
          action={
            <Link
              href="/admin/lectures/new"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-brand px-5 text-[0.9rem] font-medium text-white hover:bg-brand-strong"
            >
              <UploadIcon size={18} />
              رفع محاضرة
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((l) => (
            <li
              key={l.id}
              className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-4 sm:p-5"
            >
              <span
                className={cn(
                  "num flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-[0.95rem] font-semibold tabular",
                  l.published
                    ? "border-brand/25 bg-brand-tint text-brand"
                    : "border-hairline bg-surface-2 text-ink-3",
                )}
              >
                {String(l.sequenceNumber).padStart(2, "0")}
              </span>

              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <h3 className="truncate text-[0.98rem] font-semibold text-ink">{l.title}</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <StatePill tone={l.published ? "approved" : "neutral"}>
                    {l.published ? "منشورة" : "مسودّة"}
                  </StatePill>
                  <span className="inline-flex items-center gap-1 text-[0.76rem] text-ink-3">
                    <PlayIcon size={12} />
                    {l.hasVideo ? "فيديو مرفوع" : "بلا فيديو"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[0.76rem] text-ink-3">
                    <FileTextIcon size={12} />
                    <span className="num tabular">{l.pdfs.length}</span> ملفات
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(l)}
                  aria-label={`تعديل ${l.title}`}
                  className="rounded-md p-2 text-ink-2 transition-colors hover:bg-paper-sunk hover:text-brand"
                >
                  <PencilIcon size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(l)}
                  aria-label={`حذف ${l.title}`}
                  className="rounded-md p-2 text-ink-2 transition-colors hover:bg-rejected-bg hover:text-rejected"
                >
                  <TrashIcon size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Edit dialog */}
      <Dialog
        open={editing !== null}
        onClose={closeEdit}
        title="تعديل المحاضرة"
        description="عدّل العنوان والترتيب، وأضِف أو أزِل الفيديو والملفات."
        footer={
          <>
            <Button onClick={saveEdit} disabled={!canSave}>
              {saving ? "جارٍ الحفظ…" : "حفظ التعديلات"}
            </Button>
            <Button variant="ghost" onClick={closeEdit} disabled={saving || videoBusy}>
              إلغاء
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {editError && <Alert tone="error">{editError}</Alert>}
          <Field label="عنوان المحاضرة" value={dTitle} onChange={(e) => setDTitle(e.target.value)} />
          <Field
            label="رقم المحاضرة"
            type="number"
            min={1}
            value={dSeq}
            onChange={(e) => setDSeq(e.target.value)}
          />

          {/* Video */}
          <input
            ref={videoInput}
            type="file"
            accept="video/*"
            className="sr-only"
            onChange={onPickVideo}
            aria-label="اختيار ملف الفيديو"
          />
          <div className="flex flex-col gap-2">
            <span className="text-[0.82rem] font-medium text-ink-2">الفيديو</span>
            {videoBusy ? (
              <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface-2 p-3">
                <div className="flex items-center gap-3">
                  <SpinnerIcon size={16} className="animate-spin text-brand" />
                  <span className="min-w-0 flex-1 truncate text-[0.85rem] text-ink">{videoName}</span>
                  <span className="num text-[0.74rem] text-ink-3 tabular">{videoPct}٪</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-sunk">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-150" style={{ width: `${videoPct}%` }} />
                </div>
              </div>
            ) : videoError ? (
              <Alert tone="error">
                {videoError}{" "}
                <button type="button" onClick={() => videoInput.current?.click()} className="font-semibold underline underline-offset-2">
                  حاول مجدّداً
                </button>
              </Alert>
            ) : videoPresent ? (
              <div className="flex items-center gap-3 rounded-lg border border-hairline bg-surface-2 p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-tint text-brand">
                  {newVideoId ? <CheckCircleIcon size={16} /> : <PlayIcon size={16} />}
                </span>
                <span className="min-w-0 flex-1 text-[0.85rem] text-ink">
                  {newVideoId ? "فيديو جديد جاهز للحفظ" : "فيديو مرفوع"}
                </span>
                <button type="button" onClick={() => videoInput.current?.click()} className="rounded-md px-2.5 py-1 text-[0.78rem] font-medium text-brand hover:bg-brand-tint">
                  استبدال
                </button>
                <button type="button" onClick={removeVideo} className="rounded-md px-2.5 py-1 text-[0.78rem] font-medium text-rejected hover:bg-rejected-bg">
                  إزالة
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => videoInput.current?.click()}
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-hairline-strong bg-surface-2 p-3 text-[0.84rem] font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
              >
                <UploadIcon size={16} />
                رفع فيديو للمحاضرة
              </button>
            )}
          </div>

          {/* PDFs */}
          <input
            ref={pdfInput}
            type="file"
            accept="application/pdf"
            multiple
            className="sr-only"
            onChange={onPickPdfs}
            aria-label="اختيار ملفات PDF"
          />
          <div className="flex flex-col gap-2">
            <span className="text-[0.82rem] font-medium text-ink-2">
              الملفات <span className="num tabular text-ink-3">({dPdfs.length})</span>
            </span>
            {dPdfs.length > 0 && (
              <ul className="flex flex-col gap-2">
                {dPdfs.map((p) => (
                  <li
                    key={p.key}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border bg-surface-2 p-3",
                      p.status === "error" ? "border-rejected/30" : "border-hairline",
                    )}
                  >
                    {p.status === "uploading" ? (
                      <SpinnerIcon size={16} className="shrink-0 animate-spin text-brand" />
                    ) : p.status === "error" ? (
                      <CloseIcon size={16} className="shrink-0 text-rejected" />
                    ) : (
                      <FileTextIcon size={16} className="shrink-0 text-ink-3" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[0.85rem] font-medium text-ink">
                      {p.fileName}
                      {p.status === "error" && <span className="text-rejected"> — تعذّر الرفع</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePdf(p.key)}
                      aria-label={`إزالة ${p.fileName}`}
                      className="shrink-0 rounded-md p-1.5 text-ink-3 hover:bg-rejected-bg hover:text-rejected"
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
              className="inline-flex h-9 w-fit items-center gap-2 rounded-md border border-dashed border-hairline-strong bg-surface-2 px-3.5 text-[0.82rem] font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
            >
              <PlusIcon size={15} />
              إضافة ملف PDF
            </button>
          </div>
        </div>
      </Dialog>

      {/* Delete confirm */}
      <Dialog
        open={deleting !== null}
        onClose={() => (removing ? undefined : setDeleting(null))}
        tone="danger"
        title="حذف المحاضرة"
        description={
          deleting
            ? `سيُحذف «${deleting.title}» نهائياً مع فيديوه وكلّ ملفاته. لا يمكن التراجع.`
            : undefined
        }
        footer={
          <>
            <Button variant="danger" onClick={confirmDelete} disabled={removing}>
              {removing ? "جارٍ الحذف…" : "نعم، احذف المحاضرة"}
            </Button>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={removing}>
              إلغاء
            </Button>
          </>
        }
      >
        {deleting && (
          <div className="flex items-center gap-3 rounded-lg border border-hairline bg-surface-2 p-3">
            <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface text-[0.85rem] font-semibold text-ink-2 tabular">
              {String(deleting.sequenceNumber).padStart(2, "0")}
            </span>
            <span className="flex flex-col">
              <span className="text-[0.88rem] font-medium text-ink">{deleting.title}</span>
              <span className="num text-[0.72rem] text-ink-3 tabular">
                {deleting.pdfs.length} ملفات · {deleting.hasVideo ? "فيديو مرفوع" : "بلا فيديو"}
              </span>
            </span>
          </div>
        )}
      </Dialog>
    </div>
  );
}
