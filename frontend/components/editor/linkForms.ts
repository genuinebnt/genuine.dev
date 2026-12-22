import type { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import { adminLookupReferences } from "../../lib/admin/client";
import { lineOf, linkCard, type LinkForm } from "../../lib/editor/pastedLink";
import type { LookupAnswer } from "../../lib/referenceLookup";
import { pastedLinkIn } from "./extensions/pastedLink";
import type { EditorSession } from "./useEditorSession";

const askPage = (url: string): Promise<LookupAnswer | null> =>
  adminLookupReferences([{ key: "link", source: "page", value: url }]).then(
    ([answer]) => (answer?.status === "found" ? answer : null),
    () => null,
  );

/** Asks the page of the link that is waiting (`askPastedLink`, `askLink`) what it is called, and puts the chosen form in its place. */
export async function giveLinkForm(session: EditorSession, editor: Editor, form: Exclude<LinkForm, "keep">): Promise<void> {
  const asked = pastedLinkIn(editor.state);
  if (!asked) return;
  const page = await askPage(asked.url);
  if (editor.isDestroyed) return;
  replaceLink(session, editor, form, page);
  if (!page) session.notify({ icon: "!", tone: "var(--warn)", text: "The page didn't say what it is called", detail: form === "title" ? "The link stays as it was" : "The address is used as the title" });
}

/** Puts the chosen form where the link stands now. The writer may have gone on typing elsewhere, so the cursor moves only if it was in the way. */
function replaceLink(session: EditorSession, editor: Editor, form: LinkForm, page: LookupAnswer | null): void {
  const link = pastedLinkIn(editor.state);
  if (!link) return;
  const line = lineOf(editor.state, link);
  if (form === "card" && line) {
    const [block] = session.renderer.parse(linkCard(link.url, page)).content ?? [];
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
