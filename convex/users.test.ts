// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const identity = (email: string, emailVerified: boolean, subject = "user_1") => ({
  subject,
  email,
  email_verified: emailVerified,
  emailVerified,
  name: "Test User",
});

describe("users.ensureUser admin bootstrap", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_EMAILS", "Boss@Example.com, other@example.com");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function roleFor(t: ReturnType<typeof convexTest>, id: ReturnType<typeof identity>) {
    const asUser = t.withIdentity(id);
    await asUser.mutation(api_users.ensureUser, {});
    const me = await asUser.query(api_users.me, {});
    return me?.role;
  }

  it("allowlisted + verified email becomes admin (case-insensitive)", async () => {
    const t = convexTest(schema, modules);
    expect(await roleFor(t, identity("boss@example.com", true))).toBe("admin");
  });

  it("allowlisted + unverified email stays user", async () => {
    const t = convexTest(schema, modules);
    expect(await roleFor(t, identity("boss@example.com", false))).toBe("user");
  });

  it("non-allowlisted email is user", async () => {
    const t = convexTest(schema, modules);
    expect(await roleFor(t, identity("rando@example.com", true))).toBe("user");
  });

  it("ensureUser is idempotent and creates one row", async () => {
    const t = convexTest(schema, modules);
    const id = identity("a@example.com", true);
    await roleFor(t, id);
    await roleFor(t, id);
    const rows = await t.run((ctx) => ctx.db.query("users").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].isTrustedLender).toBe(false);
  });

  it("ensureUser accepts no args, so there is no path to self-promote", async () => {
    const t = convexTest(schema, modules);
    const asUser = t.withIdentity(identity("rando@example.com", true));
    await expect(
      // @ts-expect-error role is not an accepted argument
      asUser.mutation(api_users.ensureUser, { role: "admin" }),
    ).rejects.toThrow();
    await asUser.mutation(api_users.ensureUser, {});
    expect((await asUser.query(api_users.me, {}))?.role).toBe("user");
  });

  it("existing admin is not demoted when removed from the allowlist", async () => {
    const t = convexTest(schema, modules);
    const id = identity("boss@example.com", true);
    expect(await roleFor(t, id)).toBe("admin");
    vi.stubEnv("ADMIN_EMAILS", "");
    expect(await roleFor(t, id)).toBe("admin");
  });

  it("unauthenticated ensureUser throws UNAUTHENTICATED", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api_users.ensureUser, {})).rejects.toMatchObject({
      data: { code: "UNAUTHENTICATED" },
    });
  });

  it("me returns null when anonymous", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api_users.me, {})).toBeNull();
  });
});

import { api } from "./_generated/api";
const api_users = api.users;
