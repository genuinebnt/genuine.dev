import { describe, expect, it } from "vitest";
import { costText, sourceOf, stepAnchor, stepFromFragment, stepTitle, type TraceStep } from "./traceBlock";

const hash = "9f3c1e8ab2d4f06715c3a9e8d7b6a5f4e3d2c1b0a9f8e7d6c5b4a39281706f5e";

describe("the trace block", () => {
  it("colours a step by where its words came from", () => {
    const steps: TraceStep[] = [
      { kind: "asked", text: "Q" },
      { kind: "model", text: "A", calls: [], tokens: 1, cost_micros: 0, at_ms: 0 },
      { kind: "tool", tool: "site.search", ok: true, source: "outside", at_ms: 0 },
    ];
    expect(steps.map(sourceOf)).toEqual(["owner", "model", "outside"]);
  });

  it("names a step by what it did and says when a tool failed", () => {
    expect(stepTitle({ kind: "tool", tool: "site.search", ok: false, source: "model", at_ms: 0 })).toBe("site.search failed");
    expect(stepTitle({ kind: "model", text: "", calls: ["site.search", "docs.outline"], tokens: 0, cost_micros: 0, at_ms: 0 })).toBe("Model step · asked for site.search, docs.outline");
    expect(stepTitle({ kind: "model", text: "Done", calls: [], tokens: 0, cost_micros: 0, at_ms: 0 })).toBe("Model step · answered");
  });

  it("writes a cost small enough to matter without rounding it to nothing", () => {
    expect(costText(0)).toBe("$0");
    expect(costText(50)).toBe("<$0.0001");
    expect(costText(900)).toBe("$0.0009");
    expect(costText(4_000)).toBe("$0.004");
    expect(costText(1_250_000)).toBe("$1.25");
  });

  it("opens a step from a link only for its own run and only within range", () => {
    expect(stepAnchor(hash, 3)).toBe("trace-9f3c1e8a-3");
    expect(stepFromFragment("#trace-9f3c1e8a-3", hash, 6)).toBe(3);
    expect(stepFromFragment("#trace-9f3c1e8a-7", hash, 6)).toBeNull();
    expect(stepFromFragment("#trace-deadbeef-3", hash, 6)).toBeNull();
    expect(stepFromFragment("#intro", hash, 6)).toBeNull();
  });
});
