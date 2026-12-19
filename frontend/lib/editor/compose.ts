/**
 * What the editor's assistant offers at the caret and over a selection, as plain data: the `/ai` menu's
 * actions for the block you are in, the "Make block" list, and the card's verdict on an answer.
 * No React and no editor here, so the choices are testable.
 */
import { INSERT_ITEMS, type InsertItem } from "./blocks";

/** The kind of place the caret is in, which decides what `/ai` offers. */
export type CaretKind = "empty" | "paragraph" | "heading" | "code" | "list" | "table" | "directive" | "other";

export type ComposeAction = {
  id: string;
  label: string;
  hint: string;
  /** Sent as the instruction. For an action on the block itself it is applied to the selected block. */
  instruction: string;
  /** True when the action changes the block under the caret instead of adding one beside it. */
  onBlock: boolean;
};

const WRITE_BEFORE: ComposeAction = {
  id: "before",
  label: "Write the paragraph before it",
  hint: "",
  instruction: "Write the paragraph that should come just before this block, leading into it. Do not repeat the block.",
  onBlock: false,
};

/** `/ai` actions by block kind. Each is an instruction the composer already understands. */
export function composeActionsFor(kind: CaretKind): ComposeAction[] {
  switch (kind) {
    case "empty":
      return [
        { id: "draft", label: "Draft this section", hint: "from the heading above", instruction: "Draft the section that belongs here, from the nearest heading above and the rest of the draft. Match its voice and depth.", onBlock: false },
        { id: "continue", label: "Continue from the last paragraph", hint: "", instruction: "Continue the draft from the paragraph above with the next paragraph or two.", onBlock: false },
        { id: "example", label: "Add an example", hint: "code or a small scenario", instruction: "Add a short, concrete example that illustrates the point just made above.", onBlock: false },
      ];
    case "paragraph":
      return [
        { id: "tighten", label: "Tighten", hint: "same meaning, fewer words", instruction: "Tighten this paragraph. Keep every fact, its voice and its Markdown.", onBlock: true },
        { id: "expand", label: "Expand", hint: "a sentence or two more", instruction: "Expand this paragraph with a sentence or two more detail, in the same voice.", onBlock: true },
        { id: "explain", label: "Explain it more simply", hint: "for a newcomer", instruction: "Rewrite this paragraph so a newcomer would follow it, without losing accuracy.", onBlock: true },
        { id: "callout", label: "Turn it into a callout", hint: "block", instruction: "Turn this paragraph into the :::callout directive that fits it best (pick the tone), keeping its meaning.", onBlock: true },
        { id: "diagram", label: "Add a diagram for it", hint: "mermaid or SVG", instruction: "Write a diagram that illustrates this paragraph: a :::mermaid block if it is nodes and edges, otherwise a small :::diagram SVG. Answer with the diagram only.", onBlock: false },
      ];
    case "heading":
      return [
        { id: "outline", label: "Outline under it", hint: "bullets", instruction: "Write a short bullet outline of what the section under this heading should cover, given the rest of the draft.", onBlock: false },
        { id: "draft", label: "Draft the section", hint: "", instruction: "Draft the section under this heading, matching the draft's voice and depth.", onBlock: false },
      ];
    case "code":
      return [
        { id: "explain", label: "Explain it line by line", hint: "", instruction: "Explain this code block line by line in plain prose, as the paragraph that follows it.", onBlock: false },
        { id: "test", label: "Add a test", hint: "same language", instruction: "Write a test for this code block, in the same language, in a fenced code block.", onBlock: false },
        { id: "variants", label: "Show two variants in tabs", hint: "block", instruction: "Show this code as two variants (for example two approaches or two languages) in a :::tabs block, with a one-line explanation in each tab.", onBlock: true },
        WRITE_BEFORE,
      ];
    case "list":
      return [
        { id: "steps", label: "Turn it into numbered steps", hint: "", instruction: "Turn this list into a numbered procedure, one clear step each, keeping every item.", onBlock: true },
        { id: "table", label: "Turn it into a table", hint: "matrix", instruction: "Turn this list into a :::matrix table with sensible columns.", onBlock: true },
        { id: "cards", label: "Turn it into cards", hint: "block", instruction: "Turn this list into a :::cards block, one card per item.", onBlock: true },
      ];
    case "table":
      return [
        { id: "summarise", label: "Summarise the table", hint: "a paragraph after it", instruction: "Write a short paragraph after this table that says what it shows and the one thing to take from it.", onBlock: false },
        { id: "matrix", label: "Style it as a matrix", hint: "block", instruction: "Wrap this table in the :::matrix directive, unchanged.", onBlock: true },
      ];
    default:
      return [
        { id: "after", label: "Write the next paragraph", hint: "", instruction: "Write the paragraph that should follow this block.", onBlock: false },
        WRITE_BEFORE,
      ];
  }
}

/** A directive the selection can become, read from the Insert menu's own templates so the two never disagree. */
export type MakeBlockOption = { item: InsertItem; directive: string };

export const MAKE_BLOCK_OPTIONS: MakeBlockOption[] = INSERT_ITEMS.flatMap((item) => {
  if (item.insert.kind !== "markdown") return [];
  const directive = /^:::([a-z-]+)/.exec(item.insert.source)?.[1];
  return directive ? [{ item, directive }] : [];
});

export function makeBlockInstruction(option: MakeBlockOption): string {
  return `Turn the selected text into a :::${option.directive} block (${option.item.label}: ${option.item.hint}). Keep its meaning and every fact; use only what the text says.`;
}

export type Verdict =
  | { kind: "verified" }
  | { kind: "needs-a-look"; problems: string[] };

/** The card's chip: clean means the renderer had nothing to say about the answer. */
export function verdictOf(diagnostics: { line: number; message: string }[]): Verdict {
  return diagnostics.length === 0
    ? { kind: "verified" }
    : { kind: "needs-a-look", problems: diagnostics.map((d) => `line ${d.line}: ${d.message}`) };
}

/** "Uses callout and tabs · tried twice", the line under the card's header. */
export function describeAttempt(directives: string[], attempts: number): string {
  const uses = directives.length === 0 ? "Plain Markdown" : `Uses ${directives.length === 1 ? directives[0] : `${directives.slice(0, -1).join(", ")} and ${directives.at(-1)}`}`;
  const tried = attempts <= 1 ? "" : attempts === 2 ? " · tried twice" : ` · tried ${attempts} times`;
  return `${uses}${tried}`;
}
