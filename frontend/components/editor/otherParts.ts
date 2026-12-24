import { undoChange } from "../../lib/agent/journal";
import { rewordInPart } from "../../lib/editor/otherPart";
import { failureWords } from "../../lib/failureWords";
import { plural } from "../../lib/plural";
import type { EditorSession } from "./useEditorSession";

/** Changes a wording in another part of the series, says where it went and offers it back. True when it was changed. */
export async function rewordPart(session: EditorSession, change: { slug: string; part: number; find: string; with: string }): Promise<boolean> {
  const refused = (error: unknown) => session.notify({ icon: "!", tone: "var(--bad)", text: `Part ${change.part} wasn't changed`, detail: failureWords(error, "Try again in a moment") });
  try {
    const { places, pending, journal } = await rewordInPart(change.slug, change.find, change.with);
    session.readPartsAgain();
    session.notify({
      icon: "✓",
      tone: "var(--grn)",
      text: `Part ${change.part} says “${change.with}” now`,
      detail: `${plural(places, "place")}, ${pending ? "in its pending changes" : "saved in its draft"}`,
      action: journal === null ? undefined : { label: "Undo", run: () => void undoChange(journal).then(session.readPartsAgain, refused) },
    });
    return true;
  } catch (error) {
    refused(error);
    return false;
  }
}
