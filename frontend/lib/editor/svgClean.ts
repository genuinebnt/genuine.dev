import type { SvgCleaned } from "./renderWasm";

/** The first `<svg>…</svg>` in a block's Markdown (inside a `:::svg` block, a code fence or bare), with where it sits. */
export function extractSvg(markdown: string): { start: number; end: number; svg: string } | null {
  const start = markdown.search(/<svg[\s>]/i);
  if (start < 0) return null;
  const close = markdown.toLowerCase().lastIndexOf("</svg>");
  if (close < start) return null;
  const end = close + "</svg>".length;
  return { start, end, svg: markdown.slice(start, end) };
}

/** The block's Markdown with its SVG swapped for the cleaned one, so the `:::svg` line, the caption and the fence stay as they were. */
export function withCleanedSvg(markdown: string, found: { start: number; end: number }, cleaned: string): string {
  return `${markdown.slice(0, found.start)}${cleaned}${markdown.slice(found.end)}`;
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
    rows.push({ id: "colours", tone: "ok", title: "Colours mapped to tokens", detail: `${total} ${total === 1 ? "colour" : "colours"}: ${shown.join(", ")}${cleaned.colours.length > 4 ? " …" : ""}` });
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
