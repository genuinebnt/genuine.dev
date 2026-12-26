import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

/** The ring in which a small sun burns, and lights the city. */
const RING = { x: 128, y: -52, r: 40 };
/** The towers its water cools down in: where each stands, and how large it is. */
const COOLERS = [[-572, 1.02], [-510, 1.32], [-122, 1.06], [-56, 1.9]] as const;

/** The bath in the water it no longer needs: its far edge, its near one and how far it goes to both sides. */
const BATH = { back: -9, front: 1.2, from: -98, to: 158 };

/** Status: the power station. As long as its lamps are green, everything in the city works. */
export function powerDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, signs, afar, cat } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.92, 0.46);
  const shell = c(pick([222, 220, 218], [128, 138, 158]), 0.95, 0.5);
  const HOT: Rgb = pick([255, 176, 60], [255, 214, 130]);

  /** What the small sun lights: strong after dark, and by day only a warmer edge. */
  const sunlit = (k: number) => shine([255, 168, 92], k * pick(0.3, 1));
  const COOLER = "M-30 0C-22-22-17-40-18-70L18-70C17-40 22-22 30 0Z";
  /** One of its towers, with a stair that goes round it. `warm` is how much of the small sun it sees. */
  const cooler = (g: Pen, x: number, s: number, warm: number) => at(g, x, 0, s, () => {
    const G = g.createLinearGradient(-30, 0, 30, 0);
    G.addColorStop(0, shell);
    G.addColorStop(0.5, c(pick([238, 236, 234], [150, 160, 182]), 0.95, 0.5));
    G.addColorStop(1, c(ink.steel, 0.5, 0.28));
    form(g, COOLER, G, 0.7);
    for (const [y, h] of [[-66, 5], [-55, 5]]) form(g, `M${-18} ${y}L18 ${y}L17.6 ${y + h}L-17.6 ${y + h}Z`, c(ink.red, 0.82, 0.56), 0);
    let ribs = "";
    for (let u = -25; u <= 25; u += 5) ribs += `M${u}-1C${u * 0.74}-24 ${u * 0.56}-40 ${u * 0.6}-70`;
    draw(g, ribs, 0.3, shine(ink.line, 0.24));
    pens.inside(g, COOLER, () => {
      const side = g.createLinearGradient(30, 0, 2, -8);
      side.addColorStop(0, sunlit(0.8 * warm));
      side.addColorStop(0.4, sunlit(0.3 * warm));
      side.addColorStop(1, sunlit(0));
      g.fillStyle = side;
      g.fillRect(-30, -70, 60, 70);
      for (const [y1, y2] of [[-9, -29], [-37, -53]]) {
        draw(g, `M-30 ${y1}Q0 ${(y1 + y2) / 2 + 5} 30 ${y2}`, 1.5, c(ink.steel, 0.72, 0.5));
        draw(g, `M-30 ${y1 - 2.2}Q0 ${(y1 + y2) / 2 + 2.8} 30 ${y2 - 2.2}`, 0.35, c(ink.line, 0.7, 0.5));
      }
    });
    form(g, "M-18-70C-12-67 12-67 18-70C12-73-12-73-18-70Z", c(ink.line, 0.6, 0.2), 0.5);
    for (let u = -27; u <= 27; u += 4) draw(g, `M${u} 0L${u + 2}-6L${u + 4} 0`, 0.6, c(ink.line, 0.7, 0.5));
    for (const u of [-14, 0, 14]) lamp(g, u, -48, 0.9, ink.red, 1, 7);
  });
  const pylon = (g: Pen, x: number, s: number) => at(g, x, 0, s, () => {
    draw(g, "M-10 0L-3-52L0-74L3-52L10 0M-8-12L8-12M-10 0L8-12M10 0L-8-12M-6-26L6-26M-8-12L6-26M8-12L-6-26M-4.4-40L4.4-40M-6-26L4.4-40M6-26L-4.4-40M-20-52L20-52M-20-52L0-58L20-52M-15-64L15-64M-15-64L0-69L15-64", 0.9, steel);
    for (const [u, y] of [[-20, -52], [20, -52], [-15, -64], [15, -64]]) (draw(g, `M${u} ${y}L${u} ${y + 4}`, 1, c(ink.rust, 0.9, 0.7)));
  });
  /** Where the lines come down: a gate of steel, strings of glazed discs under it, and three that hum. */
  const substation = (g: Pen, x: number, s: number) => at(g, x, 0, s, () => {
    const mast = (u: number) => `M${u - 2.4} 0L${u - 1}-55L${u + 1}-55L${u + 2.4} 0M${u - 2.2}-6L${u + 1.8}-16L${u - 1.7}-26L${u + 1.3}-36L${u - 1.1}-46`;
    draw(g, `${mast(-22)}${mast(22)}M-22-50L22-50M-22-46L22-46M-22-50L-16.6-46L-11-50L-5.5-46L0-50L5.5-46L11-50L16.6-46L22-50`, 0.8, steel);
    const glazed = c(ink.rust, 0.86, 0.66);
    const string = (u: number, y: number, count: number) => {
      draw(g, `M${u} ${y}L${u} ${y + count * 1.7 + 1}`, 0.5);
      for (let i = 0; i < count; i++) disc(g, u, y + 1.2 + i * 1.7, 2, glazed, 0.25, 0.7);
    };
    for (const u of [-15, 15]) (draw(g, `M${u}-50L${u}-58`, 0.8, steel), string(u, -60, 5));
    for (const u of [-20, 20]) string(u, -48, 4);
    for (const u of [-13, 0, 13]) {
      string(u, -46, 6);
      draw(g, `M${u}-35Q${u + 3}-28 ${u}-22`, 0.4);
      string(u, -22, 4);
      plate(g, u - 5, -15, 10, 13, 1, c(ink.steel, 0.74, 0.42), 0.5);
      for (const v of [-3.4, -1.2, 1, 3.2]) box(g, u + v, -13, 0.8, 9, c(ink.line, 0.6, 0.18));
      lamp(g, u + 3.4, -16, 0.7, ink.green, 1, 5);
    }
    box(g, -21, -2, 42, 2, c(ink.cloth, 0.8, 0.4));
  });
  /** The lines that carry it all into the city. */
  const wires = (g: Pen, from: number, to: number, s: number) => {
    for (const [u, y] of [[-20, -48], [20, -48], [-15, -60], [15, -60]]) draw(g, `M${from + u * s} ${y * s}Q${(from + to) / 2} ${y * s + 17} ${to + u * s} ${y * s}`, 0.4, c(ink.line, 0.7, 0.5));
  };
  const reactor = (g: Pen) => {
    const { x, y, r } = RING;
    if (!light) glow(g, x, y, r * 2, HOT, 0.34);
    form(g, `M${x - 34} 0L${x - 26} ${y + 18}L${x + 26} ${y + 18}L${x + 34} 0Z`, c(ink.steel, 0.76, 0.36), 0.6);
    // The ring itself, with the magnets that keep the sun in its middle.
    for (const [width, colour] of [[17, c(ink.line, 0.8, 0.5)], [15.6, shell], [6, c(ink.steel, 0.7, 0.24)]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(x, y, r - 8, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) at(g, x, y, 1, () => {
      plate(g, r - 17.4, -4, 18.6, 8, 1.6, i % 3 ? steel : c(ink.sign, 0.92, 0.74), 0.5);
      lamp(g, r - 3, 0, 1, ink.green, 1, 6);
    }, (i / 12) * TAU);
    disc(g, x, y, r - 18, light ? "rgb(255,240,206)" : "rgb(48,30,26)", 0.8);
  };
  const hall = (g: Pen, x: number, w: number, h: number, seed: number) => {
    box(g, x, -h, w, h, c(ink.steel, 0.62, 0.3));
    box(g, x - 1, -h - 1.6, w + 2, 2.4, c(ink.cloth, 0.94, 0.5));
    for (let u = 3; u < w - 3; u += 4.4) for (let v = 4; v < h - 8; v += 4.8) box(g, x + u, -h + v, 2.9, 2.6, isLit(seed + u + v) ? (light ? "#ffe2a4" : shine(ink.lamp, 0.9)) : shine(ink.line, 0.36));
    draw(g, `M${x + 3}-6L${x + w - 3}-6`, 1.6, c(ink.cyan, 0.8, 0.6));
  };

  /** Where most of it goes: a tower in which nobody ever turns off a light. */
  const bright = (g: Pen, x: number, w: number) => {
    if (!light) glow(g, x + w / 2, -60, 90, ink.lamp, 0.3);
    box(g, x, -126, w, 126, c(ink.steel, 0.5, 0.3));
    const q = seeded(Math.abs(x));
    for (let y = -124; y < -2; y += 3.2) for (let u = 1.2; u < w - 1.4; u += 2.2) box(g, x + u, y, 1.3, 1.9, light ? (q() < 0.4 ? "rgb(255,232,170)" : "rgba(255,255,255,.7)") : shine(q() < 0.86 ? ink.lamp : ink.cyan, 0.6 + q() * 0.4));
    box(g, x + w * 0.76, -126, w * 0.24, 126, shine([10, 18, 40], pick(0.1, 0.3)));
  };
  /** Steam in one piece, that gets wider and thinner on its way. */
  const plume = (g: Pen, x: number, s: number, turn: number, warm: number) => {
    const G = g.createLinearGradient(0, -72 * s, 0, -72 * s - 46);
    const mist = pick([255, 255, 255], [196, 200, 222]);
    G.addColorStop(0, shine(mist, pick(0.95, 0.5)));
    G.addColorStop(1, shine(mist, pick(0.4, 0.06)));
    g.fillStyle = G;
    g.save();
    // It comes up behind the front of the rim.
    g.beginPath();
    g.moveTo(x - 200, -HIGH - 9);
    g.lineTo(x - 200, -70 * s);
    g.lineTo(x - 18 * s, -70 * s);
    g.bezierCurveTo(x - 12 * s, -67 * s, x + 12 * s, -67 * s, x + 18 * s, -70 * s);
    g.lineTo(x + 200, -70 * s);
    g.lineTo(x + 200, -HIGH - 9);
    g.clip();
    g.beginPath();
    for (let i = 0; i < 13; i++) {
      const u = (turn * 4 + i / 13) % 1;
      const [px, py, r] = [x + Math.sin(i * 2.4) * 7 * s * (1 - u * 0.4) - u * u * 34, -70 * s - u * 48, (9 + u * 13) * s * smooth(u * 9)];
      g.moveTo(px + r, py);
      g.arc(px, py, r, 0, TAU);
    }
    g.fill();
    // Its underside has the colour of the small sun.
    const below = g.createLinearGradient(x + 26 * s, -66 * s, x - 6 * s, -66 * s - 26);
    below.addColorStop(0, sunlit(0.6 * warm));
    below.addColorStop(1, sunlit(0));
    g.fillStyle = below;
    g.fill();
    g.restore();
  };
  /** The ends of a pipe are bolted to something. */
  const flange = (g: Pen, x: number, y: number, h: number) => (plate(g, x - 1.6, y - h / 2, 3.2, h, 0.6, steel, 0.45), box(g, x - 0.8, y - h / 2 + 1, 1.6, 1, c(ink.line, 0.8, 0.4)), box(g, x - 0.8, y + h / 2 - 2, 1.6, 1, c(ink.line, 0.8, 0.4)));

  const warmth = (x: number) => (x > -100 ? 1 : x > -200 ? 0.5 : 0);
  /** Whoever sits in warm water folds a towel on their head. */
  const bather = (g: Pen, x: number, y: number, hair: Rgb, way: 1 | -1, wears: "towel" | "visor" = "towel") => at(g, x, y, way, () => {
    form(g, "M-4.4.6C-4-2-2.6-2.8 0-2.8C2.6-2.8 4-2 4.4.6Z", c(ink.skin, 0.92, 0.8), 0.35);
    disc(g, 0.4, -4.8, 2.3, c(ink.skin, 0.94, 0.86), 0.4, 2.5);
    form(g, "M-2-4C-2.8-7-1-8.2.8-7.8C2.4-7.8 3-6.8 2.8-6C1.4-6.4.2-6 -.4-5Z", c(hair, 0.95, 0.8), 0.3);
    if (wears === "visor") draw(g, "M-.6-5.2L2.9-5.2", 1.1, light ? c(ink.cyan, 0.95) : `rgb(${ink.cyan})`);
    form(g, "M-2.4-7.4L2.8-7.6L2.4-9.6L-2-9.4Z", c(ink.cloth, 0.99, 0.9), 0.35);
    draw(g, "M-2.2-8.5L2.6-8.7", 0.3);
  });
  /** What cools the small sun is warm when it comes out, and it is a pity to let that go. */
  const bath = (g: Pen) => {
    const { back, front, from, to } = BATH;
    const wood = c(pick([190, 140, 96], [150, 108, 80]), 0.95, 0.6);
    const water = `M${from + 10} ${back}L${to - 8} ${back}L${to} ${front}L${from} ${front}Z`;
    form(g, `M${from - 26} ${back - 1}L${to + 4} ${back - 1}L${to + 14} ${front + 2.8}L${from - 34} ${front + 2.8}Z`, wood, 0.4);
    const G = g.createLinearGradient(0, back, 0, front);
    G.addColorStop(0, c(pick([172, 226, 220], [44, 92, 96]), 0.96, 0.9));
    G.addColorStop(1, c(pick([92, 184, 188], [18, 58, 70]), 0.96, 0.9));
    form(g, water, G, 0.5);
    pens.inside(g, water, () => {
      const q = seeded(8);
      for (let i = 0; i < 70; i++) box(g, from + q() * (to - from), back + q() * 10, 3 + q() * 7, 0.35, shine([255, 255, 255], pick(0.5, 0.12)));
    });
    for (let x = from - 28; x < to + 10; x += 9) draw(g, `M${x} ${front + 0.2}L${x - 1} ${front + 2.8}`, 0.3, c(ink.line, 0.6, 0.2));
    draw(g, `M${from - 1} ${front + 0.4}L${to + 1} ${front + 0.4}`, 0.9, c(pick([222, 180, 134], [186, 140, 104]), 0.98, 0.7));
    // Three have hung up what they came in.
    draw(g, `M-122-24L-94-24M-120.6-24L-120.6-9M-95.4-24L-95.4-9`, 0.9, wood);
    for (const [i, tint] of [ink.cloth, [236, 150, 170] as Rgb, ink.sign].entries()) {
      form(g, `M${-118.6 + i * 7.6}-23.6L${-113.6 + i * 7.6}-23.6L${-112.6 + i * 7.6}-12.6L${-119.6 + i * 7.6}-12.6Z`, c(tint, 0.95, 0.76), 0.4);
      draw(g, `M${-118.4 + i * 7.6}-18L${-113.4 + i * 7.6}-18`, 0.7, c(ink.line, 0.3, 0.3));
      for (const side of [0, 2]) box(g, -117.6 + i * 7.6 + side, -8.4, 1.3, 2.4, c([ink.red, ink.cyan, ink.violet][i], 0.9, 0.7));
    }
    draw(g, "M-82-15L-82-5M-76-15L-76-5M-82-15Q-79-17-76-15M-82-11.6L-76-11.6M-82-8.4L-76-8.4", 0.8, steel);
  };
  const bathing = (g: Pen) => {
    bather(g, -58, -4.4, [70, 48, 40], 1);
    bather(g, -46, -3.6, [216, 206, 196], -1);
    bather(g, 64, -5, [150, 86, 48], -1);
    bather(g, 96, -3, [60, 44, 40], 1, "visor");
    // One lies on a ring and reads what is new.
    disc(g, 14, -3.4, 9, c(ink.sign, 0.96, 0.84), 0.5, 3);
    disc(g, 14, -3.8, 5.4, c(pick([120, 200, 200], [26, 70, 80]), 0.96, 0.9), 0.35, 1.5);
    form(g, "M7-6.6C9-8.4 13-6.8 16-5.6L22.6-6.4L23-5L16-3.6L9-4.2Z", c(ink.red, 0.9, 0.74), 0.4);
    disc(g, 6.4, -8, 2.2, c(ink.skin, 0.94, 0.86), 0.4);
    form(g, "M4-7.6C3.8-10.6 7.6-11 8.4-9.2C7-9 5.6-8.4 5.4-6.8Z", c([60, 44, 40], 0.95, 0.8), 0.3);
    plate(g, 11.4, -12, 4.6, 3.4, 0.4, light ? c(ink.line, 0.9) : `rgb(${ink.cyan})`, 0.3);
    draw(g, "M10-6.8L12.6-8.8", 1, c(ink.skin, 0.94, 0.86));
    // One only came for the feet.
    somebody(g, -24, 0.4, 14, { coat: ink.violet, legs: ink.skin, hat: "bun" }, { sits: true, near: 0.5, far: 0.3 });
    // A red suitcase has been put down where it stays dry.
    at(g, 106, 2.6, 0.5, () => {
      draw(g, "M-1.6-9.6L-1.6-12.6L1.6-12.6L1.6-9.6", 0.9);
      form(g, "M-4-9.6L4-9.6L4 0L-4 0Z", c([196, 60, 44], 0.94, 0.86), 0.6);
      disc(g, 0, -4.4, 1.3, c(ink.cyan, 0.9, 0.9), 0);
    });
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      afar.sky(g, from, RIGHT, ink.green);
      afar.plane(g, from, RIGHT, { seed: 51, k: 0.2, low: 18, high: 96, wide: [9, 13] });
      afar.thread(g, 74, 0, 0.6, 0.8);
      afar.plane(g, from, RIGHT, { seed: 57, k: 0.36, low: 8, high: 44, wide: [10, 16] });
      afar.haze(g, from, RIGHT, -34, 0, 0.7);
      bright(g, -226, 34);
      if (from < -500) bright(g, -650, 30);
      // Nothing on this ground goes on below it.
      g.save();
      g.beginPath();
      g.rect(from, -HIGH - 4, RIGHT - from, HIGH + 3);
      g.clip();
      for (const [x, to, s] of [[-184, -290, 1.1], [-290, -404, 1.1], [-404, -640, 1.1], [-640, -754, 1.1], [-754, -890, 1.1]] as const) if (x > from) ((x === -184 ? substation : pylon)(g, x, s), wires(g, x, to, s));
      if (from < -400) (hall(g, -490, 80, 30, 3), hall(g, -760, 80, 26, 5));
      if (from < -200) hall(g, -330, 76, 24, 9);
      for (const [x, s] of COOLERS) if (x > from) cooler(g, x, s, warmth(x));
      hall(g, 8, 78, 30, 1);
      hall(g, 158, 80, 24, 2);
      draw(g, "M8-30.6L87-30.6", 0.9, sunlit(0.9));
      draw(g, "M157-24.6L230-24.6", 0.9, sunlit(0.6));
      reactor(g);
      // Pipes as thick as a metro, and the sign everybody looks at first.
      draw(g, "M-8-9L22-9L22-20L104-20", 6.4);
      draw(g, "M-8-9L22-9L22-20L104-20", 5, c(ink.cyan, 0.7, 0.56));
      draw(g, "M-8-10.4L20.6-10.4M22-21.4L104-21.4", 1, shine([255, 255, 255], pick(0.5, 0.24)));
      flange(g, -8.4, -9, 11);
      flange(g, 102, -20, 11);
      for (const x of [34, 52, 70]) box(g, x, -23.4, 2, 6.8, c(ink.line, 0.8, 0.5));
      draw(g, "M24-31L24-42M54-31L54-42M21.6-31.4L26.4-31.4M51.6-31.4L56.4-31.4", 1.4, steel);
      signs.along(g, { x: 39, y: -49, says: "200 OK", size: 13.4, ink: light ? [112, 226, 150] : ink.green, isOn: true });
      // It is warmest up here.
      cat.asleep(g, 72, -31.4, 0.96);
      pylon(g, 198, 1.02);
      draw(g, "M187.8 0L195-53L198-75.4M177.6-53L198-59", 0.7, sunlit(0.8));
      wires(g, 198, 320, 1.02);
      g.restore();
      const G = g.createLinearGradient(0, -5, 0, 0);
      G.addColorStop(0, c(ink.steel, 0.42, 0.26));
      G.addColorStop(1, c(ink.steel, 0.62, 0.2));
      g.fillStyle = G;
      g.fillRect(from, -4, RIGHT - from, 4);
      // The rail with its green lamps goes round the bath.
      const railAt = (x: number) => (x > BATH.from - 26 && x < BATH.to + 6 ? -9.4 : -2);
      for (let x = Math.ceil(from / 17) * 17; x < RIGHT; x += 17) (box(g, x - 0.5, railAt(x) - 5, 1, 5, steel), lamp(g, x, railAt(x) - 5.6, 1, ink.green, 1, 7));
      draw(g, `M${from}-5.4L${BATH.from - 28}-5.4L${BATH.from - 26}-12.8L${BATH.to + 6}-12.8L${BATH.to + 9}-5.4L${RIGHT}-5.4`, 0.4);
      somebody(g, 84, -9.4, -9, { coat: ink.sign, legs: ink.steel, hat: "helmet", stripe: ink.cloth }, { near: 1.1, far: 0.9 });
      plate(g, 77.4, -15.6, 3.2, 3.9, 0.4, c(ink.cloth, 0.97, 0.84), 0.3);
      draw(g, "M78-13.6L78.8-12.8L80-14.6", 0.6, c(ink.green, 0.95, 0.8));
      somebody(g, 176, -2, 9, { coat: ink.cyan, legs: ink.steel, hat: "helmet" }, { near: 1.6 });
      // Every step of the stair is looked at once a day.
      somebody(g, -38, -39, 7, { coat: ink.sign, legs: ink.steel, hat: "helmet" }, { near: 0.8, step: 0.7 });
      lamp(g, -34.6, -43.4, 0.8, [255, 240, 206], 1, 10);
      bath(g);
      bathing(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const { x, y, r } = RING;
      // The small sun: it never stands still, and never leaves its ring.
      const beat = 1 + Math.sin(t * 2.4) * 0.05;
      const core = r - 19;
      g.save();
      g.beginPath();
      g.arc(x, y, core, 0, TAU);
      g.clip();
      const G = g.createRadialGradient(x, y, 0, x, y, core * beat);
      G.addColorStop(0, "#fff");
      G.addColorStop(0.4, `rgb(${HOT})`);
      G.addColorStop(1, `rgba(${light ? [255, 120, 40] : [255, 90, 50]},.25)`);
      g.fillStyle = G;
      g.fillRect(x - core, y - core, core * 2, core * 2);
      for (let i = 0; i < 5; i++) {
        const a = turn * TAU * (i % 2 ? 9 : -7) + i * 1.3;
        g.strokeStyle = `rgba(255,${light ? 250 : 236},${light ? 230 : 190},.75)`;
        g.lineWidth = 1.1;
        g.beginPath();
        g.ellipse(x, y, core * (0.5 + i * 0.09), core * (0.2 + i * 0.05), a, 0, TAU * 0.62);
        g.stroke();
      }
      g.restore();
      // Steam, and nothing but steam.
      for (const [cx, s] of COOLERS) if (cx > from) plume(g, cx, s, turn + Math.abs(cx) * 0.01, warmth(cx));
      // What it makes goes along the pipe into the city.
      const v = (turn * 12) % 1;
      const at0 = 92 - v * 98;
      if (at0 > 28) box(g, at0 - 4, -20.8, 8, 1.6, shine([255, 255, 255], 0.85));
      // The sun and its good news are in the water as well, in pieces that never keep still.
      const { back, front } = BATH;
      for (let i = 0; i < 11; i++) {
        const y = back + 0.8 + (i / 11) * (front - back - 1.4);
        const move = Math.sin(t * 1.3 + i * 1.7);
        box(g, x - 7 - i * 0.5 + move * 2.2, y, 14 + i + Math.sin(i * 2.3) * 5, 0.6, shine(pick([255, 236, 190], [255, 176, 96]), pick(0.8, 0.85) - i * 0.045));
        if (i < 8) box(g, 28 + move * 1.6 + Math.sin(i * 3.1) * 5, y, 22 + Math.sin(i * 1.9) * 8, 0.5, shine(pick([112, 226, 150], ink.green), pick(0.5, 0.6) - i * 0.05));
      }
      for (const [i, sx] of [-74, -34, 34, 78, 142].entries()) {
        const u = (turn * 9 + i * 0.37) % 1;
        const lift = -u * 15;
        const bend = Math.sin(t * 0.7 + i) * 2;
        const thin = smooth(u * 4) * smooth((1 - u) * 2.4);
        for (const [wide, k] of [[5, 0.4], [2.4, 0.6]]) draw(g, `M${sx} ${(back + lift + 2).toFixed(1)}q${(3 + bend).toFixed(1)} -3 0 -6t0 -6`, wide, shine(pick([255, 255, 255], [214, 226, 236]), pick(0.6, 0.2) * k * thin));
      }
      const paper = afar.adrift(turn, 0.3, [8, -66], [90, -110]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards ──
  const panel = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Checks every lamp again, though all of them are green.
    plate(g, -2, -37, 27, 37, 1.4, c(ink.steel, 0.84, 0.36), 0.7);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) {
      const isDark = on > 0.3 && (Math.floor(since * 7) % 16) === r * 4 + i;
      lamp(g, 2.6 + i * 6, -32 + r * 5.4, 1.5, ink.green, isDark ? 0.2 : 1, 5);
    }
    plate(g, 1, -11.6, 21, 7, 0.8, c(ink.line, 0.95, 0.1), 0.4);
    let d = "M2-8";
    for (let u = 0; u <= 19; u += 1) d += `L${2 + u} ${(-8 - (Math.abs(((u + Math.floor(since * 12)) % 10) - 5) < 1 ? 2.6 : 0) + (Math.abs(((u + Math.floor(since * 12)) % 10) - 7) < 1 ? 1.4 : 0)).toFixed(1)}`;
    draw(g, d, 0.7, shine(ink.green, 1));
    somebody(g, -14, 0, 31, { coat: ink.sign, legs: ink.steel, hat: "helmet", stripe: ink.red }, { near: 1.2 + on * 0.3, far: 0.9 });
    plate(g, -8, -19, 6.4, 8, 0.6, c(ink.cloth, 0.97, 0.84), 0.45);
  });
  const battery = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    for (const [i, dx] of [-16, 0, 16].entries()) {
      plate(g, dx - 6.4, -29, 12.8, 29, 2, c(ink.steel, 0.8, 0.34), 0.6);
      box(g, dx - 2.4, -31.4, 4.8, 2.8, steel);
      const full = i < 2 ? 5 : 3 + Math.min(2, Math.floor(on * (0.2 + since * 1.4)));
      for (let r = 0; r < 5; r++) box(g, dx - 4.4, -5.6 - r * 5, 8.8, 3.8, r < full ? (light ? c(ink.green, 0.9) : shine(ink.green, 0.9)) : shine(ink.line, 0.24));
      if (!light) glow(g, dx, -14, 14, ink.green, 0.24);
    }
    draw(g, "M-16-31L-16-35L16-35L16-31M0-31L0-35", 1.1, c(ink.red, 0.9, 0.74));
  });
  const coil = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    form(g, "M-13 0L-10-7L10-7L13 0Z", steel, 0.6);
    plate(g, -4, -26, 8, 20, 1, c(ink.rust, 0.88, 0.66), 0.5);
    for (let y = -24; y < -7; y += 2.6) draw(g, `M-5 ${y}Q0 ${y + 2} 5 ${y}`, 1, c(ink.sign, 0.9, 0.74));
    disc(g, 0, -30.4, 9, c(ink.cloth, 0.95, 0.62), 0.7, 4.6);
    if (on < 0.02) return;
    // It only does this when somebody looks.
    if (!light) glow(g, 0, -32, 24, ink.violet, 0.6 * on);
    const n = Math.floor(since * 14);
    for (const [k, [tx, ty]] of [[-23, -20], [23, -24], [15, -42]].entries()) {
      const q = seeded(n * 3 + k);
      let d = `M${Math.sign(tx) * 7}-31`;
      for (const u of [0.25, 0.5, 0.75]) d += `L${(Math.sign(tx) * 7 + (tx - Math.sign(tx) * 7) * u + (q() - 0.5) * 6).toFixed(1)} ${(-31 + (ty + 31) * u + (q() - 0.5) * 7).toFixed(1)}`;
      draw(g, `${d}L${tx} ${ty}`, 0.9, shine(light ? ink.violet : [226, 214, 255], on));
    }
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // Fuses, and the middle one has done its work.
      for (const [i, x] of [-17, 0, 17].entries()) {
        plate(g, x - 5, -4.4, 10, 4.2, 0.6, light ? "rgba(170,206,220,.55)" : shine(ink.cloth, 0.2), 0.4);
        draw(g, i === 1 ? `M${x - 5}-2.3L${x - 1.8}-2.3L${x - 1.2}-3.2M${x + 5}-2.3L${x + 1.8}-2.3L${x + 1.2}-1.4` : `M${x - 5}-2.3q2.5-1.4 5 0t5 0`, 0.7, i === 1 ? pens.line : light ? c(ink.rust, 0.95) : `rgb(${ink.lamp})`);
        for (const side of [-1, 1]) plate(g, x + side * 5.6 - 1.8, -4.8, 3.6, 4.8, 0.6, steel, 0.4);
      }
    },
    (g) => {
      // A coil of copper wire, with one end that got away.
      const copper = c(ink.rust, 0.95, 0.84);
      for (let x = -12; x <= 6; x += 2) disc(g, x, -3.2, 1.6, copper, 0.4, 3.2);
      draw(g, "M6-.4C12-.4 14-4 18-3.4C21-3 21-.6 25-1", 1.1, copper);
      draw(g, "M-12-.6C-16-.4-19-1-22-.6", 1.1, copper);
    },
    (g) => {
      // An insulator off a mast, glazed brown, resting on its side.
      draw(g, "M-24-3.2L24-3.2", 1.4, steel);
      for (let i = 0; i < 7; i++) form(g, `M${-19 + i * 5.6}-6.6C${-16 + i * 5.6}-5.8 ${-16 + i * 5.6}-.8 ${-19 + i * 5.6} 0L${-20.6 + i * 5.6} 0L${-20.6 + i * 5.6}-6.6Z`, c(ink.rust, 0.84, 0.56), 0.4);
      for (const side of [-1, 1]) disc(g, side * 24, -3.2, 1.7, "rgba(0,0,0,0)", 0.9);
    },
  ];
  return {
    beside,
    onPage: {
      things: [panel, battery, coil],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // Off, locked, and with a note, so nobody turns it on while somebody is in there.
          plate(g, -7.4, -14, 10, 14, 1, c(ink.sign, 0.92, 0.76), 0.55);
          box(g, -3.6, -11.6, 2.4, 8, c(ink.line, 0.9, 0.16));
          draw(g, "M-2.4-5L2.4-3.4", 2.2, c(ink.red, 0.94, 0.84));
          draw(g, "M3.4-3.4C3.4-6 7-6 7-3.4", 0.9, steel);
          plate(g, 2.4, -3.6, 5.6, 3.8, 0.7, c(ink.red, 0.9, 0.76), 0.4);
          at(g, 6, -6.6, 1, () => (plate(g, -2.6, -5.6, 5.2, 6.4, 0.6, c(ink.cloth, 0.99, 0.9), 0.4), draw(g, "M-1.4-3.6L1.4-.8M1.4-3.6L-1.4-.8", 0.8, c(ink.red, 0.95, 0.9))), 0.24);
        } else (box(g, -6, -3, 12, 3, steel), disc(g, 0, -7, 5, light ? c(ink.green, 0.9) : shine(ink.green, 0.95), 0.55), box(g, -5, -4.6, 10, 1.8, steel), light || glow(g, 0, -8, 16, ink.green, 0.5));
      }),
      // A spark that got away and is in no hurry, or a bulb with somebody who cannot leave it alone.
      drifts: (i, size) => i % 2 ? {
        half: 13,
        sway: 7,
        draw: (g, turn) => at(g, 0, 0, 0.8 + size * 0.24, () => {
          if (!light) glow(g, 0, 0, 13, ink.lamp, 0.5);
          form(g, "M-1.8 4.2C-1.8 1.8-4.6.6-4.6-2.6C-4.6-8.6 4.6-8.6 4.6-2.6C4.6.6 1.8 1.8 1.8 4.2Z", light ? c([255, 226, 150], 0.98) : "rgb(255,236,190)", 0.5);
          draw(g, "M-1.6-1L-.6-3.4L.6-1.6L1.6-3.8M-1.6-1L-1 4M1.6-3.8L1 4", 0.4, c(ink.rust, 0.9, 0.7));
          plate(g, -1.9, 4.2, 3.8, 3.2, 0.7, steel, 0.4);
          const a = turn * TAU * 7 + i;
          const flap = 0.5 + 0.5 * Math.abs(Math.sin(turn * TAU * 60));
          at(g, Math.cos(a) * 9.6, -2 + Math.sin(a) * 6.4, 1, () => {
            for (const side of [-1, 1]) at(g, 0, 0, side, () => form(g, `M0-.6L${(3.4 * flap).toFixed(1)}-2.6L${(2.8 * flap).toFixed(1)} 1.4L0 .8Z`, c(ink.rust, 0.7, 0.72), 0.35));
            draw(g, "M0-1.4L0 1.6M0-1.4L-1-2.8M0-1.4L1-2.8", 0.6);
          }, Math.sin(a) * 0.5);
        }),
      } : {
        half: 10,
        sway: 8,
        draw: (g, turn) => {
          const beat = 0.7 + 0.3 * Math.sin(turn * TAU * 14 + i);
          const tint = i % 3 ? ink.green : ink.sign;
          if (!light) glow(g, 0, 0, 10, tint, 0.6 * beat);
          at(g, 0, 0, 0.8 + size * 0.3, () => form(g, "M1.8-6.6L-4 1L-.6 1L-1.8 6.6L4-1L.6-1Z", light ? c(tint, 0.95) : shine(tint, 0.6 + 0.4 * beat), 0.45), Math.sin(turn * TAU * 3 + i) * 0.4);
        },
      },
    },
  };
}
