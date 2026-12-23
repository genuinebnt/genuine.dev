import type { ReactNode } from "react";
import { factValue, type AgentInsight } from "../../lib/admin/insights";

/** Why an insight is shown: each number it rests on and where that came from, then what the page adds. */
export function InsightFacts({ facts, children }: { facts: AgentInsight["facts"]; children?: ReactNode }) {
  return (
    <dl className="why-facts">
      {facts.map((fact) => (
        <div key={fact.name}>
          <dt>
            {fact.name} = {factValue(fact.value)}
          </dt>
          <dd>{fact.source}</dd>
        </div>
      ))}
      {children}
    </dl>
  );
}
