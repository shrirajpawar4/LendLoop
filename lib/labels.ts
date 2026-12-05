import type { Category } from "@/convex/lib/validation";

export {
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  LIMITS,
} from "@/convex/lib/validation";
export type { Category, Condition } from "@/convex/lib/validation";

export function isCategory(v: string | null | undefined): v is Category {
  return (
    v === "power_tools" ||
    v === "garden" ||
    v === "kitchen" ||
    v === "camping" ||
    v === "automotive" ||
    v === "other"
  );
}

export type Status =
  | "pending"
  | "approved"
  | "declined"
  | "cancelled"
  | "upcoming"
  | "in_progress"
  | "overdue"
  | "returned";

export const STATUS_LABELS: Record<Status, string> = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  upcoming: "Upcoming",
  in_progress: "In progress",
  overdue: "Overdue",
  returned: "Returned",
};
