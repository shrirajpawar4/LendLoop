// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { appConfig } from "../config/app.config";
import { sign, signatureHeaderValue, verify } from "./lib/hmac";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const WEBHOOK_SECRET = "webhook-secret-for-tests";
const API_SECRET = "api-secret-for-tests";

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

async function setup() {
  const t = convexTest(schema, modules);
  const admin = t.withIdentity(idn("admin", "admin@example.com", "Ada Admin"));
  const user = t.withIdentity(idn("user", "user@example.com", "Una User"));
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  for (const u of [admin, user]) await u.mutation(api.users.ensureUser, {});
  return { t, admin, user };
}
type T = Awaited<ReturnType<typeof setup>>["t"];

async function insertEvent(
  t: T,
  over: Partial<{ eventId: string; status: "pending" | "delivering" | "delivered" | "failed"; attempts: number; processedAt: number }> = {},
) {
  const eventId = over.eventId ?? crypto.randomUUID();
  await t.run(async (ctx) => {
    await ctx.db.insert("automationEvents", {
      eventId,
      type: "request.created",
      payload: { eventId, type: "request.created", recipient: { email: "lender@example.com", name: "Len" } },
      status: over.status ?? "pending",
      attempts: over.attempts ?? 0,
      nextAttemptAt: Date.now(),
      subjectType: "request",
      subjectId: "req1",
      createdAt: Date.now(),
      processedAt: over.processedAt,
    });
  });
  return eventId;
}

const getEvent = (t: T, eventId: string) =>
  t.run(async (ctx) =>
    ctx.db.query("automationEvents").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique(),
  );
const count = (t: T, table: "automationEvents" | "reminderLogs" | "automationFailures") =>
  t.run(async (ctx) => (await ctx.db.query(table).collect()).length);

async function signedPost(t: T, path: string, body: string, opts: { secret?: string; ts?: number; header?: string } = {}) {
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const sig = opts.header ?? signatureHeaderValue(await sign(opts.secret ?? API_SECRET, ts, body));
  return await t.fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-LendLoop-Timestamp": ts, "X-LendLoop-Signature": sig },
    body,
  });
}
const post = (t: T, path: string, obj: unknown, opts?: Parameters<typeof signedPost>[3]) =>
  signedPost(t, path, JSON.stringify(obj), opts);

/** A loan row plus its borrower, for reminder tests. */
async function insertLoan(t: T, over: { status?: "active" | "returned"; endDate?: string } = {}) {
  return await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", {
      clerkId: "lender", email: "lender@example.com", emailVerified: true, name: "Len", role: "user", isTrustedLender: false, createdAt: 1,
    });
    const borrower = await ctx.db.insert("users", {
      clerkId: "borrower", email: "borrower@example.com", emailVerified: true, name: "Bo", role: "user", isTrustedLender: false, createdAt: 1,
    });
    const toolId = await ctx.db.insert("tools", {
      ownerId: owner, name: "Drill", category: "power_tools", condition: "good", description: "", createdAt: 1, updatedAt: 1,
    });
    const requestId = await ctx.db.insert("requests", {
      toolId, borrowerId: borrower, lenderId: owner, startDate: "2026-11-01", endDate: over.endDate ?? "2026-11-05", status: "approved", createdAt: 1,
    });
    return await ctx.db.insert("loans", {
      requestId, toolId, borrowerId: borrower, lenderId: owner, startDate: "2026-11-01",
      endDate: over.endDate ?? "2026-11-05", status: over.status ?? "active", createdAt: 1,
    });
  });
}

