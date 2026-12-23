/** What the open editor hands the assistant: the draft with its metadata, and the selected words. */
import { plural } from "../plural";
import { CONTEXT_BUDGET_CHARS } from "./composer";
import { QUOTE_CHARS } from "./attached";
import type { ContextItem } from "./context";

export type OpenDraft = {
  /** Empty while a new document has not been saved. */
  slug: string;
  title: string;
  status: string;
  kind: string;
  summary: string;
  /** As typed, comma separated. */
  tags: string;
  seriesName: string;
  seriesPart: string;
  /** Whether it was imported and not published since, so its words may be someone else's. */
  outside: () => boolean;
  /** Read when a message is sent, so it is the draft as it is then. */
  markdown: () => string;
};

/** Where the owner is in the text. A selection of nothing is a caret. */
export type EditorPlace = {
  from: number;
  to: number;
  /** The selected words, empty for a caret. */
  selected: string;
  /** The block the caret or the start of the selection is in. */
  block: string;
  /** Which top-level block that is, counting from 1, and how many the draft has. */
  blockNumber: number;
  blockCount: number;
};

/** The chips of an open draft share this prefix, so an ask about the draft can put them back. */
export const DRAFT_CHIP = "draft:";

/** A longer block is cut: the whole draft is sent anyway, so the caret's place only has to be findable in it. */
const BLOCK_CHARS = 400;

const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit)}…` : text);

/** "¶ 4 · 2 sentences": how a selection is named on its chip and on "Ask about this". */
export function selectionLabel(paragraph: number, text: string): string {
  const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) ?? []).length);
  return `¶ ${paragraph} · ${plural(sentences, "sentence")}`;
}

/** Where the caret is, so that "here" means something; a selection has its own chip. */
function caretLine(place: EditorPlace): string {
  const where = `block ${place.blockNumber} of ${place.blockCount}`;
  const block = cut(place.block.trim(), BLOCK_CHARS);
  return block ? `Cursor is in ${where}: "${block}"` : `Cursor is in ${where}, an empty block`;
}

/** The draft as the assistant is given it: what it is, where the caret stands, then its Markdown. */
export function draftText(draft: OpenDraft, place: EditorPlace | null = null): string {
  const series = draft.seriesName.trim() && `${draft.seriesName.trim()}${draft.seriesPart.trim() ? `, part ${draft.seriesPart.trim()}` : ""}`;
  const facts = [
    ["Title", draft.title],
    ["Address", draft.slug || "not saved yet, no slug"],
    ["Status", draft.status],
    ["Kind", draft.kind],
    ["Tags", draft.tags],
    ["Summary", draft.summary],
    ["Series", series],
  ]
    .filter(([, value]) => value && value.trim())
    .map(([name, value]) => `${name}: ${value}`);
  if (place && !place.selected.trim()) facts.push(caretLine(place));
  return `The draft open in the editor:\n${facts.join("\n")}\n\n${draft.markdown()}`;
}

/** `place` is asked again when a message is sent, so the caret is where it is then. */
export function editorContext(draft: OpenDraft, place: () => EditorPlace | null): ContextItem[] {
  const items: ContextItem[] = [
    {
      id: `${DRAFT_CHIP}${draft.slug}`,
      label: `Draft · ${draft.title.trim() || "Untitled"}`,
      tip: `The whole draft and its title, tags and summary go with each message. Past ${CONTEXT_BUDGET_CHARS / 1000}k characters its start, headings and end go.`,
      text: () => draftText(draft, place()),
      outside: draft.outside,
      open: draft.slug ? { document: draft.slug } : undefined,
    },
  ];
  const now = place();
  if (now && now.selected.trim()) {
    const words = cut(now.selected, QUOTE_CHARS);
    items.push({
      id: `selection:${now.from}-${now.to}`,
      label: selectionLabel(now.blockNumber, now.selected),
      tip: "The words selected in the draft",
      outside: draft.outside,
      text: () => `The words selected in the draft (block ${now.blockNumber} of ${now.blockCount}):\n"""\n${words}\n"""`,
    });
  }
  return items;
}
