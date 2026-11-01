import { describe, expect, it } from "vitest";
import { compactCount, currentLink, goalHeading, nextSlotLabel, type ReviewLink } from "./authorTools";

const link = (token: string, state: ReviewLink["state"]): ReviewLink => ({
  token,
  state,
  access: "comment",
  expires_at: "2026-11-08T00:00:00Z",
  created_at: "2026-11-01T00:00:00Z",
  comments: 0,
  unresolved: 0,
});

describe("currentLink", () => {
  it("shows the newest open link and skips closed ones", () => {
    expect(currentLink([link("a", "revoked"), link("b", "open"), link("c", "open")])?.token).toBe("b");
    expect(currentLink([link("a", "expired")])).toBeNull();
  });
});

describe("compactCount", () => {
  it("keeps one decimal under a hundred thousand", () => {
    expect(compactCount(980)).toBe("980");
    expect(compactCount(9812)).toBe("9.8k");
    expect(compactCount(10_000)).toBe("10k");
    expect(compactCount(123_456)).toBe("123k");
  });
});

describe("goalHeading", () => {
  it("spells small goals out and keeps the singular right", () => {
    expect(goalHeading(2)).toBe("Two posts a month, kept honest.");
    expect(goalHeading(1)).toBe("One post a month, kept honest.");
    expect(goalHeading(12)).toBe("12 posts a month, kept honest.");
  });
});

describe("nextSlotLabel", () => {
  const wednesday = new Date("2026-11-04T09:00:00Z");
  it("names the weekday, or today", () => {
    expect(nextSlotLabel({ date: "2026-11-10", hour: 9 }, wednesday)).toBe("next slot Tue");
    expect(nextSlotLabel({ date: "2026-11-04", hour: 9 }, wednesday)).toBe("next slot today");
    expect(nextSlotLabel(null, wednesday)).toBeNull();
  });
});
