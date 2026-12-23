import { describe, expect, it } from "vitest";
import type { Festival } from "../festivals";
import { untilOccasion } from "./occasion";

const until = (festival: Festival, ...days: string[]) => days.map((day) => untilOccasion(festival, Date.parse(day) / 86_400_000));

describe("the days until a festival", () => {
  it("are counted to its own day, and not after it", () => {
    expect(until("christmas", "2026-12-01", "2026-12-24", "2026-12-25", "2026-12-26")).toEqual(["24 days to Christmas", "1 day to Christmas", "Christmas", null]);
  });

  it("run over the end of the year", () => {
    expect(until("new_year", "2026-12-30", "2027-01-01", "2027-01-02")).toEqual(["2 days to New Year", "New Year", null]);
  });

  it("follow Easter from year to year", () => {
    expect(until("easter", "2026-04-03", "2027-03-28")).toEqual(["2 days to Easter", "Easter"]);
  });

  it("are not counted in a season", () => {
    expect(until("winter", "2027-01-10")).toEqual([null]);
  });
});
