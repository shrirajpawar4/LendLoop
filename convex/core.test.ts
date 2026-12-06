// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const NOW = new Date("2026-06-10T12:00:00Z");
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

function setup() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity(idn("owner", "owner@example.com", "Olive Owner"));
  const borrower = t.withIdentity(idn("borrower", "borrower@example.com", "Bob Borrower"));
  const borrower2 = t.withIdentity(idn("borrower2", "b2@example.com", "Bea Two"));
  const stranger = t.withIdentity(idn("stranger", "stranger@example.com", "Sam Stranger"));
  const admin = t.withIdentity(idn("admin", "admin@example.com", "Ada Admin"));
  return { t, owner, borrower, borrower2, stranger, admin };
}
type Env = ReturnType<typeof setup>;

async function bootstrap(env: Env) {
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  for (const u of [env.owner, env.borrower, env.borrower2, env.stranger, env.admin]) {
    await u.mutation(api.users.ensureUser, {});
  }
}

const toolArgs = {
  name: "Cordless Drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "18V drill",
};

async function makeTool(env: Env) {
  return await env.owner.mutation(api.tools.create, toolArgs);
}
async function makeRequest(env: Env, toolId: Id<"tools">, start: string, end: string, who = env.borrower) {
  return await who.mutation(api.requests.create, { toolId, startDate: start, endDate: end });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("anonymous access", () => {
  it("listPublic works and returns only _id, name, category, available", async () => {
    const env = setup();
    await bootstrap(env);
    await makeTool(env);
    const rows = await env.t.query(api.tools.listPublic, {});
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["_id", "available", "category", "name", "photoUrl"]);
    expect(JSON.stringify(rows)).not.toContain("owner");
  });
  it("create/update/delete/request tool -> UNAUTHENTICATED", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await expectCode(env.t.mutation(api.tools.create, toolArgs), "UNAUTHENTICATED");
    await expectCode(env.t.mutation(api.tools.update, { toolId, name: "New" }), "UNAUTHENTICATED");
    await expectCode(env.t.mutation(api.tools.remove, { toolId }), "UNAUTHENTICATED");
    await expectCode(
      env.t.mutation(api.requests.create, { toolId, startDate: "2026-07-01", endDate: "2026-07-03" }),
      "UNAUTHENTICATED",
    );
    await expectCode(env.t.query(api.tools.list, {}), "UNAUTHENTICATED");
  });
});

describe("tool authorization", () => {
  it("user edits/deletes another's tool -> FORBIDDEN", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await expectCode(env.stranger.mutation(api.tools.update, { toolId, name: "Hacked" }), "FORBIDDEN");
    await expectCode(env.stranger.mutation(api.tools.remove, { toolId }), "FORBIDDEN");
  });
  it("admin can update another's tool; non-owner user still FORBIDDEN", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await expectCode(env.stranger.mutation(api.tools.update, { toolId, name: "Hacked" }), "FORBIDDEN");
    await env.admin.mutation(api.tools.update, { toolId, name: "Admin Edit" });
    expect((await env.owner.query(api.tools.listMine, {}))[0].name).toBe("Admin Edit");
  });
  it("owner can update; admin can delete another's tool", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await env.owner.mutation(api.tools.update, { toolId, name: "Better Drill" });
    expect((await env.owner.query(api.tools.listMine, {}))[0].name).toBe("Better Drill");
    await env.admin.mutation(api.tools.remove, { toolId });
    expect(await env.owner.query(api.tools.listMine, {})).toHaveLength(0);
  });
  it("authenticated queries never expose other users' emails", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const list = await env.borrower.query(api.tools.list, {});
    const detail = await env.borrower.query(api.tools.get, { toolId });
    expect(JSON.stringify([list, detail])).not.toContain("owner@example.com");
    expect(list[0].owner).toEqual({ name: "Olive Owner", isTrustedLender: false, isYou: false });
  });
  it("list filters by category", async () => {
    const env = setup();
    await bootstrap(env);
    await makeTool(env);
    await env.owner.mutation(api.tools.create, { ...toolArgs, name: "Rake", category: "garden" });
    expect(await env.borrower.query(api.tools.list, { category: "garden" })).toHaveLength(1);
    expect(await env.borrower.query(api.tools.list, {})).toHaveLength(2);
  });
  it("invalid tool fields -> VALIDATION", async () => {
    const env = setup();
    await bootstrap(env);
    await expectCode(env.owner.mutation(api.tools.create, { ...toolArgs, name: "x" }), "VALIDATION");
  });
});

