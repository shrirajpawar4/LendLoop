import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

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
