import { plural } from "../plural";
import type { Renderer, SvgCleaned } from "./renderWasm";

/** The layout for a phone that may follow a drawing in its block. */
const FOR_PHONE = /<svg\b[^>]*\sdata-for="phone"/i;

/**
 * The first `<svg>…</svg>` in a block's Markdown (inside a `:::svg` block, a code fence or bare), with where it sits. The same picture
 * laid out for a phone stays where it is.
 */
export function extractSvg(markdown: string): { start: number; end: number; svg: string } | null {
  const start = markdown.search(/<svg[\s>]/i);
  if (start < 0) return null;
  const phone = markdown.slice(start + 1).search(FOR_PHONE);
  const close = (phone < 0 ? markdown : markdown.slice(0, start + 1 + phone)).toLowerCase().lastIndexOf("</svg>");
  if (close < start) return null;
  const end = close + "</svg>".length;
  return { start, end, svg: markdown.slice(start, end) };
}

/** The same picture laid out for a phone, where the block has it. */
export function extractPhoneSvg(markdown: string): { start: number; end: number; svg: string } | null {
  const start = markdown.search(FOR_PHONE);
  const close = markdown.toLowerCase().lastIndexOf("</svg>");
  if (start < 0 || close < start) return null;
  const end = close + "</svg>".length;
  return { start, end, svg: markdown.slice(start, end) };
}

/** The picture a `:::flow` or `:::diagram` block draws, or `null` for any other block and for one that cannot be drawn. */
export function drawnSvg(markdown: string, renderer: Pick<Renderer, "editFlow">): string | null {
  const name = /^:::(\S+)/.exec(markdown)?.[1];
  if (name === "flow") {
    const read = renderer.editFlow(markdown);
    return "ok" in read ? read.ok.drawn.wide.svg : null;
  }
  return name === "diagram" ? (extractSvg(markdown)?.svg ?? null) : null;
}

/** The block's Markdown with its SVG swapped for the cleaned one, so the `:::svg` line, the caption and the fence stay as they were. */
export function withCleanedSvg(markdown: string, found: { start: number; end: number }, cleaned: string): string {
  return `${markdown.slice(0, found.start)}${cleaned}${markdown.slice(found.end)}`;
}

/** What the model is asked about a drawing that has no words for a screen reader. It only ever names and describes. */
export const DESCRIBE_DRAWING =
  'The selected text lists the words drawn in a diagram and the ids of its parts. Answer with JSON only: {"title": "what the diagram shows, under 80 characters", "desc": "one or two sentences for a reader who cannot see it"}. Say only what the words and ids show.';

/** The words a drawing shows and the parts it has, which is all the model is sent: not the paths, not the post. */
export function drawingFacts(svg: string, targets: { id: string }[]): string {
  const words = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((match) => match[1].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  return `Words: ${[...new Set(words)].join(", ") || "none"}\nParts: ${targets.map((target) => target.id).join(", ") || "none"}`;
}

export type DrawingWords = { title: string; desc: string };

/** The title and description in an answer, or null when it gave neither as asked. */
export function readDescription(answer: string): DrawingWords | null {
  const from = answer.indexOf("{");
  const to = answer.lastIndexOf("}");
  if (from < 0 || to < from) return null;
  try {
    const { title, desc } = JSON.parse(answer.slice(from, to + 1)) as Partial<Record<keyof DrawingWords, unknown>>;
    if (typeof title !== "string" || typeof desc !== "string" || !title.trim() || !desc.trim()) return null;
    return { title: title.trim(), desc: desc.trim() };
  } catch {
    return null;
  }
}

export type CleanRow = { id: string; tone: "ok" | "warn"; title: string; detail: string };

const kilobytes = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`);

/** What the cleaner did, one row per kind of change, in the order of the report (board "Clean a pasted SVG, then audit it"). */
export function cleanRows(cleaned: SvgCleaned): CleanRow[] {
  const rows: CleanRow[] = [];
  const removed = cleaned.removed.reduce((total, item) => total + item.count, 0);
  if (removed > 0 || cleaned.bytes_after < cleaned.bytes_before) {
    rows.push({
      id: "cleaned",
      tone: "ok",
      title: "Cleaned",
      detail: `${cleaned.removed.map((item) => `${item.count} ${item.what}`).join(" · ") || "tidied"} · ${kilobytes(cleaned.bytes_before)} to ${kilobytes(cleaned.bytes_after)}`,
    });
  }
  if (cleaned.colours.length > 0) {
    const total = cleaned.colours.reduce((sum, item) => sum + item.count, 0);
    const shown = cleaned.colours.slice(0, 4).map((item) => `${item.from} → ${item.to}`);
    rows.push({ id: "colours", tone: "ok", title: "Colours mapped to tokens", detail: `${plural(total, "colour")}: ${shown.join(", ")}${cleaned.colours.length > 4 ? " …" : ""}` });
  }
  if (cleaned.kept_colours.length > 0) {
    rows.push({ id: "kept-colours", tone: "warn", title: "Colours with no close token", detail: `${cleaned.kept_colours.slice(0, 5).join(", ")} stay as drawn and will not follow the light and dark themes` });
  }
  if (cleaned.ids.length > 0) {
    rows.push({ id: "ids", tone: "ok", title: "Ids renamed", detail: cleaned.ids.slice(0, 4).map((item) => item.to).join(", ") + (cleaned.ids.length > 4 ? " …" : "") });
  }
  if (!cleaned.title) {
    rows.push({
      id: "title",
      tone: "warn",
      title: "No title or description",
      detail: cleaned.proposed_title ? `proposed: “${cleaned.proposed_title}”` : "the figure's caption will have to say what it shows",
    });
  }
  if (cleaned.animations > 0) {
    rows.push({ id: "motion", tone: "warn", title: "Animation kept", detail: `${cleaned.animations} animation ${cleaned.animations === 1 ? "element" : "elements"}; the Checks tab asks for a reduced-motion path` });
  }
  for (const [index, warning] of cleaned.warnings.entries()) rows.push({ id: `warning-${index}`, tone: "warn", title: "Check this", detail: warning });
  return rows;
}
