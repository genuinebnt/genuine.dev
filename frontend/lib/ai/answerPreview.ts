// The card's view of an answer (board 39, M417, M418, M433): two lines of plain text, a mono meta line, and whether the answer is
// short enough to stay whole. A preview never shows markup: code becomes a chip with its language and length, a callout its
// kind, a table the word "table".

export type PreviewPart = { text: string } | { chip: string };

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#-]*)/;
const DIRECTIVE = /^\s*:{3,}\s*([A-Za-z][\w-]*)\s*([\w-]*)/;
const DIRECTIVE_END = /^\s*:{3,}\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const THEMATIC_BREAK = /^\s*([-*_])(\s*\1){2,}\s*$/;

/** A short answer is one paragraph that fits the preview, so the card shows it whole and offers no Open (M418). */
const SHORT_ANSWER_CHARS = 170;

/** Strips the inline marks (bold, italics, code, links) and leaves the words; a "[§ Heading]" citation keeps its words. */
function plainInline(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[(§[^\]]*)\]/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/^\s*>\s?/, "")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "· ")
    .trim();
}

/** The answer as plain parts, chips standing in for the blocks that cannot be read as text. */
export function previewParts(markdown: string): PreviewPart[] {
  const parts: PreviewPart[] = [];
  const words: string[] = [];
  const flush = () => {
    if (words.length) parts.push({ text: words.join(" ") });
    words.length = 0;
  };
  const lines = markdown.split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const fence = FENCE.exec(line);
    if (fence) {
      let end = index + 1;
      while (end < lines.length && !(lines[end].trim().startsWith(fence[1]) && lines[end].trim() === fence[1])) end += 1;
      const length = end - index - 1;
      flush();
      parts.push({ chip: `${fence[2] || "code"} · ${length} ${length === 1 ? "line" : "lines"}` });
      index = end + 1;
      continue;
    }
    const directive = DIRECTIVE.exec(line);
    if (directive) {
      let end = index + 1;
      while (end < lines.length && !DIRECTIVE_END.test(lines[end])) end += 1;
      flush();
      parts.push({ chip: directive[1] === "callout" && directive[2] ? directive[2] : directive[1] });
      index = end + 1;
      continue;
    }
    if (TABLE_ROW.test(line)) {
      let end = index;
      while (end < lines.length && TABLE_ROW.test(lines[end])) end += 1;
      flush();
      parts.push({ chip: "table" });
      index = end;
      continue;
    }
    const plain = THEMATIC_BREAK.test(line) ? "" : plainInline(line);
    if (plain) words.push(plain);
    index += 1;
  }
  flush();
  return parts;
}

/** The preview as one string, for a screen reader's label and for the length checks. */
export function previewText(markdown: string): string {
  return previewParts(markdown)
    .map((part) => ("chip" in part ? `[${part.chip}]` : part.text))
    .join(" ");
}

/** Whether the answer is one short paragraph of plain words, so it stays whole on the card. */
export function isShortAnswer(markdown: string): boolean {
  const parts = previewParts(markdown);
  return parts.length === 1 && "text" in parts[0] && !markdown.includes("\n\n") && parts[0].text.length <= SHORT_ANSWER_CHARS;
}

export type AnswerFacts = { words: number; code: number; callouts: number; tables: number; sections: number };

/** What the answer holds, counted from its text: the numbers the meta line prints. */
export function answerFacts(markdown: string): AnswerFacts {
  const facts: AnswerFacts = { words: 0, code: 0, callouts: 0, tables: 0, sections: 0 };
  for (const part of previewParts(markdown)) {
    if ("text" in part) facts.words += part.text.split(/\s+/).filter(Boolean).length;
    else if (part.chip === "table") facts.tables += 1;
    else if (/ · \d+ lines?$/.test(part.chip)) facts.code += 1;
    else facts.callouts += 1;
  }
  facts.sections = new Set(Array.from(markdown.matchAll(/\[§\s*([^\]]+?)\s*\]/g), (match) => match[1].toLowerCase())).size;
  return facts;
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "62 words · 1 code block · 2 sections", the mono line under a preview. */
export function metaLine(markdown: string): string {
  const facts = answerFacts(markdown);
  const bits = [plural(facts.words, "word")];
  if (facts.code) bits.push(plural(facts.code, "code block"));
  if (facts.callouts) bits.push(plural(facts.callouts, "callout"));
  if (facts.tables) bits.push(plural(facts.tables, "table"));
  if (facts.sections) bits.push(plural(facts.sections, "section"));
  return bits.join(" · ");
}
