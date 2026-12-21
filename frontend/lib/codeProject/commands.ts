import { diffRegion, followEdit, type EditRegion } from "./edit";
import {
  baseName,
  folderOf,
  isFolder,
  MAX_BYTES,
  MAX_FILES,
  newFile,
  normalizeCode,
  pathProblem,
  projectBytes,
  STEP_COLORS,
  rangesFit,
  findFile,
  type CodeFile,
  type CodeProject,
  type CodeStep,
} from "./model";
import { repoPathProblem, repoProblem } from "./github";
import type { LineRange } from "./ranges";

/**
 * Everything the explorer, the keyboard, the context menu and the agent can do to a project. One pure
 * function per command (`apply`), so every caller follows the same rules and a command either applies
 * whole or not at all.
 */
export type ProjectCommand =
  | { type: "createFile"; path: string; text?: string; language?: string }
  | { type: "renameEntry"; path: string; to: string }
  | { type: "moveEntries"; paths: readonly string[]; toFolder: string }
  | { type: "duplicateFile"; path: string }
  | { type: "deleteEntries"; paths: readonly string[] }
  | { type: "setFileText"; path: string; text: string }
  | { type: "setFileLanguage"; path: string; language: string }
  | { type: "setFileMarkers"; path: string; markers: Partial<Pick<CodeFile, "highlight" | "ins" | "del">> }
  | { type: "setTitle"; title: string }
  | { type: "setEntry"; path: string | null }
  /** Where the files live on GitHub: `repo` as `owner/name` (or `null` for none) and the folder inside it. */
  | { type: "setRepo"; repo: string | null; path: string | null }
  | { type: "importFiles"; files: readonly { path: string; text: string; language?: string }[]; conflicts: "skip" | "replace" | "rename" }
  | { type: "addStep"; id?: string; file: string; ranges?: readonly LineRange[]; text: string; index?: number }
  | { type: "editStep"; id: string; patch: Partial<{ file: string; ranges: readonly LineRange[]; text: string; color: number | null }> }
  | { type: "moveStep"; id: string; index: number }
  | { type: "removeStep"; id: string };

export type CommandErrorCode =
  | "InvalidPath"
  | "PathTaken"
  | "UnknownFile"
  | "UnknownStep"
  | "OverLimit"
  | "StepLinesOutOfRange"
  | "MarkerLinesOutOfRange"
  | "InvalidValue";

export interface CommandError {
  readonly code: CommandErrorCode;
  readonly message: string;
  /** The file or step the error is about. */
  readonly ref?: string;
}

/** What a command changed, for the toast and for an agent's report. */
export interface Change {
  readonly entity: "file" | "step" | "project";
  readonly op: "added" | "removed" | "changed" | "renamed" | "moved";
  readonly ref: string;
}

export type CommandResult =
  | { readonly ok: true; readonly project: CodeProject; readonly changes: readonly Change[]; readonly notes: readonly string[] }
  | { readonly ok: false; readonly error: CommandError };

class Refused extends Error {
  constructor(readonly error: CommandError) {
    super(error.message);
  }
}

function refuse(code: CommandErrorCode, message: string, ref?: string): never {
  throw new Refused({ code, message, ref });
}

interface Outcome {
  project: CodeProject;
  changes: Change[];
  notes: string[];
}

function requireFile(project: CodeProject, path: string): CodeFile {
  return findFile(project, path) ?? refuse("UnknownFile", `There is no file ${path} in this project`, path);
}

function requirePath(path: string): void {
  const problem = pathProblem(path);
  if (problem) refuse("InvalidPath", `The path ${path || "(empty)"} ${problem}`, path);
}

