/**
 * What the block menu offers under "Turn into" for a block: the changes that keep its words and need no model.
 * Lists and directives have more shapes than these; the Block tab's conversion field offers those.
 */
import type { Node } from "@tiptap/pm/model";
import { soleImage } from "./blocks";

export type TurnTarget = "paragraph" | "h1" | "h2" | "h3" | "quote" | "code" | "bulletList" | "orderedList" | "taskList" | "aside" | "details";

export const TURN_LABELS: Record<TurnTarget, string> = {
  paragraph: "Paragraph",
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  quote: "Quote",
  code: "Code block",
  bulletList: "Bulleted list",
  orderedList: "Numbered list",
  taskList: "Task list",
  aside: "Aside",
  details: "Toggle",
};

const HEADINGS: TurnTarget[] = ["h1", "h2", "h3"];
const LISTS: TurnTarget[] = ["bulletList", "orderedList", "taskList"];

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
    default:
      return [];
  }
}
