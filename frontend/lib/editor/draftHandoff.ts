/** Words another part of the admin hands to a new document: kept in this tab until `/admin/new?from=notes` has made a document from them. */
const KEY = "editor-draft-from-notes";
export const HANDED_DRAFT_HREF = "/admin/new?from=notes";

/** `outside`: the words may be someone else's, so the draft is kept as an imported one until it is published. */
export type HandedDraft = { body: string; outside: boolean };

export function handDraft(draft: HandedDraft): void {
  window.sessionStorage.setItem(KEY, JSON.stringify(draft));
}

/** The words waiting for a new document. They stay until `forgetHandedDraft`, so a page that renders twice still gets them. */
export function handedDraft(): HandedDraft | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as HandedDraft | null;
  } catch {
    // Blocked storage, or not ours: start blank.
    return null;
  }
}

/** Called once a document has been made from the words, so a later new document starts blank. */
export function forgetHandedDraft(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Blocked storage held nothing to forget.
  }
}
