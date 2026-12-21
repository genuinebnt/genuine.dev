import type { DiagramCompiled, DiagramProblem, Renderer } from "./renderWasm";

/**
 * Diagrams from a spec (AGENT-PLAN W14). The model writes a small JSON description of nodes and edges, never coordinates or SVG;
 * the renderer lays it out and draws it on theme tokens, so a diagram cannot come out misaligned or in a colour a theme lacks. What
 * the renderer finds wrong with the spec or the picture goes back to the model for at most two more tries.
 */

export const DIAGRAM_INSTRUCTION = `Describe a diagram that illustrates the text as JSON, and answer with the JSON only.
Shape: {"direction": "right" | "down", "title": "what the diagram shows, one sentence", "desc": "one or two sentences for a reader who cannot see it", "nodes": [{"id": "lower-case-with-hyphens", "label": "at most 32 characters", "tone": "acc" | "fnc" | "vio" | "grn" | "warn" | "bad" | "dim"}], "edges": [{"from": "node id", "to": "node id", "label": "optional, a short verb", "dashed": false}]}.
Rules: three to twelve nodes; every edge joins two nodes in the list; use only names and steps the text mentions; use one tone for one kind of thing and "dim" for the least important; choose "down" when there are more than five steps in a row.`;

/** Rounds of "fix these" the model gets after its first answer. */
export const REPAIR_ROUNDS = 2;

/** The JSON object in a model's answer, which may be fenced or have a sentence around it. */
export function parseSpec(answer: string): unknown | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(answer);
  const candidates = [fenced?.[1], answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1), answer];
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    try {
      const value: unknown = JSON.parse(candidate);
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
    } catch {
      // The next way of reading it.
    }
  }
  return null;
}

/** Problems a second try can fix: a spec the renderer refused, or a picture that is wrong, but not a colour the site's themes give. */
export function fixable(problems: DiagramProblem[]): string[] {
  return problems.filter((problem) => !problem.message.includes("theme")).map((problem) => problem.message);
}

const repairInstruction = (previous: string, problems: string[]) =>
  `${DIAGRAM_INSTRUCTION}\nYour last answer was:\n${previous}\nThe renderer found these problems with it:\n${problems.map((problem) => `- ${problem}`).join("\n")}\nAnswer with the corrected JSON only.`;

export type Written =
  | { ok: true; compiled: DiagramCompiled; spec: unknown; tries: number }
  | { ok: false; problems: string[]; tries: number };

type Ask = (instruction: string, text: string) => Promise<string>;

/**
 * Asks for a spec, compiles it and sends what is wrong back until it is right or the rounds run out. The last drawing that compiled is
 * kept. `abandoned` is checked before each correction so a card that was closed stops spending requests.
 */
export async function writeDiagram(ask: Ask, renderer: Pick<Renderer, "compileDiagram">, source: string, caption: string, abandoned: () => boolean = () => false): Promise<Written> {
  let instruction = DIAGRAM_INSTRUCTION;
  let best: { compiled: DiagramCompiled; spec: unknown; wrong: number } | null = null;
  let problems: string[] = [];
  for (let tries = 1; tries <= REPAIR_ROUNDS + 1; tries++) {
    if (tries > 1 && abandoned()) return { ok: false, problems: ["the card was closed"], tries: tries - 1 };
    const answer = await ask(instruction, source);
    const spec = parseSpec(answer);
    if (!spec) {
      problems = ["the answer was not a JSON object"];
    } else {
      const result = renderer.compileDiagram(spec, caption);
      if ("error" in result) {
        problems = result.error;
      } else {
        const wrong = fixable(result.ok.compiled.problems);
        if (!best || wrong.length < best.wrong) best = { compiled: result.ok, spec, wrong: wrong.length };
        if (wrong.length === 0) return { ok: true, compiled: result.ok, spec, tries };
        problems = wrong;
      }
    }
    instruction = repairInstruction(answer, problems);
  }
  return best ? { ok: true, compiled: best.compiled, spec: best.spec, tries: REPAIR_ROUNDS + 1 } : { ok: false, problems, tries: REPAIR_ROUNDS + 1 };
}
