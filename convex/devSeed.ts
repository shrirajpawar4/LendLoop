/**
 * Dev/test helpers for scripts/smoke-n8n.ts. ALL INTERNAL: not callable from clients, only from the
 * Convex dashboard/CLI (`npx convex run devSeed:<name>`) or other server code. Never weaken admin checks;
 * `replayFailedEvents` is the CLI-only equivalent of admin.replayEvent.
 */
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { Category, Condition } from "./lib/validation";
import { internal } from "./_generated/api";
import { enqueueEvent } from "./lib/outbox";
import { deleteToolCascade } from "./lib/toolOps";

type Seeded = { name: string; category: Category; condition: Condition; description: string };

/** Believable tools (matching category, condition, one-line description). No tags in visible text. */
const SEED_TOOLS: Seeded[] = [
  { name: "Black+Decker Cordless Drill", category: "power_tools", condition: "good", description: "Drill/driver with two batteries, charger and a basic bit set." },
  { name: "DeWalt Circular Saw 7-1/4\"", category: "power_tools", condition: "like_new", description: "Corded saw with a fresh carbide blade and a rip guide." },
  { name: "Makita Random Orbital Sander", category: "power_tools", condition: "good", description: "5-inch sander with dust bag and a few sanding discs." },
  { name: "Ryobi Cordless Leaf Blower", category: "garden", condition: "good", description: "Battery blower, good for patios and gutters. Battery included." },
  { name: "Fiskars Telescoping Pole Pruner", category: "garden", condition: "like_new", description: "Reaches branches up to 12 feet without a ladder." },
  { name: "Greenworks Electric Lawn Mower", category: "garden", condition: "fair", description: "Corded 20-inch mower. Long extension cord included." },
  { name: "KitchenAid Stand Mixer", category: "kitchen", condition: "good", description: "5-quart mixer with whisk, paddle and dough hook." },
  { name: "Instant Pot Duo 6 Quart", category: "kitchen", condition: "like_new", description: "Pressure cooker, ideal for big batches. Steam rack included." },
  { name: "Cuisinart Food Processor", category: "kitchen", condition: "good", description: "14-cup processor with slicing and shredding discs." },
  { name: "REI 4-Person Camping Tent", category: "camping", condition: "good", description: "Three-season tent with footprint and a repair kit." },
  { name: "Coleman Two-Burner Camp Stove", category: "camping", condition: "fair", description: "Propane stove; bring your own fuel canister." },
  { name: "MSR Backpacking Water Filter", category: "camping", condition: "like_new", description: "Pump filter with a spare cartridge." },
  { name: "NOCO Portable Jump Starter", category: "automotive", condition: "good", description: "Lithium jump pack for cars and small trucks, fully charged." },
  { name: "Torque Wrench 1/2\" Drive", category: "automotive", condition: "like_new", description: "Click-type wrench, 10 to 150 ft-lb, in its case." },
  { name: "Hydraulic Floor Jack 3 Ton", category: "automotive", condition: "good", description: "Low-profile jack with a pair of jack stands." },
  { name: "Werner 6-Foot Step Ladder", category: "other", condition: "good", description: "Fiberglass ladder, rated 250 lb." },
  { name: "Rug Doctor Carpet Cleaner", category: "other", condition: "fair", description: "Deep cleaner for rugs and carpets; cleaning solution not included." },
  { name: "Epson Portable Projector", category: "other", condition: "like_new", description: "HD projector with HDMI cable and a travel bag." },
];

const SEED_PEOPLE: Array<{ name: string; slug: string }> = [
  { name: "Maya Chen", slug: "maya.chen" },
  { name: "Daniel Okafor", slug: "daniel.okafor" },
  { name: "Sofia Ramirez", slug: "sofia.ramirez" },
  { name: "Liam Hughes", slug: "liam.hughes" },
  { name: "Priya Nair", slug: "priya.nair" },
  { name: "Tom\u00e1s Silva", slug: "tomas.silva" },
  { name: "Hannah Weiss", slug: "hannah.weiss" },
  { name: "Marcus Bell", slug: "marcus.bell" },
];

