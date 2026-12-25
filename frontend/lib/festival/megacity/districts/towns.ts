import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import { lens } from "../lens";
import type { Town } from "../town";
import { settlements } from "./settlements";
import type { District } from "./district";

/** The road out of the city, from a bridge 13 metres over it. */
const see = lens({ x: 92, y: -52, focus: 200, high: 13 });
/** Half as wide as the road is, in metres. */
const HALF = 17;
const GANTRY = 74;
/** How high the lamps are along it. */
const LAMP = 24;

/** Topics: the road out of the city, and the towns along it. No two of them are alike, and the board over the road says which way each is. */
export function townsDistrict(town: Town): District {
  const { light, ink, pick, c, box, shine, people, pens, tone, afar, cat } = town;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const { somebody } = people;
  const { windows, terraces, village, sails, farMill, caravans, domes, dam } = settlements(town);
  const wall = c(ink.cloth, 0.95, 0.52);
  const leaf = c(ink.green, 0.62, 0.36);
  /** Where the hills behind the land end at the top. */
  const HILLS = [{ high: 15, k: 0.4, step: 0.013 }, { high: 9, k: 0.62, step: 0.021 }] as const;
  const crest = (i: number, x: number) => {
    const { high, k, step } = HILLS[i];
    return -48 - high * smooth(Math.abs(x - 92) / 120) * (0.55 + 0.45 * Math.sin(x * step + k * 9)) + (0.62 - k) * -8;
  };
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
    afar.thread(g, 122, -47, 0.8, 0.5);
    afar.haze(g, from, RIGHT, -66, -47, pick(0.8, 0.5));
    for (const [i, { k }] of HILLS.entries()) {
      g.fillStyle = tone(pick(k, k * 0.6), pick(ink.sand, [92, 78, 84]));
      g.beginPath();
      g.moveTo(from, 0);
      for (let x = Math.floor(from / 6) * 6; x <= RIGHT; x += 6) g.lineTo(x, crest(i, x));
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
  /** The water between the towns. After dark every light on its shore is in it once more, in pieces. */
  const LAKE = "M-452-18C-400-27-291-28.6-161-30C-110-31-60-31-20-31.6L46-31C40-27 26-24 4-22C-14-20-22-15-34-12.4C-80-8.4-120-7.6-171-7.6C-230-7-330-8-400-12C-424-13-440-15-452-18Z";
  const lake = (g: Pen, from: number) => {
    form(g, LAKE, light ? "rgb(150,196,214)" : "rgb(16,32,50)", 0);
    pens.inside(g, LAKE, () => {
      const G = g.createLinearGradient(0, -31, 0, -7);
      G.addColorStop(0, shine(pick([226, 238, 240], [96, 74, 88]), pick(0.75, 0.55)));
      G.addColorStop(1, shine(pick([96, 156, 184], [6, 14, 26]), pick(0.4, 0.5)));
      g.fillStyle = G;
      g.fillRect(from, -34, RIGHT - from, 30);
      const q = seeded(23);
      for (let i = 0; i < 150; i++) {
        const [x, y, wide] = [-452 + q() * 500, -30 + q() * 22, 3 + q() * 9];
        if (x + wide > from) box(g, x, y, wide, 0.4, shine(pick([255, 255, 255], [150, 176, 206]), pick(0.42, 0.13)));
      }
      const shines = (x: number, wide: number, y: number, deep: number, count: number, colour: Rgb, k: number) => {
        for (let i = 0; i < count; i++) {
          const down = q();
          const w = 0.8 + q() * 2.6;
          box(g, x + (q() - 0.5) * wide * (1 - down * 0.45) - w / 2, y + down * deep, w, 0.55, shine(colour, k * (1 - down * 0.8)));
        }
      };
      shines(-62, 104, -22, 13, 150, pick(ink.cloth, ink.lamp), pick(0.72, 0.8));
      if (!light) for (const dx of [-51, -45, -28, -6, 0, 36, 42]) shines(-178 + dx + 4, 3, -29, 13, 12, ink.lamp, 0.8);
      shines(-162, 18, -29, 15, 34, pick([236, 168, 200], [255, 112, 176]), pick(0.5, 0.75));
      if (!light) shines(-330, 60, -26, 13, 60, [190, 220, 255], 0.7);
    });
    draw(g, "M-452-18C-440-15-424-13-400-12C-330-8-230-7-171-7.6C-120-7.6-80-8.4-34-12.4C-22-15-14-20 4-22C26-24 40-27 46-31", 0.6, shine(pick([255, 250, 236], [122, 140, 160]), pick(0.9, 0.4)));
  };
  /** The only way to the town on the hill when the water is high. */
  const causeway = (g: Pen) => {
    form(g, "M-14-24.6L50-29.4L50-27.6L-14-21Z", c(ink.cloth, 0.92, 0.5), 0.3);
    form(g, "M-14-21L50-27.6L50-26.8L-14-19.4Z", c(ink.steel, 0.6, 0.3), 0);
    for (let i = 0; i < 6; i++) {
      const [x, h] = [-9 + i * 10.4, 5.4 - i * 0.5];
      const y = -24.6 - (x + 14) * 0.075;
      box(g, x - 0.2, y - h, 0.4, h, c(ink.line, 0.7, 0.4));
      lamp(g, x, y - h, 0.6, ink.lamp, light ? 0 : 1, 6);
    }
  };
  /** A place to stop beside the road, where two people cannot agree on the way. */
  const layby = (g: Pen) => {
    form(g, "M-186 3L-170-9.6L-92-9.6L-76 3Z", c(ink.steel, 0.62, 0.2), 0);
    draw(g, "M-170-9.4L-92-9.4", 1, c(ink.cloth, 0.9, 0.42));
    draw(g, "M-178-1L-160-1M-150-1L-132-1M-122-1L-104-1", 0.7, c(ink.cloth, 0.9, 0.3));
    const steel = c(ink.steel, 0.92, 0.5);
    draw(g, "M-170-14.4L-92-14.4M-170-12.2L-92-12.2", 0.7, steel);
    for (let x = -170; x <= -92; x += 13) box(g, x - 0.5, -15, 1, 5.6, steel);
    // A scooter with a sidecar, packed for longer than a day.
    at(g, -114, -2.6, 0.92, () => {
      if (!light) {
        const beam = g.createLinearGradient(11, 0, 58, 0);
        beam.addColorStop(0, shine([255, 240, 206], 0.5));
        beam.addColorStop(1, shine([255, 240, 206], 0));
        form(g, "M11-10.6L58-15L58 0L11-8Z", beam, 0);
      }
      for (const x of [-9, 9]) (disc(g, x, -2.8, 2.8, c(ink.line, 0.94, 0.16), 0.5), disc(g, x, -2.8, 1.1, c(ink.cloth, 0.9, 0.6), 0));
      draw(g, "M9-2.8L6.6-13.4L4-14.6", 1.3, c(ink.steel, 0.9, 0.6));
      form(g, "M-13-4.6C-13.4-9.4-9-10.6-3.6-9.8L-2-5L4-4.6L7.4-11L9-10.4L6-2.6L-6-2.6C-7-5-11-5.6-13-4.6Z", c(ink.cyan, 0.86, 0.6), 0.45);
      form(g, "M-11.4-10.4L-3-10.2L-3.4-11.8L-10.6-12Z", c(ink.line, 0.9, 0.2), 0.3);
      box(g, -13.4, -17, 7, 5.2, c(ink.rust, 0.9, 0.62));
      box(g, -12.8, -19.8, 5.4, 2.8, c(ink.green, 0.8, 0.5));
      draw(g, "M-10-19.8L-10-11.8", 0.4);
      lamp(g, 9.4, -10, 1, [255, 240, 206], 1, 8);
      // Somebody small sits in the sidecar and has no opinion.
      form(g, "M-5.6-9.6C-6-14.6-2.6-15.4-1.4-14.4C.4-14.6 2.4-13.8 3.4-12.6C2.6-11.4 1-11.4.4-11L1-7Z", c([176, 128, 88], 0.95, 0.76), 0.4);
      form(g, "M-4-14.2C-6-14-6.2-10.8-5-10C-3.6-10.4-3-12.6-3-14Z", c([112, 76, 54], 0.95, 0.6), 0.35);
      draw(g, "M-2.4-13.4L.8-13.2", 1.1, c(ink.line, 0.9, 0.3));
      disc(g, 3, -12.6, 0.6, c(ink.line, 0.95, 0.1), 0);
      form(g, "M-9-8C-9-2.4-4-1.4 3-1.6C7.4-2 9-4.4 8.4-8Z", c(ink.cloth, 0.96, 0.7), 0.5);
      draw(g, "M-8.6-5.6L8.2-5.6", 0.8, `rgb(${ink.red})`);
      disc(g, -0.6, -1.6, 2.4, c(ink.line, 0.94, 0.16), 0.5);
      disc(g, -0.6, -1.6, 0.9, c(ink.cloth, 0.9, 0.6), 0);
    });
    // One says it is this way, and the other one that way.
    const says = (x: number, way: 1 | -1, coat: Rgb) => people.limb(g, `M${x} ${-13.4}L${x + way * 3.4} ${-14.8}L${x + way * 7} ${-16}`, 1.15, c(coat, 0.9, 0.78));
    says(-146, -1, ink.sign);
    people.traveller(g, -146, -2, 16, { near: 1.02, step: 0.12 }, [-13, 1]);
    says(-131.6, 1, ink.red);
    somebody(g, -131.6, -2, -15.4, { coat: ink.red, hair: [120, 74, 44], hat: "helmet" }, { near: 1.02, step: 0.12 });
    form(g, "M-142.6-12.4L-139-13.2L-135.6-12.2L-135-6.8L-138.6-7.8L-142.2-7Z", light ? "rgb(252,246,226)" : "rgb(224,214,186)", 0.4);
    draw(g, "M-139-13L-138.6-8M-141.6-10.6L-139.6-9L-137.8-10.6L-136-9", 0.4, c(ink.red, 0.8, 0.8));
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

  const beside: District["beside"] = {
    view: (g, from) => {
      land(g, from);
      lake(g, from);
      const PLACES = [[terraces, -62, -26, 0.86], [domes, 196, -30, 0.66], [village, -178, -34, 1], [dam, -330, -34, 1], [domes, -470, -28, 1], [caravans, -560, -12, 1.3], [terraces, -680, -24, 1], [village, -810, -30, 1.1]] as const;
      for (const [place, x, y, s] of PLACES) if (x > from) place(g, x, y, s);
      causeway(g);
      caravans(g, -7, -5, 0.8);
      road(g);
      // It has walked out of the city to see what is there.
      cat.behind(g, 25, -50, 0.56);
      gantry(g);
      layby(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const blink = smooth(Math.sin(turn * TAU * 24) * 3 + 0.5);
      for (let i = 0; i < 38; i++) {
        const x = -128 - i * 17 - (i % 3) * 3;
        const isFar = i % 2;
        if (x > from && Math.abs(x + 62) > 60) farMill(g, x, crest(isFar ? 0 : 1, x) + 1, isFar ? 8 - (i % 3) : 13 - (i % 4), turn, blink, isFar ? 0.5 : 0.74);
      }
      if (from < -178) sails(g, -178, -34, 1, turn, blink);
      if (from < -810) sails(g, -810, -30, 1.1, turn, blink);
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
    for (const [i, [y, w, way, tint, says]] of ([[-38, 25, 1, ink.sign, "localhost"], [-28, 22, -1, ink.cyan, "home"], [-18, 24, 1, ink.red, "sea"]] as const).entries()) at(g, 0, y + 4, way, () => {
      form(g, `M-5-3.8L${w - 4}-3.8L${w} 0L${w - 4} 3.8L-5 3.8Z`, c(tint, 0.92, 0.76), 0.5);
      g.scale(way, 1);
      label(g, says, way * (w / 2 - 2.6), 0, says.length > 6 ? 4.6 : 5.2, light && tint !== ink.sign ? "#fff" : "#1c2233", "800 {} ui-sans-serif, system-ui, sans-serif");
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
