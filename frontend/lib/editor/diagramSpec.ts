import { askUntilRight, parseJsonObject, type Ask } from "./repairLoop";
import type { DiagramCompiled, DiagramProblem, Renderer } from "./renderWasm";

/**
 * Diagrams from a spec (AGENT-PLAN W14). The model writes a small JSON description of nodes and edges, never coordinates or SVG;
 * the renderer lays it out and draws it on theme tokens, so a diagram cannot come out misaligned or in a colour a theme lacks. What
 * the renderer finds wrong with the spec or the picture goes back to the model for at most two more tries.
 */

export const DIAGRAM_INSTRUCTION = `Describe a diagram that illustrates the text as JSON, and answer with the JSON only.
Shape: {"direction": "right" | "down", "title": "what the diagram shows, one sentence", "desc": "one or two sentences for a reader who cannot see it", "nodes": [{"id": "lower-case-with-hyphens", "label": "at most 32 characters", "tone": "acc" | "fnc" | "vio" | "grn" | "warn" | "bad" | "dim"}], "edges": [{"from": "node id", "to": "node id", "label": "optional, a short verb", "dashed": false}]}.
Rules: three to twelve nodes; every edge joins two nodes in the list; use only names and steps the text mentions; use one tone for one kind of thing and "dim" for the least important; choose "down" when there are more than five steps in a row.`;

/** The JSON object in a model's answer. */
export const parseSpec = parseJsonObject;

/** Problems a second try can fix: a spec the renderer refused, or a picture that is wrong, but not a colour the site's themes give. */
export function fixable(problems: DiagramProblem[]): string[] {
  return problems.filter((problem) => !problem.message.includes("theme")).map((problem) => problem.message);
}

const repairInstruction = (previous: string, problems: string[]) =>
  `${DIAGRAM_INSTRUCTION}\nYour last answer was:\n${previous}\nThe renderer found these problems with it:\n${problems.map((problem) => `- ${problem}`).join("\n")}\nAnswer with the corrected JSON only.`;

export type Written =
  | { ok: true; compiled: DiagramCompiled; spec: unknown; tries: number }
  | { ok: false; problems: string[]; tries: number };

/** Asks for a spec, compiles it and sends what is wrong back (see `askUntilRight`); the last drawing that compiled is kept. */
export async function writeDiagram(ask: Ask, renderer: Pick<Renderer, "compileDiagram">, source: string, caption: string, abandoned: () => boolean = () => false): Promise<Written> {
  const result = await askUntilRight<{ compiled: DiagramCompiled; spec: unknown }>(
    ask,
    DIAGRAM_INSTRUCTION,
    repairInstruction,
    source,
    (answer) => {
      const spec = parseSpec(answer);
      if (!spec) return { value: null, problems: ["the answer was not a JSON object"] };
      const result = renderer.compileDiagram(spec, caption);
      if ("error" in result) return { value: null, problems: result.error };
      // The title is the drawing's text alternative.
      const untitled = caption || String((spec as { title?: unknown }).title ?? "").trim() ? [] : ["the diagram has no title saying what it shows"];
      return { value: { compiled: result.ok, spec }, problems: [...untitled, ...fixable(result.ok.compiled.problems)] };
    },
    abandoned,
  );
  return result.ok ? { ok: true, compiled: result.value.compiled, spec: result.value.spec, tries: result.tries } : result;
}
