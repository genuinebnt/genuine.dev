import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vitest";
import { draftSentences, sentenceAt } from "./spokenDraft";

const schema = getSchema([StarterKit]);
const text = (value: string, mark?: string) => ({ type: "text", text: value, ...(mark ? { marks: [{ type: mark }] } : {}) });
const doc = schema.nodeFromJSON({
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [text("What a commit costs")] },
    { type: "paragraph", content: [text("A commit takes 1.8 ms. It calls "), text("fsync", "code"), text(", e.g. at "), text("COMMIT", "bold"), { type: "hardBreak" }, text("time.")] },
    { type: "codeBlock", content: [text("SELECT 1;")] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("One point.")] }] }] },
    { type: "paragraph" },
  ],
});

describe("draftSentences", () => {
  it("gives each sentence its own range across marks and line breaks, and names code blocks without reading them", () => {
    const sentences = draftSentences(doc);
    expect(sentences.map((sentence) => sentence.text)).toEqual(["What a commit costs", "A commit takes 1.8 ms.", "It calls fsync, e.g. at COMMIT time.", "Code block omitted.", "One point."]);
    expect(doc.textBetween(sentences[2].from, sentences[2].to, undefined, "|")).toBe("It calls fsync, e.g. at COMMIT|time.");
  });

  it("starts at the sentence the caret is in, or the next one", () => {
    const sentences = draftSentences(doc);
    expect(sentenceAt(sentences, sentences[1].from + 3)).toBe(1);
    expect(sentenceAt(sentences, sentences[1].to + 1)).toBe(2);
    expect(sentenceAt(sentences, doc.content.size)).toBe(0);
  });
});
