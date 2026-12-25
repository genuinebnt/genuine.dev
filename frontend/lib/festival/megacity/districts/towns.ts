import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { lens } from "../lens";
import type { Town } from "../town";
import { HIGH, RIGHT, type District } from "./district";

/** The road out of the city, from a bridge 13 metres over it. */
const see = lens({ x: 92, y: -52, focus: 200, high: 13 });
/** Half as wide as the road is, in metres. */
const HALF = 17;
const GANTRY = 74;
/** How high the lamps are along it. */
const LAMP = 24;

/** Topics: the road out of the city, and the towns along it. No two of them are alike, and the board over the road says which way each is. */
export function townsDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, tone, homes, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const { somebody } = people;
  const wall = c(ink.cloth, 0.95, 0.52);
  const roof = c(ink.rust, 0.86, 0.6);
  const leaf = c(ink.green, 0.62, 0.36);
  const land = (g: Pen, from: number) => {
    afar.sky(g, from, RIGHT, ink.glare, -46);
    // The city left behind, small now, and still over everything. It comes out of the haze at both sides.
    if (!light) glow(g, 92, -52, 120, ink.glare, 0.4);
    const q = seeded(4);
    for (const [k, count, most] of [[0.24, 44, 1], [0.42, 36, 0.62]] as const) for (let i = 0; i < count; i++) {
      const x = 92 + (q() - 0.5) * 250;
      const near = Math.max(0, 1 - Math.abs(x - 92) / 128) ** 1.4;
      const [w, h, own] = [2.4 + q() * 5, (5 + near * 62 * (0.3 + q() * 0.7)) * most, Math.round(q() * 9e3)];
      afar.tower(g, x, w, -50 - h, -48, k * (0.5 + near * 0.6), own);
    }
    afar.ears(g, 66, -62, 9);
    afar.thread(g, 122, -56, 0.8, 0.5);
    afar.haze(g, from, RIGHT, -66, -47, pick(0.8, 0.5));
    for (const [high, k, step, colour] of [[15, 0.4, 0.013, ink.sand], [9, 0.62, 0.021, ink.sand]] as const) {
      g.fillStyle = tone(pick(k, k * 0.6), pick(colour, [92, 78, 84]));
      g.beginPath();
      g.moveTo(from, 0);
      for (let x = Math.floor(from / 6) * 6; x <= RIGHT; x += 6) {
        const away = smooth(Math.abs(x - 92) / 120);
        g.lineTo(x, -48 - high * away * (0.55 + 0.45 * Math.sin(x * step + k * 9)) + (0.62 - k) * -8);
      }
      g.lineTo(RIGHT, 0);
      g.fill();
    }
    const G = g.createLinearGradient(0, -50, 0, 0);
    G.addColorStop(0, tone(pick(0.42, 0.24), pick(ink.sand, [86, 82, 78])));
    G.addColorStop(1, tone(pick(0.66, 0.32), pick([214, 172, 112], [78, 76, 70])));
    g.fillStyle = G;
    g.fillRect(from, -48.5, RIGHT - from, 48.5);
    // Fields, in stripes that follow the land.
    for (let i = 0; i < 34; i++) {
      const [x, y, wide] = [-880 + ((i * 149) % 1100), -40 + ((i * 37) % 30), 60 + ((i * 29) % 50)];
      if (Math.abs(x + wide / 2 - 92) < 120 || x + wide < from) continue;
      form(g, `M${x} ${y}L${x + wide} ${y - 2}L${x + wide + 14} ${y + 5}L${x + 6} ${y + 7}Z`, c([ink.green, ink.sign, ink.sand][i % 3], 0.34, 0.16), 0);
    }
  };
  const road = (g: Pen) => {
    const quad = (x1: number, x2: number, z1: number, z2: number, colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      for (const [x, z] of [[x1, z1], [x2, z1], [x2, z2], [x1, z2]]) g.lineTo(...see(x, 0, z));
      g.fill();
    };
    quad(-HALF - 2, HALF + 2, 48, 4000, c(ink.steel, 0.3, 0.26));
    quad(-HALF, HALF, 48, 4000, c(ink.steel, 0.68, 0.2));
    for (const x of [-HALF + 0.8, HALF - 0.8]) quad(x - 0.22, x + 0.22, 48, 1600, c(ink.cloth, 0.95, 0.6));
    quad(-1.4, 1.4, 48, 4000, c(ink.green, 0.6, 0.3));
    for (let z = 50; z < 900; z *= 1.13) for (const x of [-11, -6, 6, 11]) quad(x - 0.2, x + 0.2, z, z * 1.05, c(ink.cloth, 0.95, 0.6));
    // Lamps twice as high as the eye: two lines of light that come down to where the road ends.
    for (let z = 1500; z > 82; z *= 0.8) {
      const [x, y] = see(0, 0, z);
      const [, top] = see(0, LAMP, z);
      const m = see.metre(z);
      draw(g, `M${x} ${y}L${x} ${top}M${x - 6 * m} ${top + 1.4 * m}Q${x - 2 * m} ${top - m} ${x} ${top}Q${x + 2 * m} ${top - m} ${x + 6 * m} ${top + 1.4 * m}`, Math.max(0.25, 0.42 * m), c(ink.line, 0.7, 0.4));
      for (const side of [-6, 6]) lamp(g, x + side * m, top + 1.8 * m, Math.max(0.35, 0.6 * m), ink.lamp, light ? 0 : 1, 7 * m + 1.6);
    }
  };
  /** The board over the road, with where each lane goes. */
  const gantry = (g: Pen) => {
    const [left, foot] = see(-HALF - 3, 0, GANTRY);
    const [right] = see(HALF + 3, 0, GANTRY);
    const beam = see(0, 22, GANTRY)[1];
    const steel = c(ink.steel, 0.95, 0.52);
    for (const x of [left, right]) box(g, x - 1.6, beam - 8, 3.2, foot - beam + 8, steel);
    box(g, left, beam - 8, right - left, 1.6, steel);
    box(g, left, beam, right - left, 1.6, steel);
    let d = "";
    for (let x = left; x < right - 5; x += 7) d += `M${x} ${beam}L${x + 3.5} ${beam - 7}L${x + 7} ${beam}`;
    draw(g, d, 0.7, steel);
    const board = c(pick([26, 112, 92], [22, 104, 92]), 0.98, 0.86);
    for (const [x, w, tint, name, where] of [[left + 2, 50, c(ink.steel, 0.98, 0.5), "OLD DAM", "\u2190  12 km"], [left + 55, 53, board, "GLASSTOWN", "3 km  \u2192"]] as const) {
      plate(g, x, beam - 12, w, 19, 1.4, tint, 0.6);
      g.strokeStyle = shine([255, 255, 255], 0.75);
      g.lineWidth = 0.5;
      g.strokeRect(x + 1.2, beam - 10.8, w - 2.4, 16.6);
      const white = "rgba(255,255,255,.95)";
      label(g, name, x + w / 2, beam - 6, 6.8, white, "800 {} ui-sans-serif, system-ui, sans-serif");
      label(g, where, x + w / 2, beam + 1.6, 5.4, white, "700 {} ui-sans-serif, system-ui, sans-serif");
    }
  };

  const windows = (g: Pen, x: number, y: number, w: number, h: number, seed: number) => {
    const isOn = isLit(seed);
    if (isOn && !light) glow(g, x + w / 2, y + h / 2, w * 2.4, ink.lamp, 0.4);
    box(g, x, y, w, h, isOn ? (light ? "#ffdb8c" : "#ffd48c") : c(ink.line, 0.5, 0.14));
  };
  /** Domes of glass with gardens in them. */
  const domes = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [dx, r] of [[-34, 13], [30, 15], [54, 9], [-54, 8], [0, 23]] as const) {
      if (!light) glow(g, dx, -r * 0.4, r * 1.7, ink.green, 0.34);
      g.save();
      g.beginPath();
      g.arc(dx, 0, r, Math.PI, TAU);
      g.clip();
      box(g, dx - r, -r, r * 2, r, light ? c(ink.cyan, 0.26) : shine(ink.cyan, 0.2));
      for (let i = 0; i < r * 0.7; i++) disc(g, dx - r + ((i * 17) % (r * 2)), -2 - ((i * 7) % 4), 2.4 + (i % 3), leaf, 0);
      for (const u of [-0.4, 0.1, 0.5]) (box(g, dx + r * u, -r * 0.4, r * 0.26, r * 0.4, wall), windows(g, dx + r * (u + 0.07), -r * 0.28, r * 0.1, r * 0.12, dx + u * 10));
      g.restore();
      let d = `M${dx - r} 0A${r} ${r} 0 0 1 ${dx + r} 0Z`;
      for (const k of [0.35, 0.72]) d += `M${dx - r * k} 0A${r * k} ${r} 0 0 1 ${dx + r * k} 0`;
      for (const k of [0.4, 0.74]) d += `M${dx - r * Math.sqrt(1 - k * k)} ${-r * k}L${dx + r * Math.sqrt(1 - k * k)} ${-r * k}`;
      draw(g, d, 0.5, c(ink.cyan, 0.9, 0.8));
    }
  });
  /** White houses up a hill, each on the roof of the one before it, and one street of stairs that winds to the top. */
  const terraces = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    const q = seeded(17);
    if (!light) glow(g, 0, -24, 74, ink.lamp, 0.22);
    for (let row = 7; row >= 0; row--) {
      const half = 60 - row * 7.8 + Math.sin(row * 2.3) * 4;
      for (let u = -half + Math.cos(row * 1.7) * 3; u < half; ) {
        const [w, h] = [5.4 + q() * 5, 6.4 + q() * 4.4];
        const top = -row * 6.4 - h;
        const tint = [ink.cloth, ink.cloth, ink.cloth, ink.sand, ink.rust][Math.floor(q() * 5)];
        const dim = 1 - row * 0.03;
        box(g, u, top, w - 0.5, h + 3, c(tint, 0.95 * dim, 0.5 * dim));
        box(g, u + w * 0.68, top, w * 0.32 - 0.5, h + 3, shine([40, 30, 50], pick(0.12, 0.24)));
        box(g, u, top, w - 0.5, 0.8, shine([255, 255, 255], light ? 0.7 : 0.16));
        if (q() < 0.8) windows(g, u + 1.2, top + 2.2, 1.4, 1.9, Math.round(u * 9 + row));
        if (q() < 0.5 && w > 7) windows(g, u + 4, top + 2.2, 1.4, 1.9, Math.round(u * 7 + row));
        if (q() < 0.3) disc(g, u + w * 0.6, top, 1.7, leaf, 0);
        if (q() < 0.16) form(g, `M${u + 0.6} ${top}C${u + 0.6} ${top - 3.4} ${u + w - 1.6} ${top - 3.4} ${u + w - 1.6} ${top}Z`, c(ink.cyan, 0.86, 0.6), 0);
        u += w;
      }
    }
    draw(g, "M-22 2L-12-6L14-13L22-20L-2-28L-14-34L4-42L8-49L1-54", 1.7, light ? "rgb(255,248,232)" : shine([255, 214, 150], 0.9));
    box(g, -2, -64, 5, 12, wall);
    form(g, "M-3-64L.5-70L4-64Z", c(ink.cyan, 0.9, 0.6), 0.4);
    windows(g, -0.4, -61.6, 1.8, 2.8, 3);
  });
  /** Windmills on a ridge, with a village at their feet. Their sails are drawn with what moves. */
  const MILLS = [[-40, 40, 1], [-14, 54, 1.24], [16, 44, 1.06], [42, 36, 0.9]] as const;
  const village = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [dx, h] of MILLS) form(g, `M${dx - 1.5} 0L${dx - 0.7} ${-h}L${dx + 0.7} ${-h}L${dx + 1.5} 0Z`, wall, 0.4);
    for (const [i, dx] of [-46, -32, -20, -6, 8, 22, 34].entries()) {
      box(g, dx, -7, 10, 7, c([ink.cloth, ink.rust, ink.sand][i % 3], 0.9, 0.5));
      form(g, `M${dx - 1.4}-6.6L${dx + 5}-12L${dx + 11.4}-6.6Z`, roof, 0.4);
      windows(g, dx + 2, -5, 2, 2.4, i * 13);
      windows(g, dx + 6, -5, 2, 2.4, i * 17);
    }
  });
  const sails = (g: Pen, x: number, y: number, s: number, turn: number) => at(g, x, y, s, () => {
    for (const [i, [dx, h, r]] of MILLS.entries()) for (let k = 0; k < 3; k++) {
      const a = turn * TAU * 14 + i + (k * TAU) / 3;
      draw(g, `M${dx} ${-h}L${(dx + Math.cos(a) * 15 * r).toFixed(1)} ${(-h + Math.sin(a) * 15 * r).toFixed(1)}`, 1.1, wall);
    }
  });
  /** A town of caravans, which will be somewhere else next year. */
  const caravans = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [i, [dx, dy, tint]] of ([[-46, -5, ink.cyan], [-22, -8, ink.sign], [4, -5, ink.red], [-40, 6, ink.cloth], [-12, 5, ink.green], [18, 6, ink.violet]] as const).entries()) at(g, dx, dy, 1, () => {
      plate(g, 0, -10, 21, 9, 3, c(tint, 0.82, 0.56), 0.5);
      box(g, 0, -5, 21, 1.4, c(ink.cloth, 0.95, 0.7));
      windows(g, 3, -8.6, 4.4, 3, i * 5 + 2);
      windows(g, 10, -8.6, 3, 3, i * 7 + 3);
      disc(g, 6, -0.9, 1.6, c(ink.line, 0.9, 0.2), 0.3);
      disc(g, 15.6, -0.9, 1.6, c(ink.line, 0.9, 0.2), 0.3);
      if (i % 2) homes.washing(g, 20, -10, 10, 5, seeded(i));
    });
    draw(g, "M-50-17Q-20-10 4-19Q24-12 42-17M4-19L4-6M-50-17L-50-4M42-17L42 4", 0.4);
    for (let i = 0; i < 9; i++) lamp(g, -46 + i * 10.6, -14.6 + Math.abs(((i * 10.6) % 50) - 25) * 0.07, 0.8, i % 2 ? ink.sign : ink.lamp, 1, 7);
  });
  /** The dam over the valley, with a town along its top. */
  const dam = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    form(g, "M-72 0C-60-20-52-40-44-52L44-52C54-38 62-20 74 0Z", c(ink.sand, 0.5, 0.3), 0);
    form(g, "M-44-46C-20-40 20-40 44-46L30 0L-30 0Z", c(ink.steel, 0.46, 0.4), 0.6);
    for (let u = -34; u < 40; u += 9) draw(g, `M${u}-43L${u * 0.74} 0`, 0.4, c(ink.steel, 0.8, 0.6));
    for (const u of [-14, 0, 14]) form(g, `M${u - 2}-22L${u + 2}-22L${u + 4} 0L${u - 4} 0Z`, light ? "rgba(255,255,255,.9)" : shine(ink.cloth, 0.6), 0);
    for (let i = 0; i < 9; i++) (box(g, -42 + i * 9.4, -52 - (i % 3) * 2, 7.4, 8 + (i % 3) * 2, c([ink.cloth, ink.rust, ink.cyan][i % 3], 0.86, 0.5)), windows(g, -40 + i * 9.4, -50 - (i % 3) * 2, 1.8, 2.2, i * 11));
  });

  const beside: District["beside"] = {
    view: (g, from) => {
      land(g, from);
      const PLACES = [[terraces, -62, -26, 0.86], [caravans, 0, -5, 0.8], [domes, 196, -30, 0.66], [village, -178, -34, 1], [dam, -330, -34, 1], [domes, -470, -28, 1], [caravans, -560, -12, 1.3], [terraces, -680, -24, 1], [village, -810, -30, 1.1]] as const;
      for (const [place, x, y, s] of PLACES) if (x > from) place(g, x, y, s);
      road(g);
      gantry(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      if (from < -178) sails(g, -178, -34, 1, turn);
      if (from < -810) sails(g, -810, -30, 1.1, turn);
      g.save();
      g.beginPath();
      g.rect(from, -HIGH, RIGHT - from, HIGH);
      g.clip();
      // Lorries and cars, out of the city on one side and home on the other.
      const q = seeded(5);
      for (let i = 0; i < 12; i++) {
        const isOut = i % 2 === 0;
        const u = (q() + turn * (3 + (i % 3))) % 1;
        const z = 50 * 26 ** (isOut ? u : 1 - u);
        const lane = (isOut ? 1 : -1) * [4, 8.6, 13.4][Math.floor(q() * 3)];
        const isLorry = q() < 0.36;
        vehicle(g, lane, z, isOut, isLorry, [ink.red, ink.sign, ink.cyan, ink.cloth, ink.rust][i % 5]);
      }
      g.restore();
      const paper = afar.adrift(turn, 0.36, [-150, -62], [210, -96]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.9);
      g.globalAlpha = 1;
    },
  };
  const vehicle = (g: Pen, lane: number, z: number, isOut: boolean, isLorry: boolean, tint: Rgb) => {
    const m = see.metre(z);
    // Under the board it goes behind the posts.
    const [x, y] = see(lane, 0, z);
    const [w, h] = isLorry ? [3 * m, 4.4 * m] : [2.3 * m, 1.7 * m];
    box(g, x - w / 2, y - h, w, h - 0.3 * m, c(tint, 0.88, 0.5));
    box(g, x - w * 0.42, y - h * (isLorry ? 0.5 : 0.9), w * 0.84, h * (isLorry ? 0.2 : 0.4), light ? c(ink.line, 0.6) : shine([10, 16, 28], 0.7));
    for (const side of [-1, 1]) {
      const [lx, ly, r] = [x + side * w * 0.36, y - 0.8 * m, Math.max(0.5, 0.3 * m)];
      const ray: Rgb = isOut ? ink.red : [255, 246, 220];
      if (!light) glow(g, lx, ly, r * (isOut ? 5 : 8), ray, 0.6);
      disc(g, lx, ly, r, light && !isOut ? c(ink.sign, 0.95) : `rgb(${ray})`, 0);
    }
    for (const side of [-1, 1]) box(g, x + side * w * 0.36 - 0.2 * m, y - 0.4 * m, 0.4 * m, 0.4 * m, c(ink.line, 0.95, 0.1));
  };

  // ── On the cards ──
  const signpost = (g: Pen, x: number, on: number) => at(g, x, 0, 1, () => {
    box(g, -1.4, -40, 2.8, 40, c(ink.rust, 0.86, 0.6));
    for (const [i, [y, w, way, tint, says]] of ([[-38, 25, 1, ink.sign, "404 km"], [-28, 22, -1, ink.cyan, "home"], [-18, 24, 1, ink.red, "sea"]] as const).entries()) at(g, 0, y + 4, way, () => {
      form(g, `M-5-3.8L${w - 4}-3.8L${w} 0L${w - 4} 3.8L-5 3.8Z`, c(tint, 0.92, 0.76), 0.5);
      g.scale(way, 1);
      label(g, says, way * (w / 2 - 2.6), 0, 5.2, light && tint !== ink.sign ? "#fff" : "#1c2233", "800 {} ui-sans-serif, system-ui, sans-serif");
    }, on * [0.05, -0.06, 0.04][i]);
    plateGrass(g, 0);
  });
  const plateGrass = (g: Pen, x: number) => draw(g, `M${x - 7} 0L${x - 8.6}-4M${x - 5} 0L${x - 5}-5.4M${x + 5} 0L${x + 6.4}-4.6M${x + 7} 0L${x + 9.4}-3`, 0.8, leaf);
  const camper = (g: Pen, x: number, on: number, since: number) => at(g, x, Math.sin(since * 16) * 0.3 * on, 1, () => {
    if (!light) glow(g, 25, -8, 10, ink.lamp, 0.5);
    form(g, "M-23-4L-23-25C-23-28-21-29-19-29L13-29C18-29 21-22 23-15L24-4Z", c(ink.cyan, 0.8, 0.6), 0.7);
    form(g, "M-23-15L23-15L24-4L-23-4Z", c(ink.cloth, 0.96, 0.76), 0.5);
    for (const [dx, w] of [[-19, 10], [-7, 10]]) windows(g, dx, -25.6, w, 7.4, dx);
    form(g, "M6-25.6L13-25.6C16-25 18-21 19.4-17L6-17Z", light ? c(ink.steel, 0.4) : shine(ink.cloth, 0.3), 0.45);
    somebody(g, 9, -9, 15, { coat: ink.sign, hat: "straw" }, { near: 1.2, sits: true });
    form(g, "M6-15L20.4-15L21-10L6-10Z", c(ink.cloth, 0.96, 0.76), 0);
    // Everything that did not fit inside is on the roof.
    box(g, -19, -33, 12, 4, c(ink.rust, 0.86, 0.66));
    box(g, -6, -34.6, 9, 5.6, c(ink.red, 0.86, 0.66));
    draw(g, "M-20-29.4L10-29.4M-13-33L-13-29M-1.6-34.6L-1.6-29", 0.6);
    for (const dx of [-13, 13]) {
      disc(g, dx, -4, 4.6, c(ink.line, 0.92, 0.2), 0.6);
      disc(g, dx, -4, 2, c(ink.cloth, 0.9, 0.6), 0.4);
      draw(g, `M${dx} -4l${Math.cos(since * 9 * on) * 3} ${Math.sin(since * 9 * on) * 3}`, 0.6);
    }
    lamp(g, 23.4, -9, 1.2, ink.lamp, 1, 5);
  });
  const mill = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    form(g, "M-8 0L-5-23L5-23L8 0Z", wall, 0.6);
    form(g, "M-6.4-23C-6-29 6-29 6.4-23Z", c(ink.red, 0.88, 0.7), 0.6);
    windows(g, -1.8, -18, 3.6, 4.4, 3);
    form(g, "M-2.4 0L-2.4-6C-2-8.6 2-8.6 2.4-6L2.4 0Z", c(ink.rust, 0.86, 0.6), 0.5);
    at(g, 0, -24, 1, () => {
      for (let k = 0; k < 4; k++) at(g, 0, 0, 1, () => {
        draw(g, "M0 0L0-18", 1, c(ink.rust, 0.9, 0.7));
        form(g, "M.4-4L5-4L5-18L.4-18Z", c(ink.cloth, 0.97, 0.82), 0.45);
        draw(g, "M.4-8.6L5-8.6M.4-13.4L5-13.4", 0.35);
      }, (k * TAU) / 4);
      disc(g, 0, 0, 1.5, c(ink.line, 0.9, 0.4), 0.3);
    }, 0.4 + since * 0.9 * on);
    plateGrass(g, 0);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // Straw, rolled up for the winter.
      for (const [x, r] of [[-17, 3.4], [-6, 3.4], [14, 3.4]]) {
        plate(g, x - 1, -r * 2, 7, r * 2, 1.4, c(ink.sand, 0.9, 0.62), 0.45);
        disc(g, x, -r, r * 0.8, c(ink.sand, 0.97, 0.78), 0.45, r);
        draw(g, `M${x} ${-r}m-1.6 0a1.6 2 0 1 1 1.6 2`, 0.4);
      }
      draw(g, "M4 0L5-1.6M23.6 0L24.4-1.8M-24 0L-25-1.6", 0.5, c(ink.sand, 0.95, 0.76));
    },
    (g) => {
      // A tortoise, which gets there too.
      draw(g, "M-6-.8L-6 0M4-.8L4 0", 2, leaf);
      form(g, "M-9-1C-8-7.4 6-7.4 7-1Z", c(ink.green, 0.8, 0.6), 0.5);
      draw(g, "M-4-5.8L-2.6-1M2-5.8L.6-1", 0.4);
      form(g, "M7-2.4C8-5 12-4.6 12-2.4C12-1 8-.8 7-1.4Z", c(ink.green, 0.6, 0.5), 0.45);
      plateGrass(g, 18);
      plateGrass(g, -19);
    },
    (g) => {
      for (const [x, s] of [[-17, 1], [-4, 0.7], [9, 1.1], [20, 0.8]]) (disc(g, x, -2.6 * s, 3 * s, c(ink.green, 0.74, 0.5), 0.45, 2.7 * s), draw(g, `M${x - 1.4 * s} ${-4.6 * s}L${x - 1.8 * s}-.6M${x + 1.4 * s} ${-4.6 * s}L${x + 1.8 * s}-.6`, 0.35), disc(g, x, -5.6 * s, 0.9 * s, c(ink.red, 0.9, 0.8), 0));
    },
  ];
  return {
    beside,
    onPage: {
      things: [camper, signpost, mill],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // A tent with somebody still reading in it.
          if (!light) glow(g, 0, -4, 13, ink.lamp, 0.4);
          form(g, "M-10 0L-1-12.6L9.4 0Z", light ? c(ink.sign, 0.92) : shine(ink.lamp, 0.86), 0.55);
          form(g, "M-3.4 0L-1-12.6L2.4 0Z", c(ink.rust, 0.86, 0.5), 0.45);
          draw(g, "M-1-12.6L-2-14.4M-1-12.6L.4-14.2", 0.6);
        } else {
          // Every town has a hen that goes where it likes.
          draw(g, "M-1-3L-1.6 0L-3 0M1.6-3L1.4 0L0 0", 0.8, c(ink.sign, 0.95, 0.8));
          form(g, "M-8.6-10.6C-7-6.6-4-7.6-1.4-7.4C1.4-7.4 1.6-11.4 3.6-12.4C6-13.4 7.6-11 6.8-8.8C6.4-4.6 3.6-2.4 0-2.4C-5-2.4-8.6-5.4-8.6-10.6Z", c(ink.cloth, 0.98, 0.84), 0.55);
          draw(g, "M-5-5.8C-3-4-.6-4.4.6-6", 0.6);
          form(g, "M3.4-12.4C2.8-14.6 4.6-14.8 4.8-13.6C5.4-15 7-14.2 6.4-12Z", c(ink.red, 0.94, 0.84), 0.35);
          form(g, "M6.9-10.8L9.4-9.8L6.9-9Z", c(ink.sign, 0.96, 0.88), 0.35);
          disc(g, 5.2, -10.6, 0.6, c(ink.line, 0.96, 0.1), 0);
        }
      }),
      // A balloon that is in no hurry.
      drifts: (i, size) => ({
        half: 9,
        sway: 6,
        draw: (g) => at(g, 0, 0, 0.9 + size * 0.24, () => {
          form(g, "M0-15C8-15 9.4-6 5-1L2 3L-2 3L-5-1C-9.4-6-8-15 0-15Z", c(i % 2 ? ink.red : ink.cyan, 0.88, 0.7), 0.5);
          form(g, "M0-15C3-13 3.4-5 1.4 3L-1.4 3C-3.4-5-3-13 0-15Z", c(ink.cloth, 0.97, 0.84), 0.4);
          draw(g, "M-2 3L-1.6 7M2 3L1.6 7", 0.4);
          plate(g, -2.4, 7, 4.8, 3.6, 0.7, c(ink.rust, 0.86, 0.66), 0.4);
        }),
      }),
    },
  };
}