/** Demo tool name -> file in scripts/demo-photos (credits in scripts/demo-photos/CREDITS.md). */
const DEMO_PHOTO_SLUGS: Record<string, string> = {
  "Black+Decker Cordless Drill": "dewalt-drill",
  "DeWalt Circular Saw 7-1/4\"": "circular-saw",
  "Makita Random Orbital Sander": "orbital-sander",
  "Ryobi Cordless Leaf Blower": "leaf-blower",
  "Fiskars Telescoping Pole Pruner": "pole-pruner",
  "Greenworks Electric Lawn Mower": "lawn-mower",
  "KitchenAid Stand Mixer": "stand-mixer",
  "Instant Pot Duo 6 Quart": "instant-pot",
  "Cuisinart Food Processor": "food-processor",
  "REI 4-Person Camping Tent": "camping-tent",
  "Coleman Two-Burner Camp Stove": "camp-stove",
  "MSR Backpacking Water Filter": "water-filter",
  "NOCO Portable Jump Starter": "jump-starter",
  "Torque Wrench 1/2\" Drive": "torque-wrench",
  "Hydraulic Floor Jack 3 Ton": "floor-jack",
};

/** Prefix on every seeded users.clerkId; purge deletes only users with this prefix. */
const SEED_PREFIX = "seed_";
const SMOKE_EVENT_PREFIX = "smoke-unknown-";

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function isoDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

async function seedParties(ctx: MutationCtx, tag: string) {
  const now = Date.now();
  const h = hash(tag);
  const lender = SEED_PEOPLE[h % SEED_PEOPLE.length];
  const borrower = SEED_PEOPLE[(h + 3) % SEED_PEOPLE.length];
  const tool = SEED_TOOLS[h % SEED_TOOLS.length];
  // The tag appears only in hidden fields (clerkId, email local part).
  const lenderId = await ctx.db.insert("users", {
    clerkId: `${SEED_PREFIX}smoke_lender_${tag}`, email: `${lender.slug}+${tag}@example.test`, emailVerified: true,
    name: lender.name, role: "user", isTrustedLender: true, createdAt: now,
  });
  const borrowerId = await ctx.db.insert("users", {
    clerkId: `${SEED_PREFIX}smoke_borrower_${tag}`, email: `${borrower.slug}+${tag}@example.test`, emailVerified: true,
    name: borrower.name, role: "user", isTrustedLender: false, createdAt: now,
  });
  const toolId = await ctx.db.insert("tools", {
    ownerId: lenderId, name: tool.name, category: tool.category, condition: tool.condition,
    description: tool.description, createdAt: now, updatedAt: now,
  });
  return { lenderId, borrowerId, toolId, toolName: tool.name, now };
}

/** Pending request + `request.created` outbox event that is NOT scheduled for delivery. */
export const createPendingEvent = internalMutation({
  args: { tag: v.string(), deliver: v.optional(v.boolean()) },
  handler: async (ctx, { tag, deliver }) => {
    const { lenderId, borrowerId, toolId, toolName, now } = await seedParties(ctx, tag);
    const requestId = await ctx.db.insert("requests", {
      toolId, borrowerId, lenderId, startDate: "2030-01-10", endDate: "2030-01-12", status: "pending", createdAt: now,
    });
    const request = (await ctx.db.get(requestId))!;
    const lender = (await ctx.db.get(lenderId))!;
    const eventId = await enqueueEvent(ctx, { type: "request.created", request, recipient: lender, toolName });
    if (!deliver) {
      // enqueueEvent already scheduled `deliver`, which skips events that are not yet due. Park the
      // event a day out so only the smoke script (acting as Convex) sends it to n8n.
      const ev = await ctx.db.query("automationEvents").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique();
      if (ev) await ctx.db.patch(ev._id, { nextAttemptAt: now + 24 * 3600 * 1000 });
    }
    return { eventId, recipientEmail: lender.email, toolName };
  },
});

