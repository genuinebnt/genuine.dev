import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the doors end. Between them and the lower edge is the straw that the moon shines on. */
const FLOOR = -12;
const BEAM = -93;
/** The stalls: each has a door, a name and a lamp that says how its reindeer is. */
const STALL = { w: 46, door: -30 };
type Deer = { x: number; name: string; tint: number; does: "eats" | "looks" | "sleeps" | "out" };
const STALLS: readonly Deer[] = [
  { x: 24, name: "OLE", tint: 0, does: "looks" }, { x: -24, name: "PIP", tint: 1, does: "out" }, { x: -72, name: "NILS", tint: 2, does: "sleeps" }, { x: -120, name: "RUNA", tint: 0, does: "eats" },
  { x: -262, name: "EDDA", tint: 1, does: "eats" }, { x: -310, name: "ASKE", tint: 2, does: "looks" }, { x: -358, name: "LIV", tint: 1, does: "looks" }, { x: -406, name: "TOR", tint: 0, does: "sleeps" },
  { x: -560, name: "SNØ", tint: 2, does: "looks" }, { x: -608, name: "BO", tint: 1, does: "sleeps" }, { x: -656, name: "MAJ", tint: 0, does: "eats" },
];
const PIPS = STALLS[1];
const GATE = { x: 94, w: 122, top: -84 };
const MOON = { x: 178, y: -62 };
/**
 * Seconds of Pip's secret. While its sign says that it is soon back, it learns to fly. Then it is in its stall again, with snow on its antlers, and the
 * lamp is green. When the lantern of the one who looks after them all comes nearer, it slips out once more.
 */
const PIP = { flies: 22, lands: 29.6, knocks: 30.6, back: 32, green: 33.4, shakes: 36.4, hears: 50.6, ducks: 52.8, gone: 54.2 };
/** The one with the lantern looks at the sign, goes to the far end and comes back just too late. */
const ROUND = { looks: 4.4, far: 24, turns: 36.5, back: 57.4, x1: 19, x2: -190 };

