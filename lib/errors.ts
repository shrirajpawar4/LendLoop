import { ConvexError } from "convex/values";

const FALLBACK = "Something went wrong. Please try again.";

/** Pulls a friendly message out of a ConvexError ({ code, message }) or a plain string payload. */
export function errorMessage(e: unknown, fallback: string = FALLBACK): string {
  if (e instanceof ConvexError) {
    const data: unknown = e.data;
    if (typeof data === "string") return data;
    if (data && typeof data === "object" && "message" in data) {
      const m = (data as { message: unknown }).message;
      if (typeof m === "string") return m;
    }
  }
  return fallback;
}

/** Error code (UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | VALIDATION | CONFLICT) if present. */
export function errorCode(e: unknown): string | null {
  if (e instanceof ConvexError) {
    const data: unknown = e.data;
    if (data && typeof data === "object" && "code" in data) {
      const c = (data as { code: unknown }).code;
      if (typeof c === "string") return c;
    }
  }
  return null;
}
