// =============================================================================
// Shared backend types.
//
// These mirror the database contract (docs/contracts/db-contract.md) VERBATIM —
// column names and types are copy-pasteable and must never drift. When a shape
// crosses the wire to the UI it is documented in docs/contracts/api-contract.md.
//
// The design agent keeps its own presentational shapes in src/lib/mock/types.ts;
// this file is the canonical server-side truth. Where the two disagree on a
// field name, THIS file (and the DB contract it mirrors) wins.
// =============================================================================

export type Role = "student" | "admin";

export type RequestStatus = "pending" | "approved" | "rejected";

export type NotificationType =
  | "lecture_published"
  | "request_approved"
  | "request_rejected";

// --- Row shapes (exactly the DB columns) -------------------------------------

export interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  created_at: string;
  updated_at: string;
}

export interface MonthRow {
  id: string;
  year: number;
  month_number: number; // 1..12
  display_name: string;
  is_open_for_requests: boolean;
  created_at: string;
  updated_at: string;
}

export interface LectureRow {
  id: string;
  month_id: string;
  title: string;
  sequence_number: number;
  bunny_video_id: string | null; // null => not yet playable
  published_at: string | null; // null => draft, invisible to students
  created_at: string;
  updated_at: string;
}

export interface LecturePdfRow {
  id: string;
  lecture_id: string;
  storage_path: string;
  file_name: string;
  sort_order: number;
  created_at: string;
}

export interface MonthAccessRequestRow {
  id: string;
  student_id: string;
  month_id: string;
  status: RequestStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
  admin_note: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  student_id: string;
  type: NotificationType;
  lecture_id: string | null;
  month_id: string | null;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
}

// --- The one error shape, every endpoint -------------------------------------

export interface ApiError {
  error: string;
  code?: string;
}
