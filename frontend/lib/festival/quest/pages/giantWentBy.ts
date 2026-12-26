import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { workday, type Place } from "./workday";

type P = readonly [along: number, across: number];
/** A foot from above, its toes ahead: the sole, and the five toes with the big one first. */
const SOLE: readonly P[] = [[-52, 0], [-47, -12], [-32, -14], [-14, -10], [6, -15], [24, -23], [35, -14], [36, 2], [30, 16], [14, 22], [-6, 19], [-24, 15], [-42, 13]];
const TOES = [[48, -16, 11.4, 9.4], [49, -0.6, 6, 4.8], [45, 9.4, 5.4, 4.4], [38, 18, 4.8, 4], [29, 25, 4.2, 3.6]] as const;
/** How it lies on the meadow: he has gone up to the right, and we see it from low down. */
const [AHEAD, ASIDE] = [[0.92, -0.17], [-0.3, -0.36]] as const;
/** Where he has stepped, each time a little farther away. */
const STEPS = [[52, -20.6, 1.1, 1], [155, -37, 0.6, -1], [198, -51.8, 0.25, 1], [213, -57, 0.11, -1]] as const;
/** Where the boat is in the middle of its way over the sole, how far it goes to each side, and how far one stroke of the oars takes it. */
const [BOAT, ROWS, STROKE] = [{ x: 45, y: -14.6 }, 13, 9];
/** Half an arm of the two in the boat, and of the one in the tub. */
const [ARM, SMALL_ARM] = [5.8, 3.7];
/** How much larger than their drawing the two in the boat are, and the one farther away in her tub. */
const [NEAR_ONES, FAR_ONE] = [1.14, 0.88];
/** The line of the last hill. */
const HILL = "M-330 0V-30Q-240 -34 -160 -45Q-90 -57 0 -57Q80 -56 128 -61Q172 -68 200 -66Q216 -65 230 -68V0Z";

