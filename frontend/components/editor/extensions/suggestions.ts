import { Extension, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion from "@tiptap/suggestion";

/** What a typed trigger (`/`, `[[`) hands the menu it opens. */
export type TypedTrigger = {
  query: string;
  range: Range;
  /** Where the trigger is on screen, for placing the menu. */
  rect: DOMRect | null;
};

export type TriggerOptions = {
  /** Called as the trigger opens, changes and closes (with null). */
  onChange: (trigger: TypedTrigger | null) => void;
};

/** The open menu's key handler (arrows, Enter, Tab), set by the menu while it's mounted.
 *  Returns true when it used the key. */
export type TriggerStorage = { onKeyDown: (event: KeyboardEvent) => boolean };

declare module "@tiptap/core" {
  interface Storage {
    slashTrigger: TriggerStorage;
    wikilinkTrigger: TriggerStorage;
  }
}

function typedTrigger(name: string, char: string, allowSpaces: boolean) {
  const pluginKey = new PluginKey(name);
  return Extension.create<TriggerOptions, TriggerStorage>({
    name,
    addOptions() {
      return { onChange: () => {} };
    },
    addStorage() {
      return { onKeyDown: () => false };
    },
    addProseMirrorPlugins() {
      const { onChange } = this.options;
      const storage = this.storage;
      return [
        Suggestion({
          editor: this.editor,
          pluginKey,
          char,
          allowSpaces,
          allowedPrefixes: null,
          // The menu inserts through its own commands; nothing happens on the plugin's.
          command: () => {},
          render: () => ({
            onStart: (props) => onChange({ query: props.query, range: props.range, rect: props.clientRect?.() ?? null }),
            onUpdate: (props) => onChange({ query: props.query, range: props.range, rect: props.clientRect?.() ?? null }),
            onExit: () => onChange(null),
            onKeyDown: ({ event }) => storage.onKeyDown(event),
          }),
        }),
      ];
    },
  });
}

/** `/` opens the block menu. */
export const SlashTrigger = typedTrigger("slashTrigger", "/", false);

/** `[[` opens the wikilink picker. */
export const WikilinkTrigger = typedTrigger("wikilinkTrigger", "[[", true);
