// =============================================================================
// GET /api/lectures/[id]/pdfs/[pdfId]/view   (student)
//
// The single most sensitive route in the system. It reads private PDF bytes
// with the service role (the bucket has ZERO client policies), so it CANNOT
// rely on RLS — it re-checks entitlement itself and, on any failure, returns
// 404 with no bytes.
//
// Flow, in order:
//   1. Verify the session (who).
//   2. resolveViewableLecture — admin, or (published AND approved month). 404 otherwise.
//   3. Confirm the pdf row belongs to THAT lecture. 404 otherwise.
//   4. Download the private bytes (service role).
//   5. Stamp a per-request watermark with THIS student's name + email.
//   6. Stream inline, no-store, nosniff. No download affordance, no permanent URL.
//
// Because the watermark is applied per request with the verified viewer's
// identity, a leaked file always points back to the account that opened it.
// =============================================================================

import { requireUser } from "@/lib/auth";
import { Errors, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import { resolveViewableLecture } from "@/lib/access";
import { createServiceSupabase } from "@/lib/supabase/service";
import { watermarkPdf } from "@/lib/pdf/watermark";
import type { LecturePdfRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "lecture-pdfs";

interface Ctx {
  params: Promise<{ id: string; pdfId: string }>;
}

export const GET = withRoute<Ctx>(async (_req, { params }) => {
  const { id: rawId, pdfId: rawPdfId } = await params;
  const lectureId = parseUuidParam(rawId, "lectureId");
  const pdfId = parseUuidParam(rawPdfId, "pdfId");

  const { user } = await requireUser();
  const service = createServiceSupabase();

  // 1) Entitlement gate (throws 404 unless authorized).
  const lecture = await resolveViewableLecture(
    service,
    user.id,
    user.role === "admin",
    lectureId,
  );

  // 2) The pdf must belong to that exact lecture. Filtering by lecture_id here
  //    stops a path like /lectures/<mine>/pdfs/<someone-elses-pdf>/view.
  const { data: pdf, error: pdfError } = await service
    .from("lecture_pdfs")
    .select("id, lecture_id, storage_path, file_name, sort_order, created_at")
    .eq("id", pdfId)
    .eq("lecture_id", lecture.id)
    .maybeSingle<LecturePdfRow>();

  if (pdfError) {
    console.error("[pdf-view] pdf row lookup failed", {
      pdfId,
      lectureId: lecture.id,
      error: pdfError.message,
    });
    throw Errors.notFound("PDF not found");
  }
  if (!pdf) {
    throw Errors.notFound("PDF not found");
  }

  // 3) Download the private bytes (service role — bypasses storage RLS).
  const { data: blob, error: dlError } = await service.storage
    .from(BUCKET)
    .download(pdf.storage_path);

  if (dlError || !blob) {
    console.error("[pdf-view] storage download failed", {
      pdfId,
      storagePath: pdf.storage_path,
      error: dlError?.message,
    });
    throw Errors.notFound("PDF not found");
  }

  // 4) Stamp the requesting student's identity on every page.
  const original = await blob.arrayBuffer();
  const stamped = await watermarkPdf(original, {
    name: user.full_name,
    email: user.email,
  });

  // 5) Stream inline. no-store so the per-user watermark is never cached/shared;
  //    inline (never attachment) so no download affordance; nosniff for safety.
  const asciiName = pdf.file_name.replace(/[^\x20-\x7E]/g, "_") || "document.pdf";
  const encodedName = encodeURIComponent(pdf.file_name);

  return new Response(new Uint8Array(stamped), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
      "Content-Length": String(stamped.byteLength),
      "Cache-Control": "no-store, private, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
