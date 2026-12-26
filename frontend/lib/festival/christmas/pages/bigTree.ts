import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES, COLOURED } from "../../props";
import { spriteOf, putSprite } from "../../sprite";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The tree on the square. It is so tall that whoever hangs its lowest ball needs a ladder. */
const TREE = { x: 92, foot: -4, tip: -76, half: 46 };
const ROWS = 8;
/** The crane reaches just over the star, low enough for a phone, which sees less of the sky. */
const CRANE = { x: 190, y: -106, waits: 164 };
/** The houses stand back from the square, and are smaller for it. */
const FRONTS = { foot: -11, size: 0.86 };
/**
 * Seconds of the rehearsal. At the first try only the lowest lamps flicker. Then the star comes over, lands, and the lever goes down: the light
 * runs down the tree and out over the square. When everybody has seen it, the lever goes up again and the houses go to sleep, one window after another.
 */
const TRY = { at: 4.2, gives: 6.4 };
const STAR = { leaves: 7, over: 19, lands: 29, lifts: 54.4, up: 56.6, back: 59.6 };
const LIGHT = { at: 29.8, down: 33.4, off: 51.6, dark: 54.4 };
/** How far the light gets in a second, once it is at the foot of the tree. */
const SPREADS = 105;
const BALL = { takes: 7, hangs: 10.4, off: 55, down: 57.6 };

