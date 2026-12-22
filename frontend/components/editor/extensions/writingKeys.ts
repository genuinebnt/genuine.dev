import { Extension } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { itemDepth } from "../../../lib/editor/listItems";

/** Keys that work inside a block of text. */
export const WritingKeys = Extension.create({
  name: "writingKeys",

  addKeyboardShortcuts() {
    return {
      // A heading gives up its size before it joins the paragraph above, as a list item already gives up its bullet.
      Backspace: ({ editor }) => {
        const { selection } = editor.state;
        if (!(selection instanceof TextSelection) || !selection.empty) return false;
        if (selection.$from.parentOffset > 0 || selection.$from.parent.type.name !== "heading") return false;
        return editor.commands.setParagraph();
      },
      "Mod-Enter": ({ editor }) => {
        const { $from } = editor.state.selection;
        const depth = itemDepth($from);
        if (depth === null || $from.node(depth).type.name !== "taskItem") return false;
        return editor.commands.command(({ tr }) => (tr.setNodeAttribute($from.before(depth), "checked", !$from.node(depth).attrs.checked), true));
      },
    };
  },
});
