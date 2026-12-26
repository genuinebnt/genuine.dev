import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { birchWood } from "./birchWood";

const HOLES = [-30, 24, 78];
/** Of every twenty seconds: out of which hole the head looks, and out of which one the tail. */
const VISITS = [[1, 2], [0, 1], [2, 1]] as const;
/** The seconds of a visit at which it goes, and at which it has come up from the next hole. A visit begins with everybody up. */
const [GOES, COMES] = [15, 18.6];
const RIM = -8;

/** Discover: three holes in the snow. The ermine looks out of one, and the end of its tail out of the next. By night its light is wherever it is. */
export const threeHoles: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, white, edge, shade, scarf, warm, pick } = birchWood(look);
  const fur = light ? "#fffefb" : tone(0.94, [236, 238, 244]);
  const under = light ? "#eaf0f7" : tone(0.72, [206, 214, 232]);
  const outline = light ? tone(0.62, [112, 142, 180]) : tone(0.5, [180, 194, 220]);
  const dark = pick("#2a2f3e", "#161a26");

  const heap = (g: Pen) => {
    const back = `M-29 1 C-25 ${RIM - 1} -19 ${RIM - 4} 0 ${RIM - 4} C19 ${RIM - 4} 25 ${RIM - 1} 29 1`;
    fill(g, white, `${back} Z`);
    fill(g, shade, `M4 1 C16 -1 20 -6 21 ${RIM - 1} C26 -5 28 -2 29 1 Z`);
    line(g, edge, 0.6, back);
    fill(g, pick("#7f9dc0", "#1b2536"), `M-15 ${RIM} a15 4.4 0 1 0 30 0 a15 4.4 0 1 0 -30 0`);
    line(g, edge, 0.6, `M-15 ${RIM} a15 4.4 0 1 0 30 0 a15 4.4 0 1 0 -30 0`);
  };
  /** The light it has with it down there, seen through the hole at `x`. */
  const shines = (g: Pen, x: number, much: number) => {
    if (light || much < 0.01) return;
    g.globalAlpha = much;
    fill(g, "#e9b46a", `M${x - 14.6} ${RIM} a14.6 4.1 0 1 0 29.2 0 a14.6 4.1 0 1 0 -29.2 0`);
    g.globalAlpha = 1;
    glow(g, x, RIM - 6, 50, warm, 0.42 * much);
  };
  /** What comes out of the hole at 0, 0: only what is over the front of its rim is drawn. */
  const outOf = (g: Pen, x: number, draw: () => void) => at(g, x, RIM, 0, 1, () => {
    g.clip(new Path2D("M-40 -90 H40 V0 H15 A15 4.4 0 0 1 -15 0 H-40 Z"));
    draw();
  });
  /** Its head on a long neck, 40 high, looking so far `aside`. `nods` is its breath. */
  const ermine = (g: Pen, aside: number, open: number, nods: number) => {
    const neck = "M-10 12 C-11 -4 -9 -14 -8 -24 H8 C9 -14 11 -4 10 12 Z";
    fill(g, fur, neck);
    fill(g, under, "M3 12 C5 -2 4.6 -14 3 -22 H8 C9 -14 11 -4 10 12 Z");
    line(g, outline, 0.7, neck);
    at(g, aside * 0.8, -26 + nods * 0.5, aside * 0.03 + nods * 0.02, 1, () => {
      const ears = "M-12 -8 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 M3.6 -8 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0";
      fill(g, fur, ears);
      line(g, outline, 0.7, ears);
      const pink = tone(light ? 0.5 : 0.6, light ? [226, 150, 146] : [214, 140, 138]);
      fill(g, pink, "M-10.2 -8.6 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 M5.8 -8.6 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0");
      const head = "M-12 1 C-12 -7 -6.6 -10 0 -10 C6.6 -10 12 -7 12 1 C12 7.6 6 10 0 10 C-6 10 -12 7.6 -12 1 Z";
      fill(g, fur, head);
      line(g, outline, 0.7, head);
      fill(g, fur, "M-5 -8 H5 V-4 H-5 Z");
      eyes(g, [[-5 + aside, -0.6], [5 + aside, -0.6]], 2.1, open, dark);
      fill(g, tone(light ? 0.8 : 0.76, scarf), `M${-2 + aside * 1.4} 2.4 h4 l-2 2.4 z`);
      line(g, dark, 0.7, `M${-2.6 + aside * 1.4} 6 q1.3 1.4 2.6 -.6 q1.3 2 2.6 .6`);
      line(g, outline, 0.45, `M${-6 + aside} 4.4 l-7.6 -1 M${-6 + aside} 5.8 l-7 1 M${6 + aside} 4.4 l7.6 -1 M${6 + aside} 5.8 l7 1`);
    });
  };
  const tail = (g: Pen, wave: number) => at(g, 0, 8, wave, 1, () => {
    const all = "M-4 4 C-5 -10 -4 -18 1 -26 C5.6 -18 5 -8 4 4 Z";
    fill(g, fur, all);
    line(g, outline, 0.7, all);
    fill(g, pick("#59637c", "#424a60"), "M-2.6 -17.6 C-2.4 -22 -.6 -27.6 3 -31 C5.4 -26 5 -21 3.6 -17 Q.4 -15.6 -2.6 -17.6 Z");
  });

  return {
    beside: {
      view: (g) => {
        wood(g, [], 2, [138, 160]);
        for (const x of HOLES) at(g, x, 0, 0, 1, () => heap(g));
      },
      moves: (g, t) => {
        const visit = Math.floor(t / 20);
        const second = t % 20;
        const isNext = second > (GOES + COMES) / 2;
        const [head, end] = VISITS[(visit + (isNext ? 1 : 0)) % 3];
        // Down the one hole, and after a moment up from the other: the tail follows last.
        const down = isNext ? 1 - smooth((second - COMES + 1.2) / 1.2) : smooth((second - GOES) / 0.9);
        const tailDown = isNext ? 1 - smooth((second - COMES + 0.6) / 1.2) : smooth((second - GOES - 0.5) / 0.9);
        // It looks to the other side first, and then round at its own tail, which stands quite still as long as it does.
        const behind = smooth((second - 7) / 0.7) * (1 - smooth((second - 10.6) / 0.6));
        const aside = Math.sign(end - head) * (3 * behind - 1.8 * smooth((second - 2.6) / 0.5) * (1 - smooth((second - 5.6) / 0.6)));
        const wags = 1 - smooth((second - 6.6) / 0.5) * (1 - smooth((second - 11.2) / 0.8));
        shines(g, HOLES[head], 1 - down);
        outOf(g, HOLES[end], () => at(g, 0, 36 * tailDown, 0, 1, () => tail(g, 0.16 * wags * Math.sin(t * (Math.PI / 5) * 2))));
        outOf(g, HOLES[head], () => at(g, 0, 52 * down, 0, 1, () => ermine(g, aside, blinks(t, 9.2), Math.sin((t / 60) * TAU * 13))));
      },
    },
  };
};
