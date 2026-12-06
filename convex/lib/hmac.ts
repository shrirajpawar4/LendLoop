/**
 * HMAC-SHA256 signing for the Convex <-> n8n webhooks. Web Crypto only (default Convex runtime).
 *
 * Spec: signature = hex( HMAC_SHA256(secret, `${timestamp}.${rawBody}`) ), sent as
 *   X-LendLoop-Signature: sha256=<hex>
 *   X-LendLoop-Timestamp: <unix seconds>
 */
export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const EVENT_ID_HEADER = "X-LendLoop-Event-Id";
const SIGNATURE_PREFIX = "sha256=";

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Returns the lowercase hex HMAC-SHA256 of `${timestamp}.${body}`. */
export async function sign(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`));
  return toHex(mac);
}

/** Full header value for a hex signature. */
export function signatureHeaderValue(hex: string): string {
  return `${SIGNATURE_PREFIX}${hex}`;
}

/** Compares equal-length strings without early exit. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * True iff the header is well-formed `sha256=<64 hex>`, the timestamp is a unix-seconds integer
 * within +/- toleranceSeconds of now (stale and future both rejected), and the signature matches.
 */
export async function verify(
  secret: string,
  timestamp: string | null | undefined,
  body: string,
  signatureHeader: string | null | undefined,
  nowSeconds: number,
  toleranceSeconds: number,
): Promise<boolean> {
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return false;
  if (!signatureHeader || !signatureHeader.startsWith(SIGNATURE_PREFIX)) return false;
  const provided = signatureHeader.slice(SIGNATURE_PREFIX.length);
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return false;
  const expected = await sign(secret, timestamp, body);
  return constantTimeEqual(expected, provided);
}
