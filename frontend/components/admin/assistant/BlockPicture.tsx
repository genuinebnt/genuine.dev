import type { ReactNode } from "react";
import { blockOf } from "../../../lib/agent/askedBlocks";
import type { SentFile } from "../../../lib/agent/files";
import { useKeptPicture } from "./FileCard";

/** A box in one of the drawing colours, tinted inside. */
const Tint = ({ at, tone, r = 4 }: { at: [number, number, number, number]; tone: string; r?: number }) => (
  <rect x={at[0]} y={at[1]} width={at[2]} height={at[3]} rx={r} fill={`color-mix(in oklab, var(--${tone}) 14%, transparent)`} stroke={`var(--${tone})`} strokeWidth="1.4" />
);
const Bar = ({ at, tone, r = 2 }: { at: [number, number, number, number]; tone: string; r?: number }) => <rect x={at[0]} y={at[1]} width={at[2]} height={at[3]} rx={r} fill={`var(--${tone})`} />;
const Line = ({ d, tone = "dim", dashed }: { d: string; tone?: string; dashed?: boolean }) => (
  <path d={d} fill="none" stroke={`var(--${tone})`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? "4 4" : undefined} />
);
const Dot = ({ at, r, tone }: { at: [number, number]; r: number; tone: string }) => <circle cx={at[0]} cy={at[1]} r={r} fill={`var(--${tone})`} />;

/** The small drawings of `docs/redesign/ChatBlocks.html`, by the name a block is asked for with. */
const PICTURES: Record<string, ReactNode> = {
  chart: (
    <>
      <Bar at={[18, 6, 62, 10]} tone="dim" />
      <Bar at={[18, 20, 18, 10]} tone="acc" />
      <Bar at={[18, 34, 40, 10]} tone="acc" />
      <Line d="M12 2V52" />
    </>
  ),
  sequence: (
    <>
      <Tint at={[8, 3, 24, 11]} tone="fnc" />
      <Tint at={[68, 3, 24, 11]} tone="vio" />
      <Line d="M20 15V54M80 15V54" tone="line" />
      <Line d="M20 25H78M73 21l5 4-5 4" tone="fg" />
      <Line d="M80 42H22M27 38l-5 4 5 4" dashed />
    </>
  ),
  flow: (
    <>
      <Tint at={[4, 18, 26, 18]} tone="fnc" />
      <Tint at={[66, 4, 28, 16]} tone="vio" />
      <Tint at={[66, 36, 28, 16]} tone="grn" />
      <Line d="M31 27C48 27 46 12 63 12M31 27C48 27 46 44 63 44" tone="fg" />
    </>
  ),
  "step-by-step": (
    <>
      <Tint at={[4, 16, 22, 20]} tone="dim" />
      <Tint at={[38, 16, 22, 20]} tone="acc" />
      <Tint at={[72, 16, 22, 20]} tone="dim" />
      <Line d="M27 26h9M61 26h9" tone="fg" />
      <Dot at={[42, 50]} r={2} tone="dim" />
      <Dot at={[50, 50]} r={2.6} tone="acc" />
      <Dot at={[58, 50]} r={2} tone="dim" />
    </>
  ),
  table: (
    <>
      <Tint at={[8, 5, 84, 46]} tone="dim" />
      <Line d="M8 18H92M8 34H92M38 5V51M65 5V51" />
      <Bar at={[14, 10, 18, 3]} tone="fg" />
      <Bar at={[44, 24, 14, 3]} tone="mut" />
      <Bar at={[71, 24, 14, 3]} tone="grn" />
      <Bar at={[44, 41, 14, 3]} tone="mut" />
      <Bar at={[71, 41, 14, 3]} tone="grn" />
    </>
  ),
  timeline: (
    <>
      <Line d="M16 4V52" />
      <Dot at={[16, 11]} r={4} tone="acc" />
      <Dot at={[16, 28]} r={4} tone="dim" />
      <Dot at={[16, 45]} r={4} tone="dim" />
      <Bar at={[28, 9, 52, 4]} tone="fg" />
      <Bar at={[28, 26, 40, 4]} tone="mut" />
      <Bar at={[28, 43, 46, 4]} tone="mut" />
    </>
  ),
  states: (
    <>
      <Tint at={[6, 16, 24, 24]} tone="grn" r={12} />
      <Tint at={[70, 16, 24, 24]} tone="bad" r={12} />
      <Line d="M29 20C42 8 58 8 71 20M66 18l5 2 0-6M71 36C58 48 42 48 29 36M34 38l-5-2 0 6" tone="fg" />
    </>
  ),
  memory: (
    <>
      <Tint at={[4, 18, 14, 20]} tone="acc" r={2} />
      <Tint at={[18, 18, 28, 20]} tone="dim" r={2} />
      <Tint at={[46, 18, 38, 20]} tone="fnc" r={2} />
      <Line d="M22 34l12-12M32 34l12-12" />
    </>
  ),
  sliders: (
    <>
      <Line d="M10 18H90M10 40H90" tone="line" />
      <Line d="M10 18H58" tone="acc" />
      <Dot at={[58, 18]} r={6} tone="acc" />
      <Line d="M10 40H34" tone="vio" />
      <Dot at={[34, 40]} r={6} tone="vio" />
    </>
  ),
  equation: (
    <text x="50" y="35" textAnchor="middle" fontSize="20" fontStyle="italic" fontFamily="Georgia, serif" fill="var(--fg)">
      L = λW
    </text>
  ),
  code: (
    <>
      <Tint at={[8, 4, 84, 48]} tone="dim" />
      <Bar at={[16, 12, 30, 4]} tone="vio" />
      <rect x="9" y="20" width="82" height="12" fill="color-mix(in oklab, var(--acc) 14%, transparent)" />
      <Bar at={[22, 24, 48, 4]} tone="fg" />
      <Bar at={[22, 36, 36, 4]} tone="mut" />
      <Bar at={[16, 44, 10, 4]} tone="vio" />
    </>
  ),
  toy: (
    <>
      <Tint at={[8, 6, 84, 44]} tone="dim" />
      <Tint at={[18, 14, 18, 14]} tone="grn" />
      <Tint at={[41, 14, 18, 14]} tone="grn" />
      <Tint at={[64, 14, 18, 14]} tone="dim" />
      <Bar at={[32, 36, 36, 8]} tone="vio" r={4} />
    </>
  ),
  section: (
    <>
      <Bar at={[18, 14, 64, 5]} tone="mut" />
      <Bar at={[18, 26, 54, 5]} tone="dim" />
      <Bar at={[18, 38, 60, 5]} tone="dim" />
    </>
  ),
  image: (
    <>
      <Tint at={[14, 6, 72, 44]} tone="dim" />
      <Line d="M14 42l20-18 16 14 10-8 26 18" tone="mut" />
      <Dot at={[68, 18]} r={5} tone="acc" />
    </>
  ),
};

