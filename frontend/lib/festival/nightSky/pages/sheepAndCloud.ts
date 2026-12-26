import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { eyes, momentOf } from "../../small";
import { quietNight } from "./quietNight";

const HUT = 74;
/** Where the sheep lie, how large each is, and to which side it looks: two by themselves, and one with its lamb, which is the only one that wakes up. */
const [AWAY, BEHIND, MOTHER, LAMB] = [[-104, 0.7, 1], [130, 0.88, 1], [-8, 1.08, -1], [21, 0.56, -1]] as const;
/** Where one more lies that has no head, and where it goes when it has slept enough. */
const [LIES, HANGS] = [[-41, 0], [-66, -64]] as const;
/** Seconds at which it gets up, is up there, comes back, and lies down again. */
const [RISES, IS_UP, SINKS, IS_DOWN] = [16, 30, 42, 56];
/** So far it has gone at the beginning. */
const BEGINS = 23;

/** Status: the sheep lie round the hut like clouds that have come down. One of them is a cloud that has come down. */
export const sheepAndCloud: MakeOwnPage = (look) => {
  const { light, ink, ground, others, shine, glass, pick, pale, near, behind, smoke, dark, wood, woodDark } = quietNight(look);
  const [wool, woolDark, woolEdge] = [pick("#ffffff", "#c6cbe0"), pick("#e3e8f4", "#a2a9c6"), pick("#aebbd8", "#7e87ab")];
  const [head, headDark] = [ink(0.8, 0.5, [92, 82, 98]), ink(0.88, 0.42, [70, 62, 80])];

  /** A soft heap, 34 wide, that lies on the ground: wool, or a cloud. `flat` is how much it has spread out up there. */
  const heap = (g: Pen, breath: number, flat = 0) => {
    const high = 1 + 0.03 * breath - 0.24 * flat;
    const puffs = [[-12, -6, 5.8], [-6.6, -11, 6.6], [1.6, -13, 7.2], [9, -9.6, 6.4], [13, -5.4, 5.2], [0, -6, 8], [-5, -5, 5.6], [7, -5, 5.4]] as const;
    g.save();
    g.scale(1 + 0.24 * flat, high);
    for (const [x, y, r] of puffs) oval(g, woolEdge, x, y, r + 0.7);
    fill(g, woolEdge, "M-17 -4.6H17.6Q17.6 .6 13 .6H-12.6Q-17 .6 -17 -4.6Z");
    for (const [x, y, r] of puffs) oval(g, wool, x, y, r);
    fill(g, wool, "M-16.4 -4.6H17V-3.6Q16.6 0 13 0H-12.6Q-16.4 0 -16.4 -4.6Z");
    line(g, woolDark, 1.4, "M-10 -9Q-7 -13 -3 -10.4M1 -12Q5 -15 8.4 -11M-4 -4.4Q0 -7.4 4 -4.4M8 -5Q11 -7 13 -4.4");
    g.restore();
  };
  /** A sheep that lies: its head is on the ground before it, or it is up and looks at something. */
  const sheep = (g: Pen, breath: number, wakes: number, looks: number, flicks: number) => {
    heap(g, breath);
    at(g, 14 - 1.4 * wakes, -5.6 - 9.4 * wakes, 0.34 * (1 - wakes) - 0.5 * looks * wakes, 1, () => {
      line(g, headDark, 2.6, `M-2.6 -3Q-6.6 -3.6 ${-8 - flicks} ${-1.2 - 2 * flicks}`);
      fill(g, head, "M-4 -4.4C-2 -7.4 3 -7 6 -3.6C9 -.6 10 2.6 7.6 4C4 5.6 -3 4.6 -4.4 1Z");
      oval(g, wool, -2, -5, 3.4, 2.6);
      eyes(g, [[2.6, -1.4]], 1.2, wakes > 0.4 ? 1 : 0, wakes > 0.4 ? dark : pick("#e6dfe4", "#cfc6d4"));
      if (wakes > 0.4) oval(g, "#ffffff", 3, -1.9, 0.5);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-40L-296 -58L-268 -46L-222 -90L-196 -68L-178 -76L-120 -34L-84 -22L-20 -14H60L108 -30L152 -62L176 -48L206 -58L230 -48V0Z");
          fill(g, near, "M-222 -90L-234 -78.4L-226 -80L-220 -74L-214 -80L-206 -76.4ZM152 -62L142 -53.4L149 -55L154 -51L159 -55.4Z");
        });
        ground(g);
        shine(g, HUT - 8, -14, 52, 1);
        // The hut: stone below, wood above, and stones on its roof so that the wind leaves it there.
        at(g, HUT, 0, 0, 1, () => {
          fill(g, woodDark, "M10 -42V-56H17V-38Z");
          fill(g, ink(0.6, 0.42, [150, 152, 170]), "M-24 0V-11H24V0Z");
          for (const [x, y] of [[-18, -7.6], [-7, -3.6], [16, -7.4], [20, -2.8]] as const) line(g, ink(0.7, 0.36, [116, 120, 142]), 1, `M${x - 2.6} ${y}h5`);
          fill(g, wood, "M-22 -10V-29H22V-10ZM-22 -29L0 -46L22 -29Z");
          line(g, woodDark, 0.8, "M-22 -15.6H22M-22 -21.2H22M-22 -26.8H22M-13 -34H13");
          fill(g, woodDark, "M5 0V-19.6H16V0Z");
          line(g, wood, 0.8, "M8.6 -18V-1M12.4 -18V-1");
          line(g, ink(0.9, 0.52, [104, 84, 92]), 4.2, "M-29 -25.4L0 -47.6L29 -25.4");
          for (const [x, y] of [[-17, -37.6], [-7, -45], [21, -34.6]] as const) oval(g, ink(0.6, 0.46, [150, 152, 170]), x, y, 3, 1.9, x < 0 ? -0.65 : 0.65);
          fill(g, pick("#ffffff", "#8c8ca4"), "M-16 -23.6H-3V-11.6H-16Z");
          fill(g, light ? glass("#ffe2a0", "#ffdc98") : "#ffdc98", "M-14.6 -22.2H-4.4V-13H-14.6Z");
          line(g, pick("#ffffff", "#8c8ca4"), 1, "M-9.5 -22.6V-12.6M-15 -17.8H-4");
        });
      },
      moves: (g, t) => {
        const now = (t + BEGINS) % 60;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          smoke(g, HUT + 13.5, -57, t, 28);
          // One lies on a peak the whole time, and only turns over.
          at(g, 178 + 5 * often(1), -47, 0, 1, () => fill(g, near, "M-26 4Q-26 -2 -18 -2Q-14 -9 -5 -6.6Q2 -12 9 -6Q17 -8 19 -1.6Q27 -1 27 4Z"));
        });
        others(g, [[-150, -84], [-106, -72], [-24, -86], [10, -68], [44, -84], [112, -78], [140, -88], [200, -80]], t);
        const up = smooth((now - RISES) / (IS_UP - RISES)) - smooth((now - SINKS) / (IS_DOWN - SINKS));
        const [cx, cy] = mix(LIES, HANGS, up);
        const draw = ([x, size, side]: readonly [number, number, number], i: number, wakes = 0, looks = 0) => at(g, x, 0, 0, size, () => {
          g.scale(side, 1);
          sheep(g, often(13, i * 1.7), wakes, looks, momentOf(t % 20, [3 + i * 3.4], 0.3, 0.2));
        });
        [AWAY, BEHIND].forEach((one, i) => draw(one, i));
        at(g, cx + 5 * Math.sin(up * Math.PI), cy, 0.03 * often(4) * up, 1, () => heap(g, often(11, 2), up));
        // Its neighbour looks after it, and once more when it comes down.
        const wakes = Math.max(momentOf(now, [RISES + 1], IS_UP - RISES + 3, 0.6), momentOf(now, [SINKS + 5], IS_DOWN - SINKS - 2, 0.6));
        draw(MOTHER, 2, wakes, up);
        draw(LAMB, 3);
      },
    },
  };
};
