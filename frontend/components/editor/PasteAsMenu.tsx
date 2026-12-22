"use client";

import { useId } from "react";
import { useEditorState } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { adminLookupReferences } from "../../lib/admin/client";
import { FORM_LABEL, formsFor, lineOf, linkBlock, type LinkForm } from "../../lib/editor/pastedLink";
import type { LookupAnswer } from "../../lib/referenceLookup";
import Sheet from "../ui/Sheet";
import { caretRect, useActiveDescendant, useMenuKeys } from "./CanvasMenus";
import { pastedLinkIn } from "./extensions/pastedLink";
import { Popover } from "./Popover";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";

type Editor = NonNullable<EditorSession["editor"]>;

const askPage = (url: string): Promise<LookupAnswer | null> =>
  adminLookupReferences([{ key: "link", source: "page", value: url }]).then(
    ([answer]) => (answer?.status === "found" ? answer : null),
    () => null,
  );

/** Puts the chosen form where the address stands now. The writer may have gone on typing elsewhere, so the cursor moves only if it was in the way. */
function replaceLink(session: EditorSession, editor: Editor, form: LinkForm, page: LookupAnswer | null): void {
  const link = pastedLinkIn(editor.state);
  if (!link) return;
  const line = lineOf(editor.state, link);
  if (form !== "title" && line) {
    const [block] = session.renderer.parse(linkBlock(form === "video" ? "video" : "card", link.url, page)).content ?? [];
    if (!block) return;
    editor
      .chain()
      .dropPastedLink()
      .command(({ tr }) => {
        const inLine = tr.selection.from >= line.from && tr.selection.to <= line.to;
        const node = tr.doc.type.schema.nodeFromJSON(block);
        tr.replaceWith(line.from, line.to, node);
        const after = line.from + node.nodeSize;
        if (!tr.doc.resolve(after).nodeAfter) tr.insert(after, tr.doc.type.schema.nodes.paragraph.create());
        if (inLine) tr.setSelection(Selection.near(tr.doc.resolve(after)));
        return true;
      })
      .run();
    return;
  }
  editor
    .chain()
    .dropPastedLink()
    .command(({ tr, state }) => {
      if (page) tr.replaceWith(link.from, link.to, state.schema.text(page.title, tr.doc.nodeAt(link.from)?.marks));
      return true;
    })
    .run();
}

/** What a pasted address can be: its page's title, a card, a video, or itself (drawing: "Paste a link"). */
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
    const page = await askPage(link.url);
    if (editor.isDestroyed) return;
    replaceLink(session, editor, form, page);
    if (!page) session.notify({ icon: "!", tone: "var(--warn)", text: "The page didn't say what it is called", detail: form === "title" ? "The address stays as it was" : "The address is used as the title" });
  };
  const [active, setActive] = useMenuKeys(editor.storage.pastedLink, forms.length, (index) => void choose(index), link?.url ?? "");
  useActiveDescendant(editor, listId, open && !phone ? `${listId}-${active}` : null);

  const rows = forms.map((form, index) => (
    <button key={form} id={`${listId}-${index}`} type="button" role="option" tabIndex={phone ? 0 : -1} aria-selected={active === index} className={active === index ? "on" : ""} onMouseMove={() => active !== index && setActive(index)} onClick={() => void choose(index)}>
      {FORM_LABEL[form]}
      {!phone && (form === "keep" ? <kbd>esc</kbd> : active === index && <kbd aria-hidden="true">↵</kbd>)}
    </button>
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
      <div className="mg">Paste as</div>
      <div role="listbox" id={listId} aria-label="Paste as">
        {rows}
      </div>
    </Popover>
  );
}