/** Bars of these numbers, the first as what the others are measured against. */
function Bars({ numbers }: { numbers: readonly number[] }) {
  const most = Math.max(...numbers.map(Math.abs)) || 1;
  const height = Math.min(12, 48 / numbers.length - 3);
  return (
    <>
      <Line d="M12 2V54" />
      {numbers.map((number, at) => (
        <Bar key={at} at={[16, 4 + at * (height + 3), Math.max(2, (Math.abs(number) / most) * 74), height]} tone={at === 0 ? "dim" : "acc"} />
      ))}
    </>
  );
}

/** What a kind of block looks like, small: its drawing, or for one that has none the mark the Insert menu gives it. `numbers` are drawn instead by a chart. */
export default function BlockPicture({ kind, numbers }: { kind: string; numbers?: readonly number[] | null }) {
  const block = blockOf(kind);
  const picture = numbers && block?.name === "chart" ? <Bars numbers={numbers} /> : (PICTURES[kind] ?? (block && PICTURES[block.name]));
  return (
    <span className="cz-pic" aria-hidden="true">
      {picture ? <svg viewBox="0 0 100 56">{picture}</svg> : <i style={{ color: block?.tone ?? "var(--mut)" }}>{block?.icon || "▦"}</i>}
    </span>
  );
}

/** A picture that goes with a message: the one just chosen, or one the server keeps. */
export type Sketch = { name: string; picture?: string; kept?: SentFile };

/** The owner's own drawing, small, where a block's picture would be. */
export function SketchPicture({ sketch }: { sketch: Sketch }) {
  const kept = useKeptPicture(sketch.picture ? null : (sketch.kept?.id ?? null));
  const from = sketch.picture ?? kept;
  return (
    <span className="cz-pic sketch" aria-hidden="true">
      {/* A private picture the browser already holds, so there is nothing for an image optimiser to do. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {from && <img src={from} alt="" />}
    </span>
  );
}
