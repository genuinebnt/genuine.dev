/** The words drawn in an SVG (its labels and any title), in reading order, which is all a caption may be made from. */
export function figureWords(svg: string): string {
  const words = [...svg.matchAll(/<(?:text|title|desc|tspan)[^>]*>([^<]+)</g)].map((match) => match[1].replace(/\s+/g, " ").trim()).filter(Boolean);
  return [...new Set(words)].join(" · ");
}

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
