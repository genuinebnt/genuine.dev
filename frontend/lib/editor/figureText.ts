/** The words drawn in an SVG (its labels and any title), in reading order, which is all a caption may be made from. */
export function figureWords(svg: string): string {
  const words = [...svg.matchAll(/<(?:text|title|desc|tspan)[^>]*>([^<]+)</g)].map((match) => match[1].replace(/\s+/g, " ").trim()).filter(Boolean);
  return [...new Set(words)].join(" · ");
}

/** What stands between a block's opening and closing lines. */
export const blockBody = (markdown: string): string => markdown.split("\n").slice(1, -1).join("\n").trim();

const CAPTION_MAX_CHARS = 140;

/** A model's caption as one plain line fit for a quoted argument: no quotes, no line breaks, not too long, not empty. */
export function cleanCaption(answer: string): string {
  const line = answer.split("\n").find((part) => part.trim())?.trim() ?? "";
  const plain = line.replace(/^["'“”]+|["'“”]+$/g, "").replace(/["“”]/g, "'").trim();
  return plain.length > CAPTION_MAX_CHARS ? plain.slice(0, CAPTION_MAX_CHARS).replace(/\s+\S*$/, "") : plain;
}

/** The block's Markdown with `caption` quoted at the end of its opening line, or `null` when the caption is empty or the block opens with no directive. */
export function captionedOpening(markdown: string, answer: string): string | null {
  const caption = cleanCaption(answer);
  const [opening, ...rest] = markdown.split("\n");
  if (!caption || !/^:::[a-z-]+/.test(opening)) return null;
  return [`${opening.trimEnd()} "${caption}"`, ...rest].join("\n");
}

const CSS_MOTION = /@keyframes|animation(?:-name)?\s*:|transition\s*:/;
/** SMIL moves without CSS, so a style rule cannot stop it. */
const SMIL_MOTION = /<(?:animate|animateTransform|animateMotion|set)[\s/>]/;

/**
 * The block's Markdown with a `prefers-reduced-motion` rule added to each drawing that animates through CSS, stopping it for a
 * reader who asked for less motion. The rule is scoped to the drawing's id (given one when it has none, from `key`), since a
 * style inside an inline SVG applies to the whole page. `null` when there is nothing such a rule can stop.
 */
export function withReducedMotion(markdown: string, key: string): string | null {
  if (SMIL_MOTION.test(markdown)) return null;
  let changed = 0;
  const next = markdown.replace(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g, (drawing: string, attributes: string, inner: string) => {
    if (!CSS_MOTION.test(drawing) || drawing.includes("prefers-reduced-motion")) return drawing;
    changed += 1;
    const own = /\sid="([A-Za-z][\w-]*)"/.exec(attributes)?.[1];
    const id = own ?? `still-${key}-${changed}`;
    const named = own ? attributes : ` id="${id}"${attributes}`;
    return `<svg${named}>${inner}<style>@media (prefers-reduced-motion: reduce) { #${id}, #${id} * { animation: none !important; transition: none !important; } }</style></svg>`;
  });
  return changed > 0 ? next : null;
}
