import { askUntilRight, parseJsonObject, type Ask } from "./repairLoop";
import type { ChoreoCompiled, Renderer } from "./renderWasm";

/**
 * Animation from steps (AGENT-PLAN W15). The model orders what happens to the parts of a drawing, by their ids; it never writes CSS,
 * keyframes or durations. The renderer turns the steps into stepped frames (`:::diagram-sequence`), a timeline to scrub and the
 * stylesheet, and says what it will not allow. Its refusals go back to the model for two corrections at most.
 */

/** The parts of a drawing a step can name: every id that starts like a node, an edge or another named part. */
export function targetIds(svg: string): string[] {
  const ids = [...svg.matchAll(/\sid="((?:node|edge|part)-[^"]+)"/g)].map((match) => match[1]);
  return [...new Set(ids)];
}

export function choreographyInstruction(ids: string[]): string {
  return `Order what happens, one step at a time, to explain the text with this drawing, and answer with JSON only.
Shape: {"steps": [{"do": "show" | "hide" | "dim" | "move", "targets": ["an id from the list"], "caption": "what the reader should notice, a short sentence", "dx": 0, "dy": 0, "with_previous": false, "speed": "fast" | "base" | "slow", "easing": "standard" | "spring"}]}.
Rules: three to eight steps; use only these ids: ${ids.join(", ")}; "show" fades a part in (it starts hidden), "dim" quiets a part so another stands out, "move" needs dx or dy in the drawing's units (at most 300), and "with_previous" starts a step together with the one before. Do not make anything blink; the first step starts the story, so start with what the text starts with.`;
}

const repairInstruction = (ids: string[]) => (previous: string, problems: string[]) =>
  `${choreographyInstruction(ids)}\nYour last answer was:\n${previous}\nThe renderer found these problems with it:\n${problems.map((problem) => `- ${problem}`).join("\n")}\nAnswer with the corrected JSON only.`;

export type Choreographed = { ok: true; compiled: ChoreoCompiled; tries: number } | { ok: false; problems: string[]; tries: number };

/** Asks for steps, compiles them against `svg` and returns the stepped frames, the timeline and the CSS. */
export async function writeChoreography(ask: Ask, renderer: Pick<Renderer, "compileChoreography">, svg: string, source: string, abandoned: () => boolean = () => false): Promise<Choreographed> {
  const ids = targetIds(svg);
  const result = await askUntilRight<ChoreoCompiled>(
    ask,
    choreographyInstruction(ids),
    repairInstruction(ids),
    source,
    (answer) => {
      const spec = parseJsonObject(answer);
      if (!spec) return { value: null, problems: ["the answer was not a JSON object"] };
      const compiled = renderer.compileChoreography(svg, spec);
      return "error" in compiled ? { value: null, problems: compiled.error } : { value: compiled.ok, problems: [] };
    },
    abandoned,
  );
  return result.ok ? { ok: true, compiled: result.value, tries: result.tries } : result;
}

/** A part's own `transform` attribute as CSS, when it is only translations (which is all a drawing from the cleaner or the diagram compiler has). */
export function cssTranslation(attribute: string | null): string | null {
  if (!attribute) return "";
  const parts = [...attribute.matchAll(/translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)/g)];
  const rest = attribute.replace(/translate\([^)]*\)/g, "").trim();
  if (rest) return null;
  return parts.map((part) => ` translate(${part[1]}px, ${part[2] ?? 0}px)`).join("");
}
