// =============================================================================
// Per-request PDF watermarking.
//
// Every page of a viewed PDF is stamped with the requesting student's identity
// so a leaked file points back to whoever leaked it. This runs server-side at
// view time (never a pre-stamped, cacheable artifact) so the watermark is
// always the CURRENT viewer's.
//
// FONT CONSTRAINT (deliberate, documented): pdf-lib's built-in fonts are
// WinAnsi-encoded and cannot draw Arabic, and pdf-lib does no Arabic shaping.
// The student EMAIL is ASCII and globally unique, so it is the binding
// identifier in the watermark. The name is included too, but sanitized to the
// characters the font can encode; an all-Arabic name degrades to the email
// (which alone is a sufficient deterrent). Upgrading to a shaped Arabic
// watermark is a Phase-2 refinement, not a correctness gap.
// =============================================================================

import "server-only";
import {
  degrees,
  PDFDocument,
  rgb,
  StandardFonts,
  type PDFFont,
} from "pdf-lib";

export interface Watermarkee {
  name: string;
  email: string;
}

/** Keep only characters the standard WinAnsi font can safely encode. */
function toEncodable(input: string): string {
  // Drop anything outside Latin-1 printable range and control chars.
  return Array.from(input)
    .filter((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      return c >= 0x20 && c <= 0xff && c !== 0x7f;
    })
    .join("")
    .trim();
}

/**
 * Stamp `who`'s identity across every page of `pdfBytes` and return new bytes.
 * The input is never mutated in place; a fresh document is serialized.
 */
export async function watermarkPdf(
  pdfBytes: ArrayBuffer | Uint8Array,
  who: Watermarkee,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const safeName = toEncodable(who.name);
  const safeEmail = toEncodable(who.email);
  // The email is the guaranteed identity token; prepend the name when usable.
  const identity = safeName ? `${safeName} · ${safeEmail}` : safeEmail;
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");

  for (const page of pdf.getPages()) {
    drawTiledWatermark(page, font, identity);
    drawFooter(page, bold, identity, stamp);
  }

  return pdf.save();
}

/** Faint, repeated, 45°-rotated identity across the whole page. */
function drawTiledWatermark(
  page: ReturnType<PDFDocument["getPages"]>[number],
  font: PDFFont,
  text: string,
): void {
  const { width, height } = page.getSize();
  const size = 12;
  const color = rgb(0.55, 0.55, 0.55);
  const opacity = 0.14;
  const stepX = 260;
  const stepY = 150;

  for (let y = -stepY; y < height + stepY; y += stepY) {
    for (let x = -stepX; x < width + stepX; x += stepX) {
      page.drawText(text, {
        x,
        y,
        size,
        font,
        color,
        opacity,
        rotate: degrees(45),
      });
    }
  }
}

/** A solid identity + timestamp strip along the bottom of each page. */
function drawFooter(
  page: ReturnType<PDFDocument["getPages"]>[number],
  font: PDFFont,
  identity: string,
  stamp: string,
): void {
  const { width } = page.getSize();
  const size = 8;
  const text = `Licensed to ${identity} — viewed ${stamp} UTC`;
  const textWidth = font.widthOfTextAtSize(text, size);
  const x = Math.max(8, (width - textWidth) / 2);
  page.drawText(text, {
    x,
    y: 10,
    size,
    font,
    color: rgb(0.4, 0.4, 0.4),
    opacity: 0.75,
  });
}
