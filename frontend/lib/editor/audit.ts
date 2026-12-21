/**
 * The accessibility and motion audit an assistant proposal must pass before it can be accepted (AGENT-PLAN §34 W21, the
 * minimum §65.4 C4 asks for): an image has alt text, a figure has a text alternative, nothing moves without a
 * `prefers-reduced-motion` path, and colour comes from the theme's tokens, never a literal.
 *
 * It reads Markdown, not the rendered page, so it cannot see computed styles; the rules the plan keeps for the browser pass
 * (axe, real contrast) are not here. A proposal is held to what it *adds*: a problem already in the text it replaces is not
 * blamed on the proposal (`newFindings`).
 */

export type AuditRule = "alt-text" | "motion" | "colour";

export interface AuditFinding {
  rule: AuditRule;
  /** 1-based line of the block the finding is in. */
  line: number;
  message: string;
}

const MOTION = /<animate(?:Transform|Motion)?\b|<set\b[^>]*attributeName|\banimation(?:-name)?\s*:|@keyframes|\btransition\s*:/i;
const REDUCED_MOTION = /prefers-reduced-motion/i;
const COLOUR_LITERAL = /\b(?:fill|stroke|stop-color|flood-color|color|background(?:-color)?)\s*[=:]\s*["']?\s*(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\()/i;
const EMPTY_ALT_IMAGE = /!\[\s*\]\([^)]*\)|<img\b(?![^>]*\balt\s*=\s*"[^"]+")[^>]*>/i;
const FIGURE_DIRECTIVE = /^:::(diagram|svg|diagram-sequence)\b/;
const TEXT_ALTERNATIVE = /<title\b|aria-label\s*=|aria-labelledby\s*=/i;

interface Block {
  /** 1-based line the block opens on. */
  line: number;
  /** The directive's name, or `null` for ordinary text between directives. */
  name: string | null;
  opening: string;
  text: string;
}

/** Splits Markdown into top-level blocks: each directive with everything inside it, and the text between them. Fenced code is left out. */
function blocks(markdown: string): Block[] {
  const found: Block[] = [];
  let current: Block | null = null;
  let depth = 0;
  let fence: string | null = null;
  markdown.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    const fenceMark = /^(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (fenceMark && fenceMark.startsWith(fence[0]) && fenceMark.length >= fence.length && line === fenceMark) fence = null;
      return;
    }
    if (fenceMark) {
      fence = fenceMark;
      return;
    }
    const open = /^:::([a-z][a-z-]*)(?:\s|$)/.exec(line);
    if (open) {
      if (depth === 0) {
        current = { line: index + 1, name: open[1], opening: line, text: line };
        found.push(current);
      } else if (current) current.text += `\n${line}`;
      depth += 1;
      return;
    }
    if (line === ":::" && depth > 0) {
      if (current) current.text += `\n${line}`;
      depth -= 1;
      if (depth === 0) current = null;
      return;
    }
    if (depth > 0 && current) {
      current.text += `\n${raw}`;
      return;
    }
    if (!line) return;
    const last = found.at(-1);
    if (last && last.name === null && last.line + last.text.split("\n").length === index + 1) last.text += `\n${raw}`;
    else found.push({ line: index + 1, name: null, opening: line, text: raw });
  });
  return found;
}

/** What is wrong with `markdown` for a reader who cannot see it, or cannot bear motion, or reads in a theme the author did not test. */
export function auditMarkdown(markdown: string): AuditFinding[] {
  const findings: AuditFinding[] = [];
  for (const block of blocks(markdown)) {
    if (EMPTY_ALT_IMAGE.test(block.text)) findings.push({ rule: "alt-text", line: block.line, message: "an image has no alt text" });
    const figure = FIGURE_DIRECTIVE.exec(block.opening);
    if (figure && /<svg\b/i.test(block.text) && !/"[^"]+"/.test(block.opening) && !TEXT_ALTERNATIVE.test(block.text) && !/:::step\s+"[^"]+"/.test(block.text)) {
      findings.push({ rule: "alt-text", line: block.line, message: `the :::${figure[1]} figure has no caption or <title> to say what it shows` });
    }
    if (MOTION.test(block.text) && !REDUCED_MOTION.test(block.text)) {
      findings.push({ rule: "motion", line: block.line, message: "it animates with no prefers-reduced-motion path" });
    }
    if (COLOUR_LITERAL.test(block.text)) findings.push({ rule: "colour", line: block.line, message: "it uses a colour literal instead of a theme token such as var(--acc)" });
  }
  return findings;
}

/** The findings in `after` that `before` did not already have (compared by rule and message, counting repeats). */
export function newFindings(before: string, after: string): AuditFinding[] {
  const had = new Map<string, number>();
  for (const finding of auditMarkdown(before)) had.set(`${finding.rule}:${finding.message}`, (had.get(`${finding.rule}:${finding.message}`) ?? 0) + 1);
  return auditMarkdown(after).filter((finding) => {
    const key = `${finding.rule}:${finding.message}`;
    const left = had.get(key) ?? 0;
    if (left > 0) {
      had.set(key, left - 1);
      return false;
    }
    return true;
  });
}
