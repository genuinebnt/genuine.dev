import stylelint from "stylelint";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The values `genuine/grid-track-can-shrink` rejects in a stylesheet. */
async function rejected(code: string): Promise<number> {
  const { results } = await stylelint.lint({
    code,
    config: { plugins: [join(__dirname, "../lint/stylelint-plugin.mjs")], rules: { "genuine/grid-track-can-shrink": true } },
    customSyntax: "postcss-scss",
  });
  return results[0]?.warnings.length ?? 0;
}

describe("genuine/grid-track-can-shrink", () => {
  it("rejects a bare fr column, written out or in a shorthand", async () => {
    expect(await rejected(".a { grid-template-columns: 1fr auto; }")).toBe(1);
    expect(await rejected(".a { grid-template: auto / auto 1fr; }")).toBe(1);
  });

  it("allows a column that may shrink and a bare fr row", async () => {
    expect(await rejected(".a { grid-template-columns: repeat(2, minmax(0, 1fr)); }")).toBe(0);
    expect(await rejected(".a { grid-template: auto 1fr auto / minmax(0, 1fr); }")).toBe(0);
  });
});
