import { describe, expect, it } from "vitest";
import { activeVoiceSample, buildVoiceSample, findDrift, measureParagraph, proseFromMarkdown, sampleIsUsable, usual } from "./voice";

/** Sentences of a set length from plain words, so a paragraph's average is known. */
const sentence = (count: number) => `${Array.from({ length: count }, (_, index) => (index % 3 === 0 ? "queue" : index % 3 === 1 ? "holds" : "items")).join(" ")}.`;
const paragraph = (lengths: number[]) => lengths.map(sentence).join(" ");

const author = (lengthEach: number[]) => ({ a: [paragraph(lengthEach)], b: [paragraph(lengthEach)], c: [paragraph(lengthEach)] });

describe("measureParagraph", () => {
  it("measures the average sentence, and counts first person and hedges per paragraph", () => {
    const text = `I think the queue is really simple. ${sentence(16)} We keep it that way. ${sentence(18)}`;
    const measure = measureParagraph(text);
    expect(measure?.sentences).toBe(4);
    expect(measure?.firstPerson).toBe(2);
    expect(measure?.hedges).toBe(1);
  });

  it("leaves a short paragraph or one with fewer than three sentences unmeasured", () => {
    expect(measureParagraph("Short one. Short two. Short three.")).toBeNull();
    expect(measureParagraph(paragraph([30, 30]))).toBeNull();
  });
});

describe("proseFromMarkdown", () => {
  it("drops code, headings, tables and directive fences and keeps links as their text", () => {
    const markdown = "# Title\n\nA [link text](https://x.dev) with `code` inside.\n\n```rust\nfn main() {}\n```\n\n| a | b |\n|---|---|\n\n:::callout note\nInside a callout.\n:::\n\n- one item\n- another";
    expect(proseFromMarkdown(markdown)).toEqual(["A link text with code inside.", "Inside a callout.", "one item another"]);
  });
});

describe("a voice sample and drift", () => {
  const sample = buildVoiceSample({ ...author([16, 18, 17]), d: [paragraph([15, 19, 17])] }, "2026-12-21T00:00:00Z")!;

  it("averages the paragraphs it measured and keeps only numbers and addresses", () => {
    expect(sample.posts).toEqual(["a", "b", "c", "d"]);
    expect(Math.round(sample.sentenceLength.mean)).toBe(17);
    expect(JSON.stringify(sample)).not.toContain("queue");
  });

  it("flags a paragraph of very long sentences and not one near the author's usual", () => {
    const drift = findDrift([paragraph([17, 16, 18]), paragraph([40, 45, 38])], sample);
    expect(drift.map((item) => item.index)).toEqual([1]);
    expect(drift[0].message).toBe(`averages 41-word sentences and grade ${drift[0].grade}; your usual is ${usual(sample)}`);
  });

  it("does not flag a one-word difference for an author who writes very evenly", () => {
    expect(findDrift([paragraph([19, 19, 19])], sample)).toEqual([]);
  });

  it("is unusable below three posts or twenty paragraphs, so drift stays off", () => {
    expect(sampleIsUsable(sample)).toBe(false);
    const many = buildVoiceSample(Object.fromEntries(Array.from({ length: 4 }, (_, index) => [`p${index}`, Array.from({ length: 6 }, () => paragraph([16, 18, 17]))])), "now")!;
    expect(sampleIsUsable(many)).toBe(true);
  });

  it("is off with no stored sample even when the switch would be on", () => {
    expect(activeVoiceSample()).toBeNull();
  });
});
