import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { TriggerStorage } from "./suggestions";

/** An address in the text, the words it stands under (itself, when just pasted) and whether its page has been asked what it is called. */
export type PastedLinkState = { from: number; to: number; url: string; words: string; asked: boolean };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pastedLink: {
      /** Pastes `url` as a link to itself and offers its other forms. */
      pasteLink: (url: string) => ReturnType;
      /** The offer was taken: the address waits, marked, for what its page says. */
      askPastedLink: () => ReturnType;
      /** The same for the link that is at `from`, whenever it was made. */
      askLink: (link: { from: number; to: number; url: string }) => ReturnType;
      /** Leaves the text as it is. */
      dropPastedLink: () => ReturnType;
    };
  }
  interface Storage {
    pastedLink: TriggerStorage;
  }
}

const key = new PluginKey<PastedLinkState | null>("pastedLink");

export const pastedLinkIn = (state: EditorState): PastedLinkState | null => key.getState(state) ?? null;

/**
 * An address pasted on its own is offered as its page's title, a card or a video (`PasteAsMenu`). The offer lasts while the
 * cursor stays right after the address; once taken, the address is followed through other edits until it is replaced, and let
 * go if it is changed or deleted.
 */
export const PastedLink = Extension.create<object, TriggerStorage>({
  name: "pastedLink",
  // Its keys come before those that act on blocks, as an open menu's must.
  priority: 1000,

  addStorage() {
    return { onKeyDown: () => false };
  },

  addCommands() {
    return {
      pasteLink:
        (url) =>
        ({ tr, dispatch, state }) => {
          if (!dispatch) return true;
          const { from } = tr.selection;
          tr.replaceSelectionWith(state.schema.text(url, [...tr.selection.$from.marks(), state.schema.marks.link.create({ href: url })]), false);
          tr.setMeta(key, { from, to: from + url.length, url, words: url, asked: false }).scrollIntoView();
          return true;
        },
      askPastedLink:
        () =>
        ({ tr, dispatch, state }) => {
          const link = pastedLinkIn(state);
          if (link && dispatch) tr.setMeta(key, { ...link, asked: true });
          return link !== null;
        },
      askLink:
        ({ from, to, url }) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(key, { from, to, url, words: tr.doc.textBetween(from, to), asked: true });
          return true;
        },
      dropPastedLink:
        () =>
        ({ tr, dispatch, state }) => {
          if (dispatch) tr.setMeta(key, null);
          return pastedLinkIn(state) !== null;
        },
    };
  },

  addProseMirrorPlugins() {
    const { editor, storage } = this;
    return [
      new Plugin<PastedLinkState | null>({
        key,
        state: {
          init: () => null,
          apply(tr, held, _old, next) {
            const set = tr.getMeta(key) as PastedLinkState | null | undefined;
            if (set !== undefined) return set;
            if (!held) return null;
            const link = tr.docChanged ? { ...held, from: tr.mapping.map(held.from, 1), to: tr.mapping.map(held.to, -1) } : held;
            if (next.doc.textBetween(link.from, Math.max(link.from, link.to)) !== link.words) return null;
            if (!link.asked && !(next.selection.empty && next.selection.from === link.to)) return null;
            return link;
          },
        },
        props: {
          decorations(state) {
            const link = pastedLinkIn(state);
            return link?.asked ? DecorationSet.create(state.doc, [Decoration.inline(link.from, link.to, { class: "ed-asking" })]) : null;
          },
          handleKeyDown(view, event) {
            const link = pastedLinkIn(view.state);
            if (!link || link.asked) return false;
            if (event.key === "Escape") return editor.commands.dropPastedLink();
            return storage.onKeyDown(event);
          },
        },
      }),
    ];
  },
});
