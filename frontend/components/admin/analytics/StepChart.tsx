"use client";

import type { CSSProperties, ReactNode } from "react";
import { stepText, type Step } from "../../../lib/admin/figures";

export interface Segment {
  color: string;
  value: number;
}

/**
 * A bar for each hour or day. Every bar is a button as tall as the chart, with a card that says what it holds while it is pointed at.
 * `lines` are drawn over the bars, for figures that do not add up.
 */
export default function StepChart({
  steps,
  step,
  top,
  format,
  bars,
  lines,
  tip,
  label,
  picked,
  onPress,
}: {
  steps: string[];
  step: Step;
  top: number;
  format: (value: number) => string;
  bars: Segment[][];
  lines?: { color: string; values: (number | null)[] }[];
  /** The card of a bar; nothing on a phone, where a finger covers it. */
  tip: ((index: number) => ReactNode) | null;
  label: (index: number) => string;
  /** The bar that is held down, where a press picks one. */
  picked?: number | null;
  onPress: (index: number) => void;
}) {
  const middle = Math.floor(steps.length / 2);
  return (
    <div className="aiu-ch">
      <div className="aiu-y" aria-hidden="true">
        <span>{format(top)}</span>
        <span>{format(top / 2)}</span>
        <span>0</span>
      </div>
      <div className="aiu-pl">
        {lines && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {lines.map(({ color, values }) => (
              <path key={color} d={linePath(values, top)} style={{ stroke: color }} />
            ))}
          </svg>
        )}
        {steps.map((at, index) => (
          <button
            key={at}
            type="button"
            className={index < steps.length * 0.3 ? "start" : index > steps.length * 0.7 ? "end" : ""}
            aria-label={label(index)}
            aria-pressed={picked === undefined ? undefined : index === picked}
            onClick={() => onPress(index)}
          >
            <span className="aiu-st">
              {bars[index].map((segment) => (
                <i key={segment.color} style={{ "--c": segment.color, blockSize: `${(segment.value / top) * 100}%` } as CSSProperties} />
              ))}
            </span>
            {tip && (
              <span className="aiu-tip" aria-hidden="true">
                <b>{stepText(at, step)}</b>
                {tip(index)}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="aiu-x" aria-hidden="true">
        <span>{stepText(steps[0], step)}</span>
        {steps.length > 2 && <span>{stepText(steps[middle], step)}</span>}
        <span>{step === "hour" ? "now" : "today"}</span>
      </div>
    </div>
  );
}

/** One line of the card: a colour, what it is, and how much. */
export function TipLine({ color, name, value }: { color?: string; name: string; value: string }) {
  return (
    <span>
      {color && <i className="aiu-dot" style={{ "--c": color } as CSSProperties} />}
      {name}
      <u>{value}</u>
    </span>
  );
}

/** The path over the middles of the bars. A step that measured nothing breaks the line: there is no figure to draw there. */
function linePath(values: (number | null)[], top: number): string {
  let broken = true;
  return values
    .map((value, index) => {
      if (value === null) {
        broken = true;
        return "";
      }
      const point = `${(((index + 0.5) / values.length) * 100).toFixed(2)} ${(100 - (value / top) * 100).toFixed(2)}`;
      const command = broken ? "M" : "L";
      broken = false;
      // A lone point still shows, as the dot its round end draws.
      return `${command}${point}${command === "M" ? "h0" : ""}`;
    })
    .join("");
}
