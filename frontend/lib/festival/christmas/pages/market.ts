import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES, COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the stalls stand on the square, how large everything is there, and where people walk past in front of them. */
const SQUARE = -8;
const SMALL = 0.9;
const NEAR = -2;
/** The candle pyramid in the middle of the market is the light of this picture. The wheel is far behind it. */
const PYRAMID = { x: 34, y: -5.6, s: 0.85 };
const WHEEL = { x: -213, y: -64, r: 46, cars: 12 };
/** There is a second one far to the left, for a very wide window. */
const WHEELS = [WHEEL.x, WHEEL.x - 572];
const RIDE = { x: 176, half: 34 };
/** How often in a minute each of them goes round. */
const TURNS = { pyramid: 5, wheel: 1, ride: 4 };
/** The child that cannot see anything is lifted up, and sees the little door open. */
const FAMILY = 69;
const LIFTED = 7;
const DOOR = { opens: 28, shuts: 41 };
const DOWN = 49;
/** When a tree goes home, on two shoulders. */
const TREE = { starts: 11 };

const during = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
/** Where the hand of somebody is, who stands at x, y. */
const handAt = (x: number, y: number, ...how: Parameters<typeof handOf>) => {
  const [dx, dy] = handOf(...how);
  return [x + dx, y + dy] as const;
};

type Goods = "hearts" | "candles" | "toys" | "almonds" | "wine" | "balls" | "wool" | "stars";

