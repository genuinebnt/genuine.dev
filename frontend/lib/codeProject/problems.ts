import { plural } from "../plural";
import type { ProjectCommand } from "./commands";
import { fileLineCount, findFile, MAX_BYTES, MAX_FILES, projectBytes, rangesFit, type CodeProject } from "./model";
import type { LineRange } from "./ranges";

/** One line of the editor's Checks list. A fix is a command, so a click on Fix is the same as typing it. */
export interface Problem {
  readonly kind: "stepLinesPastEnd" | "stepFileMissing" | "markerLinesPastEnd" | "overLimit" | "singleFile";
  readonly severity: "error" | "warning";
  readonly message: string;
  readonly file?: string;
  readonly stepId?: string;
  /** The line to open when the problem is clicked. */
  readonly line?: number;
  readonly fix?: { readonly label: string; readonly command: ProjectCommand };
}

/** The ranges cut to a file of `total` lines: past-the-end parts move to its last lines, empty ones go. */
export function clampRanges(ranges: readonly LineRange[], total: number): LineRange[] {
  const out: LineRange[] = [];
  for (const [from, to] of ranges) {
    if (from > total) continue;
    out.push([from, Math.min(to, total)]);
  }
  return out;
}

/** What the renderer would report on this project, found before it is saved. Pure, in document order. */
export function checkProject(project: CodeProject): Problem[] {
  const problems: Problem[] = [];
  if (project.files.length === 1 && project.steps.length === 0) {
    problems.push({ kind: "singleFile", severity: "warning", message: "A project with one file and no steps reads better as a plain code block" });
  }
  if (project.files.length > MAX_FILES) {
    problems.push({ kind: "overLimit", severity: "error", message: `A project holds at most ${MAX_FILES} files` });
  }
  if (projectBytes(project) > MAX_BYTES) {
    problems.push({ kind: "overLimit", severity: "error", message: `A project holds at most ${MAX_BYTES / 1024} KB of source` });
  }
  for (const file of project.files) {
    for (const kind of ["highlight", "ins", "del"] as const) {
      if (rangesFit(file[kind], file)) continue;
      const total = fileLineCount(file);
      problems.push({
        kind: "markerLinesPastEnd",
        severity: "error",
        message: `The ${kind} lines of ${file.path} reach past its last line (${total})`,
        file: file.path,
        line: total,
        fix: { label: "Trim to the file", command: { type: "setFileMarkers", path: file.path, markers: { [kind]: clampRanges(file[kind], total) } } },
      });
    }
  }
  project.steps.forEach((step, i) => {
    const file = findFile(project, step.file);
    if (!file) {
      problems.push({
        kind: "stepFileMissing",
        severity: "error",
        message: `Step ${i + 1} points at ${step.file}, which is not in the project`,
        stepId: step.id,
        fix: { label: "Remove the step", command: { type: "removeStep", id: step.id } },
      });
      return;
    }
    if (!rangesFit(step.ranges, file)) {
      const total = fileLineCount(file);
      problems.push({
        kind: "stepLinesPastEnd",
        severity: "error",
        message: `Step ${i + 1} points past the end of ${file.path}, which has ${plural(total, "line")}`,
        file: file.path,
        stepId: step.id,
        line: total,
        fix: { label: "Point at the nearest lines", command: { type: "editStep", id: step.id, patch: { ranges: clampRanges(step.ranges, total) } } },
      });
    }
  });
  return problems;
}
