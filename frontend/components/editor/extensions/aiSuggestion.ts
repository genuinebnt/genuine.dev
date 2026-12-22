import { Extension, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { recordOutcome } from "../../../lib/admin/outcomes";
import { diffWords, type DiffOp } from "../../../lib/editor/wordDiff";

/**
 * AI suggestions shown in the text before they're taken (the board's "Editor · block diff" and "continue
 * writing"):
 *
 * - **rewrites**: one per block (or per selected range inside a block), each a word-level diff the
 *   author accepts, rejects or tweaks on its own. A block edited since the proposal was made is marked
 *   out of date, with the diff taken against what is there now; the other blocks are unaffected;
 * - **ghost text** at the cursor: a continuation in grey, taken with Tab.
 *
 * Suggestions live in plugin state, not the document, so they never reach a save or the undo history
 * until accepted. Each accepted block is its own undo step.
 */

export type DiffLayout = "inline" | "side";

export type Rewrite = {
  id: string;
  from: number;
  to: number;
  /** The new text as the editor's inline content (read from the AI's Markdown). */
  content: JSONContent[];
  /** Plain text of the new content, for the diff. */
  text: string;
  /** The text of the range when the proposal was made; a range that no longer reads this is out of date. */
  original: string;
  /** What produced it: "Shorten", "Rewrite", "Review" ... */
  kind: string;
  /** What the model was told, so Tweak asks again from the text now there. Proposals that were not asked for in words (a review finding) have none and cannot be tweaked. */
  instruction?: string;
  /** The author's tweaks so far ("shorter", "plainer"), so a tweak asks again from the current text. */
  tweaks: string[];
  /** The words that change between the text now in the range and `text`. */
  ops: DiffOp[];
  /** The author edited the range after the proposal was made. */
  stale: boolean;
  /** What a check found wrong with the answer ("this changes more than comments"); the card says so and Accept stays the author's call. */
  warning?: string;
};

export type Ghost = { pos: number; text: string };

export type AiSuggestionState = { rewrites: Rewrite[]; layout: DiffLayout; ghost: Ghost | null };

export const aiSuggestionKey = new PluginKey<AiSuggestionState>("aiSuggestion");

type Meta = {
  /** Replaces every rewrite. */
  set?: Rewrite[];
  /** Adds a rewrite, or replaces the one with the same id. */
  put?: Rewrite;
  remove?: string[];
  layout?: DiffLayout;
  ghost?: Ghost | null;
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    aiSuggestion: {
      showRewrites: (rewrites: Rewrite[]) => ReturnType;
      putRewrite: (rewrite: Rewrite) => ReturnType;
      /** Takes one rewrite (the one with `id`, else the one the caret is in, else the first). */
      acceptRewrite: (id?: string) => ReturnType;
      rejectRewrite: (id: string) => ReturnType;
      setDiffLayout: (layout: DiffLayout) => ReturnType;
      showGhost: (ghost: Ghost) => ReturnType;
      acceptGhost: () => ReturnType;
      /** Drops every rewrite and the ghost text. */
      dismissSuggestion: () => ReturnType;
    };
  }
}

const EMPTY: AiSuggestionState = { rewrites: [], layout: "inline", ghost: null };

export function aiSuggestion(state: EditorState): AiSuggestionState {
  return aiSuggestionKey.getState(state) ?? EMPTY;
}

let nextId = 0;

/** A rewrite of `from`–`to` to `content`, with its diff against the text there now. */
export function createRewrite(
  doc: ProseNode,
  part: { from: number; to: number; content: JSONContent[]; kind: string; instruction?: string; tweaks?: string[]; warning?: string },
): Rewrite {
  const original = doc.textBetween(part.from, part.to);
  const text = part.content.map((node) => node.text ?? "").join("");
  nextId += 1;
  return { id: `rw-${nextId}`, ...part, tweaks: part.tweaks ?? [], text, original, ops: diffWords(original, text), stale: false };
}

/** The rewrite with the caret (or selection start) inside it, else the first. */
function pickRewrite(state: EditorState, id?: string): Rewrite | undefined {
  const { rewrites } = aiSuggestion(state);
  if (id) return rewrites.find((rewrite) => rewrite.id === id);
  const caret = state.selection.from;
  return rewrites.find((rewrite) => caret >= rewrite.from && caret <= rewrite.to) ?? rewrites[0];
}

