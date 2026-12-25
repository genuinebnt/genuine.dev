import { hasTappableParts } from "./askKinds";

/** The blocks that are drawn with parts to tap: boxes and arrows, and every kind written as lines. */
export const isDrawing = (node: { type: { name: string }; attrs: Record<string, unknown> }): boolean => {
  const name = String(node.attrs.name);
  return node.type.name === "directive" && (name === "flow" || hasTappableParts(name));
};
