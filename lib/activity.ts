// Display helpers for automation activity. Labels only; no business logic.

export type ActivityStatus = "sent" | "sending" | "failed";

export function relativeTime(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

const SUBJECTS: Record<string, string> = {
  "request.created": "Request notification",
  "request.approved": "Approval notification",
  "request.declined": "Decline notification",
  "reminder.overdue": "Overdue reminder",
};

/** "Reminder sent 2 days ago", "Request notification delivered", "Reminder delivery failed". */
export function activityLabel(kind: string, status: ActivityStatus): string {
  const subject = SUBJECTS[kind] ?? "Notification";
  if (kind === "reminder.overdue") {
    if (status === "sent") return "Reminder sent";
    if (status === "failed") return "Reminder delivery failed";
    return "Reminder sending";
  }
  if (status === "sent") return `${subject} delivered`;
  if (status === "failed") return `${subject} delivery failed`;
  return `${subject} sending`;
}

export function notificationText(status: ActivityStatus): string {
  return status === "sent" ? "Notified ✓" : status === "failed" ? "Notification failed" : "Sending…";
}
