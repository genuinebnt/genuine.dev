import type { EditorState } from "@tiptap/pm/state";
import { youtubeVideoId } from "../references";
import type { LookupAnswer } from "../referenceLookup";

/** What an address in the text can become. `keep` leaves the address as it was pasted. */
export type LinkForm = "title" | "card" | "keep";

/** What each form is called. A card of a YouTube address plays the video. */
export const formLabel = (form: LinkForm, url: string): string => ({ title: "Page title", card: youtubeVideoId(url) ? "Video" : "Link card", keep: "Keep the address" })[form];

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
  return youtubeVideoId(url) ? ["card", "title", "keep"] : ["title", "card", "keep"];
}

/** A video's address without what a share button adds to it, the moment it starts at kept. */
function plainVideoAddress(url: string, id: string): string {
  const given = new URL(url).searchParams;
  const start = given.get("t") ?? given.get("start");
  return `https://www.youtube.com/watch?v=${id}${start && /^[\dhms]+$/.test(start) ? `&t=${start}` : ""}`;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
/** A directive's argument ends at the next double quote, whatever comes before it. */
const argument = (text: string) => `"${oneLine(text).replaceAll('"', "'")}"`;
const DESCRIPTION_CHARS = 200;

/** The card for `url`, with what its page said about itself. A page that said nothing leaves the address for its title. */
export function linkCard(url: string, page: Pick<LookupAnswer, "title" | "author" | "note"> | null): string {
  const title = argument(page?.title || url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""));
  const video = youtubeVideoId(url);
  const address = video ? plainVideoAddress(url, video) : url.replaceAll('"', "%22");
  const words = oneLine((video ? page?.author : page?.note) ?? "");
  const about = words.length > DESCRIPTION_CHARS ? `${words.slice(0, DESCRIPTION_CHARS - 1).trimEnd()}…` : words;
  // A line of another site's words must not open or close a block.
  return [`:::link-card ${argument(address)} ${title}`, about.replace(/^:+\s*/, ""), ":::"].filter(Boolean).join("\n");
}
