import { Extension, InputRule } from "@tiptap/core";

/** The curly form of a quote typed after `before`: an opening one at the start of a word, a closing one (or an apostrophe) elsewhere. */
export function curlyQuote(typed: '"' | "'", before: string): string {
  const opens = before === "" || /[\s([{\u2014\u2013-]$/.test(before);
  if (typed === '"') return opens ? "\u201C" : "\u201D";
  return opens ? "\u2018" : "\u2019";
}

/**
 * Straight quotes become curly as they are typed. Off until the workspace sets `storage.enabled` from Settings →
 * Writing defaults. Code blocks are left alone because ProseMirror runs input rules only in text that is not code.
 */
export const SmartQuotes = Extension.create({
  name: "smartQuotes",

  addStorage() {
    return { enabled: false };
  },

  addInputRules() {
    const { storage } = this;
    return [
      new InputRule({
        find: /["']$/,
        handler: ({ state, range, match }) => {
          if (!storage.enabled) return null;
          const typed = match[0] as '"' | "'";
          const before = state.doc.textBetween(Math.max(0, range.from - 1), range.from, "\n", "\n");
          state.tr.insertText(curlyQuote(typed, before), range.from, range.to);
          return undefined;
        },
      }),
    ];
  },
});
