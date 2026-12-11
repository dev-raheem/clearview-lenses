import type { ZodError } from "zod";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string>): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  return { ok: false, error, fieldErrors };
}

export function zodFieldErrors(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function fromZod(error: ZodError, message = "Please correct the highlighted fields.") {
  return fail(message, zodFieldErrors(error));
}

/** Errors whose message is safe to show to the user. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

const SAFE_ERRORS = new Set(["UserFacingError", "AuthorizationError", "ConfigurationError"]);

export function toActionError(error: unknown, fallback = "Something went wrong. Please try again."): { ok: false; error: string } {
  if (error instanceof Error && SAFE_ERRORS.has(error.name)) return { ok: false, error: error.message };
  // Re-throw Next.js control-flow errors (redirect / notFound)
  if (error && typeof error === "object" && "digest" in error && typeof (error as { digest?: unknown }).digest === "string" && String((error as { digest: string }).digest).startsWith("NEXT_")) {
    throw error;
  }
  console.error("[action]", error instanceof Error ? `${error.name}: ${error.message}` : error);
  return { ok: false, error: fallback };
}
