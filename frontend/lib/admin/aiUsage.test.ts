import { describe, expect, it } from "vitest";
import {
  lineNote,
  lineTitle,
  measureText,
  readView,
  resultOf,
  sameTextNote,
  shareText,
  stacks,
  stepWords,
  usageParts,
  viewHref,
  whyText,
  type LogLine,
  type UsageReport,
} from "./aiUsage";
import { axisTop, countText, dayHeading, deltaText, waitText } from "./figures";

const line = (over: Partial<LogLine> = {}): LogLine => ({
  id: 1,
  at: "2026-12-23T10:00:00Z",
  until: "2026-12-23T10:00:00Z",
  group: "assistant",
  name: "Assistant",
  label: "Answer in a conversation",
  slug: null,
  title: null,
  conversation: null,
  started_by: "owner",
  models: ["gemini-3.1-flash-lite"],
  requests: 1,
  failed: 0,
  sent: 100,
  back: 10,
  took_ms: 1000,
  repeats: false,
  slow: false,
  outcome: "ok",
  texts: 0,
  texts_of: 0,
  held: null,
  steps: null,
  ...over,
});

describe("the page's address", () => {
  it("survives a round trip with everything the log can be narrowed to", () => {
    const href = "/admin/analytics/ai?view=log&range=7d&who=itself&went=badly&features=search%2Cglossary&model=gemini-embedding-001&day=2026-12-22&q=raft";
    expect(viewHref(readView(new URL(href, "http://x").searchParams))).toBe(href);
  });

  it("leaves out what it does not know, and keeps a model that is not known apart from no model filter", () => {
    const view = readView(new URLSearchParams("view=nope&range=2y&who=bot&went=fine&day=yesterday&hour=soon"));
    expect(viewHref(view)).toBe("/admin/analytics/ai");
    expect(readView(new URLSearchParams("view=log&model=")).model).toBe("");
    expect(view.model).toBeNull();
  });

  it("drops the log's filters from the overview's address, but not the range and who", () => {
    expect(viewHref({ ...readView(new URLSearchParams("view=log&range=7d&who=owner&went=badly&q=raft")), view: "overview" })).toBe("/admin/analytics/ai?range=7d&who=owner");
  });
});

describe("figures", () => {
  it("rounds a count once nobody reads the digits, without a step such as 1000K", () => {
    expect([950, 9_999, 23_760, 999_499, 999_500, 21_900_000].map(countText)).toEqual(["950", "9,999", "24K", "999K", "1.0M", "22M"]);
  });

  it("gives a wait in the unit it is felt in", () => {
    expect([null, 380, 996, 2_400, 200_000].map(waitText)).toEqual(["–", "380 ms", "1.0 s", "2.4 s", "3 min"]);
  });

  it("compares only with something", () => {
    expect(deltaText(118, 100)).toBe("▲ 18%");
    expect(deltaText(50, 100)).toBe("▼ 50%");
    expect(deltaText(50, 0)).toBeNull();
    expect(deltaText(50, null)).toBeNull();
  });

  it("keeps a decimal for a small share only", () => {
    expect([shareText(46, 1000), shareText(5, 100), shareText(12, 100), shareText(0, 0)]).toEqual(["4.6%", "5%", "12%", "0%"]);
  });

  it("ends the axis on a round number the highest bar fits under", () => {
    expect([0, 7, 41, 100, 1_830_000].map(axisTop)).toEqual([1, 8, 50, 100, 2_000_000]);
  });
});

