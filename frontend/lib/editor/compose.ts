/**
 * What the editor's assistant offers at the caret and over a selection: the `/ai` menu's actions
 * (read from the tool registry in `tools.ts`), the "Make block" list, and the card's verdict on an answer.
 * No React and no editor here, so the choices are testable.
 */
import { INSERT_ITEMS, type InsertItem } from "./blocks";
import { toolsFor, type CaretKind } from "./tools";

export type { CaretKind } from "./tools";

export type ComposeAction = {
  id: string;
  label: string;
  hint: string;
  /** Sent as the instruction. For an action on the block itself it is applied to the selected block. */
  instruction: string;
  /** True when the action changes the block under the caret instead of adding one beside it. */
  onBlock: boolean;
};

/** `/ai` actions for the block the caret is in: the registry's tools for that place, minus those that need selected text and those whose answer is a card of its own (the composer cannot draw it). */
export function composeActionsFor(kind: CaretKind): ComposeAction[] {
  return toolsFor(kind, false)
    .filter((tool) => tool.places !== "document" && tool.output !== "panel")
    .map((tool) => ({ id: tool.id, label: tool.label, hint: tool.hint, instruction: tool.instruction, onBlock: tool.scope === "block" }));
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
