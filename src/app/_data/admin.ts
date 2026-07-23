// =============================================================================
// Admin read-side queries (UI lane). Reads go through the RLS-scoped session
// client; the admin policies grant admin-all visibility (profiles, months,
// lectures incl. drafts, access requests). Every mutation still goes through the
// service-role API routes — nothing here writes.
// =============================================================================

import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";

// Two FKs point at profiles (student_id, decided_by); disambiguate by column.
const REQUEST_SELECT = `
  id, student_id, month_id, status, requested_at, decided_at, decided_by, admin_note,
  student:profiles!student_id ( id, full_name, email ),
  month:months!month_id ( id, display_name, year, month_number )
`;

interface RequestJoinRow {
  id: string;
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  decided_at: string | null;
  admin_note: string | null;
  student: { full_name: string; email: string } | null;
  month: { display_name: string; month_number: number } | null;
}

export interface AdminQueueItem {
  id: string;
  studentName: string;
  studentEmail: string;
  monthName: string;
  monthNumber: number;
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
  decidedAt: string | null;
  adminNote: string | null;
}

function toQueueItem(r: RequestJoinRow): AdminQueueItem {
  return {
    id: r.id,
    studentName: r.student?.full_name ?? "طالب",
    studentEmail: r.student?.email ?? "",
    monthName: r.month?.display_name ?? "",
    monthNumber: r.month?.month_number ?? 0,
    status: r.status,
    requestedAt: r.requested_at,
    decidedAt: r.decided_at,
    adminNote: r.admin_note,
  };
}

export interface AdminDashboard {
  stats: { students: number; openMonths: number; publishedLectures: number };
  pendingCount: number;
  pendingPreview: AdminQueueItem[];
}

export async function getAdminDashboard(): Promise<AdminDashboard> {
  const supabase = await createServerSupabase();

  const [students, openMonths, publishedLectures, pending] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "student"),
    supabase
      .from("months")
      .select("id", { count: "exact", head: true })
      .eq("is_open_for_requests", true),
    supabase
      .from("lectures")
      .select("id", { count: "exact", head: true })
      .not("published_at", "is", null),
    supabase
      .from("month_access_requests")
      .select(REQUEST_SELECT, { count: "exact" })
      .eq("status", "pending")
      .order("requested_at", { ascending: false })
      .range(0, 4),
  ]);

  return {
    stats: {
      students: students.count ?? 0,
      openMonths: openMonths.count ?? 0,
      publishedLectures: publishedLectures.count ?? 0,
    },
    pendingCount: pending.count ?? 0,
    pendingPreview: ((pending.data ?? []) as unknown as RequestJoinRow[]).map(
      toQueueItem,
    ),
  };
}

export async function getPendingCount(): Promise<number> {
  const supabase = await createServerSupabase();
  const { count } = await supabase
    .from("month_access_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}

export interface AdminRequestsView {
  pending: AdminQueueItem[];
  history: AdminQueueItem[];
}

export async function getAdminRequests(): Promise<AdminRequestsView> {
  const supabase = await createServerSupabase();

  const [pendingRes, decidedRes] = await Promise.all([
    supabase
      .from("month_access_requests")
      .select(REQUEST_SELECT)
      .eq("status", "pending")
      .order("requested_at", { ascending: false }),
    supabase
      .from("month_access_requests")
      .select(REQUEST_SELECT)
      .neq("status", "pending")
      .order("decided_at", { ascending: false }),
  ]);

  return {
    pending: ((pendingRes.data ?? []) as unknown as RequestJoinRow[]).map(
      toQueueItem,
    ),
    history: ((decidedRes.data ?? []) as unknown as RequestJoinRow[]).map(
      toQueueItem,
    ),
  };
}

export interface AdminMonthCard {
  id: string;
  displayName: string;
  monthNumber: number;
  year: number;
  isOpen: boolean;
  publishedCount: number;
}

export async function getAdminMonths(): Promise<AdminMonthCard[]> {
  const supabase = await createServerSupabase();

  const [monthsRes, lecturesRes] = await Promise.all([
    supabase
      .from("months")
      .select("id, year, month_number, display_name, is_open_for_requests")
      .order("month_number", { ascending: false }),
    supabase.from("lectures").select("month_id").not("published_at", "is", null),
  ]);

  const published = new Map<string, number>();
  for (const l of lecturesRes.data ?? []) {
    published.set(l.month_id, (published.get(l.month_id) ?? 0) + 1);
  }

  return (monthsRes.data ?? []).map((m) => ({
    id: m.id,
    displayName: m.display_name,
    monthNumber: m.month_number,
    year: m.year,
    isOpen: m.is_open_for_requests,
    publishedCount: published.get(m.id) ?? 0,
  }));
}

export interface AdminMonthOption {
  id: string;
  displayName: string;
}

export async function getAdminMonthOptions(): Promise<AdminMonthOption[]> {
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("months")
    .select("id, display_name, month_number")
    .order("month_number", { ascending: true });
  return (data ?? []).map((m) => ({ id: m.id, displayName: m.display_name }));
}

export interface AdminPdfItem {
  id: string;
  fileName: string;
}

export interface AdminLectureItem {
  id: string;
  title: string;
  sequenceNumber: number;
  published: boolean;
  hasVideo: boolean;
  pdfs: AdminPdfItem[];
}

export interface AdminMonthLecturesView {
  month: { id: string; displayName: string; monthNumber: number; isOpen: boolean };
  lectures: AdminLectureItem[];
}

/** null => month does not exist (page should 404). */
export async function getAdminMonthLectures(
  monthId: string,
): Promise<AdminMonthLecturesView | null> {
  const supabase = await createServerSupabase();

  const { data: month } = await supabase
    .from("months")
    .select("id, display_name, month_number, is_open_for_requests")
    .eq("id", monthId)
    .maybeSingle();

  if (!month) return null;

  // Admin RLS returns drafts too.
  const { data: lectures } = await supabase
    .from("lectures")
    .select("id, title, sequence_number, bunny_video_id, published_at")
    .eq("month_id", monthId)
    .order("sequence_number", { ascending: true });

  const list = lectures ?? [];
  const ids = list.map((l) => l.id);

  const pdfsByLecture = new Map<string, AdminPdfItem[]>();
  if (ids.length) {
    const { data: pdfs } = await supabase
      .from("lecture_pdfs")
      .select("id, lecture_id, file_name, sort_order")
      .in("lecture_id", ids)
      .order("sort_order", { ascending: true });
    for (const p of pdfs ?? []) {
      const arr = pdfsByLecture.get(p.lecture_id) ?? [];
      arr.push({ id: p.id, fileName: p.file_name });
      pdfsByLecture.set(p.lecture_id, arr);
    }
  }

  return {
    month: {
      id: month.id,
      displayName: month.display_name,
      monthNumber: month.month_number,
      isOpen: month.is_open_for_requests,
    },
    lectures: list.map((l) => ({
      id: l.id,
      title: l.title,
      sequenceNumber: l.sequence_number,
      published: l.published_at !== null,
      hasVideo: Boolean(l.bunny_video_id),
      pdfs: pdfsByLecture.get(l.id) ?? [],
    })),
  };
}
