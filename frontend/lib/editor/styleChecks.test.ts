import { describe, expect, it } from "vitest";
import { findStyleIssues, splitSentences } from "./styleChecks";

const kinds = (text: string, options = {}) => findStyleIssues(text, options).map((issue) => issue.kind);
const apply = (text: string, options = {}) => {
  let out = text;
  for (const issue of findStyleIssues(text, options).filter((i) => i.replacement !== undefined).reverse()) out = out.slice(0, issue.from) + issue.replacement + out.slice(issue.to);
  return out;
};

describe("hedging", () => {
  it("removes a padding word and the space before it", () => {
    expect(apply("You can simply call the function.")).toBe("You can call the function.");
  });

  it("gives the capital to the word after an opening hedge", () => {
    expect(apply("Obviously the cache is stale. It is fine.")).toBe("The cache is stale. It is fine.");
  });

  it("leaves ordinary uses of just alone", () => {
    expect(kinds("Not just a cache but a log. It is just in time delivery. Do it just as before.")).toEqual([]);
  });

  it("does not match inside a longer word", () => {
    expect(kinds("The justice system is verydemanding and actually-named.")).toEqual([]);
  });
});

describe("vague claims", () => {
  it("flags a claim of speed that has no number, and leaves one that has", () => {
    expect(kinds("The new parser is fast.")).toEqual(["vague-claim"]);
    expect(kinds("The new parser is fast: 40 MB/s.")).toEqual([]);
  });

  it("asks a model for the fix, because the number has to come from the author", () => {
    const [issue] = findStyleIssues("It is blazing.");
    expect(issue.needsModel).toBe(true);
    expect(issue.replacement).toBeUndefined();
    expect(issue.sentence).toEqual({ from: 0, to: "It is blazing.".length });
  });
});

describe("sentences", () => {
  it("flags a sentence over thirty words with its count", () => {
    const long = `${"word ".repeat(31).trim()}.`;
    const [issue] = findStyleIssues(long);
    expect(issue).toMatchObject({ kind: "long-sentence", from: 0, to: long.length });
    expect(issue.message).toContain("31 words");
  });

  it("does not split on e.g. or on a decimal", () => {
    expect(splitSentences("Use a pool, e.g. rayon, at 1.5 times the cores. Done.").map((s) => s.text)).toEqual(["Use a pool, e.g. rayon, at 1.5 times the cores.", "Done."]);
  });

  it("flags two passive verbs in one sentence but not one", () => {
    expect(kinds("The job was queued and the result was stored.")).toEqual(["passive-chain"]);
    expect(kinds("The job was queued by the scheduler.")).toEqual([]);
  });

  it("flags the third sentence in a row that opens with the same word, not the second", () => {
    const text = "The cache fills. The queue drains. The worker sleeps. A timer fires.";
    const issues = findStyleIssues(text);
    expect(issues).toHaveLength(1);
    expect(text.slice(issues[0].from, issues[0].to)).toBe("The");
    expect(issues[0].from).toBe(text.indexOf("The worker"));
  });

  it("does not carry a run of openings across a paragraph break", () => {
    expect(kinds("The a. The b.\n\nThe c. The d.")).toEqual([]);
  });
});

describe("consistency", () => {
  it("suggests the author's own spelling of a term", () => {
    expect(apply("We deploy to github and then check Github.", { terms: ["GitHub"] })).toBe("We deploy to GitHub and then check GitHub.");
  });

  it("does not fault a lowercase term for starting a sentence", () => {
    expect(kinds("Email is flaky. We send email anyway.", { terms: ["email"] })).toEqual([]);
  });

  it("flags the less common casing when no term settles it, and nothing when they tie", () => {
    expect(kinds("We use Tokio, tokio, and Tokio again.")).toEqual(["consistency"]);
    expect(kinds("We use Tokio and tokio.")).toEqual([]);
  });

  it("flags the second spelling of a variant pair and suggests the first", () => {
    expect(apply("Send an email, or an e-mail.")).toBe("Send an email, or an email.");
    expect(kinds("Only e-mail here.")).toEqual([]);
  });
});

describe("code-aware", () => {
  it("drops an issue that touches a placeholder standing for inline code", () => {
    const text = "It is thing really fast.";
    const placeholders = [{ from: 6, to: 11 }];
    expect(findStyleIssues(text, { placeholders }).some((issue) => issue.from < 11 && issue.to > 6)).toBe(false);
  });
});
