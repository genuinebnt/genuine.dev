import { Extension, type JSONContent } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * AI suggestions shown in the text before they're taken (the board's "AI rewrite on a
 * selection" and "continue writing"):
 *
 * - a **rewrite** of a range: the old text struck through, the new text after it, and a card
 *   with Accept (⌘↵) and Discard;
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
            if (rewrite) {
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