/** Active loan that is overdue (ended 2000-01-01), plus its borrower email. */
export const createOverdueLoan = internalMutation({
  args: { tag: v.string() },
  handler: async (ctx, { tag }) => {
    const { lenderId, borrowerId, toolId, now } = await seedParties(ctx, tag);
    const requestId = await ctx.db.insert("requests", {
      toolId, borrowerId, lenderId, startDate: "1999-12-28", endDate: "2000-01-01", status: "approved", createdAt: now,
    });
    const loanId = await ctx.db.insert("loans", {
      requestId, toolId, borrowerId, lenderId, startDate: "1999-12-28", endDate: "2000-01-01", status: "active", createdAt: now,
    });
    const borrower = (await ctx.db.get(borrowerId))!;
    return { loanId: loanId as string, borrowerEmail: borrower.email };
  },
});

export const returnLoan = internalMutation({
  args: { loanId: v.string() },
  handler: async (ctx, { loanId }) => {
    const id = ctx.db.normalizeId("loans", loanId);
    if (id) await ctx.db.patch(id, { status: "returned", returnedAt: Date.now() });
  },
});

/** Read-only snapshot of the rows a smoke check cares about. */
export const inspect = internalQuery({
  args: { eventId: v.optional(v.string()), loanId: v.optional(v.string()) },
  handler: async (ctx, { eventId, loanId }) => {
    const event = eventId
      ? await ctx.db.query("automationEvents").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique()
      : null;
    const failures = eventId
      ? await ctx.db.query("automationFailures").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).collect()
      : [];
    const lid = loanId ? ctx.db.normalizeId("loans", loanId) : null;
    const reminderLogs = lid
      ? await ctx.db.query("reminderLogs").withIndex("by_loan", (q) => q.eq("loanId", lid as Id<"loans">)).collect()
      : [];
    return {
      event: event && { status: event.status, attempts: event.attempts, processedAt: event.processedAt ?? null, notifiedAt: event.notifiedAt ?? null, lastError: event.lastError ?? null },
      failures: failures.map((f) => ({ executionId: f.executionId, workflowName: f.workflowName, status: f.status, lastNodeExecuted: f.lastNodeExecuted ?? null, errorSummary: f.errorSummary })),
      reminderLogs: reminderLogs.map((r) => ({ idempotencyKey: r.idempotencyKey, status: r.status, error: r.error ?? null })),
    };
  },
});

/** CLI-only equivalent of admin.replayEvent for every failed event (admin check untouched). */
export const replayFailedEvents = internalMutation({
  args: {},
  handler: async (ctx) => {
    const failed = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttempt", (q) => q.eq("status", "failed"))
      .take(100);
    for (const event of failed) {
      await ctx.db.patch(event._id, { status: "pending", attempts: 0, nextAttemptAt: Date.now(), lastError: undefined, processedAt: undefined });
      await ctx.scheduler.runAfter(0, internal.automation.deliver, { eventId: event.eventId });
    }
    return failed.length;
  },
});

/**
 * Demo neighbourhood: 6 neighbours, 15 tools across all categories, a few Trusted Lenders, two upcoming
 * loans, one in progress, one overdue and one pending request. Idempotent (skips when already present).
 * Users are `seed_demo_*` with `@example.test` emails; remove with `purgeSeedData`.
 */
