/**
 * What the editor's assistant offers at the caret and over a selection: the `/ai` menu's actions
 * (read from the tool registry in `tools.ts`), the "Make block" list, and the card's verdict on an answer.
 * No React and no editor here, so the choices are testable.
 */
import { INSERT_ITEMS, type InsertItem } from "./blocks";
import { nameOfKind } from "./blockKinds";
import { toolsFor, type CaretKind, type Tool } from "./tools";

export type { CaretKind } from "./tools";

/**
 * The registry's tools `/ai` offers for the block the caret is in: every one that applies to that kind of place,
 * needs no selected text and is about the block rather than the whole document. `drawing` says whether the block
 * holds an SVG, which the drawing tools need.
 */
export function composeActionsFor(kind: CaretKind, drawing = false): Tool[] {
  return toolsFor(kind, false).filter((tool) => tool.places !== "document" && (drawing || !tool.needsDrawing));
}

/** What running a `/ai` action does to the draft, in the words shown under it. */
export function composeActionEffect(tool: Tool): string {
  if (tool.handler === "run-block") return "runs it, changes nothing";
  if (tool.output === "panel") return "opens a card";
  return tool.scope === "block" || tool.scope === "selection" ? "changes this block" : "adds a block";
}

/** A directive the selection can become, read from the Insert menu's own templates so the two never disagree. */
export type MakeBlockOption = { item: InsertItem; directive: string };

export const MAKE_BLOCK_OPTIONS: MakeBlockOption[] = INSERT_ITEMS.flatMap((item) => {
  if (item.insert.kind !== "markdown") return [];
  const directive = /^:::([a-z-]+)/.exec(item.insert.source)?.[1];
  return directive ? [{ item, directive }] : [];
});

export function makeBlockInstruction(option: MakeBlockOption): string {
  // Tabs have a second item for their other layout, named by the word that lays them out so.
  const opening = option.item.id === option.directive ? option.directive : `${option.directive} ${option.item.id}`;
  return `Turn the selected text into a :::${opening} block (${option.item.label}: ${option.item.hint}). Keep its meaning and every fact; use only what the text says.`;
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

/** "Uses Callout and Tabs · tried twice", the line under the card's header. */
export function describeAttempt(directives: string[], attempts: number): string {
  const names = directives.map(nameOfKind);
  const uses = directives.length === 0 ? "Plain Markdown" : `Uses ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`}`;
  const tried = attempts <= 1 ? "" : attempts === 2 ? " · tried twice" : ` · tried ${attempts} times`;
  return `${uses}${tried}`;
}
