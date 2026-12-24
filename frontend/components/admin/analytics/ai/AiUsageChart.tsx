"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  measureText,
  requestsText,
  shareText,
  stacks,
  stepFilter,
  usageParts,
  type Measure,
  type Split,
  type UsagePart,
  type UsageReport,
  type UsageView,
} from "../../../../lib/admin/aiUsage";
import { axisTop, countText, stepText, waitText } from "../../../../lib/admin/figures";
import { usePhone } from "../../../../lib/phone";
import Segments from "../Segments";
import StepChart, { TipLine } from "../StepChart";

const MEASURES: Record<Measure, string> = { tokens: "Tokens", requests: "Requests", cost_micros: "Cost" };
const SPLITS: Record<Split, string> = { feature: "Feature", model: "Model", who: "Who" };

/** The part of the log a row of the table stands for. */
const rowFilter = (split: Split, key: string): Partial<UsageView> => (split === "feature" ? { features: [key] } : split === "model" ? { model: key } : { who: key as UsageView["who"] });

/**
 * What used the model: a bar for each hour or day, split by feature, model or who asked, and the same split as a table. A bar and a
 * row open the log on what they stand for. A finger cannot read a tooltip, so on a phone a bar is picked and read above the chart.
 */
export default function AiUsageChart({ data, openLog }: { data: UsageReport; openLog: (narrow: Partial<UsageView>) => void }) {
  const [measure, setMeasure] = useState<Measure>("tokens");
  const [split, setSplit] = useState<Split>("feature");
  const [picked, setPicked] = useState<string | null>(null);
  const phone = usePhone();

  const parts = usageParts(data, split, measure);
  const bars = stacks(parts, data.steps.length);
  const totals = bars.map((bar) => bar.reduce((sum, segment) => sum + segment.value, 0));
  const top = axisTop(Math.max(0, ...totals));
  const noCost = measure === "cost_micros" && totals.every((total) => total === 0);
  const last = data.steps.length - 1;
  // A pick is kept by its moment: the bars move along as hours pass.
  const at = Math.max(0, picked === null ? last : data.steps.includes(picked) ? data.steps.indexOf(picked) : last);
  const figure = (value: number) => measureText(measure, value);
  const word = (value: number) => (measure === "requests" ? requestsText(value) : measure === "tokens" ? `${figure(value)} tokens` : figure(value));
  const openStep = (step: number) => openLog(stepFilter(data.steps[step], data.step));

  return (
    <section className="ly-pn aiu-used">
      <h5 className="ly-pnh">
        <span>What used it</span>
      </h5>
      <div className="aiu-ctl">
        <Segments label="Measure" names={MEASURES} value={measure} onChange={setMeasure} />
        <Segments label="Split by" names={SPLITS} value={split} onChange={setSplit} />
      </div>
      {noCost ? (
        <p>Nothing in this range had a cost. A model on your own server counts as $0 until you <Link href="/admin/settings/ai?tab=models#set-ai-prices">give it a price</Link>.</p>
      ) : (
        <>
          {phone && data.steps[at] !== undefined && (
            <div className="aiu-read">
              <span aria-live={picked === null ? "off" : "polite"}>
                <b>{stepText(data.steps[at], data.step)}</b>
                {word(totals[at])}
              </span>
              {totals[at] > 0 && (
                <button type="button" className="aiu-lk" onClick={() => openStep(at)}>
                  Open in the log
                </button>
              )}
            </div>
          )}
          <StepChart
            steps={data.steps}
            step={data.step}
            top={top}
            format={figure}
            bars={bars}
            tip={phone ? null : (index) => <BarTip parts={parts} step={index} total={totals[index]} figure={figure} />}
            label={(index) => `${stepText(data.steps[index], data.step)}: ${word(totals[index])}${phone ? "" : ". Open in the log"}`}
            picked={phone ? (picked === null ? null : at) : undefined}
            onPress={(index) => (phone ? setPicked(data.steps[index]) : openStep(index))}
          />
        </>
      )}
      <UsageTable parts={parts} split={split} measure={measure} openRow={(key) => openLog(rowFilter(split, key))} />
    </section>
  );
}

function BarTip({ parts, step, total, figure }: { parts: UsagePart[]; step: number; total: number; figure: (value: number) => string }) {
  return (
    <>
      {parts
        .filter((part) => part.steps[step] > 0)
        .map((part) => (
          <TipLine key={part.key} color={part.color} name={part.name} value={figure(part.steps[step])} />
        ))}
      <TipLine name="All" value={figure(total)} />
    </>
  );
}

function UsageTable({ parts, split, measure, openRow }: { parts: UsagePart[]; split: Split; measure: Measure; openRow: (key: string) => void }) {
  if (parts.length === 0) return <p>Nothing was asked in this range.</p>;
  const most = Math.max(1, ...parts.map((part) => part[measure]));
  const all = parts.reduce((sum, part) => sum + part.requests, 0);
  return (
    <div className="aiu-tb">
      <div className="aiu-tr use head" aria-hidden="true">
        <span>{SPLITS[split]}</span>
        <span>Requests</span>
        <span>{MEASURES[measure]}</span>
        <span>Each</span>
        <span>Wait</span>
        <span>Failed</span>
      </div>
      {parts.map((part) => (
        <button
          key={part.key}
          type="button"
          className="aiu-tr use"
          style={{ "--c": part.color } as CSSProperties}
          aria-label={`${part.name}: ${requestsText(part.requests)}, ${countText(part.tokens)} tokens, ${measureText("cost_micros", part.cost_micros)}, usual wait ${waitText(part.wait_ms)}, ${shareText(part.failed, part.requests)} failed. Open in the log`}
          onClick={() => openRow(part.key)}
        >
          <b>
            <i className="aiu-dot" />
            {part.name}
          </b>
          <span data-after=" requests">{countText(part.requests)}</span>
          <span className="aiu-br">
            <s>
              <i style={{ inlineSize: `${(part[measure] / most) * 100}%` }} />
            </s>
            <u>{measure === "requests" ? shareText(part.requests, all) : measureText(measure, part[measure])}</u>
          </span>
          <span data-after=" tokens each">{countText(part.tokens / Math.max(1, part.requests))}</span>
          <span data-before="wait ">{waitText(part.wait_ms)}</span>
          <span>{shareText(part.failed, part.requests)}</span>
        </button>
      ))}
    </div>
  );
}
