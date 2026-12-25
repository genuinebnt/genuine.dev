import { describe, expect, it, vi } from "vitest";
import { compileSpec, fixable } from "./diagramSpec";
import type { DiagramCompiled } from "./renderWasm";

const compiled = (messages: string[] = []): DiagramCompiled => ({
  compiled: { svg: "<svg/>", width: 100, height: 40, nodes: [], edges: [], problems: messages.map((message) => ({ severity: "warning" as const, message })) },
  block: ':::flow "One node"\na: A\n:::',
});

describe("fixable", () => {
  it("leaves out a colour that is faint in a theme, which a second try cannot change", () => {
    expect(fixable([
      { severity: "warning", message: "the fnc outline is under 3:1 on the page in the theme \"nord-light\"" },
      { severity: "warning", message: "the edge a to c passes through the node b" },
    ])).toEqual(["the edge a to c passes through the node b"]);
  });
});

describe("compileSpec", () => {
  it("is not finished without a title for a reader who cannot see the drawing", () => {
    const compileDiagram = vi.fn().mockReturnValue({ ok: compiled() });
    expect(compileSpec({ compileDiagram }, { nodes: [] }).problems).toEqual([expect.stringContaining("no title")]);
    expect(compileSpec({ compileDiagram }, { title: "One node", nodes: [] }).problems).toEqual([]);
  });
});
