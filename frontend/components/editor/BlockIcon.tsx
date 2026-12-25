import type { InsertItem } from "../../lib/editor/blocks";
import LineIcon from "../ui/LineIcon";
import type { MenuIconName } from "../ui/menuIcons";
import type { MenuFaceProps } from "../ui/MenuRow";

/** The drawing of each block an insert list offers, by its id. The headings and the numbered list are known by their letters. */
export const BLOCK_ICONS: Readonly<Record<string, MenuIconName>> = {
  text: "paragraph",
  bullets: "bullets",
  tasks: "tasks",
  blockquote: "quote",
  table: "table",
  divider: "divider",
  callout: "warning",
  aside: "person",
  quote: "quote",
  details: "toggle",
  section: "tag",
  flow: "flow",
  diagram: "shapes",
  "safe-svg": "shield",
  "step-by-step": "frames",
  mermaid: "hierarchy",
  sequence: "changes",
  states: "dot",
  "photo-drawing": "camera",
  chart: "chart",
  memory: "memory",
  explore: "settings",
  toy: "pointer",
  matrix: "matrix",
  grid: "covered",
  stack: "layers",
  cards: "server",
  timeline: "clock",
  steps: "staircase",
  tabs: "tabs",
  "side-by-side": "sideBySide",
  accordion: "accordion",
  signals: "diamond",
  "meta-pills": "pills",
  "icon-cards": "cards",
  image: "image",
  math: "sum",
  "link-card": "link",
  code: "code",
  trace: "terminal",
  codebase: "folder",
};

/** How a menu row marks a block: its drawing, or its letters. */
export function blockMark({ id, icon }: InsertItem): Pick<MenuFaceProps, "icon" | "glyph"> {
  return id in BLOCK_ICONS ? { icon: BLOCK_ICONS[id] } : { glyph: icon };
}

/** The same mark for the lists that draw rows of their own. */
export function BlockIcon({ item, size = 16 }: { item: InsertItem; size?: number }) {
  return item.id in BLOCK_ICONS ? <LineIcon name={BLOCK_ICONS[item.id]} size={size} /> : item.icon;
}