describe("tool deletion", () => {
  it("delete with active loan -> CONFLICT", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const reqId = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await env.owner.mutation(api.requests.approve, { requestId: reqId });
    await expectCode(env.owner.mutation(api.tools.remove, { toolId }), "CONFLICT");
    await expectCode(env.admin.mutation(api.admin.removeTool, { toolId }), "CONFLICT");
  });
  it("delete cancels pending requests; history tolerates missing tool", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await env.owner.mutation(api.tools.remove, { toolId });
    const mine = await env.borrower.query(api.requests.listMine, {});
    expect(mine[0].status).toBe("cancelled");
    expect(mine[0].toolName).toBe("Deleted tool");
    expect(mine[0].toolDeleted).toBe(true);
    expect(await env.owner.query(api.requests.listIncoming, {})).toHaveLength(0);
  });
  it("loan on a returned-then-deleted tool still readable", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const reqId = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const loanId = await env.owner.mutation(api.requests.approve, { requestId: reqId });
    await env.owner.mutation(api.loans.markReturned, { loanId });
    await env.owner.mutation(api.tools.remove, { toolId });
    const loan = await env.borrower.query(api.loans.get, { loanId });
    expect(loan.toolName).toBe("Deleted tool");
    const all = await env.admin.query(api.admin.listAllLoans, {});
    expect(all).toHaveLength(1);
  });
});

describe("request creation validation", () => {
  it("request own tool -> rejected", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await expectCode(makeRequest(env, toolId, "2026-07-01", "2026-07-03", env.owner), "VALIDATION");
  });
  it("request deleted tool -> NOT_FOUND", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await env.owner.mutation(api.tools.remove, { toolId });
    await expectCode(makeRequest(env, toolId, "2026-07-01", "2026-07-03"), "NOT_FOUND");
  });
  it("invalid dates -> VALIDATION (format, non-calendar, start>=end, past, >60 days)", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const bad: [string, string][] = [
      ["2026/07/01", "2026-07-05"],
      ["2026-02-30", "2026-03-05"],
      ["2026-07-05", "2026-07-05"],
      ["2026-07-06", "2026-07-05"],
      ["2026-06-09", "2026-06-12"],
      ["2026-06-10", "2026-08-10"],
    ];
    for (const [s, e] of bad) await expectCode(makeRequest(env, toolId, s, e), "VALIDATION");
    await expectCode(
      env.borrower.mutation(api.requests.create, {
        toolId,
        startDate: "2026-07-01",
        endDate: "2026-07-03",
        message: "x".repeat(501),
      }),
      "VALIDATION",
    );
    // today as start is valid (UTC today = 2026-06-10)
    await makeRequest(env, toolId, "2026-06-10", "2026-06-12");
  });
});

describe("approve / decline / cancel", () => {
  it("non-lender approves/declines -> FORBIDDEN (borrower, stranger)", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const requestId = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    for (const u of [env.borrower, env.stranger]) {
      await expectCode(u.mutation(api.requests.approve, { requestId }), "FORBIDDEN");
      await expectCode(u.mutation(api.requests.decline, { requestId }), "FORBIDDEN");
    }
  });
  it("lender approves -> loan created; decide twice -> CONFLICT", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const requestId = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await env.owner.mutation(api.requests.approve, { requestId });
    const mine = await env.borrower.query(api.loans.listMine, {});
    expect(mine.asBorrower).toHaveLength(1);
    expect(mine.asBorrower[0].displayState).toBe("upcoming");
    await expectCode(env.owner.mutation(api.requests.approve, { requestId }), "CONFLICT");
    await expectCode(env.owner.mutation(api.requests.decline, { requestId }), "CONFLICT");
  });
  it("admin may decline any request", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const requestId = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await env.admin.mutation(api.requests.decline, { requestId });
    expect((await env.borrower.query(api.requests.listMine, {}))[0].status).toBe("declined");
  });
  it("borrower cancels own pending only", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const requestId = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await expectCode(env.stranger.mutation(api.requests.cancel, { requestId }), "FORBIDDEN");
    await expectCode(env.owner.mutation(api.requests.cancel, { requestId }), "FORBIDDEN");
    await env.borrower.mutation(api.requests.cancel, { requestId });
    await expectCode(env.borrower.mutation(api.requests.cancel, { requestId }), "CONFLICT");
    const r2 = await makeRequest(env, toolId, "2026-08-01", "2026-08-05");
    await env.owner.mutation(api.requests.approve, { requestId: r2 });
    await expectCode(env.borrower.mutation(api.requests.cancel, { requestId: r2 }), "CONFLICT");
  });
  it("incoming list shows borrower name without email", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const incoming = await env.owner.query(api.requests.listIncoming, {});
    expect(incoming).toHaveLength(1);
    expect(JSON.stringify(incoming)).not.toContain("borrower@example.com");
  });
});

