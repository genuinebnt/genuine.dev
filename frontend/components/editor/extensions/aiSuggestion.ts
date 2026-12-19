import { Extension, type JSONContent } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { DiffOp } from "../../../lib/editor/wordDiff";

/**
 * AI suggestions shown in the text before they're taken (the board's "AI rewrite on a
 * selection" and "continue writing"):
 *
 * - a **rewrite** of a range: only the words that change, the old ones struck through and the new
 *   ones after them, and a card with Accept (⌘↵), Discard and Tweak;
 * - **ghost text** at the cursor: a continuation in grey, taken with Tab.
 *
 * The suggestion lives in plugin state, not the document, so it never reaches a save or the
 * undo history until it's accepted. Editing the suggested range drops it.
 */

export type Rewrite = {
  from: number;
  to: number;
  /** The new text as the editor's inline content (read from the AI's Markdown). */
  content: JSONContent[];
  /** Plain text of the new content, for the inline preview. */
  text: string;
  /** What produced it, e.g. "Shorten", and the word delta for the card's heading. */
  action: string;
  /** The words that change, from comparing the old text with `text`; without it the whole range is struck. */
  ops?: DiffOp[];
  /** The kind of rewrite and the author's tweaks so far ("shorter", "plainer"), so a tweak asks again from the original. */
  request?: { kind: string; tweaks: string[] };
};

export type Ghost = { pos: number; text: string };

export type AiSuggestionState = { rewrite: Rewrite | null; ghost: Ghost | null };

export const aiSuggestionKey = new PluginKey<AiSuggestionState>("aiSuggestion");

type Meta = Partial<AiSuggestionState>;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    aiSuggestion: {
      showRewrite: (rewrite: Rewrite) => ReturnType;
      showGhost: (ghost: Ghost) => ReturnType;
      acceptRewrite: () => ReturnType;
      acceptGhost: () => ReturnType;
      dismissSuggestion: () => ReturnType;
    };
  }
}

export function aiSuggestion(state: EditorState): AiSuggestionState {
  return aiSuggestionKey.getState(state) ?? { rewrite: null, ghost: null };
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
export function diffDecorations(state: EditorState, rewrite: Rewrite, ops: DiffOp[]): Decoration[] {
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
      decorations.push(Decoration.widget(at.end(offset), () => insertedSpan(op.text), { side: 1, key: `ins-${offset}-${op.text}` }));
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

export const AiSuggestion = Extension.create({
  name: "aiSuggestion",

  addCommands() {
    return {
      showRewrite:
        (rewrite) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { rewrite, ghost: null } satisfies Meta);
          return true;
        },
      showGhost:
        (ghost) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { ghost, rewrite: null } satisfies Meta);
          return true;
        },
      acceptRewrite:
        () =>
        ({ state, chain }) => {
          const { rewrite } = aiSuggestion(state);
          if (!rewrite) return false;
          return chain()
            .setMeta(aiSuggestionKey, { rewrite: null } satisfies Meta)
            .insertContentAt({ from: rewrite.from, to: rewrite.to }, rewrite.content)
            .run();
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
          if (!current.rewrite && !current.ghost) return false;
          if (dispatch) tr.setMeta(aiSuggestionKey, { rewrite: null, ghost: null } satisfies Meta);
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.acceptGhost(),
      "Mod-Enter": () => this.editor.commands.acceptRewrite(),
      Escape: () => this.editor.commands.dismissSuggestion(),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<AiSuggestionState>({
        key: aiSuggestionKey,
        state: {
          init: () => ({ rewrite: null, ghost: null }),
          apply(tr, value) {
            const meta = tr.getMeta(aiSuggestionKey) as Meta | undefined;
            let next = meta ? { ...value, ...meta } : value;
            if (!tr.docChanged || meta) return next;
            // Typing anywhere drops ghost text (it continued the old cursor position); a
            // rewrite survives edits elsewhere but not inside the text it would replace.
            let rewrite = next.rewrite;
            if (rewrite) {
              let { from, to } = rewrite;
              let touched = false;
              for (const map of tr.mapping.maps) {
                map.forEach((start, end) => {
                  if (start < to && end > from) touched = true;
                });
                from = map.map(from, 1);
                to = map.map(to, -1);
              }
              rewrite = touched || to <= from ? null : { ...rewrite, from, to };
            }
            next = { rewrite, ghost: null };
            return next;
          },
        },
        props: {
          decorations(state) {
            const { rewrite, ghost } = aiSuggestion(state);
            const decorations: Decoration[] = [];
            if (rewrite?.ops) {
              decorations.push(...diffDecorations(state, rewrite, rewrite.ops));
            } else if (rewrite) {
              decorations.push(Decoration.inline(rewrite.from, rewrite.to, { class: "ai-del" }));
              decorations.push(Decoration.widget(rewrite.to, () => insertedSpan(rewrite.text), { side: 1, key: `ins-${rewrite.text}` }));
            }
            if (ghost) decorations.push(Decoration.widget(ghost.pos, () => ghostSpan(ghost.text), { side: 1, key: `ghost-${ghost.text}` }));
            return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
          },
        },
      }),
    ];
  },
});