beforeEach(() => {
  vi.stubEnv("N8N_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("N8N_API_SECRET", API_SECRET);
  vi.stubEnv("CONVEX_SITE_URL", appConfig.environments.local.convexSiteUrl);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("deliver", () => {
  it("uses the production webhook URL on a cloud deployment, and fails clearly while it is still a TODO(deploy) placeholder", async () => {
    const { t } = await setup();
    vi.stubEnv("CONVEX_SITE_URL", "https://happy-animal-123.convex.site");
    const eventId = await insertEvent(t);
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.automation.deliver, { eventId });
    // Placeholder in config -> no request, event failed with a clear error (replayable once config is filled).
    expect(fetchMock).not.toHaveBeenCalled();
    const e = await t.run(async (ctx) => ctx.db.query("automationEvents").first());
    expect(e?.status).toBe("failed");
    expect(e?.lastError).toMatch(/not configured/);
  });

  it("2xx marks delivered and sends correct headers + verifiable signature over the exact body", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t);
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.automation.deliver, { eventId });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(appConfig.environments.local.n8nWebhookUrl);
    expect(init.method).toBe("POST");
    const h = init.headers as Record<string, string>;
    expect(h["Content-Type"]).toBe("application/json");
    expect(h["X-LendLoop-Event-Id"]).toBe(eventId);
    expect(h["X-LendLoop-Timestamp"]).toMatch(/^\d+$/);
    expect(h["X-LendLoop-Signature"]).toMatch(/^sha256=[0-9a-f]{64}$/);
    const body = init.body as string;
    expect(JSON.parse(body).eventId).toBe(eventId);
    expect(
      await verify(WEBHOOK_SECRET, h["X-LendLoop-Timestamp"], body, h["X-LendLoop-Signature"], Math.floor(Date.now() / 1000), 300),
    ).toBe(true);

    const e = await getEvent(t, eventId);
    expect(e?.status).toBe("delivered");
    expect(e?.deliveredAt).toBeTypeOf("number");
  });

  it("non-2xx: attempts++ with exponential backoff, back to pending", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T12:00:00.000Z"));
    const { t } = await setup();
    const eventId = await insertEvent(t);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })));
    const before = Date.now();
    await t.action(internal.automation.deliver, { eventId });
    const e = await getEvent(t, eventId);
    expect(e?.status).toBe("pending");
    expect(e?.attempts).toBe(1);
    expect(e?.lastError).toContain("500");
    const delay = 2 * appConfig.webhook.backoffBaseSeconds * 1000;
    expect(e!.nextAttemptAt).toBeGreaterThanOrEqual(before + delay);
    expect(e!.nextAttemptAt).toBeLessThan(before + delay + 5000);
  });

  it("network error also counts as an attempt", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    await t.action(internal.automation.deliver, { eventId });
    const e = await getEvent(t, eventId);
    expect(e?.attempts).toBe(1);
    expect(e?.lastError).toContain("ECONNREFUSED");
  });

  it("final failure goes to failed", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t, { attempts: appConfig.webhook.outboxMaxAttempts - 1 });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 502 })));
    await t.action(internal.automation.deliver, { eventId });
    const e = await getEvent(t, eventId);
    expect(e?.status).toBe("failed");
    expect(e?.attempts).toBe(appConfig.webhook.outboxMaxAttempts);
  });

  it("missing webhook secret: failed with a clear error, no fetch, not thrown", async () => {
    const { t } = await setup();
    vi.stubEnv("N8N_WEBHOOK_SECRET", "");
    const eventId = await insertEvent(t);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(t.action(internal.automation.deliver, { eventId })).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    const e = await getEvent(t, eventId);
    expect(e?.status).toBe("failed");
    expect(e?.lastError).toContain("N8N_WEBHOOK_SECRET");
  });

  it("already delivered events are skipped", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t, { status: "delivered" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.automation.deliver, { eventId });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("enqueueEvent schedules delivery (scheduler path, fake timers)", async () => {
    const { t, user } = await setup();
    const lender = t.withIdentity(idn("lender2", "l2@example.com", "Lee Lender"));
    await lender.mutation(api.users.ensureUser, {});
    const toolId = await lender.mutation(api.tools.create, {
      name: "Saw", category: "power_tools", condition: "good", description: "x",
    });
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    const start = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
    await user.mutation(api.requests.create, { toolId, startDate: start, endDate: end });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const events = await t.run(async (ctx) => await ctx.db.query("automationEvents").collect());
    expect(events).toHaveLength(1);
    expect(events[0].status).toBe("delivered");
  });

  it("redrive schedules due pending and stuck delivering events", async () => {
    const { t } = await setup();
    const a = await insertEvent(t);
    const b = await insertEvent(t, { status: "delivering" });
    await t.run(async (ctx) => {
      const ev = await ctx.db.query("automationEvents").withIndex("by_eventId", (q) => q.eq("eventId", b)).unique();
      await ctx.db.patch(ev!._id, { nextAttemptAt: Date.now() - 10 * 60 * 1000 });
    });
    await insertEvent(t, { status: "delivering" }); // fresh lease: not redriven
    expect(await t.mutation(internal.automation.redrive, {})).toBe(2);
    expect(a).not.toBe(b);
  });
});

