import { describe, expect, it, vi } from "vitest";
import { cssTranslation, targetIds, writeChoreography } from "./choreography";
import type { ChoreoCompiled } from "./renderWasm";

const SVG = '<svg><g id="node-a"/><g id="node-b"/><path id="edge-a-b"/><circle id="part-1"/><title id="svg-title"/></svg>';
const compiled: ChoreoCompiled = { block: ":::diagram-sequence\n:::", frames: [], timeline: [], total_ms: 0, css: "", warnings: [] };

describe("targetIds", () => {
  it("lists the parts a step can name and leaves out the title and marker ids", () => {
    expect(targetIds(SVG)).toEqual(["node-a", "node-b", "edge-a-b", "part-1"]);
  });
});

describe("cssTranslation", () => {
  it("turns translations into CSS and gives up on anything else", () => {
    expect(cssTranslation(null)).toBe("");
    expect(cssTranslation("translate(150 0)")).toBe(" translate(150px, 0px)");
    expect(cssTranslation("translate(10,20) translate(5)")).toBe(" translate(10px, 20px) translate(5px, 0px)");
    expect(cssTranslation("rotate(45)")).toBeNull();
  });
});

describe("writeChoreography", () => {
  it("tells the model the ids it may use and what the renderer refused, then keeps the corrected steps", async () => {
    const compileChoreography = vi.fn().mockReturnValueOnce({ error: ["step 1 names `node-z`, which is not in the drawing"] }).mockReturnValueOnce({ ok: compiled });
    const ask = vi.fn().mockResolvedValueOnce('{"steps":[{"do":"show","targets":["node-z"]}]}').mockResolvedValueOnce('{"steps":[{"do":"show","targets":["node-a"]}]}');
    const written = await writeChoreography(ask, { compileChoreography }, SVG, "text");
    expect(written).toMatchObject({ ok: true, tries: 2 });
    expect(ask.mock.calls[0][0]).toContain("node-a, node-b, edge-a-b, part-1");
    expect(ask.mock.calls[1][0]).toContain("`node-z`, which is not in the drawing");
  });

  it("gives up with the last problems after two corrections", async () => {
    const compileChoreography = vi.fn().mockReturnValue({ error: ["there are no steps"] });
    const ask = vi.fn().mockResolvedValue('{"steps":[]}');
    expect(await writeChoreography(ask, { compileChoreography }, SVG, "text")).toEqual({ ok: false, problems: ["there are no steps"], tries: 3 });
    expect(ask).toHaveBeenCalledTimes(3);
  });
});
