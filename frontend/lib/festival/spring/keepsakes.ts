import type { cherry } from "../cherry";
import { kit } from "../kit";
import { glow, type Look, type Pen, type Rgb } from "../look";
import { songbird } from "../songbird";
import { steam, type OnCards, type Standing } from "../standing";
import type { garden } from "./garden";
import { springInks } from "./inks";

const IRON: Rgb = [84, 88, 100];
const INDIGO: Rgb = [84, 108, 162];
const MOSS: Rgb = [138, 160, 98];
const BAMBOO: Rgb = [178, 172, 104];
const GLAZE: Rgb = [112, 142, 150];

type Drawn = { flowers: ReturnType<typeof cherry>; grounds: ReturnType<typeof garden> };

/**
 * What stands on a card here and there: a stone lantern, tea, carp streamers, a small cherry in a tray, dumplings on their sticks, a folded crane
 * and a bird on a bamboo spout. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { flowers: { blossom, petal, pinks, bark }, grounds: { stoneLantern } }: Drawn) {
  const { light, tone } = look;
  const { vermilion, lamp } = springInks(look);
  const { wash, form, draw, inside, disc, plate, at } = kit(look, light ? [92, 78, 88] : [212, 202, 212]);
  const bird = songbird(look);
  const paper = light ? "#ffffff" : tone(0.86, [244, 238, 236]);
  const wood = wash(bark, light ? 0.8 : 0.66);

  /** A stone lantern. By day it is lit when a reader comes near. */
  const stone: Standing = (g, x, on) =>
    at(g, x, 0, 0.62, () => {
      stoneLantern(g);
      if (!on) return;
      glow(g, 0, -27, 26, lamp, on * (light ? 0.5 : 0.24));
      g.globalAlpha = on;
      form(g, "M-3.6 -23.8 H-.45 V-26.8 H-3.6 Z M.45 -23.8 H3.6 V-26.8 H.45 Z M-3.6 -27.6 H-.45 V-30.6 H-3.6 Z M.45 -27.6 H3.6 V-30.6 H.45 Z", light ? "#ffd98c" : "#ffe6b0", 0);
      g.globalAlpha = 1;
    });

  /** An iron kettle and a cup without a handle. */
  const tea: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const iron = light ? wash(IRON, 0.84) : tone(0.62, [150, 152, 168]);
      plate(g, -16, -2, 32, 2, 0.8, wash(vermilion, 0.78), 0.45);
      at(g, 0, -2, 1, () => {
        draw(g, "M-10.6 -11 C-11.6 -24 3 -24 2.2 -11", 1.2, iron);
        form(g, "M2 -5.4 C6 -6 5.4 -10 8.6 -11.4 L9.4 -10 C7.4 -8 7.6 -3.4 2.4 -2 Z", iron, 0.4);
        form(g, "M-13 -5 C-13 -11 -8.4 -12.4 -4.2 -12.4 C0 -12.4 4.6 -11 4.6 -5 C4.6 -1.4 1.4 0 -4.2 0 C-9.8 0 -13 -1.4 -13 -5 Z", iron, 0.5);
        form(g, "M-8 -12 Q-4.2 -14.4 -.4 -12 Z", iron, 0.4);
        disc(g, -4.2, -14, 1.1, wash(vermilion, 0.86), 0.3);
        for (const y of [-8.8, -6, -3.2]) draw(g, `M-10.6 ${y} h.1 M-7.4 ${y} h.1 M-4.2 ${y} h.1 M-1 ${y} h.1 M2.2 ${y} h.1`, 1, light ? "rgba(255,255,255,.4)" : "rgba(255,255,255,.26)");
      });
      form(g, "M8.8 -8 H15.4 L14.6 -2.8 Q14.4 -2 13.6 -2 H10.6 Q9.8 -2 9.6 -2.8 Z", wash(GLAZE, 0.62), 0.45);
      disc(g, 12.1, -8, 3.3, wash(MOSS, 0.8), 0.4, 0.8);
      steam(g, [11, 13.2], -10, tone(light ? 0.36 : 0.6), on, since);
    });

  /** One of the paper carp, its mouth at 0, 0. `t` runs along it as the wind does. */
  const carp = (g: Pen, long: number, high: number, ink: Rgb, t: number, still: number) => {
    const wave = (u: number) => Math.sin(t * 6 - u * 4) * 1.5 * u * still + u * (1 - still) * 4;
    const top = `M0 ${-high / 2} C${long * 0.3} ${-high * 0.64 + wave(0.3)} ${long * 0.6} ${-high * 0.5 + wave(0.6)} ${long * 0.8} ${-high * 0.26 + wave(0.8)}`;
    const tail = `L${long} ${-high * 0.6 + wave(1)} L${long * 0.94} ${wave(1)} L${long} ${high * 0.6 + wave(1)} L${long * 0.8} ${high * 0.26 + wave(0.8)}`;
    // These shapes change with every frame, so they stay out of the kit's store of paths.
    const body = new Path2D(`${top} ${tail} C${long * 0.6} ${high * 0.5 + wave(0.6)} ${long * 0.3} ${high * 0.64 + wave(0.3)} 0 ${high / 2} Z`);
    g.fillStyle = wash(ink, 0.86);
    g.fill(body);
    g.strokeStyle = tone(light ? 0.72 : 0.64, light ? [92, 78, 88] : [212, 202, 212]);
    g.lineWidth = 0.4;
    g.stroke(body);
    g.strokeStyle = paper;
    g.lineWidth = 0.7;
    g.beginPath();
    for (const u of [0.36, 0.52, 0.68]) {
      g.moveTo(long * u, -high * 0.3 + wave(u));
      g.quadraticCurveTo(long * u + 1.8, wave(u), long * u, high * 0.3 + wave(u));
    }
    g.stroke();
    disc(g, long * 0.17, -high * 0.12, high * 0.2, paper, 0.3);
    disc(g, long * 0.17, -high * 0.12, high * 0.09, light ? "#2b2530" : "#17131a", 0);
  };
  /** Two carp streamers on a pole. They fill when the wind comes. */
  const streamers: Standing = (g, x, on, since) =>
    at(g, x - 7, 0, 1, () => {
      draw(g, "M0 0 V-29", 1.1, wash(BAMBOO, 0.95));
      disc(g, 0, -29.4, 1.3, wash([226, 182, 84], 0.95), 0.35);
      for (const [y, long, high, ink] of [[-24, 19, 6.4, INDIGO], [-15.4, 16, 5.4, vermilion]] as const) at(g, 0.8, y, 1, () => carp(g, long, high, ink, since, 0.3 + on * 0.7));
    });

  /** A small cherry in a tray, in flower. A petal comes off. */
  const tray: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const trunk = (d: string, width: number) => draw(g, d, width, wood);
      trunk("M-1 -5 C-4 -8 2.4 -10 0 -15", 2.8);
      trunk("M0 -14 C-1 -18 -5 -18.6 -8.4 -18.4 M0 -13.6 C1.6 -17.6 4 -20.6 4.6 -22.6 M.6 -12.4 C4 -13.4 7 -13 10.4 -14.4", 1.3);
      form(g, "M-9 -5 C-6 -7.8 4 -8 9 -5 Z", wash(MOSS, 0.8), 0.35);
      form(g, "M-11.4 -5.4 H11.4 L10 -1.6 H-10 Z", wash(GLAZE, 0.74), 0.5);
      draw(g, "M-7.6 -1.6 V0 M7.6 -1.6 V0", 2, wash(GLAZE, 0.9));
      for (const [i, [dx, y, R]] of [[-9.4, -19, 3.4], [-5.6, -21, 3.6], [-7, -16.8, 3], [-1.8, -19, 3.2], [2, -22.6, 3.6], [6, -24.6, 3.4], [6.8, -20.6, 3.2], [8, -15.6, 3.2], [12, -15.8, 3], [10.6, -12.8, 2.8]].entries())
        blossom(g, dx, y, R, i * 1.3, 1, light ? 1 : 0.86);
      if (!on) return;
      const p = (since * 0.42) % 1;
      g.globalAlpha = on * Math.min(1, Math.sin(p * Math.PI) * 3);
      petal(g, -10 - Math.sin(p * 7) * 3, -17 + p * 16, p * 6, 4.4, Math.cos(p * 9));
      g.globalAlpha = 1;
    });

  /** Two sticks of dumplings in a cup, each pink, white and green from its top down. */
  const dumplings: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      for (const [side, lean, deep] of [[-1, 0.26, -1], [1, 0.46, -3.2]])
        at(g, side * 0.8, deep, 1, () => {
          draw(g, "M0 0 V-26", 1, wash(BAMBOO, 1));
          for (const [y, ink] of [[-10.8, wash(MOSS, 0.74)], [-16.4, paper], [-22, tone(light ? 1 : 0.86, pinks.a)]] as const) {
            disc(g, 0, y, 3.1, ink, 0.45);
            draw(g, `M-1.7 ${y - 0.7} q.4 -1.4 1.7 -1.4`, 0.55, light ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.5)");
          }
        }, side * (lean + on * Math.sin(since * 4 + side) * 0.05));
      form(g, "M-6.6 -7 H6.6 C6.4 -2.6 5 -.6 3.4 0 H-3.4 C-5 -.6 -6.4 -2.6 -6.6 -7 Z", wash(INDIGO, 0.62), 0.5);
      draw(g, "M-6 -4.6 H6", 0.6, paper);
    });

  /** A crane folded out of paper, its head to the left, which beats its wings. */
  const crane: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const beat = on * Math.sin(since * 6) * 0.22;
      const [sheet, shade] = [wash(vermilion, 0.62), wash(vermilion, 0.88)];
      at(g, 1.4, -6, 1, () => form(g, "M-4.6 1 L10.6 -16.4 L5.6 1.6 Z", shade, 0.45), beat * 0.7);
      form(g, "M3.4 -6.6 L17.6 -10.6 L4 -2.6 Z", shade, 0.45);
      form(g, "M-3.4 -3 L-12.4 -15.4 L-13.8 -14 L-6.6 -4.6 Z", sheet, 0.45);
      form(g, "M-12.4 -15.4 L-18 -11.8 L-13 -12.6 Z", shade, 0.45);
      form(g, "M-7.4 -5.4 L0 -8 L6.6 -6 L1.4 0 H-1.4 Z", sheet, 0.45);
      at(g, -0.6, -5, 1, () => {
        form(g, "M-5.6 .4 L-2.4 -21.4 L5.8 .4 Z", light ? wash(vermilion, 0.46) : wash(vermilion, 0.76), 0.5);
        draw(g, "M-2.4 -21.4 L.8 .4", 0.35);
        for (const [dx, y, R] of [[-1.6, -9.6, 1.1], [1.4, -5, 1.4], [-2.8, -3.6, 1.2]]) disc(g, dx, y, R, paper, 0);
      }, -beat);
    });

  /** Water running out of a bamboo spout into a stone bowl, and a bird that has come for it. */
  const spout: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const stoneInk = light ? "#c3c6c4" : "#7f858c";
      draw(g, "M-12.6 0 V-21", 2.6, wash(BAMBOO, 0.9));
      draw(g, "M-14 -8 H-11.2 M-14 -14.6 H-11.2", 0.5);
      draw(g, "M-13.6 -18.6 L1.6 -14.8", 2.4, wash(BAMBOO, 0.78));
      draw(g, "M-6.6 -18 L-7.2 -15.6", 0.5);
      form(g, "M-8 -7.4 H15 Q15.4 -1 10.6 0 H-3.6 Q-8.4 -1 -8 -7.4 Z", stoneInk, 0.5);
      disc(g, 3.5, -7.4, 11.4, stoneInk, 0.45, 2);
      disc(g, 3.5, -7.3, 9.2, light ? "#b9d3e4" : "#4a6688", 0.3, 1.3);
      const water = light ? "#8fb6d2" : "#a4c6ea";
      const falls = "M1.6 -14.6 Q3 -12.4 3 -7.4";
      draw(g, falls, 0.9, water);
      if (on) {
        g.globalAlpha = on * (1 - ((since * 1.2) % 1));
        const R = 1 + ((since * 1.2) % 1) * 6;
        disc(g, 3, -7.2, R, "rgba(0,0,0,0)", 0.4, R * 0.15);
        g.globalAlpha = 1;
      }
      const drinks = on * Math.max(0, Math.sin(since * 2.4));
      at(g, 13.4, -7.8, 0.66, () => bird(g, 0, 0, 1, -1, light ? [132, 150, 72] : [172, 188, 112], since, true), -drinks * 0.34);
    });

  /** 15 across, afloat at 0. */
  const paperBoat = (g: Pen) => {
    form(g, "M-3.4 -3.6 L0 -8.8 L3.4 -3.6 Z", paper, 0.5);
    const hull = "M-7.6 -4.8 L-3 -3.4 L0 -4.4 L3 -3.4 L7.6 -4.8 L4.6 0 H-4.6 Z";
    form(g, hull, light ? tone(0.2, IRON) : paper, 0.55);
    inside(g, hull, () => draw(g, "M-8 -1.6 H8", 1, wash(vermilion, 0.7)));
  };
  /** On what is too small to hold more: a flower that has come down whole, or a paper boat. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      if (i % 2) return paperBoat(g);
      petal(g, -8, -1.2, 0.1, 4.6, 0.6);
      blossom(g, 0, -4, 4.8, 0.3, 0.86, light ? 1 : 0.88);
      blossom(g, 6.4, -2.8, 3.4, 1.2, 0.7, light ? 1 : 0.8);
    });

  const onCards: OnCards = { things: [tea, stone, dumplings, streamers, spout, crane, tray], half: 18, tall: 31, trifle };
  return { onCards, trifle, paperBoat };
}
