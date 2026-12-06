// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const id = (subject: string, email: string, name?: string) => ({
  subject,
  email,
  email_verified: true,
  emailVerified: true,
  ...(name === undefined ? {} : { name }),
});

async function nameOf(t: ReturnType<typeof convexTest>, email: string) {
  const rows = await t.run((ctx) => ctx.db.query("users").collect());
  return rows.find((u) => u.email === email)?.name;
}

describe("display names", () => {
  it("falls back to Neighbor when the claim is empty, email-like or the email prefix", async () => {
    const t = convexTest(schema, modules);
    for (const [sub, email, name] of [
      ["u1", "lend+tag@example.com", undefined],
      ["u2", "b@example.com", "b@example.com"],
      ["u3", "carol@example.com", "carol"],
      ["u4", "d@example.com", "  "],
    ] as const) {
      await t.withIdentity(id(sub, email, name)).mutation(api.users.ensureUser, {});
      expect(await nameOf(t, email)).toBe("Neighbor");
    }
  });

  it("keeps a real name from the claim", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(id("u1", "maya@example.com", "Maya Chen")).mutation(api.users.ensureUser, {});
    expect(await nameOf(t, "maya@example.com")).toBe("Maya Chen");
  });

  it("updateProfile sets own name (trimmed) and ensureUser then never overwrites it", async () => {
    const t = convexTest(schema, modules);
    const me = t.withIdentity(id("u1", "a@example.com", "Claim Name"));
    await me.mutation(api.users.ensureUser, {});
    expect(await me.mutation(api.users.updateProfile, { name: "  Alex   Rivera " })).toBe("Alex Rivera");
    await me.mutation(api.users.ensureUser, {});
    expect((await me.query(api.users.me, {}))?.name).toBe("Alex Rivera");
  });

  it("updateProfile only touches the caller's row", async () => {
    const t = convexTest(schema, modules);
    const a = t.withIdentity(id("u1", "a@example.com", "Aaa Aaa"));
    const b = t.withIdentity(id("u2", "b@example.com", "Bbb Bbb"));
    await a.mutation(api.users.ensureUser, {});
    await b.mutation(api.users.ensureUser, {});
    await a.mutation(api.users.updateProfile, { name: "Changed" });
    expect(await nameOf(t, "b@example.com")).toBe("Bbb Bbb");
  });

  it("updateProfile validates length (2-50) and rejects emails", async () => {
    const t = convexTest(schema, modules);
    const me = t.withIdentity(id("u1", "a@example.com", "Aaa Aaa"));
    await me.mutation(api.users.ensureUser, {});
    for (const bad of ["", " ", "A", "  x  ", "x".repeat(51), "me@example.com"]) {
      await expect(me.mutation(api.users.updateProfile, { name: bad })).rejects.toMatchObject({
        data: { code: "VALIDATION" },
      });
    }
    await expect(me.mutation(api.users.updateProfile, { name: "x".repeat(50) })).resolves.toBe("x".repeat(50));
    expect(await nameOf(t, "a@example.com")).toBe("x".repeat(50));
  });

  it("updateProfile requires sign-in", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.users.updateProfile, { name: "Anon" })).rejects.toMatchObject({
      data: { code: "UNAUTHENTICATED" },
    });
  });
});

describe("maintenance.backfillDisplayNames", () => {
  it("patches email-prefix names, skips real and user-edited names, supports dry run, is idempotent", async () => {
    const t = convexTest(schema, modules);
    const mk = (clerkId: string, email: string, name: string, nameEdited?: boolean) =>
      t.run((ctx) =>
        ctx.db.insert("users", {
          clerkId, email, emailVerified: true, name, role: "user", isTrustedLender: false, createdAt: 1,
          ...(nameEdited ? { nameEdited } : {}),
        }),
      );
    await mk("a", "lend+x@example.com", "lend+x");
    await mk("b", "carol@example.com", "carol");
    await mk("c", "maya@example.com", "Maya Chen");
    await mk("d", "e@example.com", "e+custom", true);

    const dry = await t.mutation(internal.maintenance.backfillDisplayNames, { dryRun: true });
    expect(dry).toEqual({ dryRun: true, total: 4, patched: 2, unchanged: 2 });
    expect(await nameOf(t, "carol@example.com")).toBe("carol");

    const real = await t.mutation(internal.maintenance.backfillDisplayNames, {});
    expect(real).toEqual({ dryRun: false, total: 4, patched: 2, unchanged: 2 });
    expect(await nameOf(t, "lend+x@example.com")).toBe("Neighbor");
    expect(await nameOf(t, "carol@example.com")).toBe("Neighbor");
    expect(await nameOf(t, "maya@example.com")).toBe("Maya Chen");
    expect(await nameOf(t, "e@example.com")).toBe("e+custom");

    expect((await t.mutation(internal.maintenance.backfillDisplayNames, {})).patched).toBe(0);
  });
});

