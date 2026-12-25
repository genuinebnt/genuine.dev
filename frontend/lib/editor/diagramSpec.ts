import type { Attempt } from "./repairLoop";
import type { DiagramCompiled, DiagramProblem, Renderer } from "./renderWasm";

/**
 * Diagrams from a spec (AGENT-PLAN W14). The model writes a small JSON description of nodes and edges, never coordinates or SVG;
 * the renderer lays it out and draws it on theme tokens, so a diagram cannot come out misaligned or in a colour a theme lacks. What
 * the renderer finds wrong with the spec or the picture goes back to the model for at most two more tries.
 */

/** The fields a spec has, as the model is told them. */
export const SPEC_FIELDS = `"title": "the caption under it: what it shows, under 60 characters", "desc": "one or two sentences for a reader who cannot see it", "nodes": [{"id": "lower-case-with-hyphens", "label": "at most 32 characters", "tone": "acc" | "fnc" | "vio" | "grn" | "warn" | "bad" | "dim"}], "edges": [{"from": "node id", "to": "node id", "label": "optional, a short verb", "dashed": false}]`;

/** What a spec has to keep to. */
export const SPEC_RULES = `every edge joins two nodes in the list; use one tone for one kind of thing and "dim" for the least important`;

/** Problems a second try can fix: a spec the renderer refused, or a picture that is wrong, but not a colour the site's themes give. */
export function fixable(problems: DiagramProblem[]): string[] {
  return problems.filter((problem) => !problem.message.includes("theme")).map((problem) => problem.message);
}

/** Compiles a spec; the title is the figure's caption and its text alternative, so a spec without one is not finished. */
export function compileSpec(renderer: Pick<Renderer, "compileDiagram">, spec: unknown): Attempt<DiagramCompiled> {
  const result = renderer.compileDiagram(spec);
  if ("error" in result) return { value: null, problems: result.error };
  const untitled = String((spec as { title?: unknown }).title ?? "").trim() ? [] : ["the diagram has no title saying what it shows"];
  return { value: result.ok, problems: [...untitled, ...fixable(result.ok.compiled.problems)] };
}

/** The most of an earlier answer that goes back with what is wrong with it: the server takes 4,000 characters of instruction. */
const ANSWER_ROOM = 1_400;
const PROBLEMS_ROOM = 600;

/** `first` again, with the answer it got and what was found wrong with it. */
export const askAgain = (first: string) => (answer: string, problems: string[]) =>
  `${first}\nYour last answer was:\n${answer.slice(0, ANSWER_ROOM)}\nThese problems were found with it:\n${problems.map((problem) => `- ${problem}`).join("\n").slice(0, PROBLEMS_ROOM)}\nAnswer with the corrected JSON only.`;