/** A rewrite carried through a transaction: the range follows the edits, and an edit inside it marks it out of date. */
export function carried(rewrite: Rewrite, tr: Transaction): Rewrite | null {
  let { from, to } = rewrite;
  for (const map of tr.mapping.maps) {
    from = map.map(from, -1);
    to = map.map(to, 1);
  }
  const { doc } = tr;
  // Replacing the whole draft collapses a range to the document level: its words are gone, and there is no block to put a card after.
  const $from = to > from ? doc.resolve(from) : null;
  if (!$from?.parent.isTextblock || !$from.sameParent(doc.resolve(to))) return null;
  const current = doc.textBetween(from, to);
  const stale = current !== rewrite.original;
  return { ...rewrite, from, to, stale, ops: stale ? diffWords(current, rewrite.text) : rewrite.ops };
}

/** Where each character of the text between `from` and `to` sits in the document. */
function textPositions(state: EditorState, from: number, to: number) {
  const runs: { pos: number; length: number }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return;
    const start = Math.max(pos, from);
    const end = Math.min(pos + node.nodeSize, to);
    if (end > start) runs.push({ pos: start, length: end - start });
  });
  /** The position of character `offset`, or of the end of the text when it is past the last one. */
  const start = (offset: number) => {
    let left = offset;
    for (const run of runs) {
      if (left < run.length) return run.pos + left;
      left -= run.length;
    }
    return runs.length ? runs[runs.length - 1].pos + runs[runs.length - 1].length : from;
  };
  /** The position just after character `offset - 1`. */
  const end = (offset: number) => {
    if (offset <= 0) return from;
    let left = offset;
    for (const run of runs) {
      if (left <= run.length) return run.pos + left;
      left -= run.length;
    }
    return to;
  };
  return { start, end };
}

/** The decorations for a rewrite shown as a word-level diff. */
export function diffDecorations(state: EditorState, rewrite: Pick<Rewrite, "from" | "to"> & { id?: string }, ops: DiffOp[]): Decoration[] {
  const at = textPositions(state, rewrite.from, rewrite.to);
  const decorations: Decoration[] = [];
  let offset = 0;
  for (const op of ops) {
    if (op.op === "del") {
      const from = at.start(offset);
      const to = at.end(offset + op.text.length);
      if (to > from) decorations.push(Decoration.inline(from, to, { class: "ai-del" }));
      offset += op.text.length;
    } else if (op.op === "ins") {
      decorations.push(Decoration.widget(at.end(offset), () => insertedSpan(op.text), { side: 1, key: `ins-${rewrite.id ?? ""}-${offset}-${op.text}` }));
    } else {
      offset += op.text.length;
    }
  }
  return decorations;
}

function insertedSpan(text: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "ai-ins";
  span.textContent = text;
  return span;
}

function ghostSpan(text: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "ghosttx";
  span.textContent = text;
  const kbd = document.createElement("kbd");
  kbd.textContent = "Tab";
  span.appendChild(kbd);
  return span;
}

/** The empty box a rewrite's card is rendered into, in the flow right after its block. */
function cardSlot(id: string): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "ag-slot";
  slot.dataset.aiPart = id;
  return slot;
}

/** The empty box the ghost text's Accept and Next buttons are rendered into, in the flow after the block it continues. */
function ghostSlot(): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "ag-slot";
  slot.dataset.aiGhost = "";
  return slot;
}

/** The position after the text block holding `pos`, where the card sits so it pushes the next block down instead of covering it. */
function afterBlock(state: EditorState, pos: number): number {
  return state.doc.resolve(pos).after();
}

