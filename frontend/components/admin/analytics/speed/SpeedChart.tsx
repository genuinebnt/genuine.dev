"use client";

import { useState } from "react";
import { axisTop, stepText } from "../../../../lib/admin/figures";
import { FELT, PART, msText, partsAt, totalOf, type Percentile, type SpeedReport } from "../../../../lib/admin/speed";
import { usePhone } from "../../../../lib/phone";
import { plural } from "../../../../lib/plural";
import { PARTS } from "../../../../lib/speed/visit";
import Panel from "../Panel";
import Segments from "../Segments";
import StepChart, { TipLine } from "../StepChart";
import { KeyItem, PartsKey } from "./PartsBar";

type Kind = "parts" | "percentiles";
const KINDS: Record<Kind, string> = { parts: "By part", percentiles: "Percentiles" };
const LINES = [
  { key: "p50", color: FELT.fast.color, name: "p50, a usual visit" },
  { key: "p95", color: FELT.fine.color, name: "p95, 1 in 20" },
  { key: "p99", color: FELT.slow.color, name: "p99, 1 in 100" },
] as const;

/** The wait of each hour or day: what it was made of at one percentile, or how far apart a usual visit and the worst ones are. */
export default function SpeedChart({ data, percentile }: { data: SpeedReport; percentile: Percentile }) {
  const [kind, setKind] = useState<Kind>("parts");
  const [picked, setPicked] = useState<string | null>(null);
  const phone = usePhone();

  const { bars, steps, step } = data;
  const byPart = kind === "parts";
  const parts = bars.map((bar) => partsAt(bar.parts, percentile));
  const totals = parts.map((of) => (of ? totalOf(of) : 0));
  const top = axisTop(Math.max(1, ...(byPart ? totals : bars.flatMap((bar) => [bar.p50 ?? 0, bar.p95 ?? 0, bar.p99 ?? 0]))));
  // A pick is kept by its moment: the bars move along as hours pass.
  const at = picked !== null && steps.includes(picked) ? steps.indexOf(picked) : null;
  const shown = at ?? steps.length - 1;
  const opened = (index: number) => plural(bars[index].visits, "page");
  const figures = (index: number) =>
    byPart
      ? [...PARTS].reverse().map((part) => ({ color: PART[part].color, name: PART[part].name, ms: parts[index]?.[part] ?? null }))
      : LINES.map((line) => ({ color: line.color, name: line.key, ms: bars[index][line.key] }));
  const inWords = (index: number) => (bars[index].visits === 0 ? "nothing opened" : byPart ? `${msText(totals[index])} at ${percentile}, ${opened(index)}` : `${LINES.map(({ key }) => `${key} ${msText(bars[index][key])}`).join(", ")}, ${opened(index)}`);

  return (
    <Panel title="Over time" note={`${byPart ? `${percentile}, ` : ""}each ${step}`} className="spd-chart">
      <div className="aiu-ctl">
        <Segments label="Chart" names={KINDS} value={kind} onChange={setKind} />
      </div>
      {phone && steps[shown] !== undefined && (
        <div className="aiu-read">
          <span aria-live={picked === null ? "off" : "polite"}>
            <b>{stepText(steps[shown], step)}</b>
            {inWords(shown)}
          </span>
        </div>
      )}
      <StepChart
        steps={steps}
        step={step}
        top={top}
        format={msText}
        bars={bars.map((_, index) => (byPart && parts[index] ? PARTS.map((part) => ({ color: PART[part].color, value: parts[index]?.[part] ?? 0 })).filter(({ value }) => value > 1) : []))}
        lines={byPart ? undefined : LINES.map(({ key, color }) => ({ color, values: bars.map((bar) => bar[key]) }))}
        tip={
          phone
            ? null
            : (index) => (
                <>
                  {bars[index].visits > 0 && figures(index).map(({ color, name, ms }) => <TipLine key={name} color={color} name={name} value={msText(ms)} />)}
                  <span>{bars[index].visits > 0 ? opened(index) : "Nothing opened"}</span>
                </>
              )
        }
        label={(index) => `${stepText(steps[index], step)}: ${inWords(index)}`}
        picked={at}
        onPress={(index) => setPicked(index === at ? null : steps[index])}
      />
      {byPart ? (
        <PartsKey />
      ) : (
        <div className="spd-keys">
          {LINES.map(({ key, color, name }) => (
            <KeyItem key={key} color={color} name={name} />
          ))}
        </div>
      )}
    </Panel>
  );
}
