import { authed } from "./client";
import { diffWords, type DiffOp } from "../editor/wordDiff";

/**
 * The admin forms the assistant can reword (docs/AGENT-PLAN.md §65.3). Mirrors `domain::field_edit::EditKind`: the server
 * decides which fields of each form exist, so a field added here that the server does not list is refused.
 */
export type EditKind = "document" | "series" | "topic" | "glossary_term" | "idea" | "reference" | "redirect" | "site_text" | "tag" | "digest_note";

/** What each form is called in the words around the field, for "Edit this series with AI" and the count line. */
export const KIND_NOUN: Record<EditKind, { one: string; many: string }> = {
  document: { one: "document", many: "documents" },
  series: { one: "series", many: "series" },
  topic: { one: "topic", many: "topics" },
  glossary_term: { one: "term", many: "terms" },
  idea: { one: "idea", many: "ideas" },
  reference: { one: "reference", many: "references" },
  redirect: { one: "redirect", many: "redirects" },
  site_text: { one: "site text", many: "site texts" },
  tag: { one: "tag", many: "tags" },
  digest_note: { one: "digest note", many: "digest notes" },
};

/** What the field is called on the form, for fields that have no change to show. Mirrors the server's labels. */
export const FIELD_LABEL: Record<EditKind, Record<string, string>> = {
  document: { title: "Title", summary: "Summary", tags: "Tags", meta_description: "Meta description", share_title: "Share title", cover_alt: "Cover alt text" },
  series: { name: "Name", description: "Description", completion: "When finished", planned_parts: "Planned parts" },
  topic: { label: "Label", description: "Description" },
  glossary_term: { term: "Term", definition: "Definition" },
  idea: { title: "Title", note: "Note" },
  reference: { title: "Title", author: "Author, channel or site", note: "Why it is listed" },
  redirect: { to: "Target" },
  site_text: { tagline: "Tagline" },
  tag: { name: "Name", description: "Description" },
  digest_note: { subject: "Subject", intro: "Intro" },
};

export interface FieldProposal {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface EditAnswer {
  kind: EditKind;
  proposals: FieldProposal[];
  /** Fields the answer left as they are. */
  unchanged: string[];
  /** Fields whose answer broke the field's rules even after the server's repair rounds. */
  rejected: { field: string; reason: string }[];
  attempts: number;
  /** The model that answered: the fast model when one is set in Settings → AI. */
  model: string;
}

/** The form's values by field name; every value is text, a list field one entry per line and tags comma-separated. */
export type FormValues = Record<string, string>;

/**
 * Asks for new words for some fields of one form. A proposal only: nothing is written, the form applies what the owner
 * ticks and saves through its own Save.
 */
export async function adminEditFields(req: { kind: EditKind; instruction: string; fields: FormValues; context?: string }): Promise<EditAnswer> {
  const res = await authed("/api/admin/ai/edit-fields", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

/** The words that change in a field, as the word-level diff the editor's rewrite cards use. */
export const diffOfProposal = (proposal: Pick<FieldProposal, "before" | "after">): DiffOp[] => diffWords(proposal.before, proposal.after);
