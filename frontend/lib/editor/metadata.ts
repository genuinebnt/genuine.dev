import type { Node } from "@tiptap/pm/model";

/** The longest summary the document form accepts; the card measures against the same limit. */
export const SUMMARY_LIMIT = 160;

/** Images with no alt text, in document order: where each sits and what it is called, so alt text can be asked for and placed. */
export function imagesWithoutAlt(doc: Node, cap = 6): { pos: number; src: string }[] {
  const found: { pos: number; src: string }[] = [];
  doc.descendants((node, pos) => {
    if (found.length >= cap) return false;
    if (node.type.name === "image" && !String(node.attrs.alt ?? "").trim()) found.push({ pos, src: String(node.attrs.src ?? "") });
    return true;
  });
  return found;
}

/** The file name of an image address, for a row that has to say which image it means. */
export function imageName(src: string): string {
  return decodeURIComponent(src.split("?")[0].split("/").pop() ?? "") || "image";
}

/** `current` with the `proposed` tags added: lower-cased, no repeats, written the way the form keeps them. */
export function mergeTags(current: string, proposed: string[]): string {
  const have = current.split(",").map((tag) => tag.trim()).filter(Boolean);
  const seen = new Set(have.map((tag) => tag.toLowerCase()));
  const added = proposed.map((tag) => tag.trim().toLowerCase()).filter((tag) => tag && !seen.has(tag) && seen.add(tag));
  return [...have, ...added].join(", ");
}

/** "148 of 160 characters", and whether it fits. */
export function measure(text: string, limit = SUMMARY_LIMIT): { label: string; fits: boolean } {
  const chars = text.trim().length;
  return { label: `${chars} of ${limit} characters`, fits: chars > 0 && chars <= limit };
}

/** The titles a search result shows are cut at about this many characters; longer ones lose their ending. */
export const TITLE_SHOWN = 60;

export function titleNote(title: string): { label: string; warn: boolean } {
  const chars = title.trim().length;
  if (chars === 0) return { label: "No title yet", warn: true };
  return chars > TITLE_SHOWN ? { label: `${chars} characters; search results cut it near ${TITLE_SHOWN}`, warn: true } : { label: `${chars} characters`, warn: false };
}

/** The longest slug the assistant proposes; addresses past this are unwieldy to share. */
const SLUG_LENGTH = 60;

/** `text` as a slug the domain accepts: lower-case letters and digits joined by single hyphens, cut at a word. */
export function slugFrom(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= SLUG_LENGTH) return slug;
  const cut = slug.slice(0, SLUG_LENGTH);
  return cut.slice(0, Math.max(cut.lastIndexOf("-"), 1)).replace(/-+$/, "");
}

/** `slug`, or `slug-2`, `slug-3` ... the first that no other document has. */
export function uniqueSlug(slug: string, taken: ReadonlySet<string>): string {
  if (!taken.has(slug)) return slug;
  for (let n = 2; ; n += 1) {
    const candidate = `${slug}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Whether a new slug may be offered. A published address is the one people have shared and bookmarked, so it is
 * never proposed for change; redirects exist, but the address stays.
 */
export function slugMayChange(storedStatus: string, status: string): boolean {
  return storedStatus === "draft" && status === "draft";
}
