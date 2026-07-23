// =============================================================================
// Shared Zod pieces used across route boundaries. Every request body, query
// param, and route param is parsed through Zod before it touches a query.
// =============================================================================

import { z } from "zod";
import { Errors } from "@/lib/http";

/** A UUID route/query param. */
export const uuid = z.string().uuid();

/** Parse a route param that must be a UUID, or throw a 400. */
export function parseUuidParam(value: string, label = "id"): string {
  const result = uuid.safeParse(value);
  if (!result.success) {
    throw Errors.badRequest(`Invalid ${label}`, "INVALID_PARAM");
  }
  return result.data;
}

/** Clamp pagination to sane, server-enforced bounds. */
export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type Pagination = z.infer<typeof paginationSchema>;
