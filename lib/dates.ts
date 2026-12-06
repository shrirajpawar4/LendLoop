// Display helpers only. Validation and overlap rules live in Convex.
// Dates are YYYY-MM-DD strings; the backend treats "today" as UTC, so display does too.

export function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Whole days from `start` to `end` (end exclusive, so Dec 9 to Dec 12 is 3). */
export function daysBetween(start: string, end: string): number {
  const [y1, m1, d1] = start.split("-").map(Number);
  const [y2, m2, d2] = end.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

function inCurrentYear(year: number): boolean {
  return year === new Date().getUTCFullYear();
}

/** The one date format: "Tue, Dec 9". The year is added only when it isn't the current year. */
export function formatDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(inCurrentYear(y) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** Compact form for tight spaces and ranges: "Dec 9" (year only when it isn't the current year). */
export function formatShortDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(inCurrentYear(y) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** "Dec 5 → Dec 10". */
export function formatRange(start: string, end: string): string {
  return `${formatShortDate(start)} → ${formatShortDate(end)}`;
}

/** "Tue, Dec 9" for an epoch-ms timestamp (same formatter as formatDate). */
export function formatTimestamp(ms: number): string {
  return formatDate(new Date(ms).toISOString().slice(0, 10));
}

/** "3 days" / "1 day". */
export function formatDays(n: number): string {
  return `${n} day${n === 1 ? "" : "s"}`;
}
