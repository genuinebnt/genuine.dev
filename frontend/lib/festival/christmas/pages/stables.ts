import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

const FLOOR = -5;
/** The stalls: each has a door, a name and a lamp that says how its reindeer is. */
const STALL = { w: 46, door: -23 };
type Deer = { x: number; name: string; tint: number; does: "eats" | "looks" | "sleeps" | "out" };
const STALLS: readonly Deer[] = [
  { x: 24, name: "OLE", tint: 0, does: "looks" }, { x: -24, name: "EDDA", tint: 1, does: "eats" }, { x: -72, name: "NILS", tint: 2, does: "sleeps" }, { x: -120, name: "RUNA", tint: 0, does: "looks" },
  { x: -262, name: "PIP", tint: 1, does: "out" }, { x: -310, name: "ASKE", tint: 2, does: "eats" }, { x: -358, name: "LIV", tint: 1, does: "looks" }, { x: -406, name: "TOR", tint: 0, does: "looks" },
  { x: -560, name: "SNØ", tint: 2, does: "looks" }, { x: -608, name: "BO", tint: 1, does: "sleeps" }, { x: -656, name: "MAJ", tint: 0, does: "eats" },
];

/** Status: the stables an hour before they leave. A lamp over every stall is green when all is well there. */
export const stables: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, stars, somebody, elf, fir, white, window, snowOn, cord, star } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const gold = c(ink.gold, 0.98, 0.94);
  const COATS: readonly Rgb[] = [mix(ink.wood, ink.bark, 0.3), mix(ink.wood, ink.cream, 0.36), mix(ink.bark, ink.stone, 0.24)];

  // ── The stable ──
  const barn = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -124, 0, FLOOR);
    G.addColorStop(0, c(mix(ink.bark, ink.dusk, 0.2), 0.56, 0.26));
    G.addColorStop(1, c(mix(ink.wood, ink.gold, 0.4), 0.5, 0.46));
    box(g, from, -124, RIGHT - from, 124, G);
    for (let x = Math.ceil(from / 8.6) * 8.6; x < RIGHT; x += 8.6) box(g, x, -124, 0.6, 118, shine(ink.bark, light ? 0.24 : 0.42));
    // Hay in the loft, all along, and what holds it up.
    box(g, from, -88, RIGHT - from, 3.4, wood(1, ink.bark));
    const q = seeded(3);
    let d = `M${from}-88`;
    for (let x = from; x <= RIGHT + 7; x += 7) d += `L${x} ${(-101 - q() * 7 - Math.sin(x * 0.03) * 5).toFixed(1)}`;
    form(g, `${d}L${RIGHT}-88Z`, c([222, 184, 98], 0.92, 0.6), 0);
    for (let x = from; x < RIGHT; x += 2.6) draw(g, `M${x} ${-89 - q() * 12}l${(q() - 0.5) * 9} ${-3 + q() * 5}`, 0.7, c(mix([222, 184, 98], q() < 0.5 ? ink.bark : ink.cream, 0.36), 0.94, 0.7));
    for (let x = Math.ceil(from / 13) * 13; x < RIGHT; x += 13) if (q() < 0.5) draw(g, `M${x}-85l${(q() - 0.5) * 4} ${3 + q() * 5}`, 0.7, c([222, 184, 98], 0.94, 0.7));
    box(g, from, -122, RIGHT - from, 5, wood(1, ink.bark));
    box(g, from, FLOOR, RIGHT - from, -FLOOR, c(mix(ink.wood, ink.gold, 0.4), 0.8, 0.42));
    for (let x = from; x < RIGHT; x += 3.4) draw(g, `M${x} ${FLOOR + 1 + q() * 3.4}l${3 + q() * 5} ${(q() - 0.5) * 2}`, 0.6, c([222, 184, 98], 0.9, 0.6));
  };
  const post = (g: Pen, x: number) => {
    box(g, x - 2.6, -118, 5.2, 118 + FLOOR, wood(1, ink.bark));
    form(g, `M${x}-72L${x - 15}-86L${x + 15}-86Z`, wood(1, ink.bark), 0);
  };

  // ── Those who live here, seen over their doors ──
  const antlers = (g: Pen, small = 1) => {
    for (const [s, k] of [[-1, 0.8], [1, 1]] as const) {
      const d = `M${s * 1.4}-8C${s * 3}-15 ${s * 10}-15 ${s * 9.4}-24M${s * 4.6}-13.4C${s * 5}-17 ${s * 3.6}-19 ${s * 3.4}-22M${s * 8.6}-16.4C${s * 12}-17 ${s * 14}-19 ${s * 14}-22`;
      at(g, 0, 0, small, () => (draw(g, d, 2.5), draw(g, d, 1.6, c(mix(ink.cream, ink.wood, 0.4), 1 * k, 0.92 * k))));
    }
  };
  /** A reindeer's head and neck from the front quarter. `down` from 0 to 1 is into the hay, `red` is how bright its nose is. */
  const head = (g: Pen, tint: Rgb, { ear = 0, shut = 0, red = 0, chew = 0 }) => {
    const fur = c(tint, 0.95, 0.82);
    antlers(g);
    for (const s of [-1, 1]) at(g, s * 5, -4.6, 1, () => form(g, `M0 0C${s * 3}-4 ${s * 8}-4.6 ${s * 10}-2.6C${s * 8} 1 ${s * 3} 2.4 0 1.6Z`, fur, 0.5), s * (0.14 + ear * (s > 0 ? 0.5 : 0.2)));
    form(g, "M-6-3C-6.4-9 6.4-9 6-3C6 2 4.4 6 4.2 10C4 14-4 14-4.2 10C-4.4 6-6 2-6-3Z", fur, 0.6);
    form(g, "M-4.2 9C-4 5.4 4 5.4 4.2 9C4.4 14.4-4.4 14.4-4.2 9Z", c(mix(tint, ink.cream, 0.6), 0.96, 0.86), 0);
    for (const s of [-1, 1]) {
      if (shut > 0.5) draw(g, `M${s * 4.6}-1.4q${-s * 1.2} 1 ${-s * 2.6} .2`, 0.7);
      else (disc(g, s * 3.7, -1.6, 1.25, "#15131b", 0), disc(g, s * 3.7 + 0.4, -2, 0.4, "#fff", 0));
    }
    if (red) (glow(g, 0, 8.6, 17, [255, 70, 60], (light ? 0.4 : 0.8) * red), disc(g, 0, 8.6, 2.5, `rgb(${mix([170, 40, 44], [255, 86, 76], red).map(Math.round)})`, 0.4, 2), disc(g, -0.8, 7.8, 0.6, "rgba(255,255,255,.85)", 0));
    else disc(g, 0, 8.8, 1.9, c(ink.line, 0.95, 0.2), 0.3, 1.4);
    draw(g, `M-1.8 ${11.6 + chew}q1.8 ${1.2 - chew} 3.6 0`, 0.5);
  };
  const neck = (g: Pen, tint: Rgb, x: number, y: number) => form(g, `M${x - 4} ${y}C${x - 6} ${y + 10} -14 ${STALL.door - 4} -15 ${STALL.door + 6}L15 ${STALL.door + 6}C13 ${STALL.door - 6} ${x + 7} ${y + 10} ${x + 4} ${y}Z`, c(mix(tint, ink.cream, 0.16), 0.95, 0.78), 0.6);
  const inside = (g: Pen, { x }: Deer) => {
    box(g, x + 1, -85, STALL.w - 2, 80, c(ink.bark, 0.6, 0.28));
    if (!light) glow(g, x + STALL.w / 2, -56, 26, ink.lamp, 0.3);
    // A rack of hay on its wall.
    form(g, `M${x + 5}-66L${x + 41}-66L${x + 36}-52L${x + 10}-52Z`, c([222, 184, 98], 0.7, 0.4), 0);
    for (let v = 8; v < 42; v += 5) draw(g, `M${x + v}-67L${x + v * 0.86 + 3}-51`, 0.8, wood(0.9, ink.bark));
  };
  const door = (g: Pen, { x, name, does }: Deer) => {
    const [y, w] = [STALL.door, STALL.w];
    plate(g, x + 2.6, y, w - 5.2, FLOOR - y, 0.6, c(ink.red, 0.9, 0.62), 0.7);
    draw(g, `M${x + 5} ${FLOOR - 2}L${x + w - 5} ${y + 3}M${x + 5} ${y + 3}L${x + w - 5} ${FLOOR - 2}`, 1.6, c(ink.cream, 0.95, 0.6));
    for (const v of [y, FLOOR - 2.4]) box(g, x + 2.6, v, w - 5.2, 2.4, c(ink.cream, 0.95, 0.6));
    plate(g, x + w / 2 - name.length * 2.5 - 3, y + 4.6, name.length * 5 + 6, 8, 1, gold, 0.5);
    label(g, name, x + w / 2, y + 8.8, 5.6, "rgb(72,42,26)", "800 {} ui-serif, Georgia, serif");
    if (does === "out") label(g, "back soon", x + w / 2, y + 15, 3.6, light ? "rgb(255,240,214)" : "rgb(240,220,196)", "italic 700 {} ui-serif, Georgia, serif");
  };
  const lantern = (g: Pen, x: number, ok: number) => {
    const tint: Rgb = mix([246, 178, 60], [78, 206, 120], ok);
    glow(g, x, -77, light ? 9 : 18, tint, light ? 0.5 : 0.8);
    draw(g, `M${x}-85L${x}-81.6`, 0.7);
    plate(g, x - 2.6, -81.4, 5.2, 7.4, 1.4, shine(tint, 1), 0.5);
    box(g, x - 3.2, -82.4, 6.4, 1.6, c(ink.line, 0.92, 0.4));
    box(g, x - 3.2, -74.4, 6.4, 1.4, c(ink.line, 0.92, 0.4));
  };

  // ── The sleigh, and the gate behind it ──
  const gate = (g: Pen) => {
    g.save();
    g.beginPath();
    g.rect(94, -80, 122, 80);
    g.clip();
    const G = g.createLinearGradient(0, -80, 0, 0);
    G.addColorStop(0, light ? "rgb(150,190,230)" : "rgb(20,30,74)");
    G.addColorStop(1, light ? "rgb(238,242,250)" : "rgb(96,96,158)");
    box(g, 94, -80, 122, 80, G);
    if (light) disc(g, 180, -56, 7, "rgba(255,246,214,.95)", 0);
    else {
      stars(g, 94, 216, -40);
      glow(g, 180, -56, 26, [236, 236, 255], 0.5);
      disc(g, 180, -56, 8, "rgb(250,246,228)", 0);
    }
    for (const [x, h] of [[104, 26], [118, 34], [200, 38], [212, 28]] as const) fir(g, seeded(x), x, -10, h, pick(0.6, 0.4));
    form(g, "M94 0L94-12Q124-20 154-12T216-14L216 0Z", white, 0);
    g.restore();
    for (const x of [90, 213]) box(g, x, -84, 5, 80, wood(1, ink.bark));
    box(g, 88, -86, 132, 5, wood(1, ink.bark));
    // The doors stand open.
    for (const [x, way] of [[90, -1], [218, 1]] as const) form(g, `M${x}-81L${x + way * 14}-86L${x + way * 14} 0L${x}-4Z`, c(ink.red, 0.78, 0.5), 0.6);
  };
  const sleigh = (g: Pen) => at(g, 156, -1, 1, () => {
    if (!light) glow(g, 0, -20, 48, ink.lamp, 0.36);
    draw(g, "M-46-1L34-1C47-1 48-14 39-15", 2.8, gold);
    for (const x of [-32, -6, 20]) draw(g, `M${x}-1.6L${x + 2}-9`, 2, gold);
    form(g, "M-46-34C-50-37-54-33-50-29C-44-22-44-12-34-9L26-9C36-9 42-15 42-24C36-20 27-20 21-25C15-30 5-28-2-24L-18-24C-26-25-28-40-46-34Z", c(ink.red, 0.96, 0.8), 0.9);
    draw(g, "M-43-29C-36-26-37-15-29-13L24-13C31-13 36-16 38-20", 1, gold);
    for (const [x, y] of [[-22, -18.4], [-8, -18.4], [6, -18.4], [20, -18]]) star(g, x, y, 2.6, gold, 0, 0.3);
    form(g, "M-46-36C-40-40-32-38-29-32L-32-30C-35-34-40-35-45-33Z", white, 0.45);
    // The seat, and the list on it.
    form(g, "M-18-24C-16-31-6-32-2-24Z", c(ink.pine, 0.94, 0.7), 0.5);
    form(g, "M-13-30L-3-31L-1-22C-2-14 2-10-1-6L-8-6C-6-12-10-18-11-24Z", c(ink.cream, 1, 0.9), 0.4);
    for (let y = -28; y < -9; y += 3) draw(g, `M-9 ${y}l5-.4`, 0.5);
  });

  return {
    beside: {
      view: (g, from) => {
        barn(g, from);
        for (const s of STALLS) if (s.x + STALL.w > from) inside(g, s);
        gate(g);
        for (const x of new Set(STALLS.flatMap(({ x }) => [x, x + STALL.w]))) if (x > from) post(g, x);
        // Between the stalls: harness with bells, a window, bales.
        for (const x of [-198, -494]) {
          if (x < from) continue;
          window(g, x, -70, 26, 26, 0.12, [140, 170, 230]);
          snowOn(g, `M${x + 1}-45Q${x + 12}-49 ${x + 25}-45.6`, 2.4);
          for (const v of [x - 1.4, x + 12, x + 25]) box(g, v, -71.4, 2.2, 28.6, wood(1, ink.cream));
          for (const y of [-71.4, -45]) box(g, x - 1.4, y, 28.8, 2.2, wood(1, ink.cream));
          for (let i = 0; i < 3; i++) {
            const hx = x - 12 + i * 60 * (i % 2) - i * 4;
            if (i === 1) continue;
            draw(g, `M${hx}-66C${hx - 7}-52 ${hx - 5}-38 ${hx}-38C${hx + 5}-38 ${hx + 7}-52 ${hx}-66`, 2, c(ink.bark, 0.95, 0.7));
            for (const [a, b] of [[-4.6, -46], [0, -38], [4.6, -46]]) disc(g, hx + a, b, 1.7, gold, 0.4);
          }
          for (const [bx, by] of [[0, 0], [26, 0], [13, -13]]) {
            plate(g, x - 4 + bx, FLOOR - 13 + by, 25, 13, 1.4, c([222, 184, 98], 0.95, 0.66), 0.5);
            for (const v of [7, 17]) box(g, x - 4 + bx + v, FLOOR - 13 + by, 1, 13, c(ink.red, 0.9, 0.7));
          }
        }
        sleigh(g);
        const small = 18;
        somebody(g, 216, -1, -small, elf(3), { near: 1.1, far: 0.9 });
        if (from < -230) somebody(g, -209, FLOOR + 4, -small, elf(1), { near: 1, far: 0.7, step: 0.4 });
      },
      moves: (g, t, from) => {
        STALLS.forEach((s, i) => {
          if (s.x < from) return;
          const m = s.x + STALL.w / 2;
          const tint = COATS[s.tint];
          const wave = Math.sin((t / 60) * TAU * (4 + (i % 3)) + i * 2.1);
          const ear = smooth(Math.sin((t / 60) * TAU * (11 + i) + i) * 6 - 4.6);
          at(g, m, 0, 1, () => {
            if (s.does === "looks") {
              const [x, y] = [wave * 2.4 - 1, STALL.door - 20 + Math.sin((t / 60) * TAU * 12 + i) * 0.5];
              neck(g, tint, x, y);
              at(g, x, y - 3, 1, () => head(g, tint, { ear, red: i === 0 ? 0.7 + 0.3 * Math.sin((t / 60) * TAU * 15) : 0, shut: Math.sin((t / 60) * TAU * 10 + i * 2) > 0.985 ? 1 : 0 }), wave * 0.1);
            } else if (s.does === "eats") {
              const bow = smooth((Math.sin((t / 60) * TAU * 4 + i) + 0.5) * 1.2);
              const [x, y] = [-1, STALL.door - 19 + bow * 9];
              neck(g, tint, x, y);
              at(g, x, y - 3, 1, () => {
                head(g, tint, { ear, chew: Math.sin(t * 1.5 * TAU) * 0.5 });
                if (bow < 0.6) for (const [a, b] of [[-5, 13], [-3.4, 15], [4, 14], [5.6, 11.6]]) draw(g, `M0 11.4L${a} ${b}`, 0.7, c([222, 184, 98], 0.95, 0.8));
              }, 0.06 * Math.sin((t / 3) * TAU));
            } else if (s.does === "sleeps") {
              const y = STALL.door - 6 + Math.sin((t / 60) * TAU * 12) * 0.5;
              at(g, 2, y, 1, () => head(g, tint, { ear: 0, shut: 1 }), 0.3);
              for (let k = 0; k < 3; k++) {
                const u = ((t / 60) * 12 + k / 3) % 1;
                g.globalAlpha = smooth(u * 5) * smooth((1 - u) * 3);
                label(g, "z", 13 + u * 8 + k, y - 12 - u * 22, 4 + u * 3.4, light ? "rgb(70,90,140)" : "rgb(200,214,244)", "800 {} ui-rounded, system-ui, sans-serif");
                g.globalAlpha = 1;
              }
            }
          });
          door(g, s);
          // The one that is not in its stall is the only one that is not green, until it is back.
          lantern(g, m, s.does === "out" ? 0.16 + 0.16 * Math.sin((t / 60) * TAU * 20) : 1);
        });
        // The sleigh is polished until it shines.
        const rub = (t / 60) * TAU * 45;
        const [rx, ry] = [118 + Math.sin(rub) * 2.6, -22 + Math.cos(rub) * 2];
        somebody(g, 104, -1, 18, elf(0), { near: 1.02 + Math.sin(rub) * 0.12, far: 0.4 });
        disc(g, rx, ry, 1.9, white, 0.35, 1.3);
        const shineAt = (t / 7.5) % 1;
        if (shineAt < 0.5) for (const [a, b] of [[126, -28], [150, -20], [182, -18]]) star(g, a + shineAt * 6, b, 3 * Math.sin(shineAt * TAU), "rgba(255,255,255,.95)", shineAt * 3, 0);
        // Another lets the lantern go round and looks in on everybody.
        const u = (t / 60) % 1;
        const there = u < 0.5;
        const x = -170 + 240 * (there ? smooth(u * 2.4 - 0.1) : 1 - smooth((u - 0.5) * 2.4 - 0.1));
        const going = Math.abs(Math.sin(u * TAU)) > 0.24;
        // It turns round at both ends, and the lantern swings over with it.
        const hand = Math.max(-1, Math.min(1, Math.sin(u * TAU) * 24));
        const way = hand < 0 ? -1 : 1;
        if (!light) glow(g, x + hand * 9, -14, 34, ink.lamp, 0.6);
        somebody(g, x, -0.6, 18 * way, elf(2), { near: 0.95, far: 0.2, step: going ? Math.sin(t * TAU) * 0.6 : 0.1 });
        plate(g, x + hand * 9 - 1.8, -12.4, 3.6, 5, 0.8, light ? c(ink.cream) : "rgb(255,226,150)", 0.5);
        // Dust of hay in the light.
        const q = seeded(29);
        for (let i = 0; i < 34; i++) {
          const [x0, y0, k] = [RIGHT - q() * 460, q(), q()];
          const y = -84 + ((y0 + (t / 60) * (1 + Math.floor(k * 3))) % 1) * 78;
          if (x0 > from) disc(g, x0 + Math.sin((t / 60) * TAU * 3 + i) * 5, y, 0.4 + k * 0.3, light ? "rgba(255,250,230,.9)" : "rgba(255,220,150,.4)", 0);
        }
        cord(g, [94, -80], [216, -80], 7, t, { tints: CANDLES });
      },
    },
  };
};
