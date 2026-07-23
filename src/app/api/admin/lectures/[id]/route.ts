// =============================================================================
// PATCH  /api/admin/lectures/[id]   (admin) — edit a lecture + reconcile its PDFs
// DELETE /api/admin/lectures/[id]    (admin) — delete a lecture + purge its bytes
//
// Both admin-only (requireAdmin -> 403 for non-admins). Lecture-row and
// lecture_pdfs-row writes go through the SESSION client so lectures_*_admin /
// lecture_pdfs_*_admin RLS is the backstop; the private lecture-pdfs BUCKET has
// zero client policies, so byte deletes use the service role.
//
// PATCH edits title / sequence_number / bunny_video_id / publish state and, when
// `pdfs` is supplied, treats it as the COMPLETE desired set: entries with an id
// are kept (sort_order updated), new entries are inserted, and any existing pdf
// omitted from the list is deleted (row via RLS + bytes via service role). A
// draft->published transition fires the publish notifications once (best-effort),
// reusing the same helper as the create route so the two paths cannot drift.
//
// NON-ATOMICITY: supabase-js cannot wrap multiple statements in one transaction
// and adding an RPC is the database-architect's lane. PATCH orders its writes so
// the additive, reversible changes (lecture fields, inserts, reorders) happen
// before the destructive one (deletes); a mid-flight failure can leave a partial
// reconcile. A single-statement RPC would be strictly better — requested in the
// handoff. See RISKS.
//
// The unique (month_id, sequence_number) index makes a sequence clash a 23505,
// mapped to 409. It does NOT delete the remote Bunny asset (no delete in the
// video-provider interface) — only the bunny_video_id metadata goes with the row.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { Errors, isUniqueViolation, ok, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import { createServiceSupabase } from "@/lib/supabase/service";
import { notifyMonthOfPublishedLecture } from "@/lib/notify";
import type { LecturePdfRow, LectureRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "lecture-pdfs";

interface Ctx {
  params: Promise<{ id: string }>;
}

// A pdf entry in the desired set: either an EXISTING row (id present) whose
// sort_order may change, or a NEW row (storage_path + file_name from the pdf
// upload route). The refine rejects an entry that is neither.
const pdfSpecSchema = z
  .object({
    id: z.string().uuid().optional(),
    storage_path: z.string().trim().min(1).max(400).optional(),
    file_name: z.string().trim().min(1).max(200).optional(),
    sort_order: z.number().int().min(0).default(0),
  })
  .refine(
    (p) =>
      p.id !== undefined ||
      (p.storage_path !== undefined && p.file_name !== undefined),
    {
      message:
        "each pdf needs either an id (existing) or storage_path + file_name (new)",
    },
  );

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    sequence_number: z.number().int().min(1).max(1000).optional(),
    // Allow attaching/replacing the video id, or clearing it back to null.
    bunny_video_id: z.string().trim().min(1).max(200).nullable().optional(),
    // true => publish (stamp published_at if still a draft); false => unpublish.
    publish: z.boolean().optional(),
    // When present, the COMPLETE desired set of PDFs for this lecture.
    pdfs: z.array(pdfSpecSchema).max(20).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, {
    message: "At least one field is required",
  });

const LECTURE_COLUMNS =
  "id, month_id, title, sequence_number, bunny_video_id, published_at, created_at, updated_at";
const PDF_COLUMNS =
  "id, lecture_id, storage_path, file_name, sort_order, created_at";

