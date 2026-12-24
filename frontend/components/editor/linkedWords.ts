import type { JSONContent } from "@tiptap/core";

/** A link to another post as the editor holds it, with a space after it to type on from. */
export const linkedWords = (label: string, target: string): JSONContent[] => [
  { type: "text", text: label, marks: [{ type: "wikilink", attrs: { target } }] },
  { type: "text", text: " " },
];
