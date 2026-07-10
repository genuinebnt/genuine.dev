import { describe, expect, it } from "vitest";
import { blockAtLine, topLevelBlocks } from "./blockLocator";

describe("topLevelBlocks", () => {
  it("spans a directive from its opening fence to its closing fence", () => {
    const md = "intro\n\n:::callout Hi\nbody\n:::\nafter\n";
    const [block] = topLevelBlocks(md);
    expect(block.kind).toBe("directive");
    expect(block.startLine).toBe(3);
    expect(block.endLine).toBe(5);
    expect(block.source).toBe(":::callout Hi\nbody\n:::");
  });

  it("treats a nested directive as part of its parent, not a separate block", () => {
    const md = ":::cards\n:::card One\na\n:::\n:::\n";
    const blocks = topLevelBlocks(md);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].endLine).toBe(5);
  });

  it("numbers repeated blocks of the same directive so they can be told apart", () => {
    const md = ":::home-divider\n:::\n\n:::home-divider\n:::\n";
    const blocks = topLevelBlocks(md);
    expect(blocks.map((b) => b.occurrence)).toEqual([0, 1]);
  });

  it("counts occurrence per directive name, not per exact source", () => {
    // The editor stores a re-serialized copy of a directive, so two callouts with
    // different bodies are still the 1st and 2nd callout.
    const md = ':::callout "A"\none\n:::\n\n:::callout "B"\ntwo\n:::\n';
    const blocks = topLevelBlocks(md);
    expect(blocks.map((b) => [b.name, b.occurrence])).toEqual([["callout", 0], ["callout", 1]]);
  });

  it("captures a code fence's inner text", () => {
    const md = "text\n\n```rust\nlet x = 1;\n```\n";
    const [block] = topLevelBlocks(md);
    expect(block.kind).toBe("code");
    expect(block.source).toBe("let x = 1;");
    expect(block.startLine).toBe(3);
  });
});

describe("blockAtLine", () => {
  const md = "intro\n:::timeline\n2026 a — b\n2026 broken entry\n:::\ntail\n";

  it("resolves a line inside a block to that whole block", () => {
    // A renderer diagnostic points at the offending entry, not the fence.
    const block = blockAtLine(md, 4);
    expect(block?.startLine).toBe(2);
    expect(block?.source.startsWith(":::timeline")).toBe(true);
  });

  it("resolves the opening and closing fences too", () => {
    expect(blockAtLine(md, 2)?.startLine).toBe(2);
    expect(blockAtLine(md, 5)?.startLine).toBe(2);
  });

  it("returns null for ordinary prose", () => {
    expect(blockAtLine(md, 1)).toBeNull();
    expect(blockAtLine(md, 6)).toBeNull();
  });

  it("does not run past an unclosed directive into later prose", () => {
    // An unclosed block genuinely does extend to the end — that's the bug the
    // renderer reports, and the locator should agree rather than guess.
    const unclosed = "a\n:::callout\nbody\nmore\n";
    expect(blockAtLine(unclosed, 4)?.startLine).toBe(2);
  });
});
