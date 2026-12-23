import { describe, expect, it } from "vitest";
import { changedPart, diagramHint, hasFigure, invalidReason, layoutReport, remember, reportLine, visualCandidates, withoutRemembered } from "./visual";

const SECTION = "Mutex guards one value. RwLock allows many readers.";

describe("invalidReason", () => {
  it("accepts plain Markdown and directives the catalogue has, children included", () => {
    expect(invalidReason("- a\n- b")).toBeNull();
    expect(invalidReason(':::cards\n:::card blue "Mutex" "owns: one value"\nGuards it.\n:::\n:::')).toBeNull();
    expect(invalidReason(':::tabs\n:::tab "A"\n:::concept rust "X"\nbody\n:::\n:::\n:::')).toBeNull();
  });

  it("rejects a directive the site does not have", () => {
    expect(invalidReason(':::tip-box tip "x"\ny\n:::')).toBe(":::tip-box is not a block this site has");
  });

  it("rejects a page-only directive in a post", () => {
    expect(invalidReason(":::now-chips\nrust\n:::")).toContain("one page of the site");
  });

  it("rejects an invented card colour and an invented callout tone, but not a callout with a bare title", () => {
    expect(invalidReason(':::cards\n:::card chartreuse "A" "b"\nx\n:::\n:::')).toBe("`chartreuse` is not a colour the site has");
    expect(invalidReason(':::callout critical "Heads up"\nx\n:::')).toBe("`critical` is not a tone the site has");
    expect(invalidReason(":::callout Gotcha\nx\n:::")).toBeNull();
  });

  it("does not read a directive inside a code fence", () => {
    expect(invalidReason("```md\n:::nope\n```")).toBeNull();
  });

  it("rejects an empty answer", () => {
    expect(invalidReason("  ")).toBe("it is empty");
  });
});

describe("layoutReport", () => {
  it("says every word is kept when the layout only rearranges them", () => {
    const report = layoutReport(SECTION, { markdown: "- Mutex guards one value.\n- RwLock allows many readers." }, []);
    expect(report.kept).toBe(1);
    expect(report.ok).toBe(true);
    expect(reportLine(report)).toBe("Words kept: 100% · accessibility and motion audit passed");
  });

  it("counts a dropped sentence against the words kept and still lists it", () => {
    const report = layoutReport(SECTION, { markdown: "- Mutex guards one value." }, []);
    expect(report.meaning.dropped).toEqual(["RwLock allows many readers."]);
    expect(report.kept).toBe(0.5);
  });

  it("holds a layout back for an image without alt text it added, and for an invented directive", () => {
    const added = { line: 3, rule: "image-alt" as const, severity: "warn" as const, title: "An image has no alt text", detail: "", nested: false };
    expect(layoutReport(SECTION, { markdown: `${SECTION}\n\n![](/u/a.png)` }, [added]).ok).toBe(false);
    expect(layoutReport(SECTION, { markdown: ":::nope\nx\n:::" }, []).invalid).toContain("not a block");
  });
});

describe("visualCandidates", () => {
  it("flags a list of three or more label-and-text pairs, and not a list of bare words", () => {
    const pairs = visualCandidates(["- Mutex: one value\n- RwLock: many readers\n- Atomic: one word"]);
    expect(pairs).toEqual([{ index: 0, markdown: "- Mutex: one value\n- RwLock: many readers\n- Atomic: one word", reason: "a list of 3 pairs" }]);
    expect(visualCandidates(["- one\n- two\n- three"])).toEqual([]);
  });

  it("flags a paragraph of steps and a paragraph comparing figures", () => {
    const steps = "First the client sends a request. Then the gateway checks it. Finally the worker runs it.";
    const compare = "A mutex took 40 ns whereas an atomic took 5 ns.";
    expect(visualCandidates([steps, compare]).map((c) => c.reason)).toEqual(["steps written as a paragraph", "a comparison of figures"]);
  });

  it("leaves headings, code, directives and tables alone", () => {
    expect(visualCandidates(["# First then next finally", "```rust\nfirst then next finally\n```", ":::callout\nfirst then next finally\n:::", "| a | b |\n|---|---|\n| 1 | 2 |"])).toEqual([]);
  });

  it("asks about at most eight blocks", () => {
    const pairs = "- a: 1\n- b: 2\n- c: 3";
    expect(visualCandidates(Array.from({ length: 12 }, () => pairs))).toHaveLength(8);
  });
});

describe("diagramHint", () => {
  const flowing = `The client sends a request to the gateway. The gateway calls the worker, and the worker sends a response between the queue and the server. ${"More words about it. ".repeat(30)}`;

  it("points at a long section about parts talking when the post has no figure", () => {
    expect(diagramHint([{ heading: "The request path", markdown: flowing }], false)?.heading).toBe("The request path");
  });

  it("says nothing when the post already has a figure or the section is short", () => {
    expect(diagramHint([{ heading: "x", markdown: flowing }], true)).toBeNull();
    expect(diagramHint([{ heading: "x", markdown: "The client sends a request." }], false)).toBeNull();
  });
});

describe("hasFigure", () => {
  it("counts the boxes and arrows the assistant draws as a diagram the post has", () => {
    expect(hasFigure('Text.\n\n:::flow "The request path"\nclient -> gateway\n:::')).toBe(true);
    expect(hasFigure("Text about a flow.")).toBe(false);
  });
});

describe("the blocks the author said never to suggest", () => {
  const blocks = ["- Mutex: guards one value\n- RwLock: many readers\n- Atomic: one word", "First open it, then read it, next close it, finally log it."];

  it("leaves a remembered block out of the next pass and keeps the rest", () => {
    const found = visualCandidates(blocks);
    expect(found).toHaveLength(2);
    expect(withoutRemembered(found, remember([], blocks[0])).map((candidate) => candidate.index)).toEqual([1]);
  });

  it("forgets the oldest block once the list is full, and never repeats one", () => {
    let list: string[] = [];
    for (let n = 0; n < 120; n += 1) list = remember(list, `block ${n}`);
    expect(list).toHaveLength(100);
    expect(list[0]).toBe("block 20");
    expect(remember(list, "block 50").filter((entry) => entry === "block 50")).toHaveLength(1);
  });
});

describe("changedPart", () => {
  const original = "## Lock options\n\nRust shares state.\n\n- Mutex: one value\n- RwLock: many readers";

  it("drops the heading and opening paragraph the layout keeps and shows the rest", () => {
    const layout = "## Lock options\n\nRust shares state.\n\n:::matrix\n| Lock | Use |\n|---|---|\n:::";
    expect(changedPart(original, layout)).toBe(":::matrix\n| Lock | Use |\n|---|---|\n:::");
  });

  it("keeps everything when the layout starts differently, and never returns nothing", () => {
    expect(changedPart(original, "# New\n\nBody")).toBe("# New\n\nBody");
    expect(changedPart("Same.", "Same.")).toBe("Same.");
  });
});
