import { folderOf, type CodeProject } from "./model";

/** One line of the explorer: a folder or a file, indented by how deep it sits. */
export interface TreeRow {
  readonly kind: "dir" | "file";
  /** The full path; for a folder, the path of the folder itself. */
  readonly path: string;
  readonly name: string;
  readonly level: number;
}

interface Folder {
  readonly dirs: Map<string, Folder>;
  readonly files: string[];
}

const folder = (): Folder => ({ dirs: new Map(), files: [] });

/**
 * The explorer's rows, folders before files at every level and each group in name order. Folders are
 * implied by the paths (the Markdown has no folder entry), so `extraFolders` carries the empty ones the
 * explorer is holding for the writer until a file lands in them. A collapsed folder shows no children.
 */
export function treeRows(project: Pick<CodeProject, "files">, collapsed: ReadonlySet<string> = new Set(), extraFolders: readonly string[] = []): TreeRow[] {
  const root = folder();
  const dirAt = (parts: readonly string[]): Folder => {
    let at = root;
    for (const part of parts) {
      let next = at.dirs.get(part);
      if (!next) at.dirs.set(part, (next = folder()));
      at = next;
    }
    return at;
  };
  for (const { path } of project.files) {
    const parts = path.split("/");
    dirAt(parts.slice(0, -1)).files.push(path);
  }
  for (const path of extraFolders) dirAt(path.split("/"));

  const rows: TreeRow[] = [];
  const walk = (at: Folder, prefix: string, level: number) => {
    for (const name of [...at.dirs.keys()].sort(byName)) {
      const path = prefix + name;
      rows.push({ kind: "dir", path, name, level });
      const child = at.dirs.get(name);
      if (child && !collapsed.has(path)) walk(child, `${path}/`, level + 1);
    }
    for (const path of [...at.files].sort(byName)) {
      rows.push({ kind: "file", path, name: path.slice(path.lastIndexOf("/") + 1), level });
    }
  };
  walk(root, "", 0);
  return rows;
}

function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

/**
 * What the explorer picks a file's icon by: its extension, or its whole name when it has none (`Makefile`,
 * `.gitignore`), lower-cased. The renderer (`icon_key` in render::codebase) says the same for the reader.
 */
export function iconKey(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : name;
}

/**
 * Whether dragging `path` onto the folder `target` (`""` is the top) would move it: not onto the folder
 * it is already in, and a folder never into itself or something inside it.
 */
export function canDropInto(path: string, target: string): boolean {
  if (folderOf(path) === target) return false;
  return target !== path && !target.startsWith(`${path}/`);
}
