import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the wall ends, and where the chairs stand: between the two is the floor that the fire shines on. */
const WALL_FOOT = -15;
const FLOOR = -9;
const HEARTH = { x: 78, w: 116, shelf: -68 };
const FIRE = { x: HEARTH.x + HEARTH.w / 2, y: -22 };
/** The strings with the cards on them, from wall to wall. */
type Line = readonly [x1: number, x2: number, y: number, slack: number];
const STRINGS: readonly Line[] = [[-160, 70, -106, 7], [-160, 70, -79, 6], [-440, -264, -106, 6], [-440, -264, -80, 6], [-740, -542, -106, 6]];
const cardsOn = ([x1, x2]: Line) => Math.floor((x2 - x1) / 21);
const pegOn = (s: Line, i: number): readonly [number, number] => {
  const u = (i + 0.6) / cardsOn(s);
  return [s[0] + (s[1] - s[0]) * u, s[2] + s[3] * 4 * u * (1 - u)];
};
/** On the lower string: where the newest card comes, and the peg beside it that is still free. */
const [NEWEST, FREE] = [7, 8];
/** Seconds of the card's way: out of the reader's hand, up the steps, on the string, and at the end down again to be read once more. */
const CARD = { taken: 1.2, climbs: 3, reaches: 9, hangs: 16.6, off: 50, down: 52, given: 58.6 };
/** In between the child sits on the top step, and the free peg shines. */
const RESTS = { from: 24, until: 46 };
/** From the carpet to the top step: where the feet are. */
const STEPS: readonly (readonly [x: number, y: number])[] = [[-8, FLOOR + 5], [-7, -10.4], [-2.4, -16.6], [2.4, -22.8]];
const CHILD = 38;

