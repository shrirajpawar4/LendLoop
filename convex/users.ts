import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireIdentity, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { getOptionalSecret } from "./lib/secrets";
import { displayNameFromClaim, validateDisplayName } from "./lib/validation";

function parseAdminEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 0);
}

/**
 * Upserts the users row from verified identity claims. Called by the client once
 * after sign-in. Takes NO args: role is never client-controlled.
 * Role becomes "admin" only when email_verified is true AND the lowercased email is in
 * ADMIN_EMAILS. This path only promotes; an existing admin is never demoted automatically
 * (remove admins manually via the dashboard if ever needed).
 */
export const ensureUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const claims = identity as Record<string, unknown>;
    const rawEmail = identity.email;
    if (!rawEmail) {
      throw appError(
        "VALIDATION",
        "Your session token has no email claim. Check the Clerk 'convex' JWT template.",
      );
    }
    const email = rawEmail.toLowerCase();
    const verifiedClaim = identity.emailVerified ?? claims["email_verified"];
    const emailVerified = verifiedClaim === true || verifiedClaim === "true";
    const claimName = displayNameFromClaim(identity.name, email);
    const shouldBeAdmin =
      emailVerified && parseAdminEmails(getOptionalSecret("ADMIN_EMAILS")).includes(email);

    const existing = await getCurrentUser(ctx);
    if (existing) {
      await ctx.db.patch(existing._id, {
        email,
        emailVerified,
        // A name the user chose themselves is never overwritten by the Clerk claim.
        ...(existing.nameEdited ? {} : { name: claimName }),
        ...(shouldBeAdmin && existing.role !== "admin" ? { role: "admin" as const } : {}),
      });
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      emailVerified,
      name: claimName,
      role: shouldBeAdmin ? "admin" : "user",
      isTrustedLender: false,
      createdAt: Date.now(),
    });
  },
});

/** Current user's own profile (own email is fine to return to self). */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});

/**
 * Sets the caller's own display name. Own row only (identity from the JWT, no user id arg).
 * Trimmed, 2-50 characters, not an email address; VALIDATION otherwise.
 */
export const updateProfile = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const user = await requireUser(ctx);
    const clean = validateDisplayName(name);
    await ctx.db.patch(user._id, { name: clean, nameEdited: true });
    return clean;
  },
});
