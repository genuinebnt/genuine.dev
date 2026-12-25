import type { ReactNode } from "react";
import type { Command, CommandSection, PaletteItem } from "../../lib/search/palette";
import type { RowActionId } from "../../lib/search/rowActions";
import { MENU_ICONS, type MenuIconName } from "../ui/menuIcons";

/** The board's own line icons, on one 16px grid (docs/redesign/Refresh54-Palette-one-window.html); any other is one of the site's (`menuIcons.ts`). */
const PATHS = {
  find: "M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM10.5 10.5 14 14",
  doc: "M4 1.8h5.2L12.5 5v9.2H4ZM6 8h4M6 10.7h4",
  book: "M3 2.5h7.5a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2ZM3 11.5a2 2 0 0 1 2-2h7.5",
  page: "M2.5 3h11v10h-11ZM2.5 6h11",
  code: "M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5",
  tag: "M6 2.5 4.7 13.5M11.3 2.5 10 13.5M2.8 5.8h11M2.2 10.2h11",
  cog: "M10.2 8a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0ZM8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6 5 5M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4",
  star: "m8 1.8 1.9 4 4.3.5-3.2 3 .9 4.3L8 11.4l-3.9 2.2.9-4.3-3.2-3 4.3-.5Z",
  calendar: "M4.2 3h7.6a2 2 0 0 1 2 2v6.8a2 2 0 0 1-2 2H4.2a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM2.2 6.5h11.6M5.3 1.6v2.6M10.7 1.6v2.6",
  eye: "M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8ZM9.8 8a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0Z",
  link: "M6.5 9.5a2.7 2.7 0 0 0 4 .2l2-2a2.8 2.8 0 0 0-4-4l-1 1M9.5 6.5a2.7 2.7 0 0 0-4-.2l-2 2a2.8 2.8 0 0 0 4 4l1-1",
  pen: "m3 13 .7-3L10.8 2.9l2.3 2.3L6 12.3Z",
  tab: "M9.5 2.5h4v4M13.2 2.8 7.5 8.5M11.5 9v4.5h-9v-9H7",
  copy: "M7.3 5.5h4.4a1.8 1.8 0 0 1 1.8 1.8v4.4a1.8 1.8 0 0 1-1.8 1.8H7.3a1.8 1.8 0 0 1-1.8-1.8V7.3a1.8 1.8 0 0 1 1.8-1.8ZM10.5 3.2A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5a1.5 1.5 0 0 0 .7 1.3",
  down: "M4.5 6.5 8 10l3.5-3.5",
  back: "M9.5 3.5 5 8l4.5 4.5",
  redo: "M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3",
  panel: "M4 3h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9.5 3v10",
  enter: "M13 3.5v4a2 2 0 0 1-2 2H3.5M6.5 6.5l-3 3 3 3",
  clock: "M13.8 8A5.8 5.8 0 1 1 2.2 8a5.8 5.8 0 0 1 11.6 0ZM8 4.8V8l2.2 1.4",
  chat: "M3.5 2.8h9a1.5 1.5 0 0 1 1.5 1.5v5.4a1.5 1.5 0 0 1-1.5 1.5H7L3.8 13.6v-2.4h-.3A1.5 1.5 0 0 1 2 9.7V4.3a1.5 1.5 0 0 1 1.5-1.5Z",
  plus: "M8 3v10M3 8h10",
  box: "M2.5 3h11v3h-11ZM3.5 6v7h9V6M6.5 8.8h3",
  inbox: "M2.5 9.5 4.3 3.5h7.4l1.8 6v3.5h-11ZM2.5 9.5h3l1 1.8h3l1-1.8h3",
  play: "M5 3.2 12.5 8 5 12.8Z",
  close: "M4 4l8 8M12 4l-8 8",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
} as const;

export type PaletteIcon = keyof typeof PATHS | "spark" | MenuIconName;

const pathOf = (name: Exclude<PaletteIcon, "spark">) => (name in PATHS ? PATHS[name as keyof typeof PATHS] : MENU_ICONS[name as MenuIconName]);

