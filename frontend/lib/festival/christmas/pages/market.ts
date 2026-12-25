import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The candle pyramid in the middle of the market, and the wheel far behind it. */
const PYRAMID = { x: 34, y: 0 };
const WHEEL = { x: -213, y: -62, r: 50, cars: 12 };
/** There is a second one far to the left, for a very wide window. */
const WHEELS = [WHEEL.x, WHEEL.x - 572];
const RIDE = { x: 172, y: -2, half: 34 };
/** How often in a minute each of them goes round. */
const TURNS = { pyramid: 5, wheel: 1, ride: 4 };

type Goods = "hearts" | "candles" | "toys" | "almonds" | "wine" | "balls" | "wool" | "stars";

/** Topics: the Christmas market. Every stall has one thing, and does it properly. */
export const market: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, wool, fir, white, window, snowOn, snowfield, flakes, cord, bauble, star, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = c(ink.wood, 0.9, 0.66);
  const dark = c(ink.bark, 0.92, 0.6);

  // ── Behind it: the old town, its cathedral and the wheel ──
  const town = (g: Pen, from: number) => {
    const q = seeded(23);
    for (let x = FARTHEST; x < RIGHT; ) {
      const [w, h, kind] = [15 + q() * 13, 30 + q() * 26, q()];
      if (x + w > from) {
        form(g, kind < 0.5 ? `M${x} 0L${x} ${-h}L${x + w / 2} ${-h - w * 0.7}L${x + w} ${-h}L${x + w} 0Z` : `M${x} 0L${x} ${-h - 4}L${x + 3} ${-h - 13}L${x + w - 3} ${-h - 13}L${x + w} ${-h - 4}L${x + w} 0Z`, c(mix(ink.dusk, ink.brick, 0.24), 0.5, 0.36), 0);
        for (let y = -h + 3; y < -14; y += 9) for (let i = 0; i < 2; i++) if (q() < 0.55) window(g, x + w * (0.22 + i * 0.36), y, 2.6, 3.6, 0.8);
        snowOn(g, kind < 0.5 ? `M${x - 0.6} ${-h}L${x + w / 2} ${-h - w * 0.7}L${x + w + 0.6} ${-h}` : `M${x + 1} ${-h - 6}L${x + 3} ${-h - 13}L${x + w - 3} ${-h - 13}L${x + w - 1} ${-h - 6}`, 1.8);
      }
      x += w + 0.6;
    }
  };
  const cathedral = (g: Pen, x: number) => at(g, x, 0, 1, () => {
    const stone = c(mix(ink.dusk, ink.stone, 0.5), 0.62, 0.42);
    form(g, "M-30 0L-30-58L-26-64L42-64L46-58L46 0Z", stone, 0.45);
    snowOn(g, "M-26-63L-22-76L38-76L43-63", 2.6);
    form(g, "M-26-63L-22-76L38-76L43-63Z", c(ink.dusk, 0.5, 0.34), 0.4);
    for (const s of [-34, -8]) {
      form(g, `M${s} 0L${s}-84L${s + 2}-88L${s + 9}-116L${s + 16}-88L${s + 18}-84L${s + 18} 0Z`, stone, 0.45);
      draw(g, `M${s}-84L${s + 18}-84M${s}-56L${s + 18}-56M${s + 9}-116L${s + 9}-121`, 0.6);
      window(g, s + 6.4, -78, 5.2, 14, 0.8);
      snowOn(g, `M${s + 1}-86L${s + 9}-115L${s + 17}-86`, 1.6);
    }
    // The rose window over its door.
    if (!light) glow(g, 0.6, -46, 16, ink.lamp, 0.5);
    disc(g, 0.6, -46, 6, light ? "rgb(170,196,226)" : "rgb(255,206,130)", 0.6);
    for (let i = 0; i < 6; i++) draw(g, `M.6-46l${(Math.cos((i * TAU) / 6) * 6).toFixed(1)} ${(Math.sin((i * TAU) / 6) * 6).toFixed(1)}`, 0.5);
    for (const v of [16, 25, 34]) window(g, v, -52, 4, 18, 0.75);
  });
  const wheelStand = (g: Pen, x: number) => {
    draw(g, `M${x - 20} 0L${x} ${WHEEL.y}L${x + 20} 0M${x - 12} -24L${x + 12} -24`, 2, c(ink.line, 0.6, 0.4));
  };
  const wheel = (g: Pen, x: number, turn: number) => {
    const { y, r, cars } = WHEEL;
    const rim = c(ink.cloth, 0.2, 0.6);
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
      draw(g, `M${x} ${y}L${(x + cx * r).toFixed(2)} ${(y + cy * r).toFixed(2)}`, 0.5, light ? c(ink.red, 0.5) : c(ink.cloth, 0, 0.4));
      for (const share of [0.4, 0.62, 0.84]) {
        const tint = COLOURED[(i + Math.round(share * 10)) % 4];
        if (!light) glow(g, x + cx * r * share, y + cy * r * share, 5, tint, 0.5);
        disc(g, x + cx * r * share, y + cy * r * share, 0.8, shine(tint, 0.95), 0);
      }
    }
    // The cabins hang straight down wherever they are.
    for (let i = 0; i < cars; i++) {
      const a = (i / cars + turn) * TAU;
      at(g, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, () => {
        form(g, "M-4 2L4 2L3 8L-3 8Z", c([ink.red, ink.pine, ink.gold, ink.blue][i % 4], 0.94, 0.8), 0.5);
        form(g, "M-4.6 1.6C-4-2 4-2 4.6 1.6Z", white, 0.4);
        disc(g, -1.2, 1.4, 1, c(ink.skin, 0.9, 0.8), 0.25);
      });
    }
    disc(g, x, y, 4, gold, 0.6);
  };

  // ── The stalls ──
  const goods: Record<Goods, (g: Pen) => void> = {
    hearts: (g) => [-13, -4.4, 4.4, 13].forEach((x, i) => at(g, x, -22 + (i % 2) * 1.6, 0.92, () => (draw(g, "M0-3L0 0", 0.4), form(g, "M0 7C-6.6 2.6-4.6-2-1.8-1.4C-.6-1 0 0 0 .4C0 0 .6-1 1.8-1.4C4.6-2 6.6 2.6 0 7Z", c(ink.wood, 0.94, 0.82), 0.5), draw(g, "M-2.4 1.6q1.2-1.4 2.4 0t2.4 0M0 3.6l0 .1", 0.6, "#fff")))),
    candles: (g) => [-14, -9, -3.4, 2, 7.6, 13].forEach((x, i) => {
      const h = 5 + ((i * 5) % 4);
      box(g, x - 1.4, -13.6 - h, 2.8, h, c([ink.red, ink.cream, ink.pine][i % 3], 0.95, 0.84));
      if (!light) glow(g, x, -16 - h, 7, ink.lamp, 0.5);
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
    stars: (g) => [[-13, -21, 4.6], [-3, -24, 5.4], [7, -20, 4.4], [15, -23.6, 3.8]].forEach(([x, y, r]) => (!light && glow(g, x, y, r * 2.4, ink.lamp, 0.5), star(g, x, y, r, light ? gold : "rgb(255,214,128)", 0.1))),
  };
  const stall = (g: Pen, x: number, kind: Goods, tint: Rgb, who: number) => at(g, x, 0, 1, () => {
    box(g, -20, -34, 40, 34, light ? c(ink.bark, 0.5) : "rgb(74,48,38)");
    if (!light) glow(g, 0, -24, 32, ink.lamp, 0.66);
    else box(g, -19, -33, 38, 20, "rgba(255,226,160,.42)");
    somebody(g, who % 2 ? 6 : -5, -4, who % 2 ? -19 : 19, wool[who % wool.length], { near: 0.9, far: 0.7 });
    goods[kind](g);
    // The counter, boards with a cloth of fir over them.
    plate(g, -22, -13.8, 44, 13.8, 0.6, wood, 0.6);
    for (let v = -16; v < 20; v += 6) draw(g, `M${v}-13L${v}-.4`, 0.4, dark);
    for (let v = -20; v < 20; v += 3) draw(g, `M${v}-13.4q1.6 ${2 + Math.sin(v * 0.6) * 1.2} 3 0`, 1.5, c(ink.pine, 0.94, 0.8));
    for (const v of [-20.4, 19]) box(g, v, -40, 1.6, 40, dark);
    // Its roof is a striped cloth under snow.
    for (let i = 0; i < 8; i++) form(g, `M${-24 + i * 6}-36L${-18 + i * 4.5}-48L${-13.5 + i * 4.5}-48L${-18 + i * 6}-36Q${-21 + i * 6}-32.4 ${-24 + i * 6}-36Z`, i % 2 ? c(ink.cloth, 0.98, 0.84) : c(tint, 0.94, 0.8), 0.4);
    snowOn(g, "M-19.6-47.4Q-9-50.4 0-48.4T19.6-47.4", 4);
  });
  const STALLS: readonly (readonly [x: number, kind: Goods, tint: Rgb])[] = [
    [98, "candles", ink.pine], [-26, "hearts", ink.red], [-80, "toys", ink.blue], [-134, "wine", ink.gold],
    [-294, "balls", ink.plum], [-348, "almonds", ink.red], [-402, "wool", ink.pine], [-456, "stars", ink.blue],
    [-600, "hearts", ink.gold], [-654, "candles", ink.red], [-708, "toys", ink.pine],
  ];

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
  const pyramid = (g: Pen, t: number) => at(g, PYRAMID.x, PYRAMID.y, 1, () => {
    const turn = (t / 60) * TURNS.pyramid;
    if (!light) glow(g, 0, -46, 58, ink.lamp, 0.4);
    // The base is a stall of its own.
    form(g, "M-21 0L-19-22L19-22L21 0Z", c(ink.red, 0.94, 0.74), 0.7);
    for (const v of [-12, 0, 12]) window(g, v - 3.4, -17, 6.8, 10, 1);
    snowOn(g, "M-22-22.6L22-22.6", 2);
    FLOORS.forEach(([y, half], f) => {
      const next = FLOORS[f + 1] ?? [-90, 6];
      const [sp, n] = [turn * (f % 2 ? -1 : 1), [8, 6, 5][f]];
      const figure = (x: number, near: number, i: number, way: number) => at(g, x * 0.82, y - 1.4 + near * 1.7, 0.86 + near * 0.1, () => {
        const paint = c([ink.blue, ink.plum, ink.pine, ink.cream, ink.red][(i + f) % 5], 0.96, 0.9);
        if (f === 0) at(g, 0, 0, way, () => (form(g, "M-6 0L-5.4-6L-7-9L-4.6-8L2-8.4L3.6-13L7-11L5.6-9.6L4.4-7L4.4 0L3 0L2.4-4L-3.4-4L-4 0Z", c(ink.cream, 0.97, 0.88), 0.45), draw(g, "M-1.6-8L1.6-8", 1.8, paint)));
        else if (f === 1) (form(g, "M-3 0L-1.6-7.6L1.6-7.6L3 0Z", paint, 0.45), disc(g, 0, -9.2, 1.7, c(ink.skin, 0.94), 0.35), draw(g, "M1-6L3.6-7.4", 0.9));
        else (form(g, "M-2.4 0L0-7L2.4 0Z", c(ink.cloth, 0.98, 0.94), 0.4), disc(g, 0, -7.8, 1.3, c(ink.skin, 0.94), 0.3), form(g, "M-.6-5.4L-4-7.4L-2.4-3.4ZM.6-5.4L4-7.4L2.4-3.4Z", gold, 0.3));
      });
      round(n, sp, half, figure, false);
      draw(g, `M0 ${y}L0 ${next[0]}`, 2.6, c(ink.wood, 0.94, 0.74));
      round(n, sp, half, figure, true);
      plate(g, -half - 1.6, y - 1.4, half * 2 + 3.2, 3.6, 1.4, c(ink.pine, 0.94, 0.72), 0.6);
      for (const side of [-1, 1]) {
        draw(g, `M${side * half} ${y}L${side * (next[1] + 1)} ${next[0] + 2}`, 1.3, c(ink.red, 0.94, 0.78));
        if (!light) glow(g, side * (half + 0.4), y - 7, 8, ink.lamp, 0.7);
        box(g, side * (half + 0.4) - 0.9, y - 6, 1.8, 4.8, c(ink.cream, 0.98, 0.94));
        disc(g, side * (half + 0.4), y - 7.6 - Math.sin((t / 6) * 5 * TAU + half * side) * 0.2, 1, "rgb(255,182,80)", 0, 1.7);
      }
    });
    // The blades over it, which the warm air of the candles turns.
    plate(g, -7, -91, 14, 2.4, 1, c(ink.pine, 0.94, 0.72), 0.5);
    draw(g, "M0-91L0-99", 1.4, c(ink.wood, 0.94, 0.74));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9 + turn * 2) * TAU;
      const [x, near] = [Math.cos(a) * 25, Math.sin(a)];
      form(g, `M0-99L${(x - 3.2 * near).toFixed(1)} ${(-99 + near * 3.6 - 1.6).toFixed(1)}L${(x + 3.2 * near).toFixed(1)} ${(-99 + near * 3.6 + 1.6).toFixed(1)}Z`, c(ink.wood, near > 0 ? 0.92 : 0.7, near > 0 ? 0.8 : 0.56), 0.4);
    }
    star(g, 0, -106, 5, gold);
  });
  const rideRoof = (g: Pen) => at(g, RIDE.x, RIDE.y, 1, () => {
    const { half } = RIDE;
    for (let i = 0; i < 10; i++) {
      const [a, b] = [-1 + i * 0.2, -1 + (i + 1) * 0.2].map((u) => Math.sin((u * Math.PI) / 2) * (half + 3));
      form(g, `M0-74L${a.toFixed(1)}-50L${b.toFixed(1)}-50Z`, i % 2 ? c(ink.cloth, 0.98, 0.86) : c(ink.red, 0.94, 0.78), 0.4);
      form(g, `M${a.toFixed(1)}-50L${b.toFixed(1)}-50L${b.toFixed(1)}-46Q${((a + b) / 2).toFixed(1)}-42.6 ${a.toFixed(1)}-46Z`, i % 2 ? c(ink.red, 0.94, 0.78) : gold, 0.4);
    }
    draw(g, "M0-74L0-80", 1);
    form(g, "M0-80L9-77.4L0-75Z", c(ink.pine, 0.95, 0.84), 0.4);
    snowOn(g, "M-13-66L0-74L13-66", 2.6);
    plate(g, -half - 5, -3, half * 2 + 10, 5, 2, c(ink.plum, 0.9, 0.66), 0.6);
  });
  const ride = (g: Pen, t: number) => at(g, RIDE.x, RIDE.y, 1, () => {
    const turn = (t / 60) * TURNS.ride;
    if (!light) glow(g, 0, -28, 46, ink.lamp, 0.4);
    const horse = (x: number, near: number, i: number, way: number) => {
      const up = Math.sin(turn * TAU * 3 + i * 2.4) * 2.6;
      const k = 0.8 + near * 0.18;
      draw(g, `M${x} ${-3 + near * 1.6}L${x}-47`, 1, gold);
      at(g, x, -10 + near * 2 + up, k * way, () => {
        form(g, "M-9 5L-8.4-1L-11.4-2.6L-8-4.6L3-5L6-12.4L12-10L10.6-7L8-6L7-.6L9.6 4.4L7.6 5L4.6.4L-4.6.4L-7 5Z", c([ink.cloth, ink.wood, ink.blue, ink.cream, ink.plum][i % 5], 0.95, 0.84), 0.5);
        form(g, "M5-12.4L1.6-5L3.4-5L7-12Z", gold, 0.3);
        draw(g, "M-3-5.4L2-5.4", 2.4, c(ink.red, 0.95, 0.86));
      });
      if (i % 2 === 0) somebody(g, x, -11.4 + near * 2 + up, 13 * k * way, wool[(i + 3) % 7], { sits: true, near: 0.9, far: 0.8 });
    };
    round(7, turn, 29, horse, false);
    plate(g, -6, -48, 12, 46, 1, c(ink.gold, 0.9, 0.7), 0.6);
    for (let y = -44; y < -6; y += 9) draw(g, `M-6 ${y + 6}L6 ${y}`, 2, c(ink.red, 0.9, 0.7));
    round(7, turn, 29, horse, true);
    for (let i = 0; i < 9; i++) {
      const x = Math.sin(((i / 8) * 2 - 1) * (Math.PI / 2)) * 36;
      const bright = 0.5 + 0.5 * Math.sin((t / 6) * 5 * TAU + i * 2);
      if (!light) glow(g, x, -44, 6, ink.lamp, 0.5 * bright);
      disc(g, x, -44, 1, `rgb(${mix(ink.gold, [255, 250, 220], bright).map(Math.round)})`, 0);
    }
  });

  const near = (x: number) => -1 - Math.sin(x * 0.024) * 0.9;
  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([156, 184, 224], [50, 58, 118]), pick([255, 220, 196], [150, 92, 118]));
        stars(g, from, RIGHT, -70);
        town(g, from);
        for (const x of [116, -522]) if (x + 50 > from) cathedral(g, x);
        mist(g, from, RIGHT, -60, 0, pick([244, 234, 236], [84, 62, 92]), pick(0.8, 0.5));
        for (const x of WHEELS) if (x > from) wheelStand(g, x);
        for (const [x, h] of [[66, 50], [134, 44], [-54, 46], [-107, 40], [-160, 52], [-268, 46], [-321, 40], [-375, 44], [-429, 38], [-486, 54], [-546, 44], [-627, 42], [-681, 46]] as const) if (x > from) fir(g, seeded(Math.abs(x)), x, 0, h, pick(0.62, 0.4));
        STALLS.forEach(([x, kind, tint], i) => x > from + 10 && stall(g, x, kind, tint, i + 1));
        rideRoof(g);
        snowfield(g, from, RIGHT, near, 2);
        for (const x of [-159, -510, -564]) if (x > from) lampPost(g, x, 0, 38);
        for (const [x, i, s, near0] of [[80, 0, 19, 0.9], [88, 6, 13, 1.2], [112, 2, -19, 0.8], [-12, 1, -19, 0.7], [-42, 4, 18, 0.9], [-66, 3, -13, 1.4], [-95, 5, 19, 0.6], [-120, 6, -18, 0.9], [-150, 2, 19, 0.9], [-174, 0, 18, 0.2], [-278, 3, -18, 0.8], [-310, 1, 18, 0.7], [-364, 4, 18, 0.8], [-387, 2, -19, 0.7], [-440, 5, -19, 0.8], [-586, 1, -18, 0.8], [-642, 0, -18, 0.8]] as const) if (x > from) somebody(g, x, 0.4, s, wool[i], { near: near0, step: 0.3 });
      },
      moves: (g, t, from) => {
        for (const x of WHEELS) if (x > from) wheel(g, x, (t / 60) * TURNS.wheel);
        STALLS.forEach(([x, kind], i) => {
          if (x < from + 10) return;
          if (kind === "wine" || kind === "almonds") steam(g, x - 7, -24, 24, t + i, 16, 1, 0.5);
          const next = STALLS[i + 1]?.[0];
          if (next !== undefined && x - next < 60) cord(g, [next, -47], [x, -47], 5, t);
        });
        cord(g, [PYRAMID.x, -96], [98, -48], 7, t);
        cord(g, [-26, -48], [PYRAMID.x, -96], 7, t);
        pyramid(g, t);
        ride(g, t);
        flakes(g, from, RIGHT, t, 5, 2);
      },
    },
  };
};
