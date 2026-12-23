import type { Drawing, Part } from "../costume";
import { glow, haze, seeded, type Look, type Pen } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { winterInks } from "./inks";
import { shore } from "./shore";

/** Narrower than this nothing fits beside the title, and under `WIDE` only the fisher and a birch do. */
const NARROWEST = 60;
const WIDE = 300;
/** The width the small scene is drawn for. */
const SMALL = 104;
const TALLEST = 124;
/** How far up the lake's other shore is from the card's edge. */
const ACROSS = 17;

/** A small frozen lake seen from its bank, somebody fishing through the ice and two people skating: beside the Articles page's title, on the card under it, and in the admin. */
export function lakeBeside(look: Look) {
  const { light, tone } = look;
  const { ice, snow } = winterInks(look);
  const { birch, reeds, skater } = shore(look);
  const pick = dayOrNight(look);
  const white = light ? "#ffffff" : tone(0.8, snow);
  const rim = light ? tone(0.42, ice) : tone(0.8, snow);

  /** Somebody on an upturned bucket, watching a line. Faces right; the hole is 25 away. */
  const fisher = (g: Pen) => {
    const coat = pick("#3f6f9c", "#5f8fbe"), dark = pick("#2f3b54", "#8fa0c0"), skin = pick("#d9a987", "#e2b896");
    // The hole: a rim of slush round dark water.
    fill(g, white, "M17.6 .4 a7.6 2.5 0 1 0 15.2 0 a7.6 2.5 0 1 0 -15.2 0");
    line(g, rim, 0.5, "M17.6 .4 a7.6 2.5 0 1 0 15.2 0 a7.6 2.5 0 1 0 -15.2 0");
    fill(g, pick("#3d6488", "#0c1a2c"), "M19.8 .3 a5.4 1.5 0 1 0 10.8 0 a5.4 1.5 0 1 0 -10.8 0");
    fill(g, pick("#b9573f", "#a3553f"), "M-6.4 -8 h9.6 l-1.2 8.6 h-7.2 z");
    line(g, pick("#8d3f2d", "#c87a60"), 0.7, "M-6.6 -7.8 h10 M-5.8 -4 h8.4");
    // Boots, legs, a thick coat, a hood with fur.
    line(g, dark, 3.4, "M-1 -9.4 L7.6 -9.2 L8 -2");
    fill(g, pick("#4a3b34", "#a08c7e"), "M6 -2.6 h4 l3.2 1.6 q.6 1.6 -.6 1.6 h-6.6 z");
    fill(g, coat, "M-5.4 -7.6 C-7.4 -15 -5 -22.4 .6 -23 C5.4 -23 6.8 -16 5.8 -7.8 Z");
    line(g, tone(light ? 0.86 : 0.5, light ? [44, 82, 120] : [120, 160, 200]), 0.6, "M2.4 -21.6 C4.2 -17 4 -12 3.6 -8");
    line(g, coat, 3.2, "M1.4 -19 L6 -14.4 L11 -15.2");
    fill(g, dark, "M10 -16.8 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0");
    fill(g, coat, "M-3.6 -23.6 C-4.6 -31 5 -32.4 5.8 -25.8 C6 -23.6 4 -21.6 1 -21.6 C-1.4 -21.6 -3.2 -22 -3.6 -23.6 Z");
    fill(g, skin, "M1.6 -25.6 a2.5 2.7 0 1 0 5 0 a2.5 2.7 0 1 0 -5 0");
    line(g, pick("#e9dfd2", "#d9d3cc"), 1.7, "M2.4 -29 C-.2 -27.6 0 -23.8 2.6 -22.4");
    line(g, dark, 0.7, "M5 -26 h.1");
    // A short rod, and the line going down.
    line(g, pick("#6f4f35", "#b8977a"), 0.9, "M9.4 -14.8 L25 -20.4");
    line(g, pick("rgba(70,90,120,.75)", "rgba(210,226,246,.7)"), 0.45, "M25 -20.4 L25.2 .2");
  };
  /** What came along: a tin box, a thermos, and at night a lantern by the hole. */
  const kit = (g: Pen) => {
    fill(g, pick("#7a92ae", "#6d86a6"), "M-7 -6 h13 v6.4 h-13 z");
    line(g, pick("#5a7290", "#9db4d2"), 0.6, "M-7 -3.8 h13 M-2.6 -6 q2 -2.8 4.2 0");
    fill(g, pick("#c0453f", "#c9605a"), "M8.4 -8.4 h3 v8.8 h-3 z");
    fill(g, pick("#e8e4dc", "#d5dbe6"), "M8.4 -9.8 h3 v1.6 h-3 z");
  };
  const lantern = (g: Pen) => {
    if (!light) {
      glow(g, 0, -4, 34, [255, 198, 120], 0.34);
      haze(g, 0, 1, 34, 4, 0, "rgb(255,198,120)", 0.34);
    }
    fill(g, pick("#e9c98a", "#ffdf9c"), "M-1.9 -6.6 h3.8 v5.2 h-3.8 z");
    line(g, pick("#46546c", "#54627c"), 0.8, "M-2.4 -6.8 h4.8 M-2.6 -1.2 h5.2 M0 -7 v-1.6 M-1.9 -8.2 q1.9 -2.6 3.8 0 M0 -6.6 v5.2");
  };

  /** The ice, from the card's edge to the far shore. It thins out at both ends, so it belongs to the page and is not a picture on it. */
  const sheet = (g: Pen, x: number, w: number, y: number) => {
    const across = (rgb: readonly number[], alpha: number) => {
      const G = g.createLinearGradient(x, 0, x + w, 0);
      for (const [u, share] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) G.addColorStop(u, `rgba(${rgb.join()},${alpha * share})`);
      return G;
    };
    const q = seeded(11);
    const far = y - ACROSS;
    // Low hills and a wood on the other side.
    g.fillStyle = across(ice, light ? 0.16 : 0.1);
    g.beginPath();
    g.moveTo(x, far);
    for (let u = 0; u <= 1; u += 0.02) g.lineTo(x + w * u, far - 5 - 13 * Math.sin(u * 3.1) - 5 * Math.sin(u * 11 + 1));
    g.lineTo(x + w, far);
    g.fill();
    g.fillStyle = across(light ? [84, 118, 150] : [120, 150, 186], light ? 0.5 : 0.34);
    for (let tx = x; tx < x + w; tx += 2.2 + q() * 3) {
      const h = 3.4 + q() * 6.4 * (0.6 + 0.4 * Math.sin(tx * 0.03));
      g.beginPath();
      g.moveTo(tx - 1.7, far + 0.4);
      g.lineTo(tx, far - h);
      g.lineTo(tx + 1.7, far + 0.4);
      g.fill();
    }
    g.fillStyle = across(ice, light ? 0.22 : 0.16);
    g.fillRect(x, far, w, ACROSS);
    g.strokeStyle = across(light ? [255, 255, 255] : snow, light ? 0.9 : 0.42);
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(x, far + 0.4);
    g.lineTo(x + w, far + 0.4);
    g.stroke();
    // Sheens, and the long cracks seen from the side.
    for (let i = 0; i < w / 18; i++) {
      const sx = x + w * (0.05 + q() * 0.85);
      const sy = far + 2 + q() * (ACROSS - 3);
      g.strokeStyle = across(light ? [255, 255, 255] : snow, (light ? 0.9 : 0.26) * (0.4 + q() * 0.6));
      g.lineWidth = 0.5 + q() * 0.5;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + 8 + q() * 34, sy + (q() - 0.5) * 0.6);
      g.stroke();
    }
    if (w > WIDE) for (const [from, to, dy] of [[0.24, 0.5, 9], [0.46, 0.4, 7], [0.7, 0.93, 10], [0.58, 0.66, -6]]) {
      g.strokeStyle = across(light ? [104, 152, 204] : [206, 226, 248], light ? 0.6 : 0.5);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x + w * from, far + (dy > 0 ? 3 : 12));
      g.quadraticCurveTo(x + w * (from + to) * 0.5, far + 4 + dy * 0.3, x + w * to, far + (dy > 0 ? 3 : 12) + dy);
      g.stroke();
    }
  };
  /** Snow lying where the lake meets its bank, over the card's edge. */
  const bank = (g: Pen, x: number, y: number, w: number, h: number) => {
    const path = `M${x - w / 2} ${y} C${x - w * 0.3} ${y - h} ${x + w * 0.1} ${y - h * 1.15} ${x + w / 2} ${y} Z`;
    fill(g, white, path);
    line(g, rim, 0.5, `M${x - w / 2} ${y} C${x - w * 0.3} ${y - h} ${x + w * 0.1} ${y - h * 1.15} ${x + w / 2} ${y}`);
  };

  const small = (g: Pen, x: number, w: number, y: number) => {
    const s = Math.min(1, w / SMALL);
    sheet(g, x, w, y);
    birch(g, seeded(5), x + w * 0.8, y, 66 * s, 4.2 * s, 0.04);
    bank(g, x + w * 0.8, y + 1, 26 * s, 5);
    at(g, x + w * 0.24, y - 1, 0, 0.96 * s, () => fisher(g));
  };
  const large = (g: Pen, x: number, w: number, y: number) => {
    const put = (share: number) => x + w * share;
    const q = seeded(8);
    sheet(g, x, w, y);
    // The left ones stay lower than the line over the title, which ends above them.
    birch(g, q, put(0.05), y, 52, 3.8, 0.04);
    birch(g, q, put(0.095), y, 66, 4.2, 0.08);
    birch(g, q, put(0.945), y, 104, 6, -0.05);
    birch(g, q, put(0.905), y, 62, 3.4, -0.1);
    reeds(g, 24, put(0.125), put(0.2), () => y, 11, 17);
    bank(g, put(0.075), y + 1.4, w * 0.13, 8);
    bank(g, put(0.93), y + 1.4, w * 0.12, 7);
    // The marks skates leave, and who left them.
    line(g, light ? "rgba(255,255,255,.95)" : "rgba(196,214,246,.5)", 0.7, `M${put(0.2)} ${y - 5} Q${put(0.27)} ${y - 1.5} ${put(0.335)} ${y - 5.4} M${put(0.5)} ${y - 13} Q${put(0.46)} ${y - 9.4} ${put(0.43)} ${y - 11.4}`);
    skater(g, put(0.34), y - 5.4, 1.62, 1, light ? [190, 74, 82] : [220, 116, 122], 0.8);
    skater(g, put(0.425), y - 11, 0.98, -1, light ? [208, 152, 58] : [236, 190, 110], -0.6);
    const seat = put(0.63);
    at(g, seat - 22, y - 1.6, 0, 1, () => kit(g));
    at(g, seat, y - 2, 0, 1.12, () => fisher(g));
    at(g, seat + 45, y - 1.4, 0, 1.05, () => lantern(g));
  };

  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    return { area: { x: x - 10, y: floor - TALLEST, w: w + 20, h: TALLEST + 4 }, still: (g) => (w < WIDE ? small : large)(g, x, w, floor - 0.5) };
  };
  return { besideTitle, acrossLake: sheet, bank, fisher, kit, lantern };
}