export const seedDemo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const marker = await ctx.db.query("users").withIndex("by_clerkId", (q) => q.eq("clerkId", `${SEED_PREFIX}demo_${SEED_PEOPLE[0].slug}`)).unique();
    if (marker) return { skipped: true as const };
    const now = Date.now();
    const trusted = new Set([0, 2, 4]);
    const neighbours: Id<"users">[] = [];
    for (const [i, p] of SEED_PEOPLE.slice(0, 6).entries()) {
      neighbours.push(await ctx.db.insert("users", {
        clerkId: `${SEED_PREFIX}demo_${p.slug}`, email: `${p.slug}@example.test`, emailVerified: true,
        name: p.name, role: "user", isTrustedLender: trusted.has(i), createdAt: now - (30 - i) * 86400000,
      }));
    }
    const toolIds: Id<"tools">[] = [];
    for (const [i, t] of SEED_TOOLS.slice(0, 15).entries()) {
      toolIds.push(await ctx.db.insert("tools", {
        ownerId: neighbours[i % neighbours.length], name: t.name, category: t.category, condition: t.condition,
        description: t.description, createdAt: now - (20 - i) * 3600000, updatedAt: now - (20 - i) * 3600000,
      }));
    }
    // Loans: [toolIndex, borrowerIndex, startOffsetDays, endOffsetDays]. Owner of tool i is neighbour i % 6.
    const loans: Array<[number, number, number, number]> = [
      [0, 1, 3, 6],     // upcoming
      [7, 3, 10, 12],   // upcoming
      [9, 4, -2, 4],    // in progress
      [3, 5, -10, -3],  // overdue
    ];
    for (const [ti, bi, s, e] of loans) {
      const ownerId = neighbours[ti % neighbours.length];
      const base = { toolId: toolIds[ti], borrowerId: neighbours[bi], lenderId: ownerId, startDate: isoDate(s), endDate: isoDate(e) };
      const requestId = await ctx.db.insert("requests", { ...base, status: "approved", createdAt: now - 5 * 86400000, decidedAt: now - 4 * 86400000 });
      await ctx.db.insert("loans", { ...base, requestId, status: "active", createdAt: now - 4 * 86400000 });
    }
    await ctx.db.insert("requests", {
      toolId: toolIds[12], borrowerId: neighbours[0], lenderId: neighbours[12 % neighbours.length],
      startDate: isoDate(7), endDate: isoDate(9), status: "pending",
      message: "Need it for a weekend project, happy to pick up and drop off.", createdAt: now - 3600000,
    });
    return { skipped: false as const, neighbours: neighbours.length, tools: toolIds.length, loans: loans.length, pendingRequests: 1 };
  },
});

/**
 * Demo tools (owned by `seed_demo_*` users) that still lack a photo, with the photo file slug.
 * Used by scripts/seed-demo-photos.ts. Never returns tools of real users.
 */
export const demoPhotoTargets = internalQuery({
  args: {},
  handler: async (ctx) => {
    const prefix = `${SEED_PREFIX}demo_`;
    const users = await ctx.db.query("users").withIndex("by_clerkId", (q) => q.gte("clerkId", prefix).lt("clerkId", `${prefix}\uffff`)).collect();
    const out: Array<{ toolId: string; slug: string }> = [];
    for (const u of users) {
      const tools = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", u._id)).collect();
      for (const t of tools) {
        const slug = DEMO_PHOTO_SLUGS[t.name];
        if (slug && !t.photoId) out.push({ toolId: t._id as string, slug });
      }
    }
    return out;
  },
});

export const demoPhotoUploadUrl = internalMutation({
  args: {},
  handler: async (ctx) => await ctx.storage.generateUploadUrl(),
});

/** Attaches an uploaded file to a demo tool if it has no photo yet; otherwise deletes the upload (idempotent). */
export const attachDemoPhoto = internalMutation({
  args: { toolId: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { toolId, storageId }) => {
    const id = ctx.db.normalizeId("tools", toolId);
    const tool = id ? await ctx.db.get(id) : null;
    const owner = tool ? await ctx.db.get(tool.ownerId) : null;
    if (!tool || !owner || !owner.clerkId.startsWith(`${SEED_PREFIX}demo_`) || tool.photoId) {
      await ctx.storage.delete(storageId);
      return { attached: false };
    }
    await ctx.db.patch(tool._id, { photoId: storageId });
    return { attached: true };
  },
});

/**
 * Deletes seeded rows (users whose clerkId starts with `seed_`) and their dependents, plus smoke failure rows.
 * `scope: "smoke"` removes only smoke-test rows and leaves the demo data. Real Clerk users are never touched.
 * `dryRun: true` only counts.
 */
