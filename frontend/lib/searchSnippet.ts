/**
 * Splits a search snippet into plain and matched runs.
 *
 * The backend's `ts_headline` wraps matched terms in two control characters
 * rather than `<mark>` tags (see `infra::search::MATCH_START`). That means this
 * string is never HTML, so rendering it needs no `dangerouslySetInnerHTML` —
 * the caller maps these segments to real elements and React escapes the text
 * for free. A document that contained `<script>` would be shown, not run.
 */
export const MATCH_START = "\u0002";
export const MATCH_END = "\u0003";

export type SnippetSegment = { text: string; match: boolean };

export function parseSnippet(snippet: string): SnippetSegment[] {
  const segments: SnippetSegment[] = [];
  let rest = snippet;

  while (rest.length > 0) {
    const start = rest.indexOf(MATCH_START);
    if (start === -1) break;

    const end = rest.indexOf(MATCH_END, start + 1);
    // An unpaired opener means the excerpt was truncated mid-highlight; the
    // remainder is still readable text, so keep it rather than dropping it.
    if (end === -1) break;

    if (start > 0) segments.push({ text: rest.slice(0, start), match: false });
    const matched = rest.slice(start + 1, end);
    if (matched.length > 0) segments.push({ text: matched, match: true });
    rest = rest.slice(end + 1);
  }

  if (rest.length > 0) segments.push({ text: rest, match: false });
  // Any stray sentinel that survived (unpaired, or nested) must not reach the
  // page as an invisible control character.
  return segments
    .map((segment) => ({
      ...segment,
      text: segment.text.split(MATCH_START).join("").split(MATCH_END).join(""),
    }))
    .filter((segment) => segment.text.length > 0);
}
