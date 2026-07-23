// =============================================================================
// Student read-side queries (UI lane). All reads go through the RLS-scoped
// session client, so a student can only ever see: any month (read-open), their
// own access requests, and lectures/pdfs for months they hold an APPROVED
// request for. The database enforces the gate; this file just shapes the rows
// into the view-models the components render.
// =============================================================================

import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";

export type MonthState =
  | "approved"
  | "pending"
  | "rejected"
  | "locked"
  | "none";

export interface MonthCardData {
  id: string;
  displayName: string;
  monthNumber: number;
  state: MonthState;
  /** Published lecture count — known only for approved months, else null. */
  lectureCount: number | null;
  /** Admin's rejection note, when state === "rejected". */
  adminNote: string | null;
}

export interface StudentDashboard {
  months: MonthCardData[];
  stats: { approved: number; pending: number; lectures: number };
}

interface RequestSlim {
  month_id: string;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  requested_at: string;
}

/** Reduce a student's requests for one month to a single effective state. */
function resolveState(
  reqs: RequestSlim[],
  isOpen: boolean,
): { state: MonthState; adminNote: string | null } {
  const approved = reqs.find((r) => r.status === "approved");
  if (approved) return { state: "approved", adminNote: null };
  const pending = reqs.find((r) => r.status === "pending");
  if (pending) return { state: "pending", adminNote: null };
  if (!isOpen) return { state: "locked", adminNote: null };
  // Newest rejection carries the note the student should read.
  const rejected = reqs
    .filter((r) => r.status === "rejected")
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at))[0];
  if (rejected) return { state: "rejected", adminNote: rejected.admin_note };
  return { state: "none", adminNote: null };
}

export async function getStudentDashboard(
  studentId: string,
): Promise<StudentDashboard> {
  const supabase = await createServerSupabase();

  const [monthsRes, reqRes, lecturesRes] = await Promise.all([
    supabase
      .from("months")
      .select("id, month_number, display_name, is_open_for_requests")
      .order("month_number", { ascending: false }),
    supabase
      .from("month_access_requests")
      .select("month_id, status, admin_note, requested_at")
      .eq("student_id", studentId),
    // RLS returns published lectures only for months this student is approved
    // for — so this doubles as the per-approved-month count source.
    supabase.from("lectures").select("month_id").not("published_at", "is", null),
  ]);

  const months = monthsRes.data ?? [];
  const requests = (reqRes.data ?? []) as RequestSlim[];
  const visibleLectures = lecturesRes.data ?? [];

  const reqByMonth = new Map<string, RequestSlim[]>();
  for (const r of requests) {
    const list = reqByMonth.get(r.month_id) ?? [];
    list.push(r);
    reqByMonth.set(r.month_id, list);
  }

  const countByMonth = new Map<string, number>();
  for (const l of visibleLectures) {
    countByMonth.set(l.month_id, (countByMonth.get(l.month_id) ?? 0) + 1);
  }

  const cards: MonthCardData[] = months.map((m) => {
    const { state, adminNote } = resolveState(
      reqByMonth.get(m.id) ?? [],
      m.is_open_for_requests,
    );
    return {
      id: m.id,
      displayName: m.display_name,
      monthNumber: m.month_number,
      state,
      lectureCount: state === "approved" ? countByMonth.get(m.id) ?? 0 : null,
      adminNote,
    };
  });

  const approved = cards.filter((c) => c.state === "approved");
  const pending = cards.filter((c) => c.state === "pending").length;
  const lectures = approved.reduce((sum, c) => sum + (c.lectureCount ?? 0), 0);

  return { months: cards, stats: { approved: approved.length, pending, lectures } };
}

export interface MonthLectureItem {
  id: string;
  title: string;
  sequenceNumber: number;
  pdfCount: number;
  hasVideo: boolean;
}

export interface StudentMonthView {
  month: { id: string; displayName: string; monthNumber: number };
  state: MonthState;
  adminNote: string | null;
  lectures: MonthLectureItem[];
}

