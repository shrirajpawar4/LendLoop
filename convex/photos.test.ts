// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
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

async function setup() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity(idn("owner", "owner@example.com", "Olive Owner"));
  const other = t.withIdentity(idn("other", "other@example.com", "Otto Other"));
  const admin = t.withIdentity(idn("admin", "admin@example.com", "Ada Admin"));
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  for (const u of [owner, other, admin]) await u.mutation(api.users.ensureUser, {});
  return { t, owner, other, admin };
}

const toolArgs = {
  name: "Cordless Drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "18V drill",
};

type T = Awaited<ReturnType<typeof setup>>["t"];
const store = (t: T, type: string, size = 10) =>
  t.run(async (ctx) => await ctx.storage.store(new Blob(["x".repeat(size)], { type })));
const exists = (t: T, id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get(id)) !== null);

describe("tool photos", () => {
  it("anonymous generatePhotoUploadUrl is UNAUTHENTICATED", async () => {
    const { t } = await setup();
    await expectCode(t.mutation(api.tools.generatePhotoUploadUrl, {}), "UNAUTHENTICATED");
  });

  it("signed-in user gets an upload url", async () => {
    const { owner } = await setup();
    expect(typeof (await owner.mutation(api.tools.generatePhotoUploadUrl, {}))).toBe("string");
  });

  it("non-owner cannot attach a photo to someone else's tool", async () => {
    const { t, owner, other } = await setup();
    const toolId = await owner.mutation(api.tools.create, toolArgs);
    const photoId = await store(t, "image/png");
    await expectCode(other.mutation(api.tools.update, { toolId, photoId }), "FORBIDDEN");
  });

  it("reusing a photoId attached to another tool is FORBIDDEN", async () => {
    const { t, owner, other } = await setup();
    const photoId = await store(t, "image/png");
    await owner.mutation(api.tools.create, { ...toolArgs, photoId });
    await expectCode(other.mutation(api.tools.create, { ...toolArgs, photoId }), "FORBIDDEN");
    const mine = await other.mutation(api.tools.create, toolArgs);
    await expectCode(other.mutation(api.tools.update, { toolId: mine, photoId }), "FORBIDDEN");
    expect(await exists(t, photoId)).toBe(true);
  });

  it("non-image upload is VALIDATION", async () => {
    const { t, owner } = await setup();
    const photoId = await store(t, "text/plain");
    await expectCode(owner.mutation(api.tools.create, { ...toolArgs, photoId }), "VALIDATION");
  });

  it("oversized upload is VALIDATION", async () => {
    const { t, owner } = await setup();
    const photoId = await store(t, "image/png", 5 * 1024 * 1024 + 1);
    await expectCode(owner.mutation(api.tools.create, { ...toolArgs, photoId }), "VALIDATION");
  });

  it("replace deletes the old file; remove deletes the current file", async () => {
    const { t, owner } = await setup();
    const first = await store(t, "image/jpeg");
    const toolId = await owner.mutation(api.tools.create, { ...toolArgs, photoId: first });
    const second = await store(t, "image/webp");
    await owner.mutation(api.tools.update, { toolId, photoId: second });
    expect(await exists(t, first)).toBe(false);
    expect(await exists(t, second)).toBe(true);
    await owner.mutation(api.tools.update, { toolId, removePhoto: true });
    expect(await exists(t, second)).toBe(false);
    expect((await owner.query(api.tools.get, { toolId })).photoUrl).toBeNull();
  });

  it("re-submitting the current photoId is a no-op", async () => {
    const { t, owner } = await setup();
    const photoId = await store(t, "image/png");
    const toolId = await owner.mutation(api.tools.create, { ...toolArgs, photoId });
    await owner.mutation(api.tools.update, { toolId, photoId, name: "Renamed Drill" });
    expect(await exists(t, photoId)).toBe(true);
  });

  it("deleting a tool deletes its photo (owner and admin paths)", async () => {
    const { t, owner, admin } = await setup();
    const a = await store(t, "image/png");
    const b = await store(t, "image/png");
    const toolA = await owner.mutation(api.tools.create, { ...toolArgs, photoId: a });
    const toolB = await owner.mutation(api.tools.create, { ...toolArgs, photoId: b });
    await owner.mutation(api.tools.remove, { toolId: toolA });
    await admin.mutation(api.admin.removeTool, { toolId: toolB });
    expect(await exists(t, a)).toBe(false);
    expect(await exists(t, b)).toBe(false);
  });

  it("listPublic exposes photoUrl but no photoId or owner fields", async () => {
    const { t, owner } = await setup();
    const photoId = await store(t, "image/png");
    await owner.mutation(api.tools.create, { ...toolArgs, photoId });
    const [row] = await t.query(api.tools.listPublic, {});
    expect(typeof row.photoUrl).toBe("string");
    expect(Object.keys(row).sort()).toEqual(["_id", "available", "category", "name", "photoUrl"]);
  });
});
