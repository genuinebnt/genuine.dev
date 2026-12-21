import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { cutBlocks, parseCutAnswer, planCut, proseWords, targetWords } from "./cutToN";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    heading: { group: "block", content: "text*", attrs: { level: { default: 2 } } },
    codeBlock: { group: "block", content: "text*" },
    text: {},
  },
});
const para = (words: number, extra = "") => schema.node("paragraph", null, [schema.text(`${"word ".repeat(words).trim()} ${extra}`.trim())]);
const head = (text: string) => schema.node("heading", { level: 2 }, [schema.text(text)]);
const doc = (...blocks: ReturnType<typeof para>[]) => schema.node("doc", null, blocks);

describe("targetWords", () => {
  it("turns a percentage, a word count and minutes into words, and refuses anything that is not shorter", () => {
    expect(targetWords("percent", 20, 2340)).toBe(1872);
    expect(targetWords("words", 1800, 2340)).toBe(1800);
    expect(targetWords("minutes", 5, 2340)).toBe(1150);
    expect(targetWords("words", 3000, 2340)).toBeNull();
    expect(targetWords("percent", 0, 2340)).toBeNull();
  });
});

describe("planCut", () => {
  const post = doc(head("Alert"), para(100), head("Timeline"), para(400), para(200), head("Fix"), para(100, "`pin()` 41,207 https://x.dev"));

  it("takes the cut where the prose is and holds back a section dense with facts", () => {
    const plan = planCut(post, 700);
    expect(plan.total).toBe(proseWords(post));
    const [alert, timeline, fix] = plan.sections;
    expect(timeline.cut).toBeGreaterThan(alert.cut);
    expect(fix.cut / fix.words).toBeLessThan(timeline.cut / timeline.words);
    expect(plan.sections.reduce((sum, section) => sum + section.cut, 0)).toBeGreaterThanOrEqual(plan.total - 700 - 2);
  });

  it("never plans a paragraph below 40% of itself and says how far it can reach", () => {
    const plan = planCut(post, 10);
    for (const paragraph of plan.sections.flatMap((section) => section.paragraphs)) expect(paragraph.goal).toBeGreaterThanOrEqual(Math.ceil(paragraph.words * 0.4));
    expect(plan.reach).toBeGreaterThan(10);
  });

  it("asks the model only about paragraphs that carry a real cut", () => {
    const { blocks, goals } = cutBlocks(planCut(post, 700));
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.every((block) => goals.has(block.id))).toBe(true);
  });
});

describe("parseCutAnswer", () => {
  const block = { id: "b1", from: 1, to: 2, issues: [] };
  const original = "The pin 41,207 happened at `unpin()` and we waited a very long time for it to finish up.";

  it("keeps a shorter paragraph and lists what it would drop from the keep list", () => {
    const answer = JSON.stringify([{ id: "b1", text: "It happened at `unpin()`." }]);
    const { proposals } = parseCutAnswer(answer, [block], () => original);
    expect(proposals).toHaveLength(1);
    expect(proposals[0].drops).toEqual(["41,207"]);
  });

  it("passes a cut that keeps every item and skips one that is not shorter or is unknown", () => {
    const kept = parseCutAnswer(JSON.stringify([{ id: "b1", text: "Pin 41,207 at `unpin()`." }, { id: "b9", text: "x" }]), [block], () => original);
    expect(kept.proposals.map((proposal) => proposal.drops)).toEqual([[]]);
    expect(parseCutAnswer(JSON.stringify([{ id: "b1", text: `${original} and more words here` }]), [block], () => original).proposals).toEqual([]);
    expect(parseCutAnswer("no list", [block], () => original).unreadable).toBe(true);
  });
});
