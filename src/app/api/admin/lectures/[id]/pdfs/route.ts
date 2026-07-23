// =============================================================================
// POST /api/admin/lectures/[id]/pdfs   (admin, multipart/form-data)
// Field: file=<the PDF>
//
// Proxies one PDF's bytes through the server into the PRIVATE lecture-pdfs
// bucket using the service role (the bucket has zero client policies, so this
// is the only write path). It returns { storage_path, file_name } — it does NOT
// create a lecture_pdfs ROW. Rows are created when the lecture is created
// (POST /api/admin/lectures) or edited (PATCH .../lectures/[id]) from the
// storage_path returned here. See api-contract.md for the exact publish flow.
//
// [id] is the grouping id for the storage folder: for a NEW lecture the admin
// UI passes a freshly generated UUID (the eventual lecture's working id); for
// an EXISTING lecture it passes that lecture's id. The path is opaque — there
// is no FK from storage bytes, so either is valid.
// =============================================================================

import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import { Errors, ok, withRoute } from "@/lib/http";
import { parseUuidParam } from "@/lib/validation";
import { createServiceSupabase } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "lecture-pdfs";
const MAX_BYTES = 50 * 1024 * 1024; // 50 MB
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // "%PDF"

interface Ctx {
  params: Promise<{ id: string }>;
}

/** Reduce an arbitrary filename to a safe, storage-friendly base. */
function safeBase(name: string): string {
  const base = name.replace(/\.[Pp][Dd][Ff]$/, "");
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return cleaned || "document";
}

export const POST = withRoute<Ctx>(async (req, { params }) => {
  const { id: rawId } = await params;
  const groupId = parseUuidParam(rawId, "lectureId");

  await requireAdmin();

  const form = await req.formData().catch(() => {
    throw Errors.badRequest("Expected multipart/form-data", "BAD_FORM");
  });
  const file = form.get("file");

  if (!(file instanceof File)) {
    throw Errors.badRequest("Missing 'file' field", "NO_FILE");
  }
  if (file.size === 0) {
    throw Errors.badRequest("The file is empty", "EMPTY_FILE");
  }
  if (file.size > MAX_BYTES) {
    throw Errors.unprocessable("The file exceeds 50 MB", "FILE_TOO_LARGE");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  // Content sniff: declared type OR magic bytes must say PDF. Never trust the
  // extension alone.
  const looksPdf = PDF_MAGIC.every((b, i) => bytes[i] === b);
  if (file.type !== "application/pdf" && !looksPdf) {
    throw Errors.unprocessable("Only PDF files are allowed", "NOT_A_PDF");
  }

  const originalName = file.name && file.name.trim() ? file.name.trim() : "document.pdf";
  const storagePath = `lectures/${groupId}/${randomUUID()}-${safeBase(originalName)}.pdf`;

  const service = createServiceSupabase();
  const { error } = await service.storage
    .from(BUCKET)
    .upload(storagePath, bytes, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (error) {
    console.error("[admin/pdfs] storage upload failed", {
      groupId,
      storagePath,
      error: error.message,
    });
    throw Errors.badRequest("Could not upload the PDF", "UPLOAD_FAILED");
  }

  return ok({ storage_path: storagePath, file_name: originalName }, 201);
});
