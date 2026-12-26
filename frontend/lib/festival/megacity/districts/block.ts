import { TAU, glow, seeded, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

const STOREY = 12.8;
const BAY = 19;
/** The court in the middle of the block: its sides, and the point everything in it runs towards. */
const COURT = { left: -52, right: 122, x: 40, y: -58, end: 0.17 };
const LIFT = 134;

/** Where three storeys were left out, so the wind can go through and people have a garden: between two pillars, over the shops. */
const GARDEN = { left: -226.6, right: -172, top: -4 * STOREY, floor: -STOREY };

/** Articles: inside the living block. Thousands live here one over the other, round a court that is so deep that its other end is lost in light. */
export function blockDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, homes, people, signs, pens } = town;
  const { isLit } = look;
  const { home, person, washing, plant } = homes;
  const { somebody } = people;
  const { form, draw, disc, plate, at, lamp } = pens;
  const concrete = c(ink.steel, 0.9, 0.3);
  const bright = c(pick(ink.cloth, ink.steel), 0.95, 0.46);
  const dark = c(ink.line, 0.66, 0.1);
  const COATS: readonly Rgb[] = [ink.sign, ink.red, ink.cloth, ink.cyan, ink.violet, ink.rust];
  const quad = (g: Pen, colour: string, ...corners: (readonly [number, number])[]) => {
    g.fillStyle = colour;
    g.beginPath();
    for (const [x, y] of corners) g.lineTo(x, y);
    g.fill();
  };

  /** Homes over each other on the block's face. Every fourth storey is a street with shops. */
  const face = (g: Pen, from: number, to: number) => {
    box(g, from, -HIGH, to - from, HIGH, concrete);
    for (let row = 0; row * STOREY < HIGH; row++) {
      const y = -(row + 1) * STOREY;
      const first = Math.floor(from / BAY);
      if (row % 4 === 0) {
        box(g, from, y + 1.4, to - from, STOREY - 2.4, light ? "rgba(255,232,176,.95)" : "rgba(255,186,106,.34)");
        for (let i = first; i * BAY < to; i++) {
          const q = seeded(i * 31 + row * 7 + 900);
          const x = i * BAY;
          if (x < from) continue;
          const tint = COATS[Math.floor(q() * COATS.length)];
          box(g, x + 1, y + 2.4, 9 + q() * 5, 6.6, shine(tint, light ? 0.75 : 0.3 + q() * 0.5));
          box(g, x + 1, y + 1.4, 12, 1.6, c(tint, 0.95, 0.8));
          if (q() < 0.6) person(g, x + 15, y + STOREY - 1.2, 8, COATS[Math.floor(q() * COATS.length)]);
        }
        box(g, from, y + STOREY - 4.6, to - from, 0.6, dark);
        continue;
      }
      for (let i = first; i * BAY < to; i++) {
        const x = i * BAY;
        if (x < from) continue;
        const q = seeded(i * 53 + row * 17 + 7);
        home(g, { x: x + 1, y: y + 1.6, w: BAY - 2.4, h: STOREY - 2.2, seed: Math.floor(q() * 99999), isIn: q() < 0.46 && isLit(i * 3 + row), isOut: q() < 0.24 });
      }
    }
    for (let i = Math.ceil(from / BAY / 3); i * BAY * 3 < to; i++) {
      box(g, i * BAY * 3 - 1.4, -HIGH, 2.4, HIGH, bright);
      box(g, i * BAY * 3 + 1, -HIGH, 0.8, HIGH, dark);
    }
  };

  /** A point of the court `k` of the way out from its far end. */
  const into = (x: number, y: number, k: number) => [COURT.x + (x - COURT.x) * k, COURT.y + (y - COURT.y) * k] as const;
  const court = (g: Pen) => {
    const { left, right, end } = COURT;
    g.save();
    g.beginPath();
    g.rect(left, -HIGH, right - left, HIGH);
    g.clip();
    box(g, left, -HIGH, right - left, HIGH, c(ink.steel, 0.7, 0.16));
    const q = seeded(77);
    const [LOW, TOP] = [-15, 31];
    // The far end, bright with everybody's lamps.
    const [x1, y1] = into(left, -TOP * STOREY, end);
    const [x2, y2] = into(right, -LOW * STOREY, end);
    for (const side of [left, right])
      for (let row = LOW; row < TOP; row++) {
        const [top, foot] = [-(row + 1) * STOREY, -row * STOREY];
        const steps = 11;
        const deep = (i: number) => end * (1 / end) ** (i / steps);
        for (let i = 0; i < steps; i++) {
          const [k1, k2] = [deep(i), deep(i + 0.86)];
          if (into(side, foot, k1)[1] < -HIGH || into(side, top, k1)[1] > 0) break;
          const isOn = q() < 0.5 && isLit(i * 7 + row + side);
          const tint = [ink.lamp, ink.lamp, [255, 176, 112], ink.cyan, ink.lamp][Math.floor(q() * 5)];
          quad(g, isOn ? shine(tint, light ? 0.9 : 0.3 + q() * 0.5) : pick("rgba(40,50,74,.3)", "rgba(3,6,12,.5)"), into(side, top + 3, k1), into(side, top + 3, k2), into(side, foot - 1.6, k2), into(side, foot - 1.6, k1));
        }
        quad(g, side < 0 ? c(ink.steel, 0.8, 0.5) : c(ink.steel, 0.95, 0.4), into(side, foot - 1.4, end), into(side, foot - 1.4, 1), into(side, foot + 0.6, 1), into(side, foot + 0.6, end));
        // The rail of each gallery, seen along its length.
        quad(g, pick("rgba(255,255,255,.4)", shine(ink.cyan, 0.13)), into(side, foot - 5.4, end), into(side, foot - 5.4, 1), into(side, foot - 4.8, 1), into(side, foot - 4.8, end));
      }
    slit(g, x1, x2, y1, y2);
    // Light from there falls on the ends of the galleries that are close to it.
    if (light) for (const y of [-96, -58, -26]) glow(g, COURT.x, y, 58, [250, 250, 248], 0.44);
    else for (const [y, k] of [[-58, 0.26], [-30, 0.4]] as const) glow(g, COURT.x, y, 54, ink.glare, k);
    g.restore();
  };
  /** Where the court ends one sees out: a strip of sky with two towers in it, and the street that goes on a long way below. */
  const slit = (g: Pen, x1: number, x2: number, y1: number, y2: number) => {
    const w = x2 - x1;
    const G = g.createLinearGradient(0, y1, 0, y2);
    for (const [at0, tint] of pick([[0, [150, 194, 230]], [0.6, [214, 230, 242]], [1, [255, 240, 208]]] as const, [[0, [20, 22, 44]], [0.55, [92, 52, 68]], [1, [232, 142, 84]]] as const)) G.addColorStop(at0, `rgb(${tint})`);
    g.save();
    g.beginPath();
    g.rect(x1, y1, w, y2 - y1);
    g.clip();
    g.fillStyle = G;
    g.fillRect(x1, y1, w, y2 - y1);
    const far = (x: number, wide: number, top: number, tint: Rgb) => {
      box(g, x, top, wide, y2 - top, `rgb(${tint})`);
      for (let y = top + 2; y < y2 - 7; y += 2) for (let u = 0.8; u < wide - 0.8; u += 1.6) if ((u * 7 + y * 3) % 5 < 2.4) box(g, x + u, y, 0.8, 0.9, light ? "rgba(255,255,255,.7)" : "rgba(255,214,150,.9)");
    };
    far(x1 + 1.6, 7, -78, pick([164, 188, 212], [66, 44, 66]));
    far(x1 + w * 0.5, 5.4, -62, pick([180, 202, 222], [92, 56, 70]));
    far(x1 + w * 0.76, 6, -98, pick([142, 168, 198], [48, 34, 56]));
    lamp(g, x1 + 5, -79, 0.8, ink.red, 1, 5);
    // The street, with its awnings, a tree and somebody's lights.
    const road = y2 - 5;
    box(g, x1, road, w, 5, light ? "rgb(214,214,214)" : "rgb(58,34,44)");
    for (const [i, tint] of [ink.red, ink.sign, ink.cyan, ink.cloth, ink.violet].entries()) box(g, x1 + 1 + i * (w / 5), road - 1.4, w / 5 - 1.6, 1.4, c(tint, 0.9, 0.8));
    disc(g, x1 + w * 0.6, road - 2.4, 2, c(ink.green, 0.9, 0.6), 0);
    for (let i = 0; i < 8; i++) box(g, x1 + 1.5 + i * (w / 8), road + 1.4 + (i % 3), 0.9, 0.9, i % 2 ? "rgb(255,226,160)" : light ? c(ink.steel, 0.9) : "rgb(255,120,90)");
    g.restore();
  };
  /** Bridges from one side to the other, the nearest last. */
  const BRIDGES = [{ row: 6, k: 0.34 }, { row: 3, k: 0.44 }, { row: 7, k: 0.6 }, { row: 2, k: 0.72 }, { row: 5, k: 0.92 }] as const;
  const bridge = (g: Pen, { row, k }: (typeof BRIDGES)[number]) => {
    const [x1, y] = into(COURT.left, -row * STOREY, k);
    const [x2] = into(COURT.right, -row * STOREY, k);
    box(g, x1, y - 0.4, x2 - x1, 2.4 * k + 0.6, c(ink.steel, 0.95, 0.46 - k * 0.16));
    box(g, x1, y + 2.4 * k, x2 - x1, 0.7, dark);
    box(g, x1, y - 5 * k, x2 - x1, 0.5, c(ink.line, 0.6, 0.5));
    for (let x = x1; x < x2; x += 3.4 * k) box(g, x, y - 5 * k, 0.4, 5 * k, c(ink.line, 0.5, 0.42));
  };
  /** The garden in the middle of the block, with the city behind it and the table the sign talks about. */
  const garden = (g: Pen) => {
    const { left, right, top, floor } = GARDEN;
    const [mid, w] = [(left + right) / 2, right - left];
    g.save();
    g.beginPath();
    g.rect(left, top, w, floor - top);
    g.clip();
    const G = g.createLinearGradient(0, top, 0, floor);
    for (const [at0, tint] of pick([[0, [170, 208, 236]], [1, [250, 240, 218]]] as const, [[0, [40, 30, 52]], [1, [206, 118, 78]]] as const)) G.addColorStop(at0, `rgb(${tint})`);
    g.fillStyle = G;
    g.fillRect(left, top, w, floor - top);
    for (const [x, wide, high, tint] of [[left + 9, 9, 24, pick([176, 198, 220], [104, 62, 72])], [left + 34, 11, 32, pick([164, 188, 212], [82, 50, 66])], [left + 21, 7, 15, pick([190, 208, 226], [128, 74, 76])]] as const) {
      box(g, x, floor - high, wide, high, `rgb(${tint})`);
      for (let y = floor - high + 1.6; y < floor - 3; y += 2.2) for (let u = 1; u < wide - 1; u += 1.8) if ((u * 5 + y * 3 + 400) % 5 < 2.6) box(g, x + u, y, 0.9, 1, light ? "rgba(255,255,255,.75)" : "rgba(255,220,156,.9)");
    }
    // How thick the block is: its sides, and the floor of the homes above.
    const inside = c(ink.steel, 0.86, 0.36);
    quad(g, inside, [left, top], [left + 5, top + 4], [left + 5, floor - 2.4], [left, floor]);
    quad(g, c(ink.steel, 0.98, 0.28), [right, top], [right - 5, top + 4], [right - 5, floor - 2.4], [right, floor]);
    quad(g, c(ink.steel, 0.98, 0.2), [left, top], [right, top], [right - 5, top + 4], [left + 5, top + 4]);
    quad(g, c(pick([150, 190, 140], [62, 96, 72]), 0.95, 0.8), [left, floor], [left + 5, floor - 2.4], [right - 5, floor - 2.4], [right, floor]);
    g.restore();
    draw(g, `M${left + 5} ${floor - 7.4}L${right - 5} ${floor - 7.4}` + Array.from({ length: 16 }, (_, i) => `M${left + 5 + i * 3} ${floor - 7.4}l0 5`).join(""), 0.35, c(ink.line, 0.6, 0.5));
    const leaf = c(ink.green, 0.78, 0.6);
    for (const [x, s] of [[left + 9, 1], [right - 8, 1.2]]) {
      box(g, x - 3 * s, floor - 3.4 * s, 6 * s, 3.4 * s, c(ink.rust, 0.86, 0.6));
      draw(g, `M${x} ${floor - 3 * s}L${x} ${floor - 9 * s}`, 0.9 * s, c(ink.rust, 0.7, 0.46));
      for (const [dx, dy, r] of [[-2.4, -9.6, 2.7], [2.2, -10.4, 2.9], [0, -13, 3]]) disc(g, x + dx * s, floor + dy * s, r * s, leaf, 0);
    }
    // The table, and the two who have been at it since yesterday.
    draw(g, `M${mid - 7} ${floor - 0.4}L${mid - 6} ${floor - 5.4}M${mid + 7} ${floor - 0.4}L${mid + 6} ${floor - 5.4}`, 0.7);
    plate(g, mid - 9.6, floor - 6.6, 19.2, 1.4, 0.3, light ? c([42, 104, 168], 0.95) : "rgb(58,120,186)", 0.35);
    box(g, mid - 9.6, floor - 6.6, 19.2, 0.4, "rgba(255,255,255,.9)");
    draw(g, `M${mid} ${floor - 9}L${mid} ${floor - 6.4}`, 0.5, "rgba(255,255,255,.95)");
    somebody(g, mid - 14.4, floor - 0.2, 12.4, { coat: ink.red, legs: ink.steel, hat: "cap" }, { near: 0.9, step: 0.7, lean: 0.03 });
    somebody(g, mid + 14.4, floor - 0.2, -12.4, { coat: ink.cyan, legs: ink.steel, hat: "bun" }, { near: 1.05, step: 0.6, lean: 0.03 });
    for (const [x, tint] of [[mid - 8.6, ink.red], [mid + 8.8, ink.line]] as const) disc(g, x, floor - 7.9, 1, c(tint, 0.9, 0.8), 0.25, 1.4);
    draw(g, `M${left + 2} ${top + 5}Q${mid} ${top + 13} ${right - 2} ${top + 5}`, 0.4, c(ink.line, 0.8, 0.5));
    for (let i = 1; i < 10; i++) {
      const u = i / 10;
      lamp(g, left + 2 + (w - 4) * u, top + 5.8 + 4 * 4 * u * (1 - u) * 1, 0.9, i % 3 ? ink.lamp : [255, 150, 120], light ? 0 : 1, 6);
    }
  };
  const lift = (g: Pen, x: number) => {
    box(g, x - 7, -HIGH, 14, HIGH, c(ink.steel, 0.7, 0.14));
    for (const side of [-7, 6]) box(g, x + side, -HIGH, 1.2, HIGH, bright);
    for (let y = 0; y > -HIGH; y -= STOREY) draw(g, `M${x - 6} ${y}L${x + 6} ${y - STOREY}M${x + 6} ${y}L${x - 6} ${y - STOREY}`, 0.35, c(ink.line, 0.4, 0.3));
  };
  const cabin = (g: Pen, x: number, y: number) => {
    if (!light) glow(g, x, y - 5, 16, ink.lamp, 0.6);
    draw(g, `M${x} ${y - 11}L${x}-${HIGH}`, 0.5);
    plate(g, x - 5.2, y - 11, 10.4, 11, 1.2, light ? "#fff0c8" : "#ffd894", 0.5);
    people.traveller(g, x - 2.4, y - 0.4, 8.2, { near: 0.1 }, [9, 0]);
    person(g, x + 3.2, y - 0.4, 7, ink.cyan);
    box(g, x - 5.2, y - 3.6, 10.4, 0.6, c(ink.sign, 0.95, 0.9));
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      face(g, from, COURT.left);
      face(g, COURT.right, RIGHT);
      if (from < GARDEN.left) garden(g);
      court(g);
      for (const one of BRIDGES) bridge(g, one);
      // What people have hung across the court, over one another.
      for (const [row, k, seed] of [[8.55, 0.5, 5], [9.2, 0.74, 9], [4.5, 0.62, 3]] as const) {
        const [x1, y] = into(COURT.left, -row * STOREY, k);
        const [x2] = into(COURT.right, -row * STOREY, k);
        washing(g, x1, y, x2 - x1, 7 + k * 3, seeded(seed));
      }
      lift(g, LIFT);
      signs.upright(g, { x: COURT.left - 7, y: -112, says: "0x2A", size: 9.4, ink: ink.sign, isOn: true });
      signs.along(g, { x: -199.4, y: -57.6, says: "24/7 PING PONG", size: 6.4, ink: ink.cyan, isOn: true });
      signs.along(g, { x: 186, y: -95.4, says: "ROOMS", size: 6, ink: ink.red, isOn: true });
      box(g, from, -1.4, RIGHT - from, 1.6, dark);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const level = Math.round(HIGH / STOREY) - 2;
      // It stops at every third floor, as lifts do.
      const ride = (u: number) => {
        const way = (1 - Math.cos(((u % 1) + 1) % 1 * TAU)) / 2;
        const stop = way * (level / 2);
        const whole = Math.floor(stop);
        const part = Math.min(1, Math.max(0, (stop - whole - 0.3) / 0.7));
        return -(whole + part * part * (3 - 2 * part)) * 2 * STOREY - 1.4;
      };
      cabin(g, LIFT, ride(turn * 2));
      for (const [i, { row, k }] of BRIDGES.entries()) {
        const u = (turn * (1 + (i % 2)) + i * 0.37) % 1;
        const [x1, y] = into(COURT.left, -row * STOREY, k);
        const [x2] = into(COURT.right, -row * STOREY, k);
        for (const [n, offset] of [0, 0.42].entries()) {
          const v = (u + offset) % 1;
          person(g, i % 2 ? x1 + (x2 - x1) * v : x2 - (x2 - x1) * v, y - 0.2, 9.4 * k, COATS[(i * 2 + n) % COATS.length]);
        }
      }
      if (from < GARDEN.left) {
        // To and fro over the net, with one bounce on the other half.
        const [hit, p] = [Math.floor(t * 1.5), (t * 1.5) % 1];
        const way = hit % 2 ? -1 : 1;
        const high = p < 0.72 ? 1.8 * (1 - p / 0.72) + 15 * (p / 0.72) * (1 - p / 0.72) : 1.9 * Math.sin(((p - 0.72) / 0.28) * 1.4);
        disc(g, (GARDEN.left + GARDEN.right) / 2 + way * (p * 17 - 8.5), GARDEN.floor - 7.2 - high, 0.75, light ? "rgb(255,120,40)" : "rgb(255,246,226)", 0);
      }
      // A parcel on its way to somebody's window.
      const u = (turn * 3 + 0.2) % 1;
      const [x, y] = [from < -300 ? -60 - u * 260 : 120 - u * 160, -88 + Math.sin(u * TAU) * 6];
      parcel(g, x, y, 1);
      // The lantern finds its way up the court.
      const paper = town.afar.adrift(turn, 0.42, [24, -8], [52, -118]);
      g.globalAlpha = paper.seen;
      town.afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };
  /** One fish, and its whole world. */
  const fishbowl = (g: Pen) => {
    form(g, "M-4-13.6C-10.4-11-10-1.4-5 0L5 0C10-1.4 10.4-11 4-13.6Z", light ? "rgba(190,226,238,.5)" : shine(ink.cyan, 0.16), 0.55);
    form(g, "M-7.8-9.4L7.8-9.4C9-5 7.6-.8 5-.3L-5-.3C-7.6-.8-9-5-7.8-9.4Z", light ? "rgba(96,184,210,.55)" : shine(ink.cyan, 0.34), 0);
    form(g, "M4.4-5.4C2.4-8.4-2-8-3.4-5.4C-2-2.8 2.4-2.4 4.4-5.4Z", c([240, 130, 60], 0.96, 0.92), 0.4);
    form(g, "M-3-5.4L-6-7.6L-6-3.2Z", c([240, 130, 60], 0.96, 0.92), 0.4);
    disc(g, 2.4, -6, 0.5, c(ink.line, 0.96, 0.1), 0);
    draw(g, "M-5-13.7L5-13.7", 1);
  };
  /** A small machine that carries a box. */
  const parcel = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    draw(g, "M-6-2.4L6-2.4", 0.9);
    draw(g, "M-8.4-3.4L-3.6-3.4M3.6-3.4L8.4-3.4", 0.7, c(ink.line, 0.4, 0.5));
    plate(g, -3, -3.4, 6, 2.6, 1, c(ink.cloth, 0.95, 0.7), 0.4);
    plate(g, -2.6, -0.4, 5.2, 4.4, 0.4, c(ink.rust, 0.7, 0.7), 0.4);
    lamp(g, 0, -2, 0.7, ink.red, 1, 5);
  });

  // ── On the cards of Articles: what people keep on a balcony ──
  const balcony = (g: Pen, x: number, on: number, since: number) => {
    // A neighbour who waters what grows there, and waves to whoever comes.
    plate(g, x - 24, -3, 48, 3, 0.6, concrete, 0.5);
    somebody(g, x - 4, -3, 28, { coat: ink.sign, legs: ink.steel, hat: "bun" }, { near: 0.9 + on * (0.9 + Math.sin(since * 9) * 0.12), far: 0.2 });
    for (const [dx, seed, s] of [[13, 4, 15], [20, 9, 11], [-18, 6, 12]]) plant(g, x + dx, -3, s, seeded(seed));
    for (let u = -24; u <= 24; u += 4) draw(g, `M${x + u}-3L${x + u}-14`, 0.6);
    draw(g, `M${x - 24.6}-14L${x + 24.6}-14`, 1.4, c(ink.line, 0.8, 0.6));
  };
  const coolers = (g: Pen, x: number, on: number, since: number) => {
    for (const [dx, y, s] of [[-14, 0, 15], [5, 0, 13], [-7, -15.4, 12]]) {
      plate(g, x + dx, y - s, s * 1.42, s, 1.2, c(ink.cloth, 0.95, 0.5), 0.6);
      disc(g, x + dx + s * 0.52, y - s * 0.5, s * 0.36, c(ink.line, 0.5, 0.2), 0.5);
      const turn = since * 7 * on + dx;
      for (let i = 0; i < 3; i++) draw(g, `M${x + dx + s * 0.52} ${y - s * 0.5}l${Math.cos(turn + i * 2.09) * s * 0.28} ${Math.sin(turn + i * 2.09) * s * 0.28}`, 1.3, c(ink.cloth, 0.9, 0.62));
      for (let v = 0.24; v < 0.9; v += 0.2) draw(g, `M${x + dx + s} ${y - s * v}l${s * 0.3} 0`, 0.5);
    }
    // Somebody's cat has found the warm one.
    at(g, x + 13, -13, 1, () => {
      form(g, "M-7 0C-8-4-4-6.4 0-6C4-6.4 7-4 7 0Z", c([232, 150, 80], 0.9), 0.5);
      form(g, "M4-4.4L4.4-8.4L6.4-6.4L9-6.6L10.8-8.8L11.2-4.4C11.2-1.8 4-1.6 4-4.4Z", c([232, 150, 80], 0.9), 0.5);
      draw(g, on > 0.4 ? "M6.2-4.4l.1.1M9-4.4l.1.1" : "M5.6-4.4Q6.2-4 6.8-4.4M8.4-4.4Q9-4 9.6-4.4", on > 0.4 ? 1.1 : 0.5);
    });
  };
  const line = (g: Pen, x: number, on: number, since: number) => {
    // Washing on a line between two poles, in the draught of the court.
    for (const side of [-23, 23]) draw(g, `M${x + side} 0L${x + side}-34`, 1.5, c(ink.steel, 0.95, 0.6));
    draw(g, `M${x - 23}-32Q${x}-28 ${x + 23}-32`, 0.6);
    const sway = Math.sin(since * 5) * on;
    const cloth = (dx: number, d: string, colour: Rgb) => at(g, x + dx, -30, 1, () => form(g, d, c(colour, 0.92, 0.78), 0.5), sway * 0.12);
    cloth(-13, "M-5.4.6L5.4.8L8 4.4L5 6.4L5 16L-5 16L-5 6.4L-8 4.4Z", ink.red);
    cloth(2, "M-3.6 1L3.6 1L4 17L.8 17L0 7L-.8 17L-4 17Z", ink.cyan);
    cloth(13.6, "M-4 .4L4 0L4 13L-4 13Z", ink.sign);
  };
  const lying: ((g: Pen) => void)[] = [
    // A string of lamps, laid along the edge.
    (g) => {
      draw(g, "M-26-1Q-13-4 0-1.4Q13 1 26-1.6", 0.6);
      for (const [i, x] of [-22, -12, -2, 9, 20].entries()) lamp(g, x, [-2.6, -3, -2.2, -1.6, -1.6][i], 1.5, i % 2 ? ink.sign : ink.lamp, 1, 7);
    },
    // Slippers somebody has left, and a ball of wool with its needles.
    (g) => {
      form(g, "M-15 0C-15.4-2.4-9-2.6-6-1.2C-4.6-.6-5 0-6 0Z", c(ink.violet, 0.9), 0.45);
      form(g, "M-1 0C-1.4-2.4 5-2.6 8-1.2C9.4-.6 9 0 8 0Z", c(ink.violet, 0.9), 0.45);
      draw(g, "M13.6-1L22.6-6.6M20.6-.8L12.8-6.4", 0.7, c(ink.rust, 0.95, 0.8));
      disc(g, 17, -3, 3.4, c(ink.red, 0.9, 0.74), 0.45, 3);
      draw(g, "M14.2-4C16-2.6 18-1.4 19-.6M15.2-5.4C17.4-4.2 19.2-2.8 20-1.8M20-.4C22-.8 23 .2 25.6-.4", 0.4);
    },
    // Two tins and a string: the neighbours' own network.
    (g) => {
      draw(g, "M-18-3.4C-10-.2 8 .2 18-3.4", 0.6);
      for (const side of [-1, 1]) at(g, side * 21.4, -3, side, () => {
        plate(g, -3.6, -3, 7.2, 6, 0.8, c(ink.steel, 0.92, 0.62), 0.45);
        box(g, -1.8, -3, 3.4, 6, c(side < 0 ? ink.red : ink.sign, 0.92, 0.78));
      });
    },
  ];
  return {
    beside,
    onPage: {
      things: [balcony, (g, x, on, since) => coolers(g, x, on, since), line],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => (i % 2 ? plant(g, 0, 0, 14, seeded(12)) : fishbowl(g))),
      // A sock the wind took off a line, with the peg still on it.
      drifts: (i, size) => ({
        half: 9,
        sway: 7,
        draw: (g, turn) => at(g, 0, 0, 0.9 + size * 0.24, () => {
          form(g, "M-3.4-7L2.6-7L2.6 1.6L7 4.4C8.4 6 7 7.8 5 7.4L-2.4 5.4C-3.4 5-3.6 4-3.4 3Z", c([ink.red, ink.cyan, ink.sign][i % 3], 0.92, 0.74), 0.5);
          for (const y of [-4.6, -1.4]) box(g, -3.2, y, 5.6, 1.4, c(ink.cloth, 0.97, 0.84));
          box(g, -1.2, -10, 1.6, 4.6, c(ink.rust, 0.95, 0.76));
        }, 0.2 + Math.sin(turn * TAU * 5 + i) * 0.4),
      }),
    },
  };
}
