/**
 * Prose against code (docs/AGENT-PLAN.md §68.2 N6, board A4): places where the words of a post disagree with its code or
 * with themselves. Found by extraction and edit distance, never by a model, so it runs with the assistant off and every
 * hit can be shown with the two places it compares. Four kinds: a name in the prose that is one letter or two off a name in
 * the code, a number that two places give differently for the same thing, a count that the list below it contradicts, and a
 * reference to a figure, table or listing that does not exist.
 */
import type { Node } from "@tiptap/pm/model";

export type ProseCodeKind = "name" | "number" | "count" | "reference";

export type ProseCodeFinding = {
  kind: ProseCodeKind;
  /** The block the finding is about: the prose, not the code it compares with. */
  pos: number;
  title: string;
  detail: string;
  /** For a misspelt name: the range of the inline code in the prose, what it says now, and what the code says. */
  replace?: { from: number; to: number; text: string; with: string };
};

const MAX_FINDINGS = 8;
const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]{3,}/g;
const SPOKEN_COUNTS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const COUNTED = "steps?|items?|stages?|phases?|options?|ways?|reasons?|rules?|things?|points?";
const COUNT_PHRASE = new RegExp(`\\b(${Object.keys(SPOKEN_COUNTS).join("|")}|\\d{1,2})\\s+(${COUNTED})\\b`, "i");
const REFERENCE = /\b(figure|fig\.|table|listing)\s+(\d{1,2})\b/gi;
const QUANTITY = /\b((?:[a-z]+\s+){1,2})(\d[\d,]*(?:\.\d+)?)\s?(ms|µs|ns|s|kb|mb|gb|%|x)\b/gi;

/** Letters that differ, counting an insertion, a deletion or a change as one. */
export function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

const asNumber = (digits: string): number => Number(digits.replace(/,/g, ""));
const ordinal = (n: number): string => ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);

type Prose = { pos: number; node: Node };

function readDocument(doc: Node) {
  const prose: Prose[] = [];
  const codeNames = new Set<string>();
  let figures = 0;
  let tables = 0;
  let listings = 0;
  doc.descendants((node, pos) => {
    if (node.type.name === "codeBlock") {
      listings += 1;
      for (const name of node.textContent.match(IDENTIFIER) ?? []) codeNames.add(name);
      return false;
    }
    if (node.type.name === "image") figures += 1;
    if (node.type.name === "table") tables += 1;
    if (node.isTextblock) {
      prose.push({ pos, node });
      return false;
    }
    return true;
  });
  return { prose, codeNames, figures, tables, listings };
}

/** The code names a piece of inline code could be a slip of: close in letters, same first letter, not itself in the code. */
function nearName(written: string, codeNames: Set<string>): string | null {
  if (codeNames.has(written) || written.length < 4) return null;
  let best: string | null = null;
  for (const name of codeNames) {
    if (name[0] !== written[0] || Math.abs(name.length - written.length) > 2) continue;
    const distance = editDistance(written, name);
    if (distance >= 1 && distance <= 2 && (best === null || distance < editDistance(written, best))) best = name;
  }
  return best;
}

function listLength(node: Node | null | undefined): number | null {
  return node && (node.type.name === "orderedList" || node.type.name === "bulletList") ? node.childCount : null;
}

export function proseCodeFindings(doc: Node): ProseCodeFinding[] {
  const { prose, codeNames, figures, tables, listings } = readDocument(doc);
  const found: ProseCodeFinding[] = [];
  const named = new Set<string>();
  const quantities = new Map<string, { value: number; text: string }>();

  for (const { pos, node } of prose) {
    const text = node.textContent;

    node.forEach((child, offset) => {
      const marked = child.isText && child.marks.some((mark) => mark.type.name === "code");
      if (!marked) return;
      const written = (child.text ?? "").replace(/\(\)$/, "");
      const name = nearName(written, codeNames);
      if (!name || named.has(written)) return;
      named.add(written);
      const from = pos + 1 + offset;
      found.push({ kind: "name", pos, title: "A name differs from the code", detail: `\`${written}\` in the text, \`${name}\` in the code`, replace: { from, to: from + (child.text ?? "").length, text: child.text ?? "", with: child.text?.endsWith("()") ? `${name}()` : name } });
    });

    for (const match of text.matchAll(QUANTITY)) {
      const key = `${match[1].trim().toLowerCase()}|${match[3].toLowerCase()}`;
      const value = asNumber(match[2]);
      const earlier = quantities.get(key);
      if (!earlier) quantities.set(key, { value, text: match[0].trim() });
      else if (earlier.value !== value) {
        found.push({ kind: "number", pos, title: "Two numbers for the same thing", detail: `“${earlier.text}” earlier, “${match[0].trim()}” here` });
      }
    }

    const counted = COUNT_PHRASE.exec(text);
    if (counted) {
      const said = SPOKEN_COUNTS[counted[1].toLowerCase()] ?? Number(counted[1]);
      const after = doc.resolve(pos + node.nodeSize).nodeAfter;
      const actual = listLength(after);
      if (actual !== null && actual !== said) {
        found.push({ kind: "count", pos, title: "The count and the list disagree", detail: `“${counted[0]}” over a list of ${ordinal(actual)}` });
      }
    }

    for (const match of text.matchAll(REFERENCE)) {
      const word = match[1].toLowerCase();
      const wanted = Number(match[2]);
      const have = word.startsWith("fig") ? figures : word === "table" ? tables : listings;
      if (wanted > have) {
        found.push({ kind: "reference", pos, title: "A reference to something that is not there", detail: `“${match[0]}”, but the post has ${have === 0 ? "no" : `only ${have}`} ${word.startsWith("fig") ? "figure" : word}${have === 1 ? "" : "s"}` });
      }
    }
  }
  return found.slice(0, MAX_FINDINGS);
}