describe("overlap on approval", () => {
  it("two overlapping approvals -> second CONFLICT; other stays pending", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const a = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const b = await makeRequest(env, toolId, "2026-07-03", "2026-07-08", env.borrower2);
    await env.owner.mutation(api.requests.approve, { requestId: a });
    await expectCode(env.owner.mutation(api.requests.approve, { requestId: b }), "CONFLICT");
    const mine = await env.borrower2.query(api.requests.listMine, {});
    expect(mine[0].status).toBe("pending");
  });
  it("adjacent ranges both approve", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const a = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const b = await makeRequest(env, toolId, "2026-07-05", "2026-07-08", env.borrower2);
    await env.owner.mutation(api.requests.approve, { requestId: a });
    await env.owner.mutation(api.requests.approve, { requestId: b });
    expect(await env.borrower.query(api.tools.bookedRanges, { toolId })).toEqual([
      { startDate: "2026-07-01", endDate: "2026-07-05" },
      { startDate: "2026-07-05", endDate: "2026-07-08" },
    ]);
  });
  it("returned loan frees the dates", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const a = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const b = await makeRequest(env, toolId, "2026-07-03", "2026-07-08", env.borrower2);
    const loanId = await env.owner.mutation(api.requests.approve, { requestId: a });
    await env.owner.mutation(api.loans.markReturned, { loanId });
    await env.owner.mutation(api.requests.approve, { requestId: b });
  });
});

describe("stale and already-booked requests", () => {
  it("approve of a request whose start date has passed -> CONFLICT", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const requestId = await makeRequest(env, toolId, "2026-06-12", "2026-06-15");
    vi.setSystemTime(new Date("2026-06-13T00:00:00Z"));
    await expectCode(env.owner.mutation(api.requests.approve, { requestId }), "CONFLICT");
  });
  it("create overlapping an active loan -> CONFLICT; adjacent is fine", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const a = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await env.owner.mutation(api.requests.approve, { requestId: a });
    await expectCode(makeRequest(env, toolId, "2026-07-03", "2026-07-08", env.borrower2), "CONFLICT");
    await makeRequest(env, toolId, "2026-07-05", "2026-07-08", env.borrower2);
  });
  it("overlapping pending requests are both allowed", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await makeRequest(env, toolId, "2026-07-03", "2026-07-08", env.borrower2);
    expect(await env.owner.query(api.requests.listIncoming, {})).toHaveLength(2);
  });
});

describe("availability", () => {
  it("available false only while an active loan covers today", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const r = await makeRequest(env, toolId, "2026-06-10", "2026-06-12");
    const loanId = await env.owner.mutation(api.requests.approve, { requestId: r });
    expect((await env.t.query(api.tools.listPublic, {}))[0].available).toBe(false);
    vi.setSystemTime(new Date("2026-06-12T00:00:00Z"));
    expect((await env.t.query(api.tools.listPublic, {}))[0].available).toBe(true);
    vi.setSystemTime(NOW);
    await env.owner.mutation(api.loans.markReturned, { loanId });
    expect((await env.t.query(api.tools.listPublic, {}))[0].available).toBe(true);
  });
});

describe("markReturned and overdue", () => {
  it("borrower -> FORBIDDEN; lender OK; returned loan no longer overdue; double return CONFLICT", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const r = await makeRequest(env, toolId, "2026-06-10", "2026-06-12");
    const loanId = await env.owner.mutation(api.requests.approve, { requestId: r });
    await expectCode(env.borrower.mutation(api.loans.markReturned, { loanId }), "FORBIDDEN");
    vi.setSystemTime(new Date("2026-06-12T10:00:00Z"));
    expect((await env.borrower.query(api.loans.get, { loanId })).displayState).toBe("in_progress");
    vi.setSystemTime(new Date("2026-06-13T10:00:00Z"));
    expect((await env.borrower.query(api.loans.get, { loanId })).displayState).toBe("overdue");
    await env.owner.mutation(api.loans.markReturned, { loanId });
    expect((await env.borrower.query(api.loans.get, { loanId })).displayState).toBe("returned");
    await expectCode(env.owner.mutation(api.loans.markReturned, { loanId }), "CONFLICT");
  });
});