describe("the chart", () => {
  const cell = (step: number, group: string, sent: number, requests = 1) => ({ step, group, model: "m", who: "owner", requests, failed: 0, sent, back: 0, cost_micros: group === "wording" ? 900_000 : 100_000 });
  const row = (key: string, requests: number, tokens: number) => ({ key, name: key, requests, failed: 0, tokens, cost_micros: key === "wording" ? 900_000 : 100_000, wait_ms: null });
  const report = {
    steps: ["a", "b"],
    key: null,
    cells: [cell(0, "glossary", 5), cell(0, "wording", 7), cell(0, "assistant", 100), cell(1, "search", 20, 9)],
    rows: { feature: [row("glossary", 1, 5), row("wording", 1, 7), row("assistant", 1, 100), row("search", 9, 20)], model: [], who: [] },
  } as unknown as UsageReport;

  it("lists the most used first, by what is being measured", () => {
    expect(usageParts(report, "feature", "tokens").map((part) => part.key)).toEqual(["assistant", "search", "wording", "glossary"]);
    expect(usageParts(report, "feature", "requests")[0].key).toBe("search");
    const [dearest] = usageParts(report, "feature", "cost_micros");
    expect(dearest).toMatchObject({ key: "wording", steps: [900_000, 0] });
    expect(measureText("cost_micros", dearest.cost_micros)).toBe("90¢");
  });

  it("stacks each step in a fixed order, with the small ones as one segment", () => {
    expect(stacks(usageParts(report, "feature", "tokens"), 2)).toEqual([[{ color: "var(--vio)", value: 100 }, { color: "var(--dim)", value: 12 }], [{ color: "var(--fnc)", value: 20 }]]);
  });
});

describe("a line of the log", () => {
  it("names the post it was about in the words of what was done", () => {
    expect(lineTitle(line({ label: "Saved", title: "Raft, drawn" }))).toBe("Saved “Raft, drawn”");
    expect(lineTitle(line({ label: "Question from a reader", title: "Raft, drawn" }))).toBe("Question about “Raft, drawn”");
    expect(lineTitle(line({ label: "Rewrite", title: "Raft, drawn" }))).toBe("Rewrite in “Raft, drawn”");
    expect(lineTitle(line())).toBe("Answer in a conversation");
  });

  it("says how often a repeated thing ran, and how much of a longer one failed", () => {
    expect(lineNote(line({ repeats: true, requests: 14, until: "2026-12-23T10:40:00Z" }))).toBe("14 times in 40 min");
    expect(lineNote(line({ requests: 5, failed: 2 }))).toBe("2 of 5 requests failed");
    expect(lineNote(line())).toBe("1 request");
  });

  it("explains only what did not simply work", () => {
    expect(whyText(line())).toBeNull();
    expect(whyText(line({ requests: 3, failed: 1 }))).toMatch(/^1 of its 3 requests did not work at first/);
    expect(whyText(line({ outcome: "rate_limited" }))).toMatch(/^The model takes only so many requests a minute/);
    expect(resultOf(line({ slow: true })).word).toBe("Slow");
    expect(resultOf(line({ slow: true, outcome: "failed" })).word).toBe("Failed");
  });

  it("counts the same words sent again, and says nothing when each was new", () => {
    expect(sameTextNote(line({ texts: 3, texts_of: 14 }))).toBe("The text was new in 3 of the 14. The other 11 sent the same words again.");
    expect(sameTextNote(line({ texts: 2, texts_of: 2 }))).toBeNull();
  });

  it("puts a step in words without anything it was asked", () => {
    const step = { group: "assistant", outcome: "ok", took_ms: 1, tokens: 1, asked_for: null } as const;
    expect(stepWords(step)).toBe("Wrote the answer");
    expect(stepWords({ ...step, asked_for: ["docs.get", "docs.get"] })).toBe("Read a post");
    expect(stepWords({ ...step, asked_for: ["docs.search", "docs.get"] })).toMatch(/, then read a post$/);
    expect(stepWords({ ...step, outcome: "rate_limited" })).toBe("Too many in one minute");
    expect(stepWords({ ...step, group: "search" })).toBe("Compared meanings");
  });

  it("heads its day by how near it is", () => {
    const now = new Date(2026, 11, 23, 9);
    expect(dayHeading(new Date(2026, 11, 23, 1).toISOString(), now)).toBe("Today");
    expect(dayHeading(new Date(2026, 11, 22, 23).toISOString(), now)).toBe("Yesterday");
    expect(dayHeading(new Date(2026, 11, 20, 12).toISOString(), now)).toMatch(/20 Dec/);
  });
});
