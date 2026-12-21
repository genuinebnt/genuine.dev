/**
 * The row of squares on a rail card (board 42, M446): one square per post, filled when read,
 * half when started, empty when not yet. Pure, so the Writing, Series and Wiki rails agree.
 */

import { READ_PERCENT } from "./readPercent";

export type PipState = "read" | "started" | "new";

/** More squares than this do not fit beside the label on a 330 px card. */
export const PIP_CAP = 18;

export function pipState(percent: number): PipState {
  if (percent >= READ_PERCENT) return "read";
  return percent > 0 ? "started" : "new";
}

/**
 * `states` when they fit, otherwise `cap` squares that each stand for a run of posts: read only when every
 * post in the run is read, empty only when none was opened, half otherwise. The label still counts every post.
 */
export function bucketPips(states: PipState[], cap = PIP_CAP): PipState[] {
  if (states.length <= cap) return states;
  const buckets: PipState[] = [];
  for (let i = 0; i < cap; i++) {
    const run = states.slice(Math.floor((i * states.length) / cap), Math.floor(((i + 1) * states.length) / cap));
    if (run.every((s) => s === "read")) buckets.push("read");
    else if (run.every((s) => s === "new")) buckets.push("new");
    else buckets.push("started");
  }
  return buckets;
}

/** "2 of 5 read", "none read" or "all read": the words next to the squares and their accessible name. */
export function pipLabel(states: PipState[]): string {
  const read = states.filter((s) => s === "read").length;
  if (read === 0) return "none read";
  return read === states.length ? "all read" : `${read} of ${states.length} read`;
}
