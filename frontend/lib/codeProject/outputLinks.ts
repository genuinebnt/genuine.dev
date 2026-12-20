/** A stretch of program output: plain text, or a place in one of the project's files. */
export type OutputPiece = string | { text: string; file: string; line: number };

// A path, then either `:line` / `:line:column` (rustc, go, node) or `", line N` (a Python traceback's `File "x.py", line 3`).
const LOCATION = /((?:[\w.-]+\/)*[\w.-]+\.\w+)(:(\d+)(?::\d+)?|", line (\d+))/g;

/** The project file an output path names. The runner prints paths relative to the project or under its temporary folder, so the longest file whose path the output path ends with wins. */
function fileNamedBy(path: string, files: ReadonlySet<string>): string | null {
  let best: string | null = null;
  for (const file of files) {
    const names = path === file || path.endsWith(`/${file}`);
    if (names && (best === null || file.length > best.length)) best = file;
  }
  return best;
}

/** Splits `text` so every `path:line` that names one of `files` becomes a link target; everything else stays text, in order. */
export function splitOutputLinks(text: string, files: ReadonlySet<string>): OutputPiece[] {
  const pieces: OutputPiece[] = [];
  let copiedUpTo = 0;
  for (const match of text.matchAll(LOCATION)) {
    const file = fileNamedBy(match[1], files);
    if (!file) continue;
    // Only the part that names the project file is the link, not the runner's folder in front of it.
    const linkStart = match.index + match[1].length - file.length;
    if (linkStart > copiedUpTo) pieces.push(text.slice(copiedUpTo, linkStart));
    pieces.push({ text: text.slice(linkStart, match.index + match[0].length), file, line: Number(match[3] ?? match[4]) });
    copiedUpTo = match.index + match[0].length;
  }
  if (copiedUpTo < text.length) pieces.push(text.slice(copiedUpTo));
  return pieces;
}
