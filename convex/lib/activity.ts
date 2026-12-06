import type { Doc } from "../_generated/dataModel";

export type NotificationStatus = "sent" | "sending" | "failed";

/** Coarse delivery status of an outbox event, safe to show to participants. */
export function notificationStatus(
  event: Pick<Doc<"automationEvents">, "status" | "notifiedAt">,
): NotificationStatus {
  if (event.notifiedAt !== undefined || event.status === "delivered") return "sent";
  if (event.status === "failed") return "failed";
  return "sending";
}

/** Status of the most recent event in a list (by createdAt), or null when there are none. */
export function latestNotificationStatus(
  events: Array<Pick<Doc<"automationEvents">, "status" | "notifiedAt" | "createdAt">>,
): NotificationStatus | null {
  if (events.length === 0) return null;
  const latest = events.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
  return notificationStatus(latest);
}
