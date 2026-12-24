/**
 * What the pages with other people's words, or many small things, hand the assistant (AGENT-PLAN §52): the ideas lane, a draft's
 * review comments and the guestbook. Each says what is on screen and the ids the assistant's tools need to act on it.
 */
import type { PageContext } from "../../hooks/usePageContext";
import type { ReviewComment } from "../admin/authorTools";
import type { Idea } from "../contentTools";
import type { OwnerGuestbookNote } from "../guestbook";
import { plural } from "../plural";

/** The most of a list that goes with a message, and of one entry's words. */
const MOST = 20;
const WORDS = 400;

const cut = (text: string) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > WORDS ? `${flat.slice(0, WORDS)}…` : flat;
};

function listed<Item>(items: readonly Item[], line: (item: Item) => string): string {
  const more = items.length - MOST;
  return `${items.slice(0, MOST).map((item) => `\n- ${line(item)}`).join("")}${more > 0 ? `\n- and ${more} more` : ""}`;
}

/** The ideas lane: the one being edited, else the ticked ones, else all that wait. */
export function ideasContext(ideas: readonly Idea[], picked: readonly string[], editing: string | null): PageContext | null {
  const chosen = ideas.filter(({ id }) => (editing ? id === editing : picked.includes(id)));
  const shown = chosen.length > 0 ? chosen : ideas;
  if (shown.length === 0) return null;
  const what = editing && chosen.length > 0 ? `Idea: ${chosen[0].title}` : chosen.length > 0 ? `${plural(chosen.length, "idea")} ticked` : `${plural(ideas.length, "idea")} waiting`;
  const line = ({ id, title, topic, target_date, note }: Idea) => [`“${title}” (id: ${id})`, topic && `topic ${topic}`, target_date && `wanted for ${target_date}`, note && `note: ${cut(note)}`].filter(Boolean).join(", ");
  return {
    id: "ideas",
    label: what,
    tip: "The ideas on the calendar's lane, with their notes",
    text: `The ideas lane beside the calendar. ${chosen.length > 0 ? "The owner has chosen" : "It holds"}:${listed(shown, line)}`,
    outside: false,
  };
}

/** What reviewers said about one draft. Their words are not the owner's. */
export function reviewContext(slug: string, title: string, comments: readonly ReviewComment[]): PageContext | null {
  const theirs = comments.filter(({ from_owner }) => !from_owner);
  if (theirs.length === 0) return null;
  const open = theirs.filter(({ resolved }) => !resolved);
  const about = open.length > 0 ? open : theirs;
  const line = ({ id, author, anchor, body }: ReviewComment) => `${author}${anchor ? ` on “${cut(anchor)}”` : ", on the whole draft"}: ${cut(body)} (comment id: ${id})`;
  return {
    id: `review-comments:${slug}`,
    label: open.length > 0 ? plural(open.length, "open review comment") : `${plural(theirs.length, "review comment")}, all resolved`,
    tip: "What reviewers said about this draft",
    text: `Review comments on the draft “${title || slug}” (slug: ${slug}), ${open.length > 0 ? "not resolved yet" : "all resolved"}:${listed(about, line)}`,
    outside: true,
  };
}

/** The guestbook's notes, those that wait first. A visitor's email address stays on the page. */
export function guestbookContext(notes: readonly OwnerGuestbookNote[]): PageContext | null {
  if (notes.length === 0) return null;
  const waiting = notes.filter(({ approved }) => !approved);
  const line = ({ id, name, date, body, approved }: OwnerGuestbookNote) => `${name}, ${date}${approved ? "" : ", waiting for the owner"}: ${cut(body)} (note id: ${id})`;
  return {
    id: "guestbook",
    label: waiting.length > 0 ? `${plural(waiting.length, "note")} waiting` : plural(notes.length, "guestbook note"),
    tip: "The notes on this page, without anyone’s email address",
    text: `Guestbook notes from visitors:${listed(waiting.length > 0 ? waiting : notes, line)}`,
    outside: true,
  };
}
