import { describe, expect, it } from "vitest";
import { joinLocalInput, parseTime, shiftDate, shiftMonth, splitLocalInput, stepTime } from "./dateTime";

describe("parseTime", () => {
  it("pads and accepts a colon-less form", () => {
    expect(parseTime("9:5")).toBeNull();
    expect(parseTime("9:05")).toBe("09:05");
    expect(parseTime("930")).toBe("09:30");
  });
  it("rejects times that do not exist", () => {
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("12:60")).toBeNull();
  });
});

describe("stepTime", () => {
  it("wraps across midnight in both directions", () => {
    expect(stepTime("23:45", 30)).toBe("00:15");
    expect(stepTime("00:10", -30)).toBe("23:40");
  });
});

describe("shiftDate / shiftMonth", () => {
  it("crosses month and year ends", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("clamps to the length of the target month", () => {
    expect(shiftMonth("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftMonth("2026-12-15", 1)).toBe("2027-01-15");
  });
});

describe("local value", () => {
  it("gives a chosen date the default time", () => {
    expect(joinLocalInput("2026-11-02", "")).toBe("2026-11-02T09:00");
  });
  it("splits a value and ignores a malformed one", () => {
    expect(splitLocalInput("2026-11-02T14:30")).toEqual({ date: "2026-11-02", time: "14:30" });
    expect(splitLocalInput("nonsense")).toEqual({ date: "", time: "" });
  });
});
