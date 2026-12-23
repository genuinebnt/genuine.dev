"use client";

import { useState, type CSSProperties } from "react";
import {
  axisTop,
  countText,
  requestsText,
  shareText,
  stacks,
  stepFilter,
  stepText,
  usageParts,
  waitText,
  type Measure,
  type Split,
  type UsagePart,
  type UsageReport,
  type UsageView,
} from "../../../../lib/admin/aiUsage";
import { usePhone } from "../../../../lib/phone";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;
const MEASURES: Record<Measure, string> = { tokens: "Tokens", requests: "Requests" };
const SPLITS: Record<Split, string> = { feature: "Feature", model: "Model", who: "Who" };

function Segments<Name extends string>({ label, names, value, onChange }: { label: string; names: Record<Name, string>; value: Name; onChange: (name: Name) => void }) {
  return (
    <div className="k-seg" role="group" aria-label={label}>
      {(Object.keys(names) as Name[]).map((name) => (
        <button key={name} type="button" className={name === value ? "on" : ""} aria-pressed={name === value} style={fnc} onClick={() => onChange(name)}>
          {names[name]}
        </button>
      ))}
    </div>
  );
}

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
  const last = data.steps.length - 1;
  // A pick is kept by its moment: the bars move along as hours pass.
  const at = Math.max(0, picked === null ? last : data.steps.includes(picked) ? data.steps.indexOf(picked) : last);
  const word = (value: number) => (measure === "requests" ? requestsText(value) : `${countText(value)} tokens`);
  const openStep = (step: number) => openLog(stepFilter(data.steps[step], data.step));
  const middle = Math.floor(data.steps.length / 2);

  return (
    <section className="k-pn aiu-used">
      <h5 className="k-pnh">
        <span>What used it</span>
      </h5>
      <div className="aiu-ctl">
        <Segments label="Measure" names={MEASURES} value={measure} onChange={setMeasure} />
        <Segments label="Split by" names={SPLITS} value={split} onChange={setSplit} />
      </div>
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
      <div className="aiu-ch">
        <div className="aiu-y" aria-hidden="true">
          <span>{countText(top)}</span>
          <span>{countText(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="aiu-pl">
          {data.steps.map((step, index) => (
            <button
              key={step}
              type="button"
              className={index < data.steps.length * 0.3 ? "start" : index > data.steps.length * 0.7 ? "end" : ""}
              aria-label={`${stepText(step, data.step)}: ${word(totals[index])}${phone ? "" : ". Open in the log"}`}
              aria-pressed={phone ? index === at && picked !== null : undefined}
              onClick={() => (phone ? setPicked(step) : openStep(index))}
            >
              <span className="aiu-st">
                {bars[index].map((segment) => (
                  <i key={segment.color} style={{ "--c": segment.color, blockSize: `${(segment.value / top) * 100}%` } as CSSProperties} />
                ))}
              </span>
              {!phone && <BarTip title={stepText(step, data.step)} parts={parts} step={index} total={totals[index]} />}
            </button>
          ))}
        </div>
        <div className="aiu-x" aria-hidden="true">
          <span>{stepText(data.steps[0], data.step)}</span>
          {data.steps.length > 2 && <span>{stepText(data.steps[middle], data.step)}</span>}
          <span>{data.step === "hour" ? "now" : "today"}</span>
        </div>
      </div>
      <UsageTable parts={parts} split={split} measure={measure} openRow={(key) => openLog(rowFilter(split, key))} />
    </section>
  );
}

function BarTip({ title, parts, step, total }: { title: string; parts: UsagePart[]; step: number; total: number }) {
  return (
    <span className="aiu-tip" aria-hidden="true">
      <b>{title}</b>
      {parts
        .filter((part) => part.steps[step] > 0)
        .map((part) => (
          <span key={part.key}>
            <i className="aiu-dot" style={{ "--c": part.color } as CSSProperties} />
            {part.name}
            <u>{countText(part.steps[step])}</u>
          </span>
        ))}
      <span>
        All
        <u>{countText(total)}</u>
      </span>
    </span>
  );
}

function UsageTable({ parts, split, measure, openRow }: { parts: UsagePart[]; split: Split; measure: Measure; openRow: (key: string) => void }) {
  if (parts.length === 0) return <p>Nothing was asked in this range.</p>;
  const most = Math.max(1, ...parts.map((part) => part[measure]));
  const all = parts.reduce((sum, part) => sum + part.requests, 0);
  return (
    <div className="aiu-tb">
      <div className="aiu-tr head" aria-hidden="true">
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
          className="aiu-tr"
          style={{ "--c": part.color } as CSSProperties}
          aria-label={`${part.name}: ${requestsText(part.requests)}, ${countText(part.tokens)} tokens, usual wait ${waitText(part.wait_ms)}, ${shareText(part.failed, part.requests)} failed. Open in the log`}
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
            <u>{measure === "tokens" ? countText(part.tokens) : shareText(part.requests, all)}</u>
          </span>
          <span data-after=" tokens each">{countText(part.tokens / Math.max(1, part.requests))}</span>
          <span data-before="wait ">{waitText(part.wait_ms)}</span>
          <span>{shareText(part.failed, part.requests)}</span>
        </button>
      ))}
    </div>
  );
}