export const PATCH = withRoute<Ctx>(async (req, { params }) => {
  const { id: rawId } = await params;
  const lectureId = parseUuidParam(rawId, "lectureId");
  const body = patchSchema.parse(await req.json());

  const { supabase } = await requireAdmin();

  // 0) Load current state: existence check + old published_at (to detect the
  //    draft->publish transition that should notify).
  const { data: current, error: currentError } = await supabase
    .from("lectures")
    .select("id, month_id, title, published_at")
    .eq("id", lectureId)
    .maybeSingle<{
      id: string;
      month_id: string;
      title: string;
      published_at: string | null;
    }>();

  if (currentError) {
    console.error("[admin/lectures:patch] lookup failed", {
      lectureId,
      error: currentError.message,
    });
    throw Errors.badRequest("Could not load the lecture", "LECTURE_LOOKUP_FAILED");
  }
  if (!current) {
    throw Errors.notFound("Lecture not found", "LECTURE_NOT_FOUND");
  }

  const transitionToPublished =
    body.publish === true && current.published_at === null;

  // 1) Build and apply the lecture-row patch (skip if only pdfs changed).
  const lecturePatch: Record<string, unknown> = {};
  if (body.title !== undefined) lecturePatch.title = body.title;
  if (body.sequence_number !== undefined)
    lecturePatch.sequence_number = body.sequence_number;
  if (body.bunny_video_id !== undefined)
    lecturePatch.bunny_video_id = body.bunny_video_id;
  if (transitionToPublished)
    lecturePatch.published_at = new Date().toISOString();
  if (body.publish === false) lecturePatch.published_at = null;

  if (Object.keys(lecturePatch).length > 0) {
    const { error: updateError } = await supabase
      .from("lectures")
      .update(lecturePatch)
      .eq("id", lectureId)
      .select("id")
      .single();

    if (updateError) {
      if (isUniqueViolation(updateError)) {
        throw Errors.conflict(
          "A lecture with this sequence number already exists in the month",
          "SEQUENCE_TAKEN",
        );
      }
      console.error("[admin/lectures:patch] update failed", {
        lectureId,
        code: updateError.code,
        error: updateError.message,
      });
      throw Errors.badRequest("Could not update the lecture", "UPDATE_FAILED");
    }
  }

  // 2) Reconcile PDFs only when the caller sent a `pdfs` array.
  if (body.pdfs !== undefined) {
    const { data: existingRows, error: existingError } = await supabase
      .from("lecture_pdfs")
      .select("id, storage_path")
      .eq("lecture_id", lectureId);

    if (existingError) {
      console.error("[admin/lectures:patch] existing pdf lookup failed", {
        lectureId,
        error: existingError.message,
      });
      throw Errors.badRequest("Could not load the lecture PDFs", "PDF_LOOKUP_FAILED");
    }

    const existing = existingRows ?? [];
    const existingById = new Map(existing.map((r) => [r.id, r]));

    const keeps = body.pdfs.filter((p) => p.id !== undefined);
    const inserts = body.pdfs.filter((p) => p.id === undefined);

    // Every referenced id must belong to THIS lecture — a stranger's pdf id is a
    // 400, never a silent no-op.
    for (const k of keeps) {
      if (!existingById.has(k.id!)) {
        throw Errors.badRequest(
          "A referenced PDF does not belong to this lecture",
          "PDF_NOT_FOUND",
        );
      }
    }

    const keepIds = new Set(keeps.map((k) => k.id!));
    const toDelete = existing.filter((r) => !keepIds.has(r.id));

    // 2a) Additive first: insert new rows.
    if (inserts.length > 0) {
      const { error: insertError } = await supabase.from("lecture_pdfs").insert(
        inserts.map((p) => ({
          lecture_id: lectureId,
          storage_path: p.storage_path,
          file_name: p.file_name,
          sort_order: p.sort_order,
        })),
      );
      if (insertError) {
        if (isUniqueViolation(insertError)) {
          throw Errors.conflict(
            "One of the PDF paths is already registered",
            "PDF_PATH_TAKEN",
          );
        }
        console.error("[admin/lectures:patch] pdf insert failed", {
          lectureId,
          error: insertError.message,
        });
        throw Errors.badRequest("Could not attach the PDFs", "PDF_ATTACH_FAILED");
      }
    }

    // 2b) Reorder kept rows.
    for (const k of keeps) {
      const { error: reorderError } = await supabase
        .from("lecture_pdfs")
        .update({ sort_order: k.sort_order })
        .eq("id", k.id!)
        .eq("lecture_id", lectureId);
      if (reorderError) {
        console.error("[admin/lectures:patch] pdf reorder failed", {
          lectureId,
          pdfId: k.id,
          error: reorderError.message,
        });
        throw Errors.badRequest("Could not reorder the PDFs", "PDF_REORDER_FAILED");
      }
    }

    // 2c) Destructive last: delete removed rows, then purge their bytes.
    if (toDelete.length > 0) {
      const ids = toDelete.map((r) => r.id);
      const { error: deleteError } = await supabase
        .from("lecture_pdfs")
        .delete()
        .in("id", ids);
      if (deleteError) {
        console.error("[admin/lectures:patch] pdf row delete failed", {
          lectureId,
          error: deleteError.message,
        });
        throw Errors.badRequest("Could not remove the PDFs", "PDF_DELETE_FAILED");
      }

      // Bytes: best-effort. The row (source of truth) is already gone; a storage
      // failure here only orphans bytes, which we log rather than fail on.
      const paths = toDelete.map((r) => r.storage_path);
      const service = createServiceSupabase();
      const { error: removeError } = await service.storage
        .from(BUCKET)
        .remove(paths);
      if (removeError) {
        console.error("[admin/lectures:patch] storage cleanup failed (orphaned bytes)", {
          lectureId,
          paths,
          error: removeError.message,
        });
      }
    }
  }

  // 3) Re-read the canonical final state to return.
  const [{ data: lecture, error: finalLectureError }, { data: pdfs }] =
    await Promise.all([
      supabase
        .from("lectures")
        .select(LECTURE_COLUMNS)
        .eq("id", lectureId)
        .single<LectureRow>(),
      supabase
        .from("lecture_pdfs")
        .select(PDF_COLUMNS)
        .eq("lecture_id", lectureId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  if (finalLectureError || !lecture) {
    console.error("[admin/lectures:patch] final re-read failed", {
      lectureId,
      error: finalLectureError?.message,
    });
    throw Errors.badRequest("Could not load the updated lecture", "REREAD_FAILED");
  }

  // 4) Notify approved students only on a genuine draft->published transition.
  let dispatch = { notified: 0, emailed: 0 };
  if (transitionToPublished) {
    const service = createServiceSupabase();
    dispatch = await notifyMonthOfPublishedLecture(service, {
      lectureId: lecture.id,
      lectureTitle: lecture.title,
      monthId: lecture.month_id,
    });
  }

  return ok({ lecture, pdfs: (pdfs ?? []) as LecturePdfRow[], dispatch });
});

export const DELETE = withRoute<Ctx>(async (_req, { params }) => {
  const { id: rawId } = await params;
  const lectureId = parseUuidParam(rawId, "lectureId");

  const { supabase } = await requireAdmin();
  const service = createServiceSupabase();

  // 1) Collect the storage paths BEFORE deleting the row — the FK cascade will
  //    drop the lecture_pdfs rows, so we cannot read them afterwards.
  const { data: pdfRows, error: pdfLookupError } = await service
    .from("lecture_pdfs")
    .select("storage_path")
    .eq("lecture_id", lectureId);

  if (pdfLookupError) {
    console.error("[admin/lectures:delete] pdf lookup failed", {
      lectureId,
      error: pdfLookupError.message,
    });
    throw Errors.badRequest("Could not load the lecture PDFs", "PDF_LOOKUP_FAILED");
  }

  // 2) Delete the lecture row (RLS admin). Cascades to lecture_pdfs and
  //    notifications for this lecture. .select() distinguishes 404 from success.
  const { data, error } = await supabase
    .from("lectures")
    .delete()
    .eq("id", lectureId)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error) {
    console.error("[admin/lectures:delete] delete failed", {
      lectureId,
      error: error.message,
    });
    throw Errors.badRequest("Could not delete the lecture", "DELETE_FAILED");
  }
  if (!data) {
    throw Errors.notFound("Lecture not found", "LECTURE_NOT_FOUND");
  }

  // 3) Purge the private bytes (service role) so nothing is orphaned. Best-effort
  //    AFTER the authoritative row delete — a storage failure only logs.
  const paths = (pdfRows ?? []).map((r) => r.storage_path);
  let pdfsDeleted = 0;
  if (paths.length > 0) {
    const { data: removed, error: removeError } = await service.storage
      .from(BUCKET)
      .remove(paths);
    if (removeError) {
      console.error("[admin/lectures:delete] storage cleanup failed (orphaned bytes)", {
        lectureId,
        paths,
        error: removeError.message,
      });
    } else {
      pdfsDeleted = removed?.length ?? paths.length;
    }
  }

  return ok({ id: data.id, deleted: true, pdfsDeleted });
});
