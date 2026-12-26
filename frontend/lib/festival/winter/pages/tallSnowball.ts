import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { birchWood } from "./birchWood";

const [OTTER, BALL] = [58, { x: 110, r: 31 }];
/** It has been rolled: one line from the middle round and round to the edge. */
const ROLLED = Array.from({ length: 91 }, (_, i) => {
  const [far, round] = [(i / 90) * BALL.r, (i / 90) * TAU * 3.25];
  return `${i ? "L" : "M"}${(far * Math.cos(round)).toFixed(1)} ${(far * Math.sin(round)).toFixed(1)}`;
}).join(" ");
/** How far it gives way, and how many times a minute. */
const [GIVES, TIMES] = [5, 5];

/** One series: a snowball began as large as a fist and has grown over the head of whoever pushes it. It gives way a little, and comes back. */
export const tallSnowball: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, lantern, white, edge, shade, pick } = birchWood(look);
  // Red with a white brim would be Father Christmas's, and he has gone home.
  const [cap, brim] = [pick("#4f86ba", "#5f92c4"), pick("#e8b75a", "#cfa253")];
  const [fur, dark, pale] = [pick("#8a6449", "#80624e"), pick("#5f4231", "#4a372e"), pick("#e9d3b8", "#cdb79e")];

  /** The ball round 0, 0. A leaf has got in between. */
  const ball = (g: Pen, turn: number) => {
    const { r } = BALL;
    const round = new Path2D(`M${-r} 0 a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`);
    g.fillStyle = white;
    g.fill(round);
    g.save();
    g.clip(round);
    fill(g, shade, `M${-r} 2 C${-r * 0.6} ${r * 0.7} ${r * 0.5} ${r * 0.8} ${r * 0.92} ${-r * 0.5} L${r * 1.2} ${r * 1.2} H${-r * 1.2} Z`);
    g.restore();
    at(g, 0, 0, turn, 1, () => {
      line(g, edge, 1, ROLLED);
      fill(g, tone(light ? 0.8 : 0.7, [206, 142, 66]), "M-17 -3 q3.6 -5.6 8 -2.6 q-2 5 -8 2.6 Z");
    });
    g.strokeStyle = edge;
    g.lineWidth = 0.8;
    g.stroke(round);
  };
  /** Standing up against it, its paws on the snow at 22, -29. 46 high without its hat. */
  const otter = (g: Pen, open: number, puffs: number) => {
    fill(g, fur, "M0 -9 C-12 -8 -20 -3 -28 .8 C-18 2 -8 1.4 2 1 Z");
    fill(g, fur, "M-9 1 C-12 -10 -9 -23 -2 -33 L11 -31 C13 -20 11 -8 6 1 Z");
    fill(g, pale, "M9.4 -30 C12.6 -20 10.6 -9 6.6 -3 C4 -10 4.6 -22 9.4 -30 Z");
    fill(g, dark, "M-12 1 C-12 -2.8 -2 -2.8 -1 1 Z M1 1 C1 -2.8 11 -2.8 12 1 Z");
    line(g, dark, 4.4, "M2 -22 Q10 -20 20 -24");
    line(g, fur, 5, "M3 -28 Q11 -26 20 -32");
    fill(g, dark, "M17.6 -32 a3 3.2 0 1 0 6 0 a3 3.2 0 1 0 -6 0");
    at(g, 6, -38, -0.06, 1, () => {
      fill(g, fur, "M-10 -1 C-10 -8.6 -4 -11 1 -11 C8 -11 13 -6 14.6 -1.4 C16 3 11 7.6 3 7.6 C-5 7.6 -10 5 -10 -1 Z");
      fill(g, pale, "M14.8 -.6 C15.6 4 10.6 7.6 3 7.6 C-2 7.6 -6 6.6 -8 4 C-2 5.4 3 3.8 5.4 .4 C8 -2.4 12.4 -2.4 14.8 -.6 Z");
      fill(g, dark, "M-7.4 -6 a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0 M11.6 -2.8 a2.5 1.9 0 1 0 5 0 a2.5 1.9 0 1 0 -5 0");
      eyes(g, [[5, -3.6]], 1.7, open, pick("#241a16", "#120d0c"));
      // It blows out its cheeks.
      fill(g, tone(light ? 0.7 : 0.6, light ? [222, 140, 122] : [206, 130, 116]), `M${2 - puffs} 2 a${2.6 + puffs * 0.8} ${2 + puffs * 0.8} 0 1 0 ${5.2 + puffs * 1.6} 0 a${2.6 + puffs * 0.8} ${2 + puffs * 0.8} 0 1 0 ${-5.2 - puffs * 1.6} 0`);
      line(g, dark, 0.8, "M11 4 q1.6 -1 2.8 .2");
      fill(g, cap, "M-10.4 -4.4 C-12 -15 4 -20 9.4 -8.6 C3 -9.6 -4 -8.4 -10.4 -4.4 Z");
      line(g, brim, 3.4, "M-10 -4.2 Q-1 -10.6 9.2 -8.2");
      fill(g, brim, "M-9.4 -16 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0");
    });
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[188, 82, 1]], 1);
        at(g, 19, 0, 0, 1, () => lantern(g));
      },
      moves: (g, t) => {
        const push = smooth(0.5 - 0.5 * Math.cos((t / 60) * TAU * TIMES));
        at(g, BALL.x + GIVES * push, 1 - BALL.r, 0, 1, () => ball(g, (GIVES * push) / BALL.r - 0.06));
        at(g, OTTER + GIVES * push * 0.5, 0, push * 0.055, 1, () => otter(g, blinks(t, 5) * (1 - 0.5 * push), push));
      },
    },
  };
};
