import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { drawn, softly, workday, type Place } from "./workday";

/** Where the dragon sits, and the candle it is learning on. */
const [SITS, CANDLE] = [22, 70];
/** How high the stone is on which the candle stands, and where its wick ends. */
const [STONE, WICK] = [-15, -34.4];
/** Seconds of every twenty: when it lights the candle and how long that burns, when it says phew, when nothing but smoke comes out, and when it puts both paws over its mouth so as not to say it. */
const [LIGHTS, PHEWS, SMOKES, HOLDS] = [[[13.7, 4.26], [19.4, 6.96]], [6, 17.6], 9.6, [15.1, 2.2]] as const;
/** How long its upper arm is, and as long is the lower one. */
const UPPER = 9.8;
/** How long a flame is at the wick before that burns, and how long it lasts. */
const [CATCHES, FLAME] = [0.28, 1.2];

/** TIL: the small dragon is learning to light a candle. It has just done it, and beams. Phew, it says, so glad is it, and the candle is out. Then only smoke comes. The next time it holds its mouth shut. */
export const phewAndOut: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, inked, round, limb, inside, ground, grass, shine, pale, near, behind } = workday(look);
  const [skin, skinDark, belly, bellyDark] = [wash([112, 164, 128], 0.96), wash([80, 130, 106], 0.96), wash([242, 220, 166], 0.98), wash([216, 184, 126], 0.98)];
  const [fin, claw, wax, waxDark, stone] = [wash([222, 134, 82], 0.98), wash([244, 232, 208], 0.98), wash([248, 238, 214], 0.98), wash([222, 202, 164], 0.98), wash([176, 168, 158], 0.86)];
  const [outer, inner] = ["#f09a3c", "#ffe08a"];

  /** A flame that stands on 0, 0. */
  const flame = (g: Pen, high: number, leans: number) => {
    fill(g, outer, `M0 .6C${-high * 0.42} 0 ${-high * 0.34} ${-high * 0.5} ${leans} ${-high}C${high * 0.36} ${-high * 0.5} ${high * 0.42} 0 0 .6Z`);
    fill(g, inner, `M0 .2C${-high * 0.2} 0 ${-high * 0.18} ${-high * 0.3} ${leans * 0.5} ${-high * 0.62}C${high * 0.2} ${-high * 0.3} ${high * 0.2} 0 0 .2Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A mountain full of caves.
          fill(g, pale, "M-330 0V-10Q-270 -14 -236 -30L-214 -44L-200 -40L-172 -66L-158 -60L-142 -78L-128 -64L-114 -58L-96 -36L-80 -32Q-50 -14 10 -14Q120 -20 230 -12V0Z");
          for (const [x, y, w] of [[-186, -30, 9], [-161, -44, 7], [-116, -26, 10], [-212, -20, 7], [-150, -20, 8]] as const) fill(g, near, `M${x - w} ${y}Q${x - w * 0.9} ${y - w * 1.1} ${x} ${y - w * 1.2}Q${x + w * 0.9} ${y - w * 1.1} ${x + w} ${y}Z`);
          fill(g, near, "M-134 -47Q-133 -57 -126 -57Q-119 -56 -119 -46Z");
          fill(g, near, "M-330 0V-7Q-200 -12 -90 -8Q60 -4 230 -8V0Z");
        });
        ground(g);
        for (const [x, wide, seed] of [[-86, 16, 3], [-44, 8, 8], [130, 12, 5], [176, 18, 11]] as const) grass(g, x, 0.6, wide, seed);
        inked(g, stone, `M${CANDLE - 13} .8Q${CANDLE - 14} -9 ${CANDLE - 10} ${STONE + 0.6}Q${CANDLE} ${STONE - 1.6} ${CANDLE + 11} ${STONE + 0.4}Q${CANDLE + 16} -8 ${CANDLE + 14} .8Z`);
        line(g, soft, 0.7, `M${CANDLE + 5} -11Q${CANDLE + 9} -8 ${CANDLE + 8} -3M${CANDLE - 9} -5H${CANDLE - 4}`);
        // The others it has practised on.
        for (const [x, turn, long] of [[103, -1.5, 13], [110, 1.52, 9]] as const) at(g, x, -1.6, turn, 1, () => { inked(g, waxDark, `M-2 0V${-long}Q0 ${-long - 1.4} 2 ${-long}V0Q0 1 -2 0Z`, 0.8); line(g, dark, 0.8, `M0 ${-long - 0.6}q.6 -1.4 0 -2.4`); });
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // Somebody big is at home, and blows rings.
          for (let i = 0; i < 4; i++) {
            const up = (t / 60 + i / 4) % 1;
            const [x, y, r] = [-125 - 30 * up + 3 * Math.sin(up * 9), -60 - 32 * up, 3 + 8 * up];
            g.strokeStyle = near;
            g.globalAlpha = smooth(up / 0.08) * (1 - smooth((up - 0.6) / 0.4));
            g.lineWidth = 2.6 - 0.8 * up;
            g.beginPath();
            g.ellipse(x, y, r, r * 0.44, -0.12, 0, TAU);
            g.stroke();
            g.globalAlpha = 1;
          }
        });

        /** How long ago something was that comes every twenty seconds. */
        const ago = (when: number) => (since - when + 20) % 20;
        // Whether the candle burns, and since when it does not.
        const burning = LIGHTS.map(([when, long]) => [ago(when), long] as const).find(([goes, long]) => goes > CATCHES && goes < long);
        const isLit = !!burning;
        const [burns, long] = burning ?? [0, 1];
        const caught = Math.min(0.08 + 0.92 * smooth((burns - CATCHES) / 0.6), 1 - 0.92 * smooth((burns - long + 0.3) / 0.3));
        const out = Math.min(...PHEWS.map((when) => ago(when + 0.36)));
        const phew = momentOf(since, PHEWS, 0.4, 0.2);
        const breath = Math.max(...[...LIGHTS.map(([when]) => when), SMOKES].map((when) => smooth((since - when + 1.1) / 0.9) * (1 - smooth((since - when) / 0.16))));
        const blows = Math.max(...LIGHTS.map(([when]) => smooth(ago(when) / 0.3) * (1 - smooth((ago(when) - FLAME + 0.3) / 0.3))));
        const smokes = ago(SMOKES);
        const puff = smooth(smokes / 0.14) * (1 - smooth((smokes - 0.9) / 0.3));
        const [from, holdsFor] = HOLDS;
        const holds = smooth((since - from) / 0.3) * (1 - smooth((since - from - holdsFor) / 0.4));
        const sad = Math.max(momentOf(since, [PHEWS[0] + 0.5], 1.7, 0.3), momentOf(smokes, [0.9], 1.7, 0.3));
        const isSad = sad > 0.5;
        const beams = isLit ? (1 - holds) * smooth((burns - FLAME - 0.1) / 0.4) * (1 - smooth((burns - long + 0.36) / 0.34)) : 0;
        // What it has to hold back shakes it.
        const giggles = holds * Math.sin((t / 60) * TAU * 260) * (0.3 + 0.7 * momentOf(since, [15.7, 16.7], 0.5, 0.2));

        if (isLit) shine(g, CANDLE, WICK - 4, 52, caught);
        // The candle and its flame.
        inked(g, waxDark, `M${CANDLE - 6.4} ${STONE + 0.4}Q${CANDLE} ${STONE + 2.4} ${CANDLE + 6.4} ${STONE + 0.4}Q${CANDLE + 5} ${STONE - 2.4} ${CANDLE} ${STONE - 2.4}Q${CANDLE - 5} ${STONE - 2.4} ${CANDLE - 6.4} ${STONE + 0.4}Z`, 0.8);
        inked(g, wax, `M${CANDLE - 3.6} ${STONE - 0.6}V${WICK + 3}Q${CANDLE} ${WICK + 1.4} ${CANDLE + 3.6} ${WICK + 3}V${STONE - 0.6}Q${CANDLE} ${STONE + 0.8} ${CANDLE - 3.6} ${STONE - 0.6}Z`);
        inked(g, wax, `M${CANDLE + 1.6} ${WICK + 2.6}Q${CANDLE + 1.4} ${WICK + 9} ${CANDLE + 2.8} ${WICK + 9.4}Q${CANDLE + 4.2} ${WICK + 9} ${CANDLE + 3.8} ${WICK + 3}Z`, 0.7);
        line(g, dark, 1, `M${CANDLE} ${WICK + 2.4}Q${CANDLE + 0.4} ${WICK + 1} ${CANDLE} ${WICK}`);
        const wind = 3.4 * phew;
        if (isLit) at(g, CANDLE, WICK + 0.6, 0, 1, () => flame(g, 8.6 * caught * (1 + 0.05 * often(170) + 0.05 * often(233, 1)) * (1 - 0.4 * phew), 0.5 * often(37) + 0.4 * often(90) + wind));
        else {
          // The wick glows for a while, and smokes.
          oval(g, `rgba(240,120,60,${1 - smooth(out / 1)})`, CANDLE, WICK, 1);
          const goes = 1 - smooth((out - 0.9) / 0.7);
          const wisp = softly([[0, 0], [1.6 + 0.6 * often(40), -5], [-0.8 + often(40, 1), -10], [2.4 + 1.4 * often(40, 2), -16], [0.6 + 2 * often(40, 3), -22]], 6);
          if (goes > 0) at(g, CANDLE, WICK - 1, 0, 1, () => {
            const [ink, high] = [light ? "120,110,104" : "206,200,196", 22 * smooth(out / 0.8) + 0.5];
            const thins = g.createLinearGradient(0, 0, 0, -high);
            for (const [share, much] of [[0, 0.55], [0.6, 0.4], [1, 0]] as const) thins.addColorStop(share, `rgba(${ink},${much * goes})`);
            g.strokeStyle = thins;
            g.lineWidth = 1.3;
            g.lineJoin = "round";
            g.stroke(new Path2D(drawn(wisp)));
          });
        }

        // The dragon sits as a small child sits. Everything it feels goes through all of it.
        const bounce = beams * 0.9 * Math.abs(often(24)) * (1 - phew);
        const sits = 0.3 * often(13);
        at(g, SITS, 0, 0, 1, () => {
          const wags = 3 * often(15) * (0.35 + 0.65 * beams) + 1.4 * giggles;
          const tail = softly([[-8, -8], [-20, -3], [-32, -3.4], [-41, -9 - 0.4 * wags], [-44 + 0.3 * wags, -18 - wags]], 7);
          tail.forEach(([x, y], i) => { if (i) line(g, edge, 10.6 - 7.4 * (i / tail.length), `M${tail[i - 1].join(" ")}L${x} ${y}`); });
          tail.forEach(([x, y], i) => { if (i) line(g, skin, 8.9 - 7.4 * (i / tail.length), `M${tail[i - 1].join(" ")}L${x} ${y}`); });
          const [tipX, tipY] = tail[tail.length - 1];
          at(g, tipX, tipY, 0.1 * often(15, 1), 1, () => inked(g, fin, "M-.6 2C-5 -1 -6 -6 -3 -10.4C1 -8 4 -4 1.4 2Z", 0.8));
          for (const [i, r] of [[8, 3.4], [13, 2.8], [18, 2.2]] as const) { const [x, y] = tail[i]; inked(g, fin, `M${x - r} ${y - 3.4}L${x - 0.6} ${y - 4 - r * 1.3}L${x + r} ${y - 3.8}Z`, 0.7); }

          // A wing on the far side, and one on this.
          const wing = (turn: number, colour: string) => at(g, -7, -28 - bounce, turn + 0.05 * often(15) - 0.24 * beams * Math.abs(often(24)), 1, () => {
            inked(g, colour, "M0 0C-5 -8 -12 -11 -20 -10Q-16 -6.4 -16.4 -3Q-12 -4 -10.4 -.4Q-6 -2 -4 3Z");
            line(g, soft, 0.6, "M-2 -1.4Q-9 -7 -16 -3.4M-3 0Q-8 -3 -10.4 -.4");
          });
          wing(0.34, bellyDark);

          const trunk = `M-9 -4C-13 -14 -10 -28 -3 -${34 + bounce}H8C14 -28 16 -14 12 -4Q2 1 -9 -4Z`;
          for (const [x, foot] of [[10, 0], [-3, 0.6]] as const) {
            inked(g, x > 0 ? skinDark : skin, `M${x - 7} ${foot}C${x - 11} -9 ${x - 4} -15 ${x + 3} -12C${x + 9} -9 ${x + 8} -5 ${x + 13} -5Q${x + 17.4} -4 ${x + 16.6} ${foot}Z`);
            for (const dx of [12, 14.4, 16.6]) line(g, claw, 1.1, `M${x + dx - 0.6} ${foot - 1.2}l1 .8`);
            if (x > 0) {
              inked(g, skin, trunk);
              inside(g, trunk, () => {
                fill(g, belly, `M3 -${36 + bounce}C0 -24 1 -8 4 2H18V-36Z`);
                line(g, bellyDark, 0.8, "M1.6 -27Q8 -25.4 15 -27M1.4 -21Q8 -19 17 -21M1.6 -15Q8 -12.6 18 -15");
              });
              line(g, edge, 0.9, trunk);
            }
          }
          // Along the back.
          for (const [x, y, turn] of [[-10.6, -13, -1.4], [-10.4, -20, -1.25], [-8, -27 - bounce, -1.05]] as const) at(g, x, y, turn, 1, () => inked(g, fin, "M-2.6 .6L0 -4.6L2.6 .6Z", 0.7));
          wing(0, fin);

          // The head, larger than it needs to be.
          const back = 0.22 * breath + 0.05 * holds;
          at(g, 5 - 2.6 * breath + 3 * blows + 2 * phew + giggles * 0.5, -40 - bounce - sits - 1.4 * breath + 1.6 * blows, -back + 0.1 * blows + 0.08 * sad + 0.03 * often(12), 1, () => {
            const puffs = Math.max(breath, 0.5 * puff, 0.72 * holds + 0.14 * Math.abs(giggles));
            inked(g, claw, "M-7 -10.6Q-12 -14 -12.6 -19Q-7 -17.4 -3.4 -12Z", 0.8);
            at(g, -9.6, -3.6, -0.3 - 0.4 * sad + 0.12 * beams * often(24), 1, () => { inked(g, fin, "M2 -3C-4 -7 -9 -6 -12 -3Q-8.4 -1.4 -9 1Q-5 1 -3.6 3.6L2 2.6Z", 0.8); line(g, soft, 0.6, "M0 -.4L-8 -2.4M0 .8L-5 1"); });
            const pursed = Math.max(phew, blows, puff);
            const opens = 0.9 * beams * (1 - pursed);
            const skull = "M-10.6 -3C-11 -12.6 -2 -16 4.4 -13.4C9 -11.6 9.4 -8 13 -6.8C19 -5.6 21.6 -2.8 21 .6C20 5 13 6.6 6 7C-4 7.4 -10.4 4 -10.6 -3Z";
            // The lower jaw goes down when the mouth is open.
            if (opens > 0.05) inked(g, belly, `M-2 4.6C2 ${7.4 + 7 * opens} 13 ${7 + 7.6 * opens} 17.6 2.6Z`);
            inked(g, skin, skull);
            inside(g, skull, () => fill(g, belly, "M20 -1C12 .6 4 1.4 -1 8H24V-1Z"));
            line(g, edge, 0.9, skull);
            // Round cheeks, full of air.
            const cheek = `rgba(228,112,96,${0.42 + 0.2 * holds})`;
            if (puffs > 0.04) {
              const [rx, ry] = [4 + 4.4 * puffs, 3 + 4 * puffs];
              oval(g, skin, 7, 2.4, rx, ry);
              g.beginPath();
              g.ellipse(7, 2.4, rx, ry, 0, -0.2, Math.PI * 0.94);
              g.strokeStyle = edge;
              g.lineWidth = 0.9;
              g.stroke();
              oval(g, cheek, 7.4, 2.2, rx * 0.56, ry * 0.5);
            } else oval(g, cheek, 2, 0.6, 2.8, 1.9);
            oval(g, dark, 18.4, -3.2, 0.8, 0.9);
            const open = blinks(t, 8.8) * blinks(t, 19.4) * (1 - 0.86 * smooth((breath - 0.55) / 0.3));
            const tight = holds * Math.abs(giggles) > 0.35 ? 0 : 1;
            at(g, 4.6, -5.8, 0, 1, () => {
              if (open * tight < 0.3) return line(g, dark, 1, beams > 0.5 || breath > 0.3 ? "M-2.8 .6Q0 -2.4 2.8 .6" : "M-2.6 -.6Q0 1.8 2.6 -.6");
              const wide = 1 + 0.16 * holds + 0.12 * sad;
              oval(g, light ? "#fffaf0" : "#ded5c4", 0, 0, 3.2 * wide, 3.6 * open * wide);
              g.strokeStyle = edge;
              g.lineWidth = 0.7;
              g.stroke();
              oval(g, dark, 1.1, 0.5, 2, 2.4 * open);
              oval(g, "#ffffff", 0.5, -0.6, 0.7);
              if (isLit) oval(g, "rgba(255,196,96,.9)", 1.9, 1.3, 0.5, 0.7);
            });
            line(g, edge, 1, isSad ? "M1 -9.6Q4 -11.6 7.4 -11" : `M1 ${-10.4 - holds}Q4 ${-13 - holds} 7.6 ${-10.6 - holds}`);
            if (pursed > 0.05) {
              // Phew needs a mouth like a small ring, and so does a flame.
              round(g, belly, 20.4, 1.4, 1.2 + 1.6 * pursed, 1.4 + 1.8 * pursed);
              oval(g, "#8c3a34", 21, 1.4, 1.5 * pursed, 1.8 * pursed);
            } else if (opens > 0.05) {
              const low = 2.4 + 8.6 * opens;
              fill(g, "#8c3a34", `M3.4 1.6Q12 3.8 19.4 .4Q17.6 ${low - 1.4} 11 ${low}Q5 ${low - 0.4} 3.4 1.6Z`);
              fill(g, wash([232, 138, 126], 0.98), `M6.6 ${low - 2}Q11 ${low - 4.4} 15 ${low - 2.2}Q13 ${low} 11 ${low}Q8 ${low} 6.6 ${low - 2}Z`);
              fill(g, claw, "M14.6 2.2L16 4.6L17.2 1.4ZM6.4 2.4L7.6 4.6L9 2.7Z");
              line(g, dark, 0.9, "M2.6 1Q12 4 19.8 .2");
            } else line(g, dark, 0.9, holds > 0.5 ? "M10 4.4Q14 4.6 18 2.6" : isSad ? "M9 4.6Q13 2 17.6 3.4" : "M9 4Q14 5 18 2.4");
          });
          // A breath of air that nobody meant.
          for (const when of PHEWS) {
            const goes = (since - when - 0.04) / 0.62;
            if (goes > 0 && goes < 1) at(g, 31 + 11 * goes, -38.6 - 0.8 * goes, 0, 0.5 + 0.5 * goes, () => {
              g.globalAlpha = Math.sin(Math.PI * Math.min(1, goes * 1.2 + 0.1) * 0.84);
              inked(g, light ? "#f4f6f8" : "#59606a", "M-6 3.4C-9.4 3 -9 -1 -6 -1.4C-6 -5 -1 -6 1 -3.4C4 -5.4 8 -3 7 .2C9.6 1.4 8.4 4 5.6 3.6Q0 4.6 -6 3.4Z", 0.8);
              g.globalAlpha = 1;
            });
          }
          const [mouthX, mouthY] = [27, -36.6];
          // Sometimes it is meant to be a flame, and what comes is smoke.
          if (smokes < 2.9) at(g, mouthX + 7 + 7 * smooth(smokes / 0.7) + 2 * smokes, mouthY - 1.5 - 7 * smokes, 0.1 * often(9), 0.35 + 0.75 * smooth(smokes / 0.7) + 0.1 * smokes, () => {
            g.globalAlpha = smooth(smokes / 0.12) * (1 - smooth((smokes - 1.5) / 1.4));
            inked(g, light ? "#b4ada8" : "#77737a", "M-7 4C-11.4 3.6 -11 -1.6 -7.4 -2C-8 -7.4 -1.6 -9 .8 -5.4C4.4 -8.6 10 -5.4 8.6 -.8C12 .8 10.4 5 6.6 4.4Q0 6.4 -7 4Z", 0.8);
            line(g, soft, 0.8, "M-4.4 -1Q-2.4 -3.4 -.4 -1.4M3 1Q5 -1.4 6.6 .4");
            g.globalAlpha = 1;
          });
          // And a flame that somebody meant very much: it goes as far as the wick and no further.
          if (blows > 0.05) {
            const reach = (CANDLE - SITS - mouthX - 1.4) * smooth(blows / 0.7);
            at(g, mouthX, mouthY, 0.06, 1, () => {
              fill(g, outer, `M-1 0Q${reach * 0.36} ${-6 + 0.8 * often(200)} ${reach} .4Q${reach * 0.36} ${5.6 + 0.8 * often(170)} -1 0Z`);
              fill(g, inner, `M0 0Q${reach * 0.34} ${-2.8 + 0.4 * often(200)} ${reach * 0.7} .3Q${reach * 0.34} 2.9 0 0Z`);
            });
            if (!light) glow(g, mouthX + reach * 0.7, mouthY, 26, inks.lamp, 0.3 * blows);
          }

          // Its paws: folded over its belly, up in the air when it is glad, and both over its mouth.
          const glad = beams * (1 - phew);
          const paw = (x: number, colour: string, late: number) => {
            const from: Place = [x, -27 - bounce];
            const rest = [x + 9, -17] as const;
            const up = [x + 13 + often(24, late), -29 - 2 * Math.abs(often(24, late))] as const;
            const shut = [19 + (late ? 3.4 : -1.6) + giggles * 0.4, -37.4 - sits + (late ? -1.4 : 1)] as const;
            const [px, py] = reachOf(from, [rest[0] + (up[0] - rest[0]) * glad + (shut[0] - rest[0]) * holds, rest[1] + (up[1] - rest[1]) * glad + (shut[1] - rest[1]) * holds], UPPER * 2);
            limb(g, colour, 4.4, `M${from}L${elbow(from, [px, py], UPPER, [0.2, 1])}L${px} ${py}`);
            round(g, colour, px + 0.6, py - 0.4, 3, 2.8);
            line(g, claw, 0.9, `M${px + 2} ${py - 2.2}l1.2 -.7M${px + 3} ${py - 0.4}h1.3M${px + 2.4} ${py + 1.2}l1.2 .5`);
          };
          // The far one comes out from behind its belly, for that is where its shoulder is, but goes before its face like the other.
          inside(g, `M-60 20H60V-90H-60Z${trunk}`, () => paw(8, skinDark, 1));
          paw(1, skin, 0);
        });
      },
    },
  };
};