/** null => month does not exist (page should 404). */
export async function getStudentMonth(
  studentId: string,
  monthId: string,
): Promise<StudentMonthView | null> {
  const supabase = await createServerSupabase();

  const { data: month } = await supabase
    .from("months")
    .select("id, display_name, month_number, is_open_for_requests")
    .eq("id", monthId)
    .maybeSingle();

  if (!month) return null;

  const { data: reqs } = await supabase
    .from("month_access_requests")
    .select("month_id, status, admin_note, requested_at")
    .eq("student_id", studentId)
    .eq("month_id", monthId);

  const { state, adminNote } = resolveState(
    (reqs ?? []) as RequestSlim[],
    month.is_open_for_requests,
  );

  let lectures: MonthLectureItem[] = [];
  if (state === "approved") {
    // RLS only returns these rows because the student is approved for the month.
    const { data: rows } = await supabase
      .from("lectures")
      .select("id, title, sequence_number, bunny_video_id")
      .eq("month_id", monthId)
      .not("published_at", "is", null)
      .order("sequence_number", { ascending: true });

    const list = rows ?? [];
    const ids = list.map((l) => l.id);
    const pdfCount = new Map<string, number>();
    if (ids.length) {
      const { data: pdfs } = await supabase
        .from("lecture_pdfs")
        .select("lecture_id")
        .in("lecture_id", ids);
      for (const p of pdfs ?? []) {
        pdfCount.set(p.lecture_id, (pdfCount.get(p.lecture_id) ?? 0) + 1);
      }
    }

    lectures = list.map((l) => ({
      id: l.id,
      title: l.title,
      sequenceNumber: l.sequence_number,
      pdfCount: pdfCount.get(l.id) ?? 0,
      hasVideo: Boolean(l.bunny_video_id),
    }));
  }

  return {
    month: {
      id: month.id,
      displayName: month.display_name,
      monthNumber: month.month_number,
    },
    state,
    adminNote,
    lectures,
  };
}

export interface LecturePdfItem {
  id: string;
  fileName: string;
}

export interface StudentLectureView {
  lecture: { id: string; title: string; sequenceNumber: number; hasVideo: boolean };
  month: { id: string; displayName: string };
  pdfs: LecturePdfItem[];
}

/** null => lecture not viewable by this caller (page should 404). */
export async function getStudentLecture(
  lectureId: string,
): Promise<StudentLectureView | null> {
  const supabase = await createServerSupabase();

  // RLS: a student sees this row only when it is published AND they hold an
  // approved request for its month; an admin sees any lecture.
  const { data: lecture } = await supabase
    .from("lectures")
    .select("id, month_id, title, sequence_number, bunny_video_id")
    .eq("id", lectureId)
    .maybeSingle();

  if (!lecture) return null;

  const [monthRes, pdfRes] = await Promise.all([
    supabase
      .from("months")
      .select("id, display_name")
      .eq("id", lecture.month_id)
      .maybeSingle(),
    supabase
      .from("lecture_pdfs")
      .select("id, file_name, sort_order")
      .eq("lecture_id", lectureId)
      .order("sort_order", { ascending: true }),
  ]);

  if (!monthRes.data) return null;

  return {
    lecture: {
      id: lecture.id,
      title: lecture.title,
      sequenceNumber: lecture.sequence_number,
      hasVideo: Boolean(lecture.bunny_video_id),
    },
    month: { id: monthRes.data.id, displayName: monthRes.data.display_name },
    pdfs: (pdfRes.data ?? []).map((p) => ({ id: p.id, fileName: p.file_name })),
  };
}

export interface NotificationItem {
  id: string;
  type: "lecture_published" | "request_approved" | "request_rejected";
  title: string;
  body: string | null;
  isRead: boolean;
  createdAt: string;
  /** Computed in-app destination for this notification. */
  href: string;
}

function notificationHref(n: {
  lecture_id: string | null;
  month_id: string | null;
}): string {
  if (n.lecture_id) return `/lectures/${n.lecture_id}`;
  if (n.month_id) return `/months/${n.month_id}`;
  return "/dashboard";
}

export async function getNotifications(
  studentId: string,
): Promise<NotificationItem[]> {
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("notifications")
    .select("id, type, lecture_id, month_id, title, body, is_read, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    isRead: n.is_read,
    createdAt: n.created_at,
    href: notificationHref(n),
  }));
}

export async function getUnreadCount(studentId: string): Promise<number> {
  const supabase = await createServerSupabase();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("is_read", false);
  return count ?? 0;
}
