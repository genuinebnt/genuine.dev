import { describe, expect, it } from "vitest";
import { actedText, bannerFor, DETECTOR_LABELS, detectorGroups, detectorLabel, factValue, insightsQuery, leadsHere, markedSteps, ringsOf, updatedAgo, type AgentInsight } from "./insights";

describe("detectorGroups", () => {
  it("has a group for every check the app names", () => {
    const groups = detectorGroups(Object.keys(DETECTOR_LABELS).map((id) => ({ id })));
    expect(groups.map((group) => group.title)).not.toContain("Other");
    expect(groups.flatMap((group) => group.checks)).toHaveLength(Object.keys(DETECTOR_LABELS).length);
  });

  it("still lists a check newer than the page", () => {
    expect(detectorGroups([{ id: "some_new_check" }])).toEqual([{ title: "Other", checks: [{ id: "some_new_check" }] }]);
  });
});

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

  it("rings every page a finding names, the worst severity winning, and skips findings with no ring fact", () => {
    const finding = (severity: AgentInsight["severity"], ring: string[] | null) =>
      ({ severity, facts: ring ? [{ name: "ring", value: ring, source: "" }] : [] }) as unknown as AgentInsight;
    const rings = ringsOf([finding("note", ["a", "b"]), finding("act", ["b"]), finding("warn", null)]);
    expect(rings.get("a")).toBe("var(--acc)");
    expect(rings.get("b")).toBe("var(--bad)");
    expect(rings.size).toBe(2);
  });

  it("drops a link to the page the card is on, and keeps one that picks something there", () => {
    expect(leadsHere("/admin", "/admin")).toBe(true);
    expect(leadsHere("/admin", "/writing")).toBe(false);
    expect(leadsHere("/admin/calendar?view=week", "/admin/calendar")).toBe(false);
  });

  it("shows a settings page only the finding about what that page controls", () => {
    const named = (detector: string) => ({ detector }) as AgentInsight;
    expect(bannerFor("backup", [named("disk_space"), named("restore_drill")])?.detector).toBe("restore_drill");
    expect(bannerFor("deploy", [named("backup_age")])).toBeNull();
    expect(bannerFor("appearance", [named("backup_age")])).toBeNull();
  });

  it("narrows the list to one subject only when a subject is given", () => {
    expect(insightsQuery("editor", { kind: "post", id: "raft" })).toBe("surface=editor&subject_kind=post&subject_id=raft");
    expect(insightsQuery("home")).toBe("surface=home");
  });
});
