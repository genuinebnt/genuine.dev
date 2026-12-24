import { lintMermaid } from "../editor/rustTypes";
import { tryToy } from "../toy/trial";
import type { Finding, ToolCall } from "./wire";
import { diagramsWritten, toysWritten } from "./writtenInCall";

/** What only a browser can judge in a proposed change: that Mermaid reads every diagram it adds, and that every toy it adds passes its trial. */

export type JudgedCall = Pick<ToolCall, "tool" | "args">;

/** One source to judge: a diagram Mermaid has to read, or a toy that has to pass its trial. */
export type Source = { rule: "mermaid" | "toy"; text: string };

export const sourcesOf = (call: JudgedCall): Source[] => [
  ...diagramsWritten(call).map((text): Source => ({ rule: "mermaid", text })),
  ...toysWritten(call).map((text): Source => ({ rule: "toy", text })),
];

export const keyOf = ({ rule, text }: Source) => `${rule}\n${text}`;

/** What is wrong with a source, in its checker's words. `unread` is a checker that did not load: nothing was learned about the source. */
export async function judge({ rule, text }: Source): Promise<{ problem: string | null; unread?: boolean }> {
  if (rule === "toy") {
    const { problem, untried } = await tryToy(text);
    return { problem, unread: untried };
  }
  const lint = await lintMermaid(text);
  return lint.ok ? { problem: null } : { problem: lint.message, unread: Boolean(lint.unread) };
}

const SAID = {
  mermaid: "Mermaid cannot read the diagram, so it cannot be accepted: ",
  toy: "The toy did not pass, so it cannot be accepted. ",
};

export const findingOf = ({ rule }: Source, problem: string): Finding => ({ rule, detail: SAID[rule] + problem });

/** Why a proposed change could never be accepted: something in it this browser finds broken. `null` when there is nothing, or when a checker did not load. */
export async function neverAcceptable(call: JudgedCall): Promise<Finding | null> {
  for (const source of sourcesOf(call)) {
    const { problem, unread } = await judge(source);
    if (problem && !unread) return findingOf(source, problem);
  }
  return null;
}
