import type { Editor } from "@tiptap/core";
import { runAction } from "../../lib/actions/registry";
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
  if (!page) session.notify({ icon: "alert", tone: "var(--warn)", text: "The page didn't say what it is called", detail: form === "title" ? "The link stays as it was" : "The address is used as the title" });
}

/** Puts the chosen form where the link stands now. The writer may have gone on typing elsewhere, so the cursor moves only if it was in the way. */
function replaceLink(session: EditorSession, editor: Editor, form: LinkForm, page: LookupAnswer | null): void {
  const link = pastedLinkIn(editor.state);
  if (!link) return;
  const line = lineOf(editor.state, link);
  if (form === "card" && line) {
    const [block] = session.renderer.parse(linkCard(link.url, page)).content ?? [];
    if (!block) return;
    const { doc, selection } = editor.state;
    const inLine = selection.from >= line.from && selection.to <= line.to;
    const isLast = doc.resolve(line.to).nodeAfter === null;
    editor.commands.dropPastedLink();
    const placed = runAction("editor.putIn", { ...line, content: isLast ? [block, { type: "paragraph" }] : [block], stay: true });
    if (placed.ok && inLine) runAction("editor.goTo", { pos: line.from + (editor.state.doc.nodeAt(line.from)?.nodeSize ?? 0) });
    return;
  }
  const marks = editor.state.doc.nodeAt(link.from)?.marks.map((mark) => mark.toJSON());
  editor.commands.dropPastedLink();
  if (page) runAction("editor.putIn", { from: link.from, to: link.to, content: [{ type: "text", text: page.title, marks }], stay: true });
}