describe("viewer-relative party info", () => {
  it("marks the caller as isYou in browse, requests and loans, and flags own tools", async () => {
    const t = convexTest(schema, modules);
    const me = t.withIdentity(id("u1", "me@example.com", "Me Myself"));
    const other = t.withIdentity(id("u2", "other@example.com", "Olivia Other"));
    await me.mutation(api.users.ensureUser, {});
    await other.mutation(api.users.ensureUser, {});
    const mine = await me.mutation(api.tools.create, {
      name: "My Drill", category: "power_tools", condition: "good", description: "d",
    });
    await other.mutation(api.tools.create, { name: "Their Saw", category: "power_tools", condition: "good", description: "d" });

    const list = await me.query(api.tools.list, {});
    const byName = Object.fromEntries(list.map((x) => [x.name, x]));
    expect(byName["My Drill"].isMine).toBe(true);
    expect(byName["My Drill"].owner.isYou).toBe(true);
    expect(byName["Their Saw"].isMine).toBe(false);
    expect(byName["Their Saw"].owner).toMatchObject({ name: "Olivia Other", isYou: false });

    const start = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
    const reqId = await other.mutation(api.requests.create, { toolId: mine, startDate: start, endDate: end });
    const incoming = await me.query(api.requests.listIncoming, {});
    expect(incoming[0].borrower).toMatchObject({ name: "Olivia Other", isYou: false });
    const outgoing = await other.query(api.requests.listMine, {});
    expect(outgoing[0].lender).toMatchObject({ name: "Me Myself", isYou: false });
    await me.mutation(api.requests.approve, { requestId: reqId });
    const loans = await me.query(api.loans.listMine, {});
    expect(loans.asLender[0].lender.isYou).toBe(true);
    expect(loans.asLender[0].borrower.isYou).toBe(false);
  });
});

describe("devSeed helpers", () => {
  it("removeDuplicateTools keeps the listing with requests and drops the empty copy", async () => {
    const t = convexTest(schema, modules);
    const email = "me@example.com";
    const ids = await t.run(async (ctx) => {
      const me = await ctx.db.insert("users", { clerkId: "c1", email, emailVerified: true, name: "Neighbor", role: "user", isTrustedLender: false, createdAt: 1 });
      const other = await ctx.db.insert("users", { clerkId: "c2", email: "o@example.com", emailVerified: true, name: "Other", role: "user", isTrustedLender: false, createdAt: 1 });
      const base = { ownerId: me, name: "Hedge Trimmer", category: "garden" as const, condition: "good" as const, description: "d", updatedAt: 1 };
      const first = await ctx.db.insert("tools", { ...base, createdAt: 1 });
      const second = await ctx.db.insert("tools", { ...base, createdAt: 2 });
      await ctx.db.insert("requests", { toolId: second, borrowerId: other, lenderId: me, startDate: "2030-01-01", endDate: "2030-01-03", status: "pending", createdAt: 3 });
      return { first, second };
    });
    const res = await t.mutation(internal.devSeed.removeDuplicateTools, { email });
    expect(res.removed).toEqual(["Hedge Trimmer"]);
    expect(await t.run((ctx) => ctx.db.get(ids.second))).not.toBeNull();
    expect(await t.run((ctx) => ctx.db.get(ids.first))).toBeNull();
    expect((await t.mutation(internal.devSeed.removeDuplicateTools, { email })).removed).toEqual([]);
  });

  it("renameTool renames by exact name", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const me = await ctx.db.insert("users", { clerkId: "c1", email: "a@example.com", emailVerified: true, name: "A A", role: "user", isTrustedLender: false, createdAt: 1 });
      await ctx.db.insert("tools", { ownerId: me, name: "DeWalt 20V Cordless Drill", category: "power_tools", condition: "good", description: "d", createdAt: 1, updatedAt: 1 });
    });
    expect(await t.mutation(internal.devSeed.renameTool, { from: "DeWalt 20V Cordless Drill", to: "Black+Decker Cordless Drill" })).toEqual({ renamed: 1 });
    const names = (await t.run((ctx) => ctx.db.query("tools").collect())).map((x) => x.name);
    expect(names).toEqual(["Black+Decker Cordless Drill"]);
  });
});
