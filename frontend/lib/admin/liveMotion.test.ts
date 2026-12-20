import { describe, expect, it } from "vitest";
import { blendSeries, crossedUp, currentHeatCell, gaugeLevel, isBusy, resample, riseText } from "./liveMotion";

describe("blendSeries", () => {
  it("starts at the old line and ends at the new one", () => {
    expect(blendSeries([0, 10], [0, 10, 20], 0)).toEqual([0, 5, 10]);
    expect(blendSeries([0, 10], [0, 10, 20], 1)).toEqual([0, 10, 20]);
  });

  it("morphs a longer line into a shorter one by resampling it", () => {
    expect(resample([0, 2, 4, 6], 2)).toEqual([0, 6]);
  });
});

describe("gauges", () => {
  it("turns red at the limit and flashes only when a reading gets worse", () => {
    expect(gaugeLevel(48)).toBe("ok");
    expect(gaugeLevel(86)).toBe("bad");
    expect(crossedUp("ok", "bad")).toBe(true);
    expect(crossedUp("bad", "ok")).toBe(false);
    expect(crossedUp(null, "bad")).toBe(false);
  });
});

describe("live state", () => {
  it("is busy for a minute after the last event", () => {
    expect(isBusy(1_000, 30_000)).toBe(true);
    expect(isBusy(1_000, 70_000)).toBe(false);
    expect(isBusy(null, 70_000)).toBe(false);
  });

  it("finds the heatmap cell for a Sunday evening with Monday as the first row", () => {
    expect(currentHeatCell(new Date(2026, 11, 20, 18, 30))).toEqual({ day: 6, hour: 18 });
  });

  it("only writes a plus for a rise", () => {
    expect(riseText(1284, 1287)).toBe("+3");
    expect(riseText(5, 4)).toBeNull();
  });
});