export const purgeSeedData = internalMutation({
  args: { dryRun: v.optional(v.boolean()), scope: v.optional(v.union(v.literal("smoke"), v.literal("all"))) },
  handler: async (ctx, { dryRun, scope }) => {
    const prefix = scope === "smoke" ? `${SEED_PREFIX}smoke_` : SEED_PREFIX;
    const users = await ctx.db.query("users").withIndex("by_clerkId", (q) => q.gte("clerkId", prefix).lt("clerkId", `${prefix.slice(0, -1)}\``)).collect();
    const tools = [], requests = [], loans = [];
    for (const u of users) {
      tools.push(...(await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", u._id)).collect()));
      requests.push(...(await ctx.db.query("requests").withIndex("by_borrower", (q) => q.eq("borrowerId", u._id)).collect()));
      requests.push(...(await ctx.db.query("requests").withIndex("by_lender_status", (q) => q.eq("lenderId", u._id)).collect()));
      loans.push(...(await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", u._id)).collect()));
      loans.push(...(await ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", u._id)).collect()));
    }
    const uniq = <T extends { _id: string }>(rows: T[]) => [...new Map(rows.map((r) => [r._id, r])).values()];
    const toolRows = uniq(tools), requestRows = uniq(requests), loanRows = uniq(loans);
    const events = [], logs = [];
    for (const r of requestRows) events.push(...(await ctx.db.query("automationEvents").withIndex("by_subject", (q) => q.eq("subjectType", "request").eq("subjectId", r._id)).collect()));
    for (const l of loanRows) {
      events.push(...(await ctx.db.query("automationEvents").withIndex("by_subject", (q) => q.eq("subjectType", "loan").eq("subjectId", l._id)).collect()));
      logs.push(...(await ctx.db.query("reminderLogs").withIndex("by_loan", (q) => q.eq("loanId", l._id)).collect()));
    }
    const eventRows = uniq(events), logRows = uniq(logs);
    const eventIds = new Set(eventRows.map((e) => e.eventId));
    const failures = (await ctx.db.query("automationFailures").collect()).filter(
      (f) => f.eventId !== undefined && (eventIds.has(f.eventId) || f.eventId.startsWith(SMOKE_EVENT_PREFIX)),
    );
    const photos = toolRows.filter((t) => t.photoId).length;
    const counts = {
      users: users.length, tools: toolRows.length, requests: requestRows.length, loans: loanRows.length,
      events: eventRows.length, reminderLogs: logRows.length, failures: failures.length, photos,
    };
    if (dryRun) return { dryRun: true, ...counts };
    for (const t of toolRows) if (t.photoId) await ctx.storage.delete(t.photoId);
    for (const row of [...failures, ...logRows, ...eventRows, ...loanRows, ...requestRows, ...toolRows, ...users]) await ctx.db.delete(row._id);
    return { dryRun: false, ...counts };
  },
});

/**
 * DEV ONLY, INTERNAL (CLI: `npx convex run devSeed:setUserRole '{"email":"...","role":"admin"}'`).
 * Temporarily promote/demote a user, e.g. to capture admin screenshots with a throwaway Clerk test
 * identity. Not callable from clients; admin checks in the app are untouched.
 */
export const setUserRole = internalMutation({
  args: { email: v.string(), role: v.union(v.literal("admin"), v.literal("user")) },
  handler: async (ctx, { email, role }) => {
    const user = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).first();
    if (!user) throw new Error(`No user with email ${email}`);
    await ctx.db.patch(user._id, { role });
    return { email, role };
  },
});

/**
 * DEV ONLY, INTERNAL. Gives a real (e.g. Clerk test) user realistic activity: the user borrows an
 * in-progress demo tool, has a pending outgoing request, and owns tools with one pending incoming request
 * and one active loan to a demo neighbour. Requires the user to already own >= 2 tools and demo data
 * (`seedDemo`) to exist. Idempotent: skips if the user already has any request or loan.
 */
export const seedTestUserActivity = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const me = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).first();
    if (!me) throw new Error(`No user with email ${email}`);
    const existing = await ctx.db.query("requests").withIndex("by_borrower", (q) => q.eq("borrowerId", me._id)).first();
    if (existing) return { skipped: true as const };
    const mine = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", me._id)).collect();
    if (mine.length < 2) throw new Error("User must own at least 2 tools first");
    const demoPrefix = `${SEED_PREFIX}demo_`;
    const neighbours = await ctx.db.query("users").withIndex("by_clerkId", (q) => q.gte("clerkId", demoPrefix).lt("clerkId", `${demoPrefix}￿`)).collect();
    if (neighbours.length < 3) throw new Error("Run seedDemo first");
    const now = Date.now();
    const allTools = await ctx.db.query("tools").collect();
    const demoTools = allTools.filter((t) => neighbours.some((n) => n._id === t.ownerId));
    const byName = (n: string) => demoTools.find((t) => t.name === n)!;
    const borrowed = byName("DeWalt Circular Saw 7-1/4\"");
    const wanted = byName("Makita Random Orbital Sander");

    // 1. I borrow a demo tool (active loan, in progress).
    const b = { toolId: borrowed._id, borrowerId: me._id, lenderId: borrowed.ownerId, startDate: isoDate(-1), endDate: isoDate(4) };
    const reqB = await ctx.db.insert("requests", { ...b, status: "approved", message: "Weekend deck project.", createdAt: now - 3 * 86400000, decidedAt: now - 2 * 86400000 });
    await ctx.db.insert("loans", { ...b, requestId: reqB, status: "active", createdAt: now - 2 * 86400000 });
    // 2. My pending outgoing request.
    await ctx.db.insert("requests", {
      toolId: wanted._id, borrowerId: me._id, lenderId: wanted.ownerId, startDate: isoDate(8), endDate: isoDate(10),
      status: "pending", message: "Refinishing a table, could I pick it up Saturday?", createdAt: now - 7200000,
    });
    // 3. Pending incoming request on my first tool.
    await ctx.db.insert("requests", {
      toolId: mine[0]._id, borrowerId: neighbours[1]._id, lenderId: me._id, startDate: isoDate(6), endDate: isoDate(9),
      status: "pending", message: "Would love to borrow this for the weekend, I can pick up anytime.", createdAt: now - 3600000,
    });
    // 4. Active loan of my second tool to a neighbour.
    const l = { toolId: mine[1]._id, borrowerId: neighbours[2]._id, lenderId: me._id, startDate: isoDate(-2), endDate: isoDate(3) };
    const reqL = await ctx.db.insert("requests", { ...l, status: "approved", createdAt: now - 4 * 86400000, decidedAt: now - 3 * 86400000 });
    const loanId = await ctx.db.insert("loans", { ...l, requestId: reqL, status: "active", createdAt: now - 3 * 86400000 });
    return { skipped: false as const, borrowedLoanToolId: borrowed._id, ownedLoanId: loanId, borrowedToolId: borrowed._id };
  },
});

/**
 * DEV ONLY, INTERNAL. Renames a tool by exact name (e.g. after a demo-data rename). Returns the count.
 */
export const renameTool = internalMutation({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, { from, to }) => {
    const all = await ctx.db.query("tools").collect();
    const rows = all.filter((t) => t.name === from);
    for (const t of rows) await ctx.db.patch(t._id, { name: to, updatedAt: Date.now() });
    return { renamed: rows.length };
  },
});

