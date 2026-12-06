import { notificationText, type ActivityStatus } from "@/lib/activity";

/** Subtle one-line email notification status for a request (from its latest outbox event). */
export function NotificationNote({ status }: { status: ActivityStatus | null }) {
  if (!status) return null;
  const tone = status === "failed" ? "text-danger-ink" : "text-muted";
  return <p className={`text-[0.8125rem] ${tone}`}>{notificationText(status)}</p>;
}
