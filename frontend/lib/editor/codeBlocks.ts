import type { Node } from "@tiptap/pm/model";
import { languageName } from "./codeResults";
import type { Rendered } from "./renderWasm";

/** A runnable code block or project of the draft, as the server numbers it. */
export type CodeTarget = {
  /** The number the server knows it by (`runnable_sources` order). */
  index: number;
  /** Where the block starts in the editor's document. */
  pos: number;
  language: string;
  /** The block's text; empty for a project, which is tested as a whole and not fixed. */
  code: string;
  project: boolean;
  /** "Rust · ring buffer": the language, then the file name or the heading the block sits under. */
  label: string;
};

/**
 * The draft's runnable blocks with their server numbers. The renderer is the one that knows the numbering (a
 * `:::codebase` project counts once however many files it has, and only when it has an entry), so the editor's own
 * runnable blocks and projects are lined up with its list in document order.
 */
export function codeTargets(doc: Node, runnable: Rendered["runnable"]): CodeTarget[] {
  const targets: CodeTarget[] = [];
  let heading = "";
  let next = 0;
  doc.descendants((node, pos) => {
    if (node.type.name === "heading") heading = node.textContent.trim();
    const lone = node.type.name === "codeBlock" && node.attrs.runnable === true;
    const project = node.type.name === "directive" && node.attrs.name === "codebase";
    if (!lone && !project) return true;
    const entry = runnable[next];
    // A project the renderer cannot run has no number; skip it without using one up.
    if (!entry || entry.project !== project) return false;
    const language = project ? entry.language : String(node.attrs.language ?? entry.language);
    const name = project ? "project" : String(node.attrs.filename ?? "").trim() || heading;
    targets.push({ index: next, pos, language, code: project ? "" : node.textContent, project, label: name ? `${languageName(language)} · ${name}` : languageName(language) });
    next += 1;
    return false;
  });
  return targets;
}

/** The Markdown of each `:::codebase` project in the draft, in order. */
export function codebaseSources(doc: Node): string[] {
  const sources: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === "directive" && node.attrs.name === "codebase") sources.push(String(node.attrs.source ?? ""));
  });
  return sources;
}
