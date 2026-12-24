import { describe, expect, it } from "vitest";
import { onTop, outermost, quietOnes } from "./blocks";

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

describe("what lies on a stack of blocks", () => {
  const card = (name: string, left: number, top: number) => ({ name, left, top, width: 100, height: 50 });
  const worn = (...cards: ReturnType<typeof card>[]) => onTop(cards, (place) => place).map(({ name }) => name);

  it("is on its first card only", () => {
    expect(worn(card("first", 0, 0), card("second", 0, 60), card("third", 0, 120))).toEqual(["first"]);
  });
  it("is on every card of a row, and not on the row under it", () => {
    expect(worn(card("left", 0, 0), card("right", 110, 0), card("under left", 0, 60), card("under right", 110, 60))).toEqual(["left", "right"]);
  });
  it("is on both of two blocks written one after the other", () => {
    expect(worn(card("callout", 0, 0), card("code", 0, 68))).toEqual(["callout", "code"]);
  });
});

it("nothing stands on a block less than a screen under one where something does", () => {
  expect(quietOnes([100, 100, 700, 1100, 1300, 2500])).toEqual([false, true, true, false, true, false]);
});