/** Changelog: the rehearsal for the great tree. The square is half dark until the star is on the top, and then the light is everywhere. */
export const bigTree: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, pool, wool, white, snowOn, snowfield, flakes, cord, bauble, star, lampPost, gift } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = (k: number) => c(ink.wood, k, k * 0.68);
  const steel = c(ink.gold, 0.92, 0.6);
  const DARK: Rgb = pick([86, 100, 158], [10, 12, 34]);

  // ── The square ──
  type Pane = { x: number; y: number; far: number; k: number };
  /** Windows that are dark until the tree is lit, and in what order they go out again. */
  const asleep: Pane[] = [];
  const fronts: { x: number; w: number; h: number; i: number }[] = [];
  for (let x = FARTHEST / FRONTS.size, i = 0; x < RIGHT / FRONTS.size; i++) {
    const w = 40 + ((i * 17) % 23);
    fronts.push({ x, w, h: 40 + ((i * 13) % 26), i });
    x += w + 1;
  }
  const HALLS = [-131, -546] as const;
  const panes = (x: number, w: number, h: number, i: number) => {
    const q = seeded(i * 11 + 2);
    const n = Math.floor(w / 9);
    const all: (Pane & { awake: boolean })[] = [];
    for (let y = -h + 6; y < -20; y += 13) for (let k = 0; k < n; k++) all.push({ x: x + ((k + 0.5) * w) / n - 2, y, awake: q() < 0.34, k: q(), far: Math.abs((x + ((k + 0.5) * w) / n) * FRONTS.size - TREE.x) });
    return all;
  };
  const LAMPS = [-126, -1, -252, -378, -512, -652] as const;
  /** The lamps and the mast of the crane stand before the houses: a window behind them is left alone. */
  const isCovered = ({ x }: Pane) => [...LAMPS, CRANE.x].some((post) => Math.abs((x + 2) * FRONTS.size - post) < 7.5);
  const inHall = (x: number) => HALLS.some((hall) => x > hall - 4 && x < hall + 86);
  for (const { x, w, h, i } of [...fronts, ...HALLS.map((x) => ({ x, w: 84, h: 58, i: 4 }))]) asleep.push(...panes(x, w, h, i).filter((p) => !p.awake && p.k < 0.86 && !isCovered(p) && (i === 4 && w === 84 ? true : !inHall(p.x))));
  const onSquare = (g: Pen, content: () => void) => at(g, 0, FRONTS.foot, FRONTS.size, content);

  const palace = (g: Pen, x: number, w: number, h: number, i: number) => {
    const wall = [ink.cream, ink.brick, ink.blue, ink.gold, ink.stone][i % 5];
    plate(g, x, -h, w, h, 0.4, c(pick(mix(wall, [255, 255, 255], 0.24), mix(wall, [60, 66, 124], 0.56)), 0.66, 0.42), 0);
    box(g, x + w - 5, -h, 5, h, shine([70, 80, 150], light ? 0.12 : 0.16));
    box(g, x - 1.4, -h - 2, w + 2.8, 3, c(pick(ink.stone, mix(ink.stone, ink.dusk, 0.5)), 0.7, 0.42));
    form(g, `M${x - 1} ${-h - 2}L${x + 4} ${-h - 11}L${x + w - 4} ${-h - 11}L${x + w + 1} ${-h - 2}Z`, c(mix(ink.dusk, ink.line, 0.4), 0.6, 0.38), 0);
    snowOn(g, `M${x + 0.4} ${-h - 4}L${x + 4} ${-h - 11}L${x + w - 4} ${-h - 11}L${x + w - 0.4} ${-h - 4}`, 2);
    for (const p of panes(x, w, h, i)) box(g, p.x, p.y, 4, 7.6, light ? shine(mix([150, 186, 220], [255, 255, 255], p.k * 0.4), 0.9) : p.awake ? "rgb(214,164,104)" : "rgb(36,40,78)");
    // Arcades below, with shops in them that have closed.
    const n = Math.floor(w / 9);
    for (let k = 0; k < n - 1; k++) {
      const [ax, r] = [x + 3 + (k * (w - 6)) / (n - 1), (w - 6) / (n - 1) / 2 - 1.2];
      form(g, `M${ax + 1} 0L${ax + 1}-8A${r} ${r} 0 0 1 ${ax + 1 + r * 2}-8L${ax + 1 + r * 2} 0Z`, light ? "rgb(196,194,214)" : (k + i) % 3 ? "rgb(40,40,76)" : "rgb(170,120,88)", 0);
    }
  };
  const townHall = (g: Pen, x: number) => {
    palace(g, x, 84, 58, 4);
    form(g, `M${x + 32} -58L${x + 32} -92L${x + 42} -114L${x + 52} -92L${x + 52} -58Z`, c(pick(mix(ink.stone, [255, 255, 255], 0.2), mix(ink.stone, [60, 66, 124], 0.5)), 0.74, 0.48), 0);
    box(g, x + 48, -92, 4, 34, shine([70, 80, 150], light ? 0.14 : 0.2));
    snowOn(g, `M${x + 31}-91L${x + 42}-114L${x + 53}-91`, 2.2);
    disc(g, x + 42, -80, 6.4, light ? "#fff" : "rgb(222,196,150)", 0.6);
    draw(g, `M${x + 42}-80l0-4.6M${x + 42}-80l3.2 1.4`, 0.8, "rgb(50,40,50)");
  };

  // ── The tree ──
  /** Half of its width at a height, from 0 at the tip to 1 at the lowest branches. */
  const half = (u: number) => TREE.half * u ** 0.92;
  const yAt = (u: number) => TREE.tip + (TREE.foot - 12 - TREE.tip) * u;
  const BALLS = Array.from({ length: 24 }, (_, i) => {
    const q = seeded(i * 7 + 3);
    q();
    const u = 0.24 + 0.74 * ((i * 0.618) % 1);
    return { x: (q() * 2 - 1) * half(u) * 0.76, y: yAt(u) - 4 + q() * 4, r: 1.7 + q() * 1.1, tint: [ink.red, ink.gold, ink.blue, ink.cream][i % 4] };
  });
  /** It is drawn twice and kept: dark against the snow, and with all its lamps on. Its middle is at x 0. */
  const tree = (g: Pen, lit: boolean) => {
    const deep: Rgb = lit ? [14, 62, 44] : [16, 40, 48];
    const bright: Rgb = lit ? [232, 196, 84] : pick([120, 170, 130] as Rgb, [70, 122, 128] as Rgb);
    const needles = lit ? pick(mix(ink.pine, [60, 160, 84], 0.4), [42, 136, 80] as Rgb) : pick(ink.pine, [40, 92, 88] as Rgb);
    const q = seeded(41);
    // Branch over branch from below, each a fan of needles with snow on its back.
    for (let layer = 0; layer < 14; layer++) {
      const u = 1 - layer / 14;
      const [w, y] = [half(u), yAt(u)];
      const n = Math.max(3, Math.round(w / 3.4));
      form(g, `M${-w * 0.8} ${y}L0 ${y - 15}L${w * 0.8} ${y}Z`, c(mix(needles, deep, 0.6), 0.96, 0.86), 0);
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * 2 - 1;
        const [bx, by] = [s * w * (0.94 + q() * 0.1), y + 3 - s * s * 3.4 + q() * 1.6];
        for (let k = 0; k < 7; k++) {
          const v = 0.42 + k * 0.1;
          const [px, py] = [bx * v, y - 9 + (by - y + 9) * v];
          draw(g, `M${px.toFixed(1)} ${py.toFixed(1)}l${(s * 5 + (q() - 0.5) * 4).toFixed(1)} ${(3.4 + q() * 2.4).toFixed(1)}`, 1.15, c(mix(needles, q() < 0.5 ? deep : bright, q() * 0.5), 0.96, 0.92));
        }
        if (q() < 0.7) draw(g, `M${(bx * 0.7).toFixed(1)} ${(y - 9 + (by - y + 9) * 0.7).toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`, 1.5, light ? white : lit ? (q() < 0.5 ? "rgb(255,214,142)" : "rgb(214,168,96)") : "rgb(120,140,188)");
      }
    }
    for (const b of BALLS) {
      disc(g, b.x, b.y, b.r, c(b.tint, 0.96, lit ? 0.98 : 0.56), 0.35);
      disc(g, b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, `rgba(255,255,255,${lit || light ? 0.85 : 0.4})`, 0);
    }
  };
  const SHARP = Math.min(4, Math.max(1, look.dpr) * 1.34);
  const REACH = 60;
  const [darkTree, litTree] = [false, true].map((lit) => spriteOf(REACH, SHARP, (g) => ((g.lineCap = g.lineJoin = "round"), g.translate(0, 40), tree(g, lit))));
  /** Shows as much of the lit tree as the light has reached: `front` is how far down it is, and it has no edge. */
  const lightUp = (g: Pen, seen: (y: number) => number) => {
    const { image } = litTree;
    const [bands, high] = [24, REACH * 2];
    for (let i = 0; i < bands; i++) {
      const y = -40 - REACH + (i / bands) * high;
      const k = seen(y + high / bands / 2);
      if (k < 0.02 || y > 6) continue;
      g.globalAlpha = k;
      g.drawImage(image, 0, (i / bands) * image.height, image.width, image.height / bands, TREE.x - REACH, y, high, high / bands);
    }
    g.globalAlpha = 1;
  };
  /** Where a lamp hangs: row by row, along the garland that sags across the front. */
  const lampAt = (row: number, v: number) => {
    const u = 1 - (row + 0.4) / (ROWS + 0.2);
    return [TREE.x + (v * 2 - 1) * half(u) * 0.86, yAt(u) - 1 + 4 * v * (1 - v) * (3 + 5 * u)] as const;
  };
  const lampGlow = COLOURED.map((tint) => spriteOf(5, SHARP * 1.4, (g) => (light || glow(g, 0, 0, 5, tint, 0.7), disc(g, 0, 0, 1.5, shine(mix(tint, [255, 255, 255], 0.08), 1), 0), disc(g, -0.2, -0.2, 0.62, "rgba(255,250,228,.95)", 0))));
  const lampOff = COLOURED.map((tint) => spriteOf(2, SHARP * 1.4, (g) => disc(g, 0, 0, 1.2, shine(mix(tint, pick([110, 110, 130], [30, 36, 70]), pick(0.24, 0.62)), 1), 0.3)));

  // ── What it takes to dress it ──
  const crane = (g: Pen) => {
    const { x, y } = CRANE;
    plate(g, x - 13, -10, 26, 8, 1, c(ink.stone, 0.9, 0.46), 0.6);
    snowOn(g, `M${x - 12}-10.4L${x + 12}-10.4`, 1.6);
    for (const v of [-4, 4]) draw(g, `M${x + v}-10L${x + v} ${y + 6}`, 1.3, steel);
    for (let v = -10; v > y + 12; v -= 8) draw(g, `M${x - 4} ${v}L${x + 4} ${v - 8}M${x + 4} ${v}L${x - 4} ${v - 8}M${x - 4} ${v}L${x + 4} ${v}`, 0.7, steel);
    plate(g, x - 7, y + 12, 13, 12, 1.2, c(ink.red, 0.94, 0.6), 0.6);
    box(g, x - 5, y + 14, 7, 6, light ? "rgb(206,226,242)" : "rgb(238,190,120)");
    for (const v of [y + 5, y + 10]) draw(g, `M${x - 128} ${v}L${x + 34} ${v}`, 1, steel);
    for (let v = x - 128; v < x + 34; v += 6) draw(g, `M${v} ${y + 10}L${v + 3} ${y + 5}L${v + 6} ${y + 10}`, 0.55, steel);
    box(g, x + 22, y + 10, 11, 8, c(ink.stone, 0.9, 0.5));
    snowOn(g, `M${x - 128} ${y + 4}L${x + 33} ${y + 4}`, 1.5);
  };
  const LADDER = { x: 139, foot: -3, lean: -14, high: 38 };
  const ladder = (g: Pen) => {
    const { x, foot, lean, high } = LADDER;
    for (const v of [0, 6]) draw(g, `M${x + v} ${foot}L${x + v + lean} ${foot - high}`, 1.2, wood(1));
    for (let u = 0.05; u < 1; u += 6 / high) draw(g, `M${x + lean * u} ${foot - high * u}l6 0`, 0.9, wood(1));
  };
  /** A scaffold close at the branches, for those who do the upper rows. */
  const FLOORS = [-23, -44] as const;
  const scaffold = (g: Pen) => {
    const [x1, x2, foot] = [40, 64, -3];
    const iron = c(ink.stone, 0.95, 0.62);
    for (const v of [x1, x2]) draw(g, `M${v} ${foot}L${v} ${FLOORS[1] - 12}`, 1.3, iron);
    draw(g, `M${x1} ${foot}L${x2} ${FLOORS[0]}M${x2} ${FLOORS[0]}L${x1} ${FLOORS[1]}`, 0.7, iron);
    for (const y of FLOORS) (plate(g, x1 - 2, y, 29, 2, 0.4, wood(1), 0.4), draw(g, `M${x1} ${y - 9}L${x1 + 10} ${y - 9}`, 0.8, iron));
  };
  /** The box with the lever for all of it. */
  const LEVER = { x: 33, y: -13 };
  const switchBox = (g: Pen, on: number) => {
    const { x, y } = LEVER;
    draw(g, `M${x + 1}-3L${x + 1} ${y}`, 1.8, c(ink.line, 0.9, 0.4));
    plate(g, x - 3, y - 5, 8, 9, 0.8, c(ink.stone, 0.96, 0.62), 0.5);
    disc(g, x + 3, y + 1.8, 0.9, on > 0.5 ? "rgb(96,224,130)" : "rgb(232,74,64)", 0);
    const a = -0.9 + on * 1.8;
    draw(g, `M${x + 1} ${y - 1}l${(-Math.cos(a) * 6.4).toFixed(2)} ${(Math.sin(a) * 6.4).toFixed(2)}`, 1.2, c(ink.line, 0.9, 0.24));
    disc(g, x + 1 - Math.cos(a) * 6.4, y - 1 + Math.sin(a) * 6.4, 1.3, c(ink.red, 0.96, 0.9), 0.3);
  };

  /** What stands on the square in the light: it is drawn over all of it, so nothing turns pale. */
  const board = (g: Pen) => {
    for (const x of [-93, -61]) draw(g, `M${x}-4L${x}-20`, 1.6, wood(1));
    plate(g, -98, -44, 42, 28, 1, c(ink.cream, 0.98, 0.7), 0.6);
    ["TREE", "STAR", "LIGHTS"].forEach((words, i) => {
      label(g, words, -72, -37.2 + i * 7.6, 6, "rgb(66,44,46)", "800 {} ui-rounded, system-ui, sans-serif");
      plate(g, -95, -39.8 + i * 7.6, 5, 5, 0.8, light ? "#fff" : "rgb(196,186,180)", 0.4);
    });
    draw(g, "M-94-37.4l1.6 2.2l3.4-5", 1.2, "rgb(38,130,84)");
    snowOn(g, "M-98-44.6L-56-44.6", 2.2);
  };
  const underTheTree = (g: Pen) => {
    // It stands in a red tub, the tub in the snow, and the cable from the lever goes into it.
    const { x, foot } = TREE;
    draw(g, `M${LEVER.x + 1}-4C${LEVER.x + 14} 0 ${LEVER.x + 34}-1 ${x - 12}-5`, 0.9, c(ink.line, 0.9, 0.3));
    box(g, x - 4, foot - 9, 8, 5, c(ink.bark, 0.94, 0.5));
    form(g, `M${x - 17} ${foot - 5}L${x + 17} ${foot - 5}L${x + 14.6} ${foot + 2.6}L${x - 14.6} ${foot + 2.6}Z`, c(ink.red, 0.94, 0.62), 0.6);
    snowOn(g, `M${x - 17} ${foot + 2.8}Q${x} ${foot + 1.8} ${x + 17} ${foot + 2.8}`, 1.6);
    gift(g, 110, 0.4, 11, 8, ink.blue, ink.gold);
    gift(g, 72, 0.8, 9, 10, ink.plum, ink.cloth);
  };
  /** What is still to be hung. */
  const crates = (g: Pen) => {
    for (const [v, y, tint] of [[2, 0, ink.gold], [5, -8.4, ink.red]] as const) {
      for (let i = 0; i < 3; i++) disc(g, v + 3 + i * 3.1, y - 9.6, 1.9, c(tint, 0.96, 0.72), 0.4);
      plate(g, v, y - 9, 12, 8, 0.6, wood(0.94), 0.5);
      draw(g, `M${v} ${y - 5}l12 0`, 0.5, shine(ink.bark, 0.7));
    }
  };

  // ── Who has come ──
  const HIVIS: Rgb = [244, 138, 44];
  const crew: readonly Clothes[] = [
    { coat: HIVIS, legs: ink.blue, hat: "helmet", hatInk: ink.gold, stripe: [255, 246, 204] },
    { coat: [232, 206, 70], legs: ink.bark, hat: "helmet", hatInk: ink.cloth, stripe: [255, 255, 240] },
    { coat: HIVIS, legs: ink.line, hair: [120, 74, 44], hat: "bun", stripe: [255, 246, 204] },
  ];
  /** The mayor, in a long robe with a chain, who has the list. */
  const mayor: Clothes = { coat: [122, 34, 74], legs: ink.line, hair: [176, 178, 188], hat: "bun", skirt: true };
  type Guest = { x: number; y: number; s: number; as: Clothes; near: number };
  const guests: readonly Guest[] = [
    { x: -110, y: -4, s: 17, as: wool[4], near: 0.3 }, { x: -118, y: -3, s: 11, as: { ...wool[3], hatInk: ink.blue }, near: 1.2 },
    { x: -222, y: -4, s: 17, as: wool[2], near: 0.2 }, { x: -212, y: -3, s: 12, as: wool[6], near: 1 }, { x: -178, y: -5, s: 17, as: wool[1], near: 0.3 },
    { x: -262, y: -3, s: 17, as: crew[1], near: 0.6 }, { x: -318, y: -5, s: 17, as: wool[1], near: 0.4 }, { x: -328, y: -4, s: 11, as: wool[3], near: 1.1 }, { x: -372, y: -3, s: 17, as: wool[0], near: 0.4 },
    { x: -452, y: -4, s: 17, as: wool[2], near: 0.3 }, { x: -560, y: -4, s: 17, as: wool[4], near: 0.5 }, { x: -612, y: -3, s: 12, as: wool[0], near: 0.4 }, { x: -624, y: -4, s: 17, as: wool[1], near: 0.4 },
  ];
  /** Light round a lamp that has no edge anywhere. */
  const halo = (g: Pen, x: number, y: number, r: number, tint: Rgb, k: number) => {
    const G = g.createRadialGradient(x, y, 0, x, y, r);
    for (const [share, alpha] of [[0, 1], [0.14, 0.62], [0.34, 0.26], [0.62, 0.08], [1, 0]] as const) G.addColorStop(share, shine(tint, alpha * k));
    box(g, x - r, y - r, r * 2, r * 2, G);
  };
  /** Light on the side that looks to the tree. */
  const warmEdge = (g: Pen, x: number, y: number, s: number, k: number) => {
    if (light || k < 0.05) return;
    at(g, x, y, s / 30, () => {
      draw(g, "M2.6-31C3.8-30 4-28.4 3.8-27C3.6-26 3.2-25.4 2.6-25", 0.9, shine([255, 220, 146], 0.95 * k));
      draw(g, "M3-22.4C3.5-20.4 3.5-16.6 3.2-13.4M3.6-10.6L4-7L3.4-3.4", 0.9, shine([255, 206, 124], 0.8 * k));
    });
  };
  const guest = (g: Pen, x: number, y: number, s: number, as: Clothes, pose: Pose, lit: number) => (somebody(g, x, y, s, as, pose), warmEdge(g, x, y, s, lit));
  /** Those in front are seen from behind: somebody larger and darker than the rest, and a child that throws up its arms. */
  type Back = { coat: Rgb; hat: Rgb; scarf: Rgb };
  const fromBehind = (g: Pen, x: number, s: number, { coat, hat, scarf }: Back, arms: readonly [number, number], lit: number) => at(g, x, -6.4 * s, s, () => {
    const [cloth, cap, knit] = [coat, hat, scarf].map((tint) => c(pick(mix(tint, [255, 255, 255], 0.06), mix(tint, [22, 24, 58], 0.62)), pick(0.86, 1), 1));
    const fur = c(pick(ink.cloth, [96, 104, 150] as Rgb), 1, 1);
    const sleeve = (side: number, up: number) => `M${side * 8.6}-20.6Q${side * (13.6 + up * 1.4)} ${(-14 - up * 11).toFixed(2)} ${(side * (11.6 + up * 3.4)).toFixed(2)} ${(-6 - up * 34).toFixed(2)}`;
    const edge = shine([255, 206, 124], 0.95 * lit);
    [-1, 1].forEach((side, i) => {
      const d = sleeve(side, arms[i]);
      draw(g, d, 6.6);
      draw(g, d, 5.4, cloth);
      disc(g, side * (11.6 + arms[i] * 3.4), -5 - arms[i] * 36.4, 3, cap, 0.6);
      if (!light && lit > 0.03) at(g, 2.3, 0, 1, () => draw(g, d, 0.9, edge));
    });
    for (const side of [-1, 1]) form(g, `M${side * 5.6 - 3.2} 0L${side * 5.6 + 3.2} 0L${side * 5.6 + 3.6} 6L${side * 5.6 - 3.6} 6Z`, c(pick([74, 62, 82], [16, 16, 40]), 1, 1), 0.6);
    form(g, "M-12 2C-12.6-12-11.6-22-5-24.4L5-24.4C11.6-22 12.6-12 12 2Z", cloth, 0.7);
    draw(g, "M0-21L0 2", 0.6, shine([10, 10, 30], 0.24));
    disc(g, 0, -30.4, 6.2, c(pick([112, 74, 52], [44, 36, 54]), 0.95, 1), 0.6, 6.6);
    draw(g, "M-5.6-24.6Q0-22 5.6-24.6", 4, knit);
    draw(g, "M-3.6-23L-5-13", 3.2, knit);
    form(g, "M-6.8-31C-7.6-42.6 7.6-42.6 6.8-31Z", cap, 0.7);
    draw(g, "M-6.6-31Q0-29.4 6.6-31", 3, fur);
    disc(g, 0, -41.4, 2.7, fur, 0.5);
    if (light || lit < 0.03) return;
    draw(g, "M6.6-24C11-22 12.2-12 11.6 2M7.2-32C7-37.4 5-39.6 2.6-40M2.2-43C3-42.2 3-40.8 2.2-39.8M5.6-29L5.2-26.4", 1, edge);
  });
  const FATHER: Back = { coat: [70, 92, 150], hat: ink.gold, scarf: ink.red };
  const CHILD: Back = { coat: ink.red, hat: ink.pine, scarf: ink.cream };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([150, 186, 224], [36, 48, 112]), pick([254, 226, 206], [112, 84, 136]));
        stars(g, from, RIGHT, -66);
        onSquare(g, () => {
          for (const { x, w, h, i } of fronts) if ((x + w) * FRONTS.size > from) palace(g, x, w, h, i);
          for (const x of HALLS) if ((x + 84) * FRONTS.size > from) townHall(g, x);
        });
        mist(g, from, RIGHT, -56, FRONTS.foot, pick([240, 236, 246], [58, 58, 116]), pick(0.5, 0.4));
        // The square itself: trodden snow with room for the light.
        snowfield(g, from, RIGHT, () => FRONTS.foot - 0.6, 2, 0.86);
        for (let i = 0; i < 34; i++) if (RIGHT - i * 33 > from) draw(g, `M${RIGHT - 14 - i * 33} ${-8 + ((i * 5) % 8)}q8-1.4 17 0`, 0.8, light ? "rgba(166,190,226,.7)" : "rgba(80,98,152,.5)");
        for (const [x, y, rx] of [[TREE.x - 18, -4, 62], [CRANE.x - 9, -2.6, 24], [40, -2.6, 22], [-84, -3.6, 24], [8, -1.6, 14]] as const) pool(g, x, y, rx, DARK, pick(0.34, 0.5), rx * 0.1);
        if (!light) for (const x of LAMPS) if (x > from - 30) pool(g, x, -7, 32, ink.lamp, 0.6, 5);
        for (const x of LAMPS) if (x > from) lampPost(g, x, -7, 34);
        crane(g);
      },
      moves: (g, t, from) => {
        const wave = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        /** How much of the light has come as far as `far` from the tree, and is still there. */
        const reached = (far: number, late = 0) => smooth((t - LIGHT.down - far / SPREADS) / 0.9) * (1 - smooth((t - LIGHT.off - late) / 1.4));
        const ground = smooth((t - LIGHT.down + 0.8) / 2.4) * (1 - smooth((t - LIGHT.off - 0.8) / 2.4));
        // One window after the other wakes up, and at the end they go to sleep in no order at all.
        if (!light) {
          onSquare(g, () => {
            for (const p of asleep) {
              if (p.x * FRONTS.size < from) continue;
              const k = reached(p.far, 0.6 + p.k * 7);
              if (k > 0.02) box(g, p.x, p.y, 4, 7.6, `rgba(255,${206 + Math.round(p.k * 16)},${126 + Math.round(p.k * 30)},${k})`);
            }
          });
          if (ground > 0.02) {
            // The fronts have it from the tree, and the snow before them has it all.
            const wide = 60 + 230 * smooth((t - LIGHT.down) / 3.4);
            g.save();
            g.translate(TREE.x, FRONTS.foot);
            g.scale(1, 62 / wide);
            const G = g.createRadialGradient(0, 0, 0, 0, 0, wide);
            for (const [share, k] of [[0, 0.34], [0.35, 0.2], [0.7, 0.07], [1, 0]] as const) G.addColorStop(share, shine([255, 158, 84], k * ground));
            box(g, -wide, -wide, wide * 2, wide, G);
            g.restore();
            pool(g, TREE.x, -5, 60 + 190 * ground, [255, 196, 106], 0.8 * ground, 9);
          }
        }
        for (const [a, b] of [[-126, -1], [-252, -126], [-378, -252], [-512, -378], [-652, -512]]) if (b > from) cord(g, [a, -40.4], [b, -40.4], 7, light ? null : t, { tints: CANDLES });

        board(g);
        underTheTree(g);
        crates(g);

        // ── The light on the tree ──
        const early = t > TRY.at && t < TRY.gives ? Math.max(0, Math.sin((t - TRY.at) * 9.6)) * smooth((TRY.gives - t) / 1.4) : 0;
        const runs = (t - LIGHT.at - 0.3) / (LIGHT.down - LIGHT.at);
        const goes = (t - LIGHT.off - 0.4) / (LIGHT.dark - LIGHT.off - 0.4);
        const tall = TREE.foot - 8 - TREE.tip;
        const litAt = (y: number) => {
          const share = (y - TREE.tip) / tall;
          return Math.max(smooth((runs * 1.2 - share) * 6) * (1 - smooth((goes * 1.2 - (1 - share)) * 6)), early * smooth((share - 0.72) * 9) * 0.9);
        };
        putSprite(g, darkTree, TREE.x, -40);
        lightUp(g, litAt);
        if (!light && runs > 0 && goes < 1.2) for (const [y, r] of [[-20, 46], [-44, 34]] as const) glow(g, TREE.x, y, r, [255, 176, 70], 0.12 * litAt(y));
        for (let row = 0; row < ROWS; row++) {
          const n = Math.max(3, 13 - row);
          const [a, b, m] = [lampAt(row, 0), lampAt(row, 1), lampAt(row, 0.5)];
          draw(g, `M${a[0]} ${a[1]}Q${m[0]} ${m[1] * 2 - a[1]} ${b[0]} ${b[1]}`, 0.6, c(ink.pine, 0.6, 0.24));
          for (let i = 0; i <= n; i++) {
            const [lx, ly] = lampAt(row, i / n);
            const k = litAt(ly);
            const kind = (i + row) % 4;
            if (k < 0.98) putSprite(g, lampOff[kind], lx, ly);
            if (k < 0.02) continue;
            g.globalAlpha = k * (0.84 + 0.16 * wave(12 + (i % 3) * 5, i * 2 + row));
            putSprite(g, lampGlow[kind], lx, ly);
            g.globalAlpha = 1;
          }
        }

        ladder(g);

        // ── The star ──
        const over = smooth((t - STAR.leaves) / (STAR.over - STAR.leaves));
        const back = smooth((t - STAR.up) / (STAR.back - STAR.up));
        const set = smooth((t - STAR.over) / (STAR.lands - STAR.over)) * (1 - smooth((t - STAR.lifts) / (STAR.up - STAR.lifts)));
        const x = CRANE.waits + (TREE.x - CRANE.waits) * (over - back);
        const sy = CRANE.y + 21 + set * (TREE.tip - 4 - CRANE.y - 21);
        const swing = (wave(14) * 0.1 + smooth((t - STAR.leaves) / 2) * smooth((STAR.over - t) / 5) * 0.1) * (1 - set);
        const shines = Math.max(0, smooth((t - LIGHT.at + 0.1) / 0.5) * (1 - smooth((t - LIGHT.dark) / 1.4)));
        plate(g, x - 3.4, CRANE.y + 9, 6.8, 3, 0.8, c(ink.red, 0.94, 0.7), 0.4);
        if (shines > 0 && !light) {
          const flash = 1 + 0.6 * smooth((t - LIGHT.at) / 0.3) * smooth((LIGHT.at + 1.6 - t) / 1.2);
          halo(g, TREE.x, sy, 62 * flash, [255, 214, 130], 0.86 * shines);
        }
        const hook = CRANE.y + 12;
        at(g, x, hook, 1, () => {
          const long = sy - hook;
          draw(g, `M0 0L0 ${long - 6}`, 0.6, c(ink.line, 0.86, 0.6));
          for (let i = 0; i < 8 && shines > 0; i++) {
            const [a, r] = [(i / 8) * TAU + (t / 60) * TAU, (i % 2 ? 10 : 14) + wave(20, i) * 1];
            draw(g, `M${Math.cos(a) * 8} ${long + Math.sin(a) * 8}L${Math.cos(a) * r} ${long + Math.sin(a) * r}`, 0.8, shine(pick([222, 164, 50], [255, 232, 170]), 0.8 * shines));
          }
          star(g, 0, long, 7.4, light ? gold : `rgb(${mix([150, 116, 84], [255, 208, 108], shines).map(Math.round)})`);
          star(g, 0, long, 3.2, light ? "rgb(255,240,190)" : `rgb(${mix([186, 154, 116], [255, 248, 220], shines).map(Math.round)})`, Math.PI, 0);
        }, swing);
        // Where it sits down, the snow falls off the top.
        const falls = t - STAR.lands + 0.4;
        if (falls > 0 && falls < 3.4) for (let i = 0; i < 16; i++) {
          const q = seeded(i + 60);
          const [way, late, r] = [q() * 2 - 1, q() * 0.9, 0.7 + q()];
          const u = (falls - late) / 2.3;
          if (u > 0 && u < 1) disc(g, TREE.x + way * (5 + u * 26), TREE.tip + 6 + u * u * 54, r * (1 - u * 0.5), shine(pick([255, 255, 255], [226, 234, 250]), 1 - u * u), light ? 0.25 : 0);
        }
        if (light) {
          // By day nothing shines so far. It is the pigeons that go up from the town hall.
          const flies = (t - LIGHT.at) / 11;
          if (flies > 0 && flies < 1) for (let i = 0; i < 9; i++) {
            const u = flies * 1.3 - (i % 4) * 0.05;
            if (u < 0 || u > 1.2) continue;
            const [bx, by] = [-74 + (i % 5) * 8 - u * (120 + i * 16), -70 - Math.sin(Math.min(1, u) * 1.7) * (22 + (i % 3) * 7)];
            const flap = Math.sin(t * 15 + i * 2) * 1.5;
            draw(g, `M${bx - 2.4} ${by - flap}L${bx} ${by}L${bx + 2.4} ${by - flap}M${bx - 1.6} ${by}l2.6 0`, 0.8, shine([104, 112, 150], smooth(u * 8) * smooth((1.2 - u) * 4)));
          }
        }

        // ── The crew ──
        /** Arms go up where the light comes by. */
        const cheers = (far: number) => smooth((t - LIGHT.at - 0.6 - far / 130) / 0.7) * smooth((44 - (far % 7) * 0.5 - t) / 1.4);
        const near = ground;
        const ties = wave(36) * 0.08;
        guest(g, 60, FLOORS[1], 17, crew[1], { up: true, near: 0.98 + ties + cheers(20) * 0.5, far: 0.9 - ties }, litAt(-54));
        guest(g, 45.6, FLOORS[0], 17, crew[0], { up: true, near: 1.06 - ties, far: 0.92 + ties + cheers(40) * 0.5, step: 0.3 }, litAt(-34));
        scaffold(g);
        // A ball is hung on the lowest branch. It takes until the end to see that it hangs crooked.
        const hung = smooth((t - BALL.takes) / (BALL.hangs - BALL.takes)) * (1 - smooth((t - BALL.off - 0.8) / (BALL.down - BALL.off - 0.8)));
        const lifts = Math.max(hung * smooth((BALL.hangs + 2.4 - t) / 1.4), smooth((t - BALL.off + 1) / 1) * smooth((BALL.down - t + 0.6) / 1.4));
        const reach = 0.66 + lifts * 0.84 + cheers(44) * 0.8;
        const [ox, oy] = [LADDER.x + LADDER.lean * 0.47 + 4.6, LADDER.foot - LADDER.high * 0.47 + 0.4];
        const holding = t < BALL.hangs || t > BALL.off + 0.8;
        const [hx, hy] = handOf(-17, holding ? 0.66 + hung * 0.84 : reach);
        guest(g, ox, oy, -17, crew[2], { up: true, near: holding ? 0.66 + hung * 0.84 : reach, far: 0.86, step: 0.24 }, near);
        const [bx, by] = holding ? [ox + hx, oy + hy] : [ox + handOf(-17, 1.5)[0], oy + handOf(-17, 1.5)[1]];
        bauble(g, bx, by, 2.8, ink.red, 1.6, wave(12) * 0.12 * (holding ? 1 : 0.6));
        if (holding) disc(g, bx, by, 0.8, c(ink.skin, 0.9, 0.8), 0.2);
        guest(g, 146.4, -1.6, -17, wool[1], { near: 1.12, far: 0.98 }, near);
        // The one at the lever: it does not work, it has to be thought about, and then it does.
        const on = smooth((t - TRY.at + 0.3) / 0.3) * (1 - smooth((t - TRY.gives) / 0.5)) + smooth((t - LIGHT.at) / 0.35) * (1 - smooth((t - LIGHT.off) / 0.5));
        const wonders = smooth((t - TRY.gives - 0.6) / 0.6) * smooth((TRY.gives + 5 - t) / 0.7);
        switchBox(g, on);
        if (early > 0.4) for (let i = 0; i < 4; i++) draw(g, `M${LEVER.x + 5} ${LEVER.y - 2}l${3 + ((i * 7) % 5)} ${-4 + i * 2.4}`, 0.6, "rgb(255,206,96)");
        const grip = 1.12 - on * 0.42;
        guest(g, 21.4, -1.4, 18, { ...crew[0], hatInk: ink.red, coat: ink.blue, legs: ink.line }, { near: grip + wonders * 0.92 + cheers(60) * 0.6 * (1 - smooth((t - 44) / 2)), far: 0.2 + cheers(60) * 1.2 }, near);
        // The mayor ticks it off, and wipes the list for the next time.
        const wipes = smooth((t - 55) / 0.8) * smooth((58.6 - t) / 0.8);
        const ticks = [smooth((t - LIGHT.at - 0.6) / 0.8), smooth((t - LIGHT.down - 1) / 0.8)].map((k) => k * (1 - smooth((t - 56) / 1.6)));
        const writes = [LIGHT.at + 1, LIGHT.down + 1.4].reduce((sum, since) => sum + smooth((t - since + 0.9) / 0.6) * smooth((since + 0.9 - t) / 0.6), 0);
        ticks.forEach((k, i) => {
          if (k > 0) draw(g, `M-94 ${-29.8 + i * 7.6}l${1.6 * Math.min(1, k * 2)} ${2.2 * Math.min(1, k * 2)}${k > 0.5 ? `l${3.4 * (k * 2 - 1)} ${-5 * (k * 2 - 1)}` : ""}`, 1.2, "rgb(38,130,84)");
        });
        guest(g, -50, -3, -18, mayor, { near: 0.5 + Math.min(1, writes + wipes) * (0.76 + wave(90) * 0.05 * wipes), far: 0.3 }, 0);
        at(g, -50, -3, -0.6, () => (draw(g, "M-2.2-23.6Q.6-17.6 3-23.4", 1.1, "rgb(255,206,96)"), disc(g, 0.6, -19.8, 1.4, "rgb(255,214,120)", 0.3)));

        // ── Everybody else ──
        for (const { x: gx, y, s, as, near: rests } of guests) {
          if (gx < from) continue;
          const far = TREE.x - gx;
          const k = cheers(far);
          guest(g, gx, y - k * Math.abs(wave(80, gx)) * 0.7, s, as, { near: rests + k * (1.52 - rests), far: 0.2 + k * (s < 14 ? 1.2 : 0.4), step: 0.14 }, reached(far) * 0.8);
        }
        const hopes = smooth((t - TRY.at) / 0.5) * smooth((TRY.gives + 0.8 - t) / 0.9) * 0.6;
        fromBehind(g, -32, 0.72, FATHER, [0, cheers(118) * 0.9], near);
        const up = Math.max(cheers(104), hopes);
        at(g, 0, -cheers(104) * Math.abs(wave(60)) * 1.6, 1, () => fromBehind(g, -15, 0.5, CHILD, [up, up * 0.94], near));
        flakes(g, from, RIGHT, t, 4, 6);
      },
    },
  };
};
