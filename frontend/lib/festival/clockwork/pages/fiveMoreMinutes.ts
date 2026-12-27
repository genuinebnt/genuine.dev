import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { woundUp } from "./woundUp";

/** Three times a minute the hand gets heavy. A page opens when it holds on again. */
const ROUND = 20;
const [SLIDES, OPEN, CROWS, GRABS, HOLDS] = [8.4, 11.2, 11.5, 13.2, 13.7];
/** When the foot at the other end says no. */
const NO = [0.4, 6.2, 13.9] as const;
/** The bed: its two posts, its mattress, and where the sleeper's head lies. */
const BED = { head: 68, foot: 205, top: -22 };
const HEAD = { x: 107, y: -36 };
const POST = -40;
/** Both halves of the arm. */
const HALF = 23;

/** One topic: the tin cockerel on the bedpost is wound up for six o'clock. Out of the bedding has come an arm, and holds its beak shut. */
export const fiveMoreMinutes: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, tone, pick, cloths, plate, disc, floor, shade, shine, key, rivets, faintly, burns, smoke, pale, near, dusk, behind, wood, brass, brassDark, white, metal, skins, dark, mouthInk } = kit;
  const skin = skins.tan;
  const hair = pick("#6d4433", "#5e4035");
  const pane = "M-118 -34L-84 -92H-28L-62 -34Z";
  const quilt = [cloths.ochre.cloth, cloths.blue.cloth, cloths.linen.cloth, cloths.green.cloth, cloths.rose.cloth] as const;
  /** The stitches of the quilt. */
  const dim = pick("rgba(255,255,255,.55)", "rgba(255,255,255,.2)");
  const [tail, tailDark] = [cloths.green.cloth, cloths.green.shade];

  /** Where its beak is, for the hand has to find it: `crows` is how far it has thrown its head back. */
  const beakAt = (crows: number, trembles: number): Place => [BED.head + 19 - 1.6 * crows + trembles, POST - 30.4 - 3 * crows];
  /** The cockerel, 40 high, looking over the bed. `gapes` opens its beak. */
  const cockerel = (g: Pen, t: number, crows: number, gapes: number, trembles: number, open: number) => at(g, BED.head + trembles, POST, 0, 1, () => {
    // Its tail is of thin bent tin.
    for (const [i, colour] of [tailDark, tail, metal.ruby, tail].entries()) at(g, -7, -11, -0.32 * i + 0.1 * crows + trembles * 0.06, 1, () => plate(g, colour, "M2 2C-10 3 -19 -2 -20 -12C-15 -6 -8 -5 1 -5Z", 0.7));
    line(g, brassDark, 2, "M0 0V-7");
    plate(g, brass, "M-5 1Q-4 -2.4 0 -2.4Q4 -2.4 5 1Z", 0.7);
    plate(g, pick("#d9a55c", "#b98d56"), "M-13 -13C-13 -21 -4 -23 2 -24L13 -23C15 -13 10 -5 0 -5C-8 -5 -13 -8 -13 -13Z", 0.9);
    key(g, -6, -20, -0.35, 0.95, (t / 60) * TAU * 9);
    plate(g, tail, "M-9 -13C-7 -18 1 -18 4 -13C1 -7 -6 -7 -9 -13Z", 0.7);
    line(g, tailDark, 0.8, "M-6 -13Q-2 -10.6 2 -13");
    at(g, 7, -22, -0.42 * crows, 1, () => {
      plate(g, pick("#e6b872", "#c69a62"), "M-7 2C-6 -6 -6 -12 -1 -14C5 -15.6 9 -12 8 -7C7.6 -3 8 0 7 2.6Q0 5 -7 2Z", 0.8);
      rivets(g, brassDark, 0.8, [[-4.4, 0.4], [0, 1.4], [4.4, 0.8]]);
      fill(g, metal.ruby, "M-3 -13C-6 -18 -2 -20 -.6 -16.6C-1 -21.6 3.6 -21.6 3.4 -16.8C5 -20 8.6 -17.6 6 -12.4Z");
      plate(g, pick("#efae3a", "#dfa348"), `M7.4 -11L15 ${-9.4 - 4 * gapes}L7.6 -8.2Z`, 0.7);
      plate(g, pick("#e09a2c", "#cb8f3e"), `M7.4 -8L13.4 ${-7.4 + 4.6 * gapes}L6.8 -5.4Z`, 0.7);
      oval(g, metal.ruby, 7.4, -3.4 + 1 * gapes, 1.8, 3);
      if (open < 0.3) line(g, dark, 1.1, "M1.4 -9.4q1.8 -1.6 3.6 0");
      else {
        oval(g, white, 3.4, -10, 2.7, 2.9);
        oval(g, dark, 4.3, -9.7, 1.35, 1.5);
      }
    });
  });
  /** A head on its side on the pillow, its face to us. */
  const sleeper = (g: Pen, y: number, peeps: number) => at(g, HEAD.x, HEAD.y + y, -1.32, 1.28, () => {
    fill(g, skin.shade, "M-3.2 -3H3.2L4 8H-4Z");
    fill(g, hair, "M-9.3 -7C-11.4 -21.4 11.4 -21.4 9.3 -7Z");
    oval(g, skin.skin, 9, -8.4, 1.8, 2.4);
    fill(g, skin.skin, "M-8.8 -9C-9 -18.6 9 -18.6 8.8 -9C8.8 -2.8 4.6 .4 0 .4C-4.6 .4 -8.8 -2.8 -8.8 -9Z");
    for (const side of [-1, 1]) oval(g, skin.blush, side * 5.2, -4.8, 2.4, 1.7);
    // The nightcap has slipped over one brow, and its bobble lies on the pillow.
    fill(g, cloths.blue.shade, "M-3 -21C-7 -28 -14 -28 -16 -22C-14 -20 -11 -17 -9.4 -13Z");
    fill(g, cloths.blue.cloth, "M-9.8 -12.6C-11 -25 9 -26 9.8 -12.6Q0 -15.4 -9.8 -12.6Z");
    line(g, white, 3, "M-9.4 -13Q0 -16 9.4 -13");
    oval(g, cloths.ochre.cloth, -16.6, -21, 3.2);
    for (const x of [-3.7, 3.7]) line(g, dark, 1.2, `M${x - 2} -8q2 ${1.9 - 1.2 * peeps} 4 0`);
    line(g, hair, 0.9, `M-5.6 ${-11 + 1.6 * peeps}q1.7 ${-0.8 + 1 * peeps} 3.4 0M2.2 ${-11 + 1.6 * peeps}q1.7 ${-0.8 + 1 * peeps} 3.4 0`);
    if (peeps > 0.3) line(g, mouthInk, 1, "M-2.4 -3.2q1.2 -1.2 2.4 0t2.4 0");
    else oval(g, mouthInk, 0, -3.2, 1.4, 1.1);
  });
  const farRoof = (g: Pen, x: number, y: number, wide: number) => fill(g, pale, `M${x - wide / 2} -30V${y}L${x} ${y - wide * 0.4}L${x + wide / 2} ${y}V-30Z`);

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, light ? "#f3f6fb" : "#131826", pane);
          g.save();
          g.clip(new Path2D(pane));
          farRoof(g, -98, -48, 34);
          farRoof(g, -66, -54, 38);
          farRoof(g, -30, -58, 34);
          fill(g, near, "M-88 -54v-12h7v12ZM-89.4 -66h9.8v2.4h-9.8ZM-60 -62v-10h6v10ZM-61.4 -72h8.8v2.2h-8.8Z");
          g.restore();
          dusk(g, pane, [-92, -34]);
          // The slope of the roof, and the window in it.
          line(g, tone(light ? 0.4 : 0.34, ink.WOOD), 2, "M-150 -2L-68 -140M8 -112H240");
        });
        floor(g);
        shade(g, 134, -0.6, 84);
        shine(g, 26, -46, 72);
        // A stool with the candle, and the book that was too good yesterday.
        g.save();
        g.translate(-8, 0);
        plate(g, wood, "M20 -22H50V-18.6H20ZM24 -18.6L21 0H24.6L28 -18.6ZM46 -18.6L49 0H45.4L42 -18.6Z", 0.8);
        plate(g, cloths.rose.cloth, "M37 -22V-25.4H50V-22Z", 0.7);
        line(g, white, 1.1, "M38 -23.6H50");
        plate(g, brass, "M26 -22Q26.6 -25.4 31 -25.4H37Q41 -25.4 42 -22Z", 0.7);
        line(g, brassDark, 1.5, "M42 -23q5 -1.4 3.6 -4.4q-2 -1.6 -3.6 .6");
        plate(g, white, "M31.4 -25.4V-37.4Q34 -39.4 36.6 -37.4V-25.4Z", 0.7);
        line(g, dark, 0.8, "M34 -38V-40.4");
        g.restore();
        // The bed.
        plate(g, wood, `M${BED.head - 4} 0V${POST + 3}H${BED.head + 4}V0Z`, 0.9);
        plate(g, wood, `M${BED.head - 6} ${POST}Q${BED.head} ${POST - 5} ${BED.head + 6} ${POST}L${BED.head + 4} ${POST + 4}H${BED.head - 4}Z`, 0.8);
        plate(g, white, `M${BED.head + 4} -9V${BED.top}H${BED.foot - 3}V-9Z`, 0.8);
        plate(g, wood, `M${BED.head + 4} -6V-12H${BED.foot - 3}V-6Z`, 0.9);
        plate(g, pick("#f4f1f6", "#c9c5cf"), `M${BED.head + 5} ${BED.top}C${BED.head + 3} -32 ${BED.head + 6} -38 ${BED.head + 14} -38C${BED.head + 32} -40 ${BED.head + 52} -34 ${BED.head + 54} ${BED.top}Z`, 0.7);
        line(g, pick("#cfcad6", "#9c98a6"), 1, `M${BED.head + 10} -27Q${BED.head + 16} -30 ${BED.head + 20} -28`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          g.save();
          g.clip(new Path2D(pane));
          smoke(g, -84.5, -66, t, 30);
          smoke(g, -57, -72, t, 24);
          g.restore();
          line(g, wood, 2.6, `${pane}M-90 -34L-56 -92M-101 -63H-45`);
        });
        // The candle: it has burnt the whole night, and by day it is out.
        if (burns) at(g, 26, -40, 0.06 * often(31), 1, () => {
          fill(g, pick("#f3a03c", "#ffb14e"), `M-2.6 .6C-3.6 -3 -1 -4 0 ${-8 - 0.6 * often(47)}C1 -4 3.6 -3 2.6 .6Q0 2 -2.6 .6Z`);
          fill(g, pick("#ffe08a", "#fff0b4"), "M-1.2 .4C-1.8 -1.8 -.6 -2.4 0 -4C.6 -2.4 1.8 -1.8 1.2 .4Z");
        });

        const slides = smooth((s - SLIDES) / (OPEN - SLIDES)) * (1 - smooth((s - GRABS) / (HOLDS - GRABS)));
        const crows = smooth((s - CROWS) / 0.4) * (1 - smooth((s - GRABS - 0.1) / 0.4));
        const gapes = smooth((s - OPEN + 0.1) / 0.3) * (1 - smooth((s - GRABS - 0.2) / 0.3)) * (0.8 + 0.2 * Math.sin(s * 23));
        const isHeld = 1 - Math.max(slides, crows);
        // It has a great deal to say, and it cannot.
        const trembles = isHeld * 0.75 * often(324) * (0.55 + 0.45 * often(18)) + crows * 0.4 * Math.sin(s * 28);
        const peeps = momentOf(s, [CROWS + 0.2], 1.7, 0.3);

        const breath = often(15);
        cockerel(g, t, 0.35 + 0.65 * crows, gapes, trembles, isHeld > 0.6 ? 1 : 0);
        // What cannot come out in front comes out at the sides.
        const beak = beakAt(crows, trembles);
        for (const i of [0, 1, 2]) {
          const u = (s / 1.25 + i / 3) % 1;
          const side = i === 1 ? -1 : 1;
          faintly(g, isHeld * 0.8 * Math.sin(Math.PI * u), () => oval(g, tone(light ? 0.22 : 0.42, ink.SLATE), beak[0] + (side > 0 ? 7 + 9 * u : -1 - 2 * u), beak[1] - (side > 0 ? 3 + 2.4 * u * (i + 1) : 8 + 4 * u), 1.6 + 2.6 * u, 1.3 + 2 * u));
        }
        faintly(g, crows, () => {
          for (const [dx, dy, a] of [[9, -8, -0.7], [13, -2, -0.2], [12, 4.4, 0.3]] as const) line(g, metal.ruby, 1.7, `M${beak[0] + dx} ${beak[1] + dy}l${(6 + 1.4 * Math.sin(s * 23)) * Math.cos(a)} ${(6 + 1.4 * Math.sin(s * 23)) * Math.sin(a)}`);
        });

        // ── The one who still sleeps ──
        sleeper(g, 0.3 * breath, peeps);
        const rises = 1.3 * breath;
        // Shoulders in striped pyjamas, half on the pillow. The bedding begins at the chest.
        const chest = `M114.4 -21.6C111.6 -27 112 -34 114 ${-39 - rises * 0.5}Q117 ${-45 - rises} 126 ${-45 - rises}L150 ${-44 - rises}V-21.6Z`;
        fill(g, cloths.linen.cloth, chest);
        g.save();
        g.clip(new Path2D(chest));
        for (const x of [120.4, 125, 129.6]) line(g, cloths.blue.cloth, 1.6, `M${x} -10Q${x - 2.4} -28 ${x + 1} -50`);
        g.restore();
        line(g, cloths.linen.shade, 1.1, chest);
        line(g, cloths.blue.cloth, 2.6, `M114.6 ${-41.4 - rises * 0.6}Q111.6 -34 114 -26.6`);
        const hill = `M127 -9C122 -24 127 ${-41 - rises * 0.5} 140 ${-43 - rises}C156 ${-46 - rises} 170 -40 186 -37Q200 -35 ${BED.foot - 4} -30V-9Z`;
        // The foot at the end has a will of its own.
        const wags = momentOf(s, [...NO, NO[0] + ROUND], 2.4, 0.4);
        at(g, 194, -34, 0.12 + 0.34 * wags * often(54), 1, () => {
          line(g, cloths.linen.shade, 7.4, "M0 6V-2");
          fill(g, skin.skin, "M-4.6 0C-5 -7 -6 -12 -5 -16C-3.6 -20 4 -19.4 5 -15C6 -10 5 -5 4.6 0Z");
          for (const [x, y, r] of [[-4.4, -18.4, 2.6], [-0.4, -20, 1.9], [2.6, -19.2, 1.7], [5, -17.4, 1.5]] as const) oval(g, skin.skin, x, y, r);
          oval(g, skin.blush, 0, -14, 3.6, 2.2);
          oval(g, skin.blush, 0, -3.4, 3, 2);
        });
        g.save();
        g.clip(new Path2D(hill));
        for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
          fill(g, quilt[(i * 2 + j) % quilt.length], `M${104 + i * 13} ${-50 + j * 12}h13.2v12.2h-13.2Z`);
          line(g, dim, 0.8, `M${106 + i * 13} ${-48 + j * 12}h9v8h-9Z`);
        }
        g.restore();
        line(g, kit.rim, 0.9, hill);
        fill(g, white, `M125 -14C120 -26 126 ${-43 - rises * 0.5} 140 ${-45 - rises}Q144 ${-44 - rises} 143 ${-40 - rises}C132 -39 129 -26 133 -13Z`);

        // The arm knows the way without being awake.
        const fist: Place = [beak[0] - 1.4, beak[1] + 1.4];
        const heavy = waypoints([[0, 0, 0], [SLIDES, 0, 0], [OPEN - 0.6, 4, 7], [OPEN + 0.5, 10, 17], [GRABS, 10, 17], [HOLDS, 0, 0], [ROUND, 0, 0]])(s);
        const shoulder: Place = [119, -41 - rises];
        const hand = reachOf(shoulder, [fist[0] + heavy[0], fist[1] + heavy[1]], 2 * HALF);
        const bend = elbow(shoulder, hand, HALF, [0.7, -1]);
        const [cloth, stripe] = [cloths.linen.cloth, cloths.blue.cloth];
        const cuff = mix(bend, hand, 0.62);
        line(g, skin.skin, 5, `M${cuff}L${hand}`);
        line(g, cloths.linen.shade, 9, `M${shoulder}L${bend}L${cuff}`);
        line(g, cloth, 7.5, `M${shoulder}L${bend}L${cuff}`);
        for (const k of [0.15, 0.4, 0.65, 0.9]) for (const [a, b] of [[shoulder, bend], [bend, cuff]] as const) {
          const [x, y] = mix(a, b, k);
          const far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const [nx, ny] = [(-(b[1] - a[1]) / far) * 3.3, ((b[0] - a[0]) / far) * 3.3];
          line(g, stripe, 1.6, `M${x - nx} ${y - ny}L${x + nx} ${y + ny}`);
        }
        // A whole hand round the beak: the fingers in front, the thumb under it.
        const grips = 1 - 0.55 * slides;
        at(g, ...hand, -0.16 + 0.7 * slides, 1.06, () => {
          oval(g, skin.skin, 1.6, 1, 4.8, 4.2);
          for (const i of [0, 1, 2, 3]) line(g, skin.skin, 2.7, `M${3.4 - i * 0.4} ${-2.6 + i * 2.1}L${-3.4 - 2.6 * (1 - grips) + Math.abs(i - 1.5) * 0.5} ${-3 + i * 2}`);
          for (const i of [0, 1, 2]) line(g, skin.shade, 0.6, `M${1.6} ${-1.7 + i * 2.1}L-3.2 ${-2 + i * 2}`);
        });
        plate(g, wood, `M${BED.foot - 4} 0V-31H${BED.foot + 4}V0Z`, 0.9);
        disc(g, wood, BED.foot, -34, 4, 0.9);
      },
    },
  };
};
