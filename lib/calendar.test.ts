import { describe, expect, it } from "vitest";
import { conflictingRanges, isNightBooked, monthGrid, nextFreeStart, shiftMonth } from "./calendar";
import { daysBetween, formatDate, formatRange } from "./dates";

const booked = [
  { startDate: "2026-12-10", endDate: "2026-12-13" },
  { startDate: "2026-12-13", endDate: "2026-12-15" },
  { startDate: "2026-12-20", endDate: "2026-12-22" },
];

describe("calendar helpers", () => {
  it("treats the end day of a booking as free", () => {
    expect(isNightBooked("2026-12-10", booked)).toBe(true);
    expect(isNightBooked("2026-12-12", booked)).toBe(true);
    expect(isNightBooked("2026-12-15", booked)).toBe(false);
    expect(isNightBooked("2026-12-22", booked)).toBe(false);
  });

  it("finds conflicting ranges with the same half-open rule as the server", () => {
    expect(conflictingRanges("2026-12-08", "2026-12-10", booked)).toEqual([]);
    expect(conflictingRanges("2026-12-08", "2026-12-11", booked)).toHaveLength(1);
    expect(conflictingRanges("2026-12-12", "2026-12-14", booked)).toHaveLength(2);
  });

  it("suggests the next free start that fits the requested length", () => {
    expect(nextFreeStart(booked, "2026-12-11", 2, "2026-12-06")).toBe("2026-12-15");
    expect(nextFreeStart(booked, "2026-12-15", 6, "2026-12-06")).toBe("2026-12-22");
    expect(nextFreeStart(booked, "2026-12-01", 1, "2026-12-06")).toBe("2026-12-06");
    expect(nextFreeStart([], "2026-12-08", 3, "2026-12-06")).toBe("2026-12-08");
  });

  it("builds Sunday-first month grids", () => {
    const weeks = monthGrid("2026-12-09");
    expect(weeks[0][0].ymd).toBe("2026-11-29");
    expect(weeks[0][2]).toEqual({ ymd: "2026-12-01", inMonth: true });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat().filter((c) => c.inMonth)).toHaveLength(31);
  });

  it("shifts months with clamping", () => {
    expect(shiftMonth("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftMonth("2026-12-09", 1)).toBe("2027-01-09");
    expect(shiftMonth("2026-03-15", -1)).toBe("2026-02-15");
  });
});

describe("date formatting", () => {
  it("shows the weekday and omits the year in the current year", () => {
    const year = new Date().getUTCFullYear();
    expect(formatDate(`${year}-12-09`)).toMatch(/^[A-Z][a-z]{2}, Dec 9$/);
    expect(formatDate(`${year + 1}-12-09`)).toMatch(/Dec 9, \d{4}$/);
    expect(formatRange(`${year}-12-05`, `${year}-12-10`)).toBe("Dec 5 → Dec 10");
  });

  it("counts days with an exclusive end", () => {
    expect(daysBetween("2026-12-09", "2026-12-12")).toBe(3);
  });
});

import { dayInfo, pickDay } from "./calendar";

describe("dayInfo / pickDay", () => {
  const rules = { booked, today: "2026-12-06", maxDays: 7 };
  const none = { start: "", end: "" };

  it("blocks past and booked days when choosing a pick-up day", () => {
    expect(dayInfo("2026-12-05", none, rules).reason).toBe("past");
    expect(dayInfo("2026-12-11", none, rules)).toMatchObject({ selectable: false, reason: "booked" });
    expect(dayInfo("2026-12-15", none, rules).selectable).toBe(true);
  });

  it("limits return days to ones that do not cross a booking or exceed the max length", () => {
    const sel = { start: "2026-12-07", end: "" };
    expect(dayInfo("2026-12-10", sel, rules)).toMatchObject({ selectable: true, returnOnly: true });
    expect(dayInfo("2026-12-11", sel, rules).selectable).toBe(false);
    expect(dayInfo("2026-12-16", sel, rules)).toMatchObject({ selectable: false, reason: "too_long" });
    expect(dayInfo("2026-12-16", { start: "2026-12-15", end: "" }, rules).selectable).toBe(true);
    expect(dayInfo("2026-12-17", { start: "2026-12-15", end: "" }, rules).selectable).toBe(true);
    expect(dayInfo("2026-12-21", { start: "2026-12-15", end: "" }, rules)).toMatchObject({ selectable: false, reason: "booked" });
  });

  it("first pick sets the start, a later day sets the end, anything else restarts", () => {
    expect(pickDay("2026-12-07", none)).toEqual({ start: "2026-12-07", end: "" });
    expect(pickDay("2026-12-09", { start: "2026-12-07", end: "" })).toEqual({ start: "2026-12-07", end: "2026-12-09" });
    expect(pickDay("2026-12-05", { start: "2026-12-07", end: "" })).toEqual({ start: "2026-12-05", end: "" });
    expect(pickDay("2026-12-08", { start: "2026-12-07", end: "2026-12-09" })).toEqual({ start: "2026-12-08", end: "" });
  });
});
