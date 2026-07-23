// =============================================================================
// Client-side media upload helpers, shared by the lecture upload form and the
// edit dialog. Video: reserve server-side then upload browser→Bunny via TUS
// (skipped in mock mode, which returns a null tusEndpoint). PDF: multipart proxy
// through the server into the private bucket. Both speak the api-contract shapes.
// =============================================================================

import * as tus from "tus-js-client";
import { apiFetch } from "@/components/api";

interface VideoTicket {
  provider: string;
  videoId: string;
  tusEndpoint: string | null;
  tusHeaders: Record<string, string>;
}

/** Reserve a video, upload its bytes (real Bunny) or skip (mock), return the id. */
export async function uploadVideo(
  file: File,
  title: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const res = await apiFetch<VideoTicket>("/api/admin/videos", {
    method: "POST",
    body: JSON.stringify({ title: title.trim() || file.name }),
  });
  if (!res.ok) throw new Error(res.error);
  const ticket = res.data;

  // Mock provider: no TUS endpoint, bytes are never uploaded.
  if (!ticket.tusEndpoint) {
    onProgress?.(100);
    return ticket.videoId;
  }

  await new Promise<void>((resolve, reject) => {
    const up = new tus.Upload(file, {
      endpoint: ticket.tusEndpoint!,
      headers: ticket.tusHeaders,
      metadata: { filetype: file.type, title: title.trim() || file.name },
      retryDelays: [0, 1000, 3000, 5000],
      onProgress: (sent, total) => onProgress?.(total ? Math.round((sent / total) * 100) : 0),
      onSuccess: () => resolve(),
      onError: reject,
    });
    up.start();
  });
  return ticket.videoId;
}

/** Upload one PDF into the private bucket under groupId; returns its storage ref. */
export async function uploadPdf(
  groupId: string,
  file: File,
): Promise<{ storage_path: string; file_name: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiFetch<{ storage_path: string; file_name: string }>(
    `/api/admin/lectures/${groupId}/pdfs`,
    { method: "POST", body: form },
  );
  if (!res.ok) throw new Error(res.code || res.error);
  return res.data;
}
