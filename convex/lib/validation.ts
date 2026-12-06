import { categoryValidator, conditionValidator } from "../schema";
import { appError } from "./errors";

export { categoryValidator, conditionValidator };

export const CATEGORIES = [
  "power_tools",
  "garden",
  "kitchen",
  "camping",
  "automotive",
  "other",
] as const;
export const CONDITIONS = ["new", "like_new", "good", "fair"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Condition = (typeof CONDITIONS)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  power_tools: "Power Tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  automotive: "Automotive",
  other: "Other",
};
export const CONDITION_LABELS: Record<Condition, string> = {
  new: "New",
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
};

export const LIMITS = {
  toolNameMin: 2,
  toolNameMax: 100,
  descriptionMax: 1000,
  messageMax: 500,
  maxRangeDays: 60,
  displayNameMin: 2,
  displayNameMax: 50,
} as const;

/** Shown for users who have no real name. Never derived from the email. */
export const FALLBACK_DISPLAY_NAME = "Neighbor";

/** Trims and validates a user-chosen display name. Throws VALIDATION. */
export function validateDisplayName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < LIMITS.displayNameMin || name.length > LIMITS.displayNameMax) {
    throw appError(
      "VALIDATION",
      `Name must be ${LIMITS.displayNameMin} to ${LIMITS.displayNameMax} characters.`,
    );
  }
  if (name.includes("@")) {
    throw appError("VALIDATION", "Name can't be an email address.");
  }
  return name;
}

/** True when `name` is just the email's local part (or contains a plus-tag), i.e. not a real name. */
export function looksLikeEmailLocalPart(name: string, email: string): boolean {
  const n = name.trim().toLowerCase();
  return n.length === 0 || n.includes("@") || n.includes("+") || n === email.split("@")[0].toLowerCase();
}

/** Display name from a Clerk identity claim, or the fallback when it is empty or email-like. */
export function displayNameFromClaim(claim: string | undefined, email: string): string {
  const n = (claim ?? "").trim().replace(/\s+/g, " ").slice(0, LIMITS.displayNameMax);
  return n.length >= LIMITS.displayNameMin && !n.includes("@") && n.toLowerCase() !== email.split("@")[0].toLowerCase()
    ? n
    : FALLBACK_DISPLAY_NAME;
}

const MS_PER_DAY = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True iff `s` is YYYY-MM-DD and a real calendar date (rejects 2025-02-30). */
export function isValidDateString(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Whole days since epoch for a valid date string. */
export function dateToDays(s: string): number {
  const m = DATE_RE.exec(s);
  if (!m) throw new Error(`Invalid date: ${s}`);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_PER_DAY);
}

/** Today's date in UTC as YYYY-MM-DD. `nowMs` is injectable for tests. */
export function todayUtc(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Half-open ranges [start, end) overlap iff A.start < B.end && B.start < A.end. */
export function rangesOverlap(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate < b.endDate && b.startDate < a.endDate;
}

/** Throws VALIDATION on any bad date rule. `today` is UTC YYYY-MM-DD. */
export function validateRequestDates(startDate: string, endDate: string, today: string): void {
  if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
    throw appError("VALIDATION", "Dates must be real calendar dates in YYYY-MM-DD format.");
  }
  if (startDate >= endDate) {
    throw appError("VALIDATION", "Start date must be before end date.");
  }
  if (startDate < today) {
    throw appError("VALIDATION", "Start date cannot be in the past.");
  }
  if (dateToDays(endDate) - dateToDays(startDate) > LIMITS.maxRangeDays) {
    throw appError("VALIDATION", `Requests can span at most ${LIMITS.maxRangeDays} days.`);
  }
}

export function validateToolFields(f: { name?: string; description?: string }): {
  name?: string;
  description?: string;
} {
  const out: { name?: string; description?: string } = {};
  if (f.name !== undefined) {
    const name = f.name.trim();
    if (name.length < LIMITS.toolNameMin || name.length > LIMITS.toolNameMax) {
      throw appError(
        "VALIDATION",
        `Name must be ${LIMITS.toolNameMin}-${LIMITS.toolNameMax} characters.`,
      );
    }
    out.name = name;
  }
  if (f.description !== undefined) {
    const description = f.description.trim();
    if (description.length > LIMITS.descriptionMax) {
      throw appError("VALIDATION", `Description must be at most ${LIMITS.descriptionMax} characters.`);
    }
    out.description = description;
  }
  return out;
}

export function validateMessage(message: string | undefined): string | undefined {
  if (message === undefined) return undefined;
  const m = message.trim();
  if (m.length > LIMITS.messageMax) {
    throw appError("VALIDATION", `Message must be at most ${LIMITS.messageMax} characters.`);
  }
  return m.length === 0 ? undefined : m;
}

export type LoanDisplayState = "upcoming" | "in_progress" | "overdue" | "returned";

export function isOverdue(loan: { status: string; endDate: string }, today: string): boolean {
  return loan.status === "active" && loan.endDate < today;
}

export function loanDisplayState(
  loan: { status: string; startDate: string; endDate: string },
  today: string,
): LoanDisplayState {
  if (loan.status === "returned") return "returned";
  if (loan.endDate < today) return "overdue";
  if (today < loan.startDate) return "upcoming";
  return "in_progress";
}

/** Active "now": startDate <= today < endDate. */
export function isLoanCurrent(loan: { startDate: string; endDate: string }, today: string) {
  return loan.startDate <= today && today < loan.endDate;
}
