import { describe, expect, it } from "vitest";
import { requestGroup, requestPill } from "./requestGroups";

describe("request grouping", () => {
  it("buckets requests", () => {
    expect(requestGroup("pending", undefined)).toBe("waiting");
    expect(requestGroup("approved", "upcoming")).toBe("active");
    expect(requestGroup("approved", "overdue")).toBe("active");
    expect(requestGroup("approved", undefined)).toBe("active");
    expect(requestGroup("approved", "returned")).toBe("past");
    expect(requestGroup("declined", undefined)).toBe("past");
    expect(requestGroup("cancelled", undefined)).toBe("past");
  });

  it("shows a single status pill", () => {
    expect(requestPill("approved", "in_progress")).toBe("in_progress");
    expect(requestPill("approved", undefined)).toBe("approved");
    expect(requestPill("pending", undefined)).toBe("pending");
  });
});
