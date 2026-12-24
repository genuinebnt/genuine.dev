"use client";

import { useId } from "react";
import { useEditorState } from "@tiptap/react";
import { formLabel, formsFor, lineOf, type LinkForm } from "../../lib/editor/pastedLink";
import { MenuGroup, MenuRow } from "../ui/MenuRow";
import type { MenuIconName } from "../ui/menuIcons";
import Sheet from "../ui/Sheet";
import { caretRect, useActiveDescendant, useMenuKeys } from "./CanvasMenus";
import { pastedLinkIn } from "./extensions/pastedLink";
import { giveLinkForm } from "./linkForms";
import { Popover } from "./Popover";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";

type Editor = NonNullable<EditorSession["editor"]>;

const FORM_ICONS: Record<LinkForm, MenuIconName> = { title: "text", card: "aside", keep: "link" };

/** What a pasted address can be: its page's title, a card (which plays a video), or itself (drawing: "Paste a link"). */
export function PasteAsMenu({ session, editor }: { session: EditorSession; editor: Editor }) {
  const link = useEditorState({ editor, selector: ({ editor: e }) => pastedLinkIn(e.state) });
  const phone = usePhoneEditor();
  const open = link !== null && !link.asked;
  const forms = open ? formsFor(link.url, lineOf(editor.state, link) !== null) : [];
  const listId = useId();

  const choose = async (index: number) => {
    const form = forms[index];
    if (!form || !link) return;
    if (form === "keep") {
      editor.chain().dropPastedLink().focus().run();
      return;
    }
    editor.chain().askPastedLink().focus().run();
    await giveLinkForm(session, editor, form);
  };
  const [active, setActive] = useMenuKeys(editor.storage.pastedLink, forms.length, (index) => void choose(index), link?.url ?? "");
  useActiveDescendant(editor, listId, open && !phone ? `${listId}-${active}` : null);

  const rows = forms.map((form, index) => (
    <MenuRow
      key={form}
      id={`${listId}-${index}`}
      icon={FORM_ICONS[form]}
      keys={phone ? undefined : form === "keep" ? "esc" : active === index ? "↵" : undefined}
      role="option"
      tabIndex={phone ? 0 : -1}
      aria-selected={active === index}
      className={active === index ? "on" : undefined}
      onMouseMove={() => active !== index && setActive(index)}
      onClick={() => void choose(index)}
    >
      {link && formLabel(form, link.url)}
    </MenuRow>
  ));
  if (phone) {
    return (
      <Sheet open={open} onClose={() => editor.commands.dropPastedLink()} title="Paste as">
        <div className="ed-sheet-rows" role="listbox" aria-label="Paste as">
          {rows}
        </div>
      </Sheet>
    );
  }
  if (!open) return null;
  return (
    <Popover anchor={() => caretRect(editor, link.from)} onClose={() => editor.commands.dropPastedLink()} className="ed-list ed-blockmenu">
      <MenuGroup>Paste as</MenuGroup>
      <div role="listbox" id={listId} aria-label="Paste as">
        {rows}
      </div>
    </Popover>
  );
}
