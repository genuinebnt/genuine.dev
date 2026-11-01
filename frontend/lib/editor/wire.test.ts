import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { schemaExtensions } from "./schema";
import { encodeDocument } from "./wire";

const schema = getSchema(schemaExtensions());

describe("encodeDocument", () => {
  it("writes the stream the Rust reader's test reads", () => {
    // Same document as `SAMPLE` in backend/crates/render/src/editor/wire.rs.
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Hi " }, { type: "text", text: "there", marks: [{ type: "bold" }] }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "x", marks: [{ type: "link", attrs: { href: "/a" } }] },
            { type: "hardBreak" },
            { type: "text", text: "y", marks: [{ type: "italic" }] },
          ],
        },
        {
          type: "table",
          attrs: { alignments: [null, "left"] },
          content: [
            {
              type: "tableRow",
              content: [
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] },
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }] },
              ],
            },
          ],
        },
      ],
    });
    const stream = encodeDocument(doc);
    // TipTap adds attributes of its own (`target`, `colspan`, …); the reader ignores them,
    // so compare with those taken out.
    const known = stream.replace(/\u0002(target|rel|class|colspan|rowspan|colwidth|textAlign)\u0003[^\u0001-\u0006]*/g, "");
    expect(known).toBe(
      "\u0001doc\u0001heading\u0002level\u00032\u0005Hi \u0006bold\u0005there\u0004\u0001paragraph\u0006link\u0002href\u0003/a\u0005x\u0001hardBreak\u0004\u0006italic\u0005y\u0004\u0001table\u0002alignments\u0003,left\u0001tableRow\u0001tableHeader\u0001paragraph\u0005a\u0004\u0004\u0001tableHeader\u0001paragraph\u0005b\u0004\u0004\u0004\u0004\u0004",
    );
  });

  it("drops separators from text rather than corrupting the stream", () => {
    const doc = schema.nodeFromJSON({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a\u0004b" }] }] });
    expect(encodeDocument(doc)).toBe("\u0001doc\u0001paragraph\u0005ab\u0004\u0004");
  });
});