/**
 * DEV ONLY, INTERNAL. Removes duplicate listings (same exact name) owned by one user, keeping the copy
 * with the most requests/loans (ties: the oldest). Copies with active loans are never deleted.
 */
export const removeDuplicateTools = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const me = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).first();
    if (!me) throw new Error(`No user with email ${email}`);
    const mine = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", me._id)).collect();
    const weight = async (toolId: Id<"tools">) =>
      (await ctx.db.query("requests").withIndex("by_tool_status", (q) => q.eq("toolId", toolId)).collect()).length +
      (await ctx.db.query("loans").withIndex("by_tool_status", (q) => q.eq("toolId", toolId)).collect()).length;
    const groups = new Map<string, typeof mine>();
    for (const t of mine) groups.set(t.name, [...(groups.get(t.name) ?? []), t]);
    const removed: string[] = [];
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const scored = await Promise.all(group.map(async (t) => ({ t, w: await weight(t._id) })));
      scored.sort((a, b) => b.w - a.w || a.t.createdAt - b.t.createdAt);
      for (const { t, w } of scored.slice(1)) {
        if (w > 0 && (await ctx.db.query("loans").withIndex("by_tool_status", (q) => q.eq("toolId", t._id).eq("status", "active")).first())) continue;
        await deleteToolCascade(ctx, t);
        removed.push(t.name);
      }
    }
    return { removed };
  },
});

