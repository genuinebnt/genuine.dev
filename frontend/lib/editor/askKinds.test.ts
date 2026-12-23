// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { lineSuggestions, tappableParts } from "./askKinds";

/** What the renderer writes for each block, less what no part is read from. */
const drawn = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
};
const found = (directive: string, html: string, source: string) => tappableParts(directive, drawn(html), source).map(({ name, line }) => [name, line]);

const CHART = ':::chart "Worst 1%" µs\nlock | 8 threads | 32 threads\nRwLock | 38 | 71\n\nMutex | 104 | 410\n:::';
const bar = (series: string, value: number) => `<span class="chart-bar"><span class="chart-said">${series}: </span><b>${value}</b></span>`;
const group = (label: string, bars: string) => `<li class="chart-group"><span class="chart-label">${label}</span>${bars}</li>`;

describe("the parts of a block that can be tapped", () => {
  it("are a chart's bars, on the line of their row", () => {
    const html = group("RwLock", bar("8 threads", 38) + bar("32 threads", 71)) + group("Mutex", bar("8 threads", 104) + bar("32 threads", 410));
    expect(found("chart", html, CHART)).toEqual([["RwLock, 8 threads", 3], ["RwLock, 32 threads", 3], ["Mutex, 8 threads", 5], ["Mutex, 32 threads", 5]]);
  });
  it("are a whole row of a chart with one series, whose label is then a target too", () => {
    const parts = tappableParts("chart", drawn(group("Mutex", bar("time", 9))), ':::chart "x"\nlock | time\nMutex | 9\n:::');
    expect(parts.map(({ name, elements }) => [name, elements[0].className])).toEqual([["Mutex", "chart-group"]]);
  });
  it("keep their ids when the block is put in another order", () => {
    const ids = (order: string[]) => tappableParts("chart", drawn(order.map((label) => group(label, bar("time", 9))).join("")), `:::chart "x"\nlock | time\n${order.map((label) => `${label} | 9`).join("\n")}\n:::`).map(({ id }) => id);
    expect(ids(["B", "A"]).sort()).toEqual(ids(["A", "B"]).sort());
  });
  it("are told apart when two have the same name", () => {
    const parts = tappableParts("timeline", drawn('<div class="tl-item"><b class="tl-title">Fix</b></div><div class="tl-item"><b class="tl-title">Fix</b></div>'), ":::timeline\n2026 Fix — a.\n2025 Fix — b.\n:::");
    expect(new Set(parts.map(({ id }) => id)).size).toBe(2);
  });
  it("are a struct's fields and the gaps after them", () => {
    const html = '<div class="mem-block"><span class="mem-cell" data-at="urgent · byte 0"></span><span class="mem-cell mem-pad"></span><span class="mem-cell" data-at="id · byte 8"></span><span class="mem-cell" data-at="id · byte 16"></span></div>';
    const parts = tappableParts("memory", drawn(html), ":::memory\nstruct Job repr=C\n  urgent: bool\n  id: u128\n:::");
    expect(parts.map(({ name, line, elements }) => [name, line, elements.length])).toEqual([["urgent", 3, 1], ["the gap after urgent", 3, 1], ["id", 4, 2]]);
  });
  it("are sliders and results, each on the line that makes it, whatever is written between", () => {
    const html = '<div class="ex-row"><span class="ex-label">replicas</span></div><div class="ex-row"><span class="ex-label">write to</span></div><p class="ex-show"><span>copies</span><b>6</b></p><p class="ex-say">Seen</p>';
    const source = ':::explore "Quorum"\nN = slider 1..7 start 5 "replicas"\nM = N * 2\nW = slider 1..N start 3 "write to"\nshow "copies" = W + 3\nsay W > 2 ? "Seen" : "Missed"\n:::';
    expect(found("explore", html, source)).toEqual([["replicas", 2], ["write to", 4], ["copies", 5], ["the verdict", 6]]);
  });
  it("are what a Mermaid diagram says, on the line that says it, and never the group inside a box", () => {
    const html = '<svg><g class="node"><g class="label"><text>Client app</text></g></g><g class="edgeLabel"></g><g class="edgeLabel"><text>asks</text></g><text class="messageText">nowhere</text></svg>';
    expect(found("mermaid", html, ":::mermaid\ngraph LR\n  A[Client<br/>app] -->|asks| B[Gateway]\n:::")).toEqual([["Client app", 3], ["asks", 3]]);
  });
  it("are a table's cells by row and column, past its rule", () => {
    const html = "<table><tr><th>From</th><th>Notes</th></tr><tr><td>api</td><td></td></tr></table>";
    expect(found("matrix", html, ":::matrix\n| From | Notes |\n|---|---|\n| api | |\n:::")).toEqual([["From", 2], ["Notes", 2], ["api", 4], ["api, Notes", 4]]);
  });
  it("are the steps of instructions, and not the lists inside them", () => {
    const html = '<div class="steps-wrap"><ol><li><h4>Install</h4><div class="step-b"><ol><li>one</li></ol></div></li><li><h4>Run</h4></li></ol></div>';
    expect(found("steps", html, ':::steps\n:::step "Install"\n1. one\n:::\n:::step "Run"\n:::\n:::')).toEqual([["Install", 2], ["Run", 5]]);
  });
  it("are tabs and the cards in them", () => {
    const html = '<button class="tab">Push</button><div class="concept-card"><div class="concept-name">On write</div></div>';
    expect(found("tabs", html, ':::tabs\n:::tab "Push"\n:::concept micro "On write"\nA copy.\n:::\n:::\n:::')).toEqual([["Push", 2], ["On write", 3]]);
  });
});

describe("what is worth asking", () => {
  const asks = (directive: string, source: string, around = "") => lineSuggestions(directive, source, around, null).map(({ ask }) => ask);
  it("is the number the text has and the chart does not", () => {
    expect(asks("chart", CHART, "A mutex waits 410 µs and a sharded counter 19 µs, on 8 ms ticks.")).toContain("Add the 19 µs from the text");
    expect(asks("chart", CHART, "A mutex waits 410 µs.").join()).not.toContain("from the text");
  });
  it("leaves out what the block already has", () => {
    expect(asks("chart", ':::chart "x" µs lower\na | b\nx | 3\ny | 2\nz | 1\n:::')).toEqual(["Make it clearer", "What does it show?"]);
    expect(asks("memory", ":::memory\nstruct A\n  a: u8\ncompare repr=Rust\n:::")).toEqual(["Make it clearer", "Why are bytes wasted?"]);
    expect(asks("matrix", ":::matrix\n| a | b |\n|---|---|\n| c | |\n:::")[1]).toBe("Fill the empty cells from the text");
  });
});
