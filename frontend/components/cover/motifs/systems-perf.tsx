import type { ReactNode } from "react";
import { CX, CY, cycle, grid, range, row, staggered, vars, type Draw, type MotifDraw } from "./draw";
import { box, shuttle, stepped, travel } from "./systems-kit";

// ── Performance ─────────────────────────────────────────────────────────────

type Frame = { x: number; width: number; depth: number };

/** Splits each frame's width among a few callees, the way a call tree fans out above its caller. */
function callTree(draw: Draw, levels: number): Frame[] {
  const frames: Frame[] = [{ x: 20, width: 200, depth: 0 }];
  let current = frames;
  for (let depth = 1; depth < levels; depth++) {
    const next: Frame[] = [];
    for (const parent of current) {
      if (parent.width < 20) continue;
      const calls = draw.int(1, 3);
      let x = parent.x;
      for (let call = 0; call < calls; call++) {
        const share = (parent.x + parent.width * draw.float(0.85, 1) - x) / (calls - call);
        if (share < 8) break;
        next.push({ x, width: share - 1.5, depth });
        x += share;
      }
    }
    frames.push(...next);
    current = next;
  }
  return frames;
}

export const sysFlameGraph: MotifDraw = (draw) => {
  const frames = callTree(draw, 6);
  const rowHeight = 16;
  return (
    <>
      {frames.map((frame, i) => (
        <rect key={i} className={i % 5 === 3 ? "fl lit" : "fl"} x={frame.x} y={116 - frame.depth * (rowHeight + 2)} width={frame.width} height={rowHeight} rx={3} />
      ))}
      {frames.filter((_, i) => i % 7 === 2).map((frame, i) => (
        <rect key={`hot${i}`} className="hot a-blink" x={frame.x} y={116 - frame.depth * (rowHeight + 2)} width={frame.width} height={rowHeight} rx={3} style={cycle(2.4, i * 0.5)} />
      ))}
      <rect className="ln wide a-sweepx" x={14} y={14} width={3} height={124} rx={1.5} style={cycle(4.5)} />
    </>
  );
};

export const sysCacheLine: MotifDraw = ({ int }) => {
  const lines = 3;
  const slots = 8;
  const step = 0.35;
  const seconds = slots * step + 2;
  const miss = int(0, slots - 1);
  return (
    <>
      {range(lines).map((line) => {
        const y = 24 + line * 38;
        return (
          <g key={line}>
            {row(slots, 20, y, 200, 24, () => "fl", () => undefined, 3)}
            {row(slots, 20, y, 200, 24, (i) => (i === (miss + line) % slots ? undefined : "fl lit a-infect"), (i) => staggered(i, step, seconds), 3)}
            {row(slots, 20, y, 200, 24, (i) => (i === (miss + line) % slots ? "hot a-flag" : undefined), () => cycle(seconds, line * 0.3), 3)}
          </g>
        );
      })}
    </>
  );
};

export const sysFalseSharing: MotifDraw = () => {
  const seconds = 2.4;
  return (
    <>
      {box(70, 56, 100, 38, "fl")}
      {box(74, 60, 44, 30, "fl lit")}
      {box(122, 60, 44, 30, "fl lit")}
      <rect className="hot a-blink" x={74} y={60} width={44} height={30} rx={8} style={cycle(seconds)} />
      <rect className="hot a-blink" x={122} y={60} width={44} height={30} rx={8} style={cycle(seconds, seconds / 2)} />
      <circle className="fl lit" cx={34} cy={CY} r={15} />
      <circle className="fl lit" cx={206} cy={CY} r={15} />
      {shuttle([52, CY - 4], [188, CY - 4], seconds, 0, 3.5)}
      <path className="ln dash faint" d="M60 56 Q120 18 180 56" />
    </>
  );
};

