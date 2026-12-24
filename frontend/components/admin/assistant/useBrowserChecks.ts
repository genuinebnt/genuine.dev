import { useEffect, useState } from "react";
import { findingOf, judge, keyOf, sourcesOf, type JudgedCall, type Source } from "../../../lib/agent/browserChecks";
import type { Finding } from "../../../lib/agent/wire";

export type Checked = { blocked: boolean; finding?: Finding };

/**
 * Holds back Accept on a proposed change until this browser has judged what only a browser can: that Mermaid reads every diagram it adds,
 * and that every toy it adds passes its trial (docs/AGENT-PLAN.md §34 W12).
 */
export function useBrowserChecks(calls: JudgedCall[]): (call: JudgedCall) => Checked {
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
