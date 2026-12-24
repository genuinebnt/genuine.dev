import { describe, expect, it } from "vitest";
import { cleanRows, extractSvg, withCleanedSvg, drawingFacts, readDescription } from "./svgClean";
import type { SvgCleaned } from "./renderWasm";

const MARKDOWN = ':::svg "Flow"\n<svg viewBox="0 0 10 10"><g/></svg>\n:::';

describe("extractSvg", () => {
  it("finds the drawing inside a directive and swaps only it", () => {
    const found = extractSvg(MARKDOWN);
    expect(found?.svg).toBe('<svg viewBox="0 0 10 10"><g/></svg>');
    expect(withCleanedSvg(MARKDOWN, found!, "<svg/>")).toBe(':::svg "Flow"\n<svg/>\n:::');
  });

  it("leaves the layout for a phone where it is", () => {
    const both = ':::diagram\n<svg><g/></svg>\n<svg data-for="phone"><g/></svg>\n:::';
    const found = extractSvg(both);
    expect(found?.svg).toBe("<svg><g/></svg>");
    expect(withCleanedSvg(both, found!, "<svg/>")).toBe(':::diagram\n<svg/>\n<svg data-for="phone"><g/></svg>\n:::');
  });

  it("finds nothing in a block with no SVG", () => {
    expect(extractSvg("```rust\nlet x = 1;\n```")).toBeNull();
    expect(extractSvg("<svg never closed")).toBeNull();
  });
});

describe("cleanRows", () => {
  const base: SvgCleaned = { svg: "", bytes_before: 41_000, bytes_after: 6_000, removed: [{ what: "editor metadata", count: 3 }], colours: [{ from: "#e79e6b", to: "var(--acc)", count: 7 }], kept_colours: ["#00ffff"], ids: [{ from: "Rectangle_1", to: "node-api" }], targets: [], warnings: [], animations: 2, title: null, desc: null, proposed_title: "Diagram of API and Queue" };

  it("reports each kind of change once, and what still needs a decision as a warning", () => {
    const rows = cleanRows(base);
    expect(rows.map((row) => row.id)).toEqual(["cleaned", "colours", "kept-colours", "ids", "title", "motion"]);
    expect(rows[0].detail).toBe("3 editor metadata · 40 KB to 5.9 KB");
    expect(rows.find((row) => row.id === "title")?.detail).toBe("proposed: “Diagram of API and Queue”");
    expect(rows.filter((row) => row.tone === "warn").map((row) => row.id)).toEqual(["kept-colours", "title", "motion"]);
  });

  it("has no title row once the drawing carries one", () => {
    expect(cleanRows({ ...base, title: "A flow" }).some((row) => row.id === "title")).toBe(false);
  });
});

describe("describing a drawing", () => {
  it("sends only the words drawn and the parts, each word once", () => {
    const svg = '<svg><g id="node-api"><path d="M0 0"/><text x="1"><tspan>API</tspan></text></g><text>API</text><text>Log</text></svg>';
    expect(drawingFacts(svg, [{ id: "node-api" }])).toBe("Words: API, Log\nParts: node-api");
  });

  it("reads the words from an answer that talks around its JSON, and refuses half an answer", () => {
    expect(readDescription('Sure: {"title": " Write path ", "desc": "The API appends to the log."} ')).toEqual({ title: "Write path", desc: "The API appends to the log." });
    expect(readDescription('{"title": "Write path"}')).toBeNull();
    expect(readDescription("no json here")).toBeNull();
  });
});
