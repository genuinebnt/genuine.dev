/** How a project search matches, the three toggles of the search box. */
export interface SearchOptions {
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  readonly regex: boolean;
  /** Only files whose path matches one of these patterns (`src/**`, `*.rs`, separated by commas or spaces); empty means all. */
  readonly glob?: string;
}

export const DEFAULT_SEARCH: SearchOptions = { caseSensitive: false, wholeWord: false, regex: false };

/** One match: the file, the 1-based line, and the matched columns within that line. */
export interface Hit {
  readonly file: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface SearchResult {
  readonly hits: readonly Hit[];
  readonly fileCount: number;
  /** More matches exist than `MAX_HITS`; the list stops there and says so. */
  readonly truncated: boolean;
  /** A regular expression that does not parse; `hits` is empty. */
  readonly error: string | null;
}

export const MAX_HITS = 200;
/** A line longer than this is skipped for a regular expression, so a minified file cannot stall the page. */
const MAX_REGEX_LINE = 2000;

const EMPTY: SearchResult = { hits: [], fileCount: 0, truncated: false, error: null };

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `*` any run inside a folder name, `**` any run across folders, `?` one character; a pattern with no `/` matches the file name anywhere. */
export function globMatches(patterns: string, path: string): boolean {
  const list = patterns.split(/[\s,]+/).filter(Boolean);
  if (list.length === 0) return true;
  return list.some((pattern) => {
    const source = pattern
      .replace(/^\.?\//, "")
      .split("")
      .map((ch, i, all) => {
        if (ch === "*") return all[i + 1] === "*" ? (all[i - 1] === "*" ? "" : ".*") : all[i - 1] === "*" ? "" : "[^/]*";
        if (ch === "?") return "[^/]";
        return escapeRegex(ch);
      })
      .join("");
    const anywhere = pattern.includes("/") ? "^" : "(?:^|/)";
    // A folder pattern such as `src/` or `src` covers what is inside it.
    return new RegExp(`${anywhere}${source}(?:/.*)?$`).test(path);
  });
}

/** The matcher for a query, or an error message when a regular expression does not parse. */
export function buildMatcher(query: string, options: SearchOptions): RegExp | { error: string } {
  const source = options.regex ? query : escapeRegex(query);
  const bounded = options.wholeWord ? `\\b(?:${source})\\b` : source;
  try {
    return new RegExp(bounded, options.caseSensitive ? "g" : "gi");
  } catch (e) {
    // The engine's message names the pattern and flags (`Invalid regular expression: /(/gi: Unterminated group`); the reader only needs the reason.
    return { error: e instanceof Error ? e.message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /s, "") : "Invalid regular expression" };
  }
}

/** Every match in every file, in file order then line order, stopping at `MAX_HITS`. */
export function searchProject(
  files: readonly { path: string; text: string }[],
  query: string,
  options: SearchOptions,
): SearchResult {
  if (query === "") return EMPTY;
  const matcher = buildMatcher(query, options);
  if ("error" in matcher) return { ...EMPTY, error: matcher.error };

  const hits: Hit[] = [];
  const filesWithHits = new Set<string>();
  let truncated = false;
  for (const file of files) {
    if (options.glob && !globMatches(options.glob, file.path)) continue;
    const lines = file.text.split("\n");
    for (let i = 0; i < lines.length && !truncated; i++) {
      const text = lines[i];
      if (options.regex && text.length > MAX_REGEX_LINE) continue;
      matcher.lastIndex = 0;
      for (let m = matcher.exec(text); m !== null; m = matcher.exec(text)) {
        // An empty match (`a*`) would loop forever; step past it and do not report it.
        if (m[0] === "") {
          matcher.lastIndex++;
          continue;
        }
        if (hits.length === MAX_HITS) {
          truncated = true;
          break;
        }
        hits.push({ file: file.path, line: i + 1, start: m.index, end: m.index + m[0].length, text });
        filesWithHits.add(file.path);
      }
    }
    if (truncated) break;
  }
  return { hits, fileCount: filesWithHits.size, truncated, error: null };
}

/** The hits grouped by file, in the order the files first appear. */
export function groupByFile(hits: readonly Hit[]): { file: string; hits: Hit[] }[] {
  const groups: { file: string; hits: Hit[] }[] = [];
  for (const hit of hits) {
    const last = groups[groups.length - 1];
    if (last && last.file === hit.file) last.hits.push(hit);
    else groups.push({ file: hit.file, hits: [hit] });
  }
  return groups;
}
