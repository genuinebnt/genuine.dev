import { kit } from "../kit";
import { TAU, seeded, type Look, type Pen, type Rgb } from "../look";
import { steam, type OnCards, type Standing } from "../standing";
import { autumnInks } from "./inks";
import type { litter } from "./litter";
import type { orchard } from "./orchard";
import type { wood } from "./wood";

const RUBBER: Rgb = [92, 124, 96];
const WOOL: Rgb = [214, 142, 66];
const COCOA: Rgb = [126, 84, 60];
const HUSK: Rgb = [156, 166, 86];
const CONKER: Rgb = [134, 66, 38];

type Drawn = { fallen: ReturnType<typeof litter>; trees: ReturnType<typeof wood>; site: ReturnType<typeof orchard> };

/**
 * What stands among the leaves on a card here and there: a squirrel with an acorn, mushrooms, a mug in its woollen cosy, a crate of apples, a
 * storm lantern, a pair of boots and a hedgehog. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { fallen: { maple, oak, lyingLeaf, acorn, mushroom }, trees: { hedgehog }, site: { squirrel, crate, oneApple, lantern } }: Drawn) {
  const { light, tone } = look;
  const { leaves, moss, lamp } = autumnInks(look);
  const { wash, form, draw, inside, disc, plate, at, lamp: lit } = kit(look, light ? [98, 72, 52] : [214, 190, 164]);
  const [rust, , red] = leaves;
  const cream = light ? "#fff8ec" : tone(0.84, [246, 230, 208]);
  /** Leaves blown against both sides of a thing that is `half` to each side. */
  const drift = (g: Pen, half: number, seed: number) => {
    const q = seeded(seed);
    for (const side of [-1, 1]) {
      lyingLeaf(g, side * (half + 3), 0, q, 9 + q() * 2);
      if (q() < 0.6) lyingLeaf(g, side * (half + 8), 0, q, 8.4);
    }
  };

  /** A squirrel, whose tail twitches. */
  const withAcorn: Standing = (g, x, on, since) => at(g, x - 3, 0, 0.94, () => squirrel(g, on * Math.sin(since * 7)));

  /** Three mushrooms in moss. They grow a little. */
  const mushrooms: Standing = (g, x, on) =>
    at(g, x, 0.6, 1, () => {
      const grown = 1 + on * 0.18;
      mushroom(g, 0, 0, 1.55 * grown, red, -0.05);
      mushroom(g, 11, 0, 1 * grown, rust, 0.1);
      mushroom(g, -10, 0, 0.8 * grown, red, -0.12);
      const q = seeded(12);
      g.strokeStyle = tone(light ? 0.6 : 0.5, moss);
      g.lineWidth = 0.6;
      for (let dx = -15; dx < 17; dx += 1.9) {
        g.beginPath();
        g.moveTo(dx, 0);
        g.lineTo(dx + (q() - 0.5) * 3, -2 - q() * 4);
        g.stroke();
      }
    });

  /** A mug in a cosy somebody knitted, with a biscuit against it. */
  const mug: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      draw(g, "M6.4 -13 q6.4 -.4 6 4.4 q-.4 4.4 -6.4 4", 1.9, cream);
      draw(g, "M6.4 -14 q7.4 -.6 7 5.4 q-.4 5.2 -7.4 5 M6.4 -12 q5.4 -.2 5 3.4 q-.4 3.4 -5.4 3", 0.45);
      plate(g, -8, -16.4, 15.4, 16.4, 1.6, cream, 0.5);
      const cosy = "M-8.6 -12.6 H8 V-3 H-8.6 Z";
      form(g, cosy, wash(WOOL, 0.86), 0.45);
      inside(g, cosy, () => {
        for (let row = 0; row < 5; row++)
          for (let col = 0; col < 7; col++) draw(g, `M${-8.4 + col * 2.4} ${-12 + row * 2} l1.2 1.4 l1.2 -1.4`, 0.55, row % 2 ? wash([244, 214, 160], 0.95) : wash([170, 96, 44], 0.8));
      });
      disc(g, -0.3, -16.4, 7.7, cream, 0.5, 1.8);
      disc(g, -0.3, -16.2, 6.4, wash(COCOA, 0.86), 0, 1.25);
      disc(g, -2, -16.6, 1.7, cream, 0.3, 0.8);
      steam(g, [-3, 0.4, 3.6], -19, tone(light ? 0.36 : 0.6), on, since);
      at(g, -11.6, -4.6, 1, () => {
        disc(g, 0, 0, 4.6, wash([206, 154, 96], 0.86), 0.45);
        for (const [dx, y] of [[-1.8, -1.4], [1.4, -2], [0.2, 0.8], [2.4, 1.2], [-2, 2]]) disc(g, dx, y, 0.6, wash(COCOA, 0.9), 0);
      });
      lyingLeaf(g, 15, 0, seeded(6), 9.6);
    });

  /** A crate of apples. One of them hops. */
  const apples: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      crate(g, -2, 0, 5);
      const hop = on * Math.abs(Math.sin(since * 3.6)) * 5;
      oneApple(g, 15, -2.7 - hop, 2.7, 0);
      drift(g, 15, 5);
    });

  /** A lantern. By day it is lit when a reader comes near. */
  const storm: Standing = (g, x, on) =>
    at(g, x, 0, 1, () => {
      at(g, 0, 0, 1.45, () => {
        lantern(g, 18);
        if (light && on) lit(g, 0, -5.6, 1.7, lamp, on);
        if (light && on) form(g, "M0 -8.6 C1.8 -6.4 1.8 -3.8 0 -3.2 C-1.8 -3.8 -1.8 -6.4 0 -8.6 Z", "#e88a2c", 0);
      });
      drift(g, 11, 9);
    });

  /** A pair of boots. One taps, and a leaf comes down on the other. */
  const boots: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const boot = (ink: string) => {
        form(g, "M-4.2 -19 H4 L4.4 -7 C8 -6.4 11.4 -5 11.4 -1.4 H-4 Z", ink, 0.5);
        form(g, "M-4.6 -1.8 H12 V-.4 Q12 0 11.4 0 H-4 Q-4.6 0 -4.6 -.4 Z", tone(light ? 0.74 : 0.36, [70, 62, 54]), 0.35);
        form(g, "M-4.6 -20.4 H4.4 V-17.6 H-4.6 Z", wash(WOOL, 0.86), 0.4);
        draw(g, "M-2.2 -15.6 V-8", 0.9, light ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.3)");
      };
      drift(g, 15, 21);
      at(g, -10.6, 0, 1, () => boot(wash(RUBBER, 0.7)));
      at(g, 1.8, 0, 1, () => boot(wash(RUBBER, 0.86)), -on * Math.max(0, Math.sin(since * 5)) * 0.14);
      if (on) {
        const p = Math.min(1, since / 1.6);
        maple(g, 5 + Math.sin(p * 9) * 4 * (1 - p), -31 + p * 24, 0.4 + p * 5, 9, tone(0.84, rust), 0.5 + 0.5 * Math.abs(Math.cos(p * 7)));
      }
    });

  /** A hedgehog out for a walk. */
  const walker: Standing = (g, x, on, since) => hedgehog(g, x + 1 - on * Math.sin(since * 2) * 1.6, on * Math.sin(since * 9) * 0.3, 1.02, on ? since * 2 : 0);

  /** On what is too small to hold more: two acorns, a mushroom, or a conker in its husk. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      if (i % 3 === 0) {
        // One stands on its point against the other, or the two would be one brown lump.
        at(g, 0, -1.2, 1, () => {
          g.scale(1, 0.7);
          oak(g, -11, 0, -0.05, 9, tone(0.84, leaves[3]));
        });
        acorn(g, 5.4, -3, 1, 1.75);
        acorn(g, -1.4, -4.8, 0.82, -0.28);
      } else if (i % 3 === 1) {
        mushroom(g, 0, 0.4, 0.86, red, -0.06);
        mushroom(g, 7, 0.4, 0.58, rust, 0.12);
      } else {
        const spikes = (from: number, to: number, r: number) => {
          g.strokeStyle = wash(HUSK, 1);
          g.lineWidth = 0.7;
          g.beginPath();
          for (let a = from; a <= to; a += TAU / 18) {
            g.moveTo(Math.cos(a) * r, -4 + Math.sin(a) * r);
            g.lineTo(Math.cos(a) * (r + 2), -4 + Math.sin(a) * (r + 2));
          }
          g.stroke();
        };
        spikes(-3.5, 0.4, 4.6);
        disc(g, 0, -4, 4.8, wash(HUSK, 0.86), 0.45);
        disc(g, 0.4, -3.8, 3.5, cream, 0.35);
        disc(g, 0.6, -3.6, 2.8, wash(CONKER, 0.94), 0.35);
        disc(g, -0.2, -4.6, 0.8, "rgba(255,240,220,.7)", 0);
        disc(g, 9, -2.5, 2.7, wash(CONKER, 0.94), 0.4);
        disc(g, 9.4, -3.6, 1.1, wash([226, 196, 150], 0.9), 0, 0.6);
      }
    });

  const onCards: OnCards = { things: [mug, withAcorn, apples, mushrooms, boots, storm, walker], half: 18, tall: 28, trifle };
  return { onCards, trifle };
}
