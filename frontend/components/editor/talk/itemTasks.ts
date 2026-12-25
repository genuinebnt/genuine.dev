import type { Node } from "@tiptap/pm/model";
import { ALT_INSTRUCTION, addColumnInstruction, BLOCK_ACTION_LABELS, CAPTION_INSTRUCTION, DESCRIBE_INSTRUCTION } from "../../../lib/editor/blockActions";
import { blockAnswerProblem, blockInstruction, type BlockAiAction } from "../../../lib/editor/blockMenu";
import { fixErrorInstruction } from "../../../lib/editor/codeActions";
import { CODE_EDITS } from "../../../lib/editor/codeActions";
import { makeBlockInstruction, type MakeBlockOption } from "../../../lib/editor/compose";
import type { SelectionKind } from "../../../lib/editor/selectionActions";
import { editSpecFor } from "../aiTasks";
import type { Wanted } from "../extensions/itemTalks";
import type { AiAction } from "../FormatStrip";
import type { Task } from "./task";

/** The quick actions of an item, as what is asked in its box. */

export const THREE_VERSIONS: Task = { asked: "Three versions", three: true, countedAs: "Suggest" };

export function rewriteTask(action: AiAction): Task {
  return { asked: action, instruction: `${editSpecFor(action)?.instruction ?? action} Keep any Markdown in it.`, countedAs: action };
}

export function codeTask(id: string): Task {
  const edit = CODE_EDITS.find((entry) => entry.id === id);
  // The code is changed line by line, so it is told what to do and not in which form to answer.
  return { asked: edit?.label ?? id, instruction: (edit?.instruction ?? id).replace(/ Answer with the code only.*$/, ""), countedAs: edit?.label };
}

export const languageTask = (language: string): Task => ({ asked: `Convert to ${language}`, language, countedAs: "Convert" });

export const makeTask = (option: MakeBlockOption): Task => ({ asked: `Make it ${option.item.label.toLowerCase()}`, instruction: makeBlockInstruction(option), to: option.directive, keepsWords: true, countedAs: "Write a block" });

export const FIX_ERROR: Wanted = {
  label: "Fix this error",
  placeholder: "Paste the compiler or runtime error",
  task: (line) => ({ asked: `Fix this error: ${line.split("\n")[0]}`, instruction: fixErrorInstruction(line).replace(/ Answer with the code only, no fence and no explanation\./, ""), countedAs: "Fix this error" }),
};

export const ADD_COLUMN: Wanted = {
  label: BLOCK_ACTION_LABELS.table[1],
  placeholder: "What should the new column hold?",
  task: (line) => ({ asked: `Add a column: ${line}`, instruction: addColumnInstruction(line), keepsWords: true, countedAs: "Write a block" }),
};

const [ALT, CAPTION, DESCRIBE] = BLOCK_ACTION_LABELS.image;
const withoutForm = (instruction: string) => instruction.replace(/ Answer with the .* only\.$/, "");
export const PICTURE_TASKS: Task[] = [
  { asked: ALT, instruction: withoutForm(ALT_INSTRUCTION), countedAs: "Alt text" },
  { asked: CAPTION, instruction: withoutForm(CAPTION_INSTRUCTION), countedAs: "Caption" },
  { asked: DESCRIBE, instruction: `${withoutForm(DESCRIBE_INSTRUCTION)} Put it in "alt".`, countedAs: "Alt text" },
];

/** An action of a `:::` block, from the registry: one that asks for a line first is `Wanted`. */
export function blockTask(name: string, action: BlockAiAction, line = ""): Task {
  return {
    asked: line ? `${action.label}: ${line}` : action.label,
    instruction: blockInstruction(name, action, line),
    keepsWords: true,
    keptTo: (original, answer) => blockAnswerProblem(action, original, answer),
    countedAs: "Write a block",
  };
}
export const blockWants = (name: string, action: BlockAiAction): Wanted => ({ label: action.label, placeholder: action.asks ?? "", task: (line) => blockTask(name, action, line) });

/** What kind of thing an item is, for the actions it has. Something new has none. */
export function kindOfBlocks(blocks: readonly Node[]): SelectionKind | null {
  if (blocks.length === 0) return null;
  if (blocks.length > 1) return "text";
  switch (blocks[0].type.name) {
    case "image":
      return "image";
    case "table":
      return "table";
    case "codeBlock":
      return "code";
    case "directive":
    case "callout":
    case "aside":
    case "rawBlock":
      return "directive";
    default:
      return "text";
  }
}
/** A callout and an aside are blocks of their own; every other directive names itself. */
export const directiveOf = (block: Node): string => (block.type.name === "directive" ? String(block.attrs.name ?? "") : block.type.name);
