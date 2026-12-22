import { describe, expect, it } from "vitest";
import { formulasIn, inOpenFormula, writtenFormula, type FindFormulas } from "./formulas";
import { p, testDoc, text } from "./testing";

/** Stands in for the renderer, whose own rule is tested in `formula.rs`. */
const find: FindFormulas = (value) => [...value.matchAll(/(\$\$?)((?:\\.|[^$\\`])+)\1/g)].map((match) => [match.index, match.index + match[0].length]);

describe("formulasIn", () => {
  it("gives each formula its place in the document and its TeX", () => {
    const doc = testDoc([p(text("Plain.")), p(text("Of "), text("$n$ keys, $$a^2$$", [{ type: "bold" }]))]);
    const formulas = formulasIn(doc, find);
    expect(formulas.map(({ tex, display }) => [tex, display])).toEqual([["n", false], ["a^2", true]]);
    expect(formulas.map(({ from, to }) => doc.textBetween(from, to))).toEqual(["$n$", "$$a^2$$"]);
  });

  it("leaves code alone, in a sentence and in a block", () => {
    const doc = testDoc([p(text("Run "), text("$x$", [{ type: "code" }])), { type: "codeBlock", content: [text("$x$")] }]);
    expect(formulasIn(doc, find)).toEqual([]);
  });
});

describe("writtenFormula", () => {
  it("escapes a dollar that is not escaped yet", () => {
    expect(writtenFormula(" 5$ + 5\\$ ", false, find)).toBe("$5\\$ + 5\\$$");
  });

  it("refuses what no formula can hold", () => {
    expect(writtenFormula("a`b", false, find)).toBeNull();
    expect(writtenFormula("a\\", false, find)).toBeNull();
  });
});

describe("inOpenFormula", () => {
  it("is true from the first letter after a dollar to the closing one", () => {
    expect(inOpenFormula("Then $f")).toBe(true);
    expect(inOpenFormula("Then $f'(x)$")).toBe(false);
    expect(inOpenFormula("It costs $5 and it")).toBe(false);
    expect(inOpenFormula("Then $ f")).toBe(false);
  });
});
