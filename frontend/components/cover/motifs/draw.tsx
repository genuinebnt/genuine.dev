import type { CSSProperties, ReactNode } from "react";
import { seededRandom } from "../../../lib/cover/schema";

export const W = 240;
export const H = 150;
/** Rows above and below this inset are cropped, giving the cover an ~1.9:1 frame like the cards. */
export const TOP = 12;
export const CX = W / 2;
/** Canvas of the wide covers: about 3:1 against the visible rows, the proportion of a card's cover frame. */
export const WIDE = 360;
export const WIDE_CX = WIDE / 2;
export const CY = H / 2;

/** Seeded helpers each motif draws with, so one seed always yields one arrangement. */
export type Draw = {
  int: (min: number, max: number) => number;
  float: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  /** Duration (`--t`) and a negative start offset (`--d`) so elements are already mid-cycle. */
  secs: (min: number, max: number) => CSSProperties;
};

export type MotifDraw = (draw: Draw) => ReactNode;

export const vars = (values: Record<string, string | number | undefined>) => values as CSSProperties;
export const range = (count: number) => Array.from({ length: count }, (_, i) => i);

export function drawingTools(seed: number): Draw {
  const random = seededRandom(seed);
  const float = (min: number, max: number) => min + random() * (max - min);
  return {
    float,
    int: (min, max) => min + Math.floor(random() * (max - min + 1)),
    pick: (items) => items[Math.floor(random() * items.length)],
    secs: (min, max) => vars({ "--t": `${float(min, max).toFixed(2)}s`, "--d": `${(-float(0, max)).toFixed(2)}s` }),
  };
}

/** A shared cycle: every element runs `cycle` seconds and starts `offset` seconds in. */
export const cycle = (seconds: number, offset = 0) => vars({ "--t": `${seconds}s`, "--d": `${offset.toFixed(2)}s` });

type CellLook = (index: number) => string | undefined;
type CellStyle = (index: number) => CSSProperties | undefined;

/** A row of equal cells; `classes(i)` picks each one's look and `styles(i)` its timing. */
export function row(count: number, x: number, y: number, width: number, height: number, classes: CellLook = () => "fl", styles: CellStyle = () => undefined, gap = 3): ReactNode {
  const cellWidth = (width - gap * (count - 1)) / count;
  return range(count).map((i) => classes(i) && <rect key={i} className={classes(i)} style={styles(i)} x={x + i * (cellWidth + gap)} y={y} width={cellWidth} height={height} rx={Math.min(4, cellWidth / 3)} />);
}

/** A grid of cells; `classes(row, column)` picks each one's look and `styles` its timing. */
export function grid(columns: number, rows: number, x: number, y: number, width: number, height: number, classes: (row: number, column: number) => string | undefined = () => "fl", styles: (row: number, column: number) => CSSProperties | undefined = () => undefined, gap = 3): ReactNode {
  const cellWidth = (width - gap * (columns - 1)) / columns;
  const cellHeight = (height - gap * (rows - 1)) / rows;
  return range(rows * columns).map((i) => {
    const r = Math.floor(i / columns);
    const c = i % columns;
    return classes(r, c) && <rect key={i} className={classes(r, c)} style={styles(r, c)} x={x + c * (cellWidth + gap)} y={y + r * (cellHeight + gap)} width={cellWidth} height={cellHeight} rx={Math.min(3, cellHeight / 3)} />;
  });
}

/** Timing for the `index`th item of a sequence that repeats every `seconds`, each `step` after the last. */
export const staggered = (index: number, step: number, seconds: number) => cycle(seconds, index * step);