describe("admin automation", () => {
  it("non-admin and anonymous are rejected", async () => {
    const { t, user } = await setup();
    const eventId = await insertEvent(t, { status: "failed" });
    await expectCode(user.query(api.admin.listAutomation, {}), "FORBIDDEN");
    await expectCode(user.mutation(api.admin.replayEvent, { eventId }), "FORBIDDEN");
    await expectCode(t.query(api.admin.listAutomation, {}), "UNAUTHENTICATED");
    const fid = await t.run(async (ctx) =>
      ctx.db.insert("automationFailures", { executionId: "e", workflowName: "w", failedAt: 1, errorSummary: "x", status: "open", createdAt: 1 }),
    );
    await expectCode(user.mutation(api.admin.dismissFailure, { failureId: fid }), "FORBIDDEN");
  });

  it("listAutomation returns minimal fields (no payload / emails) and open failures", async () => {
    const { t, admin } = await setup();
    await insertEvent(t, { status: "failed" });
    await insertEvent(t, { status: "pending" });
    await insertEvent(t, { status: "delivered" });
    await t.run(async (ctx) => {
      await ctx.db.insert("automationFailures", { executionId: "e1", workflowName: "w", failedAt: 1, errorSummary: "x", status: "open", createdAt: 1 });
      await ctx.db.insert("automationFailures", { executionId: "e2", workflowName: "w", failedAt: 1, errorSummary: "x", status: "dismissed", createdAt: 1 });
    });
    const r = await admin.query(api.admin.listAutomation, {});
    expect(r.events).toHaveLength(2);
    expect(r.failures).toHaveLength(1);
    expect(Object.keys(r.events[0]).sort()).toEqual(
      ["attempts", "createdAt", "eventId", "lastError", "status", "subject", "type"],
    );
    expect(JSON.stringify(r)).not.toContain("@example.com");
  });

  it("replayEvent: failed -> pending, attempts 0, reschedules; non-failed is CONFLICT", async () => {
    const { t, admin } = await setup();
    const eventId = await insertEvent(t, { status: "failed", attempts: 5, processedAt: 1 });
    const pendingId = await insertEvent(t, { status: "pending" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })));
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    await admin.mutation(api.admin.replayEvent, { eventId });
    const e = await getEvent(t, eventId);
    expect(e?.status).toBe("pending");
    expect(e?.attempts).toBe(0);
    expect(e?.processedAt).toBeUndefined();
    await expectCode(admin.mutation(api.admin.replayEvent, { eventId: pendingId }), "CONFLICT");
    await expectCode(admin.mutation(api.admin.replayEvent, { eventId: "nope" }), "NOT_FOUND");
    await t.finishInProgressScheduledFunctions();
  });

  it("dismissFailure marks it dismissed", async () => {
    const { t, admin } = await setup();
    const fid = await t.run(async (ctx) =>
      ctx.db.insert("automationFailures", { executionId: "e", workflowName: "w", failedAt: 1, errorSummary: "x", status: "open", createdAt: 1 }),
    );
    await admin.mutation(api.admin.dismissFailure, { failureId: fid });
    expect((await t.run(async (ctx) => ctx.db.get(fid)))?.status).toBe("dismissed");
    expect((await admin.query(api.admin.listAutomation, {})).failures).toHaveLength(0);
  });
});

