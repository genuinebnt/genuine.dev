import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { earlyTerms, repeatsOf, spellingsOf, type PartText } from "./seriesContinuity";

const schema = new Schema({ nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "text*" }, heading: { group: "block", content: "text*" }, codeBlock: { group: "block", content: "text*" }, text: {} } });
const doc = (...paragraphs: string[]) => schema.node("doc", null, paragraphs.map((text) => schema.node("paragraph", null, [schema.text(text)])));
const part = (n: number, markdown: string): PartText => ({ slug: `part-${n}`, title: `Part ${n}`, part: n, markdown });

const hazard = "A hazard pointer announces which node a thread is about to read so that no other thread reclaims it while the announcement stands in the shared table of slots.";

describe("repeatsOf", () => {
  it("finds a paragraph another part already says, by the words they share", () => {
    const repeats = repeatsOf(doc(hazard.replace("announces", "publishes")), [part(2, `Intro.\n\n${hazard}\n\nMore.`)]);
    expect(repeats).toMatchObject([{ otherSlug: "part-2", otherPart: 2 }]);
    expect(repeats[0].share).toBeGreaterThanOrEqual(60);
  });

  it("leaves a different paragraph and a short one alone", () => {
    expect(repeatsOf(doc("An epoch is a counter that every thread reads once per operation and bumps when it goes idle for a while, nothing like the other part at all really."), [part(2, hazard)])).toEqual([]);
    expect(repeatsOf(doc("A hazard pointer announces."), [part(2, hazard)])).toEqual([]);
  });
});

describe("spellingsOf", () => {
  it("flags a compound spelled with a hyphen here and a space in another part", () => {
    const found = spellingsOf(doc("Lock-free queues never block."), [part(1, "A lock free queue never blocks.")]);
    expect(found).toMatchObject([{ here: "Lock-free", there: "lock free", otherPart: 1 }]);
  });
  it("says nothing when the parts agree", () => {
    expect(spellingsOf(doc("Lock-free queues never block."), [part(1, "A lock-free queue never blocks.")])).toEqual([]);
  });
});

describe("earlyTerms", () => {
  it("flags a term a later part is the one to define, and not one this part defines itself", () => {
    const parts = [part(4, "An epoch is a numbered period of the reclaimer.")];
    expect(earlyTerms(doc("Each thread reads the epoch first."), ["epoch"], parts, 3)).toMatchObject([{ term: "epoch", otherPart: 4 }]);
    expect(earlyTerms(doc("An epoch is a counter. Each thread reads the epoch."), ["epoch"], parts, 3)).toEqual([]);
    expect(earlyTerms(doc("Each thread reads the epoch first."), ["epoch"], parts, 5)).toEqual([]);
  });
});
