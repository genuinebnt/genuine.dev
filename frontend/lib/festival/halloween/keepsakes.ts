import { kit } from "../kit";
import { glow, seeded, type Look, type Pen, type Rgb } from "../look";
import type { OnCards, Standing } from "../standing";
import { halloweenInks } from "./inks";
import type { patch } from "./patch";
import type { pumpkins } from "./pumpkin";

const PLUM: Rgb = [122, 92, 148];
const SLIME: Rgb = [146, 172, 92];
const PEACH: Rgb = [226, 138, 76];
const ROSE: Rgb = [206, 96, 104];
const WOOD: Rgb = [146, 116, 96];
const FLAME: Rgb = [255, 190, 104];

type Drawn = { gourds: ReturnType<typeof pumpkins>; site: ReturnType<typeof patch> };

/**
 * What stands on a card here and there: the pumpkin with the cut smile, a bucket of sweets, an owl on a post, a cauldron, candles, a hat with
 * somebody under it and two bottles. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { gourds: { pumpkin }, site: { carved, cauldron, owl, hat } }: Drawn) {
  const { light, tone } = look;
  const { moonlight } = halloweenInks(look);
  const { wash, form, draw, inside, disc, plate, at } = kit(look, light ? [78, 66, 84] : [206, 196, 214]);
  const wax = light ? "#fff6e4" : tone(0.86, [246, 228, 200]);
  const glass = light ? tone(0.12, [110, 120, 150]) : tone(0.2, [190, 196, 220]);

  /** The pumpkin with the cut smile. The light in it jumps when somebody comes near. */
  const smile: Standing = (g, x, on, since) => at(g, x, 0, 0.98, () => carved(g, light ? 0.75 + on * 0.25 : 0.9 + on * 0.1 * Math.sin(since * 11)), on * Math.sin(since * 5) * 0.03);

  /** A sweet in a twist of paper, `r` its half. */
  const sweet = (g: Pen, x: number, y: number, r: number, ink: Rgb, turn: number) =>
    at(g, x, y, r / 2.4, () => {
      form(g, "M-2.2 0 L-5.4 -2.2 L-4.6 0 L-5.4 2.2 Z M2.2 0 L5.4 -2.2 L4.6 0 L5.4 2.2 Z", wash(ink, 0.7), 0.35);
      disc(g, 0, 0, 2.6, wash(ink, 0.94), 0.4);
      draw(g, "M-1.6 -1.4 Q0 -.4 -.6 2 M.8 -2.2 Q2 -.6 1.4 1.6", 0.7, wax);
    }, turn);
  /** A pumpkin for a bucket, full of sweets. They jump. */
  const bucket: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const hop = (i: number) => on * Math.max(0, Math.sin(since * 5 + i * 1.9)) * 3;
      draw(g, "M-9 -12.6 C-9 -29 9 -29 9 -12.6", 0.9);
      at(g, 3.4, -15 - hop(1), 1, () => {
        draw(g, "M0 2 V-6", 0.9, wax);
        disc(g, 0, -8.6, 3.5, wash(ROSE, 0.9), 0.45);
        draw(g, "M0 -8.6 q1.4 -1.2 .8 1 q-2 1.6 -2.6 -.8 q.2 -3 3 -2.4", 0.6, wax);
      }, 0.22);
      sweet(g, -5, -14.4 - hop(2), 2.5, PLUM, 0.5);
      sweet(g, 0.2, -15 - hop(3), 2.5, SLIME, -0.7);
      sweet(g, 6.6, -13.8 - hop(4), 2.3, PEACH, 0.3);
      const pail = "M-10.4 -13 H10.4 C12.4 -8 11 -1.4 7 0 H-7 C-11 -1.4 -12.4 -8 -10.4 -13 Z";
      form(g, pail, wash(PEACH, 0.86), 0.5);
      inside(g, pail, () => draw(g, "M-5.4 -13 C-7.4 -8 -6.6 -3 -4.4 0 M5.4 -13 C7.4 -8 6.6 -3 4.4 0", 0.6, wash([176, 92, 44], 0.7)));
      form(g, "M-11 -14 H11 V-12 H-11 Z", wash([196, 106, 54], 0.92), 0.4);
      const dark = light ? "#43303a" : "#1c1418";
      form(g, "M-5 -7.4 L-3.2 -10.2 L-1.4 -7.4 Z M1.4 -7.4 L3.2 -10.2 L5 -7.4 Z M-5.4 -5.6 Q0 -3 5.4 -5.6 Q4 -1.4 0 -1.4 Q-4 -1.4 -5.4 -5.6 Z", dark, 0);
    });

  /** An owl on a post, which blinks. */
  const lookout: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      form(g, "M-3.6 0 L-3 -9.4 L-1 -10.4 L3 -9 L3.6 0 Z", wash(WOOD, 0.8), 0.5);
      draw(g, "M-1 -9 L-1.4 -1 M1.4 -8 L1.6 -2", 0.4);
      form(g, "M-13 -7.8 L9 -9 L13.4 -6.6 L9.4 -4 L-12.6 -3 Z", wash(WOOD, 0.94), 0.5);
      for (const dx of [-8, 0, 6]) disc(g, dx, -6.2, 0.5, tone(light ? 0.7 : 0.8, [80, 70, 76]), 0);
      at(g, 0, -9.4, 1, () => owl(g, on && since % 1.6 > 1.38 ? 1 : 0), on * Math.sin(since * 1.8) * 0.06);
    });

  /** The cauldron. It boils for whoever comes near. */
  const brew: Standing = (g, x, on, since) => at(g, x, 0, 0.92, () => cauldron(g, on ? since : 0.8));

  /** Three candles in their own wax. By day they are lit when a reader comes near. */
  const candles: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const burning = light ? on : 0.75 + on * 0.25;
      form(g, "M-13 -1.4 Q-13 -2.8 -9 -2.8 H9 Q13 -2.8 13 -1.4 Q12 0 8 0 H-8 Q-12 0 -13 -1.4 Z", tone(light ? 0.6 : 0.44, [92, 88, 108]), 0.45);
      for (const [dx, h, half, i] of [[-7.4, 9, 2.9, 0], [7.2, 12, 2.8, 1], [0, 17, 3.2, 2]]) {
        const top = -2.4 - h;
        if (burning) glow(g, dx, top - 4, 15, FLAME, burning * (light ? 0.3 : 0.4));
        plate(g, dx - half, top, half * 2, h, 0.8, wax, 0.45);
        form(g, `M${dx - half} ${top} H${dx + half} V${top + 4.6} q-.9 1.6 -1.6 0 v-1.8 q-.9 -1 -1.6 0 v3.6 q-1 1.4 -1.7 0 V${top + 2} Z`, light ? "#fffdf6" : tone(0.94, [252, 240, 220]), 0.3);
        draw(g, `M${dx} ${top} v-1.8`, 0.6, tone(0.8, [60, 50, 50]));
        if (!burning) continue;
        const [tall, lean] = [5 * burning, Math.sin(since * 8 + i * 2) * 0.5 * on];
        // The flames never look the same twice, so they stay out of the kit's store of paths.
        g.fillStyle = light ? "#ec8f34" : "#ffc46c";
        g.fill(new Path2D(`M${dx} ${top - 1} C${dx - 2.2} ${top - 2.6} ${dx - 1} ${top - tall * 0.7} ${dx + lean} ${top - 1.4 - tall} C${dx + 1.4} ${top - tall * 0.7} ${dx + 2.2} ${top - 2.6} ${dx} ${top - 1} Z`));
        g.fillStyle = light ? "#ffe2a0" : "#fff4d6";
        g.fill(new Path2D(`M${dx} ${top - 1.2} C${dx - 1.1} ${top - 2.2} ${dx - 0.4} ${top - tall * 0.5} ${dx + lean * 0.5} ${top - tall * 0.66} C${dx + 0.7} ${top - tall * 0.5} ${dx + 1.1} ${top - 2.2} ${dx} ${top - 1.2} Z`));
      }
    });

  /** A hat that somebody small has crept under. It lifts, and they look out. */
  const whoIsThere: Standing = (g, x, on, since) =>
    at(g, x, 0, 1.14, () => {
      const up = on * (4.6 + Math.sin(since * 2.4) * 0.5);
      if (up) {
        form(g, "M-6.8 0 C-8 -4 -5 -7 0 -7 C5 -7 8 -4 6.8 0 Z", light ? "#4a4458" : "#191722", 0);
        if (since % 2.1 > 0.14)
          for (const dx of [-2.6, 2.6]) {
            disc(g, dx, -3, 1.9, light ? "#fff8dc" : tone(0.96, moonlight), 0);
            disc(g, dx + Math.sin(since * 1.3) * 0.6, -2.9, 0.9, "#1f1b26", 0);
          }
      }
      at(g, 0, -1.2 - up, 1, () => hat(g), on * Math.sin(since * 2.4) * 0.05);
    });

  /** Two bottles that ought to stay shut. Something rises in them. */
  const bottles: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const round = "M-1.8 -16 V-12.4 C-9 -10.4 -9.4 0 -4 0 H4 C9.4 0 9 -10.4 1.8 -12.4 V-16 Z";
      const tall = "M-1.6 -20 V-16.4 C-4.4 -15 -4.6 -13 -4.6 -11 V-1.4 Q-4.6 0 -3.2 0 H3.2 Q4.6 0 4.6 -1.4 V-11 C4.6 -13 4.4 -15 1.6 -16.4 V-20 Z";
      for (const [dx, d, fill, ink, neck, seed] of [[-6.4, round, -8, SLIME, -16, 0], [8, tall, -11.4, PLUM, -20, 1.4]] as const)
        at(g, dx, 0, 1, () => {
          if (!light) glow(g, 0, -5, 13, ink, 0.22 + on * 0.3);
          form(g, d, glass, 0);
          inside(g, d, () => {
            plate(g, -12, fill, 24, 12, 0, wash(ink, 0.84), 0);
            disc(g, 0, fill, 9, wash(ink, 0.6), 0, 0.9);
            for (let i = 0; i < 5; i++) {
              const p = (since * 0.7 * on + i * 0.21) % 1;
              disc(g, Math.sin(i * 2.4 + seed) * 3.4, -p * -fill, 0.5 + (i % 3) * 0.3, light ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.55)", 0);
            }
          });
          draw(g, d, 0.5);
          draw(g, `M${seed ? -3 : -5.6} ${fill + 2} V-3`, 0.8, light ? "rgba(255,255,255,.8)" : "rgba(255,255,255,.4)");
          form(g, `M-1.7 ${neck + 1} V${neck - 2.6} H1.7 V${neck + 1} Z`, wash(WOOD, 0.86), 0.4);
          draw(g, `M-2.4 ${neck} H2.4`, 1);
        });
    });

  /** On what is too small to hold more: two sweets, or the smallest pumpkin. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      if (i % 2) {
        sweet(g, -3.6, -2.7, 2.5, i % 4 === 1 ? PLUM : ROSE, 0.12);
        sweet(g, 7, -2.6, 2.4, PEACH, -0.2);
      } else pumpkin(g, 0, 0.6, 0.44, { H: 14, n: 4, seed: 7 + Math.floor(seeded(i + 2)() * 6) });
    });

  const onCards: OnCards = { things: [smile, bucket, lookout, candles, whoIsThere, brew, bottles], half: 17, tall: 30, trifle };
  return { onCards, trifle };
}
