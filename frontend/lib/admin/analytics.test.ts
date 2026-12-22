import { describe, expect, it } from "vitest";
import {
  areaPath,
  stepAgo,
  changeText,
  compactNumber,
  durationText,
  formatBytes,
  heatLevel,
  linePath,
  pointsText,
  postSlug,
  shortDuration,
  slotText,
  rangeSince,
} from "./analytics";
import { postPath } from "../cmsPages";

describe("compactNumber", () => {
  it("keeps small counts whole and shortens large ones", () => {
    expect(compactNumber(812)).toBe("812");
    expect(compactNumber(21_480)).toBe("21.5k");
    expect(compactNumber(184_302)).toBe("184k");
    expect(compactNumber(2_140)).toBe("2.1k");
    expect(compactNumber(3_000)).toBe("3k");
    expect(compactNumber(1_250_000)).toBe("1.3M");
  });
});

describe("changeText", () => {
  it("says nothing without a previous period to compare with", () => {
    expect(changeText(10, null)).toBeNull();
    expect(changeText(10, 0)).toBeNull();
  });

  it("points the arrow the way the figure moved", () => {
    expect(changeText(118, 100)).toBe("▲ 18% vs previous");
    expect(changeText(80, 100)).toBe("▼ 20% vs previous");
  });
});

describe("pointsText", () => {
  it("compares shares in points", () => {
    expect(pointsText(46, 49)).toBe("▼ 3 pts");
    expect(pointsText(null, 49)).toBeNull();
  });
});

describe("formatBytes", () => {
  it("picks the largest unit that keeps the number readable", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(41 * 1024 * 1024)).toBe("41 MB");
    expect(formatBytes(2.9 * 1024 ** 3)).toBe("2.9 GB");
  });
});

describe("shortDuration", () => {
  it("rounds down to the largest unit", () => {
    const now = new Date("2026-11-01T12:00:00Z");
    expect(shortDuration(new Date("2026-11-01T11:48:00Z"), now)).toBe("12 min");
    expect(shortDuration(new Date("2026-10-30T09:00:00Z"), now)).toBe("2 d");
  });
});

describe("slotText", () => {
  it("names a two-hour slot, wrapping past midnight", () => {
    expect(slotText([1, 9])).toBe("Tue 09:00–11:00");
    expect(slotText([6, 23])).toBe("Sun 23:00–01:00");
  });
});

describe("linePath", () => {
  it("spreads points across the width and puts the peak near the top", () => {
    expect(linePath([0, 10], 100, 24, 10)).toBe("M0.0 24.0 L100.0 4.0");
  });

  it("breaks the line where a value is missing", () => {
    expect(linePath([1, null, 1], 100, 10, 1)).toBe("M0.0 4.0 M100.0 4.0");
  });
});

describe("heatLevel", () => {
  it("shades relative to the busiest cell and leaves empty cells blank", () => {
    expect(heatLevel(50, 100)).toBe(48);
    expect(heatLevel(100, 100)).toBe(95);
    expect(heatLevel(0, 0)).toBe(0);
  });
});

describe("postSlug", () => {
  it("reads the slug of a post path and nothing else", () => {
    expect(postSlug(postPath("rust-ownership"))).toBe("rust-ownership");
    expect(postSlug("/posts/rust-ownership")).toBe("rust-ownership");
    expect(postSlug("/writing")).toBeNull();
    expect(postSlug("/posts/a/b")).toBeNull();
  });
});

describe("durationText", () => {
  it("shows seconds under a minute and minutes with the remainder above", () => {
    expect(durationText(40)).toBe("40s");
    expect(durationText(95)).toBe("1m 35s");
    expect(durationText(180)).toBe("3m");
  });
});

describe("rangeSince", () => {
  const now = new Date(2026, 11, 21, 14, 30);

  it("reaches back to the start of the chosen day, counted in whole days", () => {
    expect(rangeSince("2026-12-10", now)).toBe("12d");
    expect(rangeSince("2026-12-20", now)).toBe("2d");
  });

  it("has no window for today, the future, nonsense, or further back than the server keeps", () => {
    expect(rangeSince("2026-12-21", now)).toBeNull();
    expect(rangeSince("2027-01-02", now)).toBeNull();
    expect(rangeSince("soon", now)).toBeNull();
    expect(rangeSince("2024-01-01", now)).toBeNull();
  });
});

describe("areaPath", () => {
  it("closes each run of values on its own, so a gap stays empty", () => {
    expect(areaPath([5, 5, null, 5, 5], 40, 10, 5)).toBe("M0.0 4.0 L10.0 4.0 L10.0 10 L0.0 10 Z M30.0 4.0 L40.0 4.0 L40.0 10 L30.0 10 Z");
  });

  it("draws nothing for a lone value or none", () => {
    expect(areaPath([null, 5, null], 40, 10, 5)).toBe("");
    expect(areaPath([], 40, 10, 5)).toBe("");
  });
});

describe("stepAgo", () => {
  it("counts back from the newest step in the range's own steps", () => {
    expect(stepAgo("1h", 59, 60)).toBe("now");
    expect(stepAgo("1h", 36, 60)).toBe("23 min ago");
    expect(stepAgo("6h", 27, 60)).toBe("3 h 12 min ago");
    expect(stepAgo("6h", 49, 60)).toBe("1 h ago");
  });
});
