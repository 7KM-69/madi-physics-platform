// =============================================================================
// Tiny typed client for our API routes (browser). Every route answers with the
// locked shape { error, code? } on failure — so callers switch on `result.code`
// (a stable token), NEVER on the human message. Success returns the parsed JSON.
// =============================================================================

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; error: string };

/**
 * Call an API route. On a non-2xx it reads the { error, code } body and returns
 * a typed failure; `code` falls back to a synthetic token if the body was not
 * the expected shape (e.g. a network/HTML error), so callers can always switch.
 */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...init?.headers,
      },
    });
  } catch {
    return { ok: false, status: 0, code: "NETWORK", error: "تعذّر الاتصال بالخادم." };
  }

  if (res.ok) {
    // 204 or empty body → undefined data.
    const text = await res.text();
    return { ok: true, data: (text ? JSON.parse(text) : undefined) as T };
  }

  let code = "UNKNOWN";
  let error = "حدث خطأ غير متوقّع.";
  try {
    const body = await res.json();
    if (body && typeof body.code === "string") code = body.code;
    if (body && typeof body.error === "string") error = body.error;
  } catch {
    /* non-JSON error body — keep the defaults */
  }
  return { ok: false, status: res.status, code, error };
}