export const sysTraversalOrder: MotifDraw = () => {
  const size = 4;
  const step = 0.22;
  const seconds = size * size * step + 2;
  const order = (columnMajor: boolean) => (r: number, c: number) => staggered(columnMajor ? c * size + r : r * size + c, step, seconds);
  return (
    <>
      {grid(size, size, 16, 24, 90, 100)}
      {grid(size, size, 16, 24, 90, 100, () => "hot a-infect", order(false))}
      {grid(size, size, 134, 24, 90, 100)}
      {grid(size, size, 134, 24, 90, 100, () => "hot a-infect", order(true))}
      <line className="ln dash faint" x1={CX} y1={20} x2={CX} y2={132} />
    </>
  );
};

export const sysLatencyLadder: MotifDraw = ({ float }) => {
  const widths = [14, 34, 70, 130, 190].map((width) => width * float(0.92, 1));
  return (
    <>
      {widths.map((width, i) => (
        <g key={i}>
          {box(24, 20 + i * 24, width, 14, "fl", `outline${i}`)}
          {box(24, 20 + i * 24, width, 14, "hot a-grow", `fill${i}`, staggered(i, 0.35, 4.5))}
        </g>
      ))}
    </>
  );
};

// ── Low-level systems ───────────────────────────────────────────────────────

export const sysStackFrames: MotifDraw = ({ int }) => {
  const frames = int(4, 6);
  const frameHeight = 20;
  const top = 128 - frames * frameHeight;
  return (
    <>
      <rect className="fl dashbox" x={80} y={top} width={80} height={frames * frameHeight} rx={6} />
      <rect className="band a-bar" x={80} y={top} width={80} height={frames * frameHeight} rx={6} style={stepped(frames, 4.8)} />
      {range(frames - 1).map((i) => <line key={i} className="ln faint" x1={80} y1={top + (i + 1) * frameHeight} x2={160} y2={top + (i + 1) * frameHeight} />)}
      <circle className="hot" cx={178} cy={top} r={3.5} />
      <path className="ln" d={`M186 ${top} h14 M186 ${top + 8} h8`} />
    </>
  );
};

export const sysEndianness: MotifDraw = () => {
  const bytes = 4;
  const pitch = 52;
  const left = 20;
  const x = (i: number) => left + i * pitch;
  return (
    <>
      {range(bytes).map((i) => (
        <g key={i}>
          {box(x(i), 26, pitch - 8, 26, i % 2 ? "fl lit" : "fl", `top${i}`)}
          {box(x(i), 98, pitch - 8, 26, i % 2 ? "fl" : "fl lit", `bottom${i}`)}
          <circle className="hot" cx={x(i) + (pitch - 8) / 2} cy={39} r={1.8 + i * 1.2} />
          <circle className="hot" cx={x(bytes - 1 - i) + (pitch - 8) / 2} cy={111} r={1.8 + i * 1.2} />
          <line className="ln faint" x1={x(i) + (pitch - 8) / 2} y1={52} x2={x(bytes - 1 - i) + (pitch - 8) / 2} y2={98} />
          {travel([x(i) + (pitch - 8) / 2, 52], [x(bytes - 1 - i) + (pitch - 8) / 2, 98], 3, i * 0.3, 3, `dot${i}`)}
        </g>
      ))}
    </>
  );
};

export const sysAddressSpace: MotifDraw = () => {
  const seconds = 4;
  const region = (y: number, height: number, className = "fl"): ReactNode => box(80, y, 80, height, className, y);
  return (
    <>
      {region(118, 16)}
      {region(100, 16)}
      {region(84, 14, "fl lit")}
      <rect className="hot a-bar" x={80} y={60} width={80} height={38} rx={6} style={{ ...cycle(seconds), opacity: 0.55 }} />
      {region(18, 14, "fl lit")}
      <rect className="hot a-bar" x={80} y={18} width={80} height={36} rx={6} style={{ ...cycle(seconds), transformOrigin: "50% 0%", opacity: 0.55 }} />
      <path className="ln" d="M176 60 v-14 m-4 4 l4 -4 l4 4 M176 98 v14 m-4 -4 l4 4 l4 -4" />
    </>
  );
};
