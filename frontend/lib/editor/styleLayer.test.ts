import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { extractProseWithMap } from "./grammarMap";
import { ignoreIdAt, readIgnored, rememberIgnored, styleRuleName } from "./ignoredIssues";
import { findStyleIssues } from "./styleChecks";
import { p, testDoc, text } from "./testing";

const issuesIn = (doc: ReturnType<typeof testDoc>) => {
  const prose = extractProseWithMap(doc);
  return { prose, issues: findStyleIssues(prose.text, { placeholders: prose.placeholders }) };
};

describe("the style layer skips what is not prose (G4)", () => {
  it("says nothing about padding words or vague claims inside a code block, backticks or a directive's arguments", () => {
    const doc = testDoc([
      p(text("Call "), text("simply_fast_path", [{ type: "code" }]), text(" to start the queue.")),
      { type: "codeBlock", content: [text("// this is really fast and simply obvious\nlet fast = 1;")] },
      { type: "directive", attrs: { name: "callout", source: ':::callout warn "Really fast"\nObviously scalable.\n:::' } },
    ]);
    expect(issuesIn(doc).issues).toEqual([]);
  });

  it("still flags the same words in the prose around them, so the skips are not just silence", () => {
    const doc = testDoc([p(text("This is really fast, and "), text("fast_path", [{ type: "code" }]), text(" is simply a name."))]);
    expect(issuesIn(doc).issues.map((issue) => issue.kind).sort()).toEqual(["hedging", "hedging", "vague-claim"]);
  });
});

describe("one ignore list for Harper's underlines, the style underlines and the model passes (G3)", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
    });
  });
  afterEach(() => Reflect.deleteProperty(globalThis, "localStorage"));

  const sentence = "The queue is really fast.";

  it("silences a warning in every place once it is ignored in one", () => {
    const issue = findStyleIssues(sentence).find((found) => found.kind === "hedging")!;
    const id = ignoreIdAt(styleRuleName(issue.kind), sentence, issue.from, issue.to);
    rememberIgnored(new Set([...readIgnored(), id]));
    // The underline, the Checks count and the pass all ask with the same function, so they all get the same answer.
    expect(readIgnored().has(ignoreIdAt(styleRuleName("hedging"), sentence, issue.from, issue.to))).toBe(true);
  });

  it("does not let a style rule ignore a grammar rule of the same name or the same words elsewhere", () => {
    const id = ignoreIdAt(styleRuleName("hedging"), sentence, 13, 21);
    expect(id).not.toBe(ignoreIdAt("hedging", sentence, 13, 21));
    expect(id).not.toBe(ignoreIdAt(styleRuleName("hedging"), "A different sentence is really fast.", 23, 31));
  });

  it("stops matching once the sentence is edited, which is when a fresh look is wanted", () => {
    const before = ignoreIdAt(styleRuleName("hedging"), sentence, 13, 21);
    const after = ignoreIdAt(styleRuleName("hedging"), "The queue is really, really fast.", 13, 21);
    expect(after).not.toBe(before);
  });
});