describe("loan visibility", () => {
  it("non-participant -> FORBIDDEN; participants and admin OK", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const r = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const loanId = await env.owner.mutation(api.requests.approve, { requestId: r });
    await expectCode(env.stranger.query(api.loans.get, { loanId }), "FORBIDDEN");
    await env.borrower.query(api.loans.get, { loanId });
    await env.owner.query(api.loans.get, { loanId });
    await env.admin.query(api.loans.get, { loanId });
  });
  it("admin listAllLoans OK; user -> FORBIDDEN; anonymous -> UNAUTHENTICATED", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const r = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    await env.owner.mutation(api.requests.approve, { requestId: r });
    expect(await env.admin.query(api.admin.listAllLoans, {})).toHaveLength(1);
    await expectCode(env.owner.query(api.admin.listAllLoans, {}), "FORBIDDEN");
    await expectCode(env.t.query(api.admin.listAllLoans, {}), "UNAUTHENTICATED");
  });
});

describe("admin functions", () => {
  it("setTrustedLender: user FORBIDDEN; admin OK; reflected on tools", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const me = await env.owner.query(api.users.me, {});
    await expectCode(
      env.stranger.mutation(api.admin.setTrustedLender, { userId: me!._id, isTrusted: true }),
      "FORBIDDEN",
    );
    await env.admin.mutation(api.admin.setTrustedLender, { userId: me!._id, isTrusted: true });
    expect((await env.borrower.query(api.tools.get, { toolId })).owner.isTrustedLender).toBe(true);
  });
  it("searchUsers and listAllTools are admin-only", async () => {
    const env = setup();
    await bootstrap(env);
    await makeTool(env);
    await expectCode(env.owner.query(api.admin.searchUsers, { query: "Olive" }), "FORBIDDEN");
    await expectCode(env.owner.query(api.admin.listAllTools, {}), "FORBIDDEN");
    const found = await env.admin.query(api.admin.searchUsers, { query: "Olive" });
    expect(found.map((u) => u.name)).toEqual(["Olive Owner"]);
    expect(await env.admin.query(api.admin.listAllTools, {})).toHaveLength(1);
  });
  it("no user-facing mutation changes role (users table role stays user)", async () => {
    const env = setup();
    await bootstrap(env);
    expect((await env.stranger.query(api.users.me, {}))?.role).toBe("user");
    expect((await env.admin.query(api.users.me, {}))?.role).toBe("admin");
  });
});

describe("outbox", () => {
  it("create/approve/decline each enqueue exactly one minimized event", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const events = () => env.t.run((ctx) => ctx.db.query("automationEvents").collect());

    const r1 = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    let ev = await events();
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      type: "request.created",
      status: "pending",
      attempts: 0,
      subjectType: "request",
      subjectId: r1,
    });
    expect(ev[0].payload).toMatchObject({
      eventId: ev[0].eventId,
      type: "request.created",
      recipient: { email: "owner@example.com", name: "Olive Owner" },
      tool: { name: "Cordless Drill" },
      request: { id: r1, startDate: "2026-07-01", endDate: "2026-07-05" },
    });
    expect(Object.keys(ev[0].payload).sort()).toEqual(
      ["eventId", "occurredAt", "recipient", "request", "tool", "type"],
    );

    await env.owner.mutation(api.requests.approve, { requestId: r1 });
    ev = await events();
    expect(ev).toHaveLength(2);
    const approved = ev.find((e) => e.type === "request.approved")!;
    expect(approved.payload.recipient.email).toBe("borrower@example.com");
    expect(approved.subjectId).toBe(r1);

    const r2 = await makeRequest(env, toolId, "2026-08-01", "2026-08-05", env.borrower2);
    await env.owner.mutation(api.requests.decline, { requestId: r2 });
    ev = await events();
    expect(ev).toHaveLength(4);
    const declined = ev.find((e) => e.type === "request.declined")!;
    expect(declined.payload.recipient.email).toBe("b2@example.com");
    expect(new Set(ev.map((e) => e.eventId)).size).toBe(4);
  });
  it("failed mutations enqueue nothing (conflicting approve, cancel)", async () => {
    const env = setup();
    await bootstrap(env);
    const toolId = await makeTool(env);
    const a = await makeRequest(env, toolId, "2026-07-01", "2026-07-05");
    const b = await makeRequest(env, toolId, "2026-07-03", "2026-07-08", env.borrower2);
    await env.owner.mutation(api.requests.approve, { requestId: a });
    await expectCode(env.owner.mutation(api.requests.approve, { requestId: b }), "CONFLICT");
    await env.borrower2.mutation(api.requests.cancel, { requestId: b });
    const ev = await env.t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(ev).toHaveLength(3); // created x2 + approved x1
  });
});
