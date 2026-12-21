import type { Node } from "@tiptap/pm/model";
import { canonicalAddress, detectReferences, type DetectedReference } from "../referenceDetect";
import { isWebAddress } from "../references";
import { tieFromSelection } from "./referenceTies";
import type { TextQuote } from "../textQuote";

/**
 * "Cite this" (AGENT-PLAN §64.3, Evidence group): a URL, DOI or arXiv id in the selection becomes a reference
 * entry, tied to the passage it was written in. Everything here is rules and no model: the identifier is
 * read by the same detector as "Find in draft", and the server's registry lookup fills in the title.
 */

export type CitePlan =
  /** Nothing in the selection that names a source. */
  | { state: "none" }
  /** The post already lists this address. */
  | { state: "listed"; url: string }
  | { state: "new"; reference: DetectedReference };

const BARE_ARXIV = /^(\d{4}\.\d{4,5})(?:v\d+)?$/;

/** The source a selection names: an address, a DOI, an arXiv id (with or without "arXiv:"), or an RFC number. */
function sourceIn(text: string): DetectedReference | null {
  const bare = BARE_ARXIV.exec(text.trim());
  const readable = bare ? `arXiv:${bare[1]}` : text;
  return detectReferences(readable, []).find((reference) => reference.url !== null) ?? null;
}

/** The address of a link inside the selection, for a selection that is the words of a link rather than its address. */
export function linkedAddressIn(doc: Node, from: number, to: number): string | null {
  let href: string | null = null;
  doc.nodesBetween(from, to, (node) => {
    if (href) return false;
    const link = node.marks.find((mark) => mark.type.name === "link");
    const address = link?.attrs.href;
    if (typeof address === "string" && isWebAddress(address)) href = address;
    return true;
  });
  return href;
}

/** What "Cite this" does for the selected text: the source it names, unless the post already lists it. */
export function planCite(selected: string, linked: string | null, listed: { url: string }[]): CitePlan {
  const reference =
    sourceIn(selected) ??
    (linked && isWebAddress(linked) ? { kind: "article" as const, title: "", url: linked, origin: "link" as const, verify: "fetch-title" as const, quote: selected, line: 1 } : null);
  if (!reference?.url) return { state: "none" };
  const known = new Set(listed.map((row) => canonicalAddress(row.url)));
  return known.has(canonicalAddress(reference.url)) ? { state: "listed", url: reference.url } : { state: "new", reference };
}

/**
 * The passage a citation is tied to: the selection, or, when the selection is only the address (nothing in it
 * to quote back), the whole block it sits in. `null` when the selection spans blocks or cannot be anchored.
 */
export function citationTie(doc: Node, from: number, to: number, selected: string): { cite: TextQuote; paragraph: number } | null {
  const onlyTheAddress = selected.replace(/https?:\/\/\S+|10\.\d{4,9}\/\S+|arxiv:?|\bRFC\s?\d+|\d{4}\.\d{4,5}(v\d+)?/gi, "").replace(/[\s()[\].,;:]/g, "") === "";
  if (!onlyTheAddress) return tieFromSelection(doc, from, to);
  const $from = doc.resolve(from);
  if ($from.depth < 1) return null;
  return tieFromSelection(doc, $from.start(1), $from.end(1));
}
