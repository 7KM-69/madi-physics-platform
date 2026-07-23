// =============================================================================
// Email content (Arabic, RTL). One place builds subject + text + html so the
// mock and real providers never drift. Kept intentionally plain — a calm,
// classic educational tone, no marketing noise.
// =============================================================================

import type {
  LecturePublishedEmail,
  RequestDecisionEmail,
} from "./provider";

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

function shell(bodyHtml: string): string {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" /></head>
<body style="margin:0;background:#f6f5f2;padding:24px;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#1c1b19;">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e7e4dd;border-radius:14px;padding:28px;line-height:1.9;">
${bodyHtml}
<hr style="border:none;border-top:1px solid #eeece6;margin:24px 0;" />
<p style="font-size:13px;color:#8a8579;margin:0;">منصة محاضرات الفيزياء — أ. خالد ماضي</p>
</div></body></html>`;
}

export function requestDecisionContent(
  input: RequestDecisionEmail,
): EmailContent {
  if (input.approved) {
    const subject = `تمت الموافقة على اشتراكك — ${input.monthName}`;
    const text =
      `مرحباً ${input.studentName}،\n\n` +
      `تمت الموافقة على طلب اشتراكك في شهر ${input.monthName}. ` +
      `يمكنك الآن مشاهدة محاضرات هذا الشهر من لوحة الطالب.\n\n` +
      `بالتوفيق.`;
    const html = shell(
      `<h1 style="font-size:20px;margin:0 0 12px;">تمت الموافقة على اشتراكك</h1>
<p style="margin:0 0 8px;">مرحباً <strong>${escapeHtml(input.studentName)}</strong>،</p>
<p style="margin:0 0 8px;">تمت الموافقة على طلب اشتراكك في شهر <strong>${escapeHtml(input.monthName)}</strong>. يمكنك الآن مشاهدة محاضرات هذا الشهر من لوحة الطالب.</p>
<p style="margin:0;">بالتوفيق.</p>`,
    );
    return { subject, text, html };
  }

  const subject = `تحديث بخصوص طلب اشتراكك — ${input.monthName}`;
  const noteLine = input.note ? `\n\nملاحظة: ${input.note}` : "";
  const text =
    `مرحباً ${input.studentName}،\n\n` +
    `لم تتم الموافقة على طلب اشتراكك في شهر ${input.monthName} في الوقت الحالي.` +
    `${noteLine}\n\n` +
    `يمكنك التواصل معنا أو إعادة إرسال الطلب لاحقاً.`;
  const noteHtml = input.note
    ? `<p style="margin:0 0 8px;color:#6b665c;">ملاحظة: ${escapeHtml(input.note)}</p>`
    : "";
  const html = shell(
    `<h1 style="font-size:20px;margin:0 0 12px;">تحديث بخصوص طلب اشتراكك</h1>
<p style="margin:0 0 8px;">مرحباً <strong>${escapeHtml(input.studentName)}</strong>،</p>
<p style="margin:0 0 8px;">لم تتم الموافقة على طلب اشتراكك في شهر <strong>${escapeHtml(input.monthName)}</strong> في الوقت الحالي.</p>
${noteHtml}
<p style="margin:0;">يمكنك التواصل معنا أو إعادة إرسال الطلب لاحقاً.</p>`,
  );
  return { subject, text, html };
}

export function lecturePublishedContent(
  input: LecturePublishedEmail,
): EmailContent {
  const subject = `محاضرة جديدة: ${input.lectureTitle} — ${input.monthName}`;
  const text =
    `مرحباً ${input.studentName}،\n\n` +
    `تم نشر محاضرة جديدة بعنوان «${input.lectureTitle}» ضمن شهر ${input.monthName}.\n` +
    `للمشاهدة: ${input.lectureUrl}\n\n` +
    `بالتوفيق.`;
  const html = shell(
    `<h1 style="font-size:20px;margin:0 0 12px;">محاضرة جديدة متاحة</h1>
<p style="margin:0 0 8px;">مرحباً <strong>${escapeHtml(input.studentName)}</strong>،</p>
<p style="margin:0 0 16px;">تم نشر محاضرة جديدة بعنوان «<strong>${escapeHtml(input.lectureTitle)}</strong>» ضمن شهر <strong>${escapeHtml(input.monthName)}</strong>.</p>
<p style="margin:0 0 8px;"><a href="${escapeAttr(input.lectureUrl)}" style="display:inline-block;background:#1c1b19;color:#fff;text-decoration:none;padding:10px 20px;border-radius:9px;">مشاهدة المحاضرة</a></p>`,
  );
  return { subject, text, html };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(s: string): string {
  return escapeHtml(s);
}
