import { describe, expect, it } from "vitest";
import { timeOfDay, untilNextHour } from "./timeOfDay";

const over = (light: boolean) => Array.from({ length: 24 }, (_, hour) => timeOfDay(hour, light)).filter((part, hour, all) => part !== all[hour - 1]);

describe("the sky by the reader's clock", () => {
  it("is always daytime in the light theme", () => {
    expect(over(true)).toEqual(["morning", "day", "evening"]);
  });

  it("is always night in the dark theme, with a dawn and a dusk", () => {
    expect(over(false)).toEqual(["small hours", "dawn", "night", "dusk", "night"]);
  });

  it("changes on the hour", () => {
    expect(untilNextHour(new Date(2026, 11, 23, 15, 59, 58, 500))).toBe(1500);
    expect(untilNextHour(new Date(2026, 11, 23, 16))).toBe(3_600_000);
  });
});
