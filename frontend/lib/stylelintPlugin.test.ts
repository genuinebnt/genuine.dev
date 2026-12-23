import stylelint from "stylelint";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copiedBlocks } from "../lint/selectorIndex.mjs";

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

describe("genuine/no-copied-block", () => {
  const card = "display: grid; gap: 10px; padding: 12px; border: 0; border-radius: 12px; color: red; margin: 0;";

  it("finds a rule drawn a second time in another file, whatever the order of its lines", () => {
    const again = "margin: 0; color: red; border-radius: 12px; border: 0; padding: 12px; gap: 10px; display: grid;";
    expect(copiedBlocks([{ name: "_a.scss", text: `.a { ${card} }` }, { name: "_b.scss", text: `.b {\n .c { ${again} } }` }])).toEqual([
      { file: "_b.scss", line: 2, what: ".c", first: "_a.scss:1" },
    ]);
  });

  it("allows a few lines in common and a mixin used twice", () => {
    expect(copiedBlocks([{ name: "_a.scss", text: ".a { display: grid; gap: 8px; } .b { display: grid; gap: 8px; } .c { @include card; } .d { @include card; }" }])).toEqual([]);
  });

  it("finds two animations of one name, and one animation under two names", () => {
    const [name] = copiedBlocks([{ name: "_a.scss", text: "@keyframes ring { to { scale: 2; } } @keyframes ring { to { opacity: 0; } }" }]);
    expect(name.what).toBe("@keyframes ring");
    expect(copiedBlocks([{ name: "_a.scss", text: "@keyframes one { to { scale: 2; } } @keyframes two { to { scale: 2; } }" }])).toHaveLength(1);
  });
});
