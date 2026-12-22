import { describe, expect, it, vi } from "vitest";
import { fixable, parseSpec, writeDiagram } from "./diagramSpec";
import type { DiagramCompiled } from "./renderWasm";

const compiled = (messages: string[] = []): DiagramCompiled => ({
  compiled: { svg: "<svg/>", width: 100, height: 40, nodes: [], edges: [], problems: messages.map((message) => ({ severity: "warning" as const, message })) },
  block: ":::diagram\n<svg/>\n:::",
});

describe("parseSpec", () => {
  it("reads the object from a fenced answer, a sentence around it or bare JSON", () => {
    expect(parseSpec('```json\n{"nodes":[]}\n```')).toEqual({ nodes: [] });
    expect(parseSpec('Here you go: {"nodes":[{"id":"a"}]} Hope it helps.')).toEqual({ nodes: [{ id: "a" }] });
    expect(parseSpec('{"direction":"down"}')).toEqual({ direction: "down" });
  });
  it("gives nothing for text that holds no object", () => {
    expect(parseSpec("I cannot draw that.")).toBeNull();
    expect(parseSpec("[1, 2]")).toBeNull();
  });
});

describe("fixable", () => {
  it("leaves out a colour that is faint in a theme, which a second try cannot change", () => {
    expect(fixable([
      { severity: "warning", message: "the fnc outline is under 3:1 on the page in the theme \"nord-light\"" },
      { severity: "warning", message: "the edge a to c passes through the node b" },
    ])).toEqual(["the edge a to c passes through the node b"]);
  });
});

describe("writeDiagram", () => {
  it("sends what the renderer refused back to the model and keeps the corrected spec", async () => {
    const compileDiagram = vi.fn().mockReturnValueOnce({ error: ["the edge a to z names a node `z` that does not exist"] }).mockReturnValueOnce({ ok: compiled() });
    const ask = vi.fn().mockResolvedValueOnce('{"nodes":[{"id":"a","label":"A"}],"edges":[{"from":"a","to":"z"}]}').mockResolvedValueOnce('{"nodes":[{"id":"a","label":"A"}]}');
    const written = await writeDiagram(ask, { compileDiagram }, "text", "Figure");
    expect(written).toMatchObject({ ok: true, tries: 2 });
    expect(ask.mock.calls[1][0]).toContain("names a node `z` that does not exist");
    expect(ask.mock.calls[1][0]).toContain('"to":"z"');
  });

  it("stops after two corrections and keeps the best drawing it had", async () => {
    const compileDiagram = vi.fn().mockReturnValue({ ok: compiled(["the edge a to c passes through the node b"]) });
    const ask = vi.fn().mockResolvedValue('{"nodes":[]}');
    const written = await writeDiagram(ask, { compileDiagram }, "text", "");
    expect(ask).toHaveBeenCalledTimes(3);
    expect(written).toMatchObject({ ok: true, tries: 3 });
  });

  it("asks for a title when neither the drawing nor its figure has words for a reader who cannot see it", async () => {
    const compileDiagram = vi.fn().mockReturnValue({ ok: compiled() });
    const ask = vi.fn().mockResolvedValueOnce('{"nodes":[{"id":"a","label":"A"}]}').mockResolvedValueOnce('{"title":"One node","nodes":[{"id":"a","label":"A"}]}');
    const written = await writeDiagram(ask, { compileDiagram }, "text", "");
    expect(written).toMatchObject({ ok: true, tries: 2 });
    expect(ask.mock.calls[1][0]).toContain("has no title");
  });

  it("reports the problems when no answer ever compiled", async () => {
    const ask = vi.fn().mockResolvedValue("no idea");
    const written = await writeDiagram(ask, { compileDiagram: vi.fn() }, "text", "");
    expect(written).toEqual({ ok: false, problems: ["the answer was not a JSON object"], tries: 3 });
  });

  it("stops asking once the card is closed", async () => {
    const ask = vi.fn().mockResolvedValue('{"nodes":[]}');
    const compileDiagram = vi.fn().mockReturnValue({ error: ["there are no nodes"] });
    let closed = false;
    ask.mockImplementationOnce(async () => {
      closed = true;
      return '{"nodes":[]}';
    });
    const written = await writeDiagram(ask, { compileDiagram }, "text", "", () => closed);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(written).toMatchObject({ ok: false });
  });
});