/** Status: the stables an hour before they leave. A lamp over every stall is green when all is well there, and one of them is not, for now. */
export const stables: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, stars, somebody, pool, elf, fir, white, window, snowOn, cord, star } = festive(look);
  const { form, draw, disc, plate, at, label, inside } = pens;
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.66);
  const gold = c(ink.gold, 0.98, 0.9);
  const HAY: Rgb = [222, 184, 98];
  const DARK: Rgb = pick([86, 92, 158], [8, 8, 30]);
  const MOONLIGHT: Rgb = pick([255, 250, 226], [146, 178, 255]);
  const COATS: readonly Rgb[] = [mix(ink.wood, ink.bark, 0.3), mix(ink.wood, ink.cream, 0.4), mix(ink.bark, ink.stone, 0.24)];

  // ── The stable ──
  const barn = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -124, 0, FLOOR);
    G.addColorStop(0, c(pick(mix(ink.bark, ink.cream, 0.4), [58, 52, 86] as Rgb), 0.5, 0.44));
    G.addColorStop(1, c(pick(mix(ink.wood, ink.gold, 0.4), [104, 72, 62] as Rgb), 0.56, 0.62));
    box(g, from, -124, RIGHT - from, 124, G);
    for (let x = Math.ceil(from / 8.6) * 8.6; x < RIGHT; x += 8.6) box(g, x, -124, 0.6, 118, shine(ink.bark, light ? 0.24 : 0.36));
    // Hay in the loft, all along, and what holds it up.
    const q = seeded(3);
    let d = `M${from} ${BEAM}`;
    for (let x = from; x <= RIGHT + 7; x += 7) d += `L${x} ${(BEAM - 13 - q() * 6 - Math.sin(x * 0.03) * 4).toFixed(1)}`;
    form(g, `${d}L${RIGHT} ${BEAM}Z`, c(pick(HAY, [168, 134, 104] as Rgb), 0.92, 0.46), 0);
    for (let x = from; x < RIGHT; x += 2.6) draw(g, `M${x} ${BEAM - 1 - q() * 12}l${(q() - 0.5) * 9} ${-3 + q() * 5}`, 0.7, c(mix(HAY, q() < 0.5 ? ink.bark : ink.cream, 0.36), 0.94, 0.46));
    // The boards end where the night begins, without a line.
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -122, 0, -92);
    const right = g.createLinearGradient(RIGHT - 32, 0, RIGHT - 2, 0);
    for (const [G, a, b] of [[up, 1, 0], [right, 0, 1]] as const) {
      G.addColorStop(0, `rgba(0,0,0,${a})`);
      G.addColorStop(1, `rgba(0,0,0,${b})`);
      box(g, from, -126, RIGHT - from, 126, G);
    }
    g.restore();
    box(g, from, BEAM, RIGHT - from, 4, wood(1, ink.bark));
    box(g, from, BEAM + 4, RIGHT - from, 5, shine([24, 14, 40], light ? 0.16 : 0.34));
    for (let x = Math.ceil(from / 13) * 13; x < RIGHT; x += 13) if (q() < 0.5) draw(g, `M${x} ${BEAM + 3}l${(q() - 0.5) * 4} ${3 + q() * 5}`, 0.7, c(HAY, 0.94, 0.56));
    // Straw on the floor, in the shade of the doors at the back and lighter in front.
    const S = g.createLinearGradient(0, FLOOR, 0, 0);
    S.addColorStop(0, c(pick(mix(ink.wood, ink.gold, 0.3), [84, 60, 62] as Rgb), 0.84, 0.74));
    S.addColorStop(1, c(pick(mix(ink.wood, HAY, 0.6), [118, 88, 76] as Rgb), 0.84, 0.74));
    box(g, from, FLOOR, RIGHT - from, -FLOOR, S);
  };
  /** What comes in through the gate lies on the straw, far into the stable, and the straw shines in it. */
  const patch = `M${GATE.x + 3} ${FLOOR}L${GATE.x + GATE.w} ${FLOOR}L${GATE.x + GATE.w - 44} 0L${GATE.x - 118} 0Z`;
  const straw = (g: Pen, from: number) => {
    const q = seeded(8);
    const stroke = (x: number, k: number, tint: Rgb) => draw(g, `M${x.toFixed(1)} ${(FLOOR + 1.6 + q() * 9.6).toFixed(1)}l${(3 + q() * 5).toFixed(1)} ${((q() - 0.5) * 2).toFixed(1)}`, 0.7, c(mix(tint, ink.bark, q() * 0.4), 0.9, k));
    for (let x = from; x < RIGHT; x += 2.6) stroke(x, 0.5, HAY);
    const G = g.createLinearGradient(GATE.x + GATE.w, 0, GATE.x - 118, 0);
    for (const [share, k] of [[0, 0.5], [0.4, 0.66], [0.78, 0.42], [1, 0]] as const) G.addColorStop(share, shine(MOONLIGHT, k * pick(0.9, 1)));
    form(g, patch, G, 0);
    inside(g, patch, () => {
      for (let x = GATE.x - 110; x < RIGHT; x += 3.4) stroke(x, 0.98, light ? HAY : [206, 214, 244]);
    });
  };
  const post = (g: Pen, x: number) => {
    box(g, x - 2.6, BEAM, 5.2, FLOOR - BEAM, wood(1, ink.bark));
    box(g, x + 1.6, BEAM + 4, 1, FLOOR - BEAM - 4, shine(MOONLIGHT, light ? 0.2 : 0.16));
    form(g, `M${x}-77L${x - 15} ${BEAM + 3}L${x + 15} ${BEAM + 3}Z`, wood(1, ink.bark), 0);
    pool(g, x - 4, FLOOR + 0.6, 9, DARK, pick(0.4, 0.6), 1.6);
  };

  // ── Those who live here, seen over their doors ──
  type Face = { ear?: number; shut?: number; red?: number; chew?: number; turn?: number; young?: boolean; snow?: number; lamp?: Rgb };
  const antlers = (g: Pen, small: number, lamp: Rgb | undefined, snow: number) => {
    for (const [s, k] of [[-1, 0.8], [1, 1]] as const) {
      const d = `M${s * 1.4}-8C${s * 3}-15 ${s * 10}-15 ${s * 9.4}-24M${s * 4.6}-13.4C${s * 5}-17 ${s * 3.6}-19 ${s * 3.4}-22M${s * 8.6}-16.4C${s * 12}-17 ${s * 14}-19 ${s * 14}-22`;
      at(g, 0, -8 * (1 - small), small, () => {
        draw(g, d, 2.6);
        draw(g, d, 1.7, c(mix(ink.cream, ink.wood, 0.4), 1 * k, 0.8 * k));
        // The lamp over the stall is on them.
        if (lamp && !light) draw(g, `M${s * 9}-20L${s * 9}-24M${s * 3.2}-20.4L${s * 3}-22.4M${s * 13.4}-20L${s * 13.6}-22.4M${s * 2.4}-11C${s * 5}-14.4 ${s * 8.2}-15.6 ${s * 8.8}-19`, 0.7, shine(mix(lamp, [255, 255, 255], 0.3), 0.8));
        if (snow > 0) for (const [x, y, r] of [[9.4, -24.6, 2.5], [3.4, -22.6, 2.1], [14, -22.8, 2.2], [6.4, -14.8, 2.1], [11.4, -17.6, 1.7]]) disc(g, s * x, y, r * snow, light ? "#fff" : "rgb(232,238,252)", 0.4, r * 0.76 * snow);
      });
    }
  };
  /** A reindeer's head from the front. It eats, sleeps, or turns to where something happens (`turn` from -1 to 1), and the nose of one of them is a lamp itself. */
  const head = (g: Pen, tint: Rgb, { ear = 0, shut = 0, red = 0, chew = 0, turn = 0, young = false, snow = 0, lamp }: Face) => {
    const fur = c(tint, 0.95, 0.78);
    antlers(g, young ? 0.74 : 1, lamp, snow);
    for (const s of [-1, 1]) at(g, s * 5 - turn, -4.6, young ? 1.12 : 1, () => (form(g, `M0 0C${s * 3}-4 ${s * 8}-4.6 ${s * 10}-2.6C${s * 8} 1 ${s * 3} 2.4 0 1.6Z`, fur, 0.5), draw(g, `M${s * 2.4}-1L${s * 7}-2`, 0.9, c(mix(tint, [255, 180, 170], 0.5), 0.7, 0.6))), s * (0.14 + ear * (s > 0 ? 0.5 : 0.2)));
    form(g, "M-6-3C-6.4-9 6.4-9 6-3C6 2 4.4 6 4.2 10C4 14-4 14-4.2 10C-4.4 6-6 2-6-3Z", fur, 0.6);
    // The side away from the gate is in the dark.
    form(g, "M-6-3C-6.3-7.4-2-8.4 0-7.6C-3.4-4-3 4-3.2 12.6C-4-12-4.1 11-4.2 10C-4.4 6-6 2-6-3Z", shine([30, 18, 60], light ? 0.1 : 0.2), 0);
    if (snow > 0) form(g, "M-5-6.4C-5-10.4 5-10.4 5-6.4C3-5.4 1.4-7 0-6C-1.6-5-3-6.6-5-6.4Z", light ? "#fff" : "rgb(232,238,252)", 0.4);
    at(g, turn * 1.6, 0, 1, () => {
      form(g, "M-4.2 9C-4 5.4 4 5.4 4.2 9C4.4 14.4-4.4 14.4-4.2 9Z", c(mix(tint, ink.cream, 0.6), 0.96, 0.82), 0);
      if (red) (glow(g, 0, 8.6, 15, [255, 70, 60], (light ? 0 : 0.7) * red), disc(g, 0, 8.6, 2.5, `rgb(${mix([170, 40, 44], [255, 86, 76], red).map(Math.round)})`, 0.4, 2), disc(g, -0.8, 7.8, 0.6, "rgba(255,255,255,.85)", 0));
      else disc(g, 0, 8.8, 1.9, c(ink.line, 0.95, 0.2), 0.3, 1.4);
      draw(g, `M-1.8 ${11.6 + chew}q1.8 ${1.2 - chew} 3.6 0`, 0.5);
    });
    for (const s of [-1, 1]) {
      const x = s * 3.7 + turn * 0.9;
      const r = young ? 1.5 : 1.25;
      if (shut > 0.5) draw(g, `M${x + s * 1.2}-1.4q${-s * 1.2} 1.2 ${-s * 2.6} .2`, 0.7);
      else (disc(g, x, -1.6, r, "#15131b", 0), disc(g, x + 0.4 + turn * 0.3, -2, 0.42, "#fff", 0));
    }
  };
  const neck = (g: Pen, tint: Rgb, x: number, y: number) => form(g, `M${(x - 4).toFixed(2)} ${y.toFixed(2)}C${(x - 6).toFixed(2)} ${(y + 10).toFixed(2)} -14 ${STALL.door - 4} -15 ${STALL.door + 6}L15 ${STALL.door + 6}C13 ${STALL.door - 6} ${(x + 7).toFixed(2)} ${(y + 10).toFixed(2)} ${(x + 4).toFixed(2)} ${y.toFixed(2)}Z`, c(mix(tint, ink.cream, 0.16), 0.95, 0.74), 0.6);
  const stall = (g: Pen, { x, does }: Deer) => {
    const G = g.createLinearGradient(0, BEAM, 0, STALL.door);
    G.addColorStop(0, c(ink.bark, 0.5, 0.36));
    G.addColorStop(1, c(ink.bark, 0.74, 0.2));
    box(g, x + 1, BEAM + 4, STALL.w - 2, FLOOR - BEAM - 4, G);
    if (does !== "out") {
      // A rack of hay on its wall.
      form(g, `M${x + 5}-70L${x + 41}-70L${x + 36}-56L${x + 10}-56Z`, c(HAY, 0.7, 0.3), 0);
      for (let v = 8; v < 42; v += 5) draw(g, `M${x + v}-71L${x + v * 0.86 + 3}-55`, 0.8, wood(0.9, ink.bark));
      return;
    }
    // In Pip's stall a shutter leads to the open, and it is not always bolted.
    const [a, b] = [x + 8, -74];
    box(g, a - 2, b - 2, 34, 39, wood(1, ink.bark));
    const night = g.createLinearGradient(0, b, 0, b + 35);
    night.addColorStop(0, light ? "rgb(150,190,230)" : "rgb(28,42,100)");
    night.addColorStop(1, light ? "rgb(226,236,250)" : "rgb(92,110,182)");
    box(g, a, b, 30, 35, night);
    g.save();
    g.beginPath();
    g.rect(a, b, 30, 35);
    g.clip();
    if (!light) for (const [u, v, r] of [[5, 6, 0.6], [13, 12, 0.5], [22, 5, 0.7], [26, 15, 0.5]]) disc(g, a + u, b + v, r, "rgb(226,232,255)", 0);
    fir(g, seeded(21), a + 24, b + 32, 18, pick(0.6, 0.4));
    form(g, `M${a} ${b + 35}L${a} ${b + 27}Q${a + 12} ${b + 22} ${a + 30} ${b + 28}L${a + 30} ${b + 35}Z`, white, 0);
    g.restore();
    snowOn(g, `M${a}-39.6Q${a + 10}-42 ${a + 30}-39.8`, 2);
  };
  /** The shutter, from `open` 1 to closed. */
  const shutter = (g: Pen, x: number, open: number) => {
    const w = 30 * (1 - open);
    if (w < 1) return;
    plate(g, x + 8, -74, w, 35, 0.4, wood(0.9), 0.5);
    for (let v = 6; v < w; v += 6) box(g, x + 8 + v, -74, 0.6, 35, shine(ink.bark, 0.6));
    box(g, x + 8, -66, w, 2.4, wood(1, ink.bark));
    box(g, x + 8, -48, w, 2.4, wood(1, ink.bark));
  };
  const door = (g: Pen, { x, name }: Deer) => {
    const [y, w] = [STALL.door, STALL.w];
    plate(g, x + 2.6, y, w - 5.2, FLOOR - y, 0.6, c(ink.red, 0.9, 0.56), 0.7);
    draw(g, `M${x + 5} ${FLOOR - 2}L${x + w - 5} ${y + 3}M${x + 5} ${y + 3}L${x + w - 5} ${FLOOR - 2}`, 1.6, c(ink.cream, 0.95, 0.5));
    for (const v of [y, FLOOR - 2.4]) box(g, x + 2.6, v, w - 5.2, 2.4, c(ink.cream, 0.95, 0.56));
    plate(g, x + w / 2 - name.length * 2.7 - 3, y + 1.6, name.length * 5.4 + 6, 8.6, 1, gold, 0.5);
    label(g, name, x + w / 2, y + 6.1, 6.2, "rgb(66,38,24)", "800 {} ui-serif, Georgia, serif");
    pool(g, x + w / 2 - 4, FLOOR + 0.8, 24, DARK, pick(0.36, 0.6), 2);
  };
  const GREEN: Rgb = [78, 206, 120];
  const AMBER: Rgb = [246, 168, 50];
  /** The lamp over a stall. By day it only has its colour. */
  const lantern = (g: Pen, x: number, tint: Rgb, bright = 1) => {
    if (!light) {
      const G = g.createRadialGradient(x, -84, 0, x, -84, 20);
      for (const [share, k] of [[0, 0.62], [0.3, 0.26], [1, 0]] as const) G.addColorStop(share, shine(tint, k * bright));
      box(g, x - 20, -89, 40, 28, G);
      // And its light lies on the rail of the door.
      pool(g, x, STALL.door + 1, 19, tint, 0.5 * bright, 2.6);
    }
    draw(g, `M${x} ${BEAM + 4}L${x}-87`, 0.7);
    plate(g, x - 2.6, -87.4, 5.2, 7.2, 1.4, shine(tint, 1), 0.5);
    box(g, x - 1.4, -85.8, 1.2, 4, "rgba(255,255,255,.7)");
    box(g, x - 3.2, -88.4, 6.4, 1.6, c(ink.line, 0.92, 0.36));
    box(g, x - 3.2, -80.6, 6.4, 1.4, c(ink.line, 0.92, 0.36));
  };
  /** The sign it puts up itself. `down` is how much of it has gone behind the door. */
  const sign = (g: Pen, x: number, down: number, shakes: number) => {
    if (down >= 1) return;
    at(g, x, STALL.door + down * 24, 1, () => {
      for (const v of [-11, 11]) draw(g, `M${v} 1L${v}-4`, 1.6, wood(1));
      plate(g, -16.5, -20, 33, 17.4, 1.2, c(ink.cream, 1, 0.86), 0.7);
      plate(g, -15.2, -18.7, 30.4, 14.8, 0.8, "rgba(0,0,0,0)", 0.4);
      const words = "rgb(120,34,42)";
      label(g, "BACK", 0, -14.6, 6.8, words, "800 {} ui-serif, Georgia, serif");
      label(g, "SOON", 0, -7.8, 6.8, words, "800 {} ui-serif, Georgia, serif");
    }, shakes);
  };

  // ── The gate, and the sleigh before it ──
  const gate = (g: Pen) => {
    const { x, w, top } = GATE;
    g.save();
    g.beginPath();
    g.rect(x, top, w, FLOOR - top);
    g.clip();
    const G = g.createLinearGradient(0, top, 0, FLOOR);
    G.addColorStop(0, light ? "rgb(150,190,230)" : "rgb(24,38,96)");
    G.addColorStop(1, light ? "rgb(242,240,246)" : "rgb(108,124,196)");
    box(g, x, top, w, FLOOR - top, G);
    const M = g.createRadialGradient(MOON.x, MOON.y, 0, MOON.x, MOON.y, 54);
    for (const [share, k] of [[0, 0.8], [0.2, 0.5], [0.5, 0.16], [1, 0]] as const) M.addColorStop(share, shine(pick([255, 250, 226], [206, 222, 255]), k));
    if (!light) stars(g, x, x + w, -40);
    box(g, x, top, w, FLOOR - top, M);
    disc(g, MOON.x, MOON.y, light ? 8 : 11, light ? "rgb(255,252,236)" : "rgb(252,248,232)", 0);
    if (!light) for (const [a, b, r] of [[-3, -3, 2.4], [4, 2, 1.8], [-2, 5, 1.4], [3, -6, 1.1]]) disc(g, MOON.x + a, MOON.y + b, r, "rgba(206,210,226,.6)", 0);
    form(g, `M${x} ${FLOOR}L${x}-30Q${x + 24}-40 ${x + 52}-29T${x + w}-32L${x + w} ${FLOOR}Z`, light ? "rgb(226,234,248)" : "rgb(120,140,204)", 0);
    for (const [v, h] of [[104, 26], [117, 34], [202, 36], [212, 26]] as const) fir(g, seeded(v), v, -22, h, pick(0.6, 0.4));
    form(g, `M${x} ${FLOOR}L${x}-24Q${x + 30}-30 ${x + 60}-22T${x + w}-24L${x + w} ${FLOOR}Z`, light ? "#fff" : "rgb(190,206,244)", 0);
    // Small hooves have been here, there and back.
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) disc(g, x + 6 + i * 6 + s, -17 - Math.sin(i * 0.5) * 2 + s * 0.8, 0.8, light ? "rgb(170,190,226)" : "rgb(110,132,200)", 0, 0.5);
    g.restore();
    for (const v of [x - 4, x + w - 1]) (box(g, v, top - 4, 5, FLOOR - top + 4, wood(1, ink.bark)), box(g, v < x ? v + 4 : v, top, 1, FLOOR - top, shine(MOONLIGHT, light ? 0.5 : 0.6)));
    box(g, x - 6, top - 5, w + 10, 5, wood(1, ink.bark));
    box(g, x, top, w, 0.9, shine(MOONLIGHT, light ? 0.5 : 0.4));
    // The doors stand open.
    for (const [v, way] of [[x - 4, -1], [x + w + 4, 1]] as const) {
      form(g, `M${v} ${top}L${v + way * 13} ${top - 4}L${v + way * 13}-4L${v} ${FLOOR}Z`, c(ink.red, 0.78, 0.44), 0.6);
      draw(g, `M${v + way * 1.6} ${top + 4}L${v + way * 11.6}-10M${v + way * 1.6}-16L${v + way * 11.6} ${top + 2}`, 1.2, c(ink.cream, 0.8, 0.36));
    }
  };
  const sleigh = (g: Pen) => at(g, 154, -3.4, 0.98, () => {
    pool(g, -26, 1.6, 58, DARK, pick(0.5, 0.66), 4);
    draw(g, "M-46-1L34-1C47-1 48-14 39-15", 2.8, gold);
    for (const x of [-32, -6, 20]) draw(g, `M${x}-1.6L${x + 2}-9`, 2, gold);
    const body = "M-46-34C-50-37-54-33-50-29C-44-22-44-12-34-9L26-9C36-9 42-15 42-24C36-20 27-20 21-25C15-30 5-28-2-24L-18-24C-26-25-28-40-46-34Z";
    form(g, body, c(ink.red, 0.96, 0.74), 0.9);
    inside(g, body, () => {
      const G = g.createLinearGradient(0, -36, 0, -8);
      G.addColorStop(0, shine([255, 220, 220], pick(0.2, 0.12)));
      G.addColorStop(0.5, shine([60, 10, 40], 0));
      G.addColorStop(1, shine([50, 10, 50], pick(0.2, 0.46)));
      box(g, -54, -40, 100, 34, G);
    });
    // The moon stands behind it, and is on its upper edge.
    if (!light) draw(g, "M-2-24.6C5-28.6 15-30.6 21-25.6C27-20.6 36-20.6 41.6-24.4M-44-34.6C-28-40-26-25.6-18-24.6", 1, shine([190, 212, 255], 0.9));
    draw(g, "M-43-29C-36-26-37-15-29-13L24-13C31-13 36-16 38-20", 1, gold);
    for (const [x, y] of [[-22, -18.4], [-8, -18.4], [6, -18.4], [20, -18]]) star(g, x, y, 2.6, gold, 0, 0.3);
    form(g, "M-46-36C-40-40-32-38-29-32L-32-30C-35-34-40-35-45-33Z", white, 0.45);
    // The seat, and the list on it.
    form(g, "M-18-24C-16-31-6-32-2-24Z", c(ink.pine, 0.94, 0.62), 0.5);
    form(g, "M-13-30L-3-31L-1-22C-2-14 2-10-1-6L-8-6C-6-12-10-18-11-24Z", c(ink.cream, 1, 0.86), 0.4);
    for (let y = -28; y < -9; y += 3) draw(g, `M-9 ${y}l5-.4`, 0.5);
  });
  /** In front, dark against the light from outside: what the straw comes in. */
  const barrow = (g: Pen, x: number) => at(g, x, 0, 0.88, () => {
    const dark = c(pick(mix(ink.bark, ink.plum, 0.3), [40, 30, 52] as Rgb), 0.96, 1);
    pool(g, -8, -0.4, 34, DARK, pick(0.44, 0.66), 2.6);
    draw(g, "M-2-14L9-41", 1.7, dark);
    draw(g, "M5.8-40.4L12.4-37.8M5.8-40.4Q5-45 7.6-48M9.1-39.1L11-46.6M12.4-37.8Q15-41 14.4-45", 1.3, dark);
    form(g, "M-17-15C-15-23-7-26.6 0-24C7-27 15-22 17-15Z", c(HAY, 0.94, 0.46), 0.5);
    const q = seeded(5);
    for (let i = 0; i < 22; i++) draw(g, `M${(q() * 30 - 15).toFixed(1)} ${(-15 - q() * 7).toFixed(1)}l${((q() - 0.5) * 9).toFixed(1)} ${(-1 - q() * 3).toFixed(1)}`, 0.7, c(mix(HAY, ink.bark, q() * 0.6), 0.94, 0.6));
    form(g, "M-21-16L20-16L14-6L-13-6Z", dark, 0.6);
    draw(g, "M-20-15L-33-18M-12-6.4L-15-1", 1.9, dark);
    disc(g, 15, -5, 4.8, dark, 0.7);
    disc(g, 15, -5, 1.4, c(ink.stone, 0.9, 0.4), 0.3);
    if (!light) draw(g, "M-20-16.4L20-16.4L15-7.4M12-9.4A4.8 4.8 0 0 1 19.4-3.4M9.6-40.4L-1-15", 0.8, shine(MOONLIGHT, 0.75));
  });
  /** Pip from afar, on its first flights: all legs and joy. */
  const flying = (g: Pen, x: number, y: number, turn: number, kick: number) => at(g, x, y, 0.92, () => {
    g.scale(-1, 1);
    const coat = c(pick(COATS[1], [44, 36, 62] as Rgb), 0.95, 1);
    for (const [a, b, k] of [[-4.4, -1, -1], [-3.4, -1.4, -0.6], [3.4, -1, 1], [4.4, -1.4, 0.7]]) draw(g, `M${a} ${b}q${k * 2.6} ${1.6 + kick} ${k * 5.4} ${1.4 - kick * 1.6}`, 1.1, coat);
    form(g, "M-6.4-3C-5-5.6 2-5.4 4-4.8L6.6-9C6.4-11 9-11.4 10-9.8L13-8.4C13.4-7.2 11.4-6.8 9.8-7L7.4-2.6C5-.4-4 .4-5.8-1C-6.6-1.6-6.8-2.2-6.4-3Z", coat, 0);
    draw(g, "M8-10.6Q6.6-13.4 8-16M7.2-13.4l-2.4-1.6M9-10.8Q9.4-13 11.4-14.4", 0.8, coat);
    draw(g, "M-6.2-3.4l-1.8-1.4", 1.2, coat);
    draw(g, `M6.4-7.4Q1-7 ${-3 + kick} ${-9.6 - kick}`, 1.4, c(ink.red, 0.96, 0.9));
    disc(g, 13, -7.8, 0.5, "#15131b", 0);
    if (!light) draw(g, "M-6-3.6C-4-5.4 2-5.2 4.2-5.2L6.8-8.6M8.6-10.2L13-8.6", 0.6, shine(MOONLIGHT, 0.8));
  }, turn);

  return {
    beside: {
      view: (g, from) => {
        barn(g, from);
        for (const s of STALLS) if (s.x + STALL.w > from) stall(g, s);
        gate(g);
        for (const x of new Set(STALLS.flatMap(({ x }) => [x, x + STALL.w]))) if (x > from) post(g, x);
        // Between the stalls: harness with bells, a window, bales.
        for (const x of [-198, -494]) {
          if (x < from) continue;
          window(g, x, -76, 26, 26, 0.12, [140, 170, 230]);
          snowOn(g, `M${x + 1}-51Q${x + 12}-55 ${x + 25}-51.6`, 2.4);
          for (const v of [x - 1.4, x + 12, x + 25]) box(g, v, -77.4, 2.2, 28.6, wood(1, ink.cream));
          for (const y of [-77.4, -51]) box(g, x - 1.4, y, 28.8, 2.2, wood(1, ink.cream));
          for (const hx of [x - 14, x + 44]) {
            draw(g, `M${hx}-80l0 6`, 1.4, wood(1, ink.bark));
            draw(g, `M${hx}-74C${hx - 7}-60 ${hx - 5}-46 ${hx}-46C${hx + 5}-46 ${hx + 7}-60 ${hx}-74`, 2, c(ink.bark, 0.95, 0.6));
            for (const [a, b] of [[-4.6, -54], [0, -46], [4.6, -54]]) disc(g, hx + a, b, 1.7, gold, 0.4);
          }
          pool(g, x + 16, FLOOR + 1.4, 38, DARK, pick(0.4, 0.6), 2.4);
          for (const [bx, by] of [[0, 0], [26, 0], [13, -13]]) {
            plate(g, x - 4 + bx, FLOOR - 12 + by, 25, 13, 1.4, c(HAY, 0.95, 0.56), 0.5);
            box(g, x - 4 + bx, FLOOR - 12 + by, 6, 13, shine([40, 24, 70], light ? 0.1 : 0.24));
            for (const v of [7, 17]) box(g, x - 4 + bx + v, FLOOR - 12 + by, 1, 13, c(ink.red, 0.9, 0.6));
          }
        }
        for (const s of STALLS) if (s.x + STALL.w > from) (door(g, s), s === PIPS || lantern(g, s.x + STALL.w / 2, GREEN));
        straw(g, from);
        sleigh(g);
        somebody(g, 208, -2.4, -18, elf(3), { near: 0.86, far: 0.7 });
        const [ox, oy] = handOf(-18, 0.86);
        form(g, `M${206.4 + ox} ${-2 + oy}l3.4 0l-1-3.4l-1.4 0ZM${206.6 + ox} ${-3.4 + oy}l-3-1.4`, c(ink.gold, 0.96, 0.9), 0.4);
        if (from < -230) {
          somebody(g, -222, -4, -18, elf(1), { near: 0.9, far: 0.7, step: 0.4 });
          const [fx, fy] = handOf(-18, 0.9);
          form(g, `M${-226 + fx} ${-4.4 + fy}l8 0l-1.2 6.4l-5.6 0Z`, c(ink.stone, 0.95, 0.6), 0.4);
        }
      },
      moves: (g, t, from) => {
        const wave = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);

        // ── Pip, who learns to fly ──
        const way = (t - PIP.flies) / (PIP.lands - PIP.flies);
        if (way > 0 && way < 1) {
          g.save();
          g.beginPath();
          g.rect(GATE.x + 1, GATE.top + 1, GATE.w - 2, 60);
          g.clip();
          const path = (u: number): readonly [number, number] => [GATE.x + GATE.w + 12 - u * (GATE.w + 26), -49 - Math.sin(u * 2.7) * 14 + Math.sin(u * 19) * 2.2 * (1 - u * 0.6)];
          const [px, py] = path(way);
          for (let i = 1; i < 12; i++) {
            const [sx, sy] = path(way - i * 0.016);
            star(g, sx + 5, sy + Math.sin(i * 2.3) * 2.4 + i * 0.2, 1.5 * (1 - i / 12), pick("rgb(228,166,52)", "rgb(255,232,168)"), t * 2 + i, 0);
          }
          flying(g, px, py, Math.sin(way * 19 + 0.8) * 0.16 + 0.1 - way * 0.2, Math.sin(t * 7) * 1.1);
          g.restore();
        }
        const knocks = smooth((t - PIP.knocks) / 0.2) * smooth((PIP.back - 0.2 - t) / 0.5);
        const peeks = smooth((t - PIP.back) / 0.7) * (1 - smooth((t - PIP.ducks) / 0.7));
        const jumps = t > PIP.back ? Math.exp((PIP.back - t) * 2.6) * Math.sin((t - PIP.back) * 9) : 0;
        const well = smooth((t - PIP.green) / 0.9) * (1 - smooth((t - PIP.gone - 0.4) / 0.9));
        /** Something happened next door: whoever is near looks round. */
        const startled = smooth((t - PIP.back - 0.5) / 0.6) * smooth((PIP.back + 6.4 - t) / 1.2);
        const opens = 1 - smooth((t - PIP.back - 0.6) / 1) + smooth((t - PIP.ducks - 0.2) / 0.8);
        const shaking = smooth((t - PIP.shakes) / 0.3) * smooth((PIP.shakes + 1.5 - t) / 0.4);
        const hears = smooth((t - PIP.hears) / 0.6);

        STALLS.forEach((s, i) => {
          if (s.x < from) return;
          const m = s.x + STALL.w / 2;
          const tint = COATS[s.tint];
          const sways = wave(4 + (i % 3), i * 2.1);
          const ear = smooth(wave(11 + i, i) * 6 - 4.6);
          const lamp = s === PIPS ? (mix(AMBER, GREEN, well) as Rgb) : GREEN;
          g.save();
          // Nobody's antlers go through a post.
          g.beginPath();
          g.rect(s.x + 2.6, BEAM + 4, STALL.w - 5.2, STALL.door - BEAM - 4);
          g.clip();
          if (s === PIPS) shutter(g, s.x, Math.max(0, Math.min(1, opens)));
          at(g, m, 0, 1, () => {
            if (s.does === "looks") {
              const turns = i === 0 ? -startled : sways * 0.5;
              const [x, y] = [sways * 2.4 * (1 - startled) - 1 - (i === 0 ? startled * 3 : 0), STALL.door - 20 + wave(12, i) * 0.5];
              neck(g, tint, x, y);
              at(g, x, y - 3, 1, () => head(g, tint, { ear: Math.max(ear, i === 0 ? startled * 0.6 : 0), red: i === 0 ? 0.62 + 0.2 * wave(15) + startled * 0.18 : 0, shut: wave(10, i * 2) > 0.985 ? 1 : 0, turn: turns, lamp }), sways * 0.08 * (1 - startled) - (i === 0 ? startled * 0.12 : 0));
            } else if (s.does === "eats") {
              const bow = smooth((wave(4, i) + 0.5) * 1.2);
              const [x, y] = [-1, STALL.door - 19 + bow * 9];
              neck(g, tint, x, y);
              at(g, x, y - 3, 1, () => {
                head(g, tint, { ear, chew: Math.sin(t * 1.5 * TAU) * 0.5, lamp });
                if (bow < 0.6) for (const [a, b] of [[-5, 13], [-3.4, 15], [4, 14], [5.6, 11.6]]) draw(g, `M0 11.4L${a} ${b}`, 0.7, c(HAY, 0.95, 0.8));
              }, 0.06 * Math.sin((t / 3) * TAU));
            } else if (s.does === "sleeps") {
              // One eye opens at the noise. It is only Pip.
              const wakes = i === 2 ? smooth((t - PIP.back - 1) / 0.3) * smooth((PIP.back + 4.6 - t) / 0.4) : 0;
              const y = STALL.door - 6 + wave(12) * 0.5 - wakes * 3;
              at(g, -1, y, 1, () => head(g, tint, { shut: 1 - wakes, ear: wakes, turn: wakes, lamp }), 0.3 - wakes * 0.16);
              if (wakes < 0.1) for (let k = 0; k < 3; k++) {
                const u = ((t / 60) * 12 + k / 3) % 1;
                g.globalAlpha = smooth(u * 5) * smooth((1 - u) * 3) * (1 - wakes * 10);
                label(g, "z", 9 + u * 7 + k, y - 14 - u * 22, 4.4 + u * 3.6, light ? "rgb(70,90,140)" : "rgb(200,214,244)", "800 {} ui-rounded, system-ui, sans-serif");
                g.globalAlpha = 1;
              }
            } else {
              sign(g, 0, smooth((t - PIP.back + 0.5) / 0.5) * (1 - smooth((t - PIP.gone) / 0.6)), knocks * wave(420) * 0.05);
              if (peeks <= 0.01) return;
              const shiver = shaking * Math.sin(t * 34);
              const turn = hears > 0 ? -hears : startled * 0.8 * Math.sin((t - PIP.back) * 1.1) + wave(5) * 0.4 * (1 - startled);
              const [x, y] = [shiver * 1.6 + turn * 1.6, STALL.door - 17 * peeks + 14 * (1 - peeks) - jumps * 5 + wave(18) * 0.4];
              neck(g, tint, x, y);
              at(g, x, y - 3, 0.94, () => head(g, tint, { young: true, snow: 1 - smooth((t - PIP.shakes - 0.4) / 1), ear: Math.max(ear, hears), turn, shut: shaking > 0.4 || wave(13, 1) > 0.98 ? 1 : 0, chew: 0.4, lamp }), shiver * 0.16 + turn * 0.05);
              const flung = (t - PIP.shakes - 0.2) / 1.7;
              if (flung > 0 && flung < 1) for (let k = 0; k < 18; k++) {
                const q = seeded(k + 90);
                const [a, far, r] = [Math.PI * (0.95 + q() * 1.1), 8 + q() * 16, 0.8 + q() * 1.1];
                const u = Math.min(1, flung * (0.8 + q() * 0.4));
                disc(g, Math.cos(a) * far * smooth(u * 1.6), y - 16 + Math.sin(a) * far * smooth(u * 1.6) * 0.8 + u * u * 34, r * (1 - u * 0.4), light ? "#fff" : "rgb(232,238,252)", light ? 0.3 : 0);
              }
            }
          });
          g.restore();
          if (s === PIPS) lantern(g, m, lamp, 0.86 + 0.24 * wave(20) * (1 - well) + 0.6 * Math.max(0, 1 - Math.abs(t - PIP.green - 1) / 0.8));
          else if (!light) {
            // When it is back all of them are green, and the lamps say so to each other.
            const told = 1 - Math.abs(t - PIP.green - 1.4 - Math.abs(s.x - PIPS.x) / 90) / 0.7;
            if (told > 0) glow(g, m, -84, 24, GREEN, 0.6 * smooth(told));
          }
        });

        // ── The sleigh is polished until it shines ──
        const rub = (t / 60) * TAU * 45;
        const reach = 1.02 + Math.sin(rub) * 0.12;
        somebody(g, 98, -2, 18, elf(0), { near: reach, far: 0.5, lean: 0.01 });
        const [cx, cy] = handOf(18, reach);
        disc(g, 98 + cx + 0.4, -2 + cy, 2, white, 0.35, 1.5);
        disc(g, 98 + cx - 0.6, -2 + cy, 0.75, c(ink.skin, 0.9, 0.8), 0.2);
        const shineAt = (t / 7.5) % 1;
        if (shineAt < 0.5) for (const [a, b] of [[124, -31], [162, -23], [180, -21]]) star(g, a + shineAt * 6, b, 3 * Math.sin(shineAt * TAU), "rgba(255,255,255,.95)", shineAt * 3, 0);

        // ── The one who looks after them all ──
        const { x1, x2 } = ROUND;
        const leaves = Math.min(1, Math.max(0, (t - ROUND.looks) / (ROUND.far - ROUND.looks)));
        const returns = Math.min(1, Math.max(0, (t - ROUND.turns) / (ROUND.back - ROUND.turns)));
        const x = x1 + (x2 - x1) * (leaves - returns);
        const walks = (leaves > 0 && leaves < 1) || (returns > 0 && returns < 1);
        // It turns round at the far end, and once more when it has seen the sign.
        const face = t > ROUND.far + 5 && t < ROUND.back + 0.8 ? 1 : -1;
        const lifts = smooth((ROUND.looks - t) / 1) + smooth((t - ROUND.back - 0.8) / 1);
        const arm = 0.92 + lifts * 0.44;
        const wonders = lifts * (0.5 + 0.5 * wave(30));
        const [hx, hy] = handOf(17 * face, arm);
        const [lx, ly] = [x + hx, -1.4 + hy];
        if (x > from) {
          if (!light) {
            pool(g, lx - face, -1, 36, ink.lamp, 0.72, 6.4);
            const G = g.createRadialGradient(lx, ly + 4, 0, lx, ly + 4, 30);
            for (const [share, k] of [[0, 0.7], [0.24, 0.3], [1, 0]] as const) G.addColorStop(share, shine(ink.lamp, k));
            box(g, lx - 30, ly - 26, 60, Math.min(60, 26 - ly), G);
          }
          somebody(g, x, -1.4, 17 * face, elf(2), { near: arm, far: 0.2 + wonders * 0.24, step: walks ? Math.sin(t * TAU) * 0.6 : 0.1 });
          const swing = walks ? Math.sin(t * TAU) * 0.14 : wave(30) * 0.05;
          at(g, lx, ly, 1, () => {
            draw(g, "M-1.8 2.6Q0-1.6 1.8 2.6", 0.6, c(ink.line, 0.9, 0.3));
            plate(g, -2, 2.4, 4, 5.4, 0.8, light ? c(ink.cream) : "rgb(255,232,166)", 0.5);
            box(g, -2.5, 1.9, 5, 1.1, c(ink.line, 0.9, 0.3));
            box(g, -2.5, 7.4, 5, 1, c(ink.line, 0.9, 0.3));
          }, swing);
          disc(g, lx, ly, 0.8, c(ink.skin, 0.9, 0.84), 0.2);
        }
        // Dust of hay in the light.
        const q = seeded(29);
        for (let i = 0; i < 30; i++) {
          const [x0, y0, k] = [RIGHT - q() * 460, q(), q()];
          const y = -84 + ((y0 + (t / 60) * (1 + Math.floor(k * 3))) % 1) * 78;
          if (x0 > from) disc(g, x0 + wave(3, i) * 5, y, 0.35 + k * 0.3, light ? "rgba(196,150,60,.55)" : "rgba(255,220,150,.34)", 0);
        }
        cord(g, [GATE.x, GATE.top + 1], [GATE.x + GATE.w, GATE.top + 1], 5, light ? null : t, { tints: CANDLES });
        barrow(g, 75);
      },
    },
  };
};