export const AiSuggestion = Extension.create({
  name: "aiSuggestion",

  addCommands() {
    return {
      showRewrites:
        (rewrites) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { set: rewrites, ghost: null } satisfies Meta);
          return true;
        },
      putRewrite:
        (rewrite) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { put: rewrite, ghost: null } satisfies Meta);
          return true;
        },
      acceptRewrite:
        (id) =>
        ({ state, chain, dispatch }) => {
          const rewrite = pickRewrite(state, id);
          if (!rewrite) return false;
          if (dispatch) recordOutcome(rewrite.kind, "accepted");
          return chain()
            .command(({ tr }) => {
              // One undo step per block, even when several are accepted in a row.
              closeHistory(tr);
              return true;
            })
            .setMeta(aiSuggestionKey, { remove: [rewrite.id] } satisfies Meta)
            .insertContentAt({ from: rewrite.from, to: rewrite.to }, rewrite.content)
            .run();
        },
      rejectRewrite:
        (id) =>
        ({ state, tr, dispatch }) => {
          if (dispatch) {
            const rewrite = aiSuggestion(state).rewrites.find((one) => one.id === id);
            if (rewrite) recordOutcome(rewrite.kind, "rejected");
            tr.setMeta(aiSuggestionKey, { remove: [id] } satisfies Meta);
          }
          return true;
        },
      setDiffLayout:
        (layout) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { layout } satisfies Meta);
          return true;
        },
      showGhost:
        (ghost) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { ghost, set: [] } satisfies Meta);
          return true;
        },
      acceptGhost:
        () =>
        ({ state, tr, dispatch }) => {
          const { ghost } = aiSuggestion(state);
          if (!ghost) return false;
          if (dispatch) tr.insertText(ghost.text, ghost.pos).setMeta(aiSuggestionKey, { ghost: null } satisfies Meta);
          return true;
        },
      dismissSuggestion:
        () =>
        ({ state, tr, dispatch }) => {
          const current = aiSuggestion(state);
          if (current.rewrites.length === 0 && !current.ghost) return false;
          if (dispatch) {
            for (const rewrite of current.rewrites) recordOutcome(rewrite.kind, "rejected");
            tr.setMeta(aiSuggestionKey, { set: [], ghost: null } satisfies Meta);
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.acceptGhost(),
      "Mod-Enter": () => this.editor.commands.acceptRewrite(),
      "Mod-Shift-Enter": () => {
        const ids = [...aiSuggestion(this.editor.state).rewrites].reverse().map((rewrite) => rewrite.id);
        // Last block first, so taking one never moves the range of the next.
        for (const id of ids) this.editor.commands.acceptRewrite(id);
        return ids.length > 0;
      },
      Escape: () => {
        const { state } = this.editor;
        const { rewrites } = aiSuggestion(state);
        const caret = state.selection.from;
        const here = rewrites.length > 1 ? rewrites.find((rewrite) => caret >= rewrite.from && caret <= rewrite.to) : undefined;
        return here ? this.editor.commands.rejectRewrite(here.id) : this.editor.commands.dismissSuggestion();
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<AiSuggestionState>({
        key: aiSuggestionKey,
        state: {
          init: () => EMPTY,
          apply(tr, value) {
            const meta = tr.getMeta(aiSuggestionKey) as Meta | undefined;
            // Typing anywhere drops ghost text (it continued the old cursor position); a rewrite follows the
            // edits and is marked out of date when one lands inside it.
            let rewrites = tr.docChanged ? value.rewrites.flatMap((rewrite) => carried(rewrite, tr) ?? []) : value.rewrites;
            let ghost = tr.docChanged ? null : value.ghost;
            let layout = value.layout;
            if (meta) {
              if (meta.set) rewrites = meta.set;
              if (meta.put) {
                const put = meta.put;
                rewrites = [...rewrites.filter((rewrite) => rewrite.id !== put.id), put].sort((a, b) => a.from - b.from);
              }
              if (meta.remove) rewrites = rewrites.filter((rewrite) => !meta.remove?.includes(rewrite.id));
              if (meta.layout) layout = meta.layout;
              if (meta.ghost !== undefined) ghost = meta.ghost;
            }
            return { rewrites, layout, ghost };
          },
        },
        props: {
          decorations(state) {
            const { rewrites, layout, ghost } = aiSuggestion(state);
            const decorations: Decoration[] = [];
            for (const rewrite of rewrites) {
              if (layout === "inline") decorations.push(...diffDecorations(state, rewrite, rewrite.ops));
              else decorations.push(Decoration.inline(rewrite.from, rewrite.to, { class: "ai-target" }));
              decorations.push(
                Decoration.widget(afterBlock(state, rewrite.to), () => cardSlot(rewrite.id), {
                  side: 1,
                  key: `slot-${rewrite.id}`,
                  // The card holds inputs and buttons; the editor must not take their keys or clicks.
                  stopEvent: () => true,
                  ignoreSelection: true,
                }),
              );
            }
            if (ghost) {
              decorations.push(Decoration.widget(ghost.pos, () => ghostSpan(ghost.text), { side: 1, key: `ghost-${ghost.text}` }));
              decorations.push(
                Decoration.widget(afterBlock(state, ghost.pos), ghostSlot, { side: 1, key: "ghost-slot", stopEvent: () => true, ignoreSelection: true }),
              );
            }
            return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
          },
        },
      }),
    ];
  },
});
