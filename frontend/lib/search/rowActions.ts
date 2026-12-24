/**
 * What can be done with the selected row or answer in ⌘K (docs/redesign/Refresh54-Palette-one-window.html): the list a second ⌘K
 * opens. Each action's keys work whether or not the list is open, so the list is also where the keys are learned.
 */

import type { PaletteItem } from "./palette";

export type RowActionId =
  | "open"
  | "new-tab"
  | "ask"
  | "edit"
  | "copy-link"
  | "pin"
  | "unpublish"
  | "run"
  | "copy"
  | "insert"
  | "draft"
  | "again"
  | "again-small"
  | "chat"
  | "stop"
  | "new-chat"
  | "archive"
  | "hide";

export type RowAction = {
  id: RowActionId;
  label: string;
  /** As written on a Mac: "⌘E", "⇧⌘C", "⌥↵". ⌘ is Ctrl elsewhere. */
  keys?: string;
  /** Actions of one kind stand together; a line parts them from the next. */
  group: number;
};

/** What a row is pinned as, or null for a row that is not a place (an answer, a tool result, a heading, a publishing action). */
export function pinIdOf(item: PaletteItem): string | null {
  if (item.type === "doc") return `doc:${item.doc.slug}`;
  if (item.type !== "command") return null;
  return ["change", "headings", "next", "agent"].includes(item.command.section) ? null : `cmd:${item.command.id}`;
}

export type RowContext = {
  signedIn: boolean;
  /** The assistant can answer now. */
  canAsk: boolean;
  /** A post is open in the editor, so a result can be written into it. */
  insertable: boolean;
  pinned: boolean;
};

/** What ↵ does with the row, as its first action and as the button at the foot of the window. */
export function mainAction(item: PaletteItem): RowAction {
  switch (item.type) {
    case "doc":
      return { id: "open", label: `Open ${item.doc.kind}`, keys: "↵", group: 0 };
    case "code":
      return { id: "open", label: "Open the line", keys: "↵", group: 0 };
    case "tag":
      return { id: "open", label: "Show its posts", keys: "↵", group: 0 };
    case "tool":
      return { id: "copy", label: "Copy", keys: "↵", group: 0 };
    case "chat":
      return { id: "open", label: "Open chat", keys: "↵", group: 0 };
    case "kept":
      return { id: "open", label: "Go on", keys: "↵", group: 0 };
    case "card":
      return { id: "open", label: "Open", keys: "↵", group: 0 };
    case "command":
      return item.command.section === "go" || item.command.section === "settings" ? { id: "open", label: "Open", keys: "↵", group: 0 } : { id: "run", label: "Run", keys: "↵", group: 0 };
  }
}

/** The conversation leaves ⌘K for the assistant's own window. */
const IN_THE_CHAT: RowAction = { id: "chat", label: "Open in the chat", keys: "⌥J", group: 0 };

export function rowActions(item: PaletteItem, { signedIn, canAsk, insertable, pinned }: RowContext): RowAction[] {
  const actions = [mainAction(item)];
  if (item.type === "tool") {
    if (insertable) actions.push({ id: "insert", label: "Insert into the open post", keys: "⌘↵", group: 0 });
    return actions;
  }
  if (item.type === "kept") return [...actions, IN_THE_CHAT];
  if (item.type === "chat") return [...actions, { id: "archive", label: "Archive chat", group: 1 }];
  if (item.type === "card") return [...actions, { id: "hide", label: "Hide this card", group: 1 }];
  if (item.type !== "command") actions.push({ id: "new-tab", label: "Open in a new tab", keys: "⌘↵", group: 0 });
  if (item.type === "doc" && canAsk) actions.push({ id: "ask", label: "Ask AI about it", keys: "⌥↵", group: 0 });
  if (item.type === "doc" && signedIn && item.doc.kind !== "page") actions.push({ id: "edit", label: "Edit", keys: "⌘E", group: 1 });
  if (item.type !== "command") actions.push({ id: "copy-link", label: "Copy link", keys: "⇧⌘C", group: 1 });
  if (pinIdOf(item)) actions.push({ id: "pin", label: pinned ? "Unpin" : "Pin", keys: "⌘D", group: 1 });
  if (item.type === "doc" && signedIn && item.doc.kind !== "page") actions.push({ id: "unpublish", label: "Unpublish", group: 1 });
  return actions;
}

/** What can be done in a conversation: with its last answer once that is written, and at any time with the conversation itself. */
export function talkActions({ answered, answering, started, insertable }: { answered: boolean; answering: boolean; /** The server knows the conversation, so another window can open it. */ started: boolean; insertable: boolean }): RowAction[] {
  return [
    ...(started ? [IN_THE_CHAT] : []),
    ...(answered
      ? ([
          { id: "copy", label: "Copy answer", keys: "⌘↵", group: 1 },
          ...(insertable ? [{ id: "insert", label: "Insert into the open post", group: 1 } as const] : []),
          { id: "draft", label: "New draft from this", group: 1 },
          { id: "again", label: "Ask again", keys: "⌥R", group: 2 },
          { id: "again-small", label: "Ask again with the small model", group: 2 },
        ] satisfies RowAction[])
      : []),
    ...(answering ? [{ id: "stop", label: "Stop", group: 2 } as const] : []),
    { id: "new-chat", label: "New chat", group: 2 },
  ];
}

type KeyPress = { key: string; code: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };

/** Whether `event` is the press `keys` names. Letters go by the key's place: ⌥ turns the letter itself into another sign on a Mac. */
export function pressed(keys: string, event: KeyPress): boolean {
  if (keys.includes("⌘") !== (event.metaKey || event.ctrlKey) || keys.includes("⇧") !== event.shiftKey || keys.includes("⌥") !== event.altKey) return false;
  const key = keys.replace(/[⌘⇧⌥]/g, "");
  if (key === "↵") return event.key === "Enter";
  return event.code === (/\d/.test(key) ? `Digit${key}` : `Key${key}`);
}

/** The keys of `keys` one by one, for a row of keycaps: "⇧⌘C" is ⇧, ⌘ and C. */
export const keycaps = (keys: string): string[] => [...keys];

/** The actions whose words the box over the list names, in their order. */
export function matchingActions(actions: RowAction[], query: string): RowAction[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return actions.filter(({ label }) => words.every((word) => label.toLowerCase().includes(word)));
}
