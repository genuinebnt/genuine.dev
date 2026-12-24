import { join } from "node:path";
import postcss from "postcss";
import { compile } from "sass";
import { describe, expect, it } from "vitest";

/** Tags so rare on a page that restyling every one of them costs nothing. */
const RARE_TAGS = new Set(["img", "video", "iframe", "canvas", "audio", "textarea", "select", "input", "summary", "hr", "h1"]);

/** Classes an article has thousands of: each line of its code. */
const CROWDED = /^\.(ln|g|sg|tx)$/;

/**
 * A rule like `.row:has(> .switch) > *` names no class for the elements it styles. Whenever a `:has()` might answer differently, which
 * for the browser is each time any element is added or removed, it then restyles and lays out the whole page: 400 ms on a long post,
 * for every menu that opens and every label Mermaid measures, on pages the rule has nothing to do with. A common tag is as bad as `*`:
 * `.row:has(.acts) b` made each step of a scroll that moved the header restyle every bold word, span and piece of code in an article.
 *
 * The way out is to say it on the element that has the `:has()`, as a custom property the inner rule reads.
 */
function restylesThePage(selector: string): boolean {
  if (looksForAnything(selector) || followsAnything(selector)) return true;
  const compounds = split(selector);
  const asks = compounds.findLastIndex((compound) => compound.includes(":has("));
  return asks >= 0 && compounds.slice(asks + 1).some((compound) => !namesAnElement(compound) || CROWDED.test(compound));
}

/** `.name:has(+ :not(.tones))` asks about any element at all, so whatever is added anywhere might be the answer. */
function looksForAnything(selector: string): boolean {
  return selector.split(":has(").slice(1).some((rest) => {
    let depth = 1;
    const end = [...rest].findIndex((letter) => (depth += letter === "(" ? 1 : letter === ")" ? -1 : 0) === 0);
    return split(rest.slice(0, end)).some((compound) => /^:not\(/.test(compound) && !namesAnElement(compound));
  });
}

/** `.list > * + *` is about what comes after any element at all: one that is added at the top of the page restyles everything under it. `:not(:first-child)` says the same. */
function followsAnything(selector: string): boolean {
  const parts = selector.replace(/\s*([>+~])\s*/g, " $1 ").split(/\s+/);
  return parts.some((part, at) => /^[+~]$/.test(part) && isAnything(parts[at - 1] ?? "") && isAnything(parts[at + 1] ?? ""));
}

const isAnything = (compound: string) => compound.replace(/:not\(.*\)/, "").replace(/::?[\w-]+/g, "").replace("*", "") === "";

/**
 * `tr:last-child > *` names nothing for what it styles, so whenever any element stops being the last of its parent the browser
 * restyles everything inside it. The bar and the handle that appear after the text of a post did that to the whole post: 110 ms.
 */
function restylesTheNeighbour(selector: string): boolean {
  const compounds = split(selector);
  const styled = compounds.at(-1) ?? "";
  return /^(\*|:)/.test(styled) && !/[.#[a-z]/.test(styled.replace(/:(is|where)\(/g, "(").replace(/::?[\w-]+/g, "")) && compounds.slice(0, -1).some((compound) => /:(first|last|only|nth)-/.test(compound));
}

/** The parts of a selector between its combinators, leaving what is in brackets whole. */
function split(selector: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const letter of selector) {
    if (letter === "(" || letter === "[") depth += 1;
    if (letter === ")" || letter === "]") depth -= 1;
    if (depth === 0 && /[\s>+~]/.test(letter)) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts.filter(Boolean);
}

function namesAnElement(compound: string): boolean {
  const named = compound.replace(/:not\(.*\)/, "").replace(/:(is|where)\(/g, "(").replace(/::?[\w-]+/g, "");
  const tags = named.match(/(?<![\w.#[-])[a-z][\w-]*/g) ?? [];
  return /[.#[]/.test(named) || (tags.length > 0 && tags.every((tag) => RARE_TAGS.has(tag)));
}

// Compiling the whole stylesheet takes seconds, which on a busy machine is more than a test's usual limit.
const COMPILE_MS = 30_000;

const sheet = (name: string) => compile(join(import.meta.dirname, `../styles/${name}.scss`), { quietDeps: true, silenceDeprecations: ["import"] });

describe("the stylesheet", () => {
  it("knows a rule that restyles the page from one that does not", () => {
    expect(restylesThePage(".row:has(> .switch) > *")).toBe(true);
    expect(restylesThePage(".row:has(> .switch) > :not(:first-child)")).toBe(true);
    expect(restylesThePage(".cb:has(.sg) .ln")).toBe(true);
    expect(restylesThePage(".row:has(> .switch) > span")).toBe(true);
    expect(restylesThePage(".row:has(> .switch) :is(b, img)")).toBe(true);
    expect(restylesThePage(".row:has(> .switch) > .label")).toBe(false);
    expect(restylesThePage(".row:has(> .switch) > span.label")).toBe(false);
    expect(restylesThePage(".row:has(> .switch) :is(img, video)")).toBe(false);
    expect(restylesThePage(".row > *:has(.switch)")).toBe(false);
    expect(restylesThePage(".name:has(+ :not(.tones))")).toBe(true);
    expect(restylesThePage(":root:has(.hdr:not(.reading)) .row")).toBe(false);
    expect(restylesThePage(".bar:not(:has(:focus-visible))")).toBe(false);
    expect(restylesThePage(".list > * + *")).toBe(true);
    expect(restylesThePage(".list > :not(:first-child)")).toBe(false);
    expect(restylesThePage(".switch ~ *")).toBe(false);
    expect(restylesTheNeighbour("tbody tr:last-child > *")).toBe(true);
    expect(restylesTheNeighbour(".row:not(:first-child) > :not(:hover)")).toBe(true);
    expect(restylesTheNeighbour("tbody tr:last-child > :is(td, th)")).toBe(false);
    expect(restylesTheNeighbour(".row:last-child .label::after")).toBe(false);
    expect(restylesTheNeighbour(".row > :last-child")).toBe(false);
  });

  it("has no rule that restyles the whole page when an element is added or removed", { timeout: COMPILE_MS }, () => {
    const found: string[] = [];
    for (const { css } of [sheet("globals"), sheet("owner")]) {
      postcss.parse(css).walkRules((rule) => {
        found.push(...rule.selectors.filter((selector) => restylesThePage(selector) || restylesTheNeighbour(selector)));
      });
    }
    expect(found).toEqual([]);
  });
});
