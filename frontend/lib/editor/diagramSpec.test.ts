import { describe, expect, it, vi } from "vitest";
import { compileSpec, fixable, readPhoto } from "./diagramSpec";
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

describe("readPhoto", () => {
  const SPEC = '{"title":"One node","nodes":[{"id":"a","label":"A"}],"edges":[],"unsure":["A",""]}';

  it("draws what is in the photo and says which labels were hard to read", async () => {
    const read = await readPhoto(vi.fn().mockResolvedValue(SPEC), { compileDiagram: () => ({ ok: compiled() }) }, "");
    expect(read).toMatchObject({ kind: "drawn", unsure: ["A"] });
  });

  it("sends what the renderer refused back with the answer it refused", async () => {
    const compileDiagram = vi.fn().mockReturnValueOnce({ error: ["the edge a to z names a node `z` that does not exist"] }).mockReturnValue({ ok: compiled() });
    const ask = vi.fn().mockResolvedValueOnce(SPEC.replace('"edges":[]', '"edges":[{"from":"a","to":"z"}]')).mockResolvedValueOnce(SPEC);
    expect(await readPhoto(ask, { compileDiagram }, "")).toMatchObject({ kind: "drawn" });
    expect(ask.mock.calls[1][0]).toContain("names a node `z` that does not exist");
    expect(ask.mock.calls[1][0]).toContain('"to":"z"');
  });

  it("does not make boxes out of a photo that has none", async () => {
    const ask = vi.fn().mockResolvedValue('{"not":"a cat on a keyboard"}');
    expect(await readPhoto(ask, { compileDiagram: vi.fn() }, "")).toEqual({ kind: "other", what: "a cat on a keyboard" });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("keeps the instruction within what the server takes, whatever went wrong", async () => {
    const ask = vi.fn().mockResolvedValue(`{"nodes": "${"x".repeat(9_000)}"}`);
    await readPhoto(ask, { compileDiagram: () => ({ error: Array.from({ length: 40 }, () => "a problem that takes a whole line to describe") }) }, "");
    for (const [instruction] of ask.mock.calls) expect(instruction.length).toBeLessThanOrEqual(4_000);
  });
});
