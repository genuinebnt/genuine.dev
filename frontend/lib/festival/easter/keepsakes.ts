import { kit } from "../kit";
import { seeded, type Look, type Pen, type Rgb } from "../look";
import type { OnCards, Standing } from "../standing";
import type { animals } from "./animals";
import type { eggs } from "./eggs";
import { easterInks } from "./inks";
import type { meadow } from "./meadow";
import type { orchard } from "./orchard";

const CLAY: Rgb = [206, 128, 92];
const WOOD: Rgb = [178, 136, 98];
const TIN: Rgb = [126, 164, 178];

type Drawn = { shells: ReturnType<typeof eggs>; grown: ReturnType<typeof meadow>; living: ReturnType<typeof animals>; garden: ReturnType<typeof orchard> };

/**
 * What stands on a card here and there in the grass: a basket of eggs, a lamb, tulips in a pot, an egg that is being painted, a watering can, a
 * chick just out of its shell and a bird box. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { shells: { egg }, grown: { blades, daisy }, living: { fly }, garden: { basket, hatched } }: Drawn) {
  const { light, tone } = look;
  const { paints, grass } = easterInks(look);
  const { wash, form, draw, disc, plate, at } = kit(look, light ? [112, 88, 70] : [212, 194, 176]);
  const white = light ? "#fffdf8" : tone(0.86, paints.c);
  const stalk = tone(light ? 0.76 : 0.6, grass);
  /** What hides the foot of a thing. */
  const tuft = (g: Pen, wide: number, seed: number) => blades(g, 0, 0.5, Math.round(wide / 1.5), 4.6, seeded(seed), 0.9);

  /** A basket of eggs. It rocks. */
  const eggBasket: Standing = (g, x, on, since) => at(g, x, 0, 0.72, () => basket(g), on * Math.sin(since * 6) * 0.05);

  /** A lamb, which lifts its head. */
  const lamb: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const nod = on * (0.5 + 0.5 * Math.sin(since * 3));
      const face = wash([112, 96, 92], light ? 0.86 : 0.7);
      draw(g, "M-6 -6 V0 M-3 -6 V0 M4 -6 V0 M7 -6 V0", 1.7, face);
      form(g, "M10 -10.4 q3.4 -1 3.6 2 q-.4 2 -2.8 1.2 Z", white, 0.45);
      form(g, "M-8.6 -8 C-11.4 -10 -9.4 -13.8 -6.8 -13 C-6.4 -16.4 -2 -16.8 -.6 -14.8 C1 -17 5.4 -16.6 6 -13.8 C9.4 -14.4 11.8 -11 9.6 -8.6 C11 -5.4 7.6 -3.4 5.4 -4.8 C3.6 -2.8 .2 -3.2 -.8 -4.8 C-3 -2.8 -6.4 -3.6 -6.6 -5.8 C-9 -5.4 -10.2 -6.8 -8.6 -8 Z", white, 0.5);
      draw(g, "M-3.6 -11.4 q1.6 -1.6 2.8 0 M2 -8 q1.6 -1.6 2.8 0 M4.4 -12 q1.4 -1.2 2.4 0", 0.45);
      at(g, -8.4, -13, 1, () => {
        form(g, "M1.4 -3.4 C4.4 -5.4 5.8 -3.6 4.6 -2 Q3 -1 1.4 -1.8 Z", face, 0.3);
        form(g, "M-6.4 .2 C-6.8 -2.4 -4 -6 -.8 -5.8 C2.6 -5.6 3 -1.6 1 .4 C-1 2.4 -6 2.6 -6.4 .2 Z", face, 0.35);
        form(g, "M-3.4 -4.6 C-3.6 -7 -.8 -8 .4 -6.6 C2.6 -7.2 3.6 -4.6 2 -3.6 C.4 -2.8 -2.6 -3 -3.4 -4.6 Z", white, 0.4);
        disc(g, -2.6, -1.8, 0.6, light ? "#2c2220" : "#15100f", 0);
        disc(g, -2.4, -2, 0.2, "#fff", 0);
      }, 0.12 - nod * 0.24);
      tuft(g, 22, 4);
    });

  /** Three tulips in a pot. They turn to whoever comes. */
  const tulips: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const sway = on * Math.sin(since * 2.6) * 0.07;
      for (const [dx, h, lean, ink] of [[-3.4, 14, -0.3, paints.y], [3.4, 13, 0.32, paints.l], [0, 18, 0.02, paints.p]] as const)
        at(g, dx, -9, 1, () => {
          draw(g, `M0 0 V${-h + 6}`, 1, stalk);
          at(g, 0, -h + 6, 1, () => {
            form(g, "M-3.2 -4.6 C-3.8 -1.4 -2 .4 0 .4 C2 .4 3.8 -1.4 3.2 -4.6 L1.6 -2.8 L0 -5.6 L-1.6 -2.8 Z", wash(ink, 0.9), 0.4);
            draw(g, "M0 -5 V-.4", 0.4);
          });
        }, lean + sway);
      form(g, "M-2 -8.6 C-7.4 -11 -8.6 -15.4 -8 -18.4 C-4.8 -16.6 -2 -13 -1 -8.6 Z", stalk, 0.35);
      form(g, "M2 -8.6 C7 -10.6 8.6 -14.4 8.4 -17 C5.4 -15.6 2.2 -12.6 1 -8.6 Z", stalk, 0.35);
      form(g, "M-5.8 -7.4 H5.8 L4.6 0 H-4.6 Z", wash(CLAY, 0.84), 0.5);
      plate(g, -6.8, -9.8, 13.6, 2.8, 0.8, wash(CLAY, 0.94), 0.5);
    });

  /** An egg in its cup with paint pots by it. The brush goes round it. */
  const painting: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const stroke = on * Math.sin(since * 3.4);
      egg(g, -4, -5.8, 15, 0, 0);
      form(g, "M-9 -9.4 Q-4 -7.6 1 -9.4 Q.6 -4.6 -2.6 -4 V-1.6 Q-.6 -1.2 -.4 0 H-7.6 Q-7.4 -1.2 -5.4 -1.6 V-4 Q-8.6 -4.6 -9 -9.4 Z", white, 0.5);
      for (const [dx, ink] of [[7.6, paints.b], [13.4, paints.y]] as const) {
        plate(g, dx - 2.5, -5, 5, 5, 0.7, white, 0.45);
        disc(g, dx, -5, 2.5, wash(ink, 0.95), 0.4, 0.8);
      }
      at(g, 1.4 + stroke * 1.2, -13.4 + stroke * 2.4, 1, () => {
        form(g, "M0 .6 Q-1.4 -1.4 -.9 -3 H.9 Q1.4 -1.4 0 .6 Z", wash(paints.b, 0.95), 0.3);
        plate(g, -0.8, -5, 1.6, 2.2, 0.2, wash(TIN, 0.9), 0.3);
        form(g, "M-.8 -5 L-.4 -14 H.4 L.8 -5 Z", wash(paints.p, 0.9), 0.35);
      }, 0.7 + stroke * 0.12);
    });

  /** A watering can that has been filled with daisies. */
  const can: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const q = seeded(12);
      for (const [dx, h, kind] of [[-3, 9, 0], [1.4, 12, 2], [5, 8, 0]]) at(g, dx, -11.6, 1, () => daisy(g, 0, 0, h, 2.9, q, kind), on * Math.sin(since * 2.8 + dx) * 0.1);
      blades(g, 1, -11.6, 7, 7, q);
      draw(g, "M8 -10 C15.6 -12 14 -2.4 7.8 -3", 1.4, wash(TIN, 1));
      form(g, "M-6 -4 L-14.6 -12.4 L-13 -13.8 L-5.6 -8.4 Z", wash(TIN, 0.8), 0.45);
      form(g, "M-16.6 -11.8 L-12.6 -15.6 L-11.8 -14.4 L-15.4 -11 Z", wash(TIN, 1), 0.4);
      form(g, "M-6.4 -12 H8.4 L9 -1.2 Q9 0 7.8 0 H-5.8 Q-7 0 -7 -1.2 Z", wash(TIN, 0.8), 0.5);
      draw(g, "M-6.6 -9.6 H8.6 M-7 -2.4 H9", 0.5);
      draw(g, "M-4.6 -8 V-4", 0.9, light ? "rgba(255,255,255,.8)" : "rgba(255,255,255,.36)");
      tuft(g, 20, 7);
    });

  /** A chick that has just come out of its egg. It blinks and stretches. */
  const outOfItsShell: Standing = (g, x, on, since) =>
    at(g, x, 0, 1.06, () => {
      at(g, 0, -on * (0.6 + Math.sin(since * 5) * 0.6), 1, () => hatched(g, on > 0 && since % 1.7 < 0.12));
      tuft(g, 18, 9);
    });

  /** A bird box on its post, and a butterfly that has found it. */
  const birdBox: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      plate(g, -1.1, -16, 2.2, 16, 0, wash(WOOD, 0.86), 0.45);
      at(g, 0, -15.4, 0.92, () => {
        form(g, "M-6 0 V-9.4 L0 -14.4 L6 -9.4 V0 Z", wash(paints.b, 0.62), 0.5);
        disc(g, 0, -6.6, 2.2, tone(light ? 0.8 : 0.26, [84, 66, 60]), 0.4);
        draw(g, "M0 -2.8 V-1.6", 1.2, wash(WOOD, 1));
        form(g, "M-8 -7.8 L0 -15.2 L8 -7.8 L7 -6.6 L0 -12.8 L-7 -6.6 Z", wash(paints.p, 0.9), 0.45);
      });
      daisy(g, -4.6, 0, 6, 2.6, seeded(5));
      fly(g, 8.6 + on * Math.sin(since * 1.7) * 3, -9 - on * (3 + Math.sin(since * 2.6) * 3), 0.6, on ? 0.3 + 0.7 * Math.abs(Math.sin(since * 9)) : 0.7, paints.y, 0.3);
      tuft(g, 14, 15);
    });

  /** On what is too small to hold more: an egg in the grass, or a daisy with a ladybird on its way to it. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      const q = seeded(i + 31);
      if (i % 2) {
        daisy(g, 1.6, 0.4, 7.4, 3.2, q);
        daisy(g, 6.4, 0.4, 5.2, 2.6, q, 2);
        blades(g, 1, 0.5, 11, 4, q);
        // On a leaf that bends out over the grass, or the blades would hide it.
        draw(g, "M.6 .4 C-.6 -4 -5 -5 -9.6 -2.6", 1.5, stalk);
        at(g, -5, -5.1, 1.25, () => {
          disc(g, -2.1, 0.2, 0.9, light ? "#33282a" : "#1c1618", 0);
          form(g, "M-2.2 1 A2.2 2.2 0 0 1 2.2 1 Z", wash([224, 66, 54], 1), 0.35);
          for (const [dx, dy] of [[-0.8, 0], [0.8, 0]]) disc(g, dx, dy, 0.42, light ? "#33282a" : "#1c1618", 0);
        }, -0.08);
        return;
      }
      egg(g, 0, 0.4, 9.8, 0.24, i / 2 + 1);
      blades(g, 0, 0.5, 12, 4.4, q);
    });

  const onCards: OnCards = { things: [eggBasket, tulips, lamb, painting, birdBox, outOfItsShell, can], half: 17, tall: 30, trifle };
  return { onCards, trifle };
}
