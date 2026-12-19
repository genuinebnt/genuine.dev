import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import type { ReviewFinding, ReviewSection } from "../admin/client";
import { applyFinding, locate, ordered, runReview, sectionStart, type ReviewItem } from "./review";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*", toDOM: () => ["p", 0] },
    heading: { group: "block", content: "text*", attrs: { level: { default: 2 } }, toDOM: () => ["h2", 0] },
    text: { group: "inline" },
  },
});
const doc = schema.node("doc", null, [
  schema.node("paragraph", null, schema.text("The Vec grows by doubling when full.")),
  schema.node("heading", { level: 2 }, schema.text("Second part")),
  schema.node("paragraph", null, schema.text("It grows by doubling here too.")),
]);

const finding = (quote: string, replacement: string | null): ReviewFinding => ({ kind: "fact", severity: "warn", quote, replacement, why: "x" });
const item = (f: ReviewFinding, over: Partial<ReviewItem> = {}): ReviewItem => ({ id: 1, section: 1, heading: "", source: "model", finding: f, state: "open", ...over });

describe("placing a finding in the document", () => {
  it("finds the first match after the section's heading, else the first one", () => {
    const after = sectionStart(doc, "Second part");
    const second = locate(doc, "grows by doubling", after);
    const first = locate(doc, "grows by doubling", 0);
    expect(second && first && second.from > first.from).toBe(true);
    expect(locate(doc, "grows by doubling", 10_000)?.from).toBe(first?.from);
    expect(locate(doc, "not in the post")).toBeNull();
  });

  it("replaces just the quoted words", () => {
    const state = EditorState.create({ doc });
    const tr = state.tr;
    expect(applyFinding(tr, item(finding("grows by doubling", "grows geometrically")))).toBe(true);
    expect(tr.doc.textContent).toContain("The Vec grows geometrically when full.");
    expect(tr.doc.textContent).toContain("It grows by doubling here too.");
  });

  it("does nothing when there is no fix or the words are gone", () => {
    const tr = EditorState.create({ doc }).tr;
    expect(applyFinding(tr, item(finding("grows by doubling", null)))).toBe(false);
    expect(applyFinding(tr, item(finding("words that changed", "x")))).toBe(false);
    expect(tr.docChanged).toBe(false);
  });
});

describe("ordering", () => {
  it("lists a section's renderer checks first, then the worst of the model's", () => {
    const list = ordered([
      item(finding("a", "b"), { id: 1, section: 2 }),
      item({ ...finding("c", "d"), severity: "nit" }, { id: 2, section: 1 }),
      item({ ...finding("e", "f"), severity: "error" }, { id: 3, section: 1 }),
      item(finding("g", null), { id: 4, section: 1, source: "renderer" }),
    ]);
    expect(list.map((i) => i.id)).toEqual([4, 3, 2, 1]);
  });
});

describe("running a review", () => {
  const sections: ReviewSection[] = [1, 2, 3].map((n) => ({ heading: `H${n}`, markdown: `m${n}`, checks: n === 1 ? [finding("line", null)] : [] }));

  it("reads every section, keeps the others when one fails, and can read the failed one again", async () => {
    const seen: string[] = [];
    let failTwo = true;
    const ask = async (section: ReviewSection) => {
      seen.push(section.markdown);
      if (section.markdown === "m2" && failTwo) throw new Error("429");
      return [finding(`q-${section.markdown}`, "r")];
    };
    const signal = new AbortController().signal;
    const first = await runReview({ sections, ask, onChange: () => {}, signal });
    expect(first.sections.map((s) => s.state)).toEqual(["done", "failed", "done"]);
    expect(first.items.filter((i) => i.source === "model").map((i) => i.finding.quote)).toEqual(expect.arrayContaining(["q-m1", "q-m3"]));
    expect(first.items.some((i) => i.source === "renderer")).toBe(true);

    failTwo = false;
    const again = await runReview({ sections, ask, onChange: () => {}, signal, only: [1], start: first });
    expect(again.sections.map((s) => s.state)).toEqual(["done", "done", "done"]);
    expect(again.items.filter((i) => i.source === "model")).toHaveLength(3);
  });

  it("drops a renderer complaint that a model finding already fixes, and keeps the others", async () => {
    const withChecks: ReviewSection[] = [{ heading: "H", markdown: "m", checks: [finding("- x", null), finding(":::unknown", null)] }];
    const ask = async () => [finding(":::icon-cards blue\n- x\n:::", ":::icon-cards\nchip | A | B\n:::")];
    const done = await runReview({ sections: withChecks, ask, onChange: () => {}, signal: new AbortController().signal });
    expect(done.items.filter((i) => i.source === "renderer").map((i) => i.finding.quote)).toEqual([":::unknown"]);
    expect(done.items.filter((i) => i.source === "model")).toHaveLength(1);
  });

  it("stops asking once aborted", async () => {
    const controller = new AbortController();
    let asked = 0;
    await runReview({
      sections,
      ask: async () => {
        asked += 1;
        controller.abort();
        return [];
      },
      onChange: () => {},
      signal: controller.signal,
    });
    expect(asked).toBeLessThan(3);
  });
});
