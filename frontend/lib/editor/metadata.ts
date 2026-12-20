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
