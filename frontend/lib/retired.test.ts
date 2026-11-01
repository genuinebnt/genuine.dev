import { describe, expect, it } from "vitest";
import { retiredOnLabel } from "./retired";

describe("retiredOnLabel", () => {
  const today = new Date("2026-11-01T12:00:00Z");

  it("leaves the year off for this year", () => {
    expect(retiredOnLabel("2026-09-28", today)).toBe("Sep 28");
  });

  it("adds the year for an earlier one", () => {
    expect(retiredOnLabel("2025-01-05", today)).toBe("Jan 5, 2025");
  });
});
