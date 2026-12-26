import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietQuay } from "./quietQuay";

/** The two lamps the chain hangs between, and how it hangs: how high at the posts, how far through, and how far its loose end comes down. */
const [LEFT, RIGHT] = [-62, 78];
const HANGS = { y: -47, sag: 23, out: 9, end: 31 };
const RING = { long: 6.3, step: 8.7 };
/** The chain between the lamps is about so long, and its loose end comes after it. */
const BETWEEN = (RIGHT - LEFT) * 1.08;
const RINGS = Math.round((BETWEEN + HANGS.end) / RING.step);
const CAT = 113;
/** The seconds of a minute at which the cat taps, and how long the swing needs to the other lamp. */
const TAPS = [6, 26, 46];
const RUNS = 9;
/** How long each half of its foreleg is. */
const ARM = 7.7;

/** Graph: rings of paper, each joined to the next. The cat taps the last one, and the first one hears of it. */
export const paperChain: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { quay, litter, rose, gold, mint, blue, pick } = quietQuay(look);
  const inks = [rose, gold, mint, blue];
  const [ginger, stripe] = light ? ["#e0975a", "#c67638"] : ["#c08050", "#96592e"];
  const white = pick("#f9e8d5", "#dcd2c4");

  /** Where the chain is `s` along from its first ring, at rest. */
  const hang = (s: number) => {
    if (s < BETWEEN) return [LEFT + (RIGHT - LEFT) * (s / BETWEEN), HANGS.y + 4 * HANGS.sag * (s / BETWEEN) * (1 - s / BETWEEN)] as const;
    const down = (s - BETWEEN) / HANGS.end;
    return [RIGHT + HANGS.out * smooth(down * 1.6), HANGS.y + HANGS.end * down] as const;
  };
  const chain = (g: Pen, t: number) => {
    // The swing is a wave that starts at the loose end and gets smaller on its way.
    const swing = (s: number) => TAPS.reduce((sum, when) => {
      const way = (t - when - 0.2) / RUNS;
      if (way < 0 || way > 1.2) return sum;
      const from = RINGS * RING.step * (1 - way) - s;
      return sum + Math.exp(-((from / 17) ** 2)) * smooth(way * 14) * (9.5 - 5.5 * way) * smooth((1.2 - way) * 4);
    }, Math.sin((t / 60) * TAU * 13 - s * 0.03) * 1.3);
    const place = (s: number) => {
      const [x, y] = hang(s);
      const push = swing(s);
      const hangsLoose = smooth((s - BETWEEN) / HANGS.end + 0.2);
      return [x - push * hangsLoose, y - push * (1 - hangsLoose) * smooth(s / 24)] as const;
    };
    const rings = Array.from({ length: RINGS }, (_, i) => {
      const [a, b] = [place(i * RING.step), place((i + 1) * RING.step)];
      return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, turn: Math.atan2(b[1] - a[1], b[0] - a[0]), wide: i % 2 ? 2.3 : 4.5, ink: inks[i % 4] };
    });
    g.lineWidth = 2.4;
    g.lineCap = "butt";
    for (const isFront of [false, true]) for (const { x, y, turn, wide, ink } of rings) {
      g.strokeStyle = tone(light ? (isFront ? 0.86 : 0.52) : isFront ? 0.78 : 0.42, ink);
      g.beginPath();
      g.ellipse(x, y, RING.long, wide, turn, isFront ? 0 : Math.PI, isFront ? Math.PI : TAU);
      g.stroke();
    }
  };
  /** Sitting, 48 high, all but its tail, its face and the paw it taps with. */
  const cat = (g: Pen) => {
    fill(g, ginger, "M-9 1 C-13 -10 -11 -21 -6 -27 H6 C14 -21 18 -9 14 1 Z");
    fill(g, white, "M-8.6 -21 C-3 -27 3 -25 3.6 -18 C4 -11 0 -5 -3 1 H-9 C-12 -8 -11 -15 -8.6 -21 Z");
    line(g, stripe, 1.6, "M13.6 -14 Q10 -14.6 8.4 -12.4 M15 -8.6 Q11 -9.4 9.2 -7.4");
    fill(g, white, "M-10.6 1 C-11 -3 -3.4 -3 -3.2 1 Z M3 1 C3 -3.4 13 -3.4 13 1 Z");
  };
  const tail = (g: Pen, t: number) => {
    const [x, y] = [24 + Math.sin((t / 60) * TAU * 14) * 2.6, -17];
    line(g, ginger, 5, `M15.4 -3.6 C26 -1 ${x + 5} -8 ${x} ${y}`);
    line(g, white, 5, `M${x + 0.9} ${y + 2.4} L${x} ${y}`);
  };
  const face = (g: Pen, open: number) => at(g, -2, -35, -0.08, 1, () => {
    fill(g, ginger, "M-11.4 -4 L-11.8 -15.4 L-3 -9.6 Z M11.4 -4 L11.8 -15.4 L3 -9.6 Z");
    fill(g, pick("#f0b9a4", "#b98274"), "M-9.8 -7.6 L-10 -12 L-6 -9.4 Z M9.8 -7.6 L10 -12 L6 -9.4 Z");
    fill(g, ginger, "M-13 0 C-13 -7.4 -7 -10.4 0 -10.4 C7 -10.4 13 -7.4 13 0 C13 6.6 7 9.6 0 9.6 C-7 9.6 -13 6.6 -13 0 Z");
    line(g, stripe, 1.5, "M0 -9.6 V-6 M-3.6 -9.2 L-3 -6.6 M3.6 -9.2 L3 -6.6 M-12.4 1 L-10 .8 M12.4 1 L10 .8 M-11.6 4 L-9.6 3.2 M11.6 4 L9.6 3.2");
    fill(g, white, "M0 1.4 C-2 .6 -6.6 1.4 -6.6 5 C-6.6 8.4 -3 9.6 0 9.6 C3 9.6 6.6 8.4 6.6 5 C6.6 1.4 2 .6 0 1.4 Z");
    fill(g, pick("#d9786e", "#c0685f"), "M-1.7 1.6 H1.7 L0 3.6 Z");
    line(g, pick("#7a4a30", "#4a2e20"), 0.7, "M-2.6 5.2 Q-1.2 6.6 0 4.4 Q1.2 6.6 2.6 5.2");
    line(g, pick("rgba(120,90,70,.5)", "rgba(230,214,196,.5)"), 0.4, "M-7 4 L-15 2.6 M-7 5.4 L-14.6 6 M7 4 L15 2.6 M7 5.4 L14.6 6");
    eyes(g, [[-5.8, -1.6], [5, -1.6]], 2, open, "#1f1d22", light ? "#e6eeb4" : "#d8e29a");
  });

  return {
    beside: {
      view: (g) => {
        quay(g, [[LEFT, 1]], [], { lit: [RIGHT, 1], end: 2 });
        litter(g, 6, 70, 9);
        at(g, CAT, 0, 0, 1, () => cat(g));
      },
      moves: (g, t) => {
        chain(g, t);
        const taps = momentOf(t, TAPS.map((when) => when - 0.3), 0.35, 0.3);
        at(g, CAT, 0, 0, 1, () => {
          tail(g, t);
          const [x, y] = [-16 - 6 * taps, -16.6 - 5.4 * taps];
          line(g, ginger, 5, `M-7 -19L${elbow([-7, -19], [x, y], ARM, [0, 1])}L${x} ${y}`);
          line(g, white, 5.2, `M${x - 0.6} ${y - 0.3} l-1 -.8`);
          face(g, blinks(t, 15));
        });
      },
    },
  };
};
