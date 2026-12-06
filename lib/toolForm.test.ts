import { describe, expect, it } from "vitest";
import { checkToolFields, fieldForServerMessage } from "./toolForm";

describe("tool form checks", () => {
  it("flags a missing, too short and too long name and an over-long description", () => {
    expect(checkToolFields({ name: "  ", description: "" }).name).toMatch(/Give your tool a name/);
    expect(checkToolFields({ name: "A", description: "" }).name).toMatch(/2-100/);
    expect(checkToolFields({ name: "x".repeat(101), description: "" }).name).toBeDefined();
    expect(checkToolFields({ name: "Drill", description: "x".repeat(1001) }).description).toBeDefined();
    expect(checkToolFields({ name: "Drill", description: "ok" })).toEqual({});
  });

  it("routes server messages to fields", () => {
    expect(fieldForServerMessage("Name must be 2-100 characters.")).toBe("name");
    expect(fieldForServerMessage("Description must be at most 1000 characters.")).toBe("description");
    expect(fieldForServerMessage("Photo must be a JPEG, PNG or WebP image.")).toBe("photo");
    expect(fieldForServerMessage("You do not own this tool.")).toBeNull();
  });
});
