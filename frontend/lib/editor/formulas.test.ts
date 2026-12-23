import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { formulasIn, inOpenFormula, onItsOwnLine, writtenFormula, type FindFormulas } from "./formulas";
import { p, testDoc, text } from "./testing";
import { formulaInWords } from "./turnTargets";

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

describe("onItsOwnLine", () => {
  const alone = (doc: ReturnType<typeof testDoc>) => onItsOwnLine(EditorState.create({ doc }).tr, formulasIn(doc, find)[0]);

  it("splits the sentence around the formula, which can go back into one", () => {
    const moved = alone(testDoc([p(text("Reads "), text("$n + 1$ pages."))]));
    const [before, formula, after] = moved!.doc.content.content;
    expect([before.textContent, formula.attrs.source, after.textContent]).toEqual(["Reads", ":::math\nn + 1\n:::", "pages."]);
    expect(moved!.selection.from).toBe(before.nodeSize);
    expect(formulaInWords(formula, find)).toBe("$n + 1$");
  });

  it("leaves no empty line behind, and a list item as it is", () => {
    expect(alone(testDoc([p(text("$n$"))]))!.doc.childCount).toBe(1);
    expect(alone(testDoc([{ type: "bulletList", content: [{ type: "listItem", content: [p(text("$n$"))] }] }]))).toBeNull();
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
