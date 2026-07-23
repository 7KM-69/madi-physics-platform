// =============================================================================
// HTTP helpers: the single error shape, typed HttpError, a route wrapper that
// turns thrown errors into safe responses, and a Postgres-error mapper.
//
// Error shape (locked, every endpoint): { error: string, code?: string }
//   - `error`   : a safe, human-readable message for the caller.
//   - `code`    : a stable machine string the UI can switch on (e.g. NOT_FOUND).
//
// Detail goes to the server log; the caller gets the generic message. A leaked
// stack trace or raw DB error is a map of the system — never returned.
// =============================================================================

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiError } from "@/lib/types";

/**
 * A controlled failure a route can throw. `status` is the HTTP status; `code`
 * is the stable machine token; `message` is safe to show the caller.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

// Convenience constructors for the statuses we actually use.
export const Errors = {
  badRequest: (message = "Invalid request", code = "BAD_REQUEST") =>
    new HttpError(400, code, message),
  unauthorized: (message = "Authentication required", code = "UNAUTHENTICATED") =>
    new HttpError(401, code, message),
  forbidden: (message = "You do not have access to this resource", code = "FORBIDDEN") =>
    new HttpError(403, code, message),
  notFound: (message = "Not found", code = "NOT_FOUND") =>
    new HttpError(404, code, message),
  conflict: (message = "Conflicts with the current state", code = "CONFLICT") =>
    new HttpError(409, code, message),
  unprocessable: (message = "Unprocessable request", code = "UNPROCESSABLE") =>
    new HttpError(422, code, message),
};

export function ok<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export function errorResponse(
  status: number,
  message: string,
  code?: string,
): NextResponse<ApiError> {
  return NextResponse.json(code ? { error: message, code } : { error: message }, {
    status,
  });
}

/**
 * Shape a ZodError into a single safe message. We surface WHICH field failed
 * (path + reason) because it is not sensitive and makes the client debuggable,
 * but never echo the offending value.
 */
export function zodMessage(err: ZodError): string {
  const first = err.issues[0];
  if (!first) return "Invalid request body";
  const path = first.path.join(".");
  return path ? `${path}: ${first.message}` : first.message;
}

/**
 * Wrap a route handler so every thrown error becomes the one error shape:
 *   - HttpError  -> its status/code/message (intended, safe).
 *   - ZodError   -> 400 VALIDATION with the failing field.
 *   - anything else -> 500 generic; the real error is logged, never returned.
 *
 * The generic signature keeps Next's typed-route context intact.
 */
export function withRoute<Ctx>(
  handler: (req: Request, ctx: Ctx) => Promise<Response>,
): (req: Request, ctx: Ctx) => Promise<Response> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) {
        return errorResponse(err.status, err.message, err.code);
      }
      if (err instanceof ZodError) {
        return errorResponse(400, zodMessage(err), "VALIDATION");
      }
      // Unexpected: log the full detail server-side, return nothing revealing.
      console.error("[api] unhandled route error", {
        url: (() => {
          try {
            return new URL(req.url).pathname;
          } catch {
            return undefined;
          }
        })(),
        error: err instanceof Error ? { message: err.message, stack: err.stack } : err,
      });
      return errorResponse(500, "Internal server error", "INTERNAL");
    }
  };
}

/** Postgres error carrying a SQLSTATE `code`, as surfaced by supabase-js. */
export interface PostgresError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

/** True when a supabase-js error is the unique-violation SQLSTATE (23505). */
export function isUniqueViolation(err: PostgresError | null): boolean {
  return err?.code === "23505";
}
