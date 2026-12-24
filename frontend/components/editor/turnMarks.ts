import type { TurnTarget } from "../../lib/editor/turnTargets";
import type { MenuFaceProps } from "../ui/MenuRow";

/** How a shape a block can take is marked in a menu. */
export const TURN_MARKS: Record<TurnTarget, Pick<MenuFaceProps, "icon" | "glyph">> = {
  paragraph: { icon: "paragraph" },
  h1: { glyph: "H1" },
  h2: { glyph: "H2" },
  h3: { glyph: "H3" },
  quote: { icon: "quote" },
  code: { icon: "code" },
  bulletList: { icon: "bullets" },
  orderedList: { glyph: "1." },
  taskList: { icon: "tasks" },
  aside: { icon: "aside" },
  details: { icon: "toggle" },
};

/** What a writer can type at the start of an empty line for the same shape. */
export const TYPED_MARKS: Partial<Record<TurnTarget, string>> = { h1: "#", h2: "##", h3: "###", quote: ">", code: "```", bulletList: "-", orderedList: "1.", taskList: "[]" };
