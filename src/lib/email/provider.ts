// =============================================================================
// Email provider interface + factory.
//
// Two transactional emails, in Arabic:
//   sendRequestDecisionEmail  — a student's month request was approved/rejected.
//   sendLecturePublishedEmail — a new lecture went live in a student's month.
//
// The route layer depends only on this interface; the factory swaps mock/real
// by env toggle (EMAIL_PROVIDER). Sending is best-effort at the call site: one
// bad recipient must never abort a batch, so callers catch per-recipient.
// =============================================================================

import "server-only";
import { emailProviderName } from "@/lib/env";

export interface RequestDecisionEmail {
  to: string;
  studentName: string;
  monthName: string;
  approved: boolean;
  /** Optional admin note shown on rejection. */
  note?: string | null;
}

export interface LecturePublishedEmail {
  to: string;
  studentName: string;
  monthName: string;
  lectureTitle: string;
  /** Absolute URL to the lecture inside the app. */
  lectureUrl: string;
}

export interface SendResult {
  ok: boolean;
  /** Provider message id when available (real provider). */
  id?: string;
}

export interface EmailProvider {
  readonly name: "mock" | "resend";
  sendRequestDecisionEmail(input: RequestDecisionEmail): Promise<SendResult>;
  sendLecturePublishedEmail(input: LecturePublishedEmail): Promise<SendResult>;
}

let cached: EmailProvider | null = null;

/** Returns the configured email provider (mock unless EMAIL_PROVIDER=resend). */
export async function getEmailProvider(): Promise<EmailProvider> {
  if (cached) return cached;
  if (emailProviderName() === "resend") {
    const { ResendEmailProvider } = await import("./resend");
    cached = new ResendEmailProvider();
  } else {
    const { MockEmailProvider } = await import("./mock");
    cached = new MockEmailProvider();
  }
  return cached;
}
