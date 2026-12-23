import { useEffect, useState } from "react";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import { diagramsWritten, toysWritten } from "../../../lib/agent/writtenInCall";
import { lintMermaid } from "../../../lib/editor/rustTypes";
import { tryToy } from "../../../lib/toy/trial";

type Call = Pick<ToolCall, "tool" | "args">;

export type Checked = { blocked: boolean; finding?: Finding };

/** One source to judge: a diagram Mermaid has to read, or a toy that has to pass its trial. */
type Source = { rule: "mermaid" | "toy"; text: string };

const sourcesOf = (call: Call): Source[] => [
  ...diagramsWritten(call).map((text): Source => ({ rule: "mermaid", text })),
  ...toysWritten(call).map((text): Source => ({ rule: "toy", text })),
];

const keyOf = ({ rule, text }: Source) => `${rule}\n${text}`;

/** What is wrong with a source, in its checker's words. `unread` is a checker that did not load: nothing was learned about the source. */
async function judge({ rule, text }: Source): Promise<{ problem: string | null; unread?: boolean }> {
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

const findingOf = ({ rule }: Source, problem: string): Finding => ({ rule, detail: SAID[rule] + problem });

/**
 * Holds back Accept on a proposed change until this browser has judged what only a browser can: that Mermaid reads every diagram it adds,
 * and that every toy it adds passes its trial (docs/AGENT-PLAN.md §34 W12).
 */
export function useBrowserChecks(calls: Call[]): (call: Call) => Checked {
  /** Per source: `null` once it passes, what is wrong when it does not, absent while it is being judged. */
  const [judged, setJudged] = useState<Record<string, string | null>>({});
  const key = JSON.stringify(calls.flatMap(sourcesOf));

  useEffect(() => {
    let live = true;
    for (const source of JSON.parse(key) as Source[]) {
      void judge(source).then(({ problem }) => {
        if (live) setJudged((before) => ({ ...before, [keyOf(source)]: problem }));
      });
    }
    return () => {
      live = false;
    };
  }, [key]);

  return (call) => {
    const sources = sourcesOf(call);
    for (const source of sources) {
      const problem = judged[keyOf(source)];
      if (typeof problem === "string") return { blocked: true, finding: findingOf(source, problem) };
    }
    return { blocked: sources.some((source) => judged[keyOf(source)] === undefined) };
  };
}

/** Why a proposed change could never be accepted: something in it this browser finds broken. `null` when there is nothing, or when a checker did not load. */
export async function neverAcceptable(call: Call): Promise<Finding | null> {
  for (const source of sourcesOf(call)) {
    const { problem, unread } = await judge(source);
    if (problem && !unread) return findingOf(source, problem);
  }
  return null;
}
