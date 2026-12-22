// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { drawCards, wordPlace } from "./cardDrawing";
import { readCards } from "./cardWords";

const GRID = readCards("grid", ":::grid\n:::gitem Mutex\nOne **lock**.\n:::\n:::gitem Sharded\n:::\n:::")!;
const item = (name: string, text: string) => `<div class="cov-item"><div class="cov-service">${name}</div><div class="cov-impl">${text}</div></div>`;
const drawnGrid = (...items: string[]) => `<div class="coverage-grid">${items.join("")}</div>`;

describe("drawCards", () => {
  it("puts each word in an element that can be typed in and says which it is", () => {
    const drawing = drawCards(drawnGrid(item("Mutex", "One\n<strong>lock</strong>."), item("Sharded", "")), GRID)!;
    expect(drawing.drawn).toEqual([["Mutex", "One <strong>lock</strong>."], ["Sharded", ""]]);
    const text = drawing.words[1][1];
    expect(wordPlace(text)).toEqual({ card: 1, index: 1 });
    expect(text.getAttribute("contenteditable")).toBe("plaintext-only");
    expect(text.getAttribute("aria-label")).toBe("Text, card 2");
  });

  it("keeps the same frame while only words change", () => {
    const before = drawCards(drawnGrid(item("Mutex", "One."), item("Sharded", "")), GRID)!;
    const after = drawCards(drawnGrid(item("Spin lock", "One <code>two</code>."), item("Sharded", "Three.")), GRID)!;
    expect(after.frame).toBe(before.frame);
  });

  it("gives up when a card is drawn that was not read, or a word is missing", () => {
    expect(drawCards(drawnGrid(item("Mutex", "One.")), GRID)).toBeNull();
    expect(drawCards(drawnGrid(item("Mutex", "One."), '<div class="cov-item"></div>'), GRID)).toBeNull();
  });

  it("makes a place for a text the drawing leaves out when it is empty", () => {
    const timeline = readCards("timeline", ":::timeline\n2024 Idea\n:::")!;
    const drawing = drawCards('<div class="timeline"><div class="tl-item"><div class="tl-body"><div class="tl-top"><span class="tl-title">Idea</span><span class="tl-year">2024</span></div></div></div></div>', timeline)!;
    expect(drawing.words[0][2].parentElement?.className).toBe("tl-desc");
  });

  it("reads a fact's value from what follows its label", () => {
    const pills = readCards("meta-pills", ":::meta-pills\nLanguage | Rust\n:::")!;
    const drawing = drawCards('<div class="meta-row"><span class="meta-pill"><strong>Language</strong> Rust</span></div>', pills)!;
    expect(drawing.drawn).toEqual([["Language", "Rust"]]);
  });

  it("puts a table's button under the table, not in it", () => {
    const matrix = readCards("matrix", ":::matrix\n| a |\n|---|\n| 1 |\n:::")!;
    const drawing = drawCards('<div class="comm-matrix-wrap"><table><thead><tr><th>a</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div>', matrix)!;
    expect(drawing.drawn).toEqual([["a"], ["1"]]);
    expect((drawing.nodes[1] as HTMLElement).textContent).toBe("+ Add a row");
  });
});
