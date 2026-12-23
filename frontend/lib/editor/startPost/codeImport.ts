/**
 * Files given to "Start a post" (docs/AGENT-PLAN.md §34 W13): a code project becomes one piece of material per source file,
 * with its path, chosen by the same rules as an import into a project block; a lone log or note is a paste like any other.
 * Nothing is left out without being counted.
 */
import { analyse, readPicked } from "../../codeProject/importAnalyse";
import type { ImportSource } from "../../codeProject/importRead";
import type { Found, Skipped } from "../../codeProject/importScan";
import type { CodeProject } from "../../codeProject/model";
import { pieceProblem, type Piece } from "./flow";

/** Dropped on their own, these are material the author wrote or saved, not source code. */
const PASTE_LIKE = /\.(log|txt|md|markdown)$/i;
/** `README` and friends: the scan leaves documents unticked. */
const DOCUMENT = /\.(md|markdown|txt|rst|adoc)$/i;
/** The longest path the server takes (`api/ai/start_post.rs`). */
const MAX_PATH_CHARS = 120;

export type Dropped = {
  /** The pieces to add; a file given before keeps its id, so it is replaced rather than given twice. */
  pieces: Piece[];
  /** What was added and what was left out, for the line under the material. */
  note: string;
};

const count = (amount: number, what: string) => `${amount} ${what}${amount === 1 ? "" : "s"}`;

/** The next free `m3` or `c3`: ids are never reused, since a fact names the piece it came from. */
export const nextNumber = (pieces: Piece[], letter: string) => 1 + Math.max(0, ...pieces.filter((piece) => piece.id.startsWith(letter)).map((piece) => Number(piece.id.slice(1)) || 0));

function leftOutByScan(skipped: readonly Skipped[], unticked: readonly Found[]): string[] {
  const documents = unticked.filter((file) => DOCUMENT.test(file.path)).length;
  const past = unticked.length - documents;
  return [
    ...skipped.map((group) => (group.folder ? group.label : `${group.label} (${group.count})`)),
    ...(documents > 0 ? [`${count(documents, "document")} (paste the part the post needs)`] : []),
    ...(past > 0 ? [`${count(past, "file")} past the limit of one import`] : []),
  ];
}

const unfit = (tooMuch: number, longPath: number): string[] => [
  ...(longPath > 0 ? [`${count(longPath, "file")} with a path over ${MAX_PATH_CHARS} characters`] : []),
  ...(tooMuch > 0 ? [`${count(tooMuch, "file")} more than one post can take`] : []),
];

function noteOf(pieces: readonly Piece[], from: string, left: readonly string[]): string {
  const added = pieces.length === 0 ? "Nothing was added" : `Added ${count(pieces.length, "file")}${from}`;
  return left.length > 0 ? `${added}. Left out: ${left.join(", ")}.` : `${added}.`;
}

/** The files as pieces after what was given, with how many did not fit. `loose` files were given one by one, so a log or a note among them is a paste. */
function piecesOf(texts: readonly { path: string; text: string }[], given: Piece[], loose: boolean): { pieces: Piece[]; tooMuch: number; longPath: number } {
  const pieces: Piece[] = [];
  let tooMuch = 0;
  let longPath = 0;
  for (const { path, text } of texts) {
    if (text.trim() === "") continue;
    const paste = loose && PASTE_LIKE.test(path);
    if (!paste && path.length > MAX_PATH_CHARS) {
      longPath += 1;
      continue;
    }
    const before = [...given, ...pieces];
    const same = paste ? before.find((piece) => piece.path === undefined && piece.question === undefined && piece.text === text) : before.find((piece) => piece.path === path);
    if (pieceProblem(text, before.filter((piece) => piece !== same))) {
      tooMuch += 1;
      continue;
    }
    const letter = paste ? "m" : "c";
    const id = same?.id ?? `${letter}${nextNumber(before, letter)}`;
    pieces.push(paste ? { id, text, name: path } : { id, text, path });
  }
  return { pieces, tooMuch, longPath };
}

export async function addDropped(source: ImportSource, given: Piece[]): Promise<Dropped> {
  const { files, scan } = await analyse(source, null);
  // Files picked one by one were chosen; a folder or a zip brings whatever it holds, so the import rules choose.
  const loose = source.name === "";
  const taken = scan.found.filter((file) => loose || file.ticked);
  const { texts, binary } = await readPicked(files, new Set(taken.map((file) => file.path)));
  const order = new Map(taken.map((file, at) => [file.path, at]));
  texts.sort((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0));

  const { pieces, tooMuch, longPath } = piecesOf(texts, given, loose);

  const left = [
    ...leftOutByScan(scan.skipped, loose ? [] : scan.found.filter((file) => !file.ticked)),
    ...(binary.length > 0 ? [count(binary.length, "binary file")] : []),
    ...unfit(tooMuch, longPath),
  ];
  return { pieces, note: noteOf(pieces, source.name ? ` from ${source.name}` : "", left) };
}

/** The files of the post's own projects that are not in the material yet. Two projects can hold the same path; the later one's title tells them apart. */
export function unusedPostCode(projects: readonly CodeProject[], given: readonly Piece[]): { path: string; text: string }[] {
  const files = new Map<string, string>();
  projects.forEach((project, at) => {
    for (const { path, code } of project.files) {
      if (code.trim() !== "") files.set(files.has(path) ? `${project.title.trim() || `project ${at + 1}`}/${path}` : path, code);
    }
  });
  const used = new Set(given.map((piece) => piece.path));
  return [...files].filter(([path]) => !used.has(path)).map(([path, text]) => ({ path, text }));
}

/** Adds them as they stand in the post: the author chose these files, so nothing is left out by kind. */
export function addPostCode(files: readonly { path: string; text: string }[], given: Piece[]): Dropped {
  const { pieces, tooMuch, longPath } = piecesOf(files, given, false);
  return { pieces, note: noteOf(pieces, " from this post", unfit(tooMuch, longPath)) };
}
