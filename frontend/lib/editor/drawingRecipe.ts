import { askAgain, fixable, SPEC_FIELDS, SPEC_RULES } from "./diagramSpec";
import { blockBody } from "./askLines";
import { askUntilRight, parseJsonObject, type Ask } from "./repairLoop";
import { drawingFacts, extractSvg } from "./svgClean";
import type { Renderer } from "./renderWasm";

/**
 * The recipe of a drawing that is stored another way, as a picture (`:::diagram`) or as Mermaid: the model lists the boxes and arrows it
 * finds, and the result is checked against the words the old one shows.
 */

const recipeInstruction = (as: string) => `The text is a drawing as ${as}. Write the same boxes and arrows down; add nothing and leave nothing out, and keep every label word for word.
Shape: {${SPEC_FIELDS}}.
Rules: ${SPEC_RULES}.
Answer with the JSON only. If the drawing is not made of boxes joined by arrows (a plot, a memory layout, an illustration), answer {"not": "what it is, in a few words"} instead.`;

/** An SVG longer than this is sent as its words and part names only. */
const SVG_LIMIT = 24_000;

export type Recipe =
  | { kind: "written"; block: string; /** Words of the old drawing the new one lacks. */ missing: string[] }
  | { kind: "other"; what: string }
  | { kind: "failed"; problems: string[] };

/** The words a drawing shows, one entry per text element. */
export function drawnWords(svg: string): string[] {
  const words = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((match) => match[1].replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim());
  return [...new Set(words.filter(Boolean))];
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A name this short is kept whole or not at all; a longer label may be said in fewer words. */
const NAME_WORDS = 3;

/** Which of `words` are nowhere in `block`: names whole, and of a longer label its numbers and at least half of what it says. */
export function missingWords(words: string[], block: string): string[] {
  // A drawing breaks a label into lines, each in its own tag.
  const written = ` ${plain(block.replace(/<\/?(?:text|tspan)\b[^>]*>/g, " "))} `;
  const has = (word: string) => written.includes(` ${word} `);
  const isKept = (label: string) => {
    const parts = label.split(" ");
    if (has(label)) return true;
    return parts.length > NAME_WORDS && parts.every((part) => !/\d/.test(part) || has(part)) && parts.filter(has).length * 2 >= parts.length;
  };
  return words.filter((word) => plain(word) !== "" && !isKept(plain(word)));
}

const captionOf = (block: string) => /^:::\S+[ \t]+"([^"]*)"/.exec(block)?.[1]?.trim() ?? "";

/** The words of a Mermaid flowchart: what is in its boxes and on its arrows. */
export function flowchartWords(source: string): string[] {
  const words = [...source.replace(/%%.*/g, "").matchAll(/\[+([^[\]]+)\]|\(+([^()]+)\)|\{+([^{}]+)\}|\|([^|]+)\||--\s+([^->|]+?)\s+--/g)].map((match) => match.slice(1).find((group) => group !== undefined) ?? "");
  return [...new Set(words.map((word) => word.replace(/<br\s*\/?>/gi, " ").replace(/^[("/\\]+|[)"/\\]+$/g, "").replace(/\s+/g, " ").trim()).filter(Boolean))];
}

/** Whether a Mermaid block is a flowchart, which a recipe can say; its sequences, charts and plans are not. */
export const isFlowchart = (block: string): boolean => /^\s*(?:graph|flowchart)\b/m.test(block);

/** What the model reads of the old drawing, and the words the new one has to have. */
function oldDrawing(block: string): { as: string; text: string; words: string[] } | null {
  if (/^:::mermaid\b/.test(block)) {
    const text = blockBody(block);
    return { as: "Mermaid source", text, words: flowchartWords(text) };
  }
  const svg = extractSvg(block)?.svg;
  return svg ? { as: "SVG", text: sketch(svg), words: drawnWords(svg) } : null;
}

/** The SVG as the model needs it: what is drawn where, without the arrowheads, styles and comments. */
export function sketch(svg: string): string {
  const bare = svg.replace(/<(defs|style)\b[\s\S]*?<\/\1>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ");
  if (bare.length <= SVG_LIMIT) return bare;
  return drawingFacts(bare, [...bare.matchAll(/<g\b[^>]*\bid="([^"]+)"/g)].map((match) => ({ id: match[1] })));
}

/** Whether most boxes of a recipe touch no arrow: what the old drawing said by where things stand is then lost in it. */
function isLoose({ nodes, edges }: { nodes?: unknown; edges?: unknown }): boolean {
  if (!Array.isArray(nodes) || !Array.isArray(edges)) return false;
  const joined = new Set(edges.flatMap((edge: { from?: unknown; to?: unknown }) => [edge.from, edge.to]));
  return nodes.filter((node: { id?: unknown }) => !joined.has(node.id)).length * 2 > nodes.length;
}

export async function writeRecipe(ask: Ask, renderer: Pick<Renderer, "compileDiagram">, block: string, abandoned: () => boolean = () => false): Promise<Recipe> {
  const old = oldDrawing(block);
  if (!old) return { kind: "other", what: "a picture with no drawing in it" };
  const { words } = old;
  const first = recipeInstruction(old.as);
  const caption = captionOf(block);
  const result = await askUntilRight<Exclude<Recipe, { kind: "failed" }>>(
    ask,
    first,
    askAgain(first),
    old.text,
    (answer) => {
      const spec = parseJsonObject(answer) as Record<string, unknown> | null;
      if (!spec) return { value: null, problems: ["the answer was not a JSON object"] };
      if (typeof spec.not === "string" && spec.not.trim()) return { value: { kind: "other", what: spec.not.trim() }, problems: [] };
      const compiled = renderer.compileDiagram(caption ? { ...spec, title: caption } : spec);
      if ("error" in compiled) return { value: null, problems: compiled.error };
      if (isLoose(spec)) return { value: { kind: "other", what: "a picture whose parts stand apart" }, problems: [] };
      const missing = missingWords(words, compiled.ok.block);
      return {
        value: { kind: "written", block: compiled.ok.block, missing },
        problems: [...missing.map((word) => `“${word}” is written in the drawing but not in your answer`), ...fixable(compiled.ok.compiled.problems)],
      };
    },
    abandoned,
  );
  return result.ok ? result.value : { kind: "failed", problems: result.problems };
}
