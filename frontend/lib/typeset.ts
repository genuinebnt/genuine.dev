import katex from "katex";
import { formulaHtml } from "./formula";

/**
 * Typesets a page's formulas where it is put together, so they arrive drawn: drawing them in the browser took KaTeX, a second of a
 * phone's time and a jump of the text once the page was already being read. Only server components may import this; the browser draws
 * what it fetches or edits itself with `lib/katex.ts`.
 */

/** The renderer's two formulas: a `:::math` block, and `$…$` or `$$…$$` in a sentence. What is inside is escaped TeX, never markup. */
const FORMULA = /(<div class="math-block" data-math="display">|<span data-math-style="(inline|display)">)([^<]*)(<\/div>|<\/span>)/g;

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'", "&amp;": "&" };
const unescaped = (text: string) => text.replace(/&(?:lt|gt|quot|#39|#x27|amp);/g, (entity) => ENTITIES[entity]);

/** Enough for every formula of the site; the oldest goes first. */
const KEPT = 2000;
const drawn = new Map<string, string>();

function draw(tex: string, displayMode: boolean): string {
  const key = `${displayMode ? "d" : "i"}${tex}`;
  const known = drawn.get(key);
  if (known !== undefined) return known;
  const html = formulaHtml(katex, tex, displayMode);
  if (drawn.size >= KEPT) drawn.delete(drawn.keys().next().value as string);
  drawn.set(key, html);
  return html;
}

/** The rendered body with its formulas drawn. */
export function typesetFormulas(html: string): string {
  return html.replace(FORMULA, (whole, open: string, style: string | undefined, escaped: string, close: string) => {
    const tex = unescaped(escaped).trim();
    return tex ? `${open}${draw(tex, style !== "inline")}${close}` : whole;
  });
}

/** A page's document with its formulas drawn. */
export function typeset<Doc extends { body_html: string }>(doc: Doc): Doc {
  return { ...doc, body_html: typesetFormulas(doc.body_html) };
}
