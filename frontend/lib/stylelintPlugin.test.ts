import stylelint from "stylelint";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** How many places one of our rules rejects in a stylesheet. */
async function rejected(code: string, rule = "grid-track-can-shrink"): Promise<number> {
  const { results } = await stylelint.lint({
    code,
    config: { plugins: [join(__dirname, "../lint/stylelint-plugin.mjs")], rules: { [`genuine/${rule}`]: true } },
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

describe("genuine/container-query-variables", () => {
  it("rejects a variable Sass would leave as text", async () => {
    expect(await rejected("@container room (max-width: $wide) { .a { color: red; } }", "container-query-variables")).toBe(1);
  });

  it("allows an interpolated one", async () => {
    expect(await rejected("@container room (max-width: #{$wide}) { .a { color: red; } }", "container-query-variables")).toBe(0);
  });
});
