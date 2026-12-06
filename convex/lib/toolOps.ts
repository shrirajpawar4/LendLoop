import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { appConfig } from "../../config/app.config";
import { appError } from "./errors";
import { isLoanCurrent, todayUtc } from "./validation";

type Ctx = QueryCtx | MutationCtx;

export async function activeLoansForTool(ctx: Ctx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active"))
    .collect();
}

export async function isToolAvailable(ctx: Ctx, toolId: Id<"tools">, today = todayUtc()) {
  const loans = await activeLoansForTool(ctx, toolId);
  return !loans.some((l) => isLoanCurrent(l, today));
}

/**
 * Deletes a tool. Rejects (CONFLICT) if any active loan exists; cancels pending requests.
 * Caller must have already authorized.
 */
export async function deleteToolCascade(ctx: MutationCtx, tool: Doc<"tools">) {
  const active = await activeLoansForTool(ctx, tool._id);
  if (active.length > 0) {
    throw appError("CONFLICT", "This tool has active or upcoming loans and cannot be deleted.");
  }
  const pending = await ctx.db
    .query("requests")
    .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
    .collect();
  const now = Date.now();
  for (const r of pending) {
    await ctx.db.patch(r._id, { status: "cancelled", decidedAt: now });
  }
  if (tool.photoId) await ctx.storage.delete(tool.photoId);
  await ctx.db.delete(tool._id);
}

/** Resolves a tool's photo to a URL (or null). Never expose the raw storage id. */
export async function photoUrlFor(ctx: Ctx, tool: Doc<"tools">): Promise<string | null> {
  return tool.photoId ? await ctx.storage.getUrl(tool.photoId) : null;
}

/**
 * Validates a newly uploaded photo before it is attached to a tool.
 * Must exist, be an allowed image type, be within the size limit, and not be attached elsewhere.
 * Note: a thrown error rolls back the mutation, including any storage delete done here, so a
 * rejected upload may remain as an orphan (to be swept by a later cleanup job).
 */
export async function assertAttachablePhoto(
  ctx: MutationCtx,
  photoId: Id<"_storage">,
  currentToolId?: Id<"tools">,
) {
  const meta = await ctx.db.system.get(photoId);
  if (!meta) throw appError("VALIDATION", "Uploaded photo not found. Please try again.");
  const allowed: readonly string[] = appConfig.photos.allowedTypes;
  if (!meta.contentType || !allowed.includes(meta.contentType)) {
    await ctx.storage.delete(photoId);
    throw appError("VALIDATION", "Photo must be a JPEG, PNG or WebP image.");
  }
  if (meta.size > appConfig.photos.maxBytes) {
    await ctx.storage.delete(photoId);
    const mb = Math.round(appConfig.photos.maxBytes / (1024 * 1024));
    throw appError("VALIDATION", `Photo must be ${mb} MB or smaller.`);
  }
  const users = await ctx.db
    .query("tools")
    .withIndex("by_photo", (q) => q.eq("photoId", photoId))
    .collect();
  if (users.some((t) => t._id !== currentToolId)) {
    throw appError("FORBIDDEN", "That photo is already in use.");
  }
}
