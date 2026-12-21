import { describe, expect, it } from "vitest";
import type { Heading } from "../api";
import { referencesToMarkdown, settleDirectives } from "./answerText";

describe("settleDirectives", () => {
  it("holds an unclosed block back as plain lines and keeps what came before", () => {
    const settled = settleDirectives('Warm it first.\n\n:::callout tip "Cache"\nRead the hot');
    expect(settled.ready).toBe("Warm it first.\n");
    expect(settled.held).toBe(':::callout tip "Cache"\nRead the hot');
  });

  it("draws a block once its closing line has arrived", () => {
    const text = ':::callout tip "Cache"\nRead the hot keys.\n:::\n\nThen measure.';
    expect(settleDirectives(text)).toEqual({ ready: text, held: "" });
  });

  it("lets an unclosed code fence grow as code", () => {
    const text = "Try:\n\n```rust\nlet x = 1;";
    expect(settleDirectives(text)).toEqual({ ready: text, held: "" });
  });

  it("ignores colons that sit inside a code fence", () => {
    const text = "```text\n:::callout tip\n```\n\ndone";
    expect(settleDirectives(text)).toEqual({ ready: text, held: "" });
  });

  it("holds from the outer block while a nested one is open", () => {
    const text = "::::tabs\n:::tab one\nA\n:::\n";
    expect(settleDirectives(text).ready).toBe("");
  });
});

describe("referencesToMarkdown", () => {
  const headings: Heading[] = [{ id: "why-16-bits", text: "Why 16 bits", level: 2 }];

  it("turns a citation of a real section into a link and a post reference into a site link", () => {
    expect(referencesToMarkdown("See [§ Why 16 bits] and [ABA](/writing/aba-problem).", headings)).toBe(
      "See [§ Why 16 bits](#why-16-bits) and [ABA](/writing/aba-problem).",
    );
  });

  it("leaves a citation of a section the post does not have as the words the model wrote", () => {
    expect(referencesToMarkdown("See [§ Nowhere].", headings)).toBe("See [§ Nowhere].");
  });
});
