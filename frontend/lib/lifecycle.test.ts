import { describe, expect, it } from "vitest";
import { isoFromLocalInput, lifecycleRequest, localInputFromIso, parseDocStatus } from "./lifecycle";

describe("lifecycleRequest", () => {
  it("sends the schedule time only for a scheduled save", () => {
    expect(lifecycleRequest("scheduled", "2026-11-03T09:00")).toEqual({
      status: "scheduled",
      scheduled_at: new Date("2026-11-03T09:00").toISOString(),
    });
    expect(lifecycleRequest("draft", "2026-11-03T09:00")).toEqual({ status: "draft", scheduled_at: null });
    expect(lifecycleRequest("published", "2026-11-03T09:00")).toEqual({ status: "published", scheduled_at: null });
  });
});

describe("local inputs", () => {
  it("round-trips a stored time through the datetime-local value", () => {
    const iso = new Date("2026-11-12T10:00").toISOString();
    expect(isoFromLocalInput(localInputFromIso(iso))).toBe(iso);
  });

  it("treats empty or invalid values as no time", () => {
    expect(localInputFromIso(null)).toBe("");
    expect(localInputFromIso("not-a-date")).toBe("");
    expect(isoFromLocalInput("")).toBeNull();
  });
});

it("falls back to draft for an unknown status", () => {
  expect(parseDocStatus("archived")).toBe("draft");
  expect(parseDocStatus("scheduled")).toBe("scheduled");
});
