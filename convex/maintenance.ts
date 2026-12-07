import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation } from "./_generated/server";
import { appConfig } from "../config/app.config";
import { getEnvironmentName } from "./lib/runtime";
import { environmentConfig, isPlaceholder } from "../config/environment";
import { FALLBACK_DISPLAY_NAME, looksLikeEmailLocalPart } from "./lib/validation";

const ORPHAN_AGE_MS = 24 * 3600 * 1000;
const BATCH = 200;

/**
 * Daily cleanup of uploaded files that no tool references (uploaded, then never attached).
 * Only files older than 24h are considered, so an in-progress form is never affected, and a file that a
 * tool references (by_photo) is never deleted. Walks the oldest files first in batches and continues itself.
 */
export const cleanupOrphanPhotos = internalMutation({
  args: { after: v.optional(v.number()) },
  handler: async (ctx, { after }) => {
    const cutoff = Date.now() - ORPHAN_AGE_MS;
    const files = await ctx.db.system
      .query("_storage")
      .withIndex("by_creation_time", (q) => q.gt("_creationTime", after ?? 0).lt("_creationTime", cutoff))
      .take(BATCH);
    let deleted = 0;
    for (const file of files) {
      const referenced = await ctx.db
        .query("tools")
        .withIndex("by_photo", (q) => q.eq("photoId", file._id))
        .first();
      if (referenced) continue;
      await ctx.storage.delete(file._id);
      deleted++;
    }
    if (files.length === BATCH) {
      await ctx.scheduler.runAfter(0, internal.maintenance.cleanupOrphanPhotos, {
        after: files[files.length - 1]._creationTime,
      });
    }
    return { scanned: files.length, deleted };
  },
});

/**
 * One-off, INTERNAL (CLI: `npx convex run maintenance:backfillDisplayNames '{"dryRun":true}'`).
 * Users whose name is just their email local part (contains "+" or equals the email prefix) get the
 * "Neighbor" fallback, unless they chose the name themselves. Returns counts; idempotent.
 */
export const backfillDisplayNames = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, { dryRun }) => {
    const users = await ctx.db.query("users").collect();
    let patched = 0;
    for (const u of users) {
      if (u.nameEdited || u.name === FALLBACK_DISPLAY_NAME) continue;
      if (!looksLikeEmailLocalPart(u.name, u.email)) continue;
      patched++;
      if (!dryRun) await ctx.db.patch(u._id, { name: FALLBACK_DISPLAY_NAME });
    }
    return { dryRun: dryRun === true, total: users.length, patched, unchanged: users.length - patched };
  },
});

/** Health URL used to wake n8n, or null when waking is pointless (disabled, local, or placeholder URL). */
export function n8nWakeUrl(
  envName: ReturnType<typeof getEnvironmentName>,
  enabled: boolean = appConfig.n8nWake.enabled,
): string | null {
  if (!enabled || envName === "local") return null;
  const base = environmentConfig(envName).n8nBaseUrl;
  if (isPlaceholder(base)) return null;
  return `${base.replace(/\/+$/, "")}/healthz`;
}

/**
 * Daily, INTERNAL. Pings n8n's /healthz so the Railway Serverless container wakes up before the 09:00 UTC
 * reminder schedule. A timeout or error is expected during cold start (the request itself wakes the
 * container), so failures are only logged. No secrets, no DB writes.
 */
export const wakeN8n = internalAction({
  args: {},
  handler: async () => {
    const url = n8nWakeUrl(getEnvironmentName());
    if (!url) {
      console.log("wakeN8n: skipped (disabled, local environment, or placeholder URL)");
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), appConfig.n8nWake.timeoutSeconds * 1000);
    try {
      const res = await fetch(url, { method: "GET", signal: controller.signal });
      console.log(`wakeN8n: GET ${url} -> ${res.status}`);
    } catch (err) {
      console.log(`wakeN8n: GET ${url} did not complete (expected during cold start): ${String(err)}`);
    } finally {
      clearTimeout(timer);
    }
    return null;
  },
});
