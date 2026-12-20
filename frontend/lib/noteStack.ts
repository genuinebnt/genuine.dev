/**
 * Stacked notes on desktop (board 29, M262): a link to another post or wiki page opens beside the page being read. The
 * stack is the list of pages opened after the one the URL names, oldest first, kept in the URL as repeated `n=` values so
 * a reload or a shared link brings the same panes back.
 */

export const NOTE_PARAM = "n";
/** Panes kept at once; opening one more drops the oldest, which is already folded to a spine. */
export const MAX_NOTES = 6;

const NOTE_PATH = /^\/(writing\/[^/?#]+|wiki\/[^/?#]+\/[^/?#]+)\/?$/;

export type NoteRef = { kind: "posts" | "wiki"; slug: string };

/** The post or wiki page a path names, or null for any other page. Paths are the site's own, without query or hash. */
export function noteRef(path: string): NoteRef | null {
  const match = NOTE_PATH.exec(path);
  if (!match) return null;
  const parts = match[1].split("/");
  return parts[0] === "writing" ? { kind: "posts", slug: decodeURIComponent(parts[1]) } : { kind: "wiki", slug: decodeURIComponent(parts[2]) };
}

/** The panes a URL's query string asks for; anything that is not a post or wiki path is ignored. */
export function readStack(search: string): string[] {
  const wanted = new URLSearchParams(search).getAll(NOTE_PARAM).filter((path) => noteRef(path) !== null);
  return [...new Set(wanted)].slice(-MAX_NOTES);
}

/** `search` with its panes replaced by `stack`; other parameters stay. */
export function writeStack(search: string, stack: readonly string[]): string {
  const params = new URLSearchParams(search);
  params.delete(NOTE_PARAM);
  for (const path of stack) params.append(NOTE_PARAM, path);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/**
 * The stack after `path` is opened from the pane at `from` (-1 is the page itself). Panes after the one the link was in
 * are closed first, so the stack reads as the trail that led here; a page already in the trail is brought back to the front.
 */
export function openNote(stack: readonly string[], from: number, path: string, basePath: string): string[] {
  if (path === basePath) return [];
  const kept = stack.slice(0, from + 1);
  const seen = kept.indexOf(path);
  if (seen >= 0) return kept.slice(0, seen + 1);
  return [...kept, path].slice(-MAX_NOTES);
}
