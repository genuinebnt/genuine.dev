import type { EditorState } from "@tiptap/pm/state";
import { youtubeVideoId } from "../references";
import type { LookupAnswer } from "../referenceLookup";

/** What an address pasted into the text can become. `keep` leaves the address as it was pasted. */
export type LinkForm = "video" | "title" | "card" | "keep";

export const FORM_LABEL: Record<LinkForm, string> = { video: "Video", title: "Page title", card: "Link card", keep: "Keep the address" };

/** The line `range` fills on its own, whole: only there can the address give way to a block. */
export function lineOf(state: EditorState, range: { from: number; to: number }): { from: number; to: number } | null {
  const $from = state.doc.resolve(range.from);
  const line = $from.parent;
  if ($from.depth !== 1 || line.type.name !== "paragraph" || line.content.size !== range.to - range.from) return null;
  return { from: $from.before(), to: $from.after() };
}

/** The forms offered for `url`, the likeliest first. */
export function formsFor(url: string, alone: boolean): LinkForm[] {
  if (!alone) return ["title", "keep"];
  return youtubeVideoId(url) ? ["video", "title", "card", "keep"] : ["title", "card", "keep"];
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
/** A directive's argument ends at the next double quote, whatever comes before it. */
const argument = (text: string) => `"${oneLine(text).replaceAll('"', "'")}"`;
const DESCRIPTION_CHARS = 200;

/** The block for `url`, with what its page said about itself. A page that said nothing leaves the address for its title. */
export function linkBlock(form: "video" | "card", url: string, page: Pick<LookupAnswer, "title" | "author" | "note"> | null): string {
  const title = argument(page?.title || url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""));
  const video = form === "video" ? youtubeVideoId(url) : null;
  const words = oneLine((video ? page?.author : page?.note) ?? "");
  const about = words.length > DESCRIPTION_CHARS ? `${words.slice(0, DESCRIPTION_CHARS - 1).trimEnd()}…` : words;
  const opening = video ? `:::video "https://www.youtube.com/watch?v=${video}" ${title}` : `:::link-card ${argument(url.replaceAll('"', "%22"))} ${title}`;
  // A line of another site's words must not open or close a block.
  return [opening, about.replace(/^:+\s*/, ""), ":::"].filter(Boolean).join("\n");
}
