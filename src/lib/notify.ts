// =============================================================================
// Notification dispatch. Writes in-app notification rows (service role — clients
// have NO insert policy on notifications) and sends emails BEST-EFFORT: one bad
// recipient or a down mail provider must never abort the batch or roll back the
// decision/publish that triggered it. Email failures are logged, not thrown.
// =============================================================================

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appBaseUrl } from "@/lib/env";
import { getEmailProvider } from "@/lib/email/provider";

export interface Recipient {
  id: string;
  email: string;
  full_name: string;
}

export interface MonthRef {
  id: string;
  display_name: string;
}

/**
 * Notify a single student that their month request was decided.
 * Inserts the notification row, then sends the decision email best-effort.
 */
export async function dispatchDecision(
  service: SupabaseClient,
  args: {
    student: Recipient;
    month: MonthRef;
    approved: boolean;
    note?: string | null;
  },
): Promise<void> {
  const { student, month, approved, note } = args;

  const title = approved
    ? "تمت الموافقة على اشتراكك"
    : "تحديث بخصوص طلب اشتراكك";
  const body = approved
    ? `يمكنك الآن مشاهدة محاضرات شهر ${month.display_name}.`
    : note?.trim()
      ? note.trim()
      : `لم تتم الموافقة على طلب شهر ${month.display_name} في الوقت الحالي.`;

  const { error } = await service.from("notifications").insert({
    student_id: student.id,
    type: approved ? "request_approved" : "request_rejected",
    month_id: month.id,
    title,
    body,
  });
  if (error) {
    // The in-app notification is the durable channel; log if it fails but do
    // not throw — the decision itself has already committed.
    console.error("[notify] decision notification insert failed", {
      studentId: student.id,
      monthId: month.id,
      error: error.message,
    });
  }

  try {
    const email = await getEmailProvider();
    await email.sendRequestDecisionEmail({
      to: student.email,
      studentName: student.full_name,
      monthName: month.display_name,
      approved,
      note,
    });
  } catch (err) {
    console.error("[notify] decision email failed", {
      studentId: student.id,
      error: err instanceof Error ? err.message : err,
    });
  }
}

/**
 * Notify every approved student of a month that a lecture was published.
 * Bulk-inserts notification rows in one call, then sends emails per recipient
 * best-effort so one bad address does not stop the rest.
 */
export async function dispatchLecturePublished(
  service: SupabaseClient,
  args: {
    lecture: { id: string; title: string };
    month: MonthRef;
    recipients: Recipient[];
  },
): Promise<{ notified: number; emailed: number }> {
  const { lecture, month, recipients } = args;
  if (recipients.length === 0) return { notified: 0, emailed: 0 };

  const title = `محاضرة جديدة: ${lecture.title}`;
  const body = `ضمن شهر ${month.display_name}`;

  const rows = recipients.map((r) => ({
    student_id: r.id,
    type: "lecture_published" as const,
    lecture_id: lecture.id,
    month_id: month.id,
    title,
    body,
  }));

  const { error, count } = await service
    .from("notifications")
    .insert(rows, { count: "exact" });
  if (error) {
    console.error("[notify] lecture notifications insert failed", {
      lectureId: lecture.id,
      recipients: recipients.length,
      error: error.message,
    });
  }

  const lectureUrl = `${appBaseUrl()}/lectures/${lecture.id}`;
  const email = await getEmailProvider();
  let emailed = 0;
  // Sequential + individually guarded: a throw for one address cannot abort
  // the loop. Volume is small (< 100 students), so no batching needed.
  for (const r of recipients) {
    try {
      const res = await email.sendLecturePublishedEmail({
        to: r.email,
        studentName: r.full_name,
        monthName: month.display_name,
        lectureTitle: lecture.title,
        lectureUrl,
      });
      if (res.ok) emailed += 1;
    } catch (err) {
      console.error("[notify] lecture email failed", {
        studentId: r.id,
        error: err instanceof Error ? err.message : err,
      });
    }
  }

  return { notified: error ? 0 : (count ?? rows.length), emailed };
}

/**
 * Convenience over dispatchLecturePublished: load the month label and every
 * approved student for that month, then dispatch. One place owns the recipient
 * query so the create and edit routes cannot drift.
 */
export async function notifyMonthOfPublishedLecture(
  service: SupabaseClient,
  args: { lectureId: string; lectureTitle: string; monthId: string },
): Promise<{ notified: number; emailed: number }> {
  const { lectureId, lectureTitle, monthId } = args;

  const [{ data: month }, { data: grantRows }] = await Promise.all([
    service
      .from("months")
      .select("id, display_name")
      .eq("id", monthId)
      .maybeSingle<MonthRef>(),
    service
      .from("month_access_requests")
      .select("student:profiles!student_id ( id, full_name, email )")
      .eq("month_id", monthId)
      .eq("status", "approved"),
  ]);

  if (!month || !grantRows) {
    console.error("[notify] could not load recipients for published lecture", {
      lectureId,
      monthId,
    });
    return { notified: 0, emailed: 0 };
  }

  // Flatten the embeds and de-dupe by student id defensively.
  const byId = new Map<string, Recipient>();
  for (const row of grantRows as unknown as { student: Recipient | null }[]) {
    if (row.student) byId.set(row.student.id, row.student);
  }

  return dispatchLecturePublished(service, {
    lecture: { id: lectureId, title: lectureTitle },
    month,
    recipients: [...byId.values()],
  });
}
