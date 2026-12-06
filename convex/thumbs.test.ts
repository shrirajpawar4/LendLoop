// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const idn = (subject: string, email: string, name: string) => ({
  subject,
  email,
  email_verified: true,
  emailVerified: true,
  name,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-10T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("tool thumbnails and timeline fields on request/loan views", () => {
  it("adds photo url, category and requestedAt without leaking emails", async () => {
    const t = convexTest(schema, modules);
    const owner = t.withIdentity(idn("owner", "owner@example.com", "Olive Owner"));
    const bob = t.withIdentity(idn("bob", "bob-secret@example.com", "Bob Borrower"));
    for (const u of [owner, bob]) await u.mutation(api.users.ensureUser, {});
    const photoId = await t.run(async (ctx) => await ctx.storage.store(new Blob(["x"], { type: "image/png" })));
    const withPhoto = await owner.mutation(api.tools.create, {
      name: "Drill",
      category: "power_tools",
      condition: "good",
      description: "",
      photoId,
    });
    const noPhoto = await owner.mutation(api.tools.create, {
      name: "Rake",
      category: "garden",
      condition: "good",
      description: "",
    });
    const r1 = await bob.mutation(api.requests.create, { toolId: withPhoto, startDate: "2026-06-12", endDate: "2026-06-14" });
    await bob.mutation(api.requests.create, { toolId: noPhoto, startDate: "2026-06-12", endDate: "2026-06-14" });
    const loanId = await owner.mutation(api.requests.approve, { requestId: r1 });

    const mine = await bob.query(api.requests.listMine, {});
    const drill = mine.find((r) => r.toolName === "Drill");
    const rake = mine.find((r) => r.toolName === "Rake");
    expect(typeof drill?.toolPhotoUrl).toBe("string");
    expect(drill?.toolCategory).toBe("power_tools");
    expect(rake?.toolPhotoUrl).toBeNull();
    expect(rake?.toolCategory).toBe("garden");

    const incoming = await owner.query(api.requests.listIncoming, {});
    expect(incoming).toHaveLength(1);
    expect(incoming[0].toolPhotoUrl).toBeNull();

    const loan = await bob.query(api.loans.get, { loanId });
    expect(typeof loan.toolPhotoUrl).toBe("string");
    expect(typeof loan.requestedAt).toBe("number");
    expect((await owner.query(api.loans.listMine, {})).asLender[0].toolCategory).toBe("power_tools");
    expect(JSON.stringify({ mine, incoming, loan })).not.toContain("@example.com");

    // Strangers still cannot read the loan.
    const stranger = t.withIdentity(idn("s", "s@example.com", "Sam"));
    await stranger.mutation(api.users.ensureUser, {});
    await expect(stranger.query(api.loans.get, { loanId })).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
  });
});
