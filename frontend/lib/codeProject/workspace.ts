import { parseJsonc } from "./jsonc";
import type { RawEntry } from "./importScan";

/** One folder of a `.code-workspace`, as a path from the folder the file sits in (`""` is that folder itself). */
export interface WorkspaceFolder {
  readonly path: string;
  readonly name: string;
}

const normalise = (path: string) => path.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "").replace(/^\.$/, "");

/** The folders a `.code-workspace` lists; null when the file is not a workspace. */
export function parseWorkspace(text: string): WorkspaceFolder[] | null {
  const data = parseJsonc(text) as { folders?: { path?: unknown; name?: unknown }[] } | null;
  if (!data || !Array.isArray(data.folders)) return null;
  const out: WorkspaceFolder[] = [];
  for (const folder of data.folders) {
    if (typeof folder.path !== "string") continue;
    const path = normalise(folder.path);
    // A folder outside the one that was read cannot be imported from a browser.
    if (path.startsWith("..") || path.startsWith("/") || /^[a-z]:/i.test(path)) continue;
    out.push({ path, name: typeof folder.name === "string" && folder.name !== "" ? folder.name : path.split("/").pop() || "workspace" });
  }
  return out;
}

/** The entries inside `folder`, with its path taken off the front so they read as a project of their own. */
export function rebaseEntries<T extends RawEntry>(entries: readonly T[], folder: string): T[] {
  if (folder === "") return [...entries];
  return entries.filter((e) => e.path.startsWith(`${folder}/`)).map((e) => ({ ...e, path: e.path.slice(folder.length + 1) }));
}
