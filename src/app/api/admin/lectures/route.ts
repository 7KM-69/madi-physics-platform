// =============================================================================
// POST /api/admin/lectures   (admin)
// Body: {
//   title, month_id, sequence_number,
//   bunny_video_id?  (guid from POST /api/admin/videos; may be null if not ready),
//   pdfs?: [{ storage_path, file_name, sort_order }]  (from the pdfs upload route),
//   publish?: boolean = true
// }
//
// Creates the lecture row + its lecture_pdfs rows and, when publish=true, sets
// published_at=now() and dispatches notifications (in-app + email, best-effort
// per recipient) to every student with an approved request for the month.
//
// ATOMICITY: supabase-js cannot wrap two inserts in one transaction, and adding
// a DB function is the database-architect's lane. So we insert the lecture,
// then bulk-insert the PDFs, and on PDF failure we COMPENSATE by deleting the
// just-created lecture — the caller never sees a half-built lecture. A true
// single-statement RPC would be strictly better; requested in the handoff.
// =============================================================================

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { Errors, isUniqueViolation, ok, withRoute } from "@/lib/http";
import { createServiceSupabase } from "@/lib/supabase/service";
import { dispatchLecturePublished, type Recipient } from "@/lib/notify";
import type { LecturePdfRow, LectureRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pdfSchema = z.object({
  storage_path: z.string().trim().min(1).max(400),
  file_name: z.string().trim().min(1).max(200),
  sort_order: z.number().int().min(0).default(0),
});

const bodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  month_id: z.string().uuid(),
  sequence_number: z.number().int().min(1).max(1000),
  bunny_video_id: z.string().trim().min(1).max(200).nullable().optional(),
  pdfs: z.array(pdfSchema).max(20).optional().default([]),
  publish: z.boolean().optional().default(true),
});

const LECTURE_COLUMNS =
  "id, month_id, title, sequence_number, bunny_video_id, published_at, created_at, updated_at";
const PDF_COLUMNS =
  "id, lecture_id, storage_path, file_name, sort_order, created_at";

export const POST = withRoute<unknown>(async (req) => {
  const body = bodySchema.parse(await req.json());
  const { supabase } = await requireAdmin();

  // 1) Create the lecture.
  const { data: lecture, error: lectureError } = await supabase
    .from("lectures")
    .insert({
      month_id: body.month_id,
      title: body.title,
      sequence_number: body.sequence_number,
      bunny_video_id: body.bunny_video_id ?? null,
      published_at: body.publish ? new Date().toISOString() : null,
    })
    .select(LECTURE_COLUMNS)
    .single<LectureRow>();

  if (lectureError) {
    if (isUniqueViolation(lectureError)) {
      throw Errors.conflict(
        "A lecture with this sequence number already exists in the month",
        "SEQUENCE_TAKEN",
      );
    }
    // 23503 = FK violation => month_id does not exist.
    if (lectureError.code === "23503") {
      throw Errors.badRequest("Month not found", "MONTH_NOT_FOUND");
    }
    console.error("[admin/lectures] insert failed", {
      code: lectureError.code,
      error: lectureError.message,
    });
    throw Errors.badRequest("Could not create the lecture", "CREATE_FAILED");
  }

  // 2) Attach the PDFs (bulk). On failure, compensate by removing the lecture.
  let pdfs: LecturePdfRow[] = [];
  if (body.pdfs.length > 0) {
    const { data: pdfRows, error: pdfError } = await supabase
      .from("lecture_pdfs")
      .insert(
        body.pdfs.map((p) => ({
          lecture_id: lecture.id,
          storage_path: p.storage_path,
          file_name: p.file_name,
          sort_order: p.sort_order,
        })),
      )
      .select(PDF_COLUMNS);

    if (pdfError) {
      // Compensating delete so no half-built lecture survives.
      await supabase.from("lectures").delete().eq("id", lecture.id);
      if (isUniqueViolation(pdfError)) {
        throw Errors.conflict(
          "One of the PDF paths is already registered",
          "PDF_PATH_TAKEN",
        );
      }
      console.error("[admin/lectures] pdf insert failed; lecture rolled back", {
        lectureId: lecture.id,
        error: pdfError.message,
      });
      throw Errors.badRequest("Could not attach the PDFs", "PDF_ATTACH_FAILED");
    }
    pdfs = (pdfRows ?? []) as LecturePdfRow[];
  }

  // 3) Notify approved students — only when actually published.
  let dispatch = { notified: 0, emailed: 0 };
  if (body.publish) {
    const service = createServiceSupabase();
    const [{ data: month }, { data: grantRows }] = await Promise.all([
      service
        .from("months")
        .select("id, display_name")
        .eq("id", lecture.month_id)
        .maybeSingle<{ id: string; display_name: string }>(),
      service
        .from("month_access_requests")
        .select("student:profiles!student_id ( id, full_name, email )")
        .eq("month_id", lecture.month_id)
        .eq("status", "approved"),
    ]);

    if (month && grantRows) {
      // Each row has a `student` embed; flatten + de-dupe by id defensively.
      const byId = new Map<string, Recipient>();
      for (const row of grantRows as unknown as {
        student: Recipient | null;
      }[]) {
        if (row.student) byId.set(row.student.id, row.student);
      }
      dispatch = await dispatchLecturePublished(service, {
        lecture: { id: lecture.id, title: lecture.title },
        month,
        recipients: [...byId.values()],
      });
    } else {
      console.error("[admin/lectures] could not load recipients for notify", {
        lectureId: lecture.id,
        monthId: lecture.month_id,
      });
    }
  }

  return ok({ lecture, pdfs, dispatch }, 201);
});
