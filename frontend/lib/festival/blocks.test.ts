import { describe, expect, it } from "vitest";
import { outermost } from "./blocks";

type Box = { name: string; framed?: boolean; closed?: boolean; children: Box[] };
const box = (name: string, options: Partial<Box> = {}): Box => ({ name, children: [], ...options });
const found = (...children: Box[]) => outermost(box("article", { children }), ({ framed }) => framed === true, ({ closed }) => !closed).map(({ name }) => name);

describe("the framed blocks of an article", () => {
  it("are found inside what only holds them, in reading order", () => {
    expect(found(box("callout", { framed: true }), box("grid", { children: [box("first", { framed: true }), box("second", { framed: true })] }))).toEqual(["callout", "first", "second"]);
  });
  it("leave out what is framed inside another", () => {
    expect(found(box("details", { framed: true, children: [box("code", { framed: true })] }))).toEqual(["details"]);
  });
  it("leave out frames in a drawing or a line of words", () => {
    expect(found(box("svg", { closed: true, children: [box("shape", { framed: true })] }))).toEqual([]);
  });
});
