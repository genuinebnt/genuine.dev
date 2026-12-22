import { describe, expect, it } from "vitest";
import { makeSeriesPrompt, planSections } from "./notificationPlan";

const PLAN = `Two series fit.

---

### Series 1: Storage *from the ground up*

1. How a B-tree survives a crash

#### Gaps

- A write-ahead log

---

### Series 2: Networking

1. QUIC

### Cadence

One a week.`;

describe("planSections", () => {
  it("cuts after each series and keeps what follows apart", () => {
    const sections = planSections(PLAN);
    expect(sections.map((section) => section.series)).toEqual([null, "Storage from the ground up", "Networking", null]);
    expect(sections[1].text).toContain("A write-ahead log");
    expect(sections[1].text.endsWith("---")).toBe(false);
    expect(sections[3].text).toContain("One a week.");
  });

  it("leaves an answer that lays out no series in one piece", () => {
    const answer = "### Series worth keeping\n\n```md\n### Series 1: in code\n```\n\nDone.";
    expect(planSections(answer)).toEqual([{ text: answer, series: null }]);
  });
});

describe("makeSeriesPrompt", () => {
  it("names the series and quotes only its part of the plan", () => {
    const prompt = makeSeriesPrompt(planSections(PLAN)[2], false);
    expect(prompt).toContain('Make the series "Networking"');
    expect(prompt).toContain("1. QUIC");
    expect(prompt).not.toContain("B-tree");
    expect(makeSeriesPrompt(planSections(PLAN)[2], true)).not.toContain("1. QUIC");
  });
});
