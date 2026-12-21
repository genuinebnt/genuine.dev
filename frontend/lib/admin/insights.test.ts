import { describe, expect, it } from "vitest";
import { actedText, detectorLabel, factValue, markedSteps, updatedAgo, type AgentInsight } from "./insights";

describe("insight display helpers", () => {
  it("labels a known detector and spells out an unknown one", () => {
    expect(detectorLabel("backup_age")).toBe("Backup");
    expect(detectorLabel("some_new_check")).toBe("some new check");
  });

  it("shows numbers with separators and lists joined", () => {
    expect(factValue(1820)).toBe("1,820");
    expect(factValue(["a", 2])).toBe("a, 2");
    expect(factValue("3.10")).toBe("3.10");
  });

  it("says how old the list is in the largest whole unit", () => {
    expect(updatedAgo(1_000, 20_000)).toBe("just now");
    expect(updatedAgo(0, 6 * 60_000 + 5)).toBe("6 min ago");
    expect(updatedAgo(0, 125 * 60_000)).toBe("2 h ago");
  });

  it("says how often a check's cards were acted on", () => {
    expect(actedText({ shown: 0, acted: 0 })).toBe("Not shown yet");
    expect(actedText({ shown: 4, acted: 3 })).toBe("Acted on 3 of 4");
  });

  it("marks the chart step of each insight that names a day, and ignores the rest", () => {
    const named = (kind: string, id: string) => ({ subject: { kind, id } }) as AgentInsight;
    const days = ["2026-12-16T00:00:00Z", "2026-12-17T00:00:00Z", "2026-12-18T00:00:00Z"];
    expect(markedSteps([named("day", "2026-12-18"), named("post", "raft"), named("day", "2026-11-01")], days)).toEqual([2]);
  });
});
