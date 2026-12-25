import { runAction } from "../../lib/actions/registry";
import { adminLookupReferences, failureReason } from "../../lib/admin/client";
import { citationTie, linkedAddressIn, planCite } from "../../lib/editor/cite";
import { draftFromFound, lookupItemFor } from "../../lib/referenceLookup";
import { REFERENCE_LIMITS } from "../../lib/references";
import type { EditorSession } from "./useEditorSession";

/**
 * "Cite this" (AGENT-PLAN §64.3): the source the selection names (an address, a DOI, an arXiv id, or the link its
 * words carry) is looked up by the server, added to the post's references and tied to the passage it was written
 * in, which is what makes the reader show its citation mark. One Undo takes the row back out.
 */
export async function runCite(session: EditorSession, { from, to }: { from: number; to: number }): Promise<void> {
  const { editor, fields, notify } = session;
  if (!editor) return;
  const rows = fields.references;
  const selected = editor.state.doc.textBetween(from, to, " ");
  const plan = planCite(selected, linkedAddressIn(editor.state.doc, from, to), rows);

  if (plan.state === "none") {
    notify({ icon: "pointer", tone: "var(--warn)", text: "Select a link, a DOI or an arXiv id", detail: "or words that carry a link" });
    return;
  }
  if (plan.state === "listed") {
    notify({ icon: "check", tone: "var(--grn)", text: "Already in your references", detail: plan.url });
    return;
  }
  if (rows.length >= REFERENCE_LIMITS.count) {
    notify({ icon: "alert", tone: "var(--warn)", text: `A post lists at most ${REFERENCE_LIMITS.count} references` });
    return;
  }

  const { reference } = plan;
  const item = lookupItemFor(reference, "cite");
  let answer;
  try {
    answer = item ? (await adminLookupReferences([item]))[0] : undefined;
  } catch (error) {
    notify({ icon: "alert", tone: "var(--bad)", text: "The lookup did not answer", detail: failureReason(error, "Try again in a moment.") });
    return;
  }
  const found = answer?.status === "found";
  const tie = citationTie(editor.state.doc, from, to, selected);
  const draft = { ...draftFromFound(reference, answer), cite: tie?.cite ?? null };
  runAction("editor.setFields", { fields: { references: [...rows, draft] } });
  notify({
    icon: "quote",
    tone: found ? "var(--fnc)" : "var(--warn)",
    text: found ? `Added “${draft.title}”` : "Added, but its title could not be read",
    detail: [tie ? `tied to ¶ ${tie.paragraph}` : "not tied to a passage", found ? null : "check the title in References"].filter(Boolean).join(" · "),
    action: { label: "Undo", run: () => void runAction("editor.setFields", { fields: { references: rows } }) },
  });
}
