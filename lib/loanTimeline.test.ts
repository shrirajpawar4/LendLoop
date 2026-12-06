import { describe, expect, it } from "vitest";
import { buildTimeline, statusSummary } from "./loanTimeline";

const base = { startDate: "2099-12-09", endDate: "2099-12-12", createdAt: 1_700_000_000_000, requestedAt: 1_699_000_000_000 };
const states = (t: ReturnType<typeof buildTimeline>) => t.map((s) => s.state);

describe("loan timeline", () => {
  it("upcoming: pick up is the current step", () => {
    const t = buildTimeline({ ...base, displayState: "upcoming" }, "2099-12-01");
    expect(states(t)).toEqual(["done", "done", "current", "todo", "todo"]);
  });

  it("in progress: return by is current", () => {
    const t = buildTimeline({ ...base, displayState: "in_progress" }, "2099-12-10");
    expect(states(t)).toEqual(["done", "done", "done", "current", "todo"]);
  });

  it("overdue: return by is an alert", () => {
    const t = buildTimeline({ ...base, displayState: "overdue" }, "2099-12-14");
    expect(states(t)).toEqual(["done", "done", "done", "alert", "todo"]);
  });

  it("returned: everything is done and has a returned date", () => {
    const t = buildTimeline({ ...base, displayState: "returned", returnedAt: 1_700_500_000_000 }, "2099-12-14");
    expect(states(t)).toEqual(["done", "done", "done", "done", "done"]);
    expect(t[4].when).not.toBeNull();
  });

  it("tolerates a missing request time", () => {
    expect(buildTimeline({ ...base, requestedAt: null, displayState: "upcoming" }, "2099-12-01")[0].when).toBeNull();
  });

  it("summarises the state", () => {
    expect(statusSummary("overdue", base)).toMatch(/Was due back/);
    expect(statusSummary("returned", base)).toMatch(/Returned/);
  });
});