/**
 * DEV ONLY, INTERNAL. Removes the photo from a tool (by owner email + exact name), deleting the stored file.
 * Used to fix a demo tool whose photo does not match its name. Returns the count.
 */
export const removeToolPhoto = internalMutation({
  args: { email: v.string(), name: v.string() },
  handler: async (ctx, { email, name }) => {
    const owner = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).first();
    if (!owner) throw new Error(`No user with email ${email}`);
    const mine = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", owner._id)).collect();
    let removed = 0;
    for (const t of mine) {
      if (t.name !== name || !t.photoId) continue;
      await ctx.storage.delete(t.photoId);
      await ctx.db.patch(t._id, { photoId: undefined, updatedAt: Date.now() });
      removed++;
    }
    return { removed };
  },
});

/**
 * DEV ONLY, INTERNAL. Inserts an approved request + active loan for a demo tool by a demo neighbour, to
 * reproduce a "someone booked it while you were choosing" CONFLICT (screenshots). Undo with `removeBooking`.
 */
export const bookRange = internalMutation({
  args: { toolName: v.string(), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolName, startDate, endDate }) => {
    const tool = (await ctx.db.query("tools").collect()).find((t) => t.name === toolName);
    if (!tool) throw new Error(`No tool named ${toolName}`);
    const demoPrefix = `${SEED_PREFIX}demo_`;
    const neighbours = await ctx.db.query("users").withIndex("by_clerkId", (q) => q.gte("clerkId", demoPrefix).lt("clerkId", `${demoPrefix}￿`)).collect();
    const borrower = neighbours.find((n) => n._id !== tool.ownerId);
    if (!borrower) throw new Error("Run seedDemo first");
    const now = Date.now();
    const requestId = await ctx.db.insert("requests", {
      toolId: tool._id, borrowerId: borrower._id, lenderId: tool.ownerId, startDate, endDate, status: "approved", createdAt: now, decidedAt: now,
    });
    await ctx.db.insert("loans", {
      requestId, toolId: tool._id, borrowerId: borrower._id, lenderId: tool.ownerId, startDate, endDate, status: "active", createdAt: now,
    });
    return { ok: true };
  },
});

/** DEV ONLY, INTERNAL. Deletes the loan + request that `bookRange` created for exactly this tool and range. */
export const removeBooking = internalMutation({
  args: { toolName: v.string(), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolName, startDate, endDate }) => {
    const tool = (await ctx.db.query("tools").collect()).find((t) => t.name === toolName);
    if (!tool) throw new Error(`No tool named ${toolName}`);
    const loans = await ctx.db.query("loans").withIndex("by_tool_status", (q) => q.eq("toolId", tool._id)).collect();
    let removed = 0;
    for (const l of loans) {
      if (l.startDate !== startDate || l.endDate !== endDate) continue;
      await ctx.db.delete(l._id);
      await ctx.db.delete(l.requestId);
      removed++;
    }
    return { removed };
  },
});
