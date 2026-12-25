/**
 * The assistant menu of a block (AGENT-PLAN N14). The list is not written here: it is the `aiActions` the render crate derives
 * from each directive's registry entry, so a directive added to the registry has its menu the day it is registered. This file
 * only words each action and says how it is asked of the assistant.
 */
import registry from "./directives.generated.json";

export type BlockAiActionId = "improve_inside" | "add_part" | "reorder_parts" | "turn_into" | "fix_args" | "explain";

export type BlockAiAction = {
  id: BlockAiActionId;
  /** The part an action is about (a tab, a step); only `add_part` names one itself, the others use the block's first. */
  part: string | null;
  label: string;
  /** Placeholder of the one line the action asks for, or null when it needs nothing more. */
  asks: string | null;
};

type Entry = { name: string; aliases: string[]; aiActions: string[] };
const entries = (registry as { directives: Entry[] }).directives;

const find = (name: string): Entry | undefined => entries.find((entry) => entry.name === name || entry.aliases.includes(name));

/** What a person calls a part whose directive name is shorthand. */
const PART_WORDS: Record<string, string> = { gitem: "card" };
const wordFor = (part: string) => PART_WORDS[part] ?? part;

/** The actions the registry gives a directive, in the order it lists them; nothing for a name it does not have. */
export function blockAiActions(name: string): BlockAiAction[] {
  const entry = find(name);
  if (!entry) return [];
  const parts = entry.aiActions.filter((action) => action.startsWith("add_part:")).map((action) => action.slice("add_part:".length));
  const firstPart = parts[0] ?? null;
  return entry.aiActions.map<BlockAiAction>((action) => {
    const [id, part] = action.split(":") as [BlockAiActionId, string | undefined];
    switch (id) {
      case "improve_inside":
        return { id, part: firstPart, label: firstPart ? `Improve what is inside each ${wordFor(firstPart)}` : "Improve what is inside", asks: null };
      case "add_part":
        return { id, part: part ?? null, label: `Add a ${wordFor(part ?? "part")}`, asks: `${wordFor(part ?? "part")} about…` };
      case "reorder_parts":
        return { id, part: firstPart, label: `Reorder or remove a ${wordFor(firstPart ?? "part")}`, asks: "e.g. move the last one first" };
      case "turn_into":
        return { id, part: null, label: "Turn into…", asks: null };
      case "fix_args":
        return { id, part: null, label: "Fix its arguments", asks: null };
      case "explain":
        return { id, part: null, label: "Explain this block", asks: null };
      default:
        return { id: id, part: null, label: action, asks: null };
    }
  });
}

/** What the assistant is told for the actions that rewrite the block; its answer is a version in the block's small chat. */
export function blockInstruction(name: string, action: BlockAiAction, line: string): string {
  const keep = `Keep the \`:::${name}\` directive, its arguments and every part that is not named here exactly as they are, and keep every number, name, link and code span.`;
  const said = line.trim();
  switch (action.id) {
    case "improve_inside":
      return `Improve the writing inside this ${name} block: clearer and tighter, the same meaning and the same facts. Only cut and reword what is there: add no fact, reason, example or consequence, make nothing longer, and leave titles, names and labels as they are. If it already reads well, answer with it unchanged. ${keep}`;
    case "add_part":
      return `Add one more ${action.part} to this ${name} block${said ? ` about: ${said}` : ""}. Say in it only what I asked for here, what the post already says or what is common knowledge about the subject; never make up what the author did, measured or chose, or why: where only the author knows, write \`TODO: you\` and what is missing. ${keep}`;
    case "reorder_parts":
      return `In this ${name} block, ${said || `put the ${action.part ?? "part"}s in the order that reads best for a newcomer`}. Change nothing else. ${keep}`;
    default:
      return "";
  }
}

const openings = (markdown: string) => [...markdown.matchAll(/^\s*:{3,}\s*([a-z][\w-]*.*?)\s*$/gm)].map((match) => match[1]);
const figures = (markdown: string): string[] => markdown.match(/\d+(?:[.,]\d+)*/g) ?? [];
const keptWhole = (markdown: string) => [...markdown.matchAll(/`[^`\n]+`|\]\([^)\s]+\)/g)].map((match) => match[0]);
const wordCount = (markdown: string) => markdown.split(/\s+/).filter(Boolean).length;
const without = (all: string[], some: string[]) => {
  const left = [...some];
  return all.filter((item) => {
    const at = left.indexOf(item);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
};

/**
 * What an answer to one of these actions did that the action does not allow, in words the model is sent back with; `null` when it
 * kept to it. A model asked to improve also likes to rename parts and to add reasons nobody gave.
 */
export function blockAnswerProblem(action: BlockAiAction, original: string, answer: string): string | null {
  const [had, has] = [openings(original), openings(answer)];
  const lost = without(had, has);
  const added = without(has, had);
  if (action.id === "improve_inside") {
    if (lost.length > 0 || added.length > 0) return `Every \`:::\` line stays exactly as it is, but ${lost.length > 0 ? `“${lost[0]}” was changed or left out` : `“${added[0]}” is new`}.`;
    const invented = figures(answer).find((figure) => !figures(original).includes(figure));
    if (invented) return `The figure ${invented} is not in the block. Add no facts.`;
    const dropped = without(keptWhole(original), keptWhole(answer))[0];
    if (dropped) return `${dropped} was left out or changed. Keep every link and code span.`;
    if (wordCount(answer) > wordCount(original)) return `The answer is longer than the block (${wordCount(answer)} words, it had ${wordCount(original)}). Only cut and reword: take out what you added.`;
  }
  if (action.id === "add_part") {
    if (lost.length > 0) return `“${lost[0]}” was changed or left out. Keep every part that is there exactly as it is and add one ${action.part}.`;
    if (added.filter((line) => line.split(/\s/)[0] === action.part).length !== 1) return `Add exactly one new ${action.part}.`;
  }
  if (action.id === "reorder_parts" && added.length > 0) return `“${added[0]}” is not in the block. Only move or remove parts.`;
  return null;
}

/** The question "Explain this block" puts to the assistant panel. */
export const explainQuestion = (name: string) => `Explain this ${name} block: what it shows the reader, what it needs to work, and how I would change it.`;
