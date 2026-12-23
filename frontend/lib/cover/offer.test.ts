import { describe, expect, it } from "vitest";
import { COVER_LIBRARY } from "./library";
import { AT_ONCE, offeredCovers } from "./offer";

const POST = { slug: "queue", title: "A queue in Postgres", summary: null, metadata: { topic: "systems" }, body_markdown: "## Two workers\n\nEach consumer takes a row lock and the vacuum cleans up." };

describe("covers offered in a chat", () => {
  it("offers what the post talks about first, and says which words", () => {
    const [first] = offeredCovers(POST, [], 0);
    const words = [...first.why.matchAll(/“([^”]+)”/g)].map(([, word]) => word);
    expect(first.why).toMatch(/^Your post talks about “/);
    expect(words.filter((word) => !`${POST.title} ${POST.body_markdown}`.toLowerCase().includes(word))).toEqual([]);
  });

  it("goes through the whole catalogue without offering one twice, then starts again", () => {
    const rounds = Math.ceil(COVER_LIBRARY.length / AT_ONCE);
    const seen = Array.from({ length: rounds }, (_, round) => offeredCovers(POST, [], round).map(({ spec }) => spec.motif)).flat();
    expect(new Set(seen).size).toBe(COVER_LIBRARY.length);
    expect(offeredCovers(POST, [], rounds)).toEqual(offeredCovers(POST, [], 0));
  });
});
