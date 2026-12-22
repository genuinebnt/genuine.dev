import { useEffect, useState } from "react";
import { diagramsWritten } from "../../../lib/agent/diagramsInCall";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import { lintMermaid } from "../../../lib/editor/rustTypes";

export type DiagramGate = { blocked: boolean; finding?: Finding };

/**
 * Holds back Accept on a proposed change until Mermaid has read every diagram it adds. The server has no Mermaid parser, so
 * this is the one check of a proposal that runs where the card is shown (docs/AGENT-PLAN.md §34 W12).
 */
export function useDiagramGate(calls: Pick<ToolCall, "tool" | "args">[]): (call: Pick<ToolCall, "tool" | "args">) => DiagramGate {
  /** Per source: `null` once it reads, the parser's words when it does not, absent while it is being read. */
  const [read, setRead] = useState<Record<string, string | null>>({});
  const key = JSON.stringify(calls.flatMap(diagramsWritten));

  useEffect(() => {
    let live = true;
    for (const source of JSON.parse(key) as string[]) {
      void lintMermaid(source).then((lint) => {
        if (live) setRead((before) => ({ ...before, [source]: lint.ok ? null : lint.message }));
      });
    }
    return () => {
      live = false;
    };
  }, [key]);

  return (call) => {
    const sources = diagramsWritten(call);
    const problem = sources.map((source) => read[source]).find((message) => typeof message === "string");
    if (problem) return { blocked: true, finding: unreadable(problem) };
    return { blocked: sources.some((source) => read[source] === undefined) };
  };
}

const unreadable = (problem: string): Finding => ({ rule: "mermaid", detail: `Mermaid cannot read the diagram, so it cannot be accepted: ${problem}` });

/** Why a proposed change could never be accepted: a diagram in it that Mermaid cannot read. `null` when it can, or when Mermaid did not load. */
export async function unreadableDiagram(call: Pick<ToolCall, "tool" | "args">): Promise<Finding | null> {
  const read = await Promise.all(diagramsWritten(call).map(lintMermaid));
  const problem = read.find((lint) => !lint.ok && !lint.unread);
  return problem && !problem.ok ? unreadable(problem.message) : null;
}
