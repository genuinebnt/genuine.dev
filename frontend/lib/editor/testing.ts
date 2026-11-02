/** Builds editor documents for tests, in the real schema. */

import { getSchema, type JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { schemaExtensions } from "./schema";

export const testSchema = getSchema(schemaExtensions());

export function testDoc(content: JSONContent[]): Node {
  return testSchema.nodeFromJSON({ type: "doc", content });
}

export const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
export const text = (value: string, marks?: JSONContent["marks"]): JSONContent => ({ type: "text", text: value, marks });
export const h = (level: number, value: string): JSONContent => ({ type: "heading", attrs: { level }, content: [text(value)] });
