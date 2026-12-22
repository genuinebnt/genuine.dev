import { describe, expect, it } from "vitest";
import { QUOTE_CHARS, attachedSentence, type Attached } from "./attached";

const base: Attached = { quote: "a recycled address", label: "¶ 4 · 1 sentence", document: "ABA in practice", outside: false, suggestFix: () => {} };

describe("attachedSentence", () => {
  it("names the words, where they are and the document, and says a question is not an edit", () => {
    const sentence = attachedSentence(base);
    expect(sentence).toContain("“a recycled address”");
    expect(sentence).toContain("¶ 4 · 1 sentence of “ABA in practice”");
    expect(sentence).toContain("not edit requests");
  });

  it("cuts a long selection so one question never carries a whole post", () => {
    const sentence = attachedSentence({ ...base, quote: "x".repeat(QUOTE_CHARS + 500) });
    expect(sentence).toContain(`${"x".repeat(QUOTE_CHARS)}…`);
    expect(sentence).not.toContain("x".repeat(QUOTE_CHARS + 1));
  });

  it("leaves out the document when it has no title yet", () => {
    expect(attachedSentence({ ...base, document: "  " })).toContain("(¶ 4 · 1 sentence)");
  });
});