/** Series: one step after the other. A giant has gone over the wet meadow, and people go boating on his footprints already. The smallest one has a wash tub, and the next step all to herself. */
export const giantWentBy: MakeOwnPage = (look) => {
  const { light, inks, wash, ink, edge, soft, inked, limb, inside, grass, pale, near, behind, skinOf, hairOf, head } = workday(look);
  const meadow = light ? [150, 182, 140] : [66, 96, 72];
  const [water, shore, glint] = [ink(0.62, 0.42, inks.sea), ink(0.8, 0.6, [128, 104, 78]), ink(0.24, 0.62, light ? [90, 130, 160] : [170, 200, 224])];
  const [red, redDark, cream, blue, green, straw, wood, woodDark, stick] = [wash([198, 88, 74], 0.96), wash([160, 66, 58], 0.96), wash([244, 232, 208], 0.96), wash([92, 128, 168], 0.94), wash([112, 148, 104], 0.94), wash([230, 194, 118], 0.96), wash([186, 140, 96], 0.96), wash([128, 94, 66], 0.96), wash([206, 168, 118], 0.98)];
  const [hers, his, small] = [skinOf("brown"), skinOf("fair"), skinOf("light")];
  const [black, ginger, fair] = [hairOf([58, 44, 42]), hairOf([190, 106, 58]), hairOf([206, 160, 92])];

  /** Points on the foot as they lie in the meadow. */
  const lies = ([x, y, s, side]: readonly [number, number, number, number], [u, v]: P) => [x + s * (u * AHEAD[0] + side * v * ASIDE[0]), y + s * (u * AHEAD[1] + side * v * ASIDE[1])] as const;
  const closed = (points: readonly (readonly [number, number])[]) => {
    const half = points.map(([x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]; return [(x + nx) / 2, (y + ny) / 2] as const; });
    return `M${half[half.length - 1].join(" ")}${points.map(([x, y], i) => `Q${x} ${y} ${half[i].join(" ")}`).join("")}Z`;
  };
  const toe = (step: (typeof STEPS)[number], [u, v, long, wide]: (typeof TOES)[number]) => closed(Array.from({ length: 12 }, (_, i) => lies(step, [u + long * 1.04 * Math.cos((i / 12) * TAU), v + wide * 1.04 * Math.sin((i / 12) * TAU)])));

  /** Who rows sits with the back to where they want to go, and who is rowed has a sunshade. 0, 0 is the middle of the boat on its line of water, and it is 44 long. */
  const boat = (g: Pen, along: number, t: number, waves: number) => {
    const [turned, open] = [(along / STROKE) * TAU, blinks(t, 4.6)];
    // The far oar does what the near one does, and one sees only its blade.
    const [handleX, handleY] = [-3.4 + 2.8 * Math.cos(turned), -11.2 + 1.2 * Math.sin(turned)];
    const pin: Place = [1.4, -7.4];
    const blade: Place = [pin[0] + (pin[0] - handleX) * 1.4, pin[1] + (pin[1] - handleY) * 1.75];
    const leans = 0.4 * (handleX + 3.4);
    // The one who is rowed: a green dress, a sunshade, and an eye on the toe.
    limb(g, stick, 0.8, "M-9.4 -12L-15.4 -38");
    inked(g, green, "M-18.6 -5C-18.4 -12 -17.6 -16.6 -13.6 -17.4C-10 -16.8 -9.4 -12 -7 -5Z", 0.8);
    at(g, -13.6, -22.6, 0, 0.6, () => {
      inked(g, black, "M-10 2C-12.6 -8 -8 -12 0 -12C8 -12 10.6 -6 9 0L-2 6Z");
      oval(g, black, -9.6, -7, 4.4);
      head(g, hers, black, { turn: 0.8, open, smile: 1.2 });
      fill(g, black, "M-9.2 1C-11 -10 -2 -12 3 -10.6Q8 -9.6 8.4 -4Q2 -5 -1 -8Q-4 -3 -6 -2Z");
    });
    // The sunshade, and the hand that has it, or that waves.
    const wave = 0.5 + 0.5 * Math.sin(t * 9);
    const up: Place = [-6.6 + 2 * waves + 1.4 * wave * waves, -12 - 9 * waves];
    const [bx, by] = elbow([-15.8, -14], [-9.4, -12], ARM, [-0.3, 0.95]);
    limb(g, green, 2, `M-15.8 -14L${bx} ${by}L-10 -12.2`);
    oval(g, hers.skin, -9.4, -12, 1.7);
    const [ex, ey] = elbow([-10.6, -14.8], up, ARM, [0.1, 1.1]);
    limb(g, green, 2, `M-10.6 -14.8L${ex} ${ey}L${up[0]} ${up[1]}`);
    oval(g, hers.skin, up[0], up[1], 1.7);
    const shade = "M-28.6 -35.4C-26 -44.6 -18 -48.4 -15.6 -48.4C-12.6 -48.6 -4 -46.6 -1.4 -36.6Q-4.6 -38.4 -6.6 -36.2Q-9.4 -38.6 -12.6 -36.2Q-15.4 -38.4 -18.6 -36Q-21.4 -38 -24 -35.6Q-26.6 -37.2 -28.6 -35.4Z";
    at(g, 0, 0.6 * Math.sin((t / 60) * TAU * 11), 0, 1, () => {
      inked(g, cream, shade);
      inside(g, shade, () => { for (const path of ["M-15.6 -49Q-26 -44 -24 -34H-18.6Q-19 -44 -15.6 -49Z", "M-15.6 -49Q-11.6 -44 -12.6 -34H-6.6Q-7.6 -44 -15.6 -49Z"]) fill(g, red, path); });
      line(g, edge, 0.8, "M-15.6 -48.4v-2");
    });
    // The one who rows.
    at(g, 6.6 + leans * 0.6, 0, 0, 1, () => {
      const shirt = `M-4.4 -5C-5 -11 ${-4.6 + leans} -17 ${leans} -17.8C${4.6 + leans} -17 5 -11 5 -5Z`;
      inked(g, cream, shirt, 0.8);
      inside(g, shirt, () => line(g, blue, 1.2, "M-6 -8H7M-6 -11.4H7M-6 -14.8H8"));
      at(g, leans * 1.2 - 0.4, -22.8, 0, 0.6, () => {
        head(g, his, ginger, { turn: -0.7, open: blinks(t, 11.4), smile: 1 });
        fill(g, ginger, "M9.4 2C10.6 -6 8 -10 2 -10L4 -5Q6 -2 5.6 3Z");
        inked(g, straw, "M-7 -6.4L-5.6 -13H5.6L8.6 -5.6Z");
        inked(g, straw, "M-13 -5.6Q0 -10 13.4 -4.4Q13 -2.6 9 -3.4Q-1 -7 -12 -3.8Z");
        line(g, red, 2, "M-6 -8.4Q1 -10.4 7.4 -7.6");
      });
    });
    const hull = "M-23 -8Q-22 .6 -16 1.6H13Q21 .4 25 -10Q13 -6.4 0 -6.4Q-13 -6.2 -23 -8Z";
    inked(g, red, hull);
    inside(g, hull, () => { fill(g, redDark, "M-24 -1.4Q0 .4 24 -2.4V3H-24Z"); line(g, cream, 1.4, "M-24 -5.6Q-10 -4 2 -4.2Q14 -4.2 25.6 -7.8"); });
    // The arm and the oar on our side.
    const from: Place = [5.8 + leans * 1.4, -15];
    const [jx, jy] = elbow(from, [handleX, handleY], ARM, [0.4, 0.9]);
    line(g, edge, 2.6, `M${handleX} ${handleY}L${blade[0]} ${blade[1]}`);
    line(g, stick, 1.3, `M${handleX} ${handleY}L${blade[0]} ${blade[1]}`);
    const turn = Math.atan2(blade[1] - pin[1], blade[0] - pin[0]);
    at(g, blade[0], blade[1], turn, 1, () => inked(g, stick, "M-3 -1Q2 -2 4 -1.2V1.2Q2 2 -3 1Z", 0.7));
    limb(g, cream, 2.2, `M${from[0]} ${from[1]}L${jx} ${jy}L${handleX + 0.6} ${handleY}`);
    oval(g, his.skin, handleX, handleY, 1.8);
  };
  /** The smallest one, in a wash tub 18 wide. She has a wooden spoon to paddle with, and goes round and round. */
  const tub = (g: Pen, t: number, paddles: number, waves: number) => {
    at(g, 0, -13.4, 0.05 * paddles, 1, () => {
      inked(g, blue, "M-4.6 9C-5 3 -4.4 1 0 .6C4.4 1 5 3 4.6 9Z", 0.8);
      at(g, 0, -4.4, 0.06 * paddles, 0.56, () => {
        for (const side of [-1, 1]) { line(g, edge, 5, `M${side * 8.4} 0Q${side * 12} 5 ${side * 12.6} 11`); line(g, fair, 3.4, `M${side * 8.4} 0Q${side * 12} 5 ${side * 12.6} 11`); line(g, red, 3.6, `M${side * 12.2} 8.6l${side * 0.2} 1.2`); }
        head(g, small, fair, { turn: -0.55, open: blinks(t, 2.4), smile: 1.4 });
        fill(g, fair, "M-8.8 -1.6C-10.4 -12.4 10.4 -12.4 8.8 -1.6Q6 -7 .4 -7Q-5.6 -7 -8.8 -1.6Z");
      });
    });
    const armTo = (from: Place, to: Place, out: Place) => { const [x, y] = elbow(from, to, SMALL_ARM, out); limb(g, blue, 1.9, `M${from[0]} ${from[1]}L${x} ${y}L${to[0]} ${to[1]}`); };
    const up: Place = [-7 - 1.2 * waves * Math.sin(t * 9), -9.6 - 7 * waves];
    armTo([-3.4, -11.4], up, [-0.2, 1]);
    oval(g, small.skin, up[0], up[1], 1.6);
    const wide = "M-9 -7.4H9L7.2 .8Q0 2.6 -7.2 .8Z";
    inked(g, wood, wide, 0.8);
    inside(g, wide, () => { line(g, soft, 0.6, "M-4.6 -8L-3.8 2M0 -8V3M4.6 -8L3.8 2"); line(g, woodDark, 1.4, "M-9 -4.6Q0 -3.4 9 -4.6"); });
    // The spoon.
    const hand: Place = [6.6 + 1.2 * paddles, -11 + 0.8 * paddles];
    const end: Place = [11.4 - 3 * paddles, 0.4];
    limb(g, stick, 0.9, `M${hand[0] - 1} ${hand[1] - 3}L${end[0]} ${end[1]}`);
    armTo([3.4, -11.4], hand, [0.4, 1]);
    oval(g, small.skin, hand[0], hand[1], 1.6);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, HILL);
          // Whole trees, to see how large he is.
          for (const [x, y, high] of [[142, -61, 5], [148, -62, 7], [155, -63, 5.6], [202, -65, 6], [209, -65, 7.6], [216, -65, 5.6]] as const) fill(g, near, `M${x - 0.34 * high} ${y}L${x} ${y - high}L${x + 0.34 * high} ${y}Z`);
        });
        // The meadow comes down from the hills to us.
        const down = g.createLinearGradient(0, -62, 0, 0);
        for (const [share, much] of [[0, 0.3], [0.5, 0.44], [1, light ? 0.62 : 0.7]] as const) down.addColorStop(share, `rgba(${meadow},${much})`);
        const across = "M-330 1V-18Q-240 -33 -130 -42Q-40 -50 60 -53Q150 -58 230 -58V1Z";
        g.save();
        fill(g, down, across);
        g.globalCompositeOperation = "destination-in";
        const ends = g.createLinearGradient(-330, 0, 230, 0);
        for (const [share, much] of [[0, 0], [0.24, 1], [0.86, 1], [1, 0.2]] as const) ends.addColorStop(share, `rgba(0,0,0,${much})`);
        fill(g, ends, "M-480 1V-130H230V1Z");
        g.restore();
        for (const step of [...STEPS].reverse()) {
          const s = step[2];
          for (const [i, path] of [closed(SOLE.map((p) => lies(step, p))), ...TOES.map((t) => toe(step, t))].entries()) {
            // The small toes would be all shore and no water.
            line(g, shore, (i > 1 ? 1.5 : 2.6) * s + 0.4, path);
            fill(g, water, path);
            line(g, edge, 0.4 + (i > 1 ? 0.2 : 0.4) * s, path);
          }
        }
        // The edge of the largest one is trodden deep: a line of shade under its far bank.
        const sole = closed(SOLE.map((p) => lies(STEPS[0], p)));
        inside(g, sole, () => at(g, 0.6, 2.6, 0, 1, () => line(g, ink(0.3, 0.3, inks.line), 1, sole)));
        for (const [x, y, wide, seed] of [[-14, -8, 14, 3], [-32, 0.4, 22, 8], [116, -1, 16, 5], [168, 0.4, 20, 12], [204, -24, 12, 6], [92, -45, 8, 9]] as const) grass(g, x, y, wide, seed);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // There he goes, behind the last hill: one step takes him ten seconds.
          // He puts his weight on each foot for a while, and the next one comes past quickly.
          const step = (t / 20) * TAU - 0.38 * Math.sin((t / 10) * TAU);
          at(g, 178, -76.4 + 0.9 * Math.abs(Math.cos(step)), 0.05, 0.54, () => {
            for (const late of [0, TAU / 2]) {
              const [far, lifted] = [Math.cos(step + late), Math.max(0, -Math.sin(step + late))];
              const [hip, foot]: readonly Place[] = [[0, -3], [17 * far + 2, 21 - 8 * lifted]];
              const [kneeX, kneeY] = elbow(hip, foot, 15.4, [1, 0]);
              line(g, near, 7.8, `M${hip}L${kneeX} ${kneeY}L${foot}`);
              // An arm goes with the leg of the other side.
              const [shoulder, hand]: readonly Place[] = [[1, -28], [-15 * far + 2, -9 - 3 * Math.abs(far)]];
              const [bentX, bentY] = elbow(shoulder, hand, 11.4, [-1, 0.4]);
              line(g, near, 5.8, `M${shoulder}L${bentX} ${bentY}L${hand}`);
              oval(g, near, hand[0] + 1, hand[1] + 1, 3.6);
            }
            fill(g, near, "M-6 0C-9 -10 -10 -28 -3 -33.6Q3 -36.4 8 -31.6C11.4 -25 8 -10 6.4 0Q0 2 -6 0Z");
            oval(g, near, 5.4, -38.6, 5.8, 6.2);
            fill(g, near, "M10 -41.4Q13.6 -39.6 12.8 -37.4L10 -36.6ZM1 -37Q-1.4 -34 -.6 -31H6L8 -34Z");
          });
          g.save();
          g.globalCompositeOperation = "destination-out";
          fill(g, "#000", HILL);
          g.restore();
        });
        const sole = closed(SOLE.map((p) => lies(STEPS[0], p)));
        // Three strokes to one side, and three back. Rings go out from the boat.
        const along = ROWS * Math.sin((t / 20) * TAU - 0.5);
        const rings = (x: number, y: number, wide: number, much: number) => {
          for (const late of [0, 1, 2]) {
            const k = (t / 4 + late / 3) % 1;
            g.globalAlpha = much * (1 - k) * Math.min(1, k / 0.12) * (light ? 0.8 : 0.5);
            g.strokeStyle = glint;
            g.lineWidth = 0.8;
            g.beginPath();
            g.ellipse(x, y, wide * (0.9 + 0.5 * k), wide * (0.12 + 0.16 * k), 0, 0, TAU);
            g.stroke();
          }
          g.globalAlpha = 1;
        };
        // The foot lies aslant on the meadow, and so does the way over it.
        const boatY = BOAT.y - 0.185 * along;
        inside(g, sole, () => rings(BOAT.x + along, boatY + 1, 28, 1));
        // The two who have nothing to do wave at each other: first the small one, and then the one in the boat.
        const [wavesFirst, wavesBack] = [momentOf(since, [5.4], 2.6), momentOf(since, [6.6], 2.6)];
        const [homeX, homeY] = lies(STEPS[1], [-8 + 9 * often(2), 2]);
        inside(g, closed(SOLE.map((p) => lies(STEPS[1], p))), () => rings(homeX, homeY + 1.4, 11, 1));
        at(g, homeX, homeY + 1.4 + 0.3 * often(20), 0.03 * often(17), FAR_ONE, () => tub(g, t, often(40) * (1 - wavesFirst), wavesFirst));
        at(g, BOAT.x + along, boatY + 0.3 * often(16, 1), 0.012 * often(13), NEAR_ONES, () => boat(g, along, t, wavesBack));
      },
    },
  };
};
