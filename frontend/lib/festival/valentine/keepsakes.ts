import { kit } from "../kit";
import { glow, type Look, type Pen, type Rgb } from "../look";
import { steam, type OnCards, type Standing } from "../standing";
import type { birds } from "./birds";
import { valentineInks } from "./inks";
import type { park } from "./park";
import type { roses } from "./roses";

const WICKER: Rgb = [190, 146, 98];
const COCOA: Rgb = [122, 78, 58];
const BLUE: Rgb = [112, 146, 186];
const RUST: Rgb = [206, 134, 108];
const CREAM: Rgb = [250, 238, 226];
/** The outline of the chocolate box, its point at 0, 0: 21 wide and 20 high. */
const BOX = "M0 0 C-14 -8 -13.4 -19.6 -6 -19.8 C-2.6 -19.8 -.8 -17.8 0 -15.8 C.8 -17.8 2.6 -19.8 6 -19.8 C13.4 -19.6 14 -8 0 0 Z";

type Drawn = { flowers: ReturnType<typeof roses>; perched: ReturnType<typeof birds>; garden: ReturnType<typeof park> };

/**
 * What stands on a card here and there: a rose in a glass, two cups, a box of chocolates, a letter box, a pair of birds, a hamper and a jar of
 * paper hearts. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { flowers: { heart, rose, leaflet, bud }, perched: { bird }, garden: { letterBox, letter } }: Drawn) {
  const { light, tone } = look;
  const { petals, leaf, wax, lamp } = valentineInks(look);
  const { wash, form, draw, inside, disc, plate, at, dayNight } = kit(look, light ? [112, 70, 78] : [216, 186, 188]);
  const cream = light ? "#fffaf4" : tone(0.86, CREAM);
  const glass = light ? tone(0.12, [120, 160, 190]) : tone(0.2, [180, 206, 230]);
  const shine = light ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.45)";
  const small = (g: Pen, x: number, y: number, R: number, colour: string) => {
    heart(g, x, y, R);
    g.fillStyle = colour;
    g.fill();
  };

  /** One rose in a glass, which opens. */
  const roseInGlass: Standing = (g, x, on) =>
    at(g, x, 0, 1, () => {
      form(g, "M-4.6 -.6 L-5.6 -13 Q0 -14.4 5.6 -13 L4.6 -.6 Q0 .8 -4.6 -.6 Z", glass, 0);
      form(g, "M-4.6 -.6 L-5.3 -8 Q0 -9 5.3 -8 L4.6 -.6 Q0 .8 -4.6 -.6 Z", light ? tone(0.3, [130, 176, 206]) : tone(0.36, [150, 186, 220]), 0);
      draw(g, "M1.6 -2 Q-1 -12 .4 -22", 1.2, tone(light ? 0.76 : 0.62, leaf));
      leaflet(g, -0.4, -14.4, -2.5, 8);
      leaflet(g, 0, -16.4, -0.5, 7.4);
      draw(g, "M-4.6 -.6 L-5.6 -13 M5.6 -13 L4.6 -.6 M-4.6 -.6 Q0 .8 4.6 -.6 M-5.6 -13 Q0 -14.4 5.6 -13 Q0 -11.8 -5.6 -13", 0.5);
      draw(g, "M-3.6 -10.4 L-3 -3", 0.8, shine);
      rose(g, 0.4, -23.4, 4.8 + on * 1.4, 0.4 + on * 0.5);
    });

  /** Two cups of something warm, a heart on each. */
  const cups: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      for (const [dx, side, ink] of [[-8, -1, petals.b], [7.6, 1, BLUE]] as const)
        at(g, dx, 0, 1, () => {
          draw(g, side < 0 ? "M-5.4 -8.4 q-3.6 -.2 -3.4 2.6 q.2 2.6 3.8 2.4" : "M5.4 -8.4 q3.6 -.2 3.4 2.6 q-.2 2.6 -3.8 2.4", 1.3, wash(ink, 0.95));
          form(g, "M-5.8 -11 H5.8 L5 -1.4 Q4.8 0 3.4 0 H-3.4 Q-4.8 0 -5 -1.4 Z", wash(ink, 0.8), 0.45);
          disc(g, 0, -11, 5.8, cream, 0.4, 1.4);
          disc(g, 0, -10.9, 4.7, wash(COCOA, 0.86), 0, 0.95);
          small(g, 0, -5.4, 2.5, cream);
        });
      steam(g, [-9, -6.4, 6.4, 9], -13.6, tone(light ? 0.36 : 0.6), on, since);
    });

  /** A box of chocolates in the shape of a heart, lying on its side, and three that are out of it already. It beats once in a while. */
  const chocolates: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const beat = 1 + on * 0.05 * Math.max(0, Math.sin(since * 7));
      at(g, 5.6, -1.6, beat, () => {
        at(g, 1.6, -0.2, 1, () => form(g, BOX, tone(light ? 0.9 : 0.6, petals.d), 0.5));
        form(g, BOX, tone(light ? 0.9 : 0.82, petals.b), 0.55);
        inside(g, BOX, () => draw(g, "M-12 -16.6 L10 -1", 2.2, cream));
        draw(g, "M-7.8 -10.6 C-9.4 -14 -8 -17.4 -5.6 -17.6", 0.8, light ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.36)");
        at(g, -4, -11, 1, () => {
          form(g, "M0 0 C-5 -5 -7.6 -1.4 0 0 C-1.4 -6.4 3.6 -6 0 0 Z", cream, 0.4);
          disc(g, 0, 0, 1.1, cream, 0.4);
        }, 0.5);
      }, -0.62);
      for (const [dx, i] of [[-16, 0], [9.6, 1], [15, 2]]) {
        form(g, `M${dx - 2.6} -2.2 L${dx - 2} 0 H${dx + 2} L${dx + 2.6} -2.2 Z`, wash(WICKER, 0.7), 0.35);
        form(g, `M${dx - 2.3} -2 C${dx - 2.3} -5.4 ${dx + 2.3} -5.4 ${dx + 2.3} -2 Z`, wash(COCOA, i === 1 ? 0.6 : 0.9), 0.35);
        draw(g, `M${dx - 1.2} -3.4 q1.2 -.9 2.4 -.2`, 0.4, cream);
      }
    });

  /** A letter box. A letter goes in. */
  const post: Standing = (g, x, on, since) =>
    at(g, x, 0, 0.76, () => {
      letterBox(g);
      if (!on) return;
      const slides = Math.min(1, since / 1.1);
      g.save();
      g.beginPath();
      g.rect(-16, -60, 32, 60 - 22.8);
      g.clip();
      at(g, -0.4, -24 + slides * 12, 0.72, () => letter(g), -0.06);
      g.restore();
    });

  /** Two birds that lean together. */
  const pair: Standing = (g, x, on, since) => {
    const lean = on * (0.5 + 0.5 * Math.sin(since * 3)) * 0.12;
    const [blue, rust]: Rgb[] = light ? [[96, 128, 168], [190, 118, 96]] : [BLUE, RUST];
    at(g, x - 7.4, 0, 1, () => bird(g, 0, 0, 0.92, 1, blue, since), lean);
    at(g, x + 7.2, 0, 1, () => bird(g, 0, 0, 0.86, -1, rust, since + 1.6), -lean);
    if (on) {
      g.globalAlpha = on;
      small(g, x, -19 - Math.sin(since * 3) * 0.8, 2.6, tone(light ? 0.86 : 0.9, wax));
      g.globalAlpha = 1;
    }
  };

  /** A hamper with a loaf and a bottle in it. Its lid lifts. */
  const hamper: Standing = (g, x, on) =>
    at(g, x, 0, 1, () => {
      at(g, 5, -9, 1, () => {
        form(g, "M-1.8 0 V-8 Q-1.8 -10 -.9 -11 V-14.6 H.9 V-11 Q1.8 -10 1.8 -8 V0 Z", wash([86, 124, 96], 0.86), 0.4);
        plate(g, -1.2, -16, 2.4, 2.8, 0.5, tone(light ? 0.9 : 0.8, wax), 0.35);
      }, 0.14);
      at(g, -4.4, -9, 1, () => {
        form(g, "M-2.4 0 L-2.2 -10 Q0 -13.4 2.2 -10 L2.4 0 Z", wash([222, 166, 98], 0.86), 0.4);
        draw(g, "M-1.4 -9.4 L1.2 -8 M-1.6 -6.4 L1.2 -5", 0.6, wash([250, 226, 180], 1));
      }, -0.2);
      at(g, 13, -11, 1, () => plate(g, -26, -2.4, 26, 2.8, 1, wash(WICKER, 0.94), 0.45), 0.3 + on * 0.24);
      form(g, "M-13 -11 H13 L11.6 0 H-11.6 Z", wash(WICKER, 0.82), 0.5);
      for (const y of [-8.4, -5.6, -2.8]) draw(g, `M-12.6 ${y} q1.6 -1.4 3.2 0 t3.2 0 t3.2 0 t3.2 0 t3.2 0 t3.2 0 t3.2 0 t2.8 0`, 0.5, wash([140, 100, 62], 0.8));
      const cloth = "M-9 -11.4 H3 L1.4 -5 Q-1 -3.4 -3.2 -5 Q-6 -3.2 -7.6 -5.4 Z";
      form(g, cloth, cream, 0.4);
      inside(g, cloth, () => draw(g, "M-9 -9.4 H4 M-9 -6.8 H4 M-6.6 -12 V-3 M-3.4 -12 V-3 M-.2 -12 V-3", 1, tone(light ? 0.56 : 0.6, petals.b)));
    });

  /** A jar of paper hearts. After dark, or when a reader comes near, there is a light in it. */
  const jar: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const lit = light ? on * 0.7 : 0.55 + on * 0.45;
      if (lit) glow(g, 0, -9, 24, lamp, lit * 0.4);
      const body = "M-7.4 -1.6 V-13.4 Q-7.4 -16.4 -4.8 -17.6 H4.8 Q7.4 -16.4 7.4 -13.4 V-1.6 Q7.4 0 5.8 0 H-5.8 Q-7.4 0 -7.4 -1.6 Z";
      form(g, body, glass, 0);
      inside(g, body, () => {
        if (lit) glow(g, 0, -7, 13, lamp, lit * 0.7);
        for (const [i, [dx, y, R]] of [[-4.4, -2.8, 2.7], [0.6, -2.4, 2.5], [5, -3, 2.6], [-2, -6.4, 2.5], [3, -6.6, 2.7], [-4.6, -9.6, 2.3], [0.6, -10.6, 2.2]].entries()) {
          const lift = on * Math.max(0, Math.sin(since * 2.2 + i * 1.7)) * (i > 2 ? 2.4 : 0.6);
          small(g, dx, y - lift, R, [tone(light ? 0.8 : 0.86, petals.b), tone(light ? 0.6 : 0.8, petals.a), cream, tone(light ? 0.9 : 0.8, wax)][i % 4]);
        }
      });
      draw(g, body, 0.5);
      draw(g, "M-5.4 -13 V-5", 0.9, shine);
      plate(g, -5.6, -20.4, 11.2, 3.2, 0.9, wash(WICKER, 0.86), 0.45);
      draw(g, "M-5 -17 Q0 -15.8 5 -17 M.4 -16.6 L-2.4 -12.6 M.4 -16.6 L3.2 -13", 0.8, tone(light ? 0.86 : 0.8, wax));
    });

  /** On what is too small to hold more: a letter, or a rosebud somebody dropped. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      if (i % 2) {
        draw(g, "M-11 -1 Q-4 -4.6 4 -2.8", 1.1, tone(dayNight(0.72, 0.58), leaf));
        leaflet(g, -4, -3.2, -2.4, 6);
        leaflet(g, -7, -2.6, 0.2, 5.4);
        bud(g, 5, -3, 2.6, 0.1);
      } else at(g, 0, -0.4, 0.84, () => letter(g), -0.12);
    });

  const onCards: OnCards = { things: [roseInGlass, hamper, cups, post, chocolates, pair, jar], half: 18, tall: 30, trifle };
  return { onCards, trifle };
}