export function Icon({ name }: { name: PaletteIcon }): ReactNode {
  if (name === "spark") {
    return (
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 2.2 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={pathOf(name)} />
    </svg>
  );
}

const SECTION_ICON: Record<CommandSection, PaletteIcon> = {
  agent: "spark",
  next: "spark",
  change: "calendar",
  workflows: "play",
  page: "pen",
  headings: "tag",
  go: "out",
  read: "eye",
  author: "pen",
  settings: "cog",
  site: "link",
};

/** What each command does or opens, by its id; one that is not here has its section's. */
const COMMAND_ICON: Record<string, PaletteIcon> = {
  "copy-link": "link",
  "copy-markdown-link": "markdown",
  contents: "contents",
  "reading-settings": "text",
  companion: "chat",
  "toggle-saved": "star",
  "series-next": "right",
  "series-previous": "left",
  "go-home": "home",
  "go-writing": "doc",
  "go-series": "layers",
  "go-wiki": "book",
  "go-graph": "graph",
  "go-discover": "compass",
  "go-topics": "cards",
  "go-saved": "star",
  "go-changelog": "changes",
  "go-follow": "inbox",
  "go-status": "chart",
  "go-til": "idea",
  "go-glossary": "text",
  "go-guestbook": "chat",
  "new-post": "plus",
  "schedule-post": "clock",
  "go-/admin": "box",
  "go-/admin/analytics": "chart",
  "go-/admin/analytics/server": "server",
  "go-/admin/analytics/ai": "spark",
  "go-/admin/analytics/ai?view=log": "contents",
  "go-/admin/analytics/speed": "clock",
  "go-/admin/analytics/speed?view=log": "contents",
  "go-/admin/calendar": "calendar",
  "go-/admin/images": "image",
  "go-/admin/trash": "bin",
  "go-/admin/assistant": "spark",
  "go-/admin/tools": "wrench",
  "go-/admin/extend": "blocks",
  "go-/admin/screens": "frames",
  "go-/admin/health": "shield",
  "go-/admin/guestbook": "chat",
  "go-/admin/glossary": "text",
  "go-/admin/assistant/inbox": "inbox",
  "go-/admin/assistant/changes": "undo",
  "go-/admin/assistant/memory": "memory",
  "assistant-open": "panel",
  "assistant-jobs": "tasks",
  "sign-in": "person",
  theme: "palette",
  zen: "focus",
  "font-larger": "plus",
  "font-smaller": "minus",
  shortcuts: "keyboard",
};

/** The long lists, by how their ids begin. */
const FAMILY_ICON: [prefix: string, icon: PaletteIcon][] = [["font-", "text"], ["family-", "palette"], ["series-", "layers"], ["topic-", "tag"], ["library-", "box"]];

const commandIcon = ({ id, section }: Command): PaletteIcon => COMMAND_ICON[id] ?? FAMILY_ICON.find(([prefix]) => id.startsWith(prefix))?.[1] ?? SECTION_ICON[section];

export function iconOf(item: PaletteItem): PaletteIcon {
  switch (item.type) {
    case "doc":
      return item.doc.kind === "wiki" ? "book" : item.doc.kind === "page" ? "page" : "doc";
    case "code":
      return "code";
    case "tag":
      return "tag";
    case "chat":
      return "chat";
    case "kept":
      return "spark";
    case "tool":
      return "copy";
    case "card":
      return "page";
    case "command":
      return commandIcon(item.command);
  }
}

export const ACTION_ICON: Record<RowActionId, PaletteIcon> = {
  open: "enter",
  "new-tab": "tab",
  ask: "spark",
  edit: "pen",
  "copy-link": "link",
  pin: "star",
  unpublish: "box",
  run: "enter",
  copy: "copy",
  insert: "plus",
  draft: "pen",
  again: "redo",
  "again-small": "redo",
  chat: "panel",
  stop: "close",
  "new-chat": "chat",
  archive: "box",
  hide: "close",
};
