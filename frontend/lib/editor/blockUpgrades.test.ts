import { describe, expect, it } from "vitest";
import { MAKE_BLOCK_OPTIONS } from "./compose";
import { blockUpgrades, upgradeInstruction } from "./blockUpgrades";
import { h, p, testDoc, text } from "./testing";

const say = (value: string) => p(text(value));
const code = (language: string) => ({ type: "codeBlock", attrs: { language }, content: [text("x")] });
const kinds = (doc: ReturnType<typeof testDoc>) => blockUpgrades(doc).map((offer) => offer.directive);

describe("blockUpgrades", () => {
  it("offers steps for three paragraphs that count through a procedure, and not for two", () => {
    expect(kinds(testDoc([say("First, open the file."), say("Then read it."), say("Finally, close it.")]))).toEqual(["steps"]);
    expect(kinds(testDoc([say("First, open the file."), say("Then read it.")]))).toEqual([]);
  });

  it("offers steps for a numbered list with more in an item than its line, and not for a plain one", () => {
    const item = (...content: object[]) => ({ type: "listItem", content });
    const list = (...items: object[]) => ({ type: "orderedList", content: items });
    expect(kinds(testDoc([list(item(say("Open it"), code("sh")), item(say("Close it")))]))).toEqual(["steps"]);
    expect(kinds(testDoc([list(item(say("Open it")), item(say("Close it")))]))).toEqual([]);
  });

  it("offers tabs for code blocks in two languages side by side, not for two of one language", () => {
    expect(kinds(testDoc([code("rust"), code("python")]))).toEqual(["tabs"]);
    expect(kinds(testDoc([code("rust"), code("rust")]))).toEqual([]);
  });

  it("offers a table for a paragraph that keeps contrasting two things", () => {
    expect(kinds(testDoc([say("Mutexes block, whereas channels move data; compared with locks they are slower.")]))).toEqual(["matrix"]);
    expect(kinds(testDoc([say("Use a mutex, not a channel, whereas you can.")]))).toEqual([]);
  });

  it("offers to fold two question headings and their answers together", () => {
    const doc = testDoc([h(2, "Why tags?"), say("They tell addresses apart."), h(2, "Which bits?"), say("The high ones."), h(2, "Summary")]);
    const [offer] = blockUpgrades(doc);
    expect(offer.directive).toBe("accordion");
    expect(doc.textBetween(offer.from, offer.to, " ")).not.toContain("Summary");
  });

  it("offers a callout for a labelled warning and an aside for a short definition", () => {
    expect(kinds(testDoc([say("Warning: this frees the node twice."), say("A tagged pointer is a pointer with spare bits.")]))).toEqual(["callout", "aside"]);
  });

  it("offers at most three, and never one the author turned down", () => {
    const warnings = testDoc(["one", "two", "three", "four"].map((word) => say(`Warning: ${word}.`)));
    const offered = blockUpgrades(warnings);
    expect(offered).toHaveLength(3);
    const left = blockUpgrades(warnings, new Set([offered[0].key]));
    expect(left.map((offer) => offer.key)).not.toContain(offered[0].key);
    expect(left).toHaveLength(3);
  });

  it("asks for a block the site has, leaving room to say the text is better as it is", () => {
    for (const directive of ["steps", "tabs", "matrix", "accordion", "callout", "aside"] as const) {
      expect(MAKE_BLOCK_OPTIONS.some((option) => option.directive === directive), directive).toBe(true);
      expect(upgradeInstruction(directive)).toContain("answer with the text unchanged");
    }
  });
});
