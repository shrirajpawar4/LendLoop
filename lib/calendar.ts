// Display-only helpers for the range calendar. The server (requests.create) stays authoritative for
// overlap and date rules; anything computed here is only used to grey out days and suggest dates.

import { rangesOverlap } from "../convex/lib/validation";
import { addDays, daysBetween } from "./dates";

export type Range = { startDate: string; endDate: string };

/** A booked range [startDate, endDate) occupies the nights startDate..endDate-1; the end day is free. */
export function isNightBooked(ymd: string, booked: readonly Range[]): boolean {
  return booked.some((r) => r.startDate <= ymd && ymd < r.endDate);
}

export function conflictingRanges(start: string, end: string, booked: readonly Range[]): Range[] {
  return booked.filter((r) => rangesOverlap(r, { startDate: start, endDate: end }));
}

/**
 * Earliest start on/after `from` where a stay of `days` days fits between booked ranges.
 * Display only: the request is still checked by the server.
 */
export function nextFreeStart(booked: readonly Range[], from: string, days: number, today: string): string {
  let candidate = from < today ? today : from;
  for (let i = 0; i < 500; i++) {
    const clash = conflictingRanges(candidate, addDays(candidate, days), booked);
    if (clash.length === 0) return candidate;
    candidate = clash.reduce((latest, r) => (r.endDate > latest ? r.endDate : latest), candidate);
  }
  return candidate;
}

export type CalendarCell = { ymd: string; inMonth: boolean };

/** Weeks (Sunday first) covering the month of `ymd`, padded with adjacent-month days. */
export function monthGrid(ymd: string): CalendarCell[][] {
  const [y, m] = ymd.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const weekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const gridStart = addDays(first, -weekday);
  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < 6; w++) {
    const row: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cell = addDays(gridStart, w * 7 + d);
      row.push({ ymd: cell, inMonth: Number(cell.slice(5, 7)) === m });
    }
    if (w >= 4 && !row.some((c) => c.inMonth)) break;
    weeks.push(row);
  }
  return weeks;
}

/** First day of the month `delta` months from `ymd`'s month. */
export function addMonths(ymd: string, delta: number): string {
  const [y, m] = ymd.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 10);
}

/** Same day-of-month `delta` months away, clamped to the month's last day (for PageUp/PageDown). */
export function shiftMonth(ymd: string, delta: number): string {
  const [, , day] = ymd.split("-").map(Number);
  const first = addMonths(ymd, delta);
  const [y, m] = first.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${first.slice(0, 8)}${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function monthLabel(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export { daysBetween };

export type Selection = { start: string; end: string };
export type CalendarRules = { booked: readonly Range[]; today: string; maxDays: number };
export type DayReason = "past" | "booked" | "overlap" | "too_long";
export type DayInfo = {
  selectable: boolean;
  reason: DayReason | null;
  /** A booked night that may still be chosen as the return day (the next booking starts that day). */
  returnOnly: boolean;
};

/** What a day can be used for given the current selection. Display rules only; the server decides. */
export function dayInfo(ymd: string, sel: Selection, rules: CalendarRules): DayInfo {
  const { booked, today, maxDays } = rules;
  const booking = isNightBooked(ymd, booked);
  if (ymd < today) return { selectable: false, reason: "past", returnOnly: false };
  const pickingEnd = sel.start !== "" && sel.end === "";
  if (pickingEnd && ymd > sel.start) {
    if (daysBetween(sel.start, ymd) > maxDays) return { selectable: false, reason: "too_long", returnOnly: false };
    if (conflictingRanges(sel.start, ymd, booked).length > 0) {
      return { selectable: false, reason: booking ? "booked" : "overlap", returnOnly: false };
    }
    return { selectable: true, reason: null, returnOnly: booking };
  }
  if (booking) return { selectable: false, reason: "booked", returnOnly: false };
  return { selectable: true, reason: null, returnOnly: false };
}

/** Selection after the user activates `ymd` (which must be selectable). */
export function pickDay(ymd: string, sel: Selection): Selection {
  if (sel.start !== "" && sel.end === "" && ymd > sel.start) return { start: sel.start, end: ymd };
  return { start: ymd, end: "" };
}
