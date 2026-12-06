// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest";
import { sign, signatureHeaderValue, verify } from "./lib/hmac";

const secret = "test-secret";
const body = '{"a":1}';
const now = 1_800_000_000;
const ts = String(now);

describe("hmac", () => {
  it("matches a known HMAC-SHA256 vector over `${ts}.${body}`", async () => {
    const hex = await sign(secret, ts, body);
    expect(hex).toMatch(/^[0-9a-f]{64}$/);
    const { createHmac } = await import("node:crypto");
    expect(hex).toBe(createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex"));
  });

  it("valid signature passes", async () => {
    const header = signatureHeaderValue(await sign(secret, ts, body));
    expect(await verify(secret, ts, body, header, now, 300)).toBe(true);
    expect(await verify(secret, ts, body, header, now + 300, 300)).toBe(true);
  });

  it("tampered body fails", async () => {
    const header = signatureHeaderValue(await sign(secret, ts, body));
    expect(await verify(secret, ts, '{"a":2}', header, now, 300)).toBe(false);
  });

  it("tampered signature and wrong secret fail", async () => {
    const hex = await sign(secret, ts, body);
    const flipped = (hex[0] === "a" ? "b" : "a") + hex.slice(1);
    expect(await verify(secret, ts, body, signatureHeaderValue(flipped), now, 300)).toBe(false);
    expect(await verify("other", ts, body, signatureHeaderValue(hex), now, 300)).toBe(false);
  });

  it("stale and future timestamps fail", async () => {
    const header = signatureHeaderValue(await sign(secret, ts, body));
    expect(await verify(secret, ts, body, header, now + 301, 300)).toBe(false);
    expect(await verify(secret, ts, body, header, now - 301, 300)).toBe(false);
  });

  it("malformed headers and timestamps fail", async () => {
    const hex = await sign(secret, ts, body);
    for (const h of [null, undefined, "", hex, `sha1=${hex}`, `sha256=${hex.slice(2)}`, `sha256=${hex.toUpperCase()}`, "sha256=zz"]) {
      expect(await verify(secret, ts, body, h, now, 300)).toBe(false);
    }
    const header = signatureHeaderValue(hex);
    for (const t of [null, undefined, "", "abc", "-5", "1.5"]) {
      expect(await verify(secret, t, body, header, now, 300)).toBe(false);
    }
  });
});
