// @vitest-environment jsdom
import { getSchema } from "@tiptap/core";
import { DOMParser as SchemaParser, DOMSerializer, type Node } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { readPastedHtml } from "./pastedHtml";
import { schemaExtensions } from "./schema";
import { testDoc } from "./testing";

const schema = getSchema(schemaExtensions());
const dom = (html: string) => new DOMParser().parseFromString(html, "text/html").body;
/** The document a paste makes; what is inside a toggle is written as its bare words. */
const paste = (html: string): Node => SchemaParser.fromSchema(schema).parse(dom(readPastedHtml(html, (inner) => dom(inner).textContent ?? "")));
const ticks = (doc: Node) => {
  const found: [string, unknown][] = [];
  doc.descendants((node) => void (node.type.name === "taskItem" && found.push([node.firstChild?.textContent ?? "", node.attrs.checked])));
  return found;
};

describe("readPastedHtml", () => {
  it("makes to-dos of checkboxes, however the other app writes them", () => {
    expect(ticks(paste('<ul><li><input type="checkbox" checked> one</li><li><input type="checkbox"> two</li></ul>'))).toEqual([["one", true], ["two", false]]);
    expect(ticks(paste('<ul><li role="checkbox" aria-checked="true"><p>one</p></li></ul>'))).toEqual([["one", true]]);
    expect(ticks(paste("<ul><li>[x] one<ul><li>[ ] two</li></ul></li></ul>"))).toEqual([["one", true], ["two", false]]);
  });

  it("leaves a plain list, and one whose sub-list alone has boxes, as the lists they are", () => {
    expect(paste("<ul><li>one</li></ul>").firstChild?.type.name).toBe("bulletList");
    const outer = paste("<ul><li>one<ul><li>[x] two</li></ul></li></ul>");
    expect(outer.firstChild?.type.name).toBe("bulletList");
    expect(ticks(outer)).toEqual([["two", true]]);
  });

  it("makes a callout of an aside that opens with an emoji, and only of that", () => {
    const callout = paste("<aside>⚠️ Mind the gap</aside>").firstChild;
    expect([callout?.type.name, callout?.attrs.variant, callout?.textContent]).toEqual(["callout", "warn", "Mind the gap"]);
    expect(paste("<aside>Related posts</aside>").firstChild?.type.name).toBe("paragraph");
  });

  it("makes a toggle of details, its quotes safe in the title", () => {
    const toggle = paste('<details><summary>The "why"</summary><p>Because</p></details>').firstChild;
    expect(toggle?.attrs).toMatchObject({ name: "details", source: ':::details "The \u201Dwhy\u201D"\nBecause\n:::' });
  });

  it("keeps a code block's language", () => {
    expect(paste('<pre><code class="language-rust">fn x() {}</code></pre>').firstChild?.attrs.language).toBe("rust");
    expect(paste('<div class="highlight highlight-source-rust"><pre>fn x() {}</pre></div>').firstChild?.attrs.language).toBe("rust");
  });

  it("drops the empty line Google Docs ends a copy with", () => {
    expect(paste('<b style="font-weight:normal"><p>one</p><br></b>').childCount).toBe(1);
  });

  it("leaves the editor's own copies alone", () => {
    const own = '<p data-pm-slice="1 1 []">[x] one</p>';
    expect(readPastedHtml(own, () => "")).toBe(own);
  });
});

it("a copied code block or table is whole where it is pasted", () => {
  const code = { type: "codeBlock", attrs: { language: "rust", filename: "src/main.rs", highlight: "2-3", wrap: true, lineNumbers: false, runnable: true }, content: [{ type: "text", text: "fn main() {}" }] };
  const table = { type: "table", attrs: { alignments: ["left", "right"] }, content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] };
  const doc = testDoc([code, table]);
  const box = document.createElement("div");
  box.append(DOMSerializer.fromSchema(doc.type.schema).serializeFragment(doc.content));
  const back = SchemaParser.fromSchema(schema).parse(dom(box.innerHTML));
  expect(back.child(0).attrs).toEqual(doc.child(0).attrs);
  expect(back.child(1).attrs.alignments).toEqual(["left", "right"]);
});
