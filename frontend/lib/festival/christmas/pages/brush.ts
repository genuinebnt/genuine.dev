import { firs } from "../../firs";
import type { Clothes } from "../../folk";
import { glow, type Look, type Pen, type Rgb } from "../../look";
import { mix, paints } from "../../paint";
import { props } from "../../props";

/** What the pictures of Christmas are painted with: warm windows in blue snow, red wool, dark fir and gold. */
export function festive(look: Look) {
  const { light, isLit } = look;
  const pick = <T>(day: T, night: T): T => (light ? day : night);
  const ink = {
    line: pick([58, 54, 74], [176, 188, 214]),
    red: pick([198, 48, 58], [214, 66, 72]),
    gold: pick([222, 164, 50], [232, 180, 84]),
    pine: pick([34, 104, 76], [74, 146, 112]),
    blue: pick([72, 122, 178], [92, 136, 196]),
    plum: pick([138, 80, 142], [156, 100, 166]),
    wood: pick([150, 100, 62], [156, 110, 78]),
    bark: pick([104, 70, 50], [112, 82, 66]),
    brick: pick([184, 92, 72], [158, 86, 74]),
    stone: pick([168, 170, 182], [122, 132, 156]),
    cream: pick([248, 236, 212], [222, 208, 182]),
    cloth: pick([246, 242, 234], [214, 220, 232]),
    dusk: pick([150, 184, 220], [70, 98, 156]),
    shade: pick([190, 208, 232], [104, 126, 170]),
    skin: pick([226, 172, 140], [190, 142, 116]),
    lamp: [255, 208, 126],
  } satisfies Record<string, Rgb>;
  // By night an outline is only the dark between two things: a pale one round everything makes stickers of them.
  const paint = paints(look, pick(ink.line, [46, 52, 84]));
  const { pens, c, shine, box, land } = paint;
  const { form, draw, disc, plate, at } = pens;
  const things = props(paint, ink);
  const { fir } = firs(look);
  const white = light ? "#ffffff" : "rgb(196,208,230)";
  const HAIR: readonly Rgb[] = [[66, 46, 40], [120, 74, 44], [196, 150, 84], [40, 34, 40], [170, 172, 180]];
  /** Everybody has dressed for the cold, and no two of them that stand together alike. */
  const wool: readonly Clothes[] = [
    { coat: ink.red, legs: ink.bark, hat: "bobble", hatInk: ink.pine, scarf: ink.gold },
    { coat: ink.blue, legs: ink.line, hair: HAIR[2], hat: "bun", scarf: ink.red },
    { coat: ink.pine, legs: ink.bark, hat: "cap", hatInk: ink.wood, scarf: ink.cream },
    { coat: ink.gold, legs: ink.plum, hat: "bobble", hatInk: ink.red },
    { coat: ink.plum, legs: ink.line, hair: HAIR[1], skirt: true, hat: "bun", scarf: ink.gold },
    { coat: ink.wood, legs: ink.line, hat: "top", hatInk: ink.line, scarf: ink.red },
    { coat: ink.red, legs: ink.line, hair: HAIR[3], skirt: true, hat: "hood" },
  ];
  /** The small helpers have a bell on their hat, and an apron when they work. */
  const elf = (i: number): Clothes => ({ coat: [ink.pine, ink.red, ink.blue, ink.plum][i % 4], legs: i % 2 ? ink.red : ink.pine, hair: HAIR[i % HAIR.length], hat: "pointed", hatInk: [ink.red, ink.pine, ink.gold, ink.red][i % 4], scarf: i % 3 ? undefined : ink.gold });

  /** Snow on an edge that `d` goes along, `deep` thick, with the blue of its own shadow under it. */
  const snowOn = (g: Pen, d: string, deep: number) => {
    at(g, 0, 0.5, 1, () => draw(g, d, deep, light ? shine(ink.shade, 0.95) : "rgb(112,132,172)"));
    draw(g, d, deep * 0.82, white);
  };
  /** Snowed-in ground: white where the light is, blue in its hollows. `top` is how high it is at x. */
  const snowfield = (g: Pen, from: number, to: number, top: (x: number) => number, foot: number, k = 1) => {
    const G = g.createLinearGradient(0, -Math.abs(foot) - 26, 0, foot);
    G.addColorStop(0, light ? `rgb(${mix(ink.shade, [255, 255, 255], k)})` : c([176, 192, 224], 0, 0.3 + 0.46 * k));
    G.addColorStop(1, light ? `rgb(${mix(ink.shade, [255, 255, 255], k * 0.6)})` : c([120, 140, 184], 0, 0.22 + 0.3 * k));
    land(g, from, to, top, foot, G);
  };
  /** A present, `w` by `h`, its foot at x, y. */
  const gift = (g: Pen, x: number, y: number, w: number, h: number, paper: Rgb, ribbon: Rgb, k = 1) => {
    plate(g, x, y - h, w, h, w * 0.04, c(paper, 0.92 * k, 0.74 * k), 0.6);
    box(g, x + w * 0.66, y - h + 0.3, w * 0.34 - 0.3, h - 0.6, shine([20, 16, 40], light ? 0.08 : 0.2));
    const [rx, rw] = [x + w * 0.42, Math.max(1, w * 0.12)];
    box(g, rx, y - h, rw, h, c(ribbon, 0.95 * k, 0.86 * k));
    box(g, x, y - h * 0.62, w, rw * 0.9, c(ribbon, 0.95 * k, 0.86 * k));
    const s = w / 14;
    at(g, rx + rw / 2, y - h, s, () => form(g, "M0 0C-6-6.6-9-2.4 0 0C9-2.4 6-6.6 0 0ZM0 0L-4.4 3M0 0L4.4 3", c(ribbon, 0.98 * k, 0.92 * k), 0.55 / Math.max(0.4, s)));
  };
  /** A glass ball hanging from x, y, `r` large, with the room in it. */
  const bauble = (g: Pen, x: number, y: number, r: number, tint: Rgb, wire = r * 0.8, turn = 0) => at(g, x, y, 1, () => {
    draw(g, `M0 0L0 ${wire}`, 0.4);
    plate(g, -r * 0.2, wire, r * 0.4, r * 0.28, 0.2, c(ink.gold, 0.95, 0.86), 0.3);
    const cy = wire + r * 1.2;
    const G = g.createRadialGradient(-r * 0.35, cy - r * 0.4, r * 0.08, 0, cy, r * 1.05);
    G.addColorStop(0, c(mix(tint, [255, 255, 255], 0.55), 1, 0.96));
    G.addColorStop(0.4, c(tint, 0.95, 0.84));
    G.addColorStop(1, c(mix(tint, [20, 16, 40], 0.5), 0.95, 0.7));
    disc(g, 0, cy, r, G, Math.min(0.6, r * 0.08));
    draw(g, `M${-r * 0.6} ${cy - r * 0.1}A${r * 0.62} ${r * 0.62} 0 0 1 ${-r * 0.12} ${cy - r * 0.6}`, r * 0.12, "rgba(255,255,255,.75)");
  }, turn);
  /** A lamp on an iron post, `h` high, with snow on its hood. */
  const lampPost = (g: Pen, x: number, y: number, h: number) => at(g, x, y, h / 34, () => {
    if (!light) glow(g, 0, -29, 26, ink.lamp, 0.55);
    draw(g, "M0 0L0-24M-3 0L3 0M-2.6-20L2.6-20", 1.3, c(ink.line, 0.86, 0.34));
    form(g, "M-2.6-24L2.6-24L3.6-31L-3.6-31Z", isLit(Math.round(x)) || !light ? "rgb(255,220,146)" : c(ink.cream, 0.7), 0.6);
    form(g, "M-4.6-31L0-35L4.6-31Z", c(ink.line, 0.86, 0.34), 0.5);
    snowOn(g, "M-4-31.8L0-35L4-31.8", 1.5);
  });
  return { ...paint, ...things, ink, fir, white, wool, elf, snowOn, snowfield, gift, bauble, lampPost };
}
export type Festive = ReturnType<typeof festive>;
