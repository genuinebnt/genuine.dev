import { describe, expect, it } from "vitest";
import { addCard, moveCard, placeInMarkdown, readCards, removeCard, tidyCard, writeWord, type Cards } from "./cardWords";
import registry from "./directives.generated.json";

const GRID = ":::grid\n:::gitem Mutex\nOne lock.\n:::\n:::gitem Sharded\nEight rings,\none lock each.\n:::\n:::";
const cards = (name: string, source: string): Cards => readCards(name, source)!;
const words = (name: string, source: string) => cards(name, source).cards.map((card) => card.words.map(({ text }) => text));
const example = (name: string) => registry.directives.find((entry) => entry.name === name)!.example;

describe("the words of a block made of cards", () => {
  it.each([
    ["grid", GRID, [["Mutex", "One lock."], ["Sharded", "Eight rings, one lock each."]]],
    ["signals", example("signals"), [["Decision", "Why it was made."]]],
    ["accordion", example("accordion"), [["Decision", "The reasoning."]]],
    ["cards", example("cards"), [["service-name", "owns: responsibility", "A sentence describing the service.", "pattern"]]],
    ["stack", ":::stack\naxum | HTTP API\ntokio\n:::", [["axum", "HTTP API"], ["tokio", ""]]],
    ["meta-pills", example("meta-pills"), [["Language", "Rust"], ["Status", "shipping"]]],
    ["icon-cards", example("icon-cards"), [["Safe by default", "Nothing publishes without the owner."], ["Fast", "Rendering is native."]]],
    ["timeline", ":::timeline\n2026 Milestone — what - happened.\n2025 | Earlier | Before. | home\n2024 Bare title\n:::", [["2026", "Milestone", "what - happened."], ["2025", "Earlier", "Before."], ["2024", "Bare title", ""]]],
    ["matrix", example("matrix"), [["From → To", "Protocol", "Notes"], ["a → b", "gRPC", "note"]]],
  ])("are found in a %s", (name, source, found) => {
    expect(words(name, source)).toEqual(found);
  });

  it("are a step's title, and its text when that is one paragraph of words", () => {
    const source = ':::steps\n:::step "Install"\nGet the\n`cli`.\n:::\n:::step "Run"\nFirst:\n\n```sh\n:::\ngo\n```\n\n:::callout tip "T"\nx\n:::\n:::\n:::step "Check"\n:::\n:::';
    expect(words("steps", source)).toEqual([["Install", "Get the `cli`."], ["Run"], ["Check", ""]]);
    expect(writeWord(cards("steps", source), 1, 0, 'Run "it"')).toBe(source.replace('"Run"', "\"Run 'it'\""));
    expect(writeWord(cards("steps", source), 2, 1, "Look at it.")).toBe(source.replace('"Check"\n', '"Check"\nLook at it.\n'));
    expect(words("steps", addCard(cards("steps", source))).at(-1)).toEqual(["New step", ""]);
  });

  it("change one card and leave the others as written", () => {
    expect(writeWord(cards("grid", GRID), 0, 0, "Spin lock ")).toBe(GRID.replace("Mutex", "Spin lock"));
    expect(writeWord(cards("grid", GRID), 0, 1, "")).toBe(GRID.replace("One lock.\n", ""));
  });

  it.each([
    ["grid", GRID, 0, 1, "::: is a fence", "::: is a fence"],
    ["grid", GRID, 0, 1, "```code", "`code"],
    ["cards", example("cards"), 0, 0, 'the "fast" one', "the 'fast' one"],
    ["cards", example("cards"), 0, 2, "- not a tag", "not a tag"],
    ["stack", example("stack"), 0, 0, "a | b", "a / b"],
    ["matrix", example("matrix"), 1, 1, "a | b", "a | b"],
    ["timeline", example("timeline"), 0, 0, "Spring 2026", "Spring 2026"],
    ["icon-cards", example("icon-cards"), 1, 1, "", ""],
  ])("hold in a %s what would otherwise be read as its syntax", (name, source, card, index, typed, kept) => {
    const after = words(name, writeWord(cards(name, source), card, index, typed)!);
    const before = words(name, source);
    before[card][index] = kept;
    expect(after).toEqual(before);
  });

  it("are never empty where the card would not be drawn without them", () => {
    expect(writeWord(cards("timeline", example("timeline")), 0, 1, " ")).toBeNull();
  });

  it("keep a line that has lost all its words", () => {
    const empty = writeWord(cards("stack", ":::stack\naxum\n:::"), 0, 0, "")!;
    expect(words("stack", empty)).toEqual([["", ""]]);
  });

  it("lose a tag that was emptied once its card is left", () => {
    const emptied = writeWord(cards("cards", example("cards")), 0, 3, "")!;
    expect(words("cards", emptied)[0]).toHaveLength(4);
    expect(words("cards", tidyCard(cards("cards", emptied), 0)!)[0]).toHaveLength(3);
    expect(tidyCard(cards("cards", example("cards")), 0)).toBeNull();
  });
});

describe("the cards of a block", () => {
  it.each(["grid", "signals", "accordion", "cards", "stack", "meta-pills", "icon-cards", "timeline", "matrix"])("are added, moved and removed in a %s", (name) => {
    const source = example(name);
    const added = addCard(cards(name, source));
    const last = words(name, added).length - 1;
    expect(last).toBe(words(name, source).length);
    expect(removeCard(cards(name, added), last)).toBe(source);
    const moved = moveCard(cards(name, added), last, last - 1);
    expect(words(name, moved)[last - 1]).toEqual(words(name, added)[last]);
    expect(moveCard(cards(name, moved), last - 1, last)).toBe(added);
  });

  it("are left alone when the block is not written plainly", () => {
    expect(readCards("grid", ":::grid\nloose text\n:::gitem A\n:::\n:::")).toBeNull();
    expect(readCards("grid", ":::grid\n:::gitem A\n:::callout\nIn it\n:::\n:::\n:::")).toBeNull();
    expect(readCards("grid", ":::grid\n:::gitem Never closed\n:::")).toBeNull();
    expect(readCards("cards", ':::cards\n:::card "No colour"\n:::\n:::')).toBeNull();
    expect(readCards("matrix", ":::matrix\n| a | b |\n|---|---|\n| 1 |\n:::")).toBeNull();
    expect(readCards("mermaid", ":::mermaid\ngraph TD\n:::")).toBeNull();
  });
});

describe("placeInMarkdown", () => {
  it("skips the signs that are not drawn", () => {
    expect(placeInMarkdown("a **bold** word", "a bold word", 4)).toBe("a **bo".length);
    expect(placeInMarkdown("plain", "plain", 5)).toBe(5);
  });
});
