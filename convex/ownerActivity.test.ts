// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const NOW = new Date("2026-06-10T12:00:00Z");
const idn = (subject: string, email: string, name: string) => ({
  subject,
  email,
  email_verified: true,
  emailVerified: true,
  name,
});

async function setup() {
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  const t = convexTest(schema, modules);
  const owner = t.withIdentity(idn("owner", "owner@example.com", "Olive Owner"));
  const bob = t.withIdentity(idn("bob", "bob-secret@example.com", "Bob Borrower"));
  const stranger = t.withIdentity(idn("stranger", "stranger@example.com", "Sam Stranger"));
  const admin = t.withIdentity(idn("admin", "admin@example.com", "Ada Admin"));
  for (const u of [owner, bob, stranger, admin]) await u.mutation(api.users.ensureUser, {});
  const toolId = await owner.mutation(api.tools.create, {
    name: "Cordless Drill",
    category: "power_tools",
    condition: "good",
    description: "18V drill",
  });
  return { t, owner, bob, stranger, admin, toolId };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("tools.ownerActivity", () => {
  it("rejects anonymous callers, other members and accepts the owner and an admin", async () => {
    const { t, owner, stranger, admin, toolId } = await setup();
    await expect(t.query(api.tools.ownerActivity, { toolId })).rejects.toMatchObject({
      data: { code: "UNAUTHENTICATED" },
    });
    await expect(stranger.query(api.tools.ownerActivity, { toolId })).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
    expect(await owner.query(api.tools.ownerActivity, { toolId })).toEqual({ pending: [], loans: [] });
    expect(await admin.query(api.tools.ownerActivity, { toolId })).toEqual({ pending: [], loans: [] });
  });

  it("lists pending requests and active loans with minimal fields (no emails)", async () => {
    const { owner, bob, toolId } = await setup();
    const r1 = await bob.mutation(api.requests.create, {
      toolId,
      startDate: "2026-06-20",
      endDate: "2026-06-22",
      message: "For the fence",
    });
    const r2 = await bob.mutation(api.requests.create, { toolId, startDate: "2026-06-12", endDate: "2026-06-14" });
    await owner.mutation(api.requests.approve, { requestId: r2 });

    const res = await owner.query(api.tools.ownerActivity, { toolId });
    expect(res.pending).toHaveLength(1);
    expect(res.pending[0]).toMatchObject({
      _id: r1,
      startDate: "2026-06-20",
      endDate: "2026-06-22",
      message: "For the fence",
      borrower: { name: "Bob Borrower", isYou: false },
    });
    expect(res.loans).toHaveLength(1);
    expect(res.loans[0]).toMatchObject({ startDate: "2026-06-12", endDate: "2026-06-14", displayState: "upcoming" });
    expect(JSON.stringify(res)).not.toContain("bob-secret@example.com");
    expect(JSON.stringify(res)).not.toContain("@");
  });

  it("drops returned loans and declined requests", async () => {
    const { owner, bob, toolId } = await setup();
    const r1 = await bob.mutation(api.requests.create, { toolId, startDate: "2026-06-12", endDate: "2026-06-14" });
    const loanId = await owner.mutation(api.requests.approve, { requestId: r1 });
    await owner.mutation(api.loans.markReturned, { loanId });
    const r2 = await bob.mutation(api.requests.create, { toolId, startDate: "2026-06-20", endDate: "2026-06-22" });
    await owner.mutation(api.requests.decline, { requestId: r2 });
    expect(await owner.query(api.tools.ownerActivity, { toolId })).toEqual({ pending: [], loans: [] });
  });
});
