import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The edge of the table, and the house that is being finished. */
const TABLE = -10;
const HOUSE = { x: 92, w: 92 };
/** The minute of this town: sugar snows over the street, the last tiles are laid, a child looks in, and has to sneeze. */
const SNOWS = { from: 4, to: 31, left: -78, right: 66, y: -90 };
const LAYS = { first: 6, every: 2.6, takes: 1.5 };
const DONE = 38;
const LOOKS = { up: 42, down: 53.8 };
const STEALS = 46.8;
const SNEEZES = 51.4;
/** Who looks over the roofs. */
const CHILD = 10;

const during = (t: number, a: number, b: number) => smooth((t - a) / (b - a));

type Sweet = "gum" | "stripe" | "heart" | "star";

/** A topic: a whole town of gingerbread on the kitchen table, with a street for everything that belongs together. */
export const gingerbread: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, snowOn, star, pool } = festive(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const DOUGH: Rgb = pick([186, 118, 66], [150, 96, 62]);
  const dough = (k: number, tint: Rgb = DOUGH) => c(tint, k, k * 0.86);
  const icing = light ? "#fffdf8" : "rgb(232,224,226)";
  const lines = (g: Pen, d: string, width = 1.1) => draw(g, d, width, icing);
  const WARM: Rgb = [255, 196, 104];

  // ── The kitchen, out of focus behind it ──
  const kitchen = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, TABLE);
    G.addColorStop(0, c(pick([255, 232, 196], [92, 54, 58]), 0.86, 0.6));
    G.addColorStop(1, c(pick([250, 214, 176], [146, 88, 66]), 0.86, 0.6));
    box(g, from, -124, RIGHT - from, 124, G);
    // Boards the colour of honey, and a rail with everything on hooks.
    for (let x = Math.ceil(from / 22) * 22; x < RIGHT; x += 22) (box(g, x, -122, 0.7, 122 + TABLE, shine(ink.wood, light ? 0.3 : 0.24)), box(g, x + 0.7, -122, 0.7, 122 + TABLE, shine(WARM, light ? 0.3 : 0.07)));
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
    // The wall is only thought of: it thins out upwards and to the right.
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -124, 0, -88);
    up.addColorStop(0, "rgba(0,0,0,1)");
    up.addColorStop(1, "rgba(0,0,0,0)");
    box(g, from, -124, RIGHT - from, 36, up);
    const right = g.createLinearGradient(RIGHT - 46, 0, RIGHT, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(0,0,0,.95)");
    box(g, RIGHT - 46, -124, 46, 114, right);
    g.restore();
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
  /** A pane of melted sugar. `lit` is how much light is behind it: the street is dim, and by day it is only sugar, so that one house can be the bright one. */
  const pane = (g: Pen, x: number, y: number, w: number, h: number, lit = pick(0, 0.42)) => {
    if (!light) glow(g, x + w / 2, y + h / 2, Math.max(w, h) * (1.1 + lit * 0.7), WARM, 0.1 + 0.5 * lit);
    plate(g, x, y, w, h, 0.5, `rgb(${mix(pick([222, 214, 206], [150, 96, 58]), pick([255, 210, 116], [255, 216, 134]), lit).map(Math.round)})`, 0.35);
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
  /** Sugar that has come down on an edge, more of it the longer the sieve was there. */
  const sugared = (g: Pen, d: string, k: number, most: number) => k > 0.03 && snowOn(g, d, 0.6 + most * k);
  /** Where the gumdrops sit on a roof: `k` counts from the ridge down, `s` is its side. */
  const gumAt = (w: number, h: number, k: number, s: number) => [w / 2 + (s * (w / 2) * k) / 4.8, -h - 2.6 + (h * 0.48 * k) / 4.8] as const;
  /** `misses` is the gumdrop that is not there just now, and how much of a new one is. */
  const cottage = (g: Pen, x: number, w: number, h: number, i: number, sugar = 1, misses?: number) => at(g, x, TABLE, 1, () => {
    const [eave, m] = [-h * 0.52, w / 2];
    if (i % 3 === 1) plate(g, w * 0.68, -h * 0.96, w * 0.14, h * 0.4, 0.4, dough(0.8), 0.5);
    form(g, `M0 0L0 ${eave}L${m} ${-h}L${w} ${eave}L${w} 0Z`, dough(0.94 - (i % 3) * 0.08), 0.6);
    form(g, `M-3 ${eave + 2}L${m} ${-h - 2.4}L${w + 3} ${eave + 2}L${w + 0.6} ${eave + 4.4}L${m} ${-h + 3}L-.6 ${eave + 4.4}Z`, dough(0.8, mix(DOUGH, ink.bark, 0.4)), 0.5);
    lines(g, `M-.6 ${eave + 4.2}L${m} ${-h + 2.6}L${w + 0.6} ${eave + 4.2}`, 0.7);
    sugared(g, `M-2.6 ${eave + 1.4}L${m} ${-h - 2.4}L${w + 2.6} ${eave + 1.4}`, sugar, 3.4);
    for (let k = 1; k < 5; k++) for (const s of [-1, 1]) {
      const there = misses !== undefined && k === 3 && s === 1 ? misses : 1;
      const [gx, gy] = gumAt(w, h, k, s);
      if (there > 0.02) sweet(g, "gum", gx, gy + 0.4, 1.7 * there, k + i);
    }
    lines(g, `M${w * 0.06} ${eave + 6}q${w * 0.11} 5 ${w * 0.22} 0t${w * 0.22} 0t${w * 0.22} 0t${w * 0.22} 0`, 0.9);
    pane(g, w * 0.14, -h * 0.34, w * 0.2, h * 0.16);
    pane(g, w * 0.66, -h * 0.34, w * 0.2, h * 0.16);
    pane(g, m - w * 0.08, -h * 0.72, w * 0.16, h * 0.13);
    form(g, `M${m - w * 0.1} 0L${m - w * 0.1} ${-h * 0.24}C${m - w * 0.1} ${-h * 0.36} ${m + w * 0.1} ${-h * 0.36} ${m + w * 0.1} ${-h * 0.24}L${m + w * 0.1} 0Z`, dough(0.8, ink.bark), 0.4);
    lines(g, `M${m - w * 0.12} 0L${m - w * 0.12} ${-h * 0.24}C${m - w * 0.12} ${-h * 0.38} ${m + w * 0.12} ${-h * 0.38} ${m + w * 0.12} ${-h * 0.24}L${m + w * 0.12} 0`, 1);
    sweet(g, (["heart", "stripe", "star"] as const)[i % 3], m, -h * 0.47, 2.8, i);
    lines(g, `M0 0L0 ${eave + 4}M${w} 0L${w} ${eave + 4}`, 1.3);
    if (!light) pool(g, m, 2.4, w * 0.7, WARM, 0.3, 2.6);
  });
  const church = (g: Pen, x: number, sugar = 1) => at(g, x, TABLE, 0.94, () => {
    form(g, "M24 0L24-36L46-54L68-36L68 0Z", dough(0.9), 0.6);
    lines(g, "M22-34L46-54L70-34", 0.9);
    sugared(g, "M22-34.6L46-55L70-34.6", sugar, 3.6);
    for (const v of [33, 45, 57]) pane(g, v, -26, 5, 13);
    form(g, "M0 0L0-62L12-98L24-62L24 0Z", dough(0.98), 0.6);
    form(g, "M-3-60L12-101L27-60L24-60L12-93L0-60Z", dough(0.82, mix(DOUGH, ink.bark, 0.4)), 0.45);
    sugared(g, "M-2.4-61L12-101L26.4-61", sugar, 3);
    pane(g, 8, -54, 8, 10);
    sweet(g, "stripe", 12, -34, 5, 0);
    for (let i = 0; i < 5; i++) lines(g, `M${2 + i * 4}-22q2 3.4 4 0`, 0.9);
    form(g, "M6 0L6-10C6-16 18-16 18-10L18 0Z", dough(0.8, ink.bark), 0.4);
    star(g, 12, -103, 3.6, c(ink.gold, 0.98, 0.8));
  });
  const tree = (g: Pen, x: number, h: number, sugar = 1) => at(g, x, TABLE, h / 40, () => {
    // A cone of iced biscuits, the largest at the bottom.
    for (let i = 0; i < 6; i++) {
      const [w, y] = [15 - i * 2.3, -i * 6.2];
      form(g, `M${-w} ${y}Q0 ${y + 3.4} ${w} ${y}L${w * 0.62} ${y - 6.8}Q0 ${y - 5} ${-w * 0.62} ${y - 6.8}Z`, c(ink.pine, 0.92 - i * 0.03, 0.62), 0.5);
      lines(g, `M${-w + 0.6} ${y}Q0 ${y + 3} ${w - 0.6} ${y}`, 0.8 + sugar * 1.8);
      if (i % 2) disc(g, w * 0.4, y - 2, 1, c(ink.red, 0.96, 0.8), 0.2);
    }
    star(g, 0, -40, 3.6, c(ink.gold, 0.98, 0.8));
  });
  /** One of those who live here. They are biscuits too. */
  const man = (g: Pen, x: number, s: number, i: number, wave = 0, leans = 0) => at(g, x, TABLE, s / 20, () => {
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
  }, leans);
  // ── The big one: the right half of its roof has no tiles yet ──
  type Tile = { x: number; y: number; tint: Rgb };
  const [LAID, MISSING]: [Tile[], Tile[]] = [[], []];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - (r % 2); i++) {
    const [y, half] = [-46 - r * 8, HOUSE.w / 2 + 2 - r * 4.2];
    const x = HOUSE.w / 2 - half + (i + 0.5 + (r % 2) * 0.5) * ((half * 2) / 9);
    (i + r * 0.6 < 6 ? LAID : MISSING).push({ x, y, tint: [ink.red, ink.cream, ink.pine][(i + r) % 3] });
  }
  /** A tile of sugar, `k` of it already there. */
  const tile = (g: Pen, { x, y, tint }: Tile, k = 1) => form(g, `M${(x - 4.6 * k).toFixed(2)} ${y - 4}L${(x - 4.6 * k).toFixed(2)} ${y}Q${x.toFixed(2)} ${(y + 5 * k).toFixed(2)} ${(x + 4.6 * k).toFixed(2)} ${y}L${(x + 4.6 * k).toFixed(2)} ${y - 4}Z`, c(tint, 0.92, 0.74), 0.4);
  const manor = (g: Pen) => at(g, HOUSE.x, TABLE, 1, () => {
    const { w } = HOUSE;
    plate(g, w - 28, -86, 13, 30, 0.6, dough(0.86), 0.6);
    lines(g, `M${w - 28}-79L${w - 15}-79M${w - 28}-72L${w - 15}-72M${w - 28}-65L${w - 15}-65M${w - 21}-86L${w - 21}-79M${w - 24}-79L${w - 24}-72M${w - 18}-79L${w - 18}-72`, 0.7);
    snowOn(g, `M${w - 29}-86.6L${w - 14}-86.6`, 2.8);
    form(g, `M4 0L4-44L${w - 4}-44L${w - 4} 0Z`, dough(0.96), 0.7);
    form(g, `M-6-42L12-76L${w - 12}-76L${w + 6}-42Z`, dough(0.84, mix(DOUGH, ink.bark, 0.36)), 0.7);
    LAID.forEach((it) => tile(g, it));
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
    for (const x of [4, w - 4]) lines(g, `M${x} 0L${x}-41`, 1.8);
  });
  /** A tile is pressed on, and after the sneeze it slides off: the icing under it had no time to dry. */
  const layOrSlip = (g: Pen, it: Tile, n: number, t: number) => {
    const laid = during(t, LAYS.first + n * LAYS.every, LAYS.first + n * LAYS.every + LAYS.takes);
    const slips = Math.max(0, t - SNEEZES - 0.7 - n * 0.16);
    const y = it.y + 9 * slips * slips + 26 * Math.max(0, slips - 0.5) ** 2;
    if (laid > 0.05 && y < 6) inside(g, `M${it.x - 8}-100L${it.x + 8}-100L${it.x + 8}-.4L${it.x - 8}-.4Z`, () => tile(g, { ...it, y }, 0.5 + laid * 0.5));
  };
  /** What changes on it: tile after tile, the last of the ridge, and then somebody is at home. */
  const manorNow = (g: Pen, t: number) => at(g, HOUSE.x, TABLE, 1, () => {
    const { w } = HOUSE;
    const home = pick(0, 0.3) + pick(1, 0.7) * during(t, DONE, DONE + 2.4) * (1 - during(t, SNEEZES + 0.6, SNEEZES + 3));
    MISSING.forEach((it, n) => layOrSlip(g, it, n, t));
    if (!light) (glow(g, w / 2, -24, 74, WARM, 0.06 + 0.3 * home), pool(g, w / 2, 3, 78, WARM, 0.2 + 0.6 * home, 5));
    for (const x of [10, w - 23]) {
      pane(g, x, -30, 13, 15, home);
      lines(g, `M${x - 1}-12.6q3.6 3.6 7.4 0t7.6 0`, 1.2);
      [0, 1, 2].forEach((i) => sweet(g, "gum", x + 2.4 + i * 4, -13, 1.6, i + 1));
    }
    const ridge = during(t, RIDGE, RIDGE + 1.4) * (1 - during(t, SNEEZES + 0.2, SNEEZES + 1));
    if (ridge > 0.02) snowOn(g, `M${w * 0.7}-76L${w * 0.7 + (w * 0.3 - 11) * ridge}-76`, 3.6);
  });
  const RIDGE = LAYS.first + MISSING.length * LAYS.every;

  // ── The hands it is made by ──
  const skin = (k = 1) => c(mix(ink.skin, ink.bark, light ? 0 : 0.12), 0.96 * k, 0.72 * k);
  /** A forearm that comes from outside the picture, and the back of the hand. The thing it holds is drawn after it, and `fingers` last. */
  const forearm = (g: Pen, dx: number, dy: number) => {
    const long = Math.hypot(dx, dy);
    at(g, 0, 0, 1, () => {
      form(g, `M-6 0L-6.6-${long}L6.6-${long}L6 0Z`, skin(0.94), 0.6);
      form(g, `M-9.6-20L-12-${long}L12-${long}L9.6-20Z`, c(ink.red, 0.9, 0.56), 0.6);
      plate(g, -10.4, -26, 20.8, 7.4, 3, c(ink.cream, 0.96, 0.7), 0.6);
      for (let v = -8; v < 10; v += 3.2) draw(g, `M${v}-25L${v}-19.6`, 0.5);
      disc(g, 0, 0, 9, skin(), 0.6, 10);
    }, Math.atan2(dx, -dy));
  };
  /** Four fingers and a thumb round something that runs upwards through the hand. */
  const fingers = (g: Pen, turn: number) => at(g, 0, 0, 1, () => {
    for (let i = 3; i >= 0; i--) plate(g, -8.6 + Math.abs(i - 1.4) * 0.7, -9 + i * 4.5, 15 - Math.abs(i - 1.4), 4.7, 2.3, skin(), 0.5);
    form(g, "M7-6C3-13-5-13.6-7.4-11C-8-8.6-4-8.6-1-7.4C2-6 4-3 6-2Z", skin(), 0.5);
  }, turn);
  /** Where the tip of the icing bag is: first it presses the gumdrop that is missing in the street, then it goes from tile to tile. */
  const GUM = { x: -6 + gumAt(32, 54, 3, 1)[0], y: TABLE + gumAt(32, 54, 3, 1)[1] };
  const STOPS: readonly (readonly [from: number, to: number, x: number, y: number])[] = [
    [0, 0, 266, -84], [3.2, 4.4, GUM.x, GUM.y - 3],
    ...MISSING.map(({ x, y }, n) => [LAYS.first + n * LAYS.every, LAYS.first + n * LAYS.every + LAYS.takes, HOUSE.x + x, TABLE + y - 3] as const),
    [RIDGE, RIDGE, HOUSE.x + HOUSE.w * 0.7, TABLE - 79], [RIDGE + 1.4, RIDGE + 1.4, HOUSE.x + HOUSE.w - 11, TABLE - 79], [RIDGE + 4.6, 60, 266, -92],
  ];
  const icingBag = (g: Pen, t: number) => {
    const next = STOPS.findIndex(([from]) => t < from);
    if (next < 1) return;
    const [[, left, x1, y1], [arrives, , x2, y2]] = [STOPS[next - 1], STOPS[next]];
    const u = during(t, left, arrives);
    const [x, y] = [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u - Math.sin(u * Math.PI) * Math.min(6, Math.hypot(x2 - x1, y2 - y1) * 0.2)];
    const presses = next > 1 && next < STOPS.length - 1 ? Math.sin(during(t, left - LAYS.takes, left) * Math.PI) : 0;
    at(g, x, y, 1, () => {
      at(g, 0, -24, 1, () => forearm(g, 10, -140), 0);
      form(g, `M-2-5L${-8 + presses * 1.4}-19C-9-26-5-32 0-38C5-32 9-26 ${8 - presses * 1.4}-19L2-5Z`, light ? "rgb(252,248,240)" : "rgb(206,196,204)", 0.6);
      draw(g, "M-4.6-16Q-3-11-1.4-7M4.4-16Q3.4-11 1.6-7", 0.6, shine(ink.shade, 0.9));
      form(g, "M-2.4-7L-1.1 0L1.1 0L2.4-7Z", c(ink.stone, 0.95, 0.9), 0.5);
      at(g, 0, -25, 1, () => fingers(g, 0));
    }, 0.86);
  };
  /** The tea sieve goes once along the street, held by its handle. */
  const sieveAt = (t: number) => ({
    x: SNOWS.left + (SNOWS.right - SNOWS.left) * Math.min(1, Math.max(0, (t - SNOWS.from) / (SNOWS.to - SNOWS.from))),
    y: SNOWS.y - 70 * (1 - during(t, SNOWS.from - 2.6, SNOWS.from) * (1 - during(t, SNOWS.to, SNOWS.to + 2.6))),
  });
  const sieve = (g: Pen, t: number, from: number) => {
    const sugar = seeded(31);
    g.fillStyle = light ? "rgba(255,255,255,.95)" : "rgba(246,240,244,.85)";
    for (let i = 0; i < 130; i++) {
      const [x0, k, size] = [sugar() * 2 - 1, sugar(), sugar()];
      const rounds = 14 + Math.floor(size * 8);
      const u = (k + (t / 60) * rounds) % 1;
      // It fell from where the sieve was then.
      const then = t - (u * 60) / rounds;
      if (then < SNOWS.from || then > SNOWS.to) continue;
      const px = sieveAt(then).x + x0 * 13 * (1 + u * 0.5);
      if (px < from) continue;
      g.beginPath();
      g.arc(px, SNOWS.y + 8 + u * 74, 0.4 + size * 0.5, 0, TAU);
      g.fill();
    }
    if (t > SNOWS.to + 3 || t < SNOWS.from - 3) return;
    const { x, y } = sieveAt(t);
    const taps = t > SNOWS.from && t < SNOWS.to ? Math.sin(t * TAU * 1.5) * 1.2 : 0;
    at(g, x + taps, y, 1, () => {
      const [hx, hy] = [42, -8.6];
      at(g, hx, hy, 1, () => forearm(g, 44, -66));
      draw(g, `M14-2L${hx + 8} ${hy - 1.6}`, 3.8);
      draw(g, `M14-2L${hx + 8} ${hy - 1.6}`, 2.8, c(ink.wood, 0.95, 0.74));
      at(g, hx, hy, 0.94, () => (g.scale(-1, 1), fingers(g, -1.34)));
      form(g, "M-15-2C-13 11 13 11 15-2Z", light ? "rgba(214,220,230,.95)" : "rgba(150,160,184,.95)", 0.6);
      for (let v = -12; v <= 12; v += 4) draw(g, `M${v}-1L${v * 0.8} ${8 - Math.abs(v) * 0.4}`, 0.35, shine(ink.line, 0.6));
      disc(g, 0, -2, 15.4, icing, 0.8, 2.6);
    });
  };
  /** How white it is at x: the sieve has been there, and nobody has sneezed yet. */
  const sugarAt = (x: number, t: number) => {
    const passes = SNOWS.from + ((x - SNOWS.left) / (SNOWS.right - SNOWS.left)) * (SNOWS.to - SNOWS.from);
    const blown = SNEEZES + 0.1 + Math.abs(x - CHILD) * 0.006;
    return during(t, Math.max(SNOWS.from, passes - 3), passes + 4) * (1 - during(t, blown, blown + 0.7));
  };

  // ── Somebody who was told not to touch it ──
  /** Soft and without outlines, for they are far behind the table: what the town knows of the child is a fringe and two eyes. */
  const child = (g: Pen, t: number) => {
    const up = during(t, LOOKS.up, LOOKS.up + 2.8) * (1 - during(t, LOOKS.down, LOOKS.down + 2.2));
    if (up <= 0) return;
    const breathesIn = during(t, SNEEZES - 1.2, SNEEZES - 0.2) * (1 - during(t, SNEEZES - 0.1, SNEEZES + 0.1));
    const atchoo = during(t, SNEEZES - 0.1, SNEEZES + 0.12) * (1 - during(t, SNEEZES + 0.4, SNEEZES + 1.1));
    const chews = during(t, STEALS + 2, STEALS + 2.3) * (1 - during(t, SNEEZES - 1.4, SNEEZES - 1.2));
    const y = -72 + 66 * (1 - up) - breathesIn * 4 + atchoo * 9 + Math.sin(t * TAU * 2) * 0.5 * chews;
    const face = (k: number) => c(mix(ink.skin, WARM, light ? 0 : 0.2), 0.62 * k, 0.5 * k);
    const hair = (k: number) => c([156, 94, 58], 0.62 * k, 0.42 * k);
    inside(g, `M-60-140L80-140L80 ${TABLE - 1}L-60 ${TABLE - 1}Z`, () => at(g, CHILD, y, 1, () => {
      box(g, -28, 34, 56, TABLE - y - 34, c(ink.blue, 0.42, 0.34));
      form(g, "M-31 12C-36-20-20-31 0-31C20-31 36-20 31 12C30 26-30 26-31 12Z", hair(0.92), 0);
      for (const s of [-1, 1]) disc(g, s * 27.4, 7, 4.6, face(0.9), 0, 6);
      form(g, "M-26 0C-27 22-15 37 0 37C15 37 27 22 26 0C26-20-26-20-26 0Z", face(1), 0);
      for (const s of [-1, 1]) glow(g, s * 16, 15, 9 + chews, [230, 110, 96], light ? 0.4 : 0.34);
      disc(g, 0, 11, 2.6, face(1.14), 0, 2.2);
      form(g, "M-28 2C-30-22-18-29 0-29C18-29 30-22 28 2C26-6 24-9 20-11C18-7 15-6 12-6C12-9 11-11 9-12C6-7-2-5-8-5C-7-8-7-10-9-12C-13-7-18-5-21-5C-20-7-21-9-22-10C-25-7-27-3-28 2Z", hair(1), 0);
      form(g, "M-3-29C-6-37 2-41 6-37C2-37 2-33 4-29Z", hair(1), 0);
      // First they look at everything, and then at one thing only.
      const wants = during(t, STEALS - 2, STEALS - 1.2) * (1 - during(t, STEALS + 1.4, STEALS + 1.8));
      const [ex, ey] = [Math.sin((t - LOOKS.up) * 1.5) * 1.8 * (1 - wants) + 0.8 * wants, 1.4 * wants];
      const blink = Math.max(smooth((0.14 - Math.abs(t - LOOKS.up - 3.4)) / 0.06), breathesIn, atchoo, chews);
      for (const s of [-1, 1]) {
        const x = s * 11.6;
        if (blink > 0.5) draw(g, chews > 0.5 ? `M${x - 3.4} 3q3.4-4 6.8 0` : `M${x - 3.4} 2q3.4 2.6 6.8 0`, 1.3, light ? "rgb(110,74,62)" : "rgb(46,30,40)");
        else {
          disc(g, x + ex * 0.4, 1.6 + ey * 0.4, 3.1, light ? "rgb(92,64,58)" : "rgb(38,26,36)", 0, 3.9);
          disc(g, x + ex * 0.4 + 0.9, 0.2 + ey * 0.4, 1.1, light ? "#fff" : "rgb(255,222,160)", 0);
        }
        const surprised = during(t, SNEEZES + 0.6, SNEEZES + 0.9) * 2;
        draw(g, `M${x - 4.4} ${-5 - s * 0.6 - surprised - breathesIn * 2}q4.4-2.6 8.6 0`, 1.2, hair(1.3));
      }
    }));
  };
  /** Two fingers come over the ridge, and one gumdrop goes. */
  const thief = (g: Pen, t: number) => {
    const reach = during(t, STEALS - 1.6, STEALS - 0.2) * (1 - during(t, STEALS + 0.5, STEALS + 1.9));
    if (reach <= 0) return;
    const paint = c(mix(ink.skin, WARM, light ? 0 : 0.2), 0.74, 0.62);
    const edge = c(mix(ink.skin, ink.bark, 0.4), 0.74, 0.5);
    const [x, y] = [GUM.x + 12 * (1 - reach), GUM.y - 1.6 - 20 * (1 - reach) + (t > STEALS + 0.5 ? 14 * (1 - reach) : 0)];
    // The hand itself stays behind the roof.
    inside(g, `M${CHILD}-140L90-140L90-34L52-60L${CHILD + 21}-33L${CHILD}-66Z M${GUM.x - 6} ${GUM.y - 8}L${GUM.x + 12} ${GUM.y - 8}L${GUM.x + 12} ${GUM.y + 5}L${GUM.x - 6} ${GUM.y + 5}Z`, () => {
      draw(g, `M${x + 16} ${y}L${x + 25} ${y + 40}`, 15, c(ink.blue, 0.46, 0.36));
      disc(g, x + 14, y - 5, 9.4, edge, 0, 8.4);
      disc(g, x + 14, y - 5, 8.9, paint, 0, 7.9);
      for (const [dx, dy] of [[1.6, -1.8], [2.2, 2]]) for (const [w, tint] of [[6, edge], [5, paint]] as const) draw(g, `M${x + 14} ${y - 5 + dy}Q${x + 7} ${y - 6 + dy * 2} ${x + dx} ${y + dy}`, w, tint);
    });
    if (t > STEALS && t < STEALS + 1.8) sweet(g, "gum", x, y + 1.4, 1.7, 4);
  };
  /** A cloud of sugar goes along the roofs, to both sides. */
  const sneeze = (g: Pen, t: number) => {
    const u = (t - SNEEZES) / 3.2;
    if (u <= 0 || u >= 1) return;
    const q = seeded(5);
    for (let i = 0; i < 46; i++) {
      const [way, k, high, size] = [i % 2 ? 1 : -1, q(), q(), q()];
      const go = 1 - (1 - u) ** 3;
      const [x, y] = [CHILD + way * (8 + k * 150 * go), -50 - high * 26 + (u * u * 34 - go * 10) * (0.4 + size)];
      const r = 1 + size * 2 + go * 9 * size;
      const G = g.createRadialGradient(x, y, 0, x, y, r);
      const strong = 0.75 * smooth((1 - u) * 1.8) * smooth(u * 16);
      G.addColorStop(0, light ? `rgba(255,255,255,${strong})` : `rgba(236,226,232,${strong * 0.7})`);
      G.addColorStop(1, light ? "rgba(255,255,255,0)" : "rgba(236,226,232,0)");
      box(g, x - r, y - r, r * 2, r * 2, G);
      disc(g, CHILD + way * (4 + k * 176 * go), -56 - high * 20 + u * u * 60 - go * 12, 0.6, icing, 0);
    }
  };
  /** The things of those who bake, close to us: next to them the town is a small one. */
  const nearby = (g: Pen, from: number) => {
    const shade = (tint: Rgb) => mix(tint, ink.plum, 0.4);
    if (from < -150) at(g, -236, -1, 1, () => {
      plate(g, -60, -13, 104, 13, 5, c(shade(ink.wood), 0.8, 0.4), 0.7);
      for (const [v, w] of [[-84, 26], [42, 26]]) plate(g, v, -9.6, w, 6.6, 3, c(shade(ink.red), 0.8, 0.36), 0.6);
      draw(g, "M-54-10.4L38-10.4", 1.2, shine(WARM, pick(0.4, 0.3)));
    }, -0.02);
    // A spoon with sugar, as long as three houses.
    at(g, 30, -0.4, 1, () => {
      draw(g, "M8-2.4L104-4.2", 4.6);
      draw(g, "M8-2.4L104-4.2", 3.5, c(shade(ink.wood), 0.9, 0.5));
      disc(g, -4, -2.6, 14, c(shade(ink.wood), 0.9, 0.5), 0.6, 4);
      disc(g, -4, -3.6, 11, icing, 0, 2.6);
      draw(g, "M12-3.8L100-5.4", 0.7, shine(WARM, 0.4));
    });
  };

  const STREET: readonly (readonly [x: number, w: number, h: number])[] = [[34, 36, 46], [-6, 32, 54], [-46, 34, 44], [-160, 36, 52], [-200, 34, 42], [-240, 34, 56], [-326, 38, 46], [-370, 34, 54], [-470, 36, 46], [-512, 34, 56], [-600, 36, 44], [-644, 36, 54]];
  const TREES = [[-10, 26], [80, 30], [-52, 22], [-135, 32], [-206, 24], [-282, 34], [-298, 26], [-334, 22], [-436, 28], [-550, 34], [-566, 24], [-690, 30]] as const;
  const MEN = [[73, 14, 1], [24, 12, 2], [30, 9, 0], [-60, 13, 3], [-88, 12, 4], [-216, 12, 1], [-346, 13, 2], [-408, 11, 5]] as const;
  /** Up to here the street is being sugared. Further left it was done before we came. */
  const TODAY = -122;
  return {
    beside: {
      view: (g, from) => {
        kitchen(g, from);
        table(g, from);
        // The bowl of icing stands at the back, and is larger than any house.
        if (!light) pool(g, 208, TABLE + 2, 34, [10, 12, 34], 0.5, 3);
        at(g, 212, TABLE, 1.7, () => (draw(g, "M4-18L17-40", 2.2, c(ink.wood, 0.95, 0.7)), form(g, "M-15-18L15-18C14-5 8 0 0 0C-8 0-14-5-15-18Z", c(ink.blue, 0.8, 0.46), 0.5), disc(g, 0, -18, 15, icing, 0.4, 2), draw(g, "M-12.4-10L12.4-10", 1.4, light ? "rgba(255,255,255,.7)" : "rgba(214,220,240,.4)")));
        if (-430 > from) church(g, -430);
        STREET.forEach(([x, w, h], i) => x > from && x < TODAY && cottage(g, x, w, h, i));
        for (const [x, h] of TREES) if (x > from && x < TODAY) tree(g, x, h);
        manor(g);
        for (const x of [120, 156, -262, -290]) if (x > from) cane(g, x, TABLE, 17, x === 156 || x === -290 ? -1 : 1);
        // A pond of blue sugar, and two who skate.
        form(g, `M-92 ${TABLE + 4.6}C-92 ${TABLE + 1} -28 ${TABLE + 1} -28 ${TABLE + 4.6}C-28 ${TABLE + 8.6} -92 ${TABLE + 8.6} -92 ${TABLE + 4.6}Z`, light ? "rgb(168,212,238)" : "rgb(82,112,164)", 0.4);
      },
      moves: (g, t, from) => {
        const round = (t / 60) * TAU;
        child(g, t);
        const gum = t < STEALS ? during(t, 3.4, 4.3) : 0;
        if (from < -60) church(g, -120, sugarAt(-90, t));
        STREET.forEach(([x, w, h], i) => x > from - w && x > TODAY && cottage(g, x, w, h, i, sugarAt(x + w / 2, t), x === -6 ? gum : undefined));
        for (const [x, h] of TREES) if (x > from && x > TODAY) tree(g, x, h, sugarAt(x, t));
        manorNow(g, t);
        // The sneeze goes through everybody.
        const blown = (x: number) => Math.sin(during(t, SNEEZES + Math.abs(x - CHILD) * 0.004, SNEEZES + 1.4 + Math.abs(x - CHILD) * 0.004) * Math.PI) * Math.sign(x - CHILD) * 0.34;
        for (const [x, s, i] of MEN) if (x > from) man(g, x, s, i, 0, x > TODAY ? blown(x) : 0);
        const happy = during(t, DONE, DONE + 1) * (1 - during(t, SNEEZES, SNEEZES + 0.6));
        man(g, 114, 15, 1, 0.5 + 0.5 * Math.sin(round * 40) + happy * 0.4, blown(114));
        for (const [i, a0] of [[0, 0], [1, Math.PI]] as const) {
          const a = round * 5 + a0;
          at(g, -60 + Math.cos(a) * 24, 5 + Math.sin(a) * 1.8, 1, () => man(g, 0, 10, i, 0.8), Math.cos(a + Math.PI / 2) * 0.1);
        }
        // Smoke of spun sugar: the house is lived in.
        for (let i = 0; i < 12; i++) {
          const u = (t - DONE - 1 - i * 1.1) / 4.4;
          if (u <= 0 || u >= 1) continue;
          g.globalAlpha = smooth(u * 5) * smooth((1 - u) * 2) * 0.8;
          disc(g, HOUSE.x + HOUSE.w - 21.4 + Math.sin(u * 5) * 3, TABLE - 90 - u * 15, 1.6 + u * 3.4, icing, 0);
          g.globalAlpha = 1;
        }
        thief(g, t);
        sneeze(g, t);
        sieve(g, t, from);
        icingBag(g, t);
        nearby(g, from);
      },
    },
  };
};
