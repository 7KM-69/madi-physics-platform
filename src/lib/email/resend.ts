// =============================================================================
// Resend email provider (real). UNVERIFIED against a live account (none exists
// yet); written to the documented SDK. Never logs the recipient's full body.
// =============================================================================

import "server-only";
import { Resend } from "resend";
import { resendConfig } from "@/lib/env";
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

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend" as const;
  private client: Resend;
  private from: string;

  constructor() {
    const { apiKey, from } = resendConfig();
    this.client = new Resend(apiKey);
    this.from = from;
  }

  async sendRequestDecisionEmail(
    input: RequestDecisionEmail,
  ): Promise<SendResult> {
    const { subject, text, html } = requestDecisionContent(input);
    return this.send(input.to, subject, text, html);
  }

  async sendLecturePublishedEmail(
    input: LecturePublishedEmail,
  ): Promise<SendResult> {
    const { subject, text, html } = lecturePublishedContent(input);
    return this.send(input.to, subject, text, html);
  }

  private async send(
    to: string,
    subject: string,
    text: string,
    html: string,
  ): Promise<SendResult> {
    const { data, error } = await this.client.emails.send({
      from: this.from,
      to,
      subject,
      text,
      html,
    });
    if (error) {
      // Log the provider error detail; the caller decides how to proceed
      // (dispatch is best-effort, so a failure here does not abort the batch).
      console.error("[email:resend] send failed", {
        to,
        subject,
        error: error.message,
      });
      return { ok: false };
    }
    return { ok: true, id: data?.id };
  }
}
