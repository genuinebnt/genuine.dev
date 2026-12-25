/**
 * What the block menu offers under "Turn into" for a block: the changes that keep its words and need no model.
 * Lists and directives have more shapes than these; the Block tab's conversion field offers those.
 */
import type { Node } from "@tiptap/pm/model";
import { nameOfKind } from "./blockKinds";
import { soleImage } from "./blocks";
import { writtenFormula, type FindFormulas } from "./formulas";

export type TurnTarget = "paragraph" | "h1" | "h2" | "h3" | "quote" | "code" | "bulletList" | "orderedList" | "taskList" | "aside" | "details";

export const TURN_LABELS: Record<TurnTarget, string> = {
  paragraph: nameOfKind("prose"),
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  quote: nameOfKind("blockquote"),
  code: nameOfKind("code"),
  bulletList: nameOfKind("bullets"),
  orderedList: nameOfKind("numbers"),
  taskList: nameOfKind("tasks"),
  aside: nameOfKind("aside"),
  details: nameOfKind("details"),
};

const HEADINGS: TurnTarget[] = ["h1", "h2", "h3"];
const LISTS: TurnTarget[] = ["bulletList", "orderedList", "taskList"];

/** A `:::math` block as a sentence holds it, `$…$`; `null` for any other block, or when no sentence can hold it. */
export function formulaInWords(node: Node, find?: FindFormulas): string | null {
  if (node.type.name !== "directive" || node.attrs.name !== "math") return null;
  const lines = String(node.attrs.source).trim().split("\n").slice(1, -1);
  // A comment ends with its line, and a sentence has one line.
  if (lines.some((line) => /(?<!\\)%/.test(line))) return null;
  const tex = lines.join(" ").replace(/\s+/g, " ").trim();
  return tex ? writtenFormula(tex, false, find) : null;
}

export function turnTargets(node: Node): TurnTarget[] {
  switch (node.type.name) {
    case "paragraph":
      return soleImage(node) ? [] : [...HEADINGS, ...LISTS, "quote", "code"];
    case "heading":
      return ["paragraph", ...HEADINGS.filter((id) => id !== `h${String(node.attrs.level)}`), "quote", "code"];
    case "codeBlock":
      return ["paragraph"];
    case "blockquote":
      return ["paragraph", "aside", "details"];
    case "callout":
      return ["aside", "quote", "details", "paragraph"];
    case "aside":
      return ["quote", "details", "paragraph"];
    case "bulletList":
    case "orderedList":
    case "taskList":
      return LISTS.filter((id) => id !== node.type.name);
    case "directive":
      return formulaInWords(node) ? ["paragraph"] : [];
    default:
      return [];
  }
}
