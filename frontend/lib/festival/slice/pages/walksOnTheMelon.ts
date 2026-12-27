import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { momentOf } from "../../small";
import { holidays } from "./holidays";

/** The melon: its middle, how large it is, and how many times a minute the brook turns it. */
const [X, Y, R, ROUNDS] = [120, -26, 30, 12];
const SPIN = (ROUNDS * TAU) / 60;
/** How many steps each foot makes in a second, and how far from the top it is put down: just so far that the rind has taken it back when it is lifted. */
const STEPS = 200 / 60;
const AHEAD = (0.62 * SPIN) / STEPS / 2;
/** The stalk goes round with it, and it is on top at this second and then once in every turn. */
const STALK = 1.5;
/** One of these times the bird looks at something else and does not hop: when the stalk takes its feet away, when it has slid far enough, and when it is on top again. */
const [FORGETS, FALLS, IS_BACK] = [11.4, 12.6, 13.9];
/** A stripe from the stalk to the other end, bent the more the further it is from the middle (0), with an edge like a flash. */
const stripeAt = (side: number) => {
  const edge = (way: 1 | -1) => Array.from({ length: 15 }, (_, i): Place => {
    const v = ((i / 14) * 2 - 1) * (Math.PI / 2);
    const thick = way * (0.6 + 2.8 * Math.cos(v) * (1 - 0.4 * Math.abs(side))) + (i % 2 ? 1.3 : -1.3) * Math.cos(v);
    return [(side * R + thick) * Math.cos(v), (R - 1) * Math.sin(v)];
  });
  return `M${[...edge(1), ...edge(-1).reverse()].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
};
const STRIPES = [-0.92, -0.62, -0.31, 0, 0.31, 0.62, 0.92].map(stripeAt).join("");

/** One topic: the watermelon lies in the brook to get cool, and the water turns it. A wagtail has sat down on it, and now it has to run all the time, and to hop when the stalk comes. */
export const walksOnTheMelon: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, tone, wash, rim, soft, inked, round, inside, white, pick, dark, pale, near, behind } = kit;
  const [rind, stripe, shine] = [wash([116, 176, 92], 0.92, 0.72), wash([46, 104, 66], 0.94, 0.8), light ? "rgba(255,255,255,.34)" : "rgba(220,230,255,.12)"];
  const [black, grey] = [pick("#3a3946", "#4a4a62"), pick("#a9b0bf", "#7f86a4")];
  const legs = pick("#4a4654", "#9698b4");
  const water = pick("#bfe3ef", "#2c3e66");
  const ripple = light ? "rgba(255,255,255,.95)" : tone(0.44, [150, 180, 230]);

  /** The bird, whose feet are at 0, 0 and which looks to the right. `tail` is how far up its tail is, `wings` how far they are open, `beat` where they are. */
  const wagtail = (g: Pen, { tail, wings, beat, nod, up }: Record<"tail" | "wings" | "beat" | "nod" | "up", number>) => {
    at(g, 0, -17, 0, 1, () => {
      at(g, -9, 0.6, 0.18 - 0.5 * tail, 1, () => { inked(g, black, "M2 -2.4L-26 -1.8Q-27.4 0 -26 1.6L2 2.6Z", 0.8); line(g, white, 1.1, "M-1 1.2L-25 .6"); });
      if (wings > 0.05) at(g, -1, -4, -0.5 - 0.9 * beat, 1, () => { g.scale(1, wings); inked(g, grey, "M5 2Q-2 -16 -17 -22Q-15 -10 -8 3Z", 0.8); });
      const body = "M-12 1Q-8 -7 2 -7.4Q9 -8 11 -3Q11 5 4 7.4Q-5 8 -12 1Z";
      inked(g, white, body, 0.9);
      inside(g, body, () => { fill(g, grey, "M-14 2Q-9 -1.6 -1 -1.4Q6 -2 9 -10H-14Z"); oval(g, black, 10, 1, 4.6, 4.4); });
      line(g, rim, 0.9, body);
      at(g, 9.4 + 1.5 * nod, -9.4 - 1.8 * up, -0.34 * up, 1, () => {
        inked(g, black, "M5.4 -.8L12.4 .6L5.4 2.2Z", 0.6);
        round(g, white, 0, 0, 6.2, 6, 0, 0.9);
        inside(g, "M-6.2 0A6.2 6 0 1 1 6.2 0A6.2 6 0 1 1 -6.2 0Z", () => { fill(g, black, "M-8 1Q-3.4 1 -2.4 -2Q-1 -5 3.4 -4.6L4 -9H-9Z"); oval(g, black, -1, 7.4, 6, 3); });
        g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, 0, 6.2, 6, 0, 0, TAU); g.stroke();
        oval(g, dark, 2.6, -0.6, 1.3, 1.4); oval(g, "#ffffff", 3, -1.1, 0.5);
      });
      // The wing lies along the back, or it is out.
      if (wings < 0.95) { g.globalAlpha = 1 - wings; inked(g, black, "M5 -3.6Q-2 -5.4 -15 1.6Q-6 4.6 2 2.4Q6 0 5 -3.6Z", 0.8); line(g, white, 0.9, "M1 -.8L-9 1.6M2 .8L-5 2.8"); g.globalAlpha = 1; }
      if (wings > 0.05) at(g, 1, -3, 0.24 - 1.2 * beat, 1, () => { g.scale(1, wings); inked(g, grey, "M6 2Q1 -17 -15 -26Q-15 -12 -7 3Z", 0.8); line(g, white, 1.2, "M0 -8L-12 -19M-2 -3L-12 -13"); });
    });
  };
  const stone = (g: Pen, x: number, y: number, rx: number, ry: number, much: number) => { round(g, wash(ink.stone, much, much * 0.7), x, y, rx, ry, -0.05, 0.9); line(g, light ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.12)", 1.4, `M${x - rx * 0.6} ${y - ry * 0.4}Q${x - rx * 0.3} ${y - ry * 0.76} ${x + rx * 0.1} ${y - ry * 0.74}`); };

  return {
    beside: {
      view: (g) => {
        behind(g, () => at(g, 34, 0, 0, 1, () => {
          // A wood on a hill, and rice fields with a path between them.
          fill(g, pale, "M-370 -14C-280 -24 -260 -56 -206 -58C-160 -60 -140 -30 -96 -22Q-20 -14 60 -20T230 -18V0H-330Z");
          for (const [x, y, r] of [[-244, -50, 11], [-228, -58, 13], [-208, -63, 13], [-188, -60, 12], [-172, -51, 11]] as const) oval(g, near, x, y, r, r * 0.94);
          fill(g, near, "M-370 -14Q-150 -20 0 -15T230 -14V0H-370Z");
          const gap = light ? "rgba(255,255,255,.7)" : "rgba(10,12,22,.6)";
          line(g, gap, 1.1, "M-330 -10.4H230M-330 -6H230M-280 -14L-300 0M-226 -15L-236 0M-96 -16L-86 0M-44 -15L-28 0M10 -14L30 0");
          line(g, gap, 3.4, "M-172 -17Q-160 -12 -168 -8T-150 0");
        }));
        // The brook.
        const flows = g.createLinearGradient(-110, 0, 230, 0);
        for (const [share, much] of [[0, 0], [0.4, 0.8], [1, 1]] as const) flows.addColorStop(share, light ? `rgba(191,227,239,${much})` : `rgba(44,62,102,${much})`);
        fill(g, flows, "M-110 -17H232V1H-110Z");
        line(g, light ? "rgba(120,178,200,.7)" : "rgba(130,160,214,.4)", 0.9, "M-20 -17H230");
        // Grass on the other bank.
        for (const [x, s] of [[-12, 1], [6, 0.8], [182, 0.9], [206, 1.1], [218, 0.8]] as const) for (const [dx, dy, bend] of [[-6, -13, -5], [-2, -20, -2], [2, -17, 3], [6, -12, 6]] as const) line(g, wash(ink.leaf, 0.86, 0.7), 1.9, `M${x + dx * 0.4 * s} -15Q${x + dx * s * 0.6} ${-15 + dy * 0.6 * s} ${x + (dx + bend) * s} ${-15 + dy * s}`);
        stone(g, 170, -14, 17, 9, 0.66);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          const x = -300 + 300 * (t / 60);
          g.globalAlpha = smooth((x + 300) / 40) * (1 - smooth((x + 60) / 50));
          fill(g, near, `M${x - 26} -78Q${x - 30} -87 ${x - 17} -88Q${x - 12} -98 ${x} -95Q${x + 10} -101 ${x + 16} -91Q${x + 30} -91 ${x + 27} -78Z`);
          g.globalAlpha = 1;
        });
        // Vegetables that are also there to get cool, in a basket on a string.
        at(g, 38 + 0.8 * often(12), -9 + 0.7 * often(15), 0.03 * often(12), 1, () => {
          line(g, wash(ink.wood), 1, "M-14 -6Q-26 -16 -31 -15");
          for (const [x, colour] of [[-6, ink.red], [3.4, ink.red], [11, ink.yellow]] as const) { round(g, wash(colour), x, -11.4, 5.4, 5, 0, 0.9); line(g, wash(ink.leaf, 1), 1.2, `M${x - 1.8} -16.4L${x} -15.4L${x + 1.8} -16.4`); }
          inked(g, wash(ink.wood, 0.7, 0.6), "M-15 -10H17L13 6H-11Z", 0.9);
          line(g, soft, 0.7, "M-14 -6H16M-13 -2H15M-8 -10L-6 6M1 -10V6M10 -10L8 6");
        });

        // It turns to the left on top, and whoever stands there has to go to the right.
        const turn = SPIN * (STALK - t);
        const middle = X + 1.8 * often(9);
        const circle = `M${middle - R} ${Y}A${R} ${R * 0.97} 0 1 1 ${middle + R} ${Y}A${R} ${R * 0.97} 0 1 1 ${middle - R} ${Y}Z`;
        const shell = new Path2D(circle);
        at(g, middle, Y, turn, 1, () => {
          // The stalk, and one leaf that is still on it.
          inked(g, wash(ink.leaf, 0.86, 0.7), `M2 ${-R - 4}Q5 ${-R - 11} 10 ${-R - 8}Q12 ${-R - 11} 15 ${-R - 8}Q19 ${-R - 7} 17 ${-R - 3}Q18 ${-R + 1} 13 ${-R}Q9 ${-R + 1} 2 ${-R - 4}Z`, 0.8);
          line(g, rim, 4.2, `M0 ${-R + 2}Q-1 ${-R - 3} 1.4 ${-R - 4}T3 ${-R - 7}`);
          line(g, wash([92, 138, 70], 0.94, 0.8), 2.4, `M0 ${-R + 2}Q-1 ${-R - 3} 1.4 ${-R - 4}T3 ${-R - 7}`);
        });
        g.fillStyle = rind; g.fill(shell);
        inside(g, circle, () => {
          at(g, middle, Y, turn, 1, () => { fill(g, stripe, STRIPES); oval(g, wash([150, 200, 120], 0.94, 0.72), 0, -R + 1, 7, 3); });
          oval(g, shine, middle - 9, Y - 19, 12, 5.4, -0.4);
        });
        g.strokeStyle = rim; g.lineWidth = 1; g.stroke(shell);
        // What is under the water is paler.
        g.globalAlpha = 0.72; fill(g, water, `M${middle - 28} -12.6Q${middle - 15} -14.6 ${middle} -13T${middle + 28} -12.6L${middle + 20} 1H${middle - 20}Z`); g.globalAlpha = 1;
        stone(g, 87, -5, 15, 7.4, 0.7);
        stone(g, 147, -3.4, 12, 6, 0.8);
        for (const [wx, wy, long, late] of [[-60, -9, 16, 0.1], [-6, -4, 14, 0.5], [60, -3, 12, 0.8], [104, -9, 10, 0.3], [118, -3, 12, 0.66], [186, -3, 15, 0.2], [200, -10, 10, 0.9]] as const) {
          const on = ((t / 60) * 14 + late) % 1;
          g.globalAlpha = Math.sin(on * Math.PI);
          line(g, ripple, 1.2, `M${wx - 12 + 26 * on} ${wy}q${long / 4} -1.4 ${long / 2} 0t${long / 2} 0`);
          g.globalAlpha = 1;
        }

        // A dragonfly comes and stops in the air.
        const comes = smooth((s - 8.6) / 2) - smooth((s - 14.6) / 2.4);
        if (comes > 0) {
          const [fx, fy] = [170 + 62 * (1 - comes) + 2 * Math.sin(s * 2.3), -88 + 1.8 * Math.sin(s * 3.1) - 8 * (1 - comes)];
          at(g, fx, fy, -0.12, 1.24, () => {
            const beat = 0.12 * Math.sin(s * 40);
            line(g, rim, 3, "M0 0L18 1.6"); line(g, wash(ink.red), 1.8, "M0 0L18 1.6");
            for (const [wx, wt] of [[5.4, 0.62], [1.4, 0.16]] as const) for (const side of [-1, 1]) at(g, wx, 0, side * (wt + beat), 1, () => { g.scale(1, side); inked(g, light ? "rgba(206,228,240,.86)" : "rgba(170,186,226,.5)", "M-1 0Q-3.4 -10 -1.4 -15.4Q1.6 -17 2.6 -12Q3.2 -6 1.2 0Z", 0.6); });
            round(g, wash(ink.red), 1.6, 0, 3.4, 2.1, 0, 0.8);
            round(g, wash([180, 60, 60]), -2.6, 0, 2.3, 2.5, 0, 0.8);
          });
        }

        // It runs, looks, does not see the stalk, goes down with the side of the melon, and flies up again.
        const slides = s < FORGETS || s > IS_BACK ? 0 : s < FALLS ? -SPIN * (s - FORGETS) : -SPIN * (FALLS - FORGETS) * (1 - smooth((s - FALLS) / (IS_BACK - FALLS)));
        const flies = smooth((s - FALLS + 0.5) / 0.4) * (1 - smooth((s - IS_BACK + 0.1) / 0.4));
        const comesBy = (s - STALK + 0.36) % (60 / ROUNDS);
        const hops = comesBy > 0 && comesBy < 0.84 && Math.abs(s - FORGETS) > 1.5 ? Math.sin((comesBy / 0.84) * Math.PI) : 0;
        const lift = 17 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - FALLS) / (IS_BACK - FALLS)))) + 14 * hops;
        const looksUp = momentOf(s, [9.8], 2.2, 0.4);
        const walks = 1 - smooth((s - FORGETS + 0.2) / 0.3) + smooth((s - IS_BACK - 0.1) / 0.3) - 0.8 * smooth(hops * 3);
        const wobble = 0.05 * often(9) + 0.07 * momentOf(s, [IS_BACK + 0.2], 0.5, 0.2);
        const angle = slides + wobble;
        const foot = (late: number): Place => {
          // On the rind it goes back with it, then it is lifted and put down in front.
          const step = (((t * STEPS + late) % 1) + 1) % 1;
          const [ahead, high] = step < 0.62 ? [AHEAD - (2 * AHEAD * step) / 0.62, 0] : [-AHEAD + 2 * AHEAD * smooth((step - 0.62) / 0.38), 6 * Math.sin((Math.PI * (step - 0.62)) / 0.38)];
          const a = angle + 0.02 + ahead * walks + (late ? 0.05 : -0.05) * (1 - walks);
          return [middle + Math.sin(a) * (R + high * walks + lift), Y - Math.cos(a) * (R + high * walks + lift)];
        };
        const [bx, by] = [middle + Math.sin(angle) * (R + lift), Y - Math.cos(angle) * (R + lift) + 0.8 * Math.abs(Math.sin(t * STEPS * Math.PI)) * walks];
        const lean = angle * 0.86;
        const hip = (dx: number): Place => [bx + dx * Math.cos(lean) + 11 * Math.sin(lean), by + dx * Math.sin(lean) - 11 * Math.cos(lean)];
        for (const [late, dx] of [[0.5, -1.4], [0, 1]] as const) {
          const [fx, fy] = foot(late);
          const [hx, hy] = hip(dx);
          line(g, legs, 1.6, `M${hx} ${hy}L${(hx + fx) / 2 - 1.6} ${(hy + fy) / 2 - 0.6}L${fx} ${fy}M${fx - 1.4} ${fy + 0.3}L${fx + 3.4} ${fy + 0.2}`);
        }
        at(g, bx, by, lean, 1, () => wagtail(g, { tail: 0.34 + 0.34 * Math.sin(t * TAU * 1.7) * walks + 0.5 * flies, wings: Math.max(flies, 0.7 * hops, 0.3 * momentOf(s, [IS_BACK + 0.2], 0.8, 0.3)), beat: flies > 0 ? Math.sin(s * 34) : -0.2 + 0.6 * hops, nod: Math.sin((t * STEPS) * TAU) * walks, up: looksUp }));
      },
    },
  };
};
