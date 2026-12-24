import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { footOf, stretchArea, thinningOut, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import type { animals } from "./animals";
import type { eggs } from "./eggs";
import { easterInks } from "./inks";
import type { meadow } from "./meadow";
import { pasture } from "./pasture";

/** Narrower than this nothing fits beside the title, and under `WIDE` only a basket and a small egg tree do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 96;
/** Seconds in which the rabbit comes up out of its burrow, looks round and goes down again. */
const LOOKS_OUT = 12;
const DEEP = { phone: 44, wide: 66 };
const HEADROOM = { phone: 54, empty: 112, lost: 112 };

type Drawn = { shells: ReturnType<typeof eggs>; grown: ReturnType<typeof meadow>; living: ReturnType<typeof animals> };

/** Where on a wide strip the tree with the eggs stands, and the rabbit at its foot. */
const TREE = 0.69;
const RABBIT = 0.595;

/** A garden on the morning of the egg hunt: beside the Articles page's title, and where a page is not. */
export function orchard(look: Look, moving: boolean, { shells: { egg, cane }, grown: { blades, daisy }, living: { rabbit, chick, fly, firefly } }: Drawn) {
  const { light, tone } = look;
  const { paints, grass, canes: caneInks } = easterInks(look);
  const pick = dayOrNight(look);
  const beyond = pasture(look);
  const lawn: Rgb = light ? [198, 216, 180] : [54, 76, 56];
  const [cream, creamEdge] = [pick("#fffaf1", "#d8d2c8"), pick(tone(0.42, [130, 116, 104]), "#8d877e")];
  /** The fence's paint: by day white alone would be lost against the page. */
  const [paint, paintEdge] = light ? ["#f4ead8", "#b7a58a"] : [cream, creamEdge];
  const [wicker, wickerDark] = [pick("#c89c66", "#a27e56"), pick("#94693c", "#6c5036")];
  const [bark, barkMark] = [pick("#8a705e", "#8d7a6c"), pick("#6b5445", "#5f5248")];
  const iron = pick("#7b6f66", "#544c4a");
  const candle: Rgb = [255, 206, 128];
  const RIBBONS = [paints.p, paints.b, paints.y, paints.l, paints.o] as const;

  /** A wicker basket 40 high with a bow on its handle, full of eggs. */
  const basket = (g: Pen) => {
    line(g, wickerDark, 2.4, "M-13.6 -15 C-15 -44 15 -44 13.6 -15");
    line(g, wicker, 1.2, "M-13.6 -15 C-15 -44 15 -44 13.6 -15");
    const q = seeded(4);
    blades(g, 0, -13, 18, 7, q);
    for (const [x, y, h, lean, design] of [[-8, -12, 12.4, -0.3, 1], [8.4, -12, 12, 0.32, 5], [-2.8, -14, 13, -0.08, 0], [3.4, -12, 12.6, 0.12, 3], [-5.4, -9.6, 11, -0.16, 8], [6.6, -9.4, 10.6, 0.22, 4]]) egg(g, x, y, h, lean, design);
    g.save();
    const body = new Path2D("M-15 -15 H15 L11.4 -1.4 Q0 1.6 -11.4 -1.4 Z");
    g.fillStyle = wicker;
    g.fill(body);
    g.clip(body);
    // The weave: every row passes in front of the stakes the row above it passes behind.
    for (let row = 0; row < 5; row++)
      for (let i = -5; i <= 5; i++) {
        if ((i + row) % 2 === 0) continue;
        g.strokeStyle = wickerDark;
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(i * 2.9 - 2.6, -12.6 + row * 2.8);
        g.quadraticCurveTo(i * 2.9, -14.1 + row * 2.8, i * 2.9 + 2.6, -12.6 + row * 2.8);
        g.stroke();
      }
    g.restore();
    line(g, wickerDark, 2.6, "M-15.4 -15 H15.4");
    line(g, wicker, 1.2, "M-15.4 -15.3 H15.4");
    const ribbon = tone(light ? 0.9 : 0.8, paints.p);
    fill(g, ribbon, "M0 -36.6 C-3 -41.4 -9.4 -40.6 -8.6 -36.4 C-8 -33.4 -3 -34 0 -36.6 C3 -41.4 9.4 -40.6 8.6 -36.4 C8 -33.4 3 -34 0 -36.6 z M-.8 -36.6 L-4.8 -28.6 L-2.6 -28.8 L-1.6 -27 L.6 -36 z M.8 -36.6 L4.8 -28.6 L2.6 -28.8 L1.6 -27 L-.6 -36 z");
    line(g, tone(light ? 0.6 : 0.4, light ? [150, 60, 90] : [60, 20, 36]), 0.5, "M-1 -36.6 Q-4 -38.4 -6.4 -37 M1 -36.6 Q4 -38.4 6.4 -37");
    fill(g, ribbon, "M-1.6 -36.6 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0");
  };
  /** A lantern 14 high, down from the twig at 0. By night a candle burns in it. */
  const lantern = (g: Pen) => {
    if (!light) glow(g, 0, 10, 54, candle, 0.34);
    line(g, iron, 0.6, "M0 0 V3.4 M-2.4 5.6 C-2.4 2.6 2.4 2.6 2.4 5.6");
    fill(g, light ? "#f3ead9" : `rgb(${candle})`, "M-3.2 6.6 H3.2 L3.8 13.4 H-3.8 Z");
    fill(g, light ? "#d9c7a8" : "#fff4da", "M-1 13.4 V10.2 H1 V13.4 Z");
    line(g, iron, 0.7, "M-3.2 6.6 L-3.8 13.4 M3.2 6.6 L3.8 13.4");
    fill(g, iron, "M-4 6.8 L-2 4.6 H2 L4 6.8 Z M-4.6 13.2 H4.6 V14.6 H-4.6 Z");
  };
  /** Which side of `eggTree` its lantern hangs on: the side where the others are. */
  type Side = -1 | 1;
  /** A young tree 74 high in its first leaves, with a lantern on one bough. `hungEggs` hangs in the rest of it. */
  const eggTree = (g: Pen, seed: number, lit: Side = -1) => {
    if (!light) haze(g, lit * 34, 0, 46, 4, 0, `rgb(${candle})`, 0.34);
    const q = seeded(seed);
    const boughs = ["M.4 -26 Q-6 -36 -21 -43", "M.6 -30 Q8 -40 21 -47", "M0 -38 Q-5 -50 -15 -60", "M.4 -42 Q5 -54 13 -64", "M.2 -46 Q0 -58 -2 -72", "M-10 -38.6 Q-15 -47 -24 -53", "M11 -41.6 Q16 -44 25 -39"];
    fill(g, bark, "M-3.4 0 Q-1.8 -4 -1.7 -14 Q-1.6 -34 -.7 -50 H.9 Q1.4 -34 1.8 -14 Q2 -4 3.8 0 z");
    line(g, bark, 1.5, boughs.join(" "));
    line(g, barkMark, 0.6, "M-1.4 -8 h1.8 M.2 -15 h1.4 M-1.2 -21 h1.6 M.2 -27.6 h1 M-.8 -33 h1");
    // Its first leaves, a pair wherever a bud was.
    const leafInk = [tone(light ? 0.86 : 0.72, [142, 178, 92]), tone(light ? 0.9 : 0.8, [168, 200, 112])];
    const leafAt = (x: number, y: number, turn: number, l: number, i: number) => at(g, x, y, turn, l, () => fill(g, leafInk[i % 2], "M0 0 Q.45 -.34 1 0 Q.45 .34 0 0 z"));
    const ends: [number, number][] = [[-21, -43], [21, -47], [-15, -60], [13, -64], [-2, -72], [-24, -53], [25, -39]];
    for (const [i, [x, y]] of ends.entries()) {
      for (let k = 0; k < 6; k++) {
        const back = q() * 0.55;
        leafAt(x * (1 - back) + (q() - 0.5) * 3, y + back * 13 + (q() - 0.5) * 3, -Math.PI / 2 + (q() - 0.5) * 2.4, 4.6 + q() * 2.4, i + k);
      }
    }
    at(g, lit * 20.4, lit < 0 ? -42.6 : -46.6, 0, 1, () => lantern(g));
  };
  /** Small eggs on ribbons, each straight down from a twig of `eggTree` that its lantern leaves free. `sway` runs from 0 to 1. */
  const hungEggs = (g: Pen, sway = 0, lit: Side = -1) => {
    for (const [i, [x, y]] of ([[-20.4, -42.6, 0], [20.4, -46.6, 0], [-13.4, -57.6, 0], [11.6, -61.4, 0], [-6.4, -36, 0], [24.4, -39, 0], [8.4, -39, 0]] as const).entries()) {
      if (i === (lit < 0 ? 0 : 1)) continue;
      const drop = 5 + (i % 3) * 2;
      at(g, x, y, Math.sin(sway * TAU + i * 1.7) * 0.07, 1, () => {
        const ink = tone(light ? 0.86 : 0.76, RIBBONS[i % RIBBONS.length]);
        line(g, ink, 0.6, `M0 0 V${drop}`);
        egg(g, 0, drop + 9.6, 9.4, 0, i * 2 + 1);
        fill(g, ink, `M0 ${drop} q-2.6 -2.6 -3.4 -.4 q.4 1.6 3.4 .4 q2.6 -2.6 3.4 -.4 q-.4 1.6 -3.4 .4 z`);
      });
    }
  };
  /** A white picket fence from `x0` to `x1`, with grass at its foot. */
  const fence = (g: Pen, x0: number, x1: number, y: number, seed: number) => {
    g.fillStyle = paint;
    g.strokeStyle = paintEdge;
    g.lineWidth = 0.5;
    for (const up of [6, 14]) {
      g.beginPath();
      g.rect(x0, y - up, x1 - x0, 2);
      g.fill();
      g.stroke();
    }
    for (let x = x0 + 2; x < x1 - 3; x += 7.4) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - 17.4);
      g.lineTo(x + 2.1, y - 20);
      g.lineTo(x + 4.2, y - 17.4);
      g.lineTo(x + 4.2, y);
      g.closePath();
      g.fill();
      g.stroke();
    }
    const q = seeded(seed);
    for (let x = x0 + 4; x < x1; x += 13) {
      blades(g, x, y + 0.6, 5, 6, q);
      if (q() < 0.8) daisy(g, x + 3, y + 0.4, 11 + q() * 5, 3.5, q, 1 + Math.floor(q() * 4));
    }
  };
  /** A barrow 60 wide full of tulips, with some eggs in it. */
  const barrow = (g: Pen) => {
    const q = seeded(12);
    for (let i = 0; i < 17; i++) daisy(g, -13 + i * 2 + (q() - 0.5) * 2, -20, 9 + q() * 11, 3.9, q, 1 + (i % 4));
    for (const [x, h, lean, design] of [[-12, 11, -0.2, 5], [15, 11.6, 0.24, 1], [6, 10.6, -0.1, 3]]) egg(g, x, -17, h, lean, design);
    const [paint, dark] = [tone(light ? 0.82 : 0.66, [112, 158, 172]), tone(light ? 0.92 : 0.46, [74, 112, 128])];
    line(g, wickerDark, 1.9, "M16 -10 L36 -18.4 M14 -9 L24 0");
    fill(g, paint, "M-22 -22 H22 L14.4 -8 H-13 z");
    line(g, dark, 0.8, "M-22 -22 H22 M-18.4 -17 H19.6 M-15.6 -12.4 H16.8");
    line(g, wickerDark, 1.8, "M-13 -8 L-20.6 -5.6 M-13 -8 H15");
    line(g, dark, 1.7, "M-21 -6 m-5.6 0 a5.6 5.6 0 1 0 11.2 0 a5.6 5.6 0 1 0 -11.2 0");
    line(g, dark, 0.7, "M-26 -6 h10 M-21 -11 v10 M-24.6 -9.6 l7.2 7.2 M-17.4 -9.6 l-7.2 7.2");
  };
  /** A chick that has just come out of its egg. */
  const hatched = (g: Pen, blinks: boolean) => {
    fill(g, pick("#efe2cb", "#a89c86"), "M-7.6 -7 L-5 -10.4 L-2.6 -7.6 L0 -11 L2.8 -7.8 L5.2 -10.6 L7.6 -7 z");
    g.save();
    g.beginPath();
    g.rect(-14, -34, 28, 29);
    g.clip();
    chick(g, 0, -10.4, 0.88, blinks);
    g.restore();
    fill(g, pick("#fbf3e4", "#d6cbb6"), "M-7.8 -7.4 L-5.4 -5 L-3 -8 L-.4 -4.8 L2.4 -7.8 L5 -5 L7.8 -7.4 C9 -2.6 5 0 0 0 C-5 0 -9 -2.6 -7.8 -7.4 z");
    line(g, creamEdge, 0.5, "M-7.8 -7.4 L-5.4 -5 L-3 -8 L-.4 -4.8 L2.4 -7.8 L5 -5 L7.8 -7.4 C9 -2.6 5 0 0 0 C-5 0 -9 -2.6 -7.8 -7.4 z");
  };
  const canes = (g: Pen) => {
    cane(g, -4, -26, 21, 3.4, -0.1, 1, caneInks[0]);
    cane(g, 6, -23, 18.4, 3.2, 0.16, -1, caneInks[1]);
    blades(g, 1, 0.6, 9, 6, seeded(3));
  };
  /** Low hills far off with hedges on them. */
  const farHills = (g: Pen, x: number, w: number, y: number, tall: number) => {
    g.fillStyle = thinningOut(g, x, w, light ? [168, 192, 160] : [120, 150, 122], light ? 0.42 : 0.22, 0.2);
    g.beginPath();
    g.moveTo(x, y);
    for (let along = 0; along <= w; along += 6) g.lineTo(x + along, y - tall * (0.5 + 0.3 * Math.sin(along * 0.013 + 1) + 0.16 * Math.sin(along * 0.031)));
    g.lineTo(x + w, y);
    g.fill();
  };
  /** Grass along the ground from `x`, `w` wide, with daisies in it. */
  const sward = (g: Pen, x: number, w: number, y: (x: number) => number, seed: number, flowers = 26) => {
    const q = seeded(seed);
    for (let along = 5; along < w - 5; along += 2.4) {
      const l = 2.4 + q() * 3.6;
      const lean = (q() - 0.5) * l * 0.8;
      g.globalAlpha = Math.min(1, (along / w) * 7, (1 - along / w) * 7);
      g.strokeStyle = tone((light ? 0.5 : 0.4) + q() * 0.34, grass);
      g.lineWidth = 0.75;
      g.beginPath();
      g.moveTo(x + along, y(x + along) + 0.6);
      g.quadraticCurveTo(x + along + lean * 0.2, y(x + along) - l * 0.6, x + along + lean, y(x + along) - l);
      g.stroke();
    }
    g.globalAlpha = 1;
    // Daisies come in patches, with bare grass between.
    for (let along = w * 0.06; along < w * 0.94; along += flowers * (q() < 0.34 ? 1.6 + q() * 2 : 0.24 + q() * 0.36)) daisy(g, x + along, y(x + along) + 0.4, 3.4 + q() * 4, 1.9 + q() * 0.7, q, 0, light ? 1 : 0.74);
  };

  // ── Beside the Articles title ──
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const wide = w >= WIDE;
    const y = floor - 1;
    const put = (share: number) => x + w * share;
    const still = (g: Pen) => {
      const land = wholeStretch(room);
      if (wide) beyond.lies(g, room, y - 1);
      else farHills(g, x, w, y, 14);
      g.fillStyle = thinningOut(g, land.x, land.w, lawn, light ? 0.95 : 0.9, 0.08);
      g.fillRect(land.x, y - 2, land.w, 2.6);
      sward(g, land.x, land.w, () => y - 1, 5);
      if (!wide) {
        at(g, put(0.27), y - 1, 0, 0.74, () => basket(g));
        at(g, put(0.7), y - 1, 0, 0.72, () => eggTree(g, 4));
        return;
      }
      // The hunt goes along the fence: from the eggs in the grass to the basket, and the rabbit behind it all at the foot of the tree.
      fence(g, put(0.3), put(0.7), y - 1, 5);
      at(g, put(TREE), y - 1, 0, 1.12, () => eggTree(g, 4));
      at(g, put(0.42), y - 1, 0, 1, () => barrow(g));
      at(g, put(0.515), y - 0.6, 0, 1.04, () => basket(g));
      const q = seeded(9);
      for (const [share, tall, lean, design] of [[0.345, 11.6, -0.3, 0], [0.31, 10, 0.24, 3], [0.265, 11, -0.12, 6], [0.555, 10.4, 0.3, 5]]) {
        egg(g, put(share), y, tall, lean, design);
        blades(g, put(share), y + 0.4, 5, 4, q);
      }
      at(g, put(0.765), y, 0, 0.94, () => hatched(g, false));
    };
    return {
      area: stretchArea(room, TALLEST),
      still,
      move: (g, t) => {
        const sway = (t / 6) % 1;
        if (!wide) return at(g, put(0.7), y - 1, 0, 0.72, () => hungEggs(g, sway));
        beyond.moves(g, room, y - 1, (t / 12) * TAU);
        at(g, put(TREE), y - 1, 0, 1.12, () => hungEggs(g, sway));
        rabbit(g, put(RABBIT), y, 1.02, t);
        blades(g, put(RABBIT) - 4, y + 0.5, 12, 5, seeded(3));
      },
    };
  };

  // ── Where a page is not ──
  /** The page has gone down a rabbit hole. Somebody looks out of it now and then, and the eggs on the way there are still lying about. */
  const downTheHole = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.94 : 1.46;
    const hole = { x: phone ? w - 112 : Math.min(w - 290, besideNumber - 10), y: ground + (phone ? 14 : 16) };
    const mound = (x: number) => (phone ? 16 : 25) * Math.exp(-(((x - hole.x) / (62 * s)) ** 2));
    const lawnTop = (x: number) => ground + (phone ? 12 : 17) + Math.sin(x * 0.006 + 0.6) * (phone ? 2 : 5) - mound(x);
    const [rx, ry] = [19 * s, 12.6 * s];
    const trail: [number, number, number, number][] = [[-52, 17, -0.3, 1], [-74, 23, 0.4, 5], [-122, 21, -0.12, 4], [-140, 13, 0.24, 0], [-176, 20, -0.36, 3], [-218, 14, 0.16, 8]];
    const treeAt = phone ? w - 28 : w - 84;
    return {
      area,
      movesIn: { x: phone ? 0 : w * 0.4, y: area.y, w: phone ? w : w * 0.6, h: h - area.y },
      still: (g) => {
        g.save();
        clip(g);
        farHills(g, -w * 0.1, w * 1.3, ground + (phone ? 14 : 24), phone ? 24 : 44);
        const G = g.createLinearGradient(0, ground - 20, 0, h);
        G.addColorStop(0, `rgb(${light ? [206, 222, 188] : [58, 82, 60]})`);
        G.addColorStop(1, `rgb(${light ? [184, 206, 168] : [36, 54, 42]})`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, lawnTop(x));
        g.lineTo(w, h);
        g.fill();
        if (!phone) fence(g, w - 208, w + 6, lawnTop(w - 110) + 3, 5);
        sward(g, 0, w, lawnTop, 7, 44);
        const q = seeded(19);
        for (let i = 0; i < w / 22; i++) {
          const x = q() * w;
          const y = lawnTop(x) + 8 + q() * Math.max(0, h - lawnTop(x) - 12);
          if (Math.hypot((x - hole.x) / (rx * 1.5), (y - hole.y) / (ry * 1.7)) < 1) continue;
          if (i % 4) blades(g, x, y, 4, 5, q);
          else daisy(g, x, y, 5 + q() * 3, 2.9, q);
        }
        // Earth dug out in front of the hole, then the hole itself.
        const earth = pick("#a98663", "#6e5743");
        g.fillStyle = earth;
        g.beginPath();
        g.ellipse(hole.x - 3 * s, hole.y + ry * 0.94, rx * 1.36, ry * 0.42, 0, 0, TAU);
        g.fill();
        g.beginPath();
        g.ellipse(hole.x, hole.y, rx * 1.14, ry * 1.16, 0, 0, TAU);
        g.fill();
        for (let i = 0; i < 26; i++) {
          g.fillStyle = i % 2 ? pick("#8d6c4d", "#57442f") : pick("#bf9d79", "#83694f");
          g.beginPath();
          g.arc(hole.x - 3 * s + (q() - 0.5) * rx * 2.6, hole.y + ry * (0.96 + (q() - 0.5) * 0.5), 0.6 + q() * 1.1, 0, TAU);
          g.fill();
        }
        g.fillStyle = pick("#4a3527", "#17110d");
        g.beginPath();
        g.ellipse(hole.x, hole.y, rx, ry, 0, 0, TAU);
        g.fill();
        g.save();
        for (let a = Math.PI * 1.02; a < Math.PI * 1.98; a += 0.13) blades(g, hole.x + Math.cos(a) * rx * 1.12, hole.y + Math.sin(a) * ry * 1.14 + 2, 3, 6 * s, q);
        g.restore();
        for (const [i, [x, y, lean, design]] of trail.entries()) {
          if (phone && i > 2) continue;
          const [ex, ey] = [hole.x + x * s, Math.min(h - 5, hole.y + y * s * (phone ? 0.8 : 0.72))];
          egg(g, ex, ey, 11.4 * s, lean, design);
          blades(g, ex, ey + 0.6, 6, 4.4 * s, q);
        }
        // The basket has been dropped on its side.
        const fell = { x: hole.x - (phone ? 96 : 138), y: Math.min(h - 6, hole.y + (phone ? 8 : 12)) };
        if (!phone) {
          at(g, fell.x, fell.y, 0, s * 0.92, () => basket(g));
          blades(g, fell.x, fell.y + 1, 16, 7, q);
        }
        at(g, hole.x + (phone ? 38 : 46) * s, lawnTop(hole.x + (phone ? 38 : 46) * s) + 3, 0, s * 0.86, () => canes(g));
        at(g, treeAt, lawnTop(treeAt) + 3, 0, s * (phone ? 0.86 : 1.06), () => eggTree(g, 9));
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        const round = moving ? (t / LOOKS_OUT) % 1 : 0.5;
        const up = smooth((round - 0.12) / 0.1) * (1 - smooth((round - 0.82) / 0.08));
        g.save();
        g.beginPath();
        g.rect(hole.x - rx * 2, area.y, rx * 4, hole.y - area.y);
        g.ellipse(hole.x, hole.y, rx * 0.98, ry * 0.96, 0, 0, Math.PI);
        g.clip();
        // Only its eyes shine while it is down.
        if (!light && up < 0.4)
          for (const dx of [-3.6, 3.6]) {
            g.fillStyle = `rgba(255,226,170,${(0.4 - up) * 2 * (Math.sin(round * 90) > 0.9 ? 0 : 1)})`;
            g.beginPath();
            g.arc(hole.x + dx * s * 0.8, hole.y + 1, 1.1 * s, 0, TAU);
            g.fill();
          }
        if (up > 0) rabbit(g, hole.x, hole.y + ry * 0.7 + 13 * s + (1 - up) * 44 * s, 0.94 * s, t, -1);
        g.restore();
        at(g, treeAt, lawnTop(treeAt) + 3, 0, s * (phone ? 0.86 : 1.06), () => hungEggs(g, (t / 6) % 1));
        const q = (t / 6) * TAU;
        if (moving && light) fly(g, hole.x - 100 * s + Math.sin(q * 0.5) * 36, ground - 26 + Math.sin(q) * 9, 0.95, 0.3 + 0.7 * Math.abs(Math.sin(q * 8)), paints.b, Math.sin(q) * 0.5);
        if (moving && !light) {
          const e = seeded(3);
          for (let i = 0; i < (phone ? 6 : 14); i++) firefly(g, w * (0.42 + e() * 0.56) + Math.sin(q * 0.5 + i) * 12, ground + 4 - e() * area.h * 0.46 + Math.sin(q + i) * 6, Math.max(0, Math.sin(q * (1 + (i % 2)) + i * 1.9)));
        }
        g.restore();
      },
    };
  };

  return { beyond, besideTitle, downTheHole, basket, eggTree, hungEggs, fence, barrow, hatched, canes, farHills, sward, lawn };
}
