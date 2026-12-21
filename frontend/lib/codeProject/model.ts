import { lineCount } from "./edit";
import type { LineRange } from "./ranges";

/** The same limits the renderer enforces (`backend/crates/render/src/codebase.rs`). */
export const MAX_FILES = 24;
export const MAX_BYTES = 64 * 1024;
export const MAX_PATH_LENGTH = 120;

/** One file of a code project: a fence with a `filename=`. */
export interface CodeFile {
  /** Relative, unique, `/`-separated. */
  readonly path: string;
  /** The fence's language token; empty means "from the file name". */
  readonly language: string;
  /** The text without its final newline, as the page keeps it. */
  readonly code: string;
  readonly highlight: readonly LineRange[];
  readonly ins: readonly LineRange[];
  readonly del: readonly LineRange[];
  /** Other `key="value"` attributes of the fence (`wrap`, `linenos`), kept as written so editing never drops them. */
  readonly extra: string;
}

/** One walkthrough step: a file, the lines it points at (none: the whole file) and the sentence the reader sees. */
export interface CodeStep {
  readonly id: string;
  readonly file: string;
  readonly ranges: readonly LineRange[];
  /** Inline Markdown. */
  readonly text: string;
  /** 1 to `STEP_COLORS`; absent takes the colour the reader's cycle gives the step's place. */
  readonly color?: number;
}

/** How many colours a step can take (the renderer's `STEP_COLORS`). */
export const STEP_COLORS = 10;

/** Plain data that maps one to one to the `:::codebase` Markdown and the editor node. */
export interface CodeProject {
  readonly title: string;
  readonly files: readonly CodeFile[];
  readonly steps: readonly CodeStep[];
  /** The path of the file `run="true"` is on, if any. */
  readonly entry: string | null;
  /** `owner/name` on GitHub, for "Open in GitHub" (`repo=` on the block's opening line). Absent when the block names none. */
  readonly repo?: string | null;
  /** The folder of the repository the files sit in (`path=`). */
  readonly repoPath?: string | null;
}

export const EMPTY_PROJECT: CodeProject = { title: "", files: [], steps: [], entry: null };

export function newFile(path: string, code = "", language = ""): CodeFile {
  return { path, language, code: normalizeCode(code), highlight: [], ins: [], del: [], extra: "" };
}

/** Line endings as `\n`, no final newline: what the page keeps and the codec writes. */
export function normalizeCode(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
}

/** Why a path is refused, in the renderer's words, or `null` when it is fine. */
export function pathProblem(path: string): string | null {
  if (path === "") return "is empty";
  if (path.length > MAX_PATH_LENGTH) return `is longer than ${MAX_PATH_LENGTH} characters`;
  if (path.startsWith("/")) return "must be relative, without a leading `/`";
  if (!/^[A-Za-z0-9._/-]+$/.test(path)) return "may use only letters, digits and `. _ - /`";
  if (path.split("/").some((part) => part === "" || part === "." || part === "..")) {
    return "has an empty, `.` or `..` part";
  }
  return null;
}

const encoder = new TextEncoder();

export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

export function projectBytes(project: Pick<CodeProject, "files">): number {
  return project.files.reduce((sum, file) => sum + byteLength(file.code), 0);
}

export function fileLineCount(file: CodeFile): number {
  return lineCount(file.code);
}

export function findFile(project: CodeProject, path: string): CodeFile | undefined {
  return project.files.find((file) => file.path === path);
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function folderOf(path: string): string {
  const at = path.lastIndexOf("/");
  return at === -1 ? "" : path.slice(0, at);
}

/** Whether `path` is a folder of the project: some file lives inside it. */
export function isFolder(project: CodeProject, path: string): boolean {
  return project.files.some((file) => file.path.startsWith(`${path}/`));
}

/** A range is usable on a file when it is ordered and inside it. */
export function rangesFit(ranges: readonly LineRange[], file: CodeFile): boolean {
  const total = fileLineCount(file);
  return ranges.every(([from, to]) => Number.isInteger(from) && Number.isInteger(to) && from >= 1 && to >= from && to <= total);
}
