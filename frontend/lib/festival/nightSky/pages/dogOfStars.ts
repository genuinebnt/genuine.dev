import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { quietNight } from "./quietNight";
import type { Point } from "./starFigures";

const [SOMEBODY, DOG] = [-10, 36];
/** How long each half of an arm is. */
const ARM = 9.4;
/** The dog up there sits as the one down here does, and looks the same way: from its nose over its one ear and down its back, up its tail and back again, along its paws, and up its chest to its nose. 0 is a corner without a star. */
const UP_THERE: readonly Point[] = (
  [
    [70, -54, 2.4], [51, -62, 0], [43, -66, 1.5], [35, -77, 2], [28, -61, 1.7], [22, -46, 0], [10, -30, 1.4], [2, -11, 2.1], [-8, -14, 0], [-15, -32, 1.9], [-8, -14, 0], [2, -11, 0],
    [7, 0, 0], [30, 0, 1.7], [22, -16, 0], [37, -20, 1.5], [41, 0, 0], [53, 0, 2], [51, -28, 1.8], [44, -42, 0], [66, -46, 1.4], [70, -54, 0],
  ] as const
).map(([x, y, size]) => [114 + x, -11 + y, size]);
const EYE: Point = [160, -68, 1.4];
/** The line starts at the nose and arrives there again; then it is a dog. After a while it is gone, and there are only stars. */
const [STARTS, IS_DOG, FADES, GONE] = [36, 47, 26, 30] as const;

