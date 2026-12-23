"use client";

import { type CSSProperties, type ReactNode } from "react";
import { areaPath, linePath, peak } from "../../../lib/admin/analytics";
import { gaugeLevel, type GaugeLevel } from "../../../lib/admin/liveMotion";
import { useCrossings, useHeldWhileHovered, useStepPick, useTweenedSeries } from "./liveHooks";

/**
 * A KPI tile: label, figure, a sparkline of the period, and a note under it. The sparkline eases to each new
 * shape (M239), the figure stays still while the pointer is on the tile (M245), and a `level` colours the
 * figure and flashes the tile once when it gets worse (M242).
 */
export function Kpi({
  label,
  value,
  spark,
  color,
  note,
  level,
}: {
  label: string;
  value: ReactNode;
  spark: number[];
  color: string;
  note: string;
  level?: GaugeLevel;
}) {
  const { shown, handlers } = useHeldWhileHovered({ value, note });
  const recent = spark.slice(-30);
  const drawn = useTweenedSeries(recent);
  const crossings = useCrossings(level);
  return (
    <div className="ax-kpi" data-level={level} {...handlers}>
      {crossings > 0 && <span key={crossings} className="ax-flash" aria-hidden="true" />}
      <em>{label}</em>
      <strong>{shown.value}</strong>
      <svg className="ax-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
        <path d={linePath(drawn, 100, 28, peak(drawn))} fill="none" style={{ stroke: color }} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <small>{shown.note}</small>
    </div>
  );
}

