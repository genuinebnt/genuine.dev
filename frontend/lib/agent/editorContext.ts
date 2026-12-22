/** What the open editor hands the assistant: the draft with its metadata, and the selected words. */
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
  /** Read when a message is sent, so it is the draft as it is then. */
  markdown: () => string;
};

export type Selected = {
  from: number;
  to: number;
  /** The top-level block the selection starts in, counted from 1. */
  paragraph: number;
  text: string;
};

/** The chips of an open draft share this prefix, so an ask about the draft can put them back. */
export const DRAFT_CHIP = "draft:";

/** "¶ 4 · 2 sentences": how a selection is named on its chip and on "Ask about this". */
export function selectionLabel(paragraph: number, text: string): string {
  const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) ?? []).length);
  return `¶ ${paragraph} · ${sentences} sentence${sentences === 1 ? "" : "s"}`;
}

/** The draft as the assistant is given it: what it is, then its Markdown. */
export function draftText(draft: OpenDraft): string {
  const series = draft.seriesName.trim() && `${draft.seriesName.trim()}${draft.seriesPart.trim() ? `, part ${draft.seriesPart.trim()}` : ""}`;
  const facts = [
    ["Title", draft.title],
    ["Address", draft.slug],
    ["Status", draft.status],
    ["Kind", draft.kind],
    ["Tags", draft.tags],
    ["Summary", draft.summary],
    ["Series", series],
  ]
    .filter(([, value]) => value && value.trim())
    .map(([name, value]) => `${name}: ${value}`);
  return `The draft open in the editor:\n${facts.join("\n")}\n\n${draft.markdown()}`;
}

export function editorContext(draft: OpenDraft, selected: Selected | null): ContextItem[] {
  const items: ContextItem[] = [
    {
      id: `${DRAFT_CHIP}${draft.slug}`,
      label: `Draft · ${draft.title.trim() || "Untitled"}`,
      tip: `The whole draft and its title, tags and summary go with each message. Past ${CONTEXT_BUDGET_CHARS / 1000}k characters its start, headings and end go.`,
      text: () => draftText(draft),
    },
  ];
  if (selected && selected.text.trim()) {
    const cut = selected.text.length > QUOTE_CHARS ? `${selected.text.slice(0, QUOTE_CHARS)}…` : selected.text;
    items.push({
      id: `selection:${selected.from}-${selected.to}`,
      label: selectionLabel(selected.paragraph, selected.text),
      tip: "The words selected in the draft",
      text: () => `The words selected in the draft (paragraph ${selected.paragraph}):\n"""\n${cut}\n"""`,
    });
  }
  return items;
}