/** Graph: the line goes from star to star, and it becomes the dog that sits beside the one who points. */
export const dogOfStars: MakeOwnPage = (look) => {
  const { light, ink, ground, star, joined, others, lamp, glass, burns, shed, pale, near, hint, behind, dark, wood, woodDark } = quietNight(look);
  const { skinOf, hairOf, warmEdge, face } = faces(look, { ink, dark, lamp });
  const own = skinOf("brown");
  const hair = hairOf([64, 50, 54]);
  const [jumper, jumperDark, jeans] = [ink(0.94, 0.7, [226, 98, 62]), ink(0.94, 0.56, [178, 64, 44]), ink(0.84, 0.5, [84, 104, 152])];
  const [brick, brickDark] = [ink(0.56, 0.4, [168, 120, 110]), ink(0.7, 0.44, [142, 98, 94])];
  const [fur, furDark, patch] = [ink(0.94, 0.78, light ? [246, 238, 226] : [214, 206, 200]), ink(0.72, 0.56, [178, 162, 152]), ink(0.9, 0.62, [146, 96, 70])];
  const drawLine = joined(UP_THERE);

  /** Somebody sits on a low wall on the roof, 50 high, and points up there. */
  const somebody = (g: Pen, hand: Place, turn: number, open: number, glad: number, swings: number) => {
    fill(g, brick, "M-13 0V-10H8V0Z");
    fill(g, brickDark, "M-15 -12.6H9V-9.6H-15Z");
    for (const [x, late] of [[2, 1], [6, 0]] as const) {
      const swing = 1.4 * Math.sin(swings + late);
      line(g, jeans, 5.6, `M${x - 5} -13.6L${x + 7} -13.4Q${x + 9} -10 ${x + 8.6 + swing} -3`);
      fill(g, ink(0.92, 0.6, [240, 240, 244]), `M${x + 5.8 + swing} -3.4H${x + 11.4 + swing}Q${x + 15.6 + swing} -2.4 ${x + 15.2 + swing} 1H${x + 5.8 + swing}Z`);
    }
    line(g, jumperDark, 5, "M-6 -27Q-12.4 -22 -12 -14.4");
    oval(g, own.shade, -12.2, -12.6, 2.6, 2);
    fill(g, jumper, "M-9 -11C-10.6 -19 -10 -26.6 -5.8 -29.4Q0 -31.4 5.4 -29.4C9.2 -26 9 -18 7.6 -11Q0 -9.4 -9 -11Z");
    at(g, 0.4, -38.6, -0.1, 1, () => {
      oval(g, hair, -turn * 2, -1.8, 10, 9.8);
      face(g, own, hair, { turn, down: -1.1 + 1.6 * (1 - Math.max(0, turn)) * 0.4, open, r: 1.6, lift: 0.5 + 0.6 * glad, smile: 1 + 0.8 * glad });
      at(g, -turn * 1.7, 0, 0, 1, () => fill(g, hair, "M-9.2 1.4C-10.8 -8 -6 -11.6 0 -11.4C6.6 -11.4 10.6 -7.6 9.4 -2.4Q4.4 -4 1.6 -7.4Q-2 -3.4 -7.4 -3.4Z"));
      warmEdge(g, -1, 10, 9.8, -1.8);
    });
    const bends = elbow([3.4, -26.6], hand, ARM, [0.1, 1]);
    for (const [colour, wide] of [[jumperDark, 6], [jumper, 5]] as const) line(g, colour, wide, `M3.4 -26.6L${bends}L${mix(bends, hand, 0.84)}`);
    oval(g, own.skin, hand[0], hand[1], 2.8, 2.6);
    line(g, own.skin, 1.9, `M${hand[0]} ${hand[1]}l4.8 -4`);
  };
  /** A dog of no breed, 40 high, that sits as the one up there does. `up` is how far it looks up to it. */
  const dog = (g: Pen, up: number, wags: number, tilts: number, open: number) => {
    line(g, fur, 3.4, `M-13 -4Q-19 -5 ${-22 + 0.4 * wags} ${-11 + wags}`);
    fill(g, fur, "M7.4 -23C9.4 -17 7.4 -12 6 -8V1H-12C-17.6 .6 -17 -7 -13 -12.4C-9 -17.4 -6.4 -20 -5.4 -27Z");
    fill(g, patch, "M-6.6 -20C-9 -17 -14.6 -12 -15.4 -5.6Q-7 -6 -3.4 -12.6Q-3 -17.4 -6.6 -20Z");
    line(g, furDark, 0.8, "M-3.4 .4Q-2 -7 -8.4 -8.6M2.4 .4V-9");
    for (const x of [6.6, -2.4]) oval(g, fur, x, -0.7, 3.2, 1.8);
    line(g, ink(0.96, 0.7, [214, 66, 58]), 2.2, "M-5.2 -22.4Q1 -19.4 7.4 -21.8");
    at(g, 1.6, -28.6, tilts - 0.42 * up, 1, () => {
      fill(g, furDark, "M-1.4 -5L1.6 -13.4L4.4 -4.6Z");
      oval(g, fur, 0, 0, 7.6, 6.9);
      fill(g, fur, "M2 -5Q9 -4.6 13.4 -2Q15 .6 12.8 2.4Q8 5 1 5.6Z");
      fill(g, patch, "M-6.4 -2.4Q-6.6 -10 -5 -15L1.8 -6.4Q-1 -1 -6.4 -2.4Z");
      line(g, dark, 0.7, "M12.8 2.4Q9 4 6.4 2.8");
      oval(g, dark, 13.6, -1.4, 1.9, 1.6);
      eyes(g, [[5, -2.4]], 1.5, open, dark);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, wide, high, roof] of [[-300, 60, 26, 14], [-232, 46, 40, 0], [-178, 58, 24, 18], [-112, 44, 32, 0], [66, 50, 14, 10], [128, 40, 18, 0], [176, 60, 12, 14]] as const) {
            fill(g, pale, `M${x} 0V${-high}${roof ? `L${x + wide / 2} ${-high - roof}` : ""}L${x + wide} ${-high}V0Z`);
            fill(g, near, `M${x + wide * 0.7} ${-high - (roof ? roof * 0.3 : 0)}v-8h6v${8 + (roof ? 4 : 0)}Z`);
          }
          // Aerials, each turned a little differently.
          for (const [x, y, high, lean] of [[-206, -40, 26, 0.03], [-150, -42, 20, -0.05], [-98, -32, 30, 0.02]] as const) at(g, x, y, lean, 1, () => line(g, near, 1.1, `M0 0V${-high}M-9 ${-high + 2}H9M-7 ${-high + 7}H7M-5 ${-high + 12}H5M-9 ${-high}v4M9 ${-high}v4M-7 ${-high + 5.6}v3M7 ${-high + 5.6}v3`));
          for (const [x, y] of [[-218, -28], [-162, -16], [84, -9]] as const) fill(g, hint([255, 200, 120], burns ? 0.5 : 0.24), `M${x} ${y}h5v6.4h-5Z`);
        });
        ground(g, light ? [176, 150, 146] : [98, 84, 96]);
        // The hatch through which one comes up here, its lid thrown back, the light of the stairs in it, and the top of a ladder.
        shed(g, -50, -12, 40, 0.34);
        at(g, -66, -9, -1.96, 1, () => { fill(g, wood, "M0 -1.6H27V1.6H0Z"); line(g, woodDark, 0.8, "M1 1.6H27"); });
        fill(g, glass("#efe3cd", "#ffdf9e"), "M-63 -9V-12.6H-37V-9Z");
        line(g, woodDark, 2, "M-55.4 -8L-51.4 -31M-45.4 -8L-41.4 -31");
        line(g, wood, 1.8, "M-54.4 -14H-44.6M-53.2 -20.6H-43.4M-52.2 -27H-42.4");
        fill(g, ink(0.6, 0.42, [148, 140, 156]), "M-67 0V-10H-33V0Z");
        line(g, ink(0.7, 0.5, [122, 114, 134]), 1.4, "M-67.6 -10H-32.4");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const to = t < GONE ? 1 : Math.max(0, (t - STARTS) / (IS_DOG - STARTS));
        const there = t < GONE ? 1 - smooth((t - FADES) / (GONE - FADES)) : 1;
        const isDone = t < FADES || t > IS_DOG + 0.3;
        others(g, [[-120, -78], [-40, -84], [20, -84], [66, -62], [206, -78], [198, -34], [76, -83]], t);
        g.save();
        g.globalAlpha = there;
        if (to > 0 && there > 0) drawLine(g, 0, Math.min(1, to));
        g.restore();
        const count = UP_THERE.filter(([, , size]) => size).length;
        let nth = 0;
        for (const point of [...UP_THERE, EYE]) {
          if (!point[2]) continue;
          const reached = point === EYE ? smooth((to - 0.97) / 0.03) : smooth((to * (count - 1) - nth++ + 0.1) * 5);
          star(g, light ? [point[0], point[1], point[2], "gold"] : point, 0.3 + 0.7 * Math.min(reached, there), t);
        }
        // The hand goes along with the line.
        const points = UP_THERE;
        const step = Math.min(0.999, to) * (points.length - 1);
        const [a, b] = [points[Math.floor(step)], points[Math.floor(step) + 1]];
        const [lx, ly] = t < STARTS || to >= 1 ? [points[0][0], points[0][1]] : mix([a[0], a[1]], [b[0], b[1]], step % 1);
        const angle = Math.atan2(ly + 26, lx - SOMEBODY);
        const tired = momentOf(t, [GONE], STARTS - GONE - 2, 1);
        const hand = mix([3.4 + 18.4 * Math.cos(angle), -26.6 + 18.4 * Math.sin(angle)], [16, -16], tired);
        const glad = momentOf(t, [IS_DOG], 4, 0.4);
        // The dog has seen it too.
        const sees = Math.max(momentOf(t, [IS_DOG + 0.6], 8, 0.5), momentOf((t + 2) % 60, [0.6], 4.4, 0.6), momentOf(t, [12], 8, 0.5));
        at(g, SOMEBODY, 0, 0, 1, () => somebody(g, hand, 1 - 0.3 * tired, blinks(t, 9), glad, (t / 60) * TAU * 17));
        at(g, DOG, 0, 0, 1, () => dog(g, sees, 2.4 * often(isDone ? 160 : 60) * (0.4 + 0.6 * glad), 0.12 * momentOf(t, [6, 22, 40], 4, 0.5) - 0.06 * sees, blinks(t, 14)));
      },
    },
  };
};