/** Topics: the Christmas market. Every stall has one thing, and does it properly; and a child wants to see the pyramid. */
export const market: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, pool, fir, white, window, snowOn, snowfield, gift, flakes, cord, bauble, star, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at, label, inside } = pens;
  const gold = c(ink.gold, 0.98, 0.9);
  const wood = c(ink.wood, 0.9, 0.52);
  const dark = c(ink.bark, 0.92, 0.46);
  const DUSK: Rgb = pick([86, 100, 158], [10, 12, 34]);
  const GREY: Rgb = [186, 188, 196];
  /** Those who are on this market tonight, and in no other picture. */
  const [TEAL, OCHRE, LILAC, BRICK, MOSS, NAVY]: readonly Rgb[] = [[42, 128, 136], [196, 140, 62], [150, 122, 186], [182, 88, 66], [112, 132, 70], [62, 78, 130]];
  const guests: readonly Clothes[] = [
    { coat: TEAL, legs: ink.line, hat: "hood" },
    { coat: BRICK, legs: ink.bark, hair: GREY, skirt: true, hat: "bun", scarf: ink.cream },
    { coat: OCHRE, legs: NAVY, hat: "cap", hatInk: MOSS, scarf: TEAL },
    { coat: LILAC, legs: ink.line, hat: "bobble", hatInk: TEAL, scarf: OCHRE },
    { coat: NAVY, legs: ink.line, hair: [150, 84, 44], hat: "bobble", hatInk: OCHRE },
    { coat: MOSS, legs: ink.bark, hair: [196, 150, 84], skirt: true, hat: "hood" },
    { coat: ink.cream, legs: BRICK, hat: "cap", hatInk: BRICK, scarf: MOSS },
  ];

  // ── Behind it: the old town and its cathedral, solid and blue with the evening ──
  const FAR: Rgb = pick([176, 186, 218], [56, 56, 106]);
  const NEARER: Rgb = pick([158, 166, 204], [74, 66, 118]);
  const solid = (tint: Rgb) => `rgb(${tint.map(Math.round)})`;
  const houses = (g: Pen, from: number, seed: number, tint: Rgb, low: number, more: number, lit: number, snow: number) => {
    const q = seeded(seed);
    for (let x = FARTHEST; x < RIGHT; ) {
      const [w, h, gabled, k] = [15 + q() * 13, low + q() * more, q() < 0.55, q()];
      if (x + w > from) {
        const own = solid(mix(tint, ink.brick, k * 0.14));
        form(g, gabled ? `M${x} 0L${x} ${-h}L${x + w / 2} ${-h - w * 0.62}L${x + w} ${-h}L${x + w} 0Z` : `M${x} 0L${x} ${-h - 3}L${x + 3} ${-h - 11}L${x + w - 3} ${-h - 11}L${x + w} ${-h - 3}L${x + w} 0Z`, own, 0);
        if (k > 0.6) box(g, x + w * 0.68, -h - 14, 3, 12, own);
        for (let y = -h + 4; y < -20; y += 9) for (let i = 0; i < 2; i++) if (q() < lit) box(g, x + w * (0.22 + i * 0.36), y, 2.4, 3.4, light ? "rgba(255,255,255,.5)" : shine(ink.lamp, 0.5));
        if (snow) draw(g, gabled ? `M${x} ${-h}L${x + w / 2} ${-h - w * 0.62}L${x + w} ${-h}` : `M${x + 1} ${-h - 5}L${x + 3} ${-h - 11}L${x + w - 3} ${-h - 11}L${x + w - 1} ${-h - 5}`, snow, light ? "rgba(255,255,255,.95)" : "rgb(108,112,164)");
      }
      x += w - 0.4;
    }
  };
  const cathedral = (g: Pen, x: number) => at(g, x, 0, 0.94, () => {
    const stone = solid(mix(FAR, ink.stone, pick(0.3, 0.16)));
    const shaded = solid(mix(FAR, ink.stone, pick(0.12, 0.05)));
    form(g, "M18 0L18-62L46-62L46 0ZM12-61L22-78L38-78L48-61Z", shaded, 0);
    snowOn(g, "M22-77.6L38-77.6L46.6-63", 1.2);
    for (const s of [-34, -8]) {
      form(g, `M${s} 0L${s}-84L${s + 9}-118L${s + 18}-84L${s + 18} 0Z`, stone, 0);
      box(g, s + 12, -84, 6, 84, shaded);
      form(g, `M${s + 9}-118L${s + 18}-84L${s + 11}-84Z`, shaded, 0);
      box(g, s, -57, 18, 1, shaded);
      window(g, s + 6.4, s < -9 ? -76 : -82, 4.4, 11, 0.24);
      snowOn(g, `M${s + 0.6}-85L${s + 9}-117`, 1);
    }
    box(g, -16, -60, 8, 60, shaded);
    disc(g, 1, -65, 3.4, light ? "rgb(222,230,244)" : shine(ink.lamp, 0.36), 0);
    draw(g, "M1-67.4L1-65L2.6-64", 0.5, shaded);
    for (const v of [24, 32, 40]) window(g, v, -50, 3, 15, 0.22);
  });
  const wheelStand = (g: Pen, x: number) => draw(g, `M${x - 20} ${SQUARE}L${x} ${WHEEL.y}L${x + 20} ${SQUARE}M${x - 12} ${SQUARE - 24}L${x + 12} ${SQUARE - 24}`, 2, c(ink.line, 0.6, 0.3));
  const wheel = (g: Pen, x: number, turn: number) => {
    const { y, r, cars } = WHEEL;
    const rim = c(ink.cloth, 0.2, 0.34);
    for (const R of [r, r - 5]) {
      g.beginPath();
      g.arc(x, y, R, 0, TAU);
      g.strokeStyle = light ? c(ink.red, 0.75) : rim;
      g.lineWidth = 1;
      g.stroke();
    }
    for (let i = 0; i < cars; i++) {
      const a = (i / cars + turn) * TAU;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      draw(g, `M${x} ${y}L${(x + cx * r).toFixed(2)} ${(y + cy * r).toFixed(2)}`, 0.5, light ? c(ink.red, 0.5) : c(ink.cloth, 0, 0.24));
      for (const share of [0.4, 0.62, 0.84]) {
        const tint = COLOURED[(i + Math.round(share * 10)) % 4];
        if (!light) glow(g, x + cx * r * share, y + cy * r * share, 4, tint, 0.24);
        disc(g, x + cx * r * share, y + cy * r * share, 0.8, shine(tint, light ? 0.95 : 0.6), 0);
      }
    }
    // The cabins hang straight down wherever they are.
    for (let i = 0; i < cars; i++) {
      const a = (i / cars + turn) * TAU;
      at(g, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, () => {
        form(g, "M-4 2L4 2L3 8L-3 8Z", c([ink.red, ink.pine, ink.gold, ink.blue][i % 4], 0.94, 0.5), 0.4);
        form(g, "M-4.6 1.6C-4-2 4-2 4.6 1.6Z", light ? white : "rgb(120,134,170)", 0.3);
        disc(g, -1.2, 1.4, 1, c(ink.skin, 0.9, 0.5), 0.2);
      });
    }
    disc(g, x, y, 4, c(ink.gold, 0.98, 0.5), 0.6);
  };

  // ── The stalls ──
  const goods: Record<Goods, (g: Pen) => void> = {
    hearts: (g) => [-13, -4.4, 4.4, 13].forEach((x, i) => at(g, x, -22 + (i % 2) * 1.6, 0.92, () => (draw(g, "M0-3L0 0", 0.4), form(g, "M0 7C-6.6 2.6-4.6-2-1.8-1.4C-.6-1 0 0 0 .4C0 0 .6-1 1.8-1.4C4.6-2 6.6 2.6 0 7Z", c(ink.wood, 0.94, 0.82), 0.5), draw(g, "M-2.4 1.6q1.2-1.4 2.4 0t2.4 0M0 3.6l0 .1", 0.6, "#fff")))),
    candles: (g) => [-14, -9, -3.4, 2, 7.6, 13].forEach((x, i) => {
      const h = 5 + ((i * 5) % 4);
      box(g, x - 1.4, -13.6 - h, 2.8, h, c([ink.red, ink.cream, ink.pine][i % 3], 0.95, 0.84));
      draw(g, `M${x} ${-13.6 - h}l0-1.4`, 0.5);
      if (light) return;
      glow(g, x, -16 - h, 7, ink.lamp, 0.4);
      form(g, `M${x} ${-19 - h}C${x + 1.6} ${-16 - h} ${x + 1} ${-14 - h} ${x} ${-14 - h}C${x - 1} ${-14 - h} ${x - 1.6} ${-16 - h} ${x} ${-19 - h}Z`, "rgb(255,176,72)", 0);
    }),
    toys: (g) => {
      at(g, -11, -13.6, 0.9, () => (draw(g, "M-5-.6Q0 1.6 5-.6", 1, c(ink.red, 0.96)), form(g, "M-4-1.4L-3.4-5L1-5.2L2.4-9.4L5-7.4L4-6.4L3-4.6L3.4-1.4L2-1.4L1.4-3.6L-2-3.6L-2.8-1.4Z", c(ink.cream, 0.96, 0.9), 0.45)));
      // The nutcracker, who has seen every market so far.
      at(g, 1, -13.6, 0.95, () => (box(g, -2, -3.6, 4, 3.6, c(ink.blue, 0.94, 0.8)), box(g, -2.4, -7.6, 4.8, 4.2, c(ink.red, 0.96, 0.86)), disc(g, 0, -9, 1.8, c(ink.skin, 0.94), 0.3), box(g, -1.8, -14, 3.6, 3.8, c(ink.line, 0.95, 0.3)), box(g, -1.4, -8.6, 2.8, 1, "#fff")));
      at(g, 12, -13.6, 1, () => (plate(g, -5, -4.4, 6, 3.4, 0.6, c(ink.pine, 0.94, 0.8), 0.4), plate(g, 1.4, -6.4, 3.4, 5.4, 0.6, c(ink.red, 0.94, 0.86), 0.4), [-3.6, -0.4, 3].forEach((v) => disc(g, v, -0.8, 1, c(ink.line, 0.9, 0.4), 0.2))));
    },
    almonds: (g) => {
      // A copper pan, and paper cones beside it.
      form(g, "M-13-13.6C-13-20 1-20 1-13.6Z", c([206, 116, 66], 0.94, 0.82), 0.5);
      form(g, "M-11.6-18.2C-8-20.6-3-20.6-.4-18.2Z", c(ink.bark, 0.95, 0.7), 0.3);
      [6, 11, 16].forEach((x, i) => (form(g, `M${x}-13.6L${x - 2.6}-19.6L${x + 2.6}-19.6Z`, c([ink.red, ink.cream, ink.red][i], 0.95, 0.86), 0.4), disc(g, x, -20, 2.1, c(ink.bark, 0.9, 0.7), 0.3, 1.3)));
    },
    wine: (g) => {
      form(g, "M-13-13.6L-13.4-22L-2.6-22L-3-13.6Z", c(ink.line, 0.8, 0.5), 0.5);
      disc(g, -8, -22, 5.4, c([120, 24, 44], 0.96, 0.8), 0.5, 1.5);
      [3, 8, 13].forEach((x, i) => (plate(g, x - 1.8, -18, 3.6, 4.4, 0.6, c([ink.red, ink.pine, ink.blue][i], 0.95, 0.84), 0.45), draw(g, `M${x + 1.8}-17q2 .8 0 2.4`, 0.7)));
    },
    balls: (g) => [-14, -7, 0, 7, 14].forEach((x, i) => bauble(g, x, -28, 2.9 + (i % 2) * 0.7, [ink.red, ink.gold, ink.blue, ink.pine, ink.plum][i], 2 + (i % 3) * 2)),
    wool: (g) => {
      [-12, -4, 4].forEach((x, i) => (box(g, x, -27, 2.4, 11 - i, c([ink.red, ink.blue, ink.gold][i], 0.95, 0.84)), box(g, x + 3, -27, 2.4, 9 + i, c([ink.pine, ink.cream, ink.plum][i], 0.95, 0.84))));
      form(g, "M11-13.6L10.6-18C11-23 17-23 17.4-18L17-13.6Z", c(ink.red, 0.95, 0.84), 0.45);
      draw(g, "M10.4-14.6L17.6-14.6", 1.8, white);
    },
    stars: (g) => [[-13, -21, 4.6], [-3, -24, 5.4], [7, -20, 4.4], [15, -23.6, 3.8]].forEach(([x, y, r]) => (!light && glow(g, x, y, r * 2.4, ink.lamp, 0.36), star(g, x, y, r, light ? gold : "rgb(226,184,108)", 0.1))),
  };
  const stall = (g: Pen, x: number, kind: Goods, tint: Rgb, who: number) => at(g, x, SQUARE, SMALL, () => {
    box(g, -20, -34, 40, 34, light ? c(ink.bark, 0.5) : "rgb(66,42,38)");
    if (!light) glow(g, 0, -24, 30, ink.lamp, 0.46);
    else box(g, -19, -33, 38, 20, "rgba(255,226,160,.36)");
    somebody(g, who % 2 ? 6 : -5, -4, who % 2 ? -19 : 19, { ...guests[who % guests.length], apron: ink.cloth }, { near: 0.9, far: 0.7, up: true });
    goods[kind](g);
    // The counter, boards with a cloth of fir over them.
    plate(g, -22, -13.8, 44, 13.8, 0.6, wood, 0.6);
    for (let v = -16; v < 20; v += 6) draw(g, `M${v}-13L${v}-.4`, 0.4, dark);
    for (let v = -20; v < 20; v += 3) draw(g, `M${v}-13.4q1.6 ${2 + Math.sin(v * 0.6) * 1.2} 3 0`, 1.5, c(ink.pine, 0.94, 0.6));
    for (const v of [-20.4, 19]) box(g, v, -40, 1.6, 40, dark);
    // Its roof is a striped cloth under snow, with a pole on it for the cord.
    draw(g, "M0-46L0-57", 1.3, c(ink.wood, 0.94, 0.6));
    for (let i = 0; i < 8; i++) form(g, `M${-24 + i * 6}-36L${-18 + i * 4.5}-48L${-13.5 + i * 4.5}-48L${-18 + i * 6}-36Q${-21 + i * 6}-32.4 ${-24 + i * 6}-36Z`, i % 2 ? c(ink.cloth, 0.98, 0.6) : c(tint, 0.94, 0.62), 0.4);
    snowOn(g, "M-19.6-47.4Q-9-50.4 0-48.4T19.6-47.4", 3.6);
  });
  const STALLS: readonly (readonly [x: number, kind: Goods, tint: Rgb])[] = [
    [104, "candles", ink.pine], [-28, "hearts", ink.red], [-80, "toys", ink.blue], [-132, "wine", ink.gold],
    [-300, "balls", ink.plum], [-352, "almonds", ink.red], [-404, "wool", ink.pine], [-456, "stars", ink.blue],
    [-600, "hearts", ink.gold], [-652, "candles", ink.red], [-704, "toys", ink.pine],
  ];
  /** The top of the pole on a stall: every cord is fastened to one. */
  const pole = (x: number) => [x, SQUARE - 56.4 * SMALL] as const;

  // ── What goes round ──
  /** Things on a round floor, half of them behind the pole: the far ones first. */
  const round = (n: number, turn: number, half: number, draws: (x: number, near: number, i: number, way: number) => void, front: boolean) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n + turn) * TAU;
      const near = Math.sin(a);
      if (near > 0 === front) draws(Math.cos(a) * half, near, i, near > 0 ? -1 : 1);
    }
  };
  const FLOORS: readonly (readonly [y: number, half: number])[] = [[-24, 21], [-50, 15.6], [-73, 10.4]];
  /** Its base has a little door. Once in a minute it opens, and somebody plays. */
  const littleDoor = (g: Pen, t: number) => {
    const open = during(t, DOOR.opens, DOOR.opens + 1) * (1 - during(t, DOOR.shuts, DOOR.shuts + 1));
    const out = during(t, DOOR.opens + 1, DOOR.opens + 2.4) * (1 - during(t, DOOR.shuts - 1.4, DOOR.shuts));
    const arch = "M-5.4-1.4L-5.4-12C-5.4-19 5.4-19 5.4-12L5.4-1.4Z";
    form(g, arch, light ? "rgb(255,236,196)" : "rgb(255,214,136)", 0.5);
    if (open > 0) {
      if (!light) glow(g, 0, -9, 22, ink.lamp, 0.6 * open);
      inside(g, `M-12 3L-12-24L12-24L12 3Z`, () => at(g, 0, -1 + out * 1.6, 0.8 + out * 0.2, () => {
        form(g, "M-3.4 0L-1.7-7.4L1.7-7.4L3.4 0Z", c(ink.cloth, 0.98, 0.94), 0.4);
        form(g, "M-1.2-7L-6.4-10.4L-4.4-4Z", gold, 0.3);
        disc(g, 0, -9.4, 1.9, c(ink.skin, 0.94, 0.9), 0.35);
        // The trumpet is in both of its hands.
        draw(g, "M1.4-9L7.4-10.6", 0.9, gold);
        form(g, "M6.8-10.4L9.4-12.6L9.8-9.4Z", gold, 0.3);
        draw(g, "M1.2-6.2L4.4-9.2", 1, c(ink.cloth, 0.9, 0.86));
        disc(g, 4.4, -9.4, 0.8, c(ink.skin, 0.94, 0.9), 0.2);
      }));
    }
    for (const s of [-1, 1]) at(g, s * 5.4, 0, 1, () => {
      g.scale(-s * (1 - open * 1.5), 1);
      form(g, "M0-1.4L0-12C0-15.8 2.6-17.4 5.4-17.4L5.4-1.4Z", c(ink.pine, 0.94, 0.62), 0.5);
      disc(g, 4, -8, 0.6, gold, 0);
    });
    for (let i = 0; i < 4; i++) {
      const u = (t - DOOR.opens - 3 - i * 2.1) / 3.4;
      if (u <= 0 || u >= 1) continue;
      const [nx, ny] = [10 + u * 9 + Math.sin(u * 7 + i) * 2, -12 - u * 22];
      g.globalAlpha = smooth(u * 6) * smooth((1 - u) * 3);
      disc(g, nx, ny, 1.5, light ? c(ink.plum) : "rgb(255,222,150)", 0, 1.2, -0.3);
      draw(g, `M${nx + 1.2} ${ny}l0-5.4${i % 2 ? "q2.4 .6 2.2 2.8" : "l3.4-.8"}`, 0.7, light ? c(ink.plum) : "rgb(255,222,150)");
      g.globalAlpha = 1;
    }
  };
  const pyramid = (g: Pen, t: number) => at(g, PYRAMID.x, PYRAMID.y, PYRAMID.s, () => {
    const turn = (t / 60) * TURNS.pyramid;
    if (!light) (glow(g, 0, -52, 84, ink.lamp, 0.42), glow(g, 0, -30, 44, ink.lamp, 0.3));
    form(g, "M-21 0L-19-22L19-22L21 0Z", c(ink.red, 0.94, 0.78), 0.7);
    for (const v of [-13, 13]) window(g, v - 2.6, -16, 5.2, 9, 1);
    littleDoor(g, t);
    snowOn(g, "M-22-22.6L22-22.6", 2);
    FLOORS.forEach(([y, half], f) => {
      const next = FLOORS[f + 1] ?? [-90, 6];
      const [sp, n] = [turn * (f % 2 ? -1 : 1), [8, 6, 5][f]];
      if (!light) glow(g, 0, y - 9, half * 1.3, ink.lamp, 0.5);
      const figure = (x: number, near: number, i: number, way: number) => at(g, x * 0.82, y - 1.4 + near * 1.7, 0.86 + near * 0.1, () => {
        const paint = c([ink.blue, ink.plum, ink.pine, ink.cream, ink.red][(i + f) % 5], 0.96, 0.94);
        if (f === 0) at(g, 0, 0, way * (f % 2 ? -1 : 1), () => (form(g, "M-6 0L-5.4-6L-7-9L-4.6-8L2-8.4L3.6-13L7-11L5.6-9.6L4.4-7L4.4 0L3 0L2.4-4L-3.4-4L-4 0Z", c(ink.cream, 0.97, 0.94), 0.45), draw(g, "M-1.6-8L1.6-8", 1.8, paint)));
        else if (f === 1) (form(g, "M-3 0L-1.6-7.6L1.6-7.6L3 0Z", paint, 0.45), disc(g, 0, -9.2, 1.7, c(ink.skin, 0.94), 0.35), draw(g, "M1-6L3.6-7.4", 0.9));
        else (form(g, "M-2.4 0L0-7L2.4 0Z", c(ink.cloth, 0.98, 0.96), 0.4), disc(g, 0, -7.8, 1.3, c(ink.skin, 0.94), 0.3), form(g, "M-.6-5.4L-4-7.4L-2.4-3.4ZM.6-5.4L4-7.4L2.4-3.4Z", gold, 0.3));
      });
      round(n, sp, half, figure, false);
      draw(g, `M0 ${y}L0 ${next[0]}`, 2.6, c(ink.wood, 0.94, 0.8));
      round(n, sp, half, figure, true);
      plate(g, -half - 1.6, y - 1.4, half * 2 + 3.2, 3.6, 1.4, c(ink.pine, 0.94, 0.76), 0.6);
      for (const side of [-1, 1]) {
        draw(g, `M${side * half} ${y}L${side * (next[1] + 1)} ${next[0] + 2}`, 1.3, c(ink.red, 0.94, 0.82));
        const cx = side * (half + 0.4);
        box(g, cx - 0.9, y - 6, 1.8, 4.8, c(ink.cream, 0.98, 0.96));
        draw(g, `M${cx} ${y - 6}l0-1.2`, 0.5);
        if (light) continue;
        glow(g, cx, y - 7, 10, ink.lamp, 0.8);
        disc(g, cx, y - 7.8 - Math.sin((t / 6) * 5 * TAU + half * side) * 0.2, 1, "rgb(255,206,110)", 0, 1.8);
      }
    });
    // The blades over it, which the warm air of the candles turns.
    plate(g, -7, -91, 14, 2.4, 1, c(ink.pine, 0.94, 0.76), 0.5);
    draw(g, "M0-91L0-99", 1.4, c(ink.wood, 0.94, 0.8));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9 + turn * 2) * TAU;
      const [x, near] = [Math.cos(a) * 25, Math.sin(a)];
      form(g, `M0-99L${(x - 3.2 * near).toFixed(1)} ${(-99 + near * 3.6 - 1.6).toFixed(1)}L${(x + 3.2 * near).toFixed(1)} ${(-99 + near * 3.6 + 1.6).toFixed(1)}Z`, c(ink.wood, near > 0 ? 0.92 : 0.7, near > 0 ? 0.84 : 0.6), 0.4);
    }
    star(g, 0, -104, 4.6, gold);
  });
  const rideRoof = (g: Pen) => at(g, RIDE.x, SQUARE, SMALL, () => {
    const { half } = RIDE;
    const [stripe, trim, plain] = [c(ink.red, 0.94, 0.52), c(ink.gold, 0.98, 0.6), c(ink.cloth, 0.98, 0.56)];
    for (let i = 0; i < 10; i++) {
      const [a, b] = [-1 + i * 0.2, -1 + (i + 1) * 0.2].map((u) => Math.sin((u * Math.PI) / 2) * (half + 3));
      form(g, `M0-74L${a.toFixed(1)}-50L${b.toFixed(1)}-50Z`, i % 2 ? plain : stripe, 0.4);
      form(g, `M${a.toFixed(1)}-50L${b.toFixed(1)}-50L${b.toFixed(1)}-46Q${((a + b) / 2).toFixed(1)}-42.6 ${a.toFixed(1)}-46Z`, i % 2 ? stripe : trim, 0.4);
    }
    draw(g, "M0-74L0-80", 1);
    form(g, "M0-80L9-77.4L0-75Z", c(ink.pine, 0.95, 0.6), 0.4);
    snowOn(g, "M-13-66L0-74L13-66", 2.2);
    plate(g, -half - 5, -3, half * 2 + 10, 5, 2, c(ink.plum, 0.9, 0.5), 0.6);
  });
  const ride = (g: Pen, t: number) => at(g, RIDE.x, SQUARE, SMALL, () => {
    const turn = (t / 60) * TURNS.ride;
    if (!light) glow(g, 0, -28, 44, ink.lamp, 0.2);
    const horse = (x: number, near: number, i: number, way: number) => {
      const up = Math.sin(turn * TAU * 3 + i * 2.4) * 2.6;
      const k = 0.8 + near * 0.18;
      draw(g, `M${x} ${-3 + near * 1.6}L${x}-47`, 1, c(ink.gold, 0.98, 0.7));
      at(g, x, -10 + near * 2 + up, k * way, () => {
        form(g, "M-9 5L-8.4-1L-11.4-2.6L-8-4.6L3-5L6-12.4L12-10L10.6-7L8-6L7-.6L9.6 4.4L7.6 5L4.6.4L-4.6.4L-7 5Z", c([ink.cloth, ink.wood, ink.blue, ink.cream, ink.plum][i % 5], 0.95, 0.66), 0.5);
        form(g, "M5-12.4L1.6-5L3.4-5L7-12Z", c(ink.gold, 0.98, 0.7), 0.3);
        draw(g, "M-3-5.4L2-5.4", 2.4, c(ink.red, 0.95, 0.66));
      });
      // Whoever rides holds on to the pole.
      if (i % 2 === 0) somebody(g, x - 3.6 * way, -11.4 + near * 2 + up, 13 * k * way, guests[(i + 3) % 7], { sits: true, near: 0.72, far: 0.8, up: true });
    };
    round(7, turn, 29, horse, false);
    plate(g, -6, -48, 12, 46, 1, c(ink.gold, 0.9, 0.5), 0.6);
    for (let y = -44; y < -6; y += 9) draw(g, `M-6 ${y + 6}L6 ${y}`, 2, c(ink.red, 0.9, 0.52));
    round(7, turn, 29, horse, true);
    for (let i = 0; i < 9; i++) {
      const x = Math.sin(((i / 8) * 2 - 1) * (Math.PI / 2)) * 36;
      const bright = light ? 0 : 0.5 + 0.5 * Math.sin((t / 6) * 5 * TAU + i * 2);
      if (bright) glow(g, x, -44, 5, ink.lamp, 0.34 * bright);
      disc(g, x, -44, 1, light ? c(ink.cream) : `rgb(${mix(ink.gold, [255, 236, 190], bright * 0.6).map(Math.round)})`, light ? 0.3 : 0);
    }
  });

  // ── Those who are here ──
  /** A man with a barrel organ, his hand on its crank. */
  const organ = (g: Pen, t: number) => at(g, 143, -4, 1, () => {
    const a = (t / 60) * TAU * 30;
    pool(g, -4, 0, 15, DUSK, pick(0.34, 0.5), 2.6);
    const [cx, cy] = [-7.6 + Math.cos(a) * 1.7, -9.6 + Math.sin(a) * 1.7];
    somebody(g, 0, 0, -17, { coat: NAVY, legs: ink.bark, hat: "cap", hatInk: BRICK, scarf: OCHRE, hair: GREY }, { near: 0.9 - Math.sin(a) * 0.2, far: 0.9, up: true });
    for (const v of [-15.6, -9.6]) (disc(g, v, -2.4, 2.4, c(ink.wood, 0.94, 0.6), 0.5), disc(g, v, -2.4, 0.7, gold, 0));
    plate(g, -18, -13, 10.4, 9, 0.6, c(BRICK, 0.94, 0.62), 0.5);
    box(g, -18.6, -14, 11.6, 1.4, c(ink.gold, 0.94, 0.7));
    for (let i = 0; i < 4; i++) box(g, -16.6 + i * 2, -19 + Math.abs(i - 1.5) * 1.2, 1.4, 5.4 - Math.abs(i - 1.5) * 1.2, c(ink.gold, 0.94, 0.7));
    label(g, "HO HO", -12.8, -8.6, 2.9, c(ink.cream, 0.98, 0.9), "800 {} ui-serif, Georgia, serif");
    draw(g, `M-7.6-9.6L${cx} ${cy}`, 0.8, gold);
    disc(g, cx, cy, 0.9, c(ink.skin, 0.94, 0.9), 0.25);
  });
  /** An old lady with a basket on her arm. What is in it is still alive, and has never seen so much light. */
  const ladyWithGoose = (g: Pen, t: number) => {
    const [x, y, s] = [2, -4, 17];
    somebody(g, x, y, s, guests[1], { near: 0.62, far: 0.3, step: 0.1 });
    const [hx, hy] = handAt(x, y, s, 0.62);
    const looks = Math.sin((t / 60) * TAU * 7) > 0 ? 1 : -1;
    draw(g, `M${hx + 1} ${hy + 3.6}C${hx} ${hy - 2} ${hx + 2.6} ${hy - 5.6 + Math.sin((t / 60) * TAU * 14) * 0.5} ${hx + 1.4} ${hy - 6.6}`, 1.7, c(ink.cloth, 0.98, 0.9));
    form(g, `M${hx + 1.4 + looks * 0.8} ${hy - 7.4}l${looks * 2.6} .8l${-looks * 2.4} .6Z`, "rgb(236,150,60)", 0.2);
    form(g, `M${hx - 3.6} ${hy + 2.4}L${hx + 5} ${hy + 2.4}L${hx + 4} ${hy + 6.8}L${hx - 2.6} ${hy + 6.8}Z`, c(ink.wood, 0.94, 0.7), 0.4);
    draw(g, `M${hx - 3} ${hy + 2.4}Q${hx + 0.6} ${hy - 3.4} ${hx + 4.4} ${hy + 2.4}`, 0.8, c(ink.wood, 0.94, 0.7));
    disc(g, hx, hy - 0.2, 0.8, c(ink.skin, 0.94, 0.9), 0.2);
  };
  const hand = (g: Pen, x: number, y: number, r = 0.9) => disc(g, x, y, r, c(ink.skin, 0.94, 0.9), 0.25);
  /** The tree they have bought is longer than both of them, so it takes two. They come through the whole market, from one end to the other. */
  const treeCarriers = (g: Pen, t: number, from: number) => {
    const x = RIGHT + 30 - ((((t - TREE.starts + 60) % 60) / 60) * (RIGHT + 60 - FARTHEST));
    if (x < from - 60 || x > RIGHT + 24) return;
    const [front, back] = [0, 0.5].map((late) => NEAR - Math.abs(Math.sin((t * 1.5 + late) * Math.PI)) * 0.8);
    const goes = (late: number) => 0.2 + 0.4 * Math.abs(Math.sin((t * 1.5 + late) * Math.PI));
    const [a, b] = [handAt(x, front, -18, 0.8), handAt(x + 25, back, -18, 0.8)];
    pool(g, x + 12, NEAR + 0.6, 24, DUSK, pick(0.3, 0.44), 2);
    somebody(g, x, front, -18, { coat: MOSS, legs: ink.bark, hat: "cap", hatInk: BRICK, scarf: ink.cream }, { near: 0.8, far: 0.9, step: goes(0), up: true });
    somebody(g, x + 25, back, -18, { coat: TEAL, legs: ink.line, hair: [150, 84, 44], hat: "bobble", hatInk: OCHRE }, { near: 0.8, far: 0.9, step: goes(0.5), up: true });
    // Its stump goes first, its tip comes last and bobs.
    at(g, a[0], a[1] - 0.6, 1, () => {
      box(g, -13, -1.4, 7, 2.8, c(ink.wood, 0.95, 0.74));
      disc(g, -13, 0, 1.4, c(mix(ink.wood, ink.cream, 0.5), 0.98, 0.8), 0.3, 1.5);
      const green = c(ink.pine, 0.94, 0.66);
      let [over, under] = ["M-8-2.4", ""];
      for (let i = 0; i < 10; i++) {
        const [v, half] = [-6 + i * 4.4, 4.6 * (1 - i / 11) + 0.4];
        over += `L${v} ${-half}L${v + 5.4} ${-half - 0.9}`;
        under = `L${v + 5.4} ${half + 0.9}L${v} ${half}${under}`;
      }
      form(g, `${over}L43-.6L43 .6${under}L-8 2.4Z`, green, 0.45);
      for (let i = 0; i < 9; i++) draw(g, `M${-4 + i * 4.6}-${2.4 - i * 0.2}l3.6 .8M${-3 + i * 4.6} ${2.2 - i * 0.2}l3.8-.6`, 0.6, c(mix(ink.pine, ink.line, 0.3), 0.8, 0.6));
      // String round it, at four places.
      for (const [v, half] of [[-2, 4.8], [8, 3.9], [19, 2.9], [30, 2]]) draw(g, `M${v} ${-half - 0.6}Q${v + 2.6} 0 ${v} ${half + 0.6}`, 0.7, c(ink.cream, 0.98, 0.86));
    }, Math.atan2(b[1] - a[1], b[0] - a[0]));
    hand(g, a[0], a[1] + 0.6, 1);
    hand(g, b[0], b[1] + 0.6, 1);
  };
  /** Two who have shared one gingerbread heart: she has it round her neck. */
  const couple = (g: Pen) => {
    somebody(g, -107, NEAR - 2, 18, guests[2], { near: 0.24, far: 0.3, step: 0.1 });
    somebody(g, -98, NEAR - 2, -17, guests[5], { near: 0.5, far: 0.6, step: 0.1 });
    at(g, -100, NEAR - 12.4, 0.5, () => (draw(g, "M-3-4L0 0L2-4", 0.8), form(g, "M0 5C-5.4 1.6-4-2.4-1.6-2C-.6-1.6 0-.8 0-.4C0-.8.6-1.6 1.6-2C4-2.4 5.4 1.6 0 5Z", c(ink.wood, 0.94, 0.86), 0.7), draw(g, "M-2 .4q1-1 2 0t2 0", 0.8, "#fff")));
  };
  const family = (g: Pen, t: number) => {
    const up = during(t, LIFTED, LIFTED + 1.6) * (1 - during(t, DOWN, DOWN + 1.8));
    const holds = during(t, LIFTED - 1.4, LIFTED - 0.4) * (1 - during(t, DOWN + 2, DOWN + 2.8));
    // Until somebody has understood, it hops.
    const hops = Math.abs(Math.sin(t * TAU * 0.75)) * 3.4 * (1 - during(t, LIFTED - 1.8, LIFTED - 1.4)) * smooth(t / 1.2);
    const plays = during(t, DOOR.opens + 2, DOOR.opens + 3) * (1 - during(t, DOOR.shuts, DOOR.shuts + 1.4));
    const points = 1.36 + 0.1 * Math.sin(t * TAU * 0.5) + plays * Math.abs(Math.sin(t * TAU * 1)) * 0.5;
    const child = { coat: ink.red, legs: ink.line, hat: "bobble" as const, hatInk: ink.gold };
    const [tall, y] = [-19, NEAR];
    const [cx, cy] = [FAMILY - 8.4 + 7.8 * up, y - hops - 13.4 * up - Math.sin(up * Math.PI) * 2.4];
    const sits = up > 0.9;
    const father = { ...guests[2], coat: TEAL, scarf: undefined };
    pool(g, FAMILY + 6, y + 0.4, 17, DUSK, pick(0.34, 0.5), 2);
    somebody(g, FAMILY + 10, y - 1, -17.6, guests[3], { near: 0.3, far: 0.2, step: 0.1, up: true });
    somebody(g, cx, cy, -12.4, child, sits ? { sits, near: points, far: 0.8 + plays * points * 0.6, up: true } : { near: 1.5 * (1 - holds) + 0.4, far: 1.2 * (1 - holds) + 0.3, step: 0.1, up: true });
    const lifts = (0.4 + up * 0.45) * holds + 0.06;
    somebody(g, FAMILY, y, tall, father, { near: lifts, far: lifts, step: 0.12, up: true });
    if (!sits) return;
    // It sits behind his head, its legs hang down in front of him, and he has it by the boots.
    const leg = `M${cx} ${cy - 3.8}L${cx - 2.4} ${cy - 3.5}L${cx - 2.6} ${cy - 0.7}`;
    draw(g, leg, 1.9);
    draw(g, leg, 1.3, c(ink.line, 0.8, 0.42));
    draw(g, `M${cx - 2.4} ${cy - 0.3}L${cx - 3.8} ${cy - 0.2}`, 1, c(ink.line, 0.95, 0.24));
    hand(g, ...handAt(FAMILY, y, tall, lifts));
  };
  /** A pillar for posters. */
  const pillar = (g: Pen, x: number) => at(g, x, SQUARE + 1, 0.56, () => {
    pool(g, -4, 0, 26, DUSK, pick(0.3, 0.5), 3);
    const G = g.createLinearGradient(-17, 0, 17, 0);
    G.addColorStop(0, c(ink.plum, 0.6, 0.4));
    G.addColorStop(1, c(ink.plum, 0.44, 0.56));
    box(g, -17, -62, 34, 62, G);
    form(g, "M-20-60L-20-65L20-65L20-60ZM-15-65C-13-76 13-76 15-65Z", c(ink.plum, 0.76, 0.6), 0.8);
    snowOn(g, "M-13.6-68C-10-75.4 10-75.4 13.6-68", 3.4);
    plate(g, -13, -54, 26, 32, 0.6, c(ink.cream, 0.94, 0.72), 0.6);
    label(g, "TONIGHT", 0, -47.6, 4.6, pick(c(ink.line, 0.9), "rgb(58,40,54)"), "800 {} ui-serif, Georgia, serif");
    label(g, "NO BUGS", 0, -41, 5, pick(c(ink.red, 0.95), "rgb(150,34,44)"), "800 {} ui-serif, Georgia, serif");
    star(g, 0, -31, 5.4, c(ink.gold, 0.95, 0.7), 0, 0);
  });
  /** At the very edge stands a sledge that waits for its presents to be carried home. */
  const sledge = (g: Pen, x: number) => at(g, x, NEAR + 1, 0.9, () => {
    pool(g, 0, 0, 17, DUSK, pick(0.36, 0.5), 2);
    gift(g, -8, -5, 9, 7, ink.blue, ink.gold);
    gift(g, 1.6, -5, 6.4, 9, ink.red, ink.cloth);
    draw(g, "M-13-.6L10-.6C14-.6 15-4 12.6-6M-8-.6L-8-4.6M6-.6L6-4.6", 1.3, c(ink.line, 0.9, 0.5));
    plate(g, -12, -5.4, 23, 1.8, 0.6, wood, 0.5);
    draw(g, "M12.6-6Q19-3 23-.4", 0.5, c(ink.red, 0.95, 0.7));
  });

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([156, 184, 224], [44, 50, 112]), pick([255, 220, 196], [150, 92, 118]));
        stars(g, from, RIGHT, -70);
        houses(g, from, 23, FAR, 34, 22, 0.2, 0);
        cathedral(g, 122);
        mist(g, from, RIGHT, -56, -8, pick([240, 234, 244], [92, 68, 104]), pick(0.6, 0.4));
        houses(g, from, 57, NEARER, 24, 18, 0.42, 0.9);
        mist(g, from, RIGHT, -44, 0, pick([244, 234, 236], [96, 66, 92]), pick(0.7, 0.5));
        for (const x of WHEELS) if (x > from) wheelStand(g, x);
        snowfield(g, from, RIGHT, (x) => -13 - Math.sin(x * 0.02) * 1, 3, pick(1, 0.7));
        for (const [x, h] of [[74, 46], [139, 40], [-1, 40], [-54, 42], [-106, 36], [-160, 46], [-274, 42], [-326, 36], [-378, 40], [-430, 34], [-486, 48], [-546, 40], [-626, 38], [-678, 42]] as const) if (x > from) (pool(g, x, SQUARE, 12, DUSK, pick(0.24, 0.4), 2.4), fir(g, seeded(Math.abs(x)), x, SQUARE, h, pick(0.66, 0.36)));
        // Light on the snow: a little in front of every stall, and most of it round the pyramid.
        if (!light) (pool(g, PYRAMID.x, SQUARE + 3, 92, ink.lamp, 0.74, 9), STALLS.forEach(([x]) => x > from && pool(g, x, SQUARE + 3, 32, ink.lamp, 0.4, 4)), pool(g, RIDE.x, SQUARE + 3, 44, ink.lamp, 0.3, 4));
        else STALLS.forEach(([x]) => x > from && pool(g, x - 7, SQUARE + 1, 30, DUSK, 0.3, 3.4));
        if (light) (pool(g, PYRAMID.x - 8, SQUARE + 1, 32, DUSK, 0.36, 4), pool(g, RIDE.x - 8, SQUARE + 1, 44, DUSK, 0.32, 4));
        STALLS.forEach(([x, kind, tint], i) => x > from + 10 && stall(g, x, kind, tint, i + 1));
        rideRoof(g);
        for (const x of [-159, -510, -564]) if (x > from) lampPost(g, x, SQUARE + 2, 34);
        for (const [x, i, s, near] of [[94, 0, 17, 0.9], [97, 3, 12, 1.2], [118, 6, -17, 0.8], [-14, 4, -17, 0.7], [-42, 3, 16, 0.9], [-66, 6, -12, 1.4], [-119, 5, -16, 0.9], [-146, 0, 17, 0.9], [-174, 1, 16, 0.2], [-284, 3, -16, 0.8], [-314, 5, 16, 0.7], [-366, 4, 16, 0.8], [-390, 2, -17, 0.7], [-440, 0, -17, 0.8], [-586, 1, -16, 0.8], [-640, 6, -16, 0.8]] as const) if (x > from) somebody(g, x, SQUARE + 1.6, s, guests[i], { near, step: 0.3 });
        couple(g);
        sledge(g, -186);
        if (from < -540) pillar(g, -536);
      },
      moves: (g, t, from) => {
        for (const x of WHEELS) if (x > from) wheel(g, x, (t / 60) * TURNS.wheel);
        STALLS.forEach(([x, kind], i) => {
          if (x < from + 10) return;
          if (kind === "wine" || kind === "almonds") steam(g, x - 7, SQUARE - 22, 22, t + i, 16, 1, 0.4);
          const next = STALLS[i + 1]?.[0];
          if (next !== undefined && x - next < 60) cord(g, pole(next), pole(x), 4, light ? null : t, { tints: CANDLES, size: 0.9 });
        });
        // From the poles up to the plate under the blades.
        const top = PYRAMID.y - 90 * PYRAMID.s;
        cord(g, [PYRAMID.x + 6, top], pole(STALLS[0][0]), 6, light ? null : t, { tints: CANDLES, size: 0.9 });
        cord(g, pole(STALLS[1][0]), [PYRAMID.x - 6, top], 6, light ? null : t, { tints: CANDLES, size: 0.9 });
        pyramid(g, t);
        ride(g, t);
        organ(g, t);
        ladyWithGoose(g, t);
        flakes(g, from, RIGHT, t, 4, 2);
        family(g, t);
        treeCarriers(g, t, from);
      },
    },
  };
};