const between = (a: readonly [number, number], b: readonly [number, number], k: number): readonly [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Guestbook: the evening by the fire. A child hangs its own card between those that came from all over the world, and the peg beside it is free. */
export const fireside: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, stars, somebody, pool, wool, white, snowOn, bauble, star, fir, gift, steam } = festive(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const EMBER: Rgb = [255, 162, 82];
  const DARK: Rgb = pick([86, 100, 158], [10, 10, 34]);
  /** How much of the firelight comes as far as x. */
  const warmth = (x: number) => smooth(1 - Math.abs(FIRE.x - 40 - x) / 250);

  /** Drawn on a sheet of its own first, because only there it has an edge: the one that looks to the fire is lit, and the other side is in the dark. */
  const sheets = [0, 1].map(() => document.createElement("canvas"));
  const byTheFire = (g: Pen, [x, y, w, h]: readonly [number, number, number, number], content: (g: Pen) => void, side = 1, wide = 1) => {
    if (light) return content(g);
    const { a, d, e, f } = g.getTransform();
    const [px, py] = [Math.floor(x * a + e), Math.floor(y * d + f)];
    const [pw, ph] = [Math.ceil(w * a) + 1, Math.ceil(h * d) + 1];
    const [figure, edge] = sheets.map((sheet) => {
      if (sheet.width !== pw || sheet.height !== ph) Object.assign(sheet, { width: pw, height: ph });
      const pen = sheet.getContext("2d")!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = "source-over";
      pen.clearRect(0, 0, pw, ph);
      return pen;
    });
    figure.lineCap = figure.lineJoin = "round";
    figure.setTransform(a, 0, 0, d, e - px, f - py);
    content(figure);
    figure.setTransform(1, 0, 0, 1, 0, 0);
    edge.drawImage(sheets[0], 0, 0);
    edge.globalCompositeOperation = "destination-out";
    edge.drawImage(sheets[0], -side * wide * a, wide * 0.5 * a);
    edge.globalCompositeOperation = "source-in";
    edge.fillStyle = shine([255, 190, 112], 0.95);
    edge.fillRect(0, 0, pw, ph);
    const across = figure.createLinearGradient(side > 0 ? 0 : pw, 0, side > 0 ? pw : 0, 0);
    across.addColorStop(0, shine([16, 14, 44], 0.52));
    across.addColorStop(0.55, shine([70, 30, 40], 0.2));
    across.addColorStop(1, shine(EMBER, 0.24));
    figure.globalCompositeOperation = "source-atop";
    figure.fillStyle = across;
    figure.fillRect(0, 0, pw, ph);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const sheet of sheets) g.drawImage(sheet, px, py);
    g.restore();
  };

  // ── The room ──
  const room = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -124, 0, WALL_FOOT);
    G.addColorStop(0, c(pick([170, 204, 196], [34, 44, 92]), 0.8, 0.7));
    G.addColorStop(1, c(pick([198, 220, 204], [62, 62, 108]), 0.84, 0.66));
    box(g, from, -124, RIGHT - from, 124 + WALL_FOOT, G);
    // A paper with small sprigs, and panels below the rail.
    for (let x = Math.ceil(from / 15) * 15, i = 0; x < RIGHT; x += 15, i++) for (let y = -116 + (i % 2) * 7; y < -44; y += 14) draw(g, `M${x} ${y + 3}l0-5m-2 1l2 2l2-2`, 0.55, shine(ink.cream, light ? 0.7 : 0.1));
    box(g, from, -40, RIGHT - from, 40 + WALL_FOOT, c(pick(ink.cream, [92, 84, 116]), 0.9, 0.5));
    for (let x = Math.ceil(from / 34) * 34; x < RIGHT; x += 34) {
      plate(g, x + 4, -36.4, 26, 17, 0.8, c(pick(ink.cream, [76, 70, 104]), 0.82, 0.5), 0.4);
      draw(g, `M${x + 5}-35.6L${x + 29}-35.6M${x + 29}-35.6L${x + 29}-20.4`, 0.5, light ? "rgba(190,170,150,.5)" : shine(EMBER, 0.4 * warmth(x + 29)));
    }
    box(g, from, -41.4, RIGHT - from, 2, c(pick(ink.cream, [128, 112, 132]), 1, 0.66));
    box(g, from, WALL_FOOT - 2.4, RIGHT - from, 2.4, c(pick(ink.cream, [104, 90, 116]), 1, 0.6));
    // The chimney is wall too, and its bricks end where it ends.
    const { x, w, shelf } = HEARTH;
    const breast = `M${x + 10}-124L${x + w - 10}-124L${x + w - 10} ${shelf}L${x + 10} ${shelf}Z`;
    form(g, breast, c(ink.brick, 0.7, 0.42), 0);
    inside(g, breast, () => {
      for (let r = 0; r < 9; r++) for (let i = -1; i < 9; i++) {
        const [bx, by] = [x + 11 + i * 13 + (r % 2) * 6.5, shelf - 6.4 - r * 6.4];
        if ((r * 7 + i * 5) % 11 === 0) box(g, bx, by, 12.4, 6, shine(ink.bark, light ? 0.18 : 0.3));
        draw(g, `M${bx} ${by}l12.4 0l0 6`, 0.5, shine(ink.cream, light ? 0.6 : 0.16));
      }
    });
    box(g, x + w - 13, -124, 3, 124 + shelf, shine([40, 24, 50], light ? 0.1 : 0.3));
    // The fire lights the wall as far as it can, and what is further away stays cool.
    const warm = g.createRadialGradient(FIRE.x, -40, 30, FIRE.x, -40, 262);
    for (const [share, k] of [[0, 0.6], [0.35, 0.4], [0.7, 0.13], [1, 0]] as const) warm.addColorStop(share, shine(pick([255, 206, 140], [226, 112, 62]), k * pick(0.5, 1)));
    box(g, from, -124, RIGHT - from, 124 + WALL_FOOT, warm);
    // No wall ends in a line: it thins out over the string and at the far right, and what stands before it stays.
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -124, 0, -90);
    const right = g.createLinearGradient(RIGHT - 34, 0, RIGHT - 2, 0);
    for (const [G, a, b] of [[up, 1, 0], [right, 0, 1]] as const) {
      G.addColorStop(0, `rgba(0,0,0,${a})`);
      G.addColorStop(1, `rgba(0,0,0,${b})`);
      box(g, from, -126, RIGHT - from, 126, G);
    }
    g.restore();
    box(g, from, WALL_FOOT, RIGHT - from, -WALL_FOOT, c(pick(ink.wood, [104, 74, 84]), 0.8, 0.6));
    for (const y of [-11.4, -6.4]) box(g, from, y, RIGHT - from, 0.5, shine(ink.bark, light ? 0.36 : 0.5));
    for (let v = Math.ceil(from / 37) * 37, i = 0; v < RIGHT; v += 37, i++) for (const [y, h, off] of [[WALL_FOOT, 3.6, 0], [-11, 4.6, 15], [-6, 6, 26]] as const) box(g, v + off, y, 0.5, h, shine(ink.bark, light ? 0.36 : 0.5));
  };
  const outside = (g: Pen, x: number) => {
    g.save();
    g.beginPath();
    g.rect(x, -104, 48, 58);
    g.clip();
    const G = g.createLinearGradient(0, -104, 0, -46);
    G.addColorStop(0, light ? "rgb(166,202,234)" : "rgb(18,28,66)");
    G.addColorStop(1, light ? "rgb(236,242,250)" : "rgb(58,78,136)");
    box(g, x, -104, 48, 58, G);
    if (!light) stars(g, x, x + 48, -70);
    fir(g, seeded(4), x + 12, -48, 30, pick(0.6, 0.4));
    fir(g, seeded(9), x + 36, -46, 22, pick(0.6, 0.4));
    form(g, `M${x}-46L${x}-52Q${x + 14}-58 ${x + 28}-52T${x + 48}-53L${x + 48}-46Z`, white, 0);
    g.restore();
    for (const v of [x - 2, x + 22.6, x + 47]) box(g, v, -106, 2.8, 62, c(ink.cream, 1, 0.6));
    for (const y of [-106, -76, -47]) box(g, x - 2, y, 52, 2.8, c(ink.cream, 1, 0.6));
    snowOn(g, `M${x + 1}-48Q${x + 12}-51 ${x + 22}-48.6M${x + 26}-48Q${x + 36}-50.6 ${x + 46}-48`, 2.6);
    // Curtains, tied back.
    for (const s of [-1, 1]) {
      const m = x + 24 + s * 34;
      form(g, `M${m - s * 22}-110L${m + s * 9}-110L${m + s * 7}-28L${m - s * 3}-28C${m - s * 3}-44 ${m + s * 4}-58 ${m + s * 1}-64C${m - s * 8}-78 ${m - s * 20}-90 ${m - s * 22}-110Z`, c(ink.red, 0.88, 0.5), 0.6);
      draw(g, `M${m - s * 1}-64L${m + s * 8}-66`, 1.6, gold);
    }
    draw(g, `M${x - 24}-111L${x + 72}-111`, 2, gold);
    // What comes in through it is cold, and lies on the boards.
    pool(g, x + 18, -8, 54, pick([255, 252, 240], [120, 160, 240]), pick(0.6, 0.34), 7);
  };
  const ARCH = `M${HEARTH.x + 24} ${FLOOR}L${HEARTH.x + 24}-38C${HEARTH.x + 24}-56 ${HEARTH.x + HEARTH.w - 24}-56 ${HEARTH.x + HEARTH.w - 24}-38L${HEARTH.x + HEARTH.w - 24} ${FLOOR}Z`;
  const hearth = (g: Pen) => {
    const { x, w, shelf } = HEARTH;
    const m = x + w / 2;
    const stone = pick(ink.cream, [168, 128, 116] as Rgb);
    pool(g, m + 4, WALL_FOOT + 1, 84, DARK, pick(0.24, 0.5), 5);
    plate(g, x, shelf, w, FLOOR - shelf, 1, c(stone, 1, 0.6), 0.8);
    for (const v of [x + 4, x + w - 20]) plate(g, v, shelf + 8, 16, FLOOR - shelf - 12, 1, c(stone, 0.88, 0.5), 0.5);
    // Light creeps out round the arch, onto the stones that frame it.
    if (!light) glow(g, m, -30, 62, [255, 150, 70], 0.5);
    form(g, ARCH, "rgb(44,24,34)", 0.7);
    inside(g, ARCH, () => {
      for (let r = 0; r < 8; r++) for (let i = -1; i < 9; i++) draw(g, `M${x + 24 + i * 9 + (r % 2) * 4.5} ${FLOOR - 4 - r * 5}l8.4 0l0 5`, 0.6, "rgba(196,92,56,.55)");
    });
    plate(g, x - 7, shelf - 5, w + 14, 6, 1, c(stone, 1, 0.74), 0.7);
    plate(g, x - 6, FLOOR - 2, w + 12, 5, 1, c(pick(ink.stone, [190, 140, 118]), 0.9, 0.66), 0.5);
    // A wreath over it, as wide as a cartwheel, with a bow.
    const [cx, cy] = [m, -101.4];
    const q = seeded(5);
    for (let i = 0; i < 190; i++) {
      const [a, r] = [q() * TAU, 6.8 + q() * 3.4];
      const b = a + 1.1 + q() * 0.8;
      draw(g, `M${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}l${(Math.cos(b) * 4).toFixed(1)} ${(Math.sin(b) * 4).toFixed(1)}`, 0.9, c(mix(ink.pine, i % 3 ? ink.pine : [20, 50, 44], 0.7), 0.95, 0.72));
    }
    for (let i = 0; i < 10; i++) disc(g, cx + Math.cos((i / 10) * TAU + 0.3) * 8.6, cy + Math.sin((i / 10) * TAU + 0.3) * 8.6, 1.1, c(ink.red, 0.96, 0.8), 0.3);
    at(g, cx, cy - 8, 0.8, () => form(g, "M0 0C-9-6-10 4 0 0C10 4 9-6 0 0ZM0 0L-4 7L0 5ZM0 0L4 7L0 5Z", c(ink.red, 0.96, 0.8), 0.45));
    // On the shelf: fir, candles and the clock.
    for (let i = 0; i < 130; i++) {
      const v = x - 5 + q() * (w + 10);
      draw(g, `M${v} ${shelf - 5}l${(q() - 0.5) * 7} ${-1 + q() * 6}`, 0.9, c(mix(ink.pine, [20, 50, 44], q() * 0.6), 0.95, 0.76));
    }
    for (const [v, h] of [[x + 2, 14], [x + 10, 10], [x + w - 5, 15], [x + w - 13, 11]]) {
      box(g, v, shelf - 5 - h, 3.6, h, c(ink.cream, 1, 0.8));
      box(g, v + 2.6, shelf - 5 - h, 1, h, shine([90, 80, 130], 0.24));
      draw(g, `M${v + 1.8} ${shelf - 5 - h}l0-1.8`, 0.5, "rgb(70,54,60)");
    }
    for (let i = 0; i < 7; i++) star(g, x + 12 + i * 15.4, shelf + 2 + Math.sin(i) * 0.7, 1.9, gold, i, 0.2);
  };
  const stocking = (g: Pen, x: number, i: number, turn: number) => at(g, x, HEARTH.shelf + 2, 0.94, () => {
    draw(g, "M0 0L0 3", 0.6);
    const tint = [ink.red, ink.pine, ink.blue, ink.plum][i % 4];
    form(g, "M-4.6 3L4.4 3L4.4 15C4.6 17.6 9.4 18.6 10.8 21C12 24 9 26 6 25.6C1 25-4 23.4-4.6 19Z", c(tint, 0.95, 0.66), 0.55);
    form(g, "M8 18.6C11 19.4 12.4 22 10.6 24.4C9 26 7.4 25.8 6 25.6C7.6 23 8 21 8 18.6Z", c(ink.cloth, 0.98, 0.8), 0.35);
    // The fire is right under their toes.
    if (!light) draw(g, "M-3.8 20.4C-3 23.6 2 24.6 6 24.9C8 25 10 24.6 10.6 22.8", 1, shine([255, 178, 96], 0.85));
    plate(g, -5.6, 1.6, 11, 5, 1.6, c(ink.cloth, 0.98, 0.78), 0.45);
    if (i % 2) (draw(g, "M-1 1L-2-5C-2-8 2-8 2-5", 1.6, "#fff"), draw(g, "M-1.4-1.4l1.6-.8M-1.8-4l1.6-.8", 0.8, c(ink.red, 0.96)));
    else disc(g, 1, 0.4, 2.2, c(ink.gold, 0.96, 0.8), 0.4);
  }, turn);
  /** Flames in three depths: red and high behind, gold in the middle, nearly white at the logs. */
  const flames = (g: Pen, t: number) => {
    const foot = FLOOR - 2;
    type Depth = readonly [n: number, wide: number, high: number, tints: readonly [string, string], seed: number];
    const depths: readonly Depth[] = [[6, 27, 36, ["rgba(255,96,36,0)", "rgba(250,92,34,.9)"], 0], [6, 23, 27, ["rgba(255,150,40,.1)", "rgba(255,150,48,.96)"], 2], [5, 16, 17, ["rgba(255,214,110,.3)", "rgb(255,236,164)"], 5]];
    for (const [n, wide, high, tints, seed] of depths) {
      const G = g.createLinearGradient(0, foot - high, 0, foot - 3);
      G.addColorStop(0, tints[0]);
      G.addColorStop(0.5, tints[1]);
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1)) * 2 - 1;
        const beat = Math.sin((t / 60) * TAU * (38 + ((i * 7 + seed * 3) % 5) * 9) + i * 2.3 + seed);
        const sway = Math.sin((t / 60) * TAU * (21 + ((i + seed) % 3) * 6) + i + seed) * 2.4;
        const [x, h, w] = [FIRE.x + u * wide, high * (1 - u * u * 0.5) * (0.86 + beat * 0.14), wide * 0.36];
        form(g, `M${(x - w).toFixed(1)} ${foot}C${(x - w * 1.3).toFixed(1)} ${(foot - h * 0.4).toFixed(1)} ${(x - w * 0.1 - sway).toFixed(1)} ${(foot - h * 0.55).toFixed(1)} ${(x + sway).toFixed(1)} ${(foot - h).toFixed(1)}C${(x + w * 0.5 + sway).toFixed(1)} ${(foot - h * 0.62).toFixed(1)} ${(x + w * 1.4).toFixed(1)} ${(foot - h * 0.36).toFixed(1)} ${(x + w).toFixed(1)} ${foot}Z`, G, 0);
      }
    }
  };

  // ── Who sits here ──
  const armchair = (g: Pen, x: number, tint: Rgb) => at(g, x, FLOOR + 3, 1, () => {
    for (const v of [-17, 12]) box(g, v, -8, 3, 8, wood(1));
    form(g, "M-19-8C-23-34-22-46-14-48C-8-49-6-44-6-36L-5-18L14-18L16-8Z", c(tint, 0.94, 0.78), 0.8);
    for (const [a, b] of [[-15, -40], [-13, -30], [-9.6, -38]]) disc(g, a, b, 0.8, c(tint, 0.6, 0.4), 0);
  });
  const armrest = (g: Pen, x: number, tint: Rgb) => at(g, x, FLOOR + 3, 1, () => form(g, "M-8-6L-8-15C-8-20 14-20 16-15L16-6Z", c(tint, 1, 0.86), 0.8));
  const sitters = [{ x: -40, near: 0.96 }, { x: -614, near: 0.9 }] as const;
  const mug = (g: Pen, x: number, y: number, tint: Rgb) => {
    draw(g, `M${x + 2.4} ${y - 5}q3 .4 0 3.4`, 0.9, c(tint, 0.96, 0.9));
    plate(g, x - 2.6, y - 6, 5.2, 6, 1, c(tint, 0.96, 0.9), 0.45);
    box(g, x - 2.4, y - 4, 4.8, 1, c(ink.cream, 0.96, 0.9));
  };
  /** Steps on two legs, as every house with high shelves has them. */
  const ladder = (g: Pen) => {
    draw(g, "M11-3.6L6.4-22", 1.8, wood(0.9, ink.bark));
    for (const [x, y] of STEPS.slice(1)) plate(g, x - 5, y, 11, 2, 0.5, wood(1), 0.5);
    draw(g, "M-13-3.6L.4-22", 2.2, wood(1));
  };
  const dog = (g: Pen, x: number, breath: number, wag: number, looks: number) => at(g, x, FLOOR + 6, 1, () => {
    const coat = c(mix(ink.wood, ink.gold, 0.3), 0.96, 0.86);
    draw(g, `M-19-3C-25-2-29 ${-4 - wag * 2} ${-26 - wag * 2} ${-9 - Math.abs(wag) * 3}`, 3.4);
    draw(g, `M-19-3C-25-2-29 ${-4 - wag * 2} ${-26 - wag * 2} ${-9 - Math.abs(wag) * 3}`, 2.6, coat);
    at(g, 0, 0, 1, () => (g.scale(1, breath), form(g, "M-20 0C-22-10-12-13-2-12C7-11 9-6 9 0Z", coat, 0.6)));
    draw(g, "M-14-1C-16-6-9-8-5-4M4 0L14 0", 0.6);
    if (looks > 0) {
      const chest = `M-2-12C4-13 ${7 - looks} ${-10 - looks * 5} ${8 - looks} ${-10 - looks * 5}L${15 - looks * 2} ${-2 - looks * 4}C13-3 12.6-1 14.6-.6`;
      form(g, `${chest}L15 0L-4-.4Z`, coat, 0);
      draw(g, `${chest}L4-.3`, 0.6);
    }
    // Its head lies on its paws, and comes up when something happens on the string.
    at(g, 6 - looks * 1.4, -4 - looks * 5, 1, () => {
      form(g, "M-1 2C-2-5 3-8 8-6.4C11-5.4 13-3 17-1.6C19-.6 18.4 3 15.6 3.6L3 4C.6 4-.8 3.4-1 2Z", coat, 0.6);
      form(g, "M2-6.4C-1.6-5-2 .6 1 2C4 .6 5.4-4.4 2-6.4Z", c(ink.bark, 0.95, 0.8), 0.45);
      if (looks > 0.5) disc(g, 8, -3, 0.9, "#1c1822", 0);
      else draw(g, "M7.4-2.6q1.4 1 2.6 0", 0.6);
      disc(g, 17.6, -0.4, 1.1, "#1c1822", 0);
    }, -looks * 0.3);
  });

  // ── The cards: they come from all over the world, and each shows where from ──
  type Motif = "ship" | "tower" | "peak" | "cactus" | "whale" | "penguin" | "palm" | "tram" | "mitten" | "balloon" | "camel" | "teapot" | "hand";
  const night = shine([44, 62, 118], 0.92);
  const motif: Record<Motif, (g: Pen) => void> = {
    ship: (g) => (form(g, "M-5.4 2.4L5.4 2.4L3.6 5L-3.8 5Z", c(ink.red, 0.96, 0.92), 0.3), draw(g, "M0 2.4L0-6", 0.7, wood(1, ink.bark)), form(g, "M.8-5.4L4.8 1.4L.8 1.4ZM-.6-4L-4 1.4L-.6 1.4Z", "#fff", 0.3), draw(g, "M-6 6.2q1.5-1.4 3 0t3 0t3 0t3 0", 0.7, c(ink.blue, 0.96, 0.92))),
    tower: (g) => (form(g, "M-2.2 5L-1.5-3L1.5-3L2.2 5Z", "#fff", 0.35), form(g, "M-2 2.6L-1.8 .4L1.8 .4L2 2.6Z", c(ink.red, 0.96, 0.92), 0), box(g, -1.3, -5, 2.6, 2, "rgb(255,206,96)"), form(g, "M-2-5L0-7L2-5Z", c(ink.red, 0.96, 0.92), 0.3), form(g, "M1.4-4.2L6.4-6L6.4-2.4Z", "rgba(255,206,96,.75)", 0), draw(g, "M-5.6 5.4L5.6 5.4", 1, c(ink.blue, 0.96, 0.92))),
    peak: (g) => (form(g, "M-6 5L-1-4.6L1.8 .4L3.4-1.8L6.4 5Z", c(ink.dusk, 0.98, 0.9), 0.3), form(g, "M-1-4.6L-3-.8L-1.4-1.6L-.2-.2L1.2-.8Z", "#fff", 0), disc(g, 4, -4.4, 1.5, "rgb(255,214,120)", 0)),
    cactus: (g) => (draw(g, "M0 5L0-4M0 1.6L-3.4 1.6L-3.4-1.4M0 0L3.4 0L3.4-3.2", 2.2, c(ink.pine, 0.96, 0.9)), disc(g, -3.4, 0.4, 1, c(ink.red, 0.96, 0.92), 0), disc(g, 3.4, -1, 1, "rgb(255,206,96)", 0), disc(g, 0, 2, 1, c(ink.blue, 0.96, 0.92), 0), draw(g, "M-1-5.4L1-5.4", 1.4, c(ink.red, 0.96, 0.92)), draw(g, "M-5.4 5.4L5.4 5.4", 1, wood(1, ink.gold))),
    whale: (g) => (form(g, "M-6 1C-6-4 2-4.6 3.6 0C4.4 1.4 5.6 .8 5.6-1.4L4-3L6-2.6L7.4-3.6L6.8-1C6.8 3 4 5-1 4.6C-4 4.4-6 3.4-6 1Z", c(ink.blue, 0.98, 0.92), 0.35), disc(g, -3.6, 0.6, 0.5, "#1c1822", 0), form(g, "M-4.4-2.4C-4-5.6-.6-6-.2-3.4Z", c(ink.red, 0.96, 0.92), 0.3), disc(g, -2.6, -5.8, 0.9, "#fff", 0.25)),
    penguin: (g) => (form(g, "M-3.4 5C-4.4-1-3-6 0-6C3-6 4.4-1 3.4 5Z", "rgb(44,46,66)", 0.3), form(g, "M-2 5C-2.8 0-1.6-2.4 0-2.4C1.6-2.4 2.8 0 2 5Z", "#fff", 0), disc(g, 0.9, -4, 0.45, "#fff", 0), form(g, "M2-3.6L4.2-3L2-2.6Z", c(ink.gold, 0.98, 0.94), 0), draw(g, "M-2.8-1.6L2.8-1.6M1.4-1.4L1.8 1.4", 1.2, c(ink.red, 0.96, 0.92)), draw(g, "M-2 5.4l1.6 0M.6 5.4l1.6 0", 0.9, c(ink.gold, 0.98, 0.94))),
    palm: (g) => (draw(g, "M-1 5C0 2 .4-1 .4-3", 1.3, wood(1, ink.bark)), draw(g, "M.4-3.4C-2-6.4-5-5-6-2.6M.4-3.4C-1-4-4-2-4.4 .4M.4-3.4C3-6.4 6-5 6.4-2.6M.4-3.4C2-4 4.6-2 5 .2", 1.2, c(ink.pine, 0.96, 0.9)), disc(g, -5.4, -1.6, 0.8, c(ink.red, 0.96, 0.92), 0), disc(g, 5, 1, 0.8, "rgb(255,206,96)", 0), draw(g, "M-5 5.4q5-1.8 10 0", 1.1, wood(1, ink.gold))),
    tram: (g) => (plate(g, -5.6, -3, 11.2, 7, 1.2, c(ink.gold, 0.98, 0.92), 0.4), box(g, -5.4, 1, 10.8, 1.2, "#fff"), [-4.4, -1.2, 2].forEach((v) => box(g, v, -1.8, 2.4, 2.2, night)), draw(g, "M0-3L2-5.6L-2-5.6", 0.5), draw(g, "M-6.4 5.4L6.4 5.4", 0.5), disc(g, -3, 4.2, 1, "rgb(60,54,70)", 0), disc(g, 3, 4.2, 1, "rgb(60,54,70)", 0)),
    mitten: (g) => (form(g, "M-3.4 2.6L-3.4-2.6C-3.4-6 2-6 2-2.6L2-1.8C3-3.6 5.4-2.6 4.4-.8L2 2.6Z", c(ink.plum, 0.98, 0.92), 0.35), plate(g, -4, 2.4, 6.6, 2.6, 0.8, "#fff", 0.3), draw(g, "M-2.4-1l3.4 0M-.7-2.6l0 3.2", 0.6, "#fff")),
    balloon: (g) => (form(g, "M0 1.6C-5.4-1-4.6-7 0-7C4.6-7 5.4-1 0 1.6Z", c(ink.red, 0.96, 0.92), 0.35), form(g, "M0 1.6C-2-1-2-6 0-7C2-6 2-1 0 1.6Z", c(ink.gold, 0.98, 0.94), 0), draw(g, "M-1.4 1L-1.2 3.4M1.4 1L1.2 3.4", 0.4), plate(g, -1.6, 3.2, 3.2, 2.4, 0.5, wood(1), 0.3)),
    camel: (g) => (form(g, "M-5.4 5L-5 .4C-4.6-2-3.6-3.6-2.6-3.4C-1.6-3.2-1.6-1.4-.6-1.4C.4-1.4.4-3.4 1.4-3.4C2.6-3.2 2.6-.8 3.4-.8L4-4.4L6.6-4L6.4-2.8L5.2-2.6L4.6 1L3.4 1.8L3.4 5L2.4 5L2 2L-3 2L-3.6 5Z", c(mix(ink.wood, ink.gold, 0.5), 0.98, 0.92), 0.35), draw(g, "M4-1.6L5.2-1.4", 1.2, c(ink.red, 0.96, 0.92)), star(g, -3.4, -5.4, 1.4, "rgb(255,206,96)", 0, 0)),
    teapot: (g) => (draw(g, "M-3.6-1.4C-6.6-2-6.2 3-3.4 2.6", 1, c(ink.blue, 0.98, 0.92)), form(g, "M3 .6L6-2.6L6.6-2L4 3.4ZM-4 0C-4-3.4 4-3.4 4 0C4 6-4 6-4 0Z", c(ink.blue, 0.98, 0.92), 0.35), draw(g, "M-2.4-2.8L2.4-2.8M0-4.4L0-4", 1.1, c(ink.blue, 0.98, 0.92)), form(g, "M0 3C-2.6 1-1.6-1 0 .2C1.6-1 2.6 1 0 3Z", "#fff", 0)),
    // The newest one is no print: somebody small has put their whole hand into the paint.
    hand: (g) => (form(g, "M-3 1C-3.4-1.4 2.6-1.4 2.8 .8C2.8 4 1.4 5-.2 5C-1.8 5-3 3.6-3 1Z", c(ink.red, 0.98, 0.94), 0), draw(g, "M-2.4 .4L-3-3.4M-.7-.4L-.9-4.8M1-.2L1.4-4.2M2.4 1L3.6-1.8M-2.6 2.4L-5.2 .6", 1.5, c(ink.red, 0.98, 0.94))),
  };
  const MOTIFS: readonly Motif[] = ["ship", "cactus", "tower", "whale", "tram", "peak", "balloon", "penguin", "palm", "teapot", "mitten", "camel"];
  const PAPERS: readonly Rgb[] = [ink.cream, mix(ink.blue, [255, 255, 255], 0.66), mix(ink.gold, [255, 255, 255], 0.7), mix(ink.pine, [255, 255, 255], 0.7), mix(ink.red, [255, 255, 255], 0.78)];
  /** One card, hanging from its peg at 0, 0. `x` is where it hangs: far from the fire it is only a pale thing in the dusk. */
  const card = (g: Pen, i: number, x: number, picture: Motif = MOTIFS[(i * 5) % MOTIFS.length]) => {
    const tall = i % 3 !== 1;
    const [w, h] = tall ? [14, 18] : [18, 13.4];
    const paper = PAPERS[(i * 3) % 5];
    form(g, `M${w / 2 - 1} 1.6L${w / 2 + 3} 3.4L${w / 2 + 3} ${h + 1}L${w / 2 - 1} ${h}Z`, c(paper, 0.8, 0.5), 0.4);
    plate(g, -w / 2, 0, w, h, 0.7, c(paper, 1, 0.92), 0.5);
    at(g, 0, h / 2, tall ? 1.02 : 0.96, () => motif[picture](g));
    if (light) return;
    const lit = warmth(x);
    plate(g, -w / 2, 0, w + 3, h, 0.7, shine(mix([18, 20, 56], [120, 50, 30], lit), 0.62 - 0.44 * lit), 0);
    if (lit > 0.3) draw(g, `M${w / 2 - 0.3} .8L${w / 2 - 0.3} ${h - 0.6}`, 0.8, shine([255, 196, 122], 0.7 * lit));
  };
  const peg = (g: Pen, k = 1) => box(g, -1, -2.6, 2, 5.4, c(ink.cream, 1, 0.5 + 0.34 * k));

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        if (from < -500) outside(g, -512);
        if (from < -180) outside(g, -234);
        // Firelight on the boards, longest on this side where there is nothing in its way.
        pool(g, FIRE.x - 26, -5, 190, pick([255, 220, 160], [255, 138, 62]), pick(0.42, 0.62), 11);
        hearth(g);
        for (const s of STRINGS) for (const x of [s[0], s[1]]) if (x > from) disc(g, x, s[2], 1.3, gold, 0.4);
        // The carpet, and what waits on it.
        const carpet = `M-146 ${WALL_FOOT + 3}L60 ${WALL_FOOT + 3}L74-1.6L-164-1.6Z`;
        form(g, carpet, c(ink.red, 0.8, 0.44), 0.5);
        inside(g, carpet, () => {
          draw(g, `M-144 ${WALL_FOOT + 4.6}L62 ${WALL_FOOT + 4.6}M-158-3.2L72-3.2`, 0.8, shine(ink.gold, light ? 0.8 : 0.4));
          for (let v = -154; v < 70; v += 13) form(g, `M${v}-7.4l5.4-2.4l5.4 2.4l-5.4 2.4Z`, shine(ink.gold, light ? 0.85 : 0.44), 0);
          if (!light) pool(g, 74, -6, 150, [255, 150, 74], 0.5, 12);
        });
        // A small tree by the chimney, and what lies under it.
        pool(g, 206, FLOOR + 4, 26, DARK, pick(0.3, 0.5), 4);
        fir(g, seeded(11), 214, FLOOR + 2, 68, pick(0.86, 0.56), false);
        for (const [x, y, tint] of [[206, -32, ink.red], [221, -38, ink.gold], [210, -50, ink.blue], [218, -58, ink.red], [199, -22, ink.gold]] as const) bauble(g, x, y, 2.4, tint, 1);
        star(g, 214, -78, 4.6, gold);
        byTheFire(g, [192, -16, 32, 16], (p) => (gift(p, 195, FLOOR + 3, 15, 10, ink.blue, ink.gold), gift(p, 208, FLOOR + 5, 13, 15, ink.red, ink.cloth)), -1);
        // Whoever sits before the fire has a second, larger self on the wall behind.
        for (let i = 0; i < 4; i++) {
          const G = g.createLinearGradient(-56, 0, -128, 0);
          G.addColorStop(0, shine(DARK, pick(0.03, 0.15)));
          G.addColorStop(1, shine(DARK, 0));
          form(g, `M-50 ${WALL_FOOT}L-50-54C-60 ${-60 - i * 1.6} ${-76 - i * 2} ${-64 - i * 2} ${-88 - i * 3}-60C${-100 - i * 3}-54 ${-104 - i * 4}-30 ${-122 - i * 4} ${WALL_FOOT}Z`, G, 0);
        }
        pool(g, -46, FLOOR + 3, 30, DARK, pick(0.4, 0.6), 4);
        byTheFire(g, [-62, -58, 44, 56], (p) => armchair(p, -36, ink.pine), 1, 0.8);
        // The book everybody has written in lies on this side of the room, and the pen is ready.
        pool(g, -124, 0, 40, DARK, pick(0.4, 0.6), 4);
        byTheFire(g, [-152, -48, 60, 50], (p) => {
          const dark = pick(mix(ink.bark, ink.plum, 0.3), [46, 34, 56] as Rgb);
          form(p, "M-126-22L-118-22L-116-6L-108 1L-136 1L-128-6Z", c(dark, 0.94, 0.9), 0.5);
          plate(p, -149, -25, 54, 3.6, 1.6, c(dark, 0.98, 0.96), 0.6);
          form(p, "M-144-26.4C-138-30-130-29.4-125.6-26.8C-121-29.4-113-30-107-26.4L-107-25L-144-25Z", c(ink.cream, 1, 0.8), 0.5);
          draw(p, "M-140-27.4q6-1.8 12 .2M-122-27.2q6-2 12-.2", 0.5, shine(ink.line, light ? 0.6 : 0.4));
          plate(p, -104, -29.4, 5.4, 4.6, 1, c(ink.blue, 0.95, 0.8), 0.5);
          form(p, "M-101.4-28.6C-101-36-98-43-93.4-46C-94-41-95.4-34-101-28.6Z", c(ink.cloth, 0.98, 0.94), 0.5);
        }, 1, 0.9);
        ladder(g);
        // Further back there is a second table, with everything it takes to answer them all.
        if (from < -260) {
          plate(g, -448, -36, 128, 4, 1, wood(1), 0.6);
          for (const x of [-440, -332]) box(g, x, -32, 4, 26, wood(0.86));
          [0, 1, 2, 3].forEach((i) => plate(g, -400 + i * 1.4, -38 - i * 1.6, 20, 1.8, 0.4, c([ink.cream, ink.blue, ink.red, ink.cream][i], 0.95, 0.7), 0.35));
          plate(g, -352, -43, 7, 7, 1, c(ink.blue, 0.95, 0.6), 0.5);
          somebody(g, -424, FLOOR + 1, 36, wool[2], { near: 0.9, far: 0.8, lean: 0.03 });
          const [hx, hy] = handOf(36, 0.9, { lean: 0.03 });
          form(g, `M${-425 + hx} ${FLOOR + 3 + hy}C${-424 + hx} ${FLOOR - 5 + hy} ${-420 + hx} ${FLOOR - 12 + hy} ${-414 + hx} ${FLOOR - 15 + hy}C${-415 + hx} ${FLOOR - 9 + hy} ${-417 + hx} ${FLOOR - 2 + hy} ${-425 + hx} ${FLOOR + 3 + hy}Z`, c(ink.cloth, 0.97, 0.8), 0.45);
          somebody(g, -304, FLOOR + 1, -23, { ...wool[0], hat: undefined }, { near: 1.1, far: 1.1 });
          const [cx, cy] = handOf(-23, 1.1);
          at(g, -306 + cx, FLOOR - 8 + cy, 0.7, () => card(g, 3, -300));
        }
        if (from < -560) {
          armchair(g, -610, ink.red);
          plate(g, -720, -88, 64, 80, 1, wood(0.9), 0.7);
          for (const y of [-72, -52, -32]) (box(g, -716, y, 56, 2, wood(1)), Array.from({ length: 10 }, (_, i) => box(g, -714 + i * 5.4, y - 13 - (i % 3), 4.4, 13 + (i % 3), c([ink.red, ink.blue, ink.pine, ink.gold, ink.plum][(i * 3 + Math.abs(y)) % 5], 0.86, 0.52))));
          somebody(g, sitters[1].x, FLOOR + 1, 36, { ...wool[5], hat: undefined }, { sits: true, near: 0.9, far: 0.8 });
          at(g, sitters[1].x + 15, -38, 0.7, () => card(g, 2, -600));
          armrest(g, -610, ink.red);
        }
      },
      moves: (g, t, from) => {
        const { x, w, shelf } = HEARTH;
        const wave = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        // The fire, and the room that breathes with it.
        const breath = wave(44) * 0.5 + wave(71) * 0.5;
        if (!light) pool(g, FIRE.x - 30, -5, 150 + breath * 10, [255, 146, 66], 0.16 + breath * 0.07, 10);
        inside(g, ARCH, () => {
          glow(g, FIRE.x, FLOOR - 8, 48 + breath * 2, [255, 128, 44], 0.9);
          flames(g, t);
          for (const [a, b, r] of [[-22, -3, 0.06], [-6, -3, -0.05], [-14, -8, 0.02]]) at(g, FIRE.x + a, FLOOR + b, 1, () => (plate(g, 0, -3, 32, 6, 3, "rgb(74,40,38)", 0.6), draw(g, "M3-2.6L29-2.6", 0.9, "rgba(255,170,80,.8)"), disc(g, 32, 0, 3, "rgb(196,132,88)", 0.4), disc(g, 32, 0, 1.4, "rgb(150,92,64)", 0)), r);
          for (let i = 0; i < 8; i++) {
            const u = ((t / 60) * (12 + i * 2) + i * 0.37) % 1;
            disc(g, FIRE.x - 18 + i * 5 + Math.sin(u * 8 + i) * 3, FLOOR - 12 - u * 34, 0.7, `rgba(255,${210 - u * 60},110,${1 - u})`, 0);
          }
        });
        [94, 113, 131, 150, 168].forEach((v, i) => stocking(g, v, i, wave(7, i * 1.3) * 0.03));
        if (!light) for (const [v, h] of [[x + 3.8, 14], [x + 11.8, 10], [x + w - 3.2, 15], [x + w - 11.2, 11]]) {
          const y = shelf - 6 - h;
          glow(g, v, y - 3, 13, ink.lamp, 0.42);
          form(g, `M${(v + wave(50, v) * 0.3).toFixed(2)} ${y - 6}C${v + 1.7} ${y - 3} ${v + 1.1} ${y} ${v} ${y}C${v - 1.1} ${y} ${v - 1.7} ${y - 3} ${(v + wave(50, v) * 0.3).toFixed(2)} ${y - 6}Z`, "rgb(255,206,116)", 0);
        }
        // The clock goes, and nobody looks at it.
        const cy = shelf - 14;
        plate(g, FIRE.x - 9, shelf - 7, 18, 3, 0.8, wood(1), 0.4);
        disc(g, FIRE.x, cy, 8.6, wood(1), 0.6);
        disc(g, FIRE.x, cy, 6.8, light ? "#fffaf0" : "rgb(226,206,186)", 0.4);
        for (const [turn, long] of [[t / 60, 5.4], [0.93, 3.6]]) draw(g, `M${FIRE.x} ${cy}l${(Math.sin(turn * TAU) * long).toFixed(2)} ${(-Math.cos(turn * TAU) * long).toFixed(2)}`, 0.9, "rgb(60,44,40)");

        // ── What happens on the string ──
        const line = STRINGS[1];
        const [px, py] = pegOn(line, NEWEST);
        /** The jolt that runs along the string from where a hand has been at it: how far it has come to `v`, and how much is left of it. */
        const jolt = (v: number) => [[CARD.hangs, 1], [CARD.off, 0.4]].reduce((sum, [since, strong]) => {
          const late = t - since - Math.abs(v - px) / 62;
          return late > 0 ? sum + strong * Math.sin(late * 6.4) * Math.exp(-late * 0.95) * Math.exp(-Math.abs(v - px) / 190) : sum;
        }, 0);
        STRINGS.forEach((s, k) => {
          if (s[1] < from) return;
          let d = "";
          for (let i = 0; i <= 28; i++) {
            const u = i / 28;
            const v = s[0] + (s[1] - s[0]) * u;
            d += `${d ? "L" : "M"}${v.toFixed(1)} ${(s[2] + s[3] * 4 * u * (1 - u) + (k === 1 ? jolt(v) * 2.6 * Math.sin(u * Math.PI) : 0)).toFixed(2)}`;
          }
          draw(g, d, 0.8, c(ink.red, 0.9, 0.6));
          for (let i = 0; i < cardsOn(s); i++) {
            const [cx, y] = pegOn(s, i);
            if (cx < from + 10 || (k === 1 && (i === NEWEST || i === FREE))) continue;
            at(g, cx, y + (k === 1 ? jolt(cx) * 2.4 : 0), 1, () => (card(g, i + k * 18, cx), peg(g, warmth(cx))), wave(6 + (i % 4), i * 1.9 + k) * 0.045 + (k === 1 ? jolt(cx) * 0.24 : 0));
          }
        });
        // The peg beside it is free, and the light on it is for whoever comes next.
        const [fx, fy] = pegOn(line, FREE);
        const shines = smooth((t - CARD.hangs - 3) / 5) * smooth((CARD.off - 1 - t) / 5);
        if (shines > 0) {
          glow(g, fx, fy + 7, 24, [255, 208, 112], shines * (pick(0.5, 0.42) + wave(12) * 0.07));
          for (let i = 0; i < 5; i++) {
            const u = ((t / 60) * 9 + i / 5) % 1;
            star(g, fx + Math.sin(i * 2.4 + u * 2) * (6 + u * 5), fy + 20 - u * 26, 1.5 * Math.sin(u * Math.PI) * shines, pick("rgb(238,178,62)", "rgb(255,226,150)"), u * 2, 0);
          }
        }
        at(g, fx, fy + jolt(fx) * 2.4, 1, () => {
          if (shines > 0) {
            g.save();
            g.globalAlpha = shines * 0.85;
            g.setLineDash([2.2, 2]);
            plate(g, -7, 0.4, 14, 18, 1, shine([255, 226, 150], pick(0.34, 0.14)), 0);
            draw(g, "M-7 1.4L-7 17.4Q-7 18.4-6 18.4L6 18.4Q7 18.4 7 17.4L7 1.4Q7 .4 6 .4L-6 .4Q-7 .4-7 1.4", 0.7, pick("rgb(196,138,30)", "rgb(255,214,130)"));
            g.restore();
          }
          peg(g);
        }, wave(20) * (0.05 + shines * 0.16) + jolt(fx) * 0.3);

        // ── Who hangs it there ──
        const climbs = t < 30 ? smooth((t - CARD.climbs) / (CARD.reaches - CARD.climbs)) : 1 - smooth((t - CARD.down) / 4.6);
        const stage = climbs * 3;
        const step = Math.min(2, Math.floor(stage));
        const rise = smooth(stage - step);
        const [ax, ay] = between(STEPS[step], STEPS[step + 1], rise);
        const feet: readonly [number, number] = [ax, ay - Math.sin(rise * Math.PI) * 1.4];
        // Before it climbs it looks at the one in the chair, and at the end again.
        const turned = t < 30 ? smooth((t - 1.7) / 1) : 1 - smooth((t - 56.8) / 1);
        const face = turned < 0.5 ? -1 : 1;
        const high = smooth((t - CARD.reaches) / 3.4) * smooth((CARD.hangs + 1.6 - t) / 1.4) + smooth((t - 47.6) / 1.8) * smooth((CARD.down + 0.4 - t) / 1.8);
        const points = smooth((t - 31) / 1.6) * smooth((38 - t) / 1.6);
        const sinks = smooth((t - RESTS.from + 0.8) / 1.6) * smooth((RESTS.until + 0.8 - t) / 1.6);
        const sits = sinks > 0.5;
        const holds = t < CARD.hangs || t > CARD.off;
        const near = sits ? 0.5 + points * 0.86 : (holds ? 1.02 : 0.24) + high * (holds ? 0.54 : 1.32);
        const far = sits ? 0.6 : (holds ? 0.9 : 0.2) + high * (holds ? 0.56 : 1.24);
        const lean = sits ? -0.012 : high * -0.012;
        const child: readonly [number, number] = sits ? [STEPS[3][0] - 2, STEPS[3][1] + 11.4 - (1 - sinks) * 15] : [feet[0], feet[1] - high * 1.2 + sinks * 12];
        // The one in the chair reads, cheers, and has cocoa.
        const cheers = smooth((t - CARD.hangs - 0.4) / 0.8) * smooth((CARD.hangs + 4.6 - t) / 1);
        const reads = t < 30 ? 1 - smooth((t - CARD.taken - 0.4) / 1.4) : smooth((t - 55.6) / 1.8);
        const reader = { sits: true, near: 0.5 + reads * 0.46 + cheers * (1.2 + wave(150) * 0.1), far: 1.02, lean: -0.012 - high * 0.012 } as const;
        const [rx, ry] = [sitters[0].x, FLOOR + 1];
        byTheFire(g, [-54, -58, 40, 54], (p) => somebody(p, rx, ry, 36, { ...wool[1], coat: ink.cream, scarf: undefined, legs: ink.blue }, { ...reader, up: true }));
        const [mx, my] = handOf(36, reader.far, reader);
        steam(g, rx + mx + 3, ry + my - 5, 13, t, 11, 0.7, pick(0.7, 0.5));
        mug(g, rx + mx + 1.6, ry + my + 2.4, ink.red);
        disc(g, rx + mx, ry + my, 1.4, c(ink.skin, 0.9, 0.8), 0.35);
        byTheFire(g, [-46, -30, 30, 26], (p) => armrest(p, -36, ink.pine));
        // Long shadows on the carpet, away from the fire, that never keep quite still.
        const long = 1 + breath * 0.08;
        for (const [sx, reach, k] of [[4, 34, 0.7], [30, 34, 0.66]] as const) pool(g, sx - reach * 0.72 * long, FLOOR + 5.4, reach * long, DARK, k * pick(0.62, 1), 2.6);
        // The dog has the best place of all.
        const looks = smooth((t - CARD.hangs - 0.6) / 0.9) * smooth((CARD.hangs + 8 - t) / 1.6);
        byTheFire(g, [8, -32, 68, 32], (p) => dog(p, 46, 1 + wave(14) * 0.03, looks * wave(170), looks));
        byTheFire(g, [child[0] - 20, child[1] - 50, 44, 54], (p) => somebody(p, child[0], child[1], CHILD * face, { ...wool[0], hat: undefined }, { near, far, lean, sits, up: true, step: climbs > 0 && climbs < 1 ? 0.3 + Math.sin(rise * Math.PI) * 0.3 : 0.12 }), 1, 1.1);
        // The card is where the hands are: with the reader, with the child, on its peg.
        const [hx, hy] = handOf(CHILD * face, near, { lean });
        const inHand: readonly [number, number] = [child[0] + hx * (Math.abs(turned - 0.5) * 2) + (turned * 2 - 1) * 5 * (1 - high) + high, child[1] + hy - 15];
        const [qx, qy] = handOf(36, 0.96, { sits: true, lean: -0.012 });
        const atReader: readonly [number, number] = [rx + qx + 6, ry + qy - 14.4];
        if (holds) {
          const passed = t < 30 ? smooth((t - CARD.taken) / 0.9) : 1 - smooth((t - CARD.given + 0.9) / 0.9);
          const pegged = t < 30 ? smooth((t - CARD.hangs + 1.4) / 1.2) : 1 - smooth((t - CARD.off) / 0.9);
          const [cx, y] = between(between(atReader, inHand, passed), [px, py], pegged);
          at(g, cx, y, 1, () => (card(g, 0, cx, "hand"), pegged > 0.6 && peg(g)), (1 - pegged) * wave(24) * 0.05);
          if (passed < 0.5) disc(g, rx + qx, ry + qy, 1.5, c(ink.skin, 0.9, 0.84), 0.35);
          if (passed > 0.02) disc(g, child[0] + hx, child[1] + hy, 1.6, c(ink.skin, 0.9, 0.86), 0.35);
        } else at(g, px, py + jolt(px + 0.1) * 2.4, 1, () => (card(g, 0, px, "hand"), peg(g)), wave(10) * 0.04 + jolt(px + 0.1) * 0.24);
      },
    },
  };
};
