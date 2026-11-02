import type { CSSProperties } from "react";
import { vars } from "./draw";

/** Shapes the database, caching and search animations share. */

export const box = (x: number, y: number, width: number, height: number, className = "fl", key?: string | number, style?: CSSProperties) => (
  <rect key={key} className={className} style={style} x={x} y={y} width={width} height={height} rx={Math.min(6, height / 3)} />
);

export const dot = (x: number, y: number, radius = 3.5, className = "hot", key?: string | number, style?: CSSProperties) => (
  <circle key={key} className={className} style={style} cx={x} cy={y} r={radius} />
);

export const seg = (x1: number, y1: number, x2: number, y2: number, className = "ln faint", key?: string | number) => (
  <line key={key} className={className} x1={x1} y1={y1} x2={x2} y2={y2} />
);

/** The travel `--dx`/`--dy` that `a-hop` and `a-move` animate over. */
export const travel = (dx: number, dy = 0) => vars({ "--dx": `${dx}px`, "--dy": `${dy}px` });

/** A pointer centred on `x` whose tip touches `y`; it points down, or up when `up`. */
export const pointer = (x: number, y: number, className = "hot", key?: string | number, style?: CSSProperties, up = false) => {
  const base = up ? y + 8 : y - 8;
  return <polygon key={key} className={className} style={style} points={`${x - 5},${base} ${x + 5},${base} ${x},${y}`} />;
};

/** Makes an `a-move` jump through `stops` equal positions instead of gliding. */
export const stepping = (stops: number) => vars({ "--ease": `steps(${stops}, end)` });

/** Center of the `index`th of `count` equal cells spanning `x` to `x + width`. */
export const slotCenter = (index: number, count: number, x: number, width: number) => x + ((index + 0.5) * width) / count;
