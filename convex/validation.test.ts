import { describe, expect, it } from "vitest";
import {
  dateToDays,
  isOverdue,
  isValidDateString,
  loanDisplayState,
  rangesOverlap,
  todayUtc,
  validateMessage,
  validateRequestDates,
  validateToolFields,
} from "./lib/validation";

const TODAY = "2026-06-10";
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { data?: { code?: string } }).data?.code;
  }
  return undefined;
};

describe("date validation", () => {
  it("accepts real dates and rejects bad format / non-calendar dates", () => {
    expect(isValidDateString("2026-02-28")).toBe(true);
    expect(isValidDateString("2028-02-29")).toBe(true);
    expect(isValidDateString("2026-02-29")).toBe(false);
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("2026-6-1")).toBe(false);
    expect(isValidDateString("06/10/2026")).toBe(false);
    expect(isValidDateString("")).toBe(false);
  });
  it("todayUtc uses UTC", () => {
    expect(todayUtc(Date.UTC(2026, 5, 10, 23, 59, 59))).toBe("2026-06-10");
    expect(todayUtc(Date.UTC(2026, 5, 11, 0, 0, 0))).toBe("2026-06-11");
  });
  it("valid range passes; start == today allowed; exactly 60 days allowed", () => {
    expect(code(() => validateRequestDates("2026-06-10", "2026-06-11", TODAY))).toBeUndefined();
    expect(code(() => validateRequestDates("2026-06-10", "2026-08-09", TODAY))).toBeUndefined();
  });
  it("rejects non-calendar, bad format, start>=end, past start, >60 days with VALIDATION", () => {
    expect(code(() => validateRequestDates("2026-02-30", "2026-03-05", TODAY))).toBe("VALIDATION");
    expect(code(() => validateRequestDates("2026/07/01", "2026-07-05", TODAY))).toBe("VALIDATION");
    expect(code(() => validateRequestDates("2026-07-05", "2026-07-05", TODAY))).toBe("VALIDATION");
    expect(code(() => validateRequestDates("2026-07-06", "2026-07-05", TODAY))).toBe("VALIDATION");
    expect(code(() => validateRequestDates("2026-06-09", "2026-06-12", TODAY))).toBe("VALIDATION");
    expect(code(() => validateRequestDates("2026-06-10", "2026-08-10", TODAY))).toBe("VALIDATION");
  });
  it("dateToDays differences", () => {
    expect(dateToDays("2026-03-01") - dateToDays("2026-02-28")).toBe(1);
  });
});

describe("overlap", () => {
  const r = (startDate: string, endDate: string) => ({ startDate, endDate });
  it("overlapping ranges conflict", () => {
    expect(rangesOverlap(r("2026-07-01", "2026-07-05"), r("2026-07-04", "2026-07-08"))).toBe(true);
    expect(rangesOverlap(r("2026-07-01", "2026-07-10"), r("2026-07-03", "2026-07-04"))).toBe(true);
    expect(rangesOverlap(r("2026-07-01", "2026-07-05"), r("2026-07-01", "2026-07-05"))).toBe(true);
  });
  it("adjacent ranges do not conflict (end exclusive), both directions", () => {
    expect(rangesOverlap(r("2026-07-01", "2026-07-05"), r("2026-07-05", "2026-07-08"))).toBe(false);
    expect(rangesOverlap(r("2026-07-05", "2026-07-08"), r("2026-07-01", "2026-07-05"))).toBe(false);
  });
  it("disjoint ranges do not conflict", () => {
    expect(rangesOverlap(r("2026-07-01", "2026-07-03"), r("2026-07-10", "2026-07-12"))).toBe(false);
  });
});

describe("loan state and string limits", () => {
  const loan = { status: "active", startDate: "2026-06-05", endDate: "2026-06-10" };
  it("overdue only when active and endDate < today", () => {
    expect(isOverdue(loan, "2026-06-10")).toBe(false);
    expect(isOverdue(loan, "2026-06-11")).toBe(true);
    expect(isOverdue({ ...loan, status: "returned" }, "2026-06-11")).toBe(false);
  });
  it("display states", () => {
    expect(loanDisplayState(loan, "2026-06-04")).toBe("upcoming");
    expect(loanDisplayState(loan, "2026-06-05")).toBe("in_progress");
    expect(loanDisplayState(loan, "2026-06-10")).toBe("in_progress");
    expect(loanDisplayState(loan, "2026-06-11")).toBe("overdue");
    expect(loanDisplayState({ ...loan, status: "returned" }, "2026-06-11")).toBe("returned");
  });
  it("string limits", () => {
    expect(code(() => validateToolFields({ name: "a" }))).toBe("VALIDATION");
    expect(code(() => validateToolFields({ name: "x".repeat(101) }))).toBe("VALIDATION");
    expect(code(() => validateToolFields({ description: "x".repeat(1001) }))).toBe("VALIDATION");
    expect(validateToolFields({ name: "  Drill  " }).name).toBe("Drill");
    expect(code(() => validateMessage("x".repeat(501)))).toBe("VALIDATION");
    expect(validateMessage("   ")).toBeUndefined();
  });
});
