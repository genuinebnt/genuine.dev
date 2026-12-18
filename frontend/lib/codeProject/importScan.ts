import { isIgnored, parseGitignore } from "./gitignore";
import { MAX_BYTES, MAX_FILES } from "./model";

/** A file the browser read from a folder or a zip: its path from the chosen root and its size. */
export interface RawEntry {
  readonly path: string;
  readonly size: number;
}

/** A file that may be imported. `ticked` is the default choice before the writer changes it. */
export interface Found {
  readonly path: string;
  readonly size: number;
  readonly ticked: boolean;
}

/** A group of files left out and why; the dialog shows one chip per group with its count. */
export interface Skipped {
  readonly label: string;
  readonly count: number;
  /** `true` for a folder that was not opened at all (`.git`, `node_modules`), counted as one. */
  readonly folder: boolean;
}

export interface Scan {
  readonly found: readonly Found[];
  readonly skipped: readonly Skipped[];
  readonly skippedTotal: number;
}

/** A file larger than this is never taken: source for a post is read, not stored. */
export const MAX_FILE_BYTES = 32 * 1024;

/** Folders of dependencies and build output; the label is the folder's own name. */
export const DEPENDENCY_FOLDERS: ReadonlySet<string> = new Set([
  "node_modules", "target", "dist", "build", "out", ".venv", "venv", "__pycache__", ".next", ".nuxt", ".cache", ".gradle", "coverage", ".pytest_cache", ".mypy_cache",
]);

const LOCKFILES = new Set(["Cargo.lock", "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "poetry.lock", "go.sum", "Gemfile.lock", "composer.lock", "bun.lockb", "uv.lock"]);

const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|svgz|pdf|zip|gz|tgz|bz2|xz|7z|rar|jar|war|class|o|a|so|dylib|dll|exe|bin|wasm|rlib|rmeta|pyc|woff2?|ttf|otf|eot|mp[34]|mov|avi|webm|ogg|wav|flac|sqlite3?|db|DS_Store)$/i;

const SETTINGS = new Set([".gitignore", ".gitattributes", ".editorconfig", ".dockerignore", ".prettierignore"]);

const DOCS = /\.(md|markdown|txt|rst|adoc)$/i;

const MANIFESTS = new Set(["Cargo.toml", "package.json", "pyproject.toml", "go.mod", "Makefile", "requirements.txt"]);

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** Why a path is left out, or null when it may be imported. The first matching reason wins. */
function skipReason(path: string, size: number, rules: ReturnType<typeof parseGitignore>): { label: string; folder: boolean } | null {
  const parts = path.split("/");
  const folders = parts.slice(0, -1);
  const name = parts[parts.length - 1];
  if (folders.includes(".git")) return { label: ".git", folder: true };
  if (folders.includes(".vscode")) return { label: ".vscode", folder: false };
  if (name.startsWith(".env")) return { label: ".env", folder: false };
  const dependency = folders.find((f) => DEPENDENCY_FOLDERS.has(f));
  if (dependency) return { label: dependency, folder: true };
  if (isIgnored(rules, path)) return { label: "in .gitignore", folder: false };
  if (SETTINGS.has(name)) return { label: "git and editor files", folder: false };
  if (LOCKFILES.has(name)) return { label: "lockfiles", folder: false };
  if (BINARY.test(name)) return { label: "images and binaries", folder: false };
  if (size > MAX_FILE_BYTES) return { label: "over 32 KB", folder: false };
  return null;
}

/** Orders the files a reader would open first: manifests, then shallow before deep, then by name. */
function importOrder(a: RawEntry, b: RawEntry): number {
  const rank = (e: RawEntry) => (MANIFESTS.has(baseName(e.path)) ? 0 : 1);
  return rank(a) - rank(b) || a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path);
}

/**
 * Sorts what a folder or zip held into what may be imported and what is left out with a reason, the
 * way a developer would not commit it. Nothing is dropped silently: every group is counted. Files are
 * ticked in reading order while they fit the limits; documents (README) start unticked.
 */
export function scanEntries(entries: readonly RawEntry[], gitignoreText: string | null): Scan {
  const rules = gitignoreText ? parseGitignore(gitignoreText) : [];
  const found: RawEntry[] = [];
  const groups = new Map<string, { count: number; folder: boolean }>();
  for (const entry of entries) {
    const reason = skipReason(entry.path, entry.size, rules);
    if (!reason) {
      found.push(entry);
      continue;
    }
    const group = groups.get(reason.label) ?? { count: 0, folder: reason.folder };
    group.count++;
    groups.set(reason.label, group);
  }
  let count = 0;
  let bytes = 0;
  const ordered = [...found].sort(importOrder).map((entry): Found => {
    const fits = !DOCS.test(entry.path) && count < MAX_FILES && bytes + entry.size <= MAX_BYTES;
    if (fits) {
      count++;
      bytes += entry.size;
    }
    return { ...entry, ticked: fits };
  });
  const skipped = [...groups].map(([label, g]): Skipped => ({ label, count: g.count, folder: g.folder }));
  return { found: ordered, skipped, skippedTotal: skipped.reduce((n, s) => n + s.count, 0) };
}

/** What ticking `found` costs against the project's limits. */
export function budgetOf(found: readonly Found[], pickedPaths: ReadonlySet<string>): { files: number; bytes: number; over: boolean } {
  let files = 0;
  let bytes = 0;
  for (const f of found) {
    if (!pickedPaths.has(f.path)) continue;
    files++;
    bytes += f.size;
  }
  return { files, bytes, over: files > MAX_FILES || bytes > MAX_BYTES };
}

/** Whether bytes read from a file are text: a NUL in the first 8 KB means a binary the extension did not give away. */
export function looksBinary(bytes: Uint8Array): boolean {
  const end = Math.min(bytes.length, 8000);
  for (let i = 0; i < end; i++) if (bytes[i] === 0) return true;
  return false;
}
