import type { ProjectCommand } from "./commands";
import { baseName, type CodeProject } from "./model";

export type Conflicts = "skip" | "replace" | "rename";

/** Paths the import would land on top of, so the dialog can ask before it overwrites anything. */
export function clashingPaths(project: CodeProject, incoming: readonly string[]): string[] {
  const have = new Set(project.files.map((f) => f.path));
  return incoming.filter((p) => have.has(p));
}

/**
 * The commands for an import, one undo step: the files, then the entry the manifest suggested (only when
 * the project has none yet and the file is in), then a name when the project has none.
 */
export function importCommands(
  project: CodeProject,
  files: readonly { path: string; text: string }[],
  options: { conflicts: Conflicts; entry: string | null; title: string },
): ProjectCommand[] {
  const commands: ProjectCommand[] = [{ type: "importFiles", files, conflicts: options.conflicts }];
  const lands = options.entry !== null && files.some((f) => f.path === options.entry);
  if (lands && project.entry === null) commands.push({ type: "setEntry", path: options.entry });
  const title = options.title.trim();
  if (project.title === "" && title !== "") commands.push({ type: "setTitle", title: title.slice(0, 120).replace(/["\r\n]/g, "") });
  return commands;
}

/** A name for the project from a folder or zip's own name: its last segment without the `-main` of a repository zip. */
export function titleFromSource(name: string): string {
  return baseName(name).replace(/[-_](main|master)$/i, "");
}
