import { describe, expect, it } from "vitest";
import { MATCH_END, MATCH_START, parseSnippet } from "./searchSnippet";

const wrap = (text: string) => `${MATCH_START}${text}${MATCH_END}`;

describe("parseSnippet", () => {
  it("splits a snippet into plain and matched runs", () => {
    const snippet = `the ${wrap("hazard")} pointer approach`;
    expect(parseSnippet(snippet)).toEqual([
      { text: "the ", match: false },
      { text: "hazard", match: true },
      { text: " pointer approach", match: false },
    ]);
  });

  it("marks every occurrence, not just the first", () => {
    const snippet = `${wrap("epoch")} and ${wrap("epoch")}s`;
    const matched = parseSnippet(snippet).filter((s) => s.match);
    expect(matched).toHaveLength(2);
  });

  it("treats a snippet with no match as one plain run", () => {
    expect(parseSnippet("nothing highlighted here")).toEqual([
      { text: "nothing highlighted here", match: false },
    ]);
  });

  it("keeps the text when a highlight is left unclosed by truncation", () => {
    // ts_headline can cut a fragment mid-term; the words are still readable
    // and dropping them would lose the end of the excerpt.
    const parsed = parseSnippet(`stable prefix ${MATCH_START}truncated`);
    expect(parsed.map((s) => s.text).join("")).toBe("stable prefix truncated");
  });

  it("never lets a control character reach the rendered output", () => {
    // These are invisible if they escape, so nothing else would catch it.
    const parsed = parseSnippet(`a${MATCH_END}b ${wrap("c")} d${MATCH_START}`);
    for (const segment of parsed) {
      expect(segment.text).not.toContain(MATCH_START);
      expect(segment.text).not.toContain(MATCH_END);
    }
  });

  it("does not treat snippet text as markup", () => {
    // The whole reason for control characters over <mark>: body text that
    // looks like HTML stays text.
    const parsed = parseSnippet(`use ${wrap("<script>")} carefully`);
    expect(parsed.find((s) => s.match)?.text).toBe("<script>");
  });
});
