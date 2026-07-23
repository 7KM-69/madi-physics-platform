// =============================================================================
// Mock email provider — logs "would send: <to> <subject>" and succeeds.
// Lets notification dispatch run end-to-end with no Resend account.
// =============================================================================

import "server-only";
import {
  lecturePublishedContent,
  requestDecisionContent,
} from "./content";
import type {
  EmailProvider,
  LecturePublishedEmail,
  RequestDecisionEmail,
  SendResult,
} from "./provider";

export class MockEmailProvider implements EmailProvider {
  readonly name = "mock" as const;

  async sendRequestDecisionEmail(
    input: RequestDecisionEmail,
  ): Promise<SendResult> {
    const { subject } = requestDecisionContent(input);
    console.info(`[email:mock] would send: ${input.to} — ${subject}`);
    return { ok: true };
  }

  async sendLecturePublishedEmail(
    input: LecturePublishedEmail,
  ): Promise<SendResult> {
    const { subject } = lecturePublishedContent(input);
    console.info(`[email:mock] would send: ${input.to} — ${subject}`);
    return { ok: true };
  }
}
