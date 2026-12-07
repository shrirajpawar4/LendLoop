// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { DEMO_SEED_PREFIX, SEED_PREFIX } from "./lib/seed";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const idn = (subject: string) => ({ subject, email: `${subject}@example.com`, email_verified: true, emailVerified: true, name: subject });
type T = ReturnType<typeof convexTest>;

const mkUser = (t: T, clerkId: string) =>
  t.run(async (ctx) =>
    ctx.db.insert("users", {
      clerkId, email: `${clerkId}@example.test`, emailVerified: true, name: clerkId, role: "user", isTrustedLender: false, createdAt: 1,
    }),
  );

async function mkTool(t: T, ownerId: Awaited<ReturnType<typeof mkUser>>) {
  return await t.run(async (ctx) =>
    ctx.db.insert("tools", { ownerId, name: "Drill", category: "power_tools", condition: "good", description: "", createdAt: 1, updatedAt: 1 }),
  );
}

const events = (t: T) => t.run(async (ctx) => ctx.db.query("automationEvents").collect());

beforeEach(() => {
  vi.stubEnv("N8N_API_SECRET", "x");
});

describe("demo seed users are never emailed", () => {
  it("request.created on a demo neighbour's tool: request saved, no email event", async () => {
    const t = convexTest(schema, modules);
    const demoOwner = await mkUser(t, `${DEMO_SEED_PREFIX}ann`);
    await mkUser(t, "real");
    const toolId = await mkTool(t, demoOwner);
    await t.withIdentity(idn("real")).mutation(api.requests.create, { toolId, startDate: "2999-01-01", endDate: "2999-01-02" });
    expect(await events(t)).toHaveLength(0);
    expect(await t.run(async (ctx) => ctx.db.query("requests").collect())).toHaveLength(1);
  });

  it("request.created on a smoke-seed user's tool still emails", async () => {
    const t = convexTest(schema, modules);
    const smokeOwner = await mkUser(t, `${SEED_PREFIX}smoke_lender_1`);
    await mkUser(t, "real");
    const toolId = await mkTool(t, smokeOwner);
    await t.withIdentity(idn("real")).mutation(api.requests.create, { toolId, startDate: "2999-01-01", endDate: "2999-01-02" });
    const evs = await events(t);
    expect(evs).toHaveLength(1);
    expect((evs[0].payload as { recipient: { email: string } }).recipient.email).toBe(`${SEED_PREFIX}smoke_lender_1@example.test`);
  });

  it("approve/decline with a demo borrower: decision saved, no email; real borrower still emailed", async () => {
    const t = convexTest(schema, modules);
    const lender = await mkUser(t, "lender");
    const demoBorrower = await mkUser(t, `${DEMO_SEED_PREFIX}bob`);
    const realBorrower = await mkUser(t, "realb");
    const toolId = await mkTool(t, lender);
    const mkReq = (borrowerId: typeof demoBorrower, start: string) =>
      t.run(async (ctx) =>
        ctx.db.insert("requests", { toolId, borrowerId, lenderId: lender, startDate: start, endDate: start, status: "pending", createdAt: 1 }),
      );
    const r1 = await mkReq(demoBorrower, "2999-01-01");
    const r2 = await mkReq(demoBorrower, "2999-02-01");
    const r3 = await mkReq(realBorrower, "2999-03-01");
    const l = t.withIdentity(idn("lender"));
    await l.mutation(api.requests.approve, { requestId: r1 });
    await l.mutation(api.requests.decline, { requestId: r2 });
    expect(await events(t)).toHaveLength(0);
    expect((await t.run(async (ctx) => ctx.db.get(r1)))?.status).toBe("approved");
    expect((await t.run(async (ctx) => ctx.db.get(r2)))?.status).toBe("declined");
    await l.mutation(api.requests.approve, { requestId: r3 });
    expect(await events(t)).toHaveLength(1);
  });
});

describe("overdue reminders skip demo seed borrowers", () => {
  it("lists real + smoke borrowers, excludes demo; claim refuses demo", async () => {
    const t = convexTest(schema, modules);
    const lender = await mkUser(t, "lender");
    const toolId = await mkTool(t, lender);
    const loanFor = async (clerkId: string) => {
      const borrowerId = await mkUser(t, clerkId);
      return await t.run(async (ctx) => {
        const requestId = await ctx.db.insert("requests", {
          toolId, borrowerId, lenderId: lender, startDate: "2000-01-01", endDate: "2000-01-02", status: "approved", createdAt: 1,
        });
        return await ctx.db.insert("loans", {
          requestId, toolId, borrowerId, lenderId: lender, startDate: "2000-01-01", endDate: "2000-01-02", status: "active", createdAt: 1,
        });
      });
    };
    const real = await loanFor("realb");
    const smoke = await loanFor(`${SEED_PREFIX}smoke_borrower_1`);
    const demo = await loanFor(`${DEMO_SEED_PREFIX}cat`);
    const list = await t.query(internal.automation.overdueLoans, {});
    expect(list.map((l) => l.loanId).sort()).toEqual([real as string, smoke as string].sort());
    expect(await t.mutation(internal.automation.claimReminder, { loanId: demo as string, dueDate: "2000-01-02" })).toEqual({
      claimed: false, reason: "demo_recipient",
    });
    expect(await t.run(async (ctx) => ctx.db.query("reminderLogs").collect())).toHaveLength(0);
  });
});
