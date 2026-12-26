import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { blinks, eyes, momentOf } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { streetLamp } from "../../streetLamp";
import { quietWood } from "./quietWood";

/** The heap: its middle, half its width and its height. */
const [HEAP, HALF, TALL] = [40, 58, 40];
/** Where the child's head comes up, seen from the middle of the heap. */
const HEAD = 12;
/** Seconds of the minute at which it comes up, and for how long. In between it giggles under there. */
const [UP, LONG] = [[3, 23, 43], 7] as const;
const GIGGLES = [15.4, 18.6, 35.2, 38.8, 55.6, 58.2];
const FROM = UP[0] + 1.1;

/** Discover: what is in there? A heap of leaves with two boots, a hand, and somebody who cannot keep quiet. */
export const intoTheLeaves: MakeOwnPage = (look) => {
  const { ground, leavesLie, shine, lamp, tree, maple, oak, leafInk, pick, ink, pale, near, behind } = quietWood(look);
  const { brown, eye } = skins(look);
  const parkLamp = streetLamp(look, lamp);
  const [curls, curlsDark] = [pick("#41322f", "#3a2d2c"), pick("#302423", "#292020")];
  const [boot, sole] = [pick("#e0b53f", "#c39d3c"), pick("#b98d2c", "#957528")];
  const sleeve = ink(0.86, 0.7, [86, 132, 134]);

  type Leaf = { x: number; y: number; turn: number; long: number; colour: string; isMaple: boolean };
  /** The leaves of a heap `half` wide to each side and `tall` high. */
  const heaped = (half: number, tall: number, count: number, seed: number): Leaf[] => {
    const q = seeded(seed);
    return Array.from({ length: count }, () => {
      const x = (q() + q() - 1) * half * 0.98;
      const top = tall * Math.cos((x / half) * (Math.PI / 2)) ** 0.9;
      return { x, y: -1.4 - q() ** 0.8 * top, turn: q() * TAU, long: 8 + q() * 3.4, colour: leafInk(q), isMaple: q() < 0.7 };
    }).sort((a, b) => a.y - b.y);
  };
  const lay = (g: Pen, leaves: readonly Leaf[]) => {
    for (const { x, y, turn, long, colour, isMaple } of leaves) if (isMaple) maple(g, x, y, turn, long, colour, 0.8); else oak(g, x, y, turn, long, colour);
  };
  const under = heaped(HALF, TALL, 110, 4);
  const over = [...heaped(HALF - 2, TALL - 8, 80, 9), ...heaped(HALF + 2, 7, 22, 5)];
  const q = seeded(21);
  const thrown = Array.from({ length: 8 }, (_, i) => ({ out: (i - 3.5) * 7 + q() * 4, high: 20 + q() * 13, spin: (q() - 0.5) * 5, colour: leafInk(q), long: 7.6 + q() * 2.4 }));

  const boots = (g: Pen, t: number) => {
    for (const [x, y, turn, shift] of [[-53, -16, -0.7, 0], [-36, -21, -0.26, 1.4]] as const) at(g, x, y, turn + 0.1 * Math.sin((t / 60) * TAU * 20 + shift), 1, () => {
      fill(g, sleeve, "M-3 20V-1H4V20Z");
      fill(g, boot, "M-4 8V-4.6Q-12.6 -5.6 -12.6 -11.4H4.4V8Z");
      fill(g, sole, "M-13.2 -11.2H4.8V-14H-10.6Q-13 -13.6 -13.2 -11.2Z");
    });
  };
  const hand = (g: Pen, t: number) =>
    at(g, 38, -8, 0.5 + 0.16 * Math.sin((t / 60) * TAU * 26), 1, () => {
      line(g, sleeve, 6, "M0 4V-14");
      line(g, brown.skin, 2, "M-2.4 -19L-4.4 -23.4M-.6 -20L-1 -25.6M1.4 -20L2.4 -25M2.6 -17.4L5.8 -20");
      oval(g, brown.skin, 0, -18, 3.3, 3.5);
    });
  /** Laughing, with half the wood in its hair. */
  const head = (g: Pen, laughs: number, open: number) => {
    line(g, sleeve, 13, "M0 24V15");
    for (const [x, y, r] of [[-8.6, -4, 5], [8.6, -4, 5], [-6, -9.6, 5.4], [6, -9.6, 5.4], [0, -11.4, 5.8], [-10, 1.6, 3.6], [10, 1.6, 3.6]]) oval(g, x > 5 ? curlsDark : curls, x, y, r);
    oval(g, brown.skin, 0, 0.6, 9.8, 10);
    for (const x of [-5, 0, 5]) oval(g, curls, x, -8, 3.6, 2.9);
    oval(g, brown.blush, -6, 3.6, 2.3, 1.8);
    oval(g, brown.blush, 6, 3.6, 2.3, 1.8);
    eyes(g, [[-3.8, -0.6], [3.8, -0.6]], 1.6, laughs > 0.5 ? 0 : open, eye);
    oval(g, brown.blush, 0, 2, 1.4, 1.1);
    const wide = 3.6 + 0.8 * laughs;
    fill(g, eye, `M${-wide} 4.2Q0 5.4 ${wide} 4.2Q${wide - 0.6} ${8 + laughs} 0 ${8.2 + laughs}Q${-wide + 0.6} ${8 + laughs} ${-wide} 4.2Z`);
    fill(g, pick("#ffffff", "#e6e0da"), `M${-wide + 0.6} 4.5Q0 5.5 ${wide - 0.6} 4.5L${wide - 1} 5.7Q0 6.6 ${-wide + 1} 5.7Z`);
    maple(g, -6.4, -13, -0.7, 9.4, thrown[0].colour, 0.9);
    oak(g, 7.4, -11, 0.9, 8.6, thrown[2].colour);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The avenue of the park, and a bench on which nobody sits today.
          for (const [x, high, wide] of [[-292, 44, 20], [-236, 56, 25], [-176, 50, 22], [-112, 60, 27], [-52, 46, 20], [214, 40, 18]] as const) {
            fill(g, pale, `M${x - wide} ${-high * 0.62}C${x - wide} ${-high * 1.06} ${x + wide} ${-high * 1.1} ${x + wide} ${-high * 0.58}C${x + wide} ${-high * 0.3} ${x - wide} ${-high * 0.3} ${x - wide} ${-high * 0.62}Z`);
            fill(g, near, `M${x - 2} 0L${x - 1.2} ${-high * 0.5}H${x + 1}L${x + 2} 0Z`);
          }
          line(g, near, 1.8, "M-158 -14H-130M-158 -10H-130M-160 -6H-128M-156 -6V0M-132 -6V0");
        });
        ground(g);
        tree(g, 1450, 176, 1, 74, 0, 0.5);
        leavesLie(g, -110, 210, 20);
        shine(g, 121, -48, 60, 0.6);
        at(g, 121, 0, 0, 1.12, () => parkLamp(g));
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        behind(g, () => {
          // A dog far away, which runs once along the whole avenue and has no time.
          const [x, gallops] = [240 - ((t + 24) % 60) * 9.6, (t / 60) * TAU * 130];
          at(g, x, -4 - 1.6 * Math.abs(Math.sin(gallops / 2)), 0.1 * Math.sin(gallops), 1, () => {
            fill(g, near, "M-9 -7Q-4 -9 7 -8Q9 -6 7 -3Q0 -4 -8 -2.6ZM-8 -5L-10 -12L-15 -11.4Q-17.4 -9 -14 -8Z");
            line(g, near, 1.8, `M-7 -4L${-8 - 4 * Math.sin(gallops)} 2M6 -5L${8 + 4 * Math.sin(gallops)} 2M7 -7Q12 -9 13 ${-12 + Math.sin(gallops)}`);
          });
        });
        const up = momentOf(t, UP, LONG, 0.7);
        const giggles = momentOf(t, GIGGLES, 1.2, 0.2);
        const laughs = momentOf(t, UP.map((at) => at + 0.3), 2.6, 0.3) + momentOf(t, UP.map((at) => at + 4.4), 1.2, 0.3);
        const shakes = Math.sin(t * TAU * 4) * 0.6 * giggles;
        const breath = Math.sin((t / 60) * TAU * 15);
        const since = Math.min(...UP.map((from) => (t - from + PICTURE_LOOP) % PICTURE_LOOP)) - 0.2;
        at(g, HEAP + shakes, 1, 0, 1, () => {
          g.scale(1 + 0.008 * breath, 1 + 0.028 * breath + 0.05 * giggles);
          lay(g, under);
          boots(g, t);
          hand(g, t);
          if (up > 0.01) at(g, HEAD, -16 - 30 * up - (laughs > 0.5 ? Math.abs(Math.sin(t * TAU * 1.5)) * 1.2 : 0), -0.1 + 0.05 * breath, 1, () => head(g, laughs, blinks(t, 9.2)));
          fill(g, ink(0.7, 0.44, [184, 116, 60]), "M-36 0C-32 -15 -20 -25 0 -26C20 -25 32 -15 36 0Z");
          lay(g, over);
        });
        // What it throws up when it comes out sinks back on the heap.
        if (since > 0 && since < 5) thrown.forEach(({ out, high, spin, colour, long }, i) => {
          const rises = 1 - Math.exp(-since * 4);
          const sinks = Math.max(0, since - 0.5) * (9 + (i % 3) * 2.4);
          const y = Math.min(-44 - high * rises + sinks, -24 + Math.abs(out) * 0.3);
          g.globalAlpha = 1 - smooth((since - 4) / 0.9);
          maple(g, HEAP + HEAD + out * rises * 1.3 + Math.sin(since * 2 + i) * 3 * rises, y, spin * rises + 0.5 * Math.sin(since * 2.2 + i), long, colour, 0.55 + 0.4 * Math.cos(since * 3 + i));
          g.globalAlpha = 1;
        });
      },
    },
  };
};
