import { describe, expect, it } from "vitest";
import { flaggedBlocks, parsePassAnswer, passMaterial } from "./flaggedPass";
import { h, p, testDoc, text } from "./testing";

const doc = testDoc([h(2, "Queue"), p(text("CAS fails if another thread won.")), p(text("Fine as it is.")), p(text("We leverage it. It is robust."))]);
// Paragraph contents start after the heading (1 + 5 + 1 = 7 characters in), then each paragraph adds its size.
const first = 1 + "Queue".length + 1 + 1;

describe("flaggedBlocks", () => {
  it("groups problems by the paragraph holding them and leaves untouched paragraphs out", () => {
    const { blocks } = flaggedBlocks(doc, [
      { from: first, to: first + 3, message: "CAS spelled out", sentence: { from: first, to: first + 31 } },
      { from: first + 10, to: first + 12, message: "second problem in the same paragraph" },
    ]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].issues).toEqual(["CAS spelled out", "second problem in the same paragraph"]);
    expect(doc.textBetween(blocks[0].from, blocks[0].to)).toBe("CAS fails if another thread won.");
  });

  it("never rewrites a heading", () => {
    expect(flaggedBlocks(doc, [{ from: 2, to: 4, message: "x" }]).blocks).toEqual([]);
  });
});

describe("parsePassAnswer", () => {
  const blocks = [
    { id: "b1", from: 1, to: 10, issues: ["a"] },
    { id: "b2", from: 20, to: 30, issues: ["b"] },
    { id: "b3", from: 40, to: 50, issues: ["c"] },
  ];
  const originals: Record<string, string> = { b1: "CAS took 16 bits.", b2: "Call `load()` now.", b3: "Plain." };
  const markdownOf = (block: { id: string }) => originals[block.id];

  it("sends each paragraph's Markdown with its problems", () => {
    expect(JSON.parse(passMaterial(blocks.slice(0, 1), markdownOf))).toEqual([{ id: "b1", text: "CAS took 16 bits.", problems: ["a"] }]);
  });

  it("keeps a good answer, rejects one that lost a fact and skips unchanged and unknown ones", () => {
    const answer = 'Here you go: [{"id":"b1","text":"Compare-and-swap (CAS) took 16 bits."},{"id":"b2","text":"Call it now."},{"id":"b3","text":"Plain."},{"id":"zz","text":"x"}]';
    const result = parsePassAnswer(answer, blocks, markdownOf);
    expect(result.proposals.map((proposal) => [proposal.block.id, proposal.text])).toEqual([["b1", "Compare-and-swap (CAS) took 16 bits."]]);
    expect(result.rejections.map((rejection) => [rejection.block.id, rejection.reason])).toEqual([["b2", "dropped “`load()`”"]]);
  });

  it("rejects a rewrite that balloons", () => {
    const result = parsePassAnswer(JSON.stringify([{ id: "b3", text: "Plain. ".repeat(20) }]), blocks, markdownOf);
    expect(result.rejections[0].reason).toContain("longer");
  });

  it("says when the answer is not a list at all", () => {
    expect(parsePassAnswer("I could not do that.", blocks, markdownOf).unreadable).toBe(true);
  });
});
