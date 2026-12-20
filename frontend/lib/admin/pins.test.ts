import { describe, expect, it } from "vitest";
import { pinMeta, type Pin } from "./pins";

const pin = (over: Partial<Pin>): Pin => ({ id: "1", kind: "broken_links", title: "Broken links", tone: "bad", refresh: "hourly", value: 3, note: null, ran_at: null, ...over });

describe("pinMeta", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");

  it("says how long ago a card on a schedule was counted", () => {
    expect(pinMeta(pin({ ran_at: "2026-12-20T10:00:00Z" }), now)).toBe("ran 2 h ago");
  });

  it("says a card on a schedule that was never counted has not been", () => {
    expect(pinMeta(pin({}), now)).toBe("not counted yet");
  });

  it("puts the trend before live", () => {
    expect(pinMeta(pin({ refresh: "live", note: "▲ 12%" }), now)).toBe("▲ 12% · live");
    expect(pinMeta(pin({ refresh: "live" }), now)).toBe("live");
  });
});
