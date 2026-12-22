import { describe, expect, it } from "vitest";
import { compose } from "../composing";
import { against, isCallOf, showable, writtenIn } from "./written";

const writing = (args: Record<string, string>, cut = 0, tool = "docs.replace_text") => {
  const json = JSON.stringify(args);
  return compose(undefined, { t: "composing", tool, call: 0, json: json.slice(0, json.length - cut), first: true });
};

describe("a change that is being written", () => {
  it("is placed only once the draft and the words it replaces are known", () => {
    const args = { slug: "queues", quote: "The rest are free.", replacement: "The spare bits" };
    expect(writtenIn(writing(args, JSON.stringify(args).length - 30), "r")).toEqual([]);
    expect(writtenIn(writing(args, 5), "r")).toEqual([{ id: "r-1-0", slug: "queues", quote: "The rest are free.", text: { text: "The spare b", whole: false } }]);
  });

  it("is known again as the call the run makes of it", () => {
    const args = { slug: "queues", quote: "old", replacement: "new" };
    const [written] = writtenIn(writing(args), "r");
    expect(isCallOf(written, { tool: "docs.replace_text", args })).toBe(true);
    expect(isCallOf(written, { tool: "docs.replace_text", args: { ...args, quote: "other" } })).toBe(false);
    const [added] = writtenIn(writing({ slug: "queues", markdown: "More." }, 0, "docs.append_text"), "r");
    expect(isCallOf(added, { tool: "docs.append_text", args: { slug: "queues", markdown: "More." } })).toBe(true);
  });

  it("is not placed for a tool that writes no words", () => {
    expect(writtenIn(writing({ slug: "queues", title: "New" }, 0, "docs.set_metadata"), "r")).toEqual([]);
  });
});

describe("what is shown of half a text", () => {
  const half = (text: string, inSentences = false) => showable({ text, whole: false }, inSentences);

  it("holds back the word that is not finished, and half a link", () => {
    expect(half("The spare bi")).toBe("The spare ");
    expect(half("Read [the paper](https://ex and ")).toBe("Read [the paper](https://ex and ");
    expect(half("Read [the pap ")).toBe("Read ");
    expect(half("Read [paper](https://ex")).toBe("Read ");
  });

  it("closes a mark that is still open", () => {
    expect(half("It is **very ")).toBe("It is **very**");
    expect(half("Use `Arc ")).toBe("Use `Arc`");
  });

  it("comes a sentence at a time when movement is reduced", () => {
    expect(half("One. Two is not ", true)).toBe("One. ");
    expect(half("One is not ", true)).toBe("");
  });
});

describe("the new words against the old", () => {
  const old = "The rest are free, which is useful.";

  it("strike nothing while they only repeat them", () => {
    expect(against(old, "The rest ", false)).toEqual({ stands: old.length, words: "" });
  });

  it("strike the rest from the first word that differs", () => {
    const { stands, words } = against(old, "The rest hold a ", false);
    expect(old.slice(stands)).toBe("are free, which is useful.");
    expect(words).toBe("hold a ");
  });

  it("strike a word that only starts the same", () => {
    const { stands, words } = against("The rest are free", "The restart ", false);
    expect([stands, words]).toEqual([4, "restart "]);
  });

  it("strike nothing when they only add to it", () => {
    expect(against(old, `${old} A counter `, false)).toEqual({ stands: old.length, words: " A counter " });
  });

  it("strike what is left out once the text is whole", () => {
    expect(against(old, "The rest are free", true)).toEqual({ stands: 13, words: "free" });
    expect(against(old, "", true)).toEqual({ stands: 0, words: "" });
  });
});
