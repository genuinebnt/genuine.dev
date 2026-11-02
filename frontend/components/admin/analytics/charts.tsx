"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { areaPath, linePath, peak } from "../../../lib/admin/analytics";

/** A KPI tile: label, figure, a sparkline of the period, and a note under it. */
export function Kpi({
  label,
  value,
  spark,
  color,
  note,
}: {
  label: string;
  value: ReactNode;
  spark: number[];
  color: string;
  note: string;
}) {
  return (
    <div className="ax-kpi">
      <em>{label}</em>
      <strong>{value}</strong>
      <svg className="ax-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
        <path
          d={linePath(spark.slice(-30), 100, 28, peak(spark.slice(-30)))}
          fill="none"
          style={{ stroke: color }}
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <small>{note}</small>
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
 * Visitors per step: this period as an area, the previous one dashed. The point
 * and tooltip follow the pointer and rest on the busiest step otherwise.
 */
export function VisitorsChart({ points }: { points: ChartPoint[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const values = points.map((p) => p.value);
  const previous = points.map((p) => p.previous);
  const max = peak([...values, ...previous]) * 1.1;
  const busiest = values.indexOf(Math.max(...values));
  const shown = hovered ?? busiest;
  const point = points[shown];
  const x = points.length > 1 ? (shown / (points.length - 1)) * 100 : 50;
  const y = point ? 100 - (point.value / max) * 98 : 100;
  const hasPrevious = previous.some((v) => v !== null);

  function onMove(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    setHovered(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))));
  }

  return (
    <div className="ax-ch" onPointerMove={onMove} onPointerLeave={() => setHovered(null)}>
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
        {hasPrevious && <path className="p" d={linePath(previous, 800, 200, max)} />}
        <path className="a" d={areaPath(values, 800, 200, max)} />
        <path className="l" d={linePath(values, 800, 200, max)} />
      </svg>
      {point && point.value > 0 && (
        <>
          <span className="vline" style={{ left: `${x}%` }} />
          <span className="pt" style={{ left: `${x}%`, top: `${y}%` }} />
          <span className="tip" style={{ left: `${Math.min(88, Math.max(12, x))}%`, top: `${y}%` }}>
            <b>
              {point.label} · {point.value.toLocaleString()}
            </b>{" "}
            visitors
            {point.note && (
              <>
                <br />
                {point.note}
              </>
            )}
          </span>
        </>
      )}
    </div>
  );
}

/** A line chart for the Server view; `fill` shades under the first series. */
export function LineChart({
  label,
  series,
  max,
  budget,
}: {
  label: string;
  series: { values: (number | null)[]; color: string; fill?: boolean }[];
  max: number;
  budget?: number;
}) {
  return (
    <div className="ax-ln">
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-label={label}>
        {budget !== undefined && <line x1="0" y1={100 - (budget / max) * 96} x2="300" y2={100 - (budget / max) * 96} />}
        {series.map((s, i) => {
          const line = linePath(s.values, 300, 100, max);
          return (
            <g key={i}>
              {s.fill && line && (
                <path className="f" d={`${line} L300 100 L0 100 Z`} style={{ fill: s.color }} />
              )}
              <path d={line} style={{ stroke: s.color }} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
