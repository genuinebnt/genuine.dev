import { describe, expect, it } from "vitest";
import { dayBarHeight, formatUptime, shortDuration, siteState, type StatusHistory } from "./siteStatus";

const now = Date.parse("2026-11-02T12:00:00Z");
const history = (latest_probe: StatusHistory["latest_probe"]): StatusHistory => ({
  uptime_30: null, uptime_90: null, latest_probe, days: [], deploys: [], incidents: [],
});

describe("siteState", () => {
  it("is operational when the newest check passed a moment ago", () => {
    expect(siteState(history({ at: "2026-11-02T11:59:30Z", ok: true, latency_ms: 40 }), now)).toBe("operational");
  });
  it("is down when the newest check failed", () => {
    expect(siteState(history({ at: "2026-11-02T11:59:30Z", ok: false, latency_ms: null }), now)).toBe("down");
  });
  it("does not claim the site is up when checks stopped arriving", () => {
    expect(siteState(history({ at: "2026-11-02T11:00:00Z", ok: true, latency_ms: 40 }), now)).toBe("stale");
  });
  it("is unchecked before any check exists, and stale when checks of another day are all there is", () => {
    expect(siteState(history(null), now)).toBe("unchecked");
    expect(siteState({ ...history(null), days: [{ day: "2026-11-01", uptime: 100 }] }, now)).toBe("stale");
  });
});

describe("formatUptime", () => {
  it("never rounds a failing stretch up to 100%", () => {
    expect(formatUptime(99.999)).toBe("99.99%");
  });
  it("shows a clean 100%", () => {
    expect(formatUptime(100)).toBe("100%");
  });
});

describe("shortDuration", () => {
  it("switches to minutes after a minute", () => {
    expect(shortDuration(48)).toBe("48 s");
    expect(shortDuration(91)).toBe("1 m 31 s");
  });
});

describe("dayBarHeight", () => {
  it("draws a day with a short failure visibly shorter than a clean one", () => {
    expect(dayBarHeight(100)).toBe(100);
    expect(dayBarHeight(99)).toBeLessThan(100);
  });
  it("keeps a wholly failed day visible", () => {
    expect(dayBarHeight(0)).toBe(12);
  });
});