/** A path clashes with another file when it is the same, or one is a folder the other lives in. */
function clashes(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

function checkLimits(files: readonly CodeFile[]): void {
  if (files.length > MAX_FILES) refuse("OverLimit", `A project holds at most ${MAX_FILES} files`);
  if (projectBytes({ files }) > MAX_BYTES) refuse("OverLimit", `A project holds at most ${MAX_BYTES / 1024} KB of source`);
}

export function nextStepId(steps: readonly CodeStep[]): string {
  const highest = steps.reduce((max, step) => Math.max(max, Number(/^s(\d+)$/.exec(step.id)?.[1] ?? 0)), 0);
  return `s${highest + 1}`;
}

/** The step's lines after its file's text changed, plus how many were lost. */
function followSteps(steps: readonly CodeStep[], path: string, region: EditRegion | null, notes: string[]): CodeStep[] {
  if (!region) return [...steps];
  let lostSteps = 0;
  const followed = steps.map((step) => {
    if (step.file !== path || step.ranges.length === 0) return step;
    const { ranges, lost } = followEdit(step.ranges, region);
    if (lost === 0) return { ...step, ranges };
    if (ranges.length === 0) lostSteps++;
    return { ...step, ranges };
  });
  if (lostSteps > 0) notes.push(`${lostSteps} step${lostSteps === 1 ? "" : "s"} in ${path} lost the lines they pointed at and now show the whole file`);
  return followed;
}

function followFile(file: CodeFile, region: EditRegion | null): Pick<CodeFile, "highlight" | "ins" | "del"> {
  if (!region) return { highlight: file.highlight, ins: file.ins, del: file.del };
  const follow = (ranges: readonly LineRange[]) => followEdit(ranges, region).ranges;
  return { highlight: follow(file.highlight), ins: follow(file.ins), del: follow(file.del) };
}

/** Sets a file's text, carrying markers and steps along with the lines they point at. */
function withText(project: CodeProject, path: string, text: string, notes: string[]): CodeProject {
  const file = requireFile(project, path);
  const code = normalizeCode(text);
  const region = diffRegion(file.code, code);
  if (!region) return project;
  const files = project.files.map((f) => (f === file ? { ...f, code, ...followFile(f, region) } : f));
  checkLimits(files);
  return { ...project, files, steps: followSteps(project.steps, path, region, notes) };
}

/** Moves entries to new paths in one step: files, the entry marker and every step that names them follow. */
function remap(project: CodeProject, mapping: ReadonlyMap<string, string>): Outcome {
  if (mapping.size === 0) return { project, changes: [], notes: [] };
  const targets = [...mapping.values()];
  for (const target of targets) requirePath(target);
  const next = project.files.map((file) => mapping.get(file.path) ?? file.path);
  for (let i = 0; i < next.length; i++) {
    for (let j = i + 1; j < next.length; j++) {
      if (clashes(next[i], next[j])) refuse("PathTaken", `${next[i]} would clash with ${next[j]}`, next[i]);
    }
  }
  const files = project.files.map((file, i) => (next[i] === file.path ? file : { ...file, path: next[i] }));
  const steps = project.steps.map((step) => (mapping.has(step.file) ? { ...step, file: mapping.get(step.file) as string } : step));
  const entry = project.entry !== null && mapping.has(project.entry) ? (mapping.get(project.entry) as string) : project.entry;
  const changes = [...mapping].filter(([from, to]) => from !== to).map(([from, to]): Change => ({ entity: "file", op: "renamed", ref: `${from} → ${to}` }));
  return { project: { ...project, files, steps, entry }, changes, notes: [] };
}

/** Every file path a path stands for: the file itself, or each file inside the folder. */
function expand(project: CodeProject, path: string): string[] {
  const inside = project.files.filter((f) => f.path === path || f.path.startsWith(`${path}/`)).map((f) => f.path);
  if (inside.length === 0) refuse("UnknownFile", `There is no file or folder ${path} in this project`, path);
  return inside;
}

function freeCopyPath(project: CodeProject, path: string, taken: ReadonlySet<string> = new Set()): string {
  const folder = folderOf(path);
  const name = baseName(path);
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  const prefix = folder ? `${folder}/` : "";
  for (let n = 1; ; n++) {
    const candidate = `${prefix}${stem}-copy${n === 1 ? "" : `-${n}`}${ext}`;
    if (!project.files.some((f) => clashes(f.path, candidate)) && !taken.has(candidate)) return candidate;
  }
}

const LANGUAGE = /^[A-Za-z0-9+#_-]{0,24}$/;

function run(project: CodeProject, command: ProjectCommand): Outcome {
  const notes: string[] = [];
  switch (command.type) {
    case "createFile": {
      requirePath(command.path);
      if (project.files.some((f) => clashes(f.path, command.path))) refuse("PathTaken", `${command.path} is already taken`, command.path);
      if (command.language !== undefined && !LANGUAGE.test(command.language)) refuse("InvalidValue", "A language is a short word such as rust or ts");
      const files = [...project.files, newFile(command.path, command.text ?? "", command.language ?? "")];
      checkLimits(files);
      return { project: { ...project, files }, changes: [{ entity: "file", op: "added", ref: command.path }], notes };
    }
    case "renameEntry": {
      const folder = isFolder(project, command.path);
      const mapping = new Map(
        expand(project, command.path).map((path) => [path, folder ? `${command.to}${path.slice(command.path.length)}` : command.to] as const),
      );
      return remap(project, mapping);
    }
    case "moveEntries": {
      if (command.toFolder !== "") requirePath(command.toFolder);
      const mapping = new Map<string, string>();
      for (const path of command.paths) {
        if (command.toFolder === path || command.toFolder.startsWith(`${path}/`)) refuse("InvalidPath", `${path} cannot move into itself`, path);
        const destination = `${command.toFolder ? `${command.toFolder}/` : ""}${baseName(path)}`;
        const folder = isFolder(project, path);
        for (const file of expand(project, path)) mapping.set(file, folder ? `${destination}${file.slice(path.length)}` : destination);
      }
      return remap(project, mapping);
    }
    case "duplicateFile": {
      const file = requireFile(project, command.path);
      const path = freeCopyPath(project, command.path);
      const files = [...project.files, { ...file, path }];
      checkLimits(files);
      return { project: { ...project, files }, changes: [{ entity: "file", op: "added", ref: path }], notes };
    }
    case "deleteEntries": {
      const gone = new Set(command.paths.flatMap((path) => expand(project, path)));
      const steps = project.steps.filter((step) => !gone.has(step.file));
      const removed = project.steps.length - steps.length;
      if (removed > 0) notes.push(`Removed ${removed} step${removed === 1 ? "" : "s"} that pointed at the deleted file${gone.size === 1 ? "" : "s"}`);
      return {
        project: { ...project, files: project.files.filter((f) => !gone.has(f.path)), steps, entry: project.entry !== null && gone.has(project.entry) ? null : project.entry },
        changes: [...gone].map((path): Change => ({ entity: "file", op: "removed", ref: path })),
        notes,
      };
    }
    case "setFileText": {
      const next = withText(project, command.path, command.text, notes);
      return { project: next, changes: next === project ? [] : [{ entity: "file", op: "changed", ref: command.path }], notes };
    }
    case "setFileLanguage": {
      requireFile(project, command.path);
      const language = command.language.trim().toLowerCase();
      if (!LANGUAGE.test(language)) refuse("InvalidValue", "A language is a short word such as rust or ts");
      return {
        project: { ...project, files: project.files.map((f) => (f.path === command.path ? { ...f, language } : f)) },
        changes: [{ entity: "file", op: "changed", ref: command.path }],
        notes,
      };
    }
    case "setFileMarkers": {
      const file = requireFile(project, command.path);
      const next = { ...file, ...command.markers };
      for (const kind of ["highlight", "ins", "del"] as const) {
        // Only what this command sets is checked, so fixing one broken marker is not blocked by another.
        if (command.markers[kind] !== undefined && !rangesFit(next[kind], file)) refuse("MarkerLinesOutOfRange", `The ${kind} lines reach past the end of ${command.path}`, command.path);
      }
      return { project: { ...project, files: project.files.map((f) => (f === file ? next : f)) }, changes: [{ entity: "file", op: "changed", ref: command.path }], notes };
    }
    case "setTitle": {
      const title = command.title.trim();
      if (title.length > 120 || /[\r\n"]/.test(title)) refuse("InvalidValue", "A title is one line of at most 120 characters, without quotes");
      return { project: { ...project, title }, changes: [{ entity: "project", op: "changed", ref: "title" }], notes };
    }
    case "setRepo": {
      const repo = command.repo?.trim() || null;
      const path = repo ? command.path?.trim().replace(/\/+$/, "") || null : null;
      const repoWhy = repo ? repoProblem(repo) : null;
      if (repoWhy) refuse("InvalidValue", `The repository ${repoWhy}`);
      const pathWhy = path ? repoPathProblem(path) : null;
      if (pathWhy) refuse("InvalidValue", `The folder ${pathWhy}`);
      return { project: { ...project, repo, repoPath: path }, changes: [{ entity: "project", op: "changed", ref: "repo" }], notes };
    }
    case "setEntry": {
      if (command.path !== null) requireFile(project, command.path);
      return { project: { ...project, entry: command.path }, changes: [{ entity: "project", op: "changed", ref: "entry" }], notes };
    }
    case "importFiles": {
      let next = project;
      const taken = new Set<string>();
      for (const incoming of command.files) {
        requirePath(incoming.path);
        const existing = findFile(next, incoming.path);
        const clash = !existing && next.files.some((f) => clashes(f.path, incoming.path));
        if (!existing && !clash) {
          next = { ...next, files: [...next.files, newFile(incoming.path, incoming.text, incoming.language ?? "")] };
        } else if (command.conflicts === "skip") {
          notes.push(`Skipped ${incoming.path}, which is already in the project`);
        } else if (command.conflicts === "replace" && existing) {
          next = withText(next, incoming.path, incoming.text, notes);
        } else {
          const path = freeCopyPath(next, incoming.path, taken);
          taken.add(path);
          next = { ...next, files: [...next.files, newFile(path, incoming.text, incoming.language ?? "")] };
        }
      }
      checkLimits(next.files);
      const added = next.files.length - project.files.length;
      return { project: next, changes: added > 0 ? [{ entity: "file", op: "added", ref: `${added} file${added === 1 ? "" : "s"}` }] : [], notes };
    }
    case "addStep": {
      const file = requireFile(project, command.file);
      const ranges = command.ranges ?? [];
      if (!rangesFit(ranges, file)) refuse("StepLinesOutOfRange", `The step's lines reach past the end of ${command.file}`, command.file);
      const text = command.text.trim();
      if (text === "") refuse("InvalidValue", "A step needs a sentence for the reader");
      if (command.id !== undefined && project.steps.some((s) => s.id === command.id)) refuse("InvalidValue", `There is already a step ${command.id}`, command.id);
      const step: CodeStep = { id: command.id ?? nextStepId(project.steps), file: command.file, ranges, text };
      const at = Math.max(0, Math.min(project.steps.length, command.index ?? project.steps.length));
      const steps = [...project.steps.slice(0, at), step, ...project.steps.slice(at)];
      return { project: { ...project, steps }, changes: [{ entity: "step", op: "added", ref: step.id }], notes };
    }
    case "editStep": {
      const step = project.steps.find((s) => s.id === command.id) ?? refuse("UnknownStep", `There is no step ${command.id}`, command.id);
      const fileChanged = command.patch.file !== undefined && command.patch.file !== step.file;
      const file = requireFile(project, command.patch.file ?? step.file);
      const ranges = command.patch.ranges ?? (fileChanged ? [] : step.ranges);
      if (!rangesFit(ranges, file)) refuse("StepLinesOutOfRange", `The step's lines reach past the end of ${file.path}`, file.path);
      const text = command.patch.text === undefined ? step.text : command.patch.text.trim();
      if (text === "") refuse("InvalidValue", "A step needs a sentence for the reader");
      const color = command.patch.color === undefined ? step.color : (command.patch.color ?? undefined);
      if (color !== undefined && (!Number.isInteger(color) || color < 1 || color > STEP_COLORS)) refuse("InvalidValue", `A step colour is a number from 1 to ${STEP_COLORS}`);
      const edited: CodeStep = { id: step.id, file: file.path, ranges, text, ...(color === undefined ? {} : { color }) };
      return { project: { ...project, steps: project.steps.map((s) => (s === step ? edited : s)) }, changes: [{ entity: "step", op: "changed", ref: step.id }], notes };
    }
    case "moveStep": {
      const from = project.steps.findIndex((s) => s.id === command.id);
      if (from === -1) refuse("UnknownStep", `There is no step ${command.id}`, command.id);
      const to = Math.max(0, Math.min(project.steps.length - 1, command.index));
      if (to === from) return { project, changes: [], notes };
      const steps = [...project.steps];
      const [moved] = steps.splice(from, 1);
      steps.splice(to, 0, moved);
      return { project: { ...project, steps }, changes: [{ entity: "step", op: "moved", ref: command.id }], notes };
    }
    case "removeStep": {
      if (!project.steps.some((s) => s.id === command.id)) refuse("UnknownStep", `There is no step ${command.id}`, command.id);
      return { project: { ...project, steps: project.steps.filter((s) => s.id !== command.id) }, changes: [{ entity: "step", op: "removed", ref: command.id }], notes };
    }
  }
}

/** Applies one command. A refusal leaves the project exactly as it was. */
export function apply(project: CodeProject, command: ProjectCommand): CommandResult {
  try {
    const outcome = run(project, command);
    return { ok: true, ...outcome };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, error: e.error };
    throw e;
  }
}

/** Applies a batch as one: if any command is refused, none of them is applied. One batch is one undo entry. */
export function applyAll(
  project: CodeProject,
  commands: readonly ProjectCommand[],
): CommandResult | { readonly ok: false; readonly error: CommandError; readonly index: number } {
  let current = project;
  const changes: Change[] = [];
  const notes: string[] = [];
  for (const [index, command] of commands.entries()) {
    const result = apply(current, command);
    if (!result.ok) return { ...result, index };
    current = result.project;
    changes.push(...result.changes);
    notes.push(...result.notes);
  }
  return { ok: true, project: current, changes, notes };
}

/** How many steps deleting these paths would remove, so the explorer can ask first and say so. */
export function stepsThatNameAny(project: CodeProject, paths: readonly string[]): number {
  const gone = new Set(paths.flatMap((path) => project.files.filter((f) => f.path === path || f.path.startsWith(`${path}/`)).map((f) => f.path)));
  return project.steps.filter((step) => gone.has(step.file)).length;
}

