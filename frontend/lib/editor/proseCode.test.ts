import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";
import { editDistance, proseCodeFindings } from "./proseCode";
import { p, testDoc, text } from "./testing";

const code = (value: string): JSONContent => ({ type: "codeBlock", attrs: { language: "rust" }, content: [text(value)] });
const inline = (value: string) => text(value, [{ type: "code" }]);
const list = (items: number): JSONContent => ({ type: "orderedList", content: Array.from({ length: items }, (_, i) => ({ type: "listItem", content: [p(text(`step ${i}`))] })) });

describe("proseCodeFindings", () => {
  it("counts letters that differ", () => {
    expect(editDistance("parse_doc", "parse_docs")).toBe(1);
    expect(editDistance("same", "same")).toBe(0);
    expect(editDistance("abc", "xyz")).toBe(3);
  });

  it("finds a name in the prose that is a letter off a name in the code, with the fix", () => {
    const doc = testDoc([p(text("Call "), inline("parse_doc"), text(" once per file.")), code("fn parse_docs(files: &[File]) {}")]);
    const [finding] = proseCodeFindings(doc);
    expect(finding).toMatchObject({ kind: "name", detail: "`parse_doc` in the text, `parse_docs` in the code" });
    expect(finding.replace).toMatchObject({ text: "parse_doc", with: "parse_docs" });
    expect(doc.textBetween(finding.replace!.from, finding.replace!.to)).toBe("parse_doc");
  });

  it("leaves a name the code also has, and a name nothing in the code is close to", () => {
    const doc = testDoc([p(inline("parse_docs"), text(" and "), inline("render_page")), code("fn parse_docs() {}")]);
    expect(proseCodeFindings(doc)).toEqual([]);
  });

  it("finds a count that the list under it contradicts", () => {
    const doc = testDoc([p(text("There are three steps to follow.")), list(4)]);
    expect(proseCodeFindings(doc)[0]).toMatchObject({ kind: "count", detail: "“three steps” over a list of four" });
    expect(proseCodeFindings(testDoc([p(text("There are three steps.")), list(3)]))).toEqual([]);
  });

  it("finds a reference to a figure the post does not have, and accepts one it has", () => {
    const missing = proseCodeFindings(testDoc([p(text("See Figure 2 for the layout."))]));
    expect(missing[0]).toMatchObject({ kind: "reference", detail: "“Figure 2”, but the post has no figures" });
    const listed = testDoc([p(text("See Listing 1.")), code("let x = 1;")]);
    expect(proseCodeFindings(listed)).toEqual([]);
  });

  it("finds two different numbers for the same thing, in the same unit", () => {
    const doc = testDoc([p(text("A scan took 40 ms at the start.")), p(text("Later a scan took 46 ms in the table."))]);
    expect(proseCodeFindings(doc)[0]).toMatchObject({ kind: "number", detail: "“scan took 40 ms” earlier, “scan took 46 ms” here" });
  });
});
