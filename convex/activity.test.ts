// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const idn = (subject: string, email: string, name = subject) => ({
  subject,
  email,
  email_verified: true,
  emailVerified: true,
  name,
});

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ data: { code } });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function setup() {
  const t = convexTest(schema, modules);
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  const lender = t.withIdentity(idn("lender", "lender@example.com", "Len Lender"));
  const borrower = t.withIdentity(idn("borrower", "borrower@example.com", "Bo Borrower"));
  const stranger = t.withIdentity(idn("stranger", "stranger@example.com", "Sam Stranger"));
  const admin = t.withIdentity(idn("admin", "admin@example.com", "Ada Admin"));
  for (const u of [lender, borrower, stranger, admin]) await u.mutation(api.users.ensureUser, {});
  const ids = await t.run(async (ctx) => {
    const byClerk = async (c: string) =>
      (await ctx.db.query("users").withIndex("by_clerkId", (q) => q.eq("clerkId", c)).unique())!._id;
    const lenderId = await byClerk("lender");
    const borrowerId = await byClerk("borrower");
    const toolId = await ctx.db.insert("tools", {
      ownerId: lenderId, name: "Drill", category: "power_tools", condition: "good", description: "", createdAt: 1, updatedAt: 1,
    });
    const base = { toolId, borrowerId, lenderId, startDate: "2026-11-01", endDate: "2026-11-05" };
    const requestId = await ctx.db.insert("requests", { ...base, status: "approved", createdAt: 1 });
    const loanId = await ctx.db.insert("loans", { ...base, requestId, status: "active", createdAt: 1 });
    return { loanId, requestId };
  });
  return { t, lender, borrower, stranger, admin, ...ids };
}

type T = Awaited<ReturnType<typeof setup>>["t"];

const addEvent = (t: T, requestId: string, over: Record<string, unknown> = {}) =>
  t.run(async (ctx) => {
    await ctx.db.insert("automationEvents", {
      eventId: crypto.randomUUID(),
      type: "request.approved",
      payload: { recipient: { email: "secret@example.com" } },
      status: "delivered",
      attempts: 1,
      nextAttemptAt: 1,
      subjectType: "request",
      subjectId: requestId,
      createdAt: 1000,
      deliveredAt: 2000,
      notifiedAt: 2500,
      ...over,
    });
  });

describe("loans.activity", () => {
  it("is limited to participants and admins", async () => {
    const { t, lender, borrower, stranger, admin, loanId } = await setup();
    await expectCode(t.query(api.loans.activity, { loanId }), "UNAUTHENTICATED");
    await expectCode(stranger.query(api.loans.activity, { loanId }), "FORBIDDEN");
    for (const u of [lender, borrower, admin]) expect(await u.query(api.loans.activity, { loanId })).toEqual([]);
  });

  it("returns events and reminders newest first, with minimal fields only", async () => {
    const { t, borrower, loanId, requestId } = await setup();
    await addEvent(t, requestId);
    await addEvent(t, requestId, { type: "request.created", status: "failed", attempts: 5, notifiedAt: undefined, deliveredAt: undefined, createdAt: 500 });
    await addEvent(t, "other-request"); // another request's event must not leak in
    await t.run(async (ctx) => {
      await ctx.db.insert("reminderLogs", {
        idempotencyKey: "k1", loanId: (await ctx.db.query("loans").first())!._id, borrowerId: (await ctx.db.query("users").first())!._id,
        dueDate: "2026-11-05", status: "sent", claimedAt: 3000, sentAt: 3500,
      });
    });
    const items = await borrower.query(api.loans.activity, { loanId });
    expect(items.map((i) => [i.kind, i.status])).toEqual([
      ["reminder.overdue", "sent"],
      ["request.approved", "sent"],
      ["request.created", "failed"],
    ]);
    for (const i of items) expect(Object.keys(i).sort()).toEqual(["at", "attempts", "kind", "status"]);
    expect(JSON.stringify(items)).not.toContain("example.com");
  });
});

describe("loans.get viewer flags", () => {
  it("flags lender, borrower and admin correctly", async () => {
    const { lender, borrower, admin, loanId } = await setup();
    const l = await lender.query(api.loans.get, { loanId });
    const b = await borrower.query(api.loans.get, { loanId });
    const a = await admin.query(api.loans.get, { loanId });
    expect([l.viewerIsLender, l.viewerIsBorrower]).toEqual([true, false]);
    expect([b.viewerIsLender, b.viewerIsBorrower]).toEqual([false, true]);
    expect([a.viewerIsLender, a.viewerIsBorrower]).toEqual([true, false]);
  });
  it("a borrower still cannot mark returned", async () => {
    const { borrower, loanId } = await setup();
    await expectCode(borrower.mutation(api.loans.markReturned, { loanId }), "FORBIDDEN");
  });
});

describe("request notification status", () => {
  it("shows the latest event status to borrower and lender, null when none", async () => {
    const { t, lender, borrower, requestId } = await setup();
    expect((await borrower.query(api.requests.listMine, {}))[0].notification).toBeNull();
    await addEvent(t, requestId, { type: "request.created", status: "failed", notifiedAt: undefined, deliveredAt: undefined, createdAt: 1000 });
    expect((await borrower.query(api.requests.listMine, {}))[0].notification).toBe("failed");
    await addEvent(t, requestId, { status: "pending", notifiedAt: undefined, deliveredAt: undefined, createdAt: 2000 });
    expect((await borrower.query(api.requests.listMine, {}))[0].notification).toBe("sending");
    await addEvent(t, requestId, { createdAt: 3000 });
    expect((await borrower.query(api.requests.listMine, {}))[0].notification).toBe("sent");
    // listIncoming only lists pending requests; make one pending and check the lender view.
    await t.run(async (ctx) => await ctx.db.patch(requestId as Id<"requests">, { status: "pending" }));
    expect((await lender.query(api.requests.listIncoming, {}))[0].notification).toBe("sent");
  });
});

describe("orphan photo cleanup", () => {
  const store = (t: T) => t.run(async (ctx) => await ctx.storage.store(new Blob(["x"], { type: "image/png" })));
  const exists = (t: T, id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get(id)) !== null);

  it("deletes orphans older than 24h; keeps fresh orphans and referenced files", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { t, lender } = await setup();
    const oldOrphan = await store(t);
    const oldReferenced = await store(t);
    const toolId = await lender.mutation(api.tools.create, {
      name: "Saw", category: "power_tools", condition: "good", description: "x", photoId: oldReferenced,
    });
    vi.setSystemTime(Date.now() + 25 * 3600 * 1000);
    const freshOrphan = await store(t);
    const res = await t.mutation(internal.maintenance.cleanupOrphanPhotos, {});
    expect(res.deleted).toBe(1);
    expect(await exists(t, oldOrphan)).toBe(false);
    expect(await exists(t, oldReferenced)).toBe(true);
    expect(await exists(t, freshOrphan)).toBe(true);
    expect((await lender.query(api.tools.get, { toolId })).photoUrl).not.toBeNull();
  });
});
