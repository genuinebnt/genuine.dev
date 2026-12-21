import type { CodebaseWire, ParsedCodebaseWire } from "../editor/renderWasm";
import type { CodeProject } from "./model";
import type { LineRange } from "./ranges";

/** What the form can edit: the project, or the reasons it cannot hold this block (then the source is all there is). */
export type LoadedProject = { readonly project: CodeProject; readonly problems: readonly string[] };

const toRanges = (ranges: readonly (readonly [number, number])[]): LineRange[] => ranges.map(([from, to]) => [from, to] as const);

/**
 * The module's project as the editor's model. Steps get their ids here, by position, because the
 * Markdown has none; every command writes the block and reads it back, so an id lasts one edit.
 */
export function fromWire(parsed: ParsedCodebaseWire): LoadedProject {
  const { project, problems } = parsed;
  return {
    problems,
    project: {
      title: project.title,
      entry: project.entry,
      repo: project.repo ?? null,
      repoPath: project.repoPath ?? null,
      files: project.files.map((file) => ({
        path: file.path,
        language: file.language,
        code: file.code,
        highlight: toRanges(file.highlight),
        ins: toRanges(file.ins),
        del: toRanges(file.del),
        extra: file.extra,
      })),
      steps: project.steps.map((step, i) => ({ id: `s${i + 1}`, file: step.file, ranges: toRanges(step.ranges), text: step.text, ...(step.color ? { color: step.color } : {}) })),
    },
  };
}

export function toWire(project: CodeProject): CodebaseWire {
  return {
    title: project.title,
    entry: project.entry,
    repo: project.repo ?? null,
    repoPath: project.repoPath ?? null,
    files: project.files.map((file) => ({
      path: file.path,
      language: file.language,
      code: file.code,
      highlight: file.highlight.map(([from, to]) => [from, to]),
      ins: file.ins.map(([from, to]) => [from, to]),
      del: file.del.map(([from, to]) => [from, to]),
      extra: file.extra,
    })),
    steps: project.steps.map((step) => ({ file: step.file, ranges: step.ranges.map(([from, to]) => [from, to]), text: step.text, color: step.color ?? null })),
  };
}
