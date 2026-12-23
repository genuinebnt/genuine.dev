/**
 * The covers a chat offers for a post (`docs.offer_covers`, board `redesign/DrawingAndMedia.html` section 5): three at a time,
 * by the post's own words, and which one was taken. The choice is kept in the browser by the card it was made on, so the card
 * says the same after a reload and its Undo still knows what was there before.
 */
import type { EditDoc } from "../admin/types";
import { deriveTopic, type Topic } from "../topic";
import { COVER_LIBRARY } from "./library";
import type { CoverSpec } from "./spec";
import { contextFromPost, readMarkdown, suggestCovers } from "./suggest";

export const AT_ONCE = 3;
const ROUNDS = Math.ceil(COVER_LIBRARY.length / AT_ONCE);
const NAMES = new Map(COVER_LIBRARY.map(({ id, label }) => [id, label]));

export type OfferedCover = { spec: CoverSpec; name: string; why: string };

/** The covers of one round. A later round goes on where the one before ended, and after the last it starts again. */
export function offeredCovers(doc: Pick<EditDoc, "slug" | "title" | "summary" | "body_markdown" | "metadata">, topics: Pick<Topic, "key" | "cover">[], round: number): OfferedCover[] {
  const key = deriveTopic(doc.metadata);
  const context = { ...contextFromPost(doc, { key, cover: topics.find((topic) => topic.key === key)?.cover }), ...readMarkdown(doc.body_markdown) };
  const from = (round % ROUNDS) * AT_ONCE;
  return suggestCovers(context, from + AT_ONCE)
    .slice(from)
    .map(({ spec, matched }) => ({ spec, name: nameOf(spec), why: matched.length > 0 ? `Your post talks about ${listed(matched)}` : "Your post has no word for it. It is here for a fresh look." }));
}

export const nameOf = ({ motif }: CoverSpec) => NAMES.get(motif) ?? motif;

const listed = (words: string[]) => words.map((word) => `“${word}”`).join(", ");

/** A cover taken on a card, and what the post had before: `null` where the site chose. */
export type TakenCover = { cover: CoverSpec; before: CoverSpec | null };

const KEY = "assistant-covers-taken";
/** Older ones are forgotten: a card that old is far up in its conversation. */
const KEPT = 50;

function read(): [string, TakenCover][] {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept : [];
  } catch {
    return [];
  }
}

export const takenOn = (card: string): TakenCover | null => read().find(([name]) => name === card)?.[1] ?? null;

export function keepTaken(card: string, taken: TakenCover | null) {
  const others = read().filter(([name]) => name !== card);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(taken ? [...others, [card, taken]].slice(-KEPT) : others));
  } catch {
    // No room or no storage: the card knows for as long as the page is open.
  }
}
