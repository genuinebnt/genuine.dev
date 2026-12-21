import { describe, expect, it } from "vitest";
import { codeFromAnswer, commentsOnlyWarning, fixErrorInstruction, unquotedClaims } from "./codeActions";

describe("codeFromAnswer", () => {
  it.each([
    ["no fence", "let x = 1;", "let x = 1;"],
    ["a fence round it", "```rust\nlet x = 1;\n```", "let x = 1;"],
    ["a fence after a sentence", "Here you go:\n```rust\nlet x = 1;\nlet y = 2;\n```\nDone.", "let x = 1;\nlet y = 2;"],
    ["trailing blank lines", "let x = 1;\n\n\n", "let x = 1;"],
  ])("reads %s", (_name, answer, expected) => {
    expect(codeFromAnswer(answer)).toBe(expected);
  });
});

describe("commentsOnlyWarning", () => {
  const rust = "let head = self.head.load(Acquire);\nif next.is_null() { return None; }";

  it("accepts comment lines added between the same code", () => {
    const answer = "// Acquire pairs with the release in push.\nlet head = self.head.load(Acquire);\n\n// An empty queue has no next node.\nif next.is_null() { return None; }";
    expect(commentsOnlyWarning(rust, answer, "rust")).toBeNull();
  });

  it("warns when a code line changed", () => {
    expect(commentsOnlyWarning(rust, "let head = self.head.load(SeqCst);\nif next.is_null() { return None; }", "rust")).toMatch(/more than comments/);
  });

  it("warns when code was dropped", () => {
    expect(commentsOnlyWarning(rust, "let head = self.head.load(Acquire);", "rust")).not.toBeNull();
  });

  it("uses the language's own comment marker", () => {
    expect(commentsOnlyWarning("x = 1", "# set x\nx = 1", "python")).toBeNull();
    expect(commentsOnlyWarning("x = 1", "// set x\nx = 1", "python")).not.toBeNull();
  });
});

describe("unquotedClaims", () => {
  const source = "let next = (*head).next.load(Acquire);\nif next.is_null() { return None; }";

  it("passes quotes copied from the selection, whatever the spacing", () => {
    expect(unquotedClaims("It loads `(*head).next.load(Acquire)` and then checks `next.is_null()  {`.", source)).toEqual([]);
  });

  it("flags a quote that is not in the selection", () => {
    expect(unquotedClaims("It then calls `self.tail.store(next)` to advance.", source)).toEqual(["self.tail.store(next)"]);
  });

  it("checks fenced lines too, once each", () => {
    expect(unquotedClaims("Compare:\n```rust\nreturn Some(x);\nreturn Some(x);\n```", source)).toEqual(["return Some(x);"]);
  });

  it("leaves short names alone", () => {
    expect(unquotedClaims("`head` is atomic.", source)).toEqual([]);
  });
});

describe("fixErrorInstruction", () => {
  it("carries the error and cuts an enormous one", () => {
    expect(fixErrorInstruction("E0382 borrow of moved value")).toContain("E0382 borrow of moved value");
    expect(fixErrorInstruction("x".repeat(5000)).length).toBeLessThan(2000);
  });
});