/** A bar gauge (M242): it eases to its value, changes colour at the warning and the limit, and flashes once when it gets worse. */
export function Gauge({ percent }: { percent: number }) {
  const level = gaugeLevel(percent);
  const crossings = useCrossings(level);
  return (
    <div className="ax-disk" data-level={level} role="img" aria-label={`${percent}% used`}>
      {crossings > 0 && <span key={crossings} className="ax-flash" aria-hidden="true" />}
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

/** The trend sparkline in a table row. */
export function RowSpark({ values, color }: { values: number[]; color: string }) {
  return (
    <svg
      className="ax-spk"
      viewBox="0 0 72 22"
      preserveAspectRatio="none"
      style={{ "--c": color } as CSSProperties}
      aria-hidden="true"
    >
      <path d={linePath(values, 72, 22, peak(values))} />
    </svg>
  );
}

export interface ChartPoint {
  label: string;
  value: number;
  previous: number | null;
  note: string | null;
}

/**
 * Visitors per step: this period as an area, the previous one dashed. The point and its label follow a mouse and rest on the
 * busiest step otherwise; a finger picks a step by a tap or a sideways drag, and it stays picked. A phone has the label as a line
 * above the chart, where it covers nothing.
 */
export function VisitorsChart({ points: latest, marks = [] }: { points: ChartPoint[]; /** Steps an insight names, drawn as a ring on the line. */ marks?: number[] }) {
  // Nothing under the pointer moves until it leaves (M245); the chart then eases to the newest figures.
  const { shown: points, handlers } = useHeldWhileHovered(latest);
  const { picked, handlers: picking } = useStepPick(points.length);
  const values = useTweenedSeries(points.map((p) => p.value));
  const tweenedPrevious = useTweenedSeries(points.map((p) => p.previous ?? 0));
  const previous = tweenedPrevious.map((v, i) => (points[i]?.previous === null ? null : v));
  const max = peak([...values, ...previous]) * 1.1;
  const busiest = values.indexOf(Math.max(...values));
  const shown = picked ?? busiest;
  const point = points[shown];
  const x = points.length > 1 ? (shown / (points.length - 1)) * 100 : 50;
  const y = point ? 100 - (point.value / max) * 98 : 100;
  const hasPrevious = previous.some((v) => v !== null);

  const label = point && (
    <>
      <b>
        {point.label} · {point.value.toLocaleString()}
      </b>{" "}
      {point.value === 1 ? "visitor" : "visitors"}
    </>
  );

  return (
    <>
      <p className="ax-read" aria-live={picked === null ? "off" : "polite"}>
        {label}
        {/* Kept when a step has no note, so the chart under it stays still while a finger moves along it. */}
        {points.some((p) => p.note) && <small>{point?.note ?? "\u00a0"}</small>}
      </p>
      <div
        className="ax-ch"
        {...picking}
        onPointerEnter={handlers.onPointerEnter}
        onPointerLeave={(event) => {
          picking.onPointerLeave(event);
          handlers.onPointerLeave(event);
        }}
      >
        <svg viewBox="0 0 800 200" preserveAspectRatio="none" aria-label="Visitors per day">
          <defs>
            <linearGradient id="ax-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--acc)" stopOpacity=".28" />
              <stop offset="1" stopColor="var(--acc)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line className="g" x1="0" y1="50" x2="800" y2="50" />
          <line className="g" x1="0" y1="100" x2="800" y2="100" />
          <line className="g" x1="0" y1="150" x2="800" y2="150" />
          {hasPrevious && <path key="previous" className="p" d={linePath(previous, 800, 200, max)} />}
          <path className="a" d={areaPath(values, 800, 200, max)} />
          <path className="l" d={linePath(values, 800, 200, max)} />
        </svg>
        {marks.map((step) => {
          const markPoint = points[step];
          if (!markPoint) return null;
          return (
            <span
              key={step}
              className="mk"
              aria-hidden="true"
              style={{ insetInlineStart: `${points.length > 1 ? (step / (points.length - 1)) * 100 : 50}%`, top: `${100 - ((values[step] ?? markPoint.value) / max) * 98}%` }}
            />
          );
        })}
        {point && point.value > 0 && (
          <>
            <span className="vline" style={{ left: `${x}%` }} />
            <span className="pt" style={{ left: `${x}%`, top: `${y}%` }} />
            <span className="tip" style={{ "--x": `${x}%`, top: `${y}%` } as CSSProperties}>
              {label}
              {point.note && <small>{point.note}</small>}
            </span>
          </>
        )}
      </div>
    </>
  );
}

export interface LineSeries {
  name: string;
  values: (number | null)[];
  color: string;
  fill?: boolean;
  /** What a value reads as, with its unit. */
  text: (value: number) => string;
}

/** Rows of counts as bars. The names share one column, so every bar is drawn on the same scale and can be compared with the next. */
export function CountBars({ rows, top, color = "color-mix(in oklab, var(--acc) 55%, transparent)" }: { rows: { label: string; views: number }[]; top: number; color?: string }) {
  if (rows.length === 0) return null;
  return (
    <div className="ly-kv ax-counts">
      {rows.map((row) => (
        <div key={row.label}>
          <span className="ax-bar">
            <i style={{ width: `${Math.round((row.views / top) * 100)}%`, background: color }} />
          </span>
          <span>{row.label}</span>
          <b>{row.views.toLocaleString()}</b>
        </div>
      ))}
    </div>
  );
}

/**
 * A line chart for the Server view; `fill` shades under a series. Each line eases to its new shape (M239). The step the pointer
 * reads is named with its figures, as in `VisitorsChart`: in a label on the line, or above the chart on a phone, where the newest
 * step stands until another is picked.
 */
export function LineChart({
  label,
  series,
  max,
  budget,
  when,
}: {
  label: string;
  series: LineSeries[];
  max: number;
  budget?: number;
  /** When a step was: "23 min ago". */
  when: (step: number) => string;
}) {
  const count = Math.max(0, ...series.map((s) => s.values.length));
  const { picked, handlers } = useStepPick(count);
  const newest = series.reduce((latest, s) => Math.max(latest, s.values.findLastIndex((v) => v !== null)), -1);
  const step = Math.min(picked ?? newest, count - 1);
  const x = count > 1 ? (step / (count - 1)) * 100 : 50;
  const known = step < 0 ? [] : series.flatMap((s) => (s.values[step] == null ? [] : [{ ...s, value: s.values[step] }]));
  const figures = known.length === 0 ? ["no sample"] : known.map((s) => `${s.name} ${s.text(s.value)}`);
  return (
    <>
      <p className="ax-read" aria-live={picked === null ? "off" : "polite"}>
        {step >= 0 && (
          <>
            <b>{when(step)}</b>
            <span>
              {figures.map((figure) => (
                <i key={figure}>{figure}</i>
              ))}
            </span>
          </>
        )}
      </p>
      <div className="ax-ln" {...handlers}>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-label={label}>
          {budget !== undefined && <line x1="0" y1={100 - (budget / max) * 96} x2="300" y2={100 - (budget / max) * 96} />}
          {series.map((s) => (
            <TweenedLine key={s.name} values={s.values} color={s.color} fill={s.fill} max={max} />
          ))}
        </svg>
        {picked !== null && step >= 0 && (
          <>
            <span className="vline" style={{ left: `${x}%` }} />
            {known.map((s) => (
              <span key={s.name} className="pt" style={{ "--c": s.color, left: `${x}%`, top: `${100 - (Math.min(s.value, max) / max) * 96}%` } as CSSProperties} />
            ))}
            <span className="tip" style={{ "--x": `${x}%` } as CSSProperties}>
              <b>{when(step)}</b> · {figures.join(" · ")}
            </span>
          </>
        )}
      </div>
    </>
  );
}

function TweenedLine({ values, color, fill, max }: { values: (number | null)[]; color: string; fill?: boolean; max: number }) {
  const eased = useTweenedSeries(values.map((v) => v ?? 0));
  const drawn = eased.map((v, i) => (values[i] === null ? null : v));
  return (
    <g>
      {fill && <path className="f" d={areaPath(drawn, 300, 100, max)} style={{ fill: color }} />}
      <path d={linePath(drawn, 300, 100, max)} style={{ stroke: color }} />
    </g>
  );
}
