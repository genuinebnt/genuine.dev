import { describe, expect, it } from "vitest";
import { shareVariants, X_POST_LIMIT, xLength } from "./shareText";

const url = "https://blog.genuinebasil.dev/writing/a-very-long-slug-for-a-post-that-keeps-going";
const input = { title: "Writing a lock-free queue", summary: "The trick is a dummy node.", tags: ["rust", "lock free"], url, readingMinutes: 12 };

describe("shareVariants", () => {
  it("keeps the short post inside X's limit by cutting the summary, never the link", () => {
    const long = { ...input, summary: "word ".repeat(200) };
    const short = shareVariants(long)[0];
    expect(xLength(short.text, url)).toBeLessThanOrEqual(X_POST_LIMIT);
    expect(short.text.endsWith(url)).toBe(true);
    expect(short.text).toContain("…");
  });

  it("leaves a summary that fits untouched", () => {
    expect(shareVariants(input)[0].text).toBe(`New post: Writing a lock-free queue\n\nThe trick is a dummy node.\n\n${url}`);
  });

  it("turns tags into hashtags, dropping spaces and punctuation", () => {
    expect(shareVariants(input)[2].text).toContain("#rust #lockfree");
  });

  it("omits the summary line when a post has none", () => {
    expect(shareVariants({ ...input, summary: "" })[2].text.split("\n\n")).toEqual(["Writing a lock-free queue", `12 min read: ${url}`, "#rust #lockfree"]);
  });
});
