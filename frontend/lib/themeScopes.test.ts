import { join } from "node:path";
import { compile } from "sass";
import { describe, expect, it } from "vitest";

const css = compile(join(__dirname, "../styles/_tokens.scss")).css;

/** Every rule outside an at-rule: its selectors and the custom properties it declares. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selectors: selector.split(",").map((one) => one.trim()),
  tokens: [...body.matchAll(/(--[\w-]+):\s*([^;]+)/g)].map(([, name, value]) => ({ name, value })),
}));
const declaredOn = (selector: string) => rules.filter((rule) => rule.selectors.includes(selector)).flatMap((rule) => rule.tokens);

describe("an element with a theme of its own", () => {
  it("declares again every token the page works out from its theme", () => {
    const theme = new Set(declaredOn("[data-theme=nord]").map((token) => token.name));
    const own = new Set([...theme, ...declaredOn(".pvw").map((token) => token.name)]);
    const usesTheme = (value: string) => [...value.matchAll(/var\((--[\w-]+)/g)].some(([, name]) => own.has(name));

    const borrowed = declaredOn(":root").filter((token) => usesTheme(token.value) && !own.has(token.name));

    expect(theme.size).toBeGreaterThan(20);
    expect(borrowed.map((token) => token.name)).toEqual([]);
  });
});
