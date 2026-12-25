import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The edge of the table, and the house that is being finished. */
const TABLE = -10;
const HOUSE = { x: 92, w: 92 };
/** The sieve goes over the roofs and back twice a minute. */
const SIEVE = { x: 56, y: -98, reach: 92, rounds: 2 };

type Sweet = "gum" | "stripe" | "heart" | "star";

/** A topic: a whole town of gingerbread on the kitchen table, with a street for everything that belongs together. */
export const gingerbread: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, snowOn, star } = festive(look);
  const { form, draw, disc, plate, at } = pens;
  const DOUGH: Rgb = pick([186, 118, 66], [150, 96, 62]);
  const dough = (k: number, tint: Rgb = DOUGH) => c(tint, k, k * 0.86);
  const icing = light ? "#fffdf8" : "rgb(232,224,226)";
  const lines = (g: Pen, d: string, width = 1.1) => draw(g, d, width, icing);
  const WARM: Rgb = [255, 196, 104];

  // ── The kitchen, out of focus behind it ──
  const kitchen = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, TABLE);
    G.addColorStop(0, c(pick([214, 226, 226], [54, 60, 86]), 0.8, 0.6));
    G.addColorStop(1, c(pick([248, 232, 214], [120, 86, 82]), 0.8, 0.62));
    box(g, from, -124, RIGHT - from, 124, G);
    // Tiles, and a rail with everything on hooks.
    for (let y = -112; y < -20; y += 13) box(g, from, y, RIGHT - from, 0.6, shine(ink.cloth, light ? 0.7 : 0.1));
    for (let x = Math.ceil(from / 13) * 13; x < RIGHT; x += 13) box(g, x, -122, 0.6, 104, shine(ink.cloth, light ? 0.7 : 0.1));
    for (let x = FARTHEST; x < RIGHT; x += 260) {
      if (x + 230 < from) continue;
      const soft = (tint: Rgb, k = 1) => c(tint, 0.34 * k, 0.32 * k);
      box(g, x + 20, -103, 150, 2.4, soft(ink.line));
      [ink.brick, ink.stone, ink.gold].forEach((tint, i) => (box(g, x + 36 + i * 30, -101, 1.6, 9, soft(ink.line)), form(g, `M${x + 27 + i * 30}-92L${x + 47 + i * 30}-92Q${x + 46 + i * 30}-78 ${x + 37 + i * 30}-78T${x + 27 + i * 30}-92Z`, soft(tint), 0)));
      for (let i = 0; i < 4; i++) box(g, x + 128 + i * 9, -101, 1.4, 18 + (i % 2) * 5, soft(ink.wood));
      // A window, with snow against it.
      box(g, x + 190, -108, 46, 66, light ? "rgba(190,216,240,.8)" : "rgba(40,58,110,.9)");
      form(g, `M${x + 190}-42L${x + 190}-56Q${x + 204}-66 ${x + 214}-57T${x + 236}-60L${x + 236}-42Z`, light ? "rgba(255,255,255,.95)" : "rgba(170,188,226,.7)", 0);
      for (const v of [188, 211.6, 234]) box(g, x + v, -109, 2.6, 68, c(ink.cream, 0.8, 0.4));
      for (const y of [-109, -78, -43]) box(g, x + 188, y, 49, 2.6, c(ink.cream, 0.8, 0.4));
    }
  };
  const table = (g: Pen, from: number) => {
    const wood = c(mix(ink.wood, ink.gold, 0.24), 0.92, 0.62);
    box(g, from, TABLE, RIGHT - from, 12, wood);
    for (let x = Math.ceil(from / 70) * 70; x < RIGHT; x += 70) draw(g, `M${x} ${TABLE + 4}q30 2 58 0`, 0.5, shine(ink.bark, 0.35));
    box(g, from, TABLE, RIGHT - from, 0.8, shine(ink.cream, light ? 0.6 : 0.25));
    // Sugar that has missed the roofs.
    const q = seeded(9);
    let d = `M${from} ${TABLE + 0.6}`;
    for (let x = from; x <= RIGHT; x += 9) d += `L${x.toFixed(1)} ${(TABLE - 1.2 - q() * 1.6).toFixed(1)}`;
    form(g, `${d}L${RIGHT} ${TABLE + 0.6}Z`, icing, 0);
    for (let i = 0; i < 150; i++) disc(g, FARTHEST + q() * (RIGHT - FARTHEST), TABLE + 1.6 + q() ** 2 * 7, 0.35 + q() * 0.4, icing, 0);
  };

  // ── What a house of it is made of ──
  const sweet = (g: Pen, kind: Sweet, x: number, y: number, r: number, i: number) => {
    const tint = [ink.red, ink.gold, ink.pine, ink.blue, ink.plum][i % 5];
    if (kind === "gum") (form(g, `M${x - r} ${y}C${x - r} ${y - r * 1.5} ${x + r} ${y - r * 1.5} ${x + r} ${y}Z`, c(tint, 0.94, 0.86), 0.4), disc(g, x - r * 0.3, y - r * 0.6, r * 0.18, "rgba(255,255,255,.8)", 0));
    else if (kind === "star") star(g, x, y, r, c(tint, 0.96, 0.9), 0, 0.35);
    else if (kind === "heart") at(g, x, y, r / 4, () => form(g, "M0 4C-6-.4-4-4.6-1.6-4C-.6-3.8 0-2.8 0-2.2C0-2.8.6-3.8 1.6-4C4-4.6 6-.4 0 4Z", c(tint, 0.96, 0.9), 0.4));
    else {
      disc(g, x, y, r, "#fff", 0.4);
      for (let a = 0; a < 3; a++) draw(g, `M${x} ${y}Q${x + Math.cos((a * TAU) / 3) * r * 0.7 - Math.sin((a * TAU) / 3) * r * 0.3} ${y + Math.sin((a * TAU) / 3) * r * 0.7 + Math.cos((a * TAU) / 3) * r * 0.3} ${x + Math.cos((a * TAU) / 3) * r} ${y + Math.sin((a * TAU) / 3) * r}`, r * 0.42, c(ink.red, 0.95, 0.88));
    }
  };
  /** Canes of red and white sugar. */
  const cane = (g: Pen, x: number, foot: number, h: number, way = 1) => {
    const d = `M${x} ${foot}L${x} ${foot - h + 4}C${x} ${foot - h - 2} ${x + way * 7} ${foot - h - 2} ${x + way * 7} ${foot - h + 4}`;
    draw(g, d, 3.4);
    draw(g, d, 2.5, "#fff");
    g.save();
    g.setLineDash([2, 2.4]);
    draw(g, d, 2.5, c(ink.red, 0.96, 0.9));
    g.restore();
  };
  const pane = (g: Pen, x: number, y: number, w: number, h: number) => {
    if (!light) glow(g, x + w / 2, y + h / 2, Math.max(w, h) * 1.5, WARM, 0.5);
    plate(g, x, y, w, h, w * 0.2, light ? "rgb(255,214,132)" : "rgb(255,204,116)", 0.35);
    lines(g, `M${x + w / 2} ${y}L${x + w / 2} ${y + h}M${x} ${y + h / 2}L${x + w} ${y + h / 2}`, 0.8);
    lines(g, `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`, 1);
  };
  /** Icing that has run over an edge and has set. */
  const drips = (g: Pen, x1: number, x2: number, y: number, seed: number) => {
    const q = seeded(seed);
    let d = `M${x1} ${y - 1.6}`;
    for (let x = x1; x < x2 - 0.1; ) {
      const w = Math.min(x2 - x, 3 + q() * 2.4);
      d += `L${x} ${y}C${x} ${y + 1.6 + q() * 4} ${x + w} ${y + 1.6 + q() * 4} ${x + w} ${y}`;
      x += w;
    }
    form(g, `${d}L${x2} ${y - 1.6}Z`, icing, 0.3);
  };
  const cottage = (g: Pen, x: number, w: number, h: number, i: number) => at(g, x, TABLE, 1, () => {
    const [eave, m] = [-h * 0.52, w / 2];
    if (i % 3 === 1) plate(g, w * 0.68, -h * 0.96, w * 0.14, h * 0.4, 0.4, dough(0.8), 0.5);
    form(g, `M0 0L0 ${eave}L${m} ${-h}L${w} ${eave}L${w} 0Z`, dough(0.94 - (i % 3) * 0.08), 0.6);
    form(g, `M-3 ${eave + 2}L${m} ${-h - 2.4}L${w + 3} ${eave + 2}L${w + 0.6} ${eave + 4.4}L${m} ${-h + 3}L-.6 ${eave + 4.4}Z`, dough(0.8, mix(DOUGH, ink.bark, 0.4)), 0.5);
    snowOn(g, `M-2.6 ${eave + 1.4}L${m} ${-h - 2.4}L${w + 2.6} ${eave + 1.4}`, 2.2);
    for (let k = 1; k < 5; k++) for (const s of [-1, 1]) sweet(g, "gum", m + s * (w / 2) * (k / 4.8), -h - 2.6 + (h + eave) * (k / 4.8), 1.7, k + i);
    lines(g, `M${w * 0.06} ${eave + 6}q${w * 0.11} 5 ${w * 0.22} 0t${w * 0.22} 0t${w * 0.22} 0t${w * 0.22} 0`, 0.9);
    pane(g, w * 0.14, -h * 0.34, w * 0.2, h * 0.16);
    pane(g, w * 0.66, -h * 0.34, w * 0.2, h * 0.16);
    pane(g, m - w * 0.08, -h * 0.72, w * 0.16, h * 0.13);
    form(g, `M${m - w * 0.1} 0L${m - w * 0.1} ${-h * 0.24}C${m - w * 0.1} ${-h * 0.36} ${m + w * 0.1} ${-h * 0.36} ${m + w * 0.1} ${-h * 0.24}L${m + w * 0.1} 0Z`, dough(0.8, ink.bark), 0.4);
    lines(g, `M${m - w * 0.12} 0L${m - w * 0.12} ${-h * 0.24}C${m - w * 0.12} ${-h * 0.38} ${m + w * 0.12} ${-h * 0.38} ${m + w * 0.12} ${-h * 0.24}L${m + w * 0.12} 0`, 1);
    sweet(g, (["heart", "stripe", "star"] as const)[i % 3], m, -h * 0.47, 2.8, i);
    lines(g, `M0 0L0 ${eave + 4}M${w} 0L${w} ${eave + 4}`, 1.3);
  });
  const church = (g: Pen, x: number) => at(g, x, TABLE, 1, () => {
    form(g, "M24 0L24-36L46-54L68-36L68 0Z", dough(0.9), 0.6);
    snowOn(g, "M22-34L46-55L70-34", 2.4);
    for (const v of [33, 45, 57]) pane(g, v, -26, 5, 13);
    form(g, "M0 0L0-62L12-98L24-62L24 0Z", dough(0.98), 0.6);
    form(g, "M-3-60L12-101L27-60L24-60L12-93L0-60Z", dough(0.82, mix(DOUGH, ink.bark, 0.4)), 0.45);
    snowOn(g, "M-2.4-61L12-101L26.4-61", 2.2);
    pane(g, 8, -54, 8, 10);
    sweet(g, "stripe", 12, -34, 5, 0);
    for (let i = 0; i < 5; i++) lines(g, `M${2 + i * 4}-22q2 3.4 4 0`, 0.9);
    form(g, "M6 0L6-10C6-16 18-16 18-10L18 0Z", dough(0.8, ink.bark), 0.4);
    star(g, 12, -104, 4, c(ink.gold, 0.98, 0.94));
  });
  const tree = (g: Pen, x: number, h: number, tint: Rgb = ink.pine) => at(g, x, TABLE, h / 40, () => {
    // A cone of iced biscuits, the largest at the bottom.
    for (let i = 0; i < 6; i++) {
      const [w, y] = [15 - i * 2.3, -i * 6.2];
      form(g, `M${-w} ${y}Q0 ${y + 3.4} ${w} ${y}L${w * 0.62} ${y - 6.8}Q0 ${y - 5} ${-w * 0.62} ${y - 6.8}Z`, c(tint, 0.92 - i * 0.03, 0.72), 0.5);
      lines(g, `M${-w + 0.6} ${y}Q0 ${y + 3} ${w - 0.6} ${y}`, 1.4);
      if (i % 2) disc(g, w * 0.4, y - 2, 1, c(ink.red, 0.96, 0.9), 0.2);
    }
    star(g, 0, -40, 3.6, c(ink.gold, 0.98, 0.94));
  });
  /** One of those who live here. They are biscuits too. */
  const man = (g: Pen, x: number, s: number, i: number, wave = 0) => at(g, x, TABLE, s / 20, () => {
    const paint = dough(1);
    for (const v of [-1, 1]) (draw(g, `M${v * 1.4}-7L${v * 3.2}-1.6`, 4.4), draw(g, `M${v * 1.4}-7L${v * 3.2}-1.6`, 3.4, paint));
    const arm = (d: string) => (draw(g, d, 4.2), draw(g, d, 3.2, paint));
    arm("M-2-11.6L-6-9.4");
    arm(`M2-11.6L6 ${-9.4 - wave * 6}`);
    disc(g, 0, -9.4, 3.4, paint, 0.5, 4.2);
    disc(g, 0, -16, 3.7, paint, 0.5);
    for (const v of [-1.3, 1.3]) disc(g, v, -16.8, 0.5, icing, 0);
    lines(g, "M-1.6-14.8Q0-13.4 1.6-14.8M-3.4-2.4L-5-2M3.4-2.4L5-2", 0.7);
    for (const y of [-11.6, -8.8, -6.2]) disc(g, 0, y, 0.7, c([ink.red, ink.pine, ink.blue][i % 3], 0.98, 0.92), 0);
    if (i % 2) form(g, "M0-13L-2.8-14.2L-2.8-11.6ZM0-13L2.8-14.2L2.8-11.6Z", c(ink.red, 0.96, 0.9), 0.25);
  });
  /** The big one, that is not finished: one side of the roof has its icing, the other is still being done. */
  const manor = (g: Pen) => at(g, HOUSE.x, TABLE, 1, () => {
    const { w } = HOUSE;
    plate(g, w - 28, -86, 13, 30, 0.6, dough(0.86), 0.6);
    lines(g, `M${w - 28}-79L${w - 15}-79M${w - 28}-72L${w - 15}-72M${w - 28}-65L${w - 15}-65M${w - 21}-86L${w - 21}-79M${w - 24}-79L${w - 24}-72M${w - 18}-79L${w - 18}-72`, 0.7);
    snowOn(g, `M${w - 29}-86.6L${w - 14}-86.6`, 2.8);
    form(g, `M4 0L4-44L${w - 4}-44L${w - 4} 0Z`, dough(0.96), 0.7);
    form(g, `M-6-42L12-76L${w - 12}-76L${w + 6}-42Z`, dough(0.84, mix(DOUGH, ink.bark, 0.36)), 0.7);
    // Tiles of sugar on it, half of them laid.
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - (r % 2); i++) {
      const [y, half] = [-46 - r * 8, w / 2 + 2 - r * 4.2];
      const x = w / 2 - half + (i + 0.5 + (r % 2) * 0.5) * ((half * 2) / 9);
      if (i + r * 0.6 < 6) form(g, `M${x - 4.6} ${y - 4}L${x - 4.6} ${y}Q${x} ${y + 5} ${x + 4.6} ${y}L${x + 4.6} ${y - 4}Z`, c([ink.red, ink.cream, ink.pine][(i + r) % 3], 0.92, 0.8), 0.4);
    }
    snowOn(g, `M11-76L${w * 0.7}-76`, 3.6);
    drips(g, -7, w + 7, -41, 5);
    // Its gable, over the door.
    form(g, `M${w / 2 - 17} 0L${w / 2 - 17}-46L${w / 2}-66L${w / 2 + 17}-46L${w / 2 + 17} 0Z`, dough(1), 0.7);
    snowOn(g, `M${w / 2 - 20}-43L${w / 2}-67L${w / 2 + 20}-43`, 3);
    sweet(g, "stripe", w / 2, -47, 5.4, 0);
    for (const s of [-1, 1]) sweet(g, "gum", w / 2 + s * 11, -36, 2.4, s + 2);
    lines(g, `M${w / 2 - 14}-34q3.5 5 7 0t7 0t7 0t7 0`, 1);
    form(g, `M${w / 2 - 8} 0L${w / 2 - 8}-17C${w / 2 - 8}-27 ${w / 2 + 8}-27 ${w / 2 + 8}-17L${w / 2 + 8} 0Z`, c(ink.red, 0.9, 0.7), 0.6);
    lines(g, `M${w / 2 - 9.4} 0L${w / 2 - 9.4}-17C${w / 2 - 9.4}-29 ${w / 2 + 9.4}-29 ${w / 2 + 9.4}-17L${w / 2 + 9.4} 0`, 1.5);
    disc(g, w / 2 + 4.8, -9, 1.1, c(ink.gold), 0.3);
    for (const x of [10, w - 23]) (pane(g, x, -30, 13, 15), lines(g, `M${x - 1}-12.6q3.6 3.6 7.4 0t7.6 0`, 1.2), [0, 1, 2].forEach((i) => sweet(g, "gum", x + 2.4 + i * 4, -13, 1.6, i + 1)));
    for (const x of [4, w - 4]) lines(g, `M${x} 0L${x}-41`, 1.8);
  });

  const STREET: readonly (readonly [x: number, w: number, h: number])[] = [[34, 36, 46], [-6, 32, 54], [-46, 34, 44], [-160, 36, 52], [-200, 34, 42], [-240, 34, 56], [-326, 38, 46], [-370, 34, 54], [-470, 36, 46], [-512, 34, 56], [-600, 36, 44], [-644, 36, 54]];
  return {
    beside: {
      view: (g, from) => {
        kitchen(g, from);
        table(g, from);
        // The bowl of icing and the pin stand at the back.
        at(g, 206, TABLE, 1, () => (form(g, "M-15-18L15-18C14-5 8 0 0 0C-8 0-14-5-15-18Z", c(ink.blue, 0.86, 0.62), 0.6), disc(g, 0, -18, 15, icing, 0.5, 2.4), draw(g, "M4-18L16-37", 2.2, c(ink.wood, 0.95, 0.8)), draw(g, "M-12.4-10L12.4-10", 1.4, "rgba(255,255,255,.7)")));
        for (const x of [-120, -430]) if (x > from) church(g, x);
        STREET.forEach(([x, w, h], i) => x > from && cottage(g, x, w, h, i));
        manor(g);
        for (const [x, h] of [[-10, 26], [80, 30], [-52, 22], [-128, 32], [-206, 24], [-282, 34], [-298, 26], [-334, 22], [-436, 28], [-550, 34], [-566, 24], [-690, 30]] as const) if (x > from) tree(g, x, h);
        for (const x of [120, 156, -262, -290]) if (x > from) cane(g, x, TABLE, 17, x === 156 || x === -290 ? -1 : 1);
        for (const [x, s, i] of [[73, 14, 1], [24, 12, 2], [30, 9, 0], [-60, 13, 3], [-88, 12, 4], [-216, 12, 1], [-346, 13, 2], [-408, 11, 5]] as const) if (x > from) man(g, x, s, i);
        // A pond of blue sugar, and two who skate.
        form(g, `M-92 ${TABLE + 4.6}C-92 ${TABLE + 1} -28 ${TABLE + 1} -28 ${TABLE + 4.6}C-28 ${TABLE + 8.6} -92 ${TABLE + 8.6} -92 ${TABLE + 4.6}Z`, light ? "rgb(168,212,238)" : "rgb(92,132,184)", 0.4);
      },
      moves: (g, t, from) => {
        const round = (t / 60) * TAU;
        // Those with the most to do.
        man(g, 114, 15, 1, 0.5 + 0.5 * Math.sin(round * 40));
        for (const [i, a0] of [[0, 0], [1, Math.PI]] as const) {
          const a = round * 5 + a0;
          at(g, -60 + Math.cos(a) * 24, 5 + Math.sin(a) * 1.8, 1, () => man(g, 0, 10, i, 0.8), Math.cos(a + Math.PI / 2) * 0.1);
        }
        // Smoke of spun sugar from the chimney.
        for (let i = 0; i < 4; i++) {
          const u = ((t / 60) * 10 + i / 4) % 1;
          g.globalAlpha = smooth(u * 5) * smooth((1 - u) * 2) * 0.8;
          disc(g, HOUSE.x + HOUSE.w - 21.4 + Math.sin(u * 5) * 3, TABLE - 90 - u * 15, 1.6 + u * 3.4, icing, 0);
          g.globalAlpha = 1;
        }
        // The sieve, and what falls from it.
        const x = SIEVE.x + Math.sin(round * SIEVE.rounds) * SIEVE.reach;
        const tap = Math.sin((t / 60) * TAU * 90) * 1.2;
        const q = seeded(31);
        g.fillStyle = light ? "rgba(255,255,255,.95)" : "rgba(246,240,244,.85)";
        for (let i = 0; i < 130; i++) {
          const [x0, k, size] = [q() * 2 - 1, q(), q()];
          const rounds = 14 + Math.floor(size * 8);
          const u = (k + (t / 60) * rounds) % 1;
          // It fell from where the sieve was then.
          const then = t - (u * 60) / rounds;
          const px = SIEVE.x + Math.sin((then / 60) * TAU * SIEVE.rounds) * SIEVE.reach + x0 * 13 * (1 + u * 0.5);
          if (px < from) continue;
          g.beginPath();
          g.arc(px, SIEVE.y + 8 + u * 72, 0.4 + size * 0.5, 0, TAU);
          g.fill();
        }
        at(g, x + tap, SIEVE.y, 1, () => {
          draw(g, "M14-2L46-7", 2.6, c(ink.wood, 0.95, 0.84));
          form(g, "M-15-2C-13 11 13 11 15-2Z", light ? "rgba(214,220,230,.95)" : "rgba(150,160,184,.95)", 0.6);
          for (let v = -12; v <= 12; v += 4) draw(g, `M${v}-1L${v * 0.8} ${8 - Math.abs(v) * 0.4}`, 0.35, shine(ink.line, 0.6));
          disc(g, 0, -2, 15.4, icing, 0.8, 2.6);
        });
      },
    },
  };
};
