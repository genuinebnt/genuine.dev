import type { MenuIconName } from "@/components/ui/menuIcons";
import type { ProjectCommand } from "./commands";
import { baseName, folderOf, type CodeProject } from "./model";
import { fuzzyScore } from "./quickOpen";
import { rangesLabel } from "./ranges";

/** What choosing a row does. A `prompt` asks for one line of text first, then becomes a project command. */
export type PaletteAction =
  | { readonly kind: "openFile"; readonly path: string }
  | { readonly kind: "goToStep"; readonly id: string }
  | { readonly kind: "stepFromLines" }
  | { readonly kind: "prompt"; readonly prompt: PromptKind }
  | { readonly kind: "command"; readonly command: ProjectCommand }
  | { readonly kind: "replace" }
  | { readonly kind: "import" }
  | { readonly kind: "download" }
  | { readonly kind: "copyAll" };

export type PromptKind = "newFile" | "moveTo" | "rename";

export type PaletteGroup = "STEPS" | "FILES" | "PROJECT" | "OPEN";

export interface PaletteItem {
  readonly id: string;
  readonly group: PaletteGroup;
  readonly icon: MenuIconName;
  readonly label: string;
  /** The shortcut shown on the row, when there is one. */
  readonly keys?: string;
  readonly action: PaletteAction;
}

const GROUP_ORDER: readonly PaletteGroup[] = ["STEPS", "FILES", "PROJECT", "OPEN"];

/**
 * Every command that is allowed in the current state, as rows. A row for something that cannot happen
 * (set the entry that is already the entry, step from lines with no file open) is not listed, which is
 * also the set a tool-using assistant would be offered.
 */
export function paletteItems(project: CodeProject, activePath: string | null): PaletteItem[] {
  const items: PaletteItem[] = [];
  if (activePath) items.push({ id: "step-lines", group: "STEPS", icon: "plus", label: "Add step from selected lines", keys: "⌘⇧S", action: { kind: "stepFromLines" } });
  project.steps.forEach((step, i) =>
    items.push({ id: `step-${step.id}`, group: "STEPS", icon: "right", label: `Go to step ${i + 1}: ${step.text.length > 40 ? `${step.text.slice(0, 40)}…` : step.text} (${baseName(step.file)} ${rangesLabel(step.ranges)})`, action: { kind: "goToStep", id: step.id } }),
  );
  items.push({ id: "new-file", group: "FILES", icon: "file", label: "New file here…", action: { kind: "prompt", prompt: "newFile" } });
  if (activePath) {
    items.push({ id: "rename", group: "FILES", icon: "edit", label: `Rename ${baseName(activePath)}…`, action: { kind: "prompt", prompt: "rename" } });
    items.push({ id: "move", group: "FILES", icon: "folder", label: `Move ${baseName(activePath)} to…`, action: { kind: "prompt", prompt: "moveTo" } });
    items.push({ id: "duplicate", group: "FILES", icon: "duplicate", label: `Duplicate ${baseName(activePath)}`, action: { kind: "command", command: { type: "duplicateFile", path: activePath } } });
    if (project.entry !== activePath) items.push({ id: "entry", group: "PROJECT", icon: "play", label: `Set ${baseName(activePath)} as entry`, action: { kind: "command", command: { type: "setEntry", path: activePath } } });
  }
  if (project.entry) items.push({ id: "no-entry", group: "PROJECT", icon: "close", label: "Clear the entry file", action: { kind: "command", command: { type: "setEntry", path: null } } });
  items.push({ id: "import", group: "PROJECT", icon: "share", label: "Import a project…", action: { kind: "import" } });
  items.push({ id: "replace", group: "PROJECT", icon: "search", label: "Find and replace in project", keys: "⌘⇧H", action: { kind: "replace" } });
  if (project.files.length > 0) {
    items.push({ id: "download", group: "PROJECT", icon: "download", label: "Download as zip", action: { kind: "download" } });
    items.push({ id: "copy", group: "PROJECT", icon: "duplicate", label: "Copy all files", action: { kind: "copyAll" } });
  }
  for (const file of project.files) items.push({ id: `open-${file.path}`, group: "OPEN", icon: "file", label: file.path, action: { kind: "openFile", path: file.path } });
  return items;
}

/** The rows to show for what is typed: everything grouped in order when empty, the best matches first otherwise. */
export function filterPalette(items: readonly PaletteItem[], query: string): PaletteItem[] {
  const needle = query.trim();
  if (needle === "") return GROUP_ORDER.flatMap((group) => items.filter((i) => i.group === group && i.group !== "OPEN"));
  return items
    .map((item, order) => ({ item, order, match: fuzzyScore(item.label, needle) }))
    .filter((x): x is { item: PaletteItem; order: number; match: { score: number; indices: number[] } } => x.match !== null)
    .sort((a, b) => b.match.score - a.match.score || a.order - b.order)
    .map((x) => x.item);
}

/** What a prompt starts with: the folder of the open file, so "New file here" really is here. */
export function promptStart(prompt: PromptKind, activePath: string | null): string {
  const folder = activePath ? folderOf(activePath) : "";
  if (prompt === "rename") return activePath ?? "";
  return folder === "" ? "" : `${folder}${prompt === "newFile" ? "/" : ""}`;
}

/** The command a prompt's answer stands for; null when there is nothing to do. */
export function promptCommand(prompt: PromptKind, answer: string, activePath: string | null): ProjectCommand | null {
  const text = answer.trim().replace(/^\/+/, "");
  if (prompt === "newFile") return text === "" || text.endsWith("/") ? null : { type: "createFile", path: text };
  if (!activePath) return null;
  if (prompt === "rename") return text === "" || text === activePath ? null : { type: "renameEntry", path: activePath, to: text };
  return text === activePath ? null : { type: "moveEntries", paths: [activePath], toFolder: text.replace(/\/+$/, "") };
}
