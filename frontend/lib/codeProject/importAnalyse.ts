import { detectProject, type Detected } from "./detect";
import type { ImportSource, SourceFile } from "./importRead";
import { looksBinary, scanEntries, type Scan } from "./importScan";
import { parseWorkspace, rebaseEntries, type WorkspaceFolder } from "./workspace";

export interface Analysis {
  /** The folder of the source the project is taken from; `""` is its top. */
  readonly root: string;
  /** The folders a `.code-workspace` at the top lists (those that hold files), or null when there is none. */
  readonly workspace: readonly WorkspaceFolder[] | null;
  readonly files: readonly SourceFile[];
  readonly scan: Scan;
  readonly detected: Detected | null;
}

const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: false }).decode(bytes);

const MANIFEST_FILES = ["Cargo.toml", "package.json", "go.mod", "pyproject.toml", ".vscode/launch.json"];

/** A text file read whole, or null when it is missing or too big to be a manifest. */
async function readSmall(files: readonly SourceFile[], path: string): Promise<string | null> {
  const file = files.find((f) => f.path === path);
  if (!file || file.size > 256 * 1024) return null;
  return decode(await file.read());
}

/**
 * What a dropped folder or zip holds: a workspace's folders, the files that may be imported with the
 * ones left out and why, and what the manifests suggest. `root` picks a folder of a `.code-workspace`;
 * left out it is the first. Reads only the few small files that decide this; the rest wait to be ticked.
 */
export async function analyse(source: ImportSource, root: string | null): Promise<Analysis> {
  const top = source.files.find((f) => !f.path.includes("/") && f.path.endsWith(".code-workspace"));
  const parsed = top ? parseWorkspace((await readSmall(source.files, top.path)) ?? "") : null;
  const withFiles = parsed?.filter((f) => rebaseEntries(source.files, f.path).length > 0) ?? null;
  const workspace = withFiles && withFiles.length > 0 ? withFiles : null;
  const chosen = root ?? workspace?.[0]?.path ?? "";
  const files = rebaseEntries(source.files, chosen);
  const manifests = new Map<string, string>();
  for (const path of MANIFEST_FILES) {
    const text = await readSmall(files, path);
    if (text !== null) manifests.set(path, text);
  }
  const scan = scanEntries(files, await readSmall(files, ".gitignore"));
  return { root: chosen, workspace, files, scan, detected: detectProject(files.map((f) => f.path), (p) => manifests.get(p) ?? null) };
}

/** Reads the picked files as text. A file that turns out to be binary is named, not imported. */
export async function readPicked(files: readonly SourceFile[], picked: ReadonlySet<string>): Promise<{ texts: { path: string; text: string }[]; binary: string[] }> {
  const texts: { path: string; text: string }[] = [];
  const binary: string[] = [];
  for (const file of files) {
    if (!picked.has(file.path)) continue;
    const bytes = await file.read();
    if (looksBinary(bytes)) binary.push(file.path);
    else texts.push({ path: file.path, text: decode(bytes) });
  }
  return { texts, binary };
}
