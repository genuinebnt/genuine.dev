import { describe, expect, it } from "vitest";
import { briefFor, chipsFor, countFindings, evidenceLines, filterFindings, newSinceLastRun, NO_FILTER, parseCell, type ScreenFinding, type ScreensRun } from "./screens";

const finding = (patch: Partial<ScreenFinding> = {}): ScreenFinding => ({
  cause: "clipped-text:.pill",
  detector: "clipped-text",
  severity: "error",
  message: "Text is cut off in .k-topic-pill",
  selector: "div > .k-topic-pill",
  cells: ["Library · dark · 390", "Library · light · 390"],
  occurrences: 2,
  example: { evidence: { width: 112, text_width: 131, box: { x: 1 } } },
  status: "open",
  first_run: 3,
  last_run: 3,
  ...patch,
});

describe("parseCell", () => {
  it("splits screen, theme and width and tolerates a cell with only a screen", () => {
    expect(parseCell("Library · dark · 390")).toEqual({ screen: "Library", theme: "dark", width: 390 });
    expect(parseCell("styles")).toEqual({ screen: "styles", theme: null, width: null });
  });
});

describe("filterFindings", () => {
  const all = [finding(), finding({ cause: "b", severity: "warn", cells: ["Home · dark · 1440"] }), finding({ cause: "c", status: "fixed" })];

  it("shows open findings by default, serious ones only on request, and fixed ones on their own", () => {
    expect(filterFindings(all, NO_FILTER).map((f) => f.cause)).toEqual(["clipped-text:.pill", "b"]);
    expect(filterFindings(all, { ...NO_FILTER, view: "serious" }).map((f) => f.cause)).toEqual(["clipped-text:.pill"]);
    expect(filterFindings(all, { ...NO_FILTER, view: "fixed" }).map((f) => f.cause)).toEqual(["c"]);
    expect(filterFindings([...all, finding({ cause: "d", status: "not_a_bug" })], { ...NO_FILTER, view: "dismissed" }).map((f) => f.cause)).toEqual(["d"]);
  });

  it("keeps a finding when one place it showed matches every chosen size, theme and screen", () => {
    expect(filterFindings(all, { ...NO_FILTER, width: 1440 }).map((f) => f.cause)).toEqual(["b"]);
    expect(filterFindings(all, { ...NO_FILTER, width: 390, theme: "light" }).map((f) => f.cause)).toEqual(["clipped-text:.pill"]);
    expect(filterFindings(all, { ...NO_FILTER, width: 1440, theme: "light" })).toEqual([]);
  });
});

describe("run bookkeeping", () => {
  const run = { id: 3 } as ScreensRun;

  it("calls a finding new only when this run first found it and it is still open", () => {
    expect(newSinceLastRun([finding(), finding({ first_run: 2 }), finding({ status: "not_a_bug" })], run)).toHaveLength(1);
    expect(newSinceLastRun([finding()], null)).toEqual([]);
  });

  it("counts open, serious and fixed apart", () => {
    expect(countFindings([finding(), finding({ severity: "warn" }), finding({ status: "fixed" })])).toEqual({ open: 2, serious: 1, fixed: 1, dismissed: 0 });
  });

  it("offers the sizes and themes the findings carry, in order", () => {
    expect(chipsFor([finding(), finding({ cells: ["Home · dark · 1440", "Home · light · 768"] })])).toEqual({ widths: [390, 768, 1440], themes: ["dark", "light"] });
  });
});

describe("briefFor", () => {
  it("writes a screen brief that names the board, the evidence and the detector as the test", () => {
    const brief = briefFor(finding());
    expect(brief.kind).toBe("screen");
    expect(brief.board).toBe("docs/redesign/Library.dc.html");
    expect(brief.name).toBe("fix-clipped-text-library");
    expect(brief.contract).toContain("width: 112");
    expect(brief.tests[0]).toContain("clipped-text detector reports nothing");
  });

  it("leaves the board empty when the finding is on several screens, so the form asks for it", () => {
    expect(briefFor(finding({ cells: ["Home · dark · 390", "Library · dark · 390"] })).board).toBe("");
  });

  it("keeps the purpose within the validator's one sentence", () => {
    expect(briefFor(finding({ message: "x".repeat(400) })).purpose.length).toBeLessThanOrEqual(200);
  });
});

describe("evidenceLines", () => {
  it("lists measured values and skips nested objects", () => {
    expect(evidenceLines(finding())).toEqual(["width: 112", "text width: 131"]);
  });
});
