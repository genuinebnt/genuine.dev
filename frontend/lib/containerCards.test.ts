import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const home = readFileSync(join(__dirname, "../styles/_home.scss"), "utf8");

/** The text of every `@media (...) { ... }` block in a stylesheet (brace-balanced, nested blocks included). */
function mediaBlocks(css: string): string[] {
  const blocks: string[] = [];
  for (const start of css.matchAll(/@media[^{]*\{/g)) {
    let depth = 1;
    let end = start.index + start[0].length;
    while (depth > 0 && end < css.length) depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0, end++;
    blocks.push(css.slice(start.index, end));
  }
  return blocks;
}

describe("cards fit their container (M350)", () => {
  it("lets no screen-width media query restyle a post card", () => {
    const restyling = mediaBlocks(home).filter((block) => /@media[^{]*(max|min)-width/.test(block) && /\.k-pc\b/.test(block));
    expect(restyling).toEqual([]);
  });

  it("measures the post card against its own cell", () => {
    expect(home).toMatch(/@container card \(max-width: 399px\)[^]*\.k-pc/);
  });
});
