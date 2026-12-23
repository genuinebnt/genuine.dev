import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const stylesDir = join(__dirname, "../styles");

/** Files that may set balance or pretty themselves: the one global rule, and the editor's own title field. */
const ALLOWED = new Set(["_theme.scss", "_editor.scss"]);

describe("line breaking (M349)", () => {
  it("is set by the global rule in _theme.scss, not page by page", () => {
    const offenders = readdirSync(stylesDir)
      .filter((file) => file.endsWith(".scss") && !ALLOWED.has(file))
      .filter((file) => /text-wrap:\s*(balance|pretty)/.test(readFileSync(join(stylesDir, file), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("balances headings and pretty-wraps summaries in the global rule", () => {
    const theme = readFileSync(join(stylesDir, "_theme.scss"), "utf8");
    expect(theme).toMatch(/:where\(h1, h2, h3, h4[^)]*\) \{ text-wrap: balance; \}/);
    expect(theme).toMatch(/:where\(p, li[^)]*\) \{ text-wrap: pretty; \}/);
  });
});
