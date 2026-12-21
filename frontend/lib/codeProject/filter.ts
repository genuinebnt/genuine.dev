/** Splits what was typed into lower-case words; a file matches when every word appears in its path. */
function words(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * The paths the explorer keeps showing for `query`: the matching files and the folders above them.
 * `null` means no filter is active and everything shows.
 */
export function visibleForFilter(files: readonly string[], query: string): Set<string> | null {
  const terms = words(query);
  if (terms.length === 0) return null;
  const shown = new Set<string>();
  for (const file of files) {
    const lower = file.toLowerCase();
    if (!terms.every((term) => lower.includes(term))) continue;
    shown.add(file);
    for (let slash = file.indexOf("/"); slash !== -1; slash = file.indexOf("/", slash + 1)) shown.add(file.slice(0, slash + 1));
  }
  return shown;
}
