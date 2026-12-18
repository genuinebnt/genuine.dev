import { buildMatcher, type Hit, type SearchOptions } from "./search";

/** What a hit would become, for the preview drawn in place (`<del>` then `<ins>`). */
export interface Replacement {
  readonly hit: Hit;
  readonly with: string;
}

/** The text a replacement field expands to for one match: `$&`, `$1`..`$99`, `$<name>` and `$$` in regular expression mode, literal otherwise. */
export function expandReplacement(template: string, match: RegExpExecArray, regex: boolean): string {
  if (!regex) return template;
  return template.replace(/\$(\$|&|\d{1,2}|<[^>]+>)/g, (whole, token: string) => {
    if (token === "$") return "$";
    if (token === "&") return match[0];
    if (token.startsWith("<")) return match.groups?.[token.slice(1, -1)] ?? "";
    const group = Number(token);
    // `$9` with fewer groups stays as typed, which is what String.replace does too.
    return group >= 1 && group < match.length ? (match[group] ?? "") : whole;
  });
}

/** A replacement stays on its line: the matches are found per line, so a line break would move every step below it unseen. */
export function replacementProblem(template: string): string | null {
  return /[\r\n]/.test(template) ? "A replacement is one line. Use several steps to change the line breaks" : null;
}

/** What each hit becomes. A hit whose line no longer matches (the text changed since the search) is left out. */
export function previewReplacements(hits: readonly Hit[], query: string, options: SearchOptions, template: string): readonly Replacement[] {
  const matcher = buildMatcher(query, options);
  if ("error" in matcher) return [];
  const sticky = new RegExp(matcher.source, `${matcher.flags.replace("g", "")}y`);
  const out: Replacement[] = [];
  for (const hit of hits) {
    sticky.lastIndex = hit.start;
    const match = sticky.exec(hit.text);
    if (!match || match.index + match[0].length !== hit.end) continue;
    out.push({ hit, with: expandReplacement(template, match, options.regex) });
  }
  return out;
}

/**
 * The new text of every file the chosen replacements touch. Hits in one line are applied right to left
 * so earlier columns stay valid; the line count never changes, so steps and markers stay where they are.
 */
export function applyReplacements(
  files: readonly { path: string; text: string }[],
  chosen: readonly Replacement[],
): { path: string; text: string }[] {
  const byFile = new Map<string, Replacement[]>();
  for (const r of chosen) byFile.set(r.hit.file, [...(byFile.get(r.hit.file) ?? []), r]);
  const out: { path: string; text: string }[] = [];
  for (const file of files) {
    const edits = byFile.get(file.path);
    if (!edits) continue;
    const lines = file.text.split("\n");
    const ordered = [...edits].sort((a, b) => b.hit.line - a.hit.line || b.hit.start - a.hit.start);
    for (const { hit, with: text } of ordered) {
      const line = lines[hit.line - 1];
      if (line === undefined || line.slice(hit.start, hit.end) !== hit.text.slice(hit.start, hit.end)) continue;
      lines[hit.line - 1] = line.slice(0, hit.start) + text + line.slice(hit.end);
    }
    out.push({ path: file.path, text: lines.join("\n") });
  }
  return out;
}
