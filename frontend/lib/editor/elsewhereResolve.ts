/**
 * What the editor does when the server holds a save it never saw (the assistant's, or another device's): take it in when the
 * owner has typed nothing since, merge it when the two touched different places, and leave the choice to the owner only when
 * both changed the same place differently. Nothing is overwritten unseen.
 */
import { mergeThreeWay } from "./merge3";

/** The parts of a post a save by someone else can change under an open editor. */
export type Parts = { title: string; summary: string; body: string };

export type Resolution =
  /** The owner has not typed since: the server's text is simply the text now. */
  | { kind: "refresh"; parts: Parts; taken: number }
  /** Both changed, in different places: the merged text, and how many blocks of theirs were taken in. */
  | { kind: "merged"; parts: Parts; taken: number }
  /** Both changed the same place differently, so the owner chooses. */
  | { kind: "conflict" };

const unchanged = (a: Parts, b: Parts) => a.title === b.title && a.summary === b.summary && a.body === b.body;

/** One single-line field: whoever changed it wins, and two different changes are a conflict (`null`). */
function mergeField(base: string, ours: string, theirs: string): string | null {
  if (ours === base) return theirs;
  if (theirs === base || theirs === ours) return ours;
  return null;
}

/** `base` is what the editor last had from the server, `ours` what is in the editor now, `theirs` what the server has. */
export function resolveElsewhere(base: Parts, ours: Parts, theirs: Parts): Resolution {
  if (unchanged(base, ours)) {
    const body = mergeThreeWay(base.body, ours.body, theirs.body);
    return { kind: "refresh", parts: theirs, taken: body?.taken ?? 0 };
  }
  const title = mergeField(base.title, ours.title, theirs.title);
  const summary = mergeField(base.summary, ours.summary, theirs.summary);
  const body = mergeThreeWay(base.body, ours.body, theirs.body);
  if (title === null || summary === null || body === null) return { kind: "conflict" };
  return { kind: "merged", parts: { title, summary, body: body.text }, taken: body.taken };
}
