import type { Doc, Id } from "../_generated/dataModel";

/**
 * Shape of another member as shown to a signed-in viewer: name + trusted flag only (never an email),
 * plus `isYou` so the UI can say "You" instead of the viewer's own name.
 */
export function partyView(user: Doc<"users"> | null, viewerId: Id<"users">) {
  return {
    name: user?.name ?? "Unknown",
    isTrustedLender: user?.isTrustedLender ?? false,
    isYou: user !== null && user._id === viewerId,
  };
}