describe("HTTP endpoints", () => {
  const paths = [
    ["/automation/events/claim", { eventId: "x" }],
    ["/automation/events/result", { eventId: "x", status: "sent" }],
    ["/automation/reminders/overdue", {}],
    ["/automation/reminders/claim", { loanId: "x", dueDate: "2026-11-05" }],
    ["/automation/reminders/result", { idempotencyKey: "k", status: "sent" }],
    ["/automation/failures", { executionId: "e", workflowName: "w", failedAt: 1, errorSummary: "x" }],
  ] as const;

  it("unsigned, bad-signature, wrong-secret, stale and future requests are 401 with no writes", async () => {
    // Pin the clock: with a real clock, a second boundary between `now` and the handler makes the
    // "+301s future" timestamp only 300s off (inside tolerance) and the request passes.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T12:00:00.000Z"));
    const { t } = await setup();
    const eventId = await insertEvent(t);
    const now = Math.floor(Date.now() / 1000);
    for (const [path, obj] of paths) {
      const body = path.endsWith("failures") ? JSON.stringify(obj) : JSON.stringify({ ...obj, eventId });
      expect((await t.fetch(path, { method: "POST", body })).status).toBe(401);
      expect((await signedPost(t, path, body, { header: `sha256=${"0".repeat(64)}` })).status).toBe(401);
      expect((await signedPost(t, path, body, { secret: "wrong" })).status).toBe(401);
      expect((await signedPost(t, path, body, { ts: now - 301 })).status).toBe(401);
      expect((await signedPost(t, path, body, { ts: now + 301 })).status).toBe(401);
    }
    expect(await count(t, "automationFailures")).toBe(0);
    expect(await count(t, "reminderLogs")).toBe(0);
    const e = await getEvent(t, eventId);
    expect(e?.processedAt).toBeUndefined();
    expect(e?.status).toBe("pending");
  });

  it("signature is checked before JSON parsing (bad sig + bad JSON = 401)", async () => {
    const { t } = await setup();
    expect((await signedPost(t, "/automation/events/claim", "{not json", { secret: "wrong" })).status).toBe(401);
    expect((await signedPost(t, "/automation/events/claim", "{not json")).status).toBe(400);
  });

  it("missing N8N_API_SECRET: 500 generic, nothing processed", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t);
    vi.stubEnv("N8N_API_SECRET", "");
    const res = await post(t, "/automation/events/claim", { eventId });
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("N8N_API_SECRET");
    expect((await getEvent(t, eventId))?.processedAt).toBeUndefined();
  });

  it("invalid payloads are 400 with no writes", async () => {
    const { t } = await setup();
    for (const [path, bad] of [
      ["/automation/events/claim", {}],
      ["/automation/events/result", { eventId: "x", status: "weird" }],
      ["/automation/reminders/claim", { loanId: "x", dueDate: "2026-02-30" }],
      ["/automation/reminders/result", { idempotencyKey: "k" }],
      ["/automation/failures", { executionId: "e" }],
      ["/automation/events/claim", []],
    ] as const) {
      expect((await post(t, path, bad)).status).toBe(400);
    }
    expect(await count(t, "automationFailures")).toBe(0);
  });

  it("claiming an event twice: claimed true then false", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t);
    const a = await post(t, "/automation/events/claim", { eventId });
    expect(a.status).toBe(200);
    expect(await a.json()).toEqual({ claimed: true });
    const b = await post(t, "/automation/events/claim", { eventId });
    expect(await b.json()).toEqual({ claimed: false, reason: "in_progress" });
    expect((await post(t, "/automation/events/claim", { eventId: "unknown" })).status).toBe(404);
  });

  it("event claim lease: in_progress, re-claimable after lease, sent blocks forever, failed is claimable", async () => {
    const { t } = await setup();
    const lease = appConfig.webhook.claimLeaseSeconds * 1000;
    const claim = async (eventId: string) => (await post(t, "/automation/events/claim", { eventId })).json();
    vi.useFakeTimers({ toFake: ["Date"] });
    const eventId = await insertEvent(t);
    expect(await claim(eventId)).toEqual({ claimed: true });
    expect(await claim(eventId)).toEqual({ claimed: false, reason: "in_progress" });
    vi.setSystemTime(Date.now() + lease + 1000);
    expect(await claim(eventId)).toEqual({ claimed: true });
    await post(t, "/automation/events/result", { eventId, status: "failed", error: "smtp" });
    expect((await getEvent(t, eventId))?.processedAt).toBeUndefined();
    expect(await claim(eventId)).toEqual({ claimed: true });
    await post(t, "/automation/events/result", { eventId, status: "sent" });
    expect((await getEvent(t, eventId))?.notifiedAt).toBeTypeOf("number");
    expect(await claim(eventId)).toEqual({ claimed: false, reason: "already_sent" });
    vi.setSystemTime(Date.now() + lease * 5);
    expect(await claim(eventId)).toEqual({ claimed: false, reason: "already_sent" });
  });

  it("reminder claim lease matrix", async () => {
    const { t } = await setup();
    const lease = appConfig.webhook.claimLeaseSeconds * 1000;
    vi.useFakeTimers({ toFake: ["Date"] });
    const loanId = await insertLoan(t, { endDate: "2000-01-01" });
    const key = `overdue:${loanId}:2000-01-01`;
    const claim = async () => (await post(t, "/automation/reminders/claim", { loanId, dueDate: "2000-01-01" })).json();
    expect(await claim()).toEqual({ claimed: true, idempotencyKey: key });
    expect(await claim()).toEqual({ claimed: false, reason: "in_progress" });
    vi.setSystemTime(Date.now() + lease + 1000);
    expect(await claim()).toEqual({ claimed: true, idempotencyKey: key });
    await post(t, "/automation/reminders/result", { idempotencyKey: key, status: "failed", error: "smtp" });
    expect(await claim()).toEqual({ claimed: true, idempotencyKey: key });
    const log = await t.run(async (ctx) => (await ctx.db.query("reminderLogs").collect())[0]);
    expect(log.status).toBe("claimed");
    expect(log.error).toBeUndefined();
    await post(t, "/automation/reminders/result", { idempotencyKey: key, status: "sent" });
    expect(await claim()).toEqual({ claimed: false, reason: "already_sent" });
    vi.setSystemTime(Date.now() + lease * 5);
    expect(await claim()).toEqual({ claimed: false, reason: "already_sent" });
    expect(await count(t, "reminderLogs")).toBe(1);
  });

  it("concurrent double reminder claim creates one log row", async () => {
    const { t } = await setup();
    const loanId = await insertLoan(t, { endDate: "2000-01-01" });
    const results = await Promise.all([
      post(t, "/automation/reminders/claim", { loanId, dueDate: "2000-01-01" }).then((r) => r.json()),
      post(t, "/automation/reminders/claim", { loanId, dueDate: "2000-01-01" }).then((r) => r.json()),
    ]);
    expect(results.filter((r) => (r as { claimed: boolean }).claimed)).toHaveLength(1);
    expect(await count(t, "reminderLogs")).toBe(1);
  });

  it("event result records sent and failed", async () => {
    const { t } = await setup();
    const eventId = await insertEvent(t, { status: "delivered" });
    expect((await post(t, "/automation/events/result", { eventId, status: "failed", error: "smtp down" })).status).toBe(200);
    let e = await getEvent(t, eventId);
    expect(e?.status).toBe("failed");
    expect(e?.lastError).toBe("smtp down");
    await post(t, "/automation/events/result", { eventId, status: "sent" });
    e = await getEvent(t, eventId);
    expect(e?.status).toBe("delivered");
    expect(e?.lastError).toBeUndefined();
  });

  it("overdue endpoint returns only minimal fields, only active overdue loans", async () => {
    const { t } = await setup();
    const loanId = await insertLoan(t, { endDate: "2000-01-01" });
    await insertLoan(t, { endDate: "2000-01-01", status: "returned" });
    await insertLoan(t, { endDate: "2999-01-01" });
    const res = await post(t, "/automation/reminders/overdue", {});
    expect(res.status).toBe(200);
    const { loans } = (await res.json()) as { loans: Array<Record<string, unknown>> };
    expect(loans).toEqual([
      { loanId, dueDate: "2000-01-01", borrower: { email: "borrower@example.com", name: "Bo" }, tool: { name: "Drill" } },
    ]);
  });

  it("claiming a reminder twice creates one log", async () => {
    const { t } = await setup();
    const loanId = await insertLoan(t, { endDate: "2000-01-01" });
    const a = await (await post(t, "/automation/reminders/claim", { loanId, dueDate: "2000-01-01" })).json();
    expect(a).toEqual({ claimed: true, idempotencyKey: `overdue:${loanId}:2000-01-01` });
    const b = await (await post(t, "/automation/reminders/claim", { loanId, dueDate: "2000-01-01" })).json();
    expect(b).toMatchObject({ claimed: false, reason: "in_progress" });
    expect(await count(t, "reminderLogs")).toBe(1);
  });

  it("claim rejects a returned loan, a not-overdue loan and a wrong due date", async () => {
    const { t } = await setup();
    const returned = await insertLoan(t, { endDate: "2000-01-01", status: "returned" });
    const future = await insertLoan(t, { endDate: "2999-01-01" });
    const active = await insertLoan(t, { endDate: "2000-01-01" });
    expect(await (await post(t, "/automation/reminders/claim", { loanId: returned, dueDate: "2000-01-01" })).json()).toEqual({
      claimed: false, reason: "loan_returned",
    });
    expect(await (await post(t, "/automation/reminders/claim", { loanId: future, dueDate: "2999-01-01" })).json()).toEqual({
      claimed: false, reason: "not_overdue",
    });
    expect(await (await post(t, "/automation/reminders/claim", { loanId: active, dueDate: "2000-01-02" })).json()).toEqual({
      claimed: false, reason: "due_date_mismatch",
    });
    expect(await (await post(t, "/automation/reminders/claim", { loanId: "garbage", dueDate: "2000-01-01" })).json()).toMatchObject({
      claimed: false, reason: "loan_not_found",
    });
    expect(await count(t, "reminderLogs")).toBe(0);
  });

  it("reminder result updates the log", async () => {
    const { t } = await setup();
    const loanId = await insertLoan(t, { endDate: "2000-01-01" });
    const { idempotencyKey } = (await (await post(t, "/automation/reminders/claim", { loanId, dueDate: "2000-01-01" })).json()) as { idempotencyKey: string };
    expect((await post(t, "/automation/reminders/result", { idempotencyKey, status: "sent" })).status).toBe(200);
    const log = await t.run(async (ctx) => (await ctx.db.query("reminderLogs").collect())[0]);
    expect(log.status).toBe("sent");
    expect(log.sentAt).toBeTypeOf("number");
    expect((await post(t, "/automation/reminders/result", { idempotencyKey: "nope", status: "sent" })).status).toBe(404);
  });

  it("failure ingest dedupes on executionId", async () => {
    const { t } = await setup();
    const f = { executionId: "exec-1", workflowName: "request-notifications", failedAt: Date.now(), errorSummary: "boom" };
    expect(await (await post(t, "/automation/failures", f)).json()).toEqual({ ok: true, duplicate: false });
    expect(await (await post(t, "/automation/failures", f)).json()).toEqual({ ok: true, duplicate: true });
    expect(await count(t, "automationFailures")).toBe(1);
    const row = await t.run(async (ctx) => (await ctx.db.query("automationFailures").collect())[0]);
    expect(row.status).toBe("open");
  });

  it("failure ingest truncates errorSummary to 1000 chars", async () => {
    const { t } = await setup();
    await post(t, "/automation/failures", {
      executionId: "long", workflowName: "w", failedAt: Date.now(), errorSummary: "x".repeat(5000),
    });
    const row = await t.run(async (ctx) => (await ctx.db.query("automationFailures").collect())[0]);
    expect(row.errorSummary.length).toBeLessThanOrEqual(1000);
  });
});
