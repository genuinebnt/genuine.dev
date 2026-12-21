import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";
import { codeTargets } from "./codeBlocks";
import { h, p, testDoc, text } from "./testing";

const block = (value: string, attrs: Record<string, unknown> = {}): JSONContent => ({ type: "codeBlock", attrs: { language: "rust", runnable: true, ...attrs }, content: [text(value)] });
const project: JSONContent = { type: "directive", attrs: { name: "codebase", source: ":::codebase\n:::" } };

describe("codeTargets", () => {
  it("numbers the runnable blocks in order and names each by its file or the heading above it", () => {
    const doc = testDoc([h(2, "Ring buffer"), block("one"), block("skipped", { runnable: false }), p(text("then")), block("two", { filename: "queue.rs" })]);
    const targets = codeTargets(doc, [
      { project: false, language: "rust" },
      { project: false, language: "rust" },
    ]);
    expect(targets.map((t) => [t.index, t.code, t.label])).toEqual([
      [0, "one", "Rust · Ring buffer"],
      [1, "two", "Rust · queue.rs"],
    ]);
  });

  it("counts a project once, where the renderer says it counts", () => {
    const doc = testDoc([block("one"), project, block("two")]);
    const targets = codeTargets(doc, [
      { project: false, language: "rust" },
      { project: true, language: "py" },
      { project: false, language: "rust" },
    ]);
    expect(targets.map((t) => [t.index, t.project, t.code])).toEqual([[0, false, "one"], [1, true, ""], [2, false, "two"]]);
  });

  it("leaves a project the renderer cannot run without a number", () => {
    const doc = testDoc([project, block("two")]);
    const targets = codeTargets(doc, [{ project: false, language: "rust" }]);
    expect(targets.map((t) => [t.index, t.code])).toEqual([[0, "two"]]);
  });
});
