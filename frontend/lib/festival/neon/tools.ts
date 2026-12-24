import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { at, fill, line } from "../pen";
import { passed, places, traveller } from "../strip";
import { THIN, gathers, isCorner, type WorldTools } from "../worldTools";
import type { city } from "./city";
import type { gear } from "./gear";
import type { Sign, Signs } from "./signs";

/** Seconds the light round the assistant's star takes. */
const ROUND = 1.8;
/** How long the street's front is lit from, in pixels, before a pool of a sign's light is gone. */
const POOL = 22;
/** How high the train runs over the street. */
const LINE = 30;
/** The line is only there where the city goes on for this much, and it ends behind the first house of a place. */
const LINE_FROM = 330;
const LINE_ENDS = 84;
/** Seconds in which everything beside a title is back where it was, how fast the train goes, and half its length. */
const PERIOD = 40;
const TRAIN = { speed: 30, half: 30 };
type HouseOnTheWay = { x: number; wide: number; size: number };
/** The two houses that stand before the line. */
const [MAST_HOUSE, DISH_HOUSE] = [{ x: -352, wide: 30, size: 0.95 }, { x: -608, wide: 24, size: 0.9 }];
/** Over how much sky a flying car comes and goes. */
const HAZE = 46;

/** Neon city on the pages beyond Home and on the site's own tools: one street of it, after the rain. */
export function neonTools(look: Look, { ink, tube, sign, letters }: Signs, things: ReturnType<typeof gear>, town: ReturnType<typeof city>): WorldTools {
  const { light, tone, ground } = look;
  const { steel, dark, plate, stroke, dot, steam, stall, machine, cooler, drone } = things;
  const night: Rgb = light ? [92, 94, 140] : ink.wall;

  /** Somebody under an umbrella, light enough at night to be seen against the page. */
  const walker = (g: Pen, x: number, y: number, colour: Rgb) => town.person(g, x, y, colour, light ? undefined : tone(0.5, ink.line));
  /** A sign with its middle at 0, `y`. */
  const says = (g: Pen, y: number, what: Omit<Sign, "x" | "y">, on = 1) => sign(g, { x: 0, y, ...what }, on);
  /** Houses side by side, `high` at the most, thinning out at both ends. */
  const row = (g: Pen, x: number, w: number, y: number, high: number, seed: number, face: number, isLit: boolean, rise: (u: number) => number = () => 1) => {
    const q = seeded(seed);
    for (let from = x + 4; from < x + w - 6; ) {
      const wide = 12 + q() * 18;
      const u = (from + wide / 2 - x) / w;
      const h = high * (0.45 + q() * 0.6) * rise(u) * smooth(u * 5) * smooth((1 - u) * 5);
      if (h > 4) {
        g.fillStyle = tone(face, ink.wall);
        g.fillRect(from, y - h, wide, h);
        if (isLit && h > 9) town.windows(g, from, y - h - 1, wide, h, Math.round(from) + seed, 0.8, light ? 0.4 : 0.34);
        if (q() < 0.3) g.fillRect(from + wide * 0.3, y - h - 4, 1, 4);
      }
      from += wide + (q() < 0.3 ? 3 + q() * 8 : 0);
    }
  };
  const street = (g: Pen, x: number, w: number, y: number, high: number, seed: number, rise?: (u: number) => number) => {
    row(g, x, w, y, high * 1.3, seed, light ? 0.1 : 0.09, false, rise);
    row(g, x, w, y, high * 0.8, seed + 5, light ? 0.19 : 0.16, true, rise);
    g.fillStyle = thinningOut(g, x, w, night, light ? 0.5 : 0.34, 0.1);
    g.fillRect(x, y - 1.6, w, 2.6);
    // What the wet street gives back.
    const q = seeded(seed + 3);
    for (let i = 0; i < w / 26; i++) {
      const at = x + w * (0.1 + q() * 0.78);
      g.fillStyle = `rgba(${[ink.pink, ink.cyan, ink.amber, ink.violet][i % 4]},${light ? 0.5 : 0.7})`;
      g.fillRect(at, y - 1, 4 + q() * 9, 0.9);
    }
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => street(g, x, w, y, high, 3);
  /** The rest of the city, and the line that runs through all of it. */
  const onward: WorldTools["onward"] = (g, x, w, high) => {
    street(g, x, w, 0, high * 2, 40, gathers(0.36, 0.13, 0.42));
    const runs = -LINE_ENDS - x;
    g.save();
    g.beginPath();
    g.rect(x, -LINE, runs, LINE);
    g.clip();
    g.fillStyle = thinningOut(g, x, runs * 2, night, light ? 0.6 : 0.5, 0.08);
    g.fillRect(x, -LINE, runs, 3);
    for (let post = x + 70; post < -LINE_ENDS; post += 96) {
      g.fillRect(post - 1.4, -LINE, 2.8, LINE);
      g.fillRect(post - 5, -LINE + 3, 10, 1.6);
    }
    g.fillStyle = thinningOut(g, x, runs * 2, ink.cyan, light ? 0.6 : 0.8, 0.08);
    g.fillRect(x, -LINE + 2, runs, 0.7);
    g.restore();
  };
  /** A house at the corner with a sign down its side. */
  const house = (g: Pen, wide: number, high: number, seed: number, face = light ? 0.3 : 0.22) => {
    g.fillStyle = tone(face, ink.wall);
    g.fillRect(-wide / 2, -high, wide, high);
    g.fillStyle = tone(face * (light ? 1.26 : 0.7), ink.wall);
    g.fillRect(wide * 0.24, -high, wide * 0.26, high);
    town.windows(g, -wide / 2, -high, wide * 0.72, high - 8, seed, 1, light ? 0.44 : 0.4);
    g.fillStyle = tone(face * 1.6, ink.wall);
    g.fillRect(-wide / 2 - 1.2, -high - 1, wide + 2.4, 2);
  };
  const corner = (g: Pen) => {
    house(g, 38, 82, 12);
    town.roof(g, -4, -83, 2, light ? 0.3 : 0.22);
    at(g, -22, 0, 0, 1, () => says(g, -52, { kind: "tall", says: "sudo", ink: "pink", size: 9.4 }));
    at(g, 2, 0, 0, 1, () => says(g, -11, { kind: "flat", says: "/bin", ink: "amber", size: 7 }));
  };
  const teaHouse = (g: Pen) => {
    stall(g, 0, 0, 1, 0, 0);
    for (const x of [-7, 6]) plate(g, x, -25, 1, 5, 0, tone(light ? 0.6 : 0.5, ink.wall), 0.3);
    at(g, 0, 0, 0, 1, () => says(g, -29.5, { kind: "flat", says: "418", ink: "amber", size: 7 }));
  };
  const archive = (g: Pen) => {
    house(g, 58, 62, 21);
    town.roof(g, 12, -63, 0, light ? 0.3 : 0.22);
    says(g, -52, { kind: "flat", says: "tar.gz", ink: "cyan", size: 9 });
    at(g, -8, 0, 0, 1, () => says(g, -10, { kind: "flat", says: "/var", ink: "amber", size: 7 }));
  };
  const nightJobs = (g: Pen) => {
    house(g, 40, 78, 16);
    town.roof(g, 6, -79, 1, light ? 0.3 : 0.22);
    at(g, 23, 0, 0, 1, () => says(g, -50, { kind: "tall", says: "cron", ink: "lime", size: 9.4 }));
    at(g, -3, 0, 0, 1, () => says(g, -11, { kind: "flat", says: "03:00", ink: "pink", size: 7 }));
  };
  /** The train comes through once in every round, and is gone behind the first tall house, which begins at `until`. It goes behind the `houses` that stand before the line. */
  const trainBy = (g: Pen, from: number, until: number, t: number, houses: readonly HouseOnTheWay[] = []) => {
    const x = from + 60 + t * TRAIN.speed;
    if (x > until + TRAIN.half) return;
    g.save();
    g.beginPath();
    let open = from;
    for (const { x: middle, wide, size } of houses.filter((house) => house.x > from + THIN)) {
      const half = (wide / 2 + 1) * size;
      g.rect(open, -LINE - 14, middle - half - open, 18);
      open = middle + half;
    }
    g.rect(open, -LINE - 14, until - open, 18);
    g.clip();
    g.globalAlpha = smooth((x - from - 60) / 90);
    at(g, x, -LINE, 0, 0.8, () => town.train(g, 0));
    g.restore();
  };
  /** Flying cars, each on its own height: between where and where, from which of the two at the start, how high, how large. */
  const traffic = (g: Pen, from: number, t: number) => {
    for (const [i, [west, east, start, y, way, s, colour]] of ([[-640, -140, -268, -92, -1, 0.9, ink.pink], [-770, -170, -452, -101, 1, 0.7, ink.cyan], [-880, -640, -704, -74, 1, 0.5, ink.amber]] as const).entries()) {
      if (start < from + THIN) continue;
      const along = (way > 0 ? start - west : east - start) / (east - west);
      const gone = ((along + t / PERIOD) % 1) * (east - west);
      const x = way > 0 ? west + gone : east - gone;
      g.save();
      g.globalAlpha = smooth((x - Math.max(west, from + 20)) / HAZE) * smooth((east - x) / HAZE);
      town.car(g, x, y + Math.sin((t / PERIOD) * TAU * 4 + i) * 0.8, way, s, colour);
      g.restore();
    }
  };
  const block = (g: Pen, wide: number, high: number, seed: number, top: number) => {
    house(g, wide, high, seed);
    town.roof(g, wide * 0.1, -high - 1, top, light ? 0.3 : 0.22);
  };
  /** Stairs up to the line, a lit board, and whoever has just missed the train. */
  const trainStop = (g: Pen) => {
    plate(g, -26, -LINE - 3, 52, 3.4, 0.6, tone(light ? 0.5 : 0.4, ink.wall), 0.5);
    for (let step = 0; step < 7; step++) plate(g, 26 + step * 3.4, -LINE + step * 4.3, 4.4, LINE - step * 4.3, 0, tone(light ? 0.4 : 0.3, ink.wall), 0.4);
    for (const x of [-15, 14]) plate(g, x, -LINE - 9, 1.2, 6, 0, tone(light ? 0.6 : 0.5, ink.wall), 0.3);
    says(g, -LINE - 13, { kind: "flat", says: "/dev/tty", ink: "cyan", size: 6 });
    for (const [x, colour] of [[-16, ink.amber], [-3, ink.pink], [9, ink.lime]] as const) at(g, x, 0, 0, 1.3, () => walker(g, 0, 0, colour));
  };
  const kiosk = (g: Pen) => {
    machine(g, 0, 0, 1, 0.7);
    walker(g, 17, 0, ink.cyan);
  };

  // ── A street that leads nowhere ──
  const deadEnd: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 46, empty: 94, lost: 118 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const curb = (top + h) / 2 - (phone ? 4 : 8);
      const from = phone ? 0 : w * 0.12;
      const beyond = w * 1.22 - from;
      row(g, from, beyond, curb, 46 * s, 3, light ? 0.09 : 0.08, false);
      row(g, from, beyond, curb, 27 * s, 8, light ? 0.17 : 0.14, true);
      const wet = g.createLinearGradient(0, curb, 0, h);
      wet.addColorStop(0, tone(light ? 0.4 : 0.2, ink.wall));
      wet.addColorStop(1, tone(light ? 0.24 : 0.1, ink.wall));
      g.fillStyle = wet;
      g.fillRect(0, curb, w, h - curb);
      g.fillStyle = tone(light ? 0.46 : 0.34, ink.wall);
      g.fillRect(0, curb, w, phone ? 1.6 : 2.4);
      // A sign's light on the wet street, straight down from it.
      const pool = (x: number, colour: Rgb, across: number) => {
        const G = g.createLinearGradient(0, curb, 0, curb + POOL * s);
        G.addColorStop(0, `rgba(${colour},${light ? 0.5 : 0.42})`);
        G.addColorStop(1, `rgba(${colour},0)`);
        g.fillStyle = G;
        for (let i = 0; i < 5; i++) g.fillRect(x - across / 2 + i * 1.5, curb + 3 + i * 4.4 * s, across - i * 3, 2.2 * s);
      };
      const postAt = phone ? w - 118 : Math.min(w - 300, besideNumber - 40);
      pool(postAt + 1 * s, ink.cyan, 26 * s);
      pool(postAt + 66 * s, ink.pink, 24 * s);
      pool(postAt + 34 * s, ink.cyan, 16 * s);
      const q = seeded(19);
      for (let i = 0; i < w / 34; i++) {
        g.fillStyle = `rgba(${light ? [255, 255, 255] : [190, 200, 255]},${light ? 0.6 : 0.16})`;
        g.fillRect(q() * w, curb + 6 + q() * (h - curb - 8), 8 + q() * 24, 0.8);
      }
      at(g, postAt, curb + 4, 0, s, () => {
        stroke(g, [[0, 0], [0, -40]], 1.4, steel);
        says(g, -39, { kind: "flat", says: "NULL ST", ink: "cyan", size: 7.4 });
        plate(g, -13, -29, 26, 7.4, 1.2, dark, 0.6);
        letters(g, "no way out", 0, -25.2, 3.6, ink.amber, 1);
        at(g, -26, 1, 0, 1.6, () => walker(g, 0, 0, ink.pink));
        at(g, 66, 0, 0, 1, () => {
          house(g, 36, 62, 31);
          town.roof(g, 6, -63, 1, light ? 0.3 : 0.22);
          says(g, -36, { kind: "tall", says: number, ink: "pink", size: 9 });
        });
        machine(g, 36, 1, 1.2, 0.6, number);
      });
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    row(g, -half, WELCOME, 0, 21, 5, light ? 0.13 : 0.12, true);
    g.fillStyle = thinningOut(g, -half, WELCOME, night, light ? 0.55 : 0.4);
    g.fillRect(-half, -1, WELCOME, 2);
    machine(g, -84, -1, 1.1, 0.7);
    walker(g, -58, -1, ink.pink);
    at(g, 62, -1, 0, 1, () => {
      stroke(g, [[0, 0], [0, -20]], 1, steel);
      says(g, -23, { kind: "flat", says: ">_", ink: "cyan", size: 8 });
    });
    machine(g, 90, -1, 0.84, 0.6);
  };
  /** Two tubes chase each other round the assistant's star. */
  const working = (g: Pen, t: number) => {
    const turn = (t / ROUND) * TAU;
    const arc = (from: number, long: number) => () => {
      g.beginPath();
      g.arc(0, 0, 11, from, from + long);
      g.stroke();
    };
    g.strokeStyle = tone(0.2, ink.wall);
    g.lineWidth = 1;
    arc(0, TAU)();
    const long = 1.5 + Math.sin(turn * 0.5) * 0.7;
    tube(g, ink.cyan, 1, 1, arc(turn, long));
    tube(g, ink.pink, 1, 1, arc(turn + Math.PI, long));
    if (!light) glow(g, 0, 0, 9, ink.violet, 0.4);
    at(g, 0, 0, 0, 1.2, () => assistantStar(g, look));
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    places(6, w, 15, (x, q, i) => {
      const up = passed(x, tip - 14, 30);
      if (!up || x > w - 46) return;
      const [wide, high] = [6 + q() * 7, (3 + q() * 6.4) * up];
      g.fillStyle = tone(light ? 0.22 : 0.24, ink.wall);
      g.fillRect(x - wide / 2, -high, wide, high);
      g.fillStyle = light ? "rgba(255,255,255,.8)" : `rgba(${[ink.lamp, ink.cyan, ink.pink][i % 3]},.8)`;
      for (let u = 1.4; u < wide - 1.6; u += 2.4) if (q() < 0.6 && high > 4) g.fillRect(x - wide / 2 + u, -high + 1.8, 1.1, 1.2);
    });
    at(g, w - 16, -6.6, 0, 1, () => says(g, 0, { kind: "flat", says: "EOF", ink: "pink", size: 7 }, smooth((p - 0.985) / 0.015)));
    const x = traveller(w, p, 44);
    const trail = g.createLinearGradient(x - 54, 0, x - 8, 0);
    trail.addColorStop(0, `rgba(${ink.pink},0)`);
    trail.addColorStop(1, `rgba(${ink.pink},.85)`);
    g.fillStyle = trail;
    g.fillRect(x - 54, -6.2, 46, 1.1);
    town.car(g, x, -5.4, 1, 0.98, ink.cyan);
  };

  // ── What reading earns ──
  /** A conduit down the side: current runs as far as the last part that is read. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const reached = Math.max(0, ...rows.filter(({ read }) => read).map(({ y }) => y));
    const quiet = tone(light ? 0.36 : 0.34, ink.wall);
    /** The trace steps aside between two parts and comes back. */
    const way = (from: number, to: number) => {
      const step = phone ? 1.6 : 2.6;
      g.beginPath();
      for (let y = from; y <= to; y += 1) {
        const next = rows.findIndex((row) => row.y > y);
        const [a, b] = [next > 0 ? rows[next - 1].y : -14, next < 0 ? foot : rows[next].y];
        const near = Math.min(y - a, b - y);
        const out = (next % 2 ? 1 : -1) * step * Math.min(1, Math.max(0, (near - 16) / step));
        g.lineTo(x + out, y);
      }
      g.stroke();
    };
    g.lineJoin = "round";
    g.strokeStyle = quiet;
    g.lineWidth = 1;
    way(reached, foot);
    if (reached) tube(g, ink.cyan, 1, phone ? 0.6 : 0.8, () => way(-4, reached));
    for (const [i, { y, read }] of rows.entries()) {
      const R = phone ? 3.2 : 4.2;
      const ring = () => {
        g.beginPath();
        g.arc(x, y, R, 0, TAU);
        g.stroke();
      };
      g.fillStyle = ground;
      g.beginPath();
      g.arc(x, y, R + 1, 0, TAU);
      g.fill();
      if (!read) {
        g.strokeStyle = quiet;
        g.lineWidth = 1.1;
        ring();
        continue;
      }
      const colour = [ink.pink, ink.violet, ink.amber][i % 3];
      if (!light) glow(g, x, y, R * 3, colour, 0.4);
      tube(g, colour, 1, 0.9, ring);
      fill(g, `rgb(${colour})`, `M${x - 1.4} ${y} a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0`);
    }
  };
  /** Two tubes round the medal that light up one after the other, and what every program hopes to say at its end. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    g.strokeStyle = light ? tone(0.86, [44, 42, 70]) : tone(0.07, ink.wall);
    g.lineWidth = 11;
    g.beginPath();
    g.arc(0, 0, R + 3, 0, TAU);
    g.stroke();
    const ring = (r: number, from: number, to: number) => () => {
      g.beginPath();
      g.arc(0, 0, r, from, to);
      g.stroke();
    };
    const first = Math.min(1, p * 2);
    const second = Math.max(0, p * 2 - 1);
    if (!light) glow(g, 0, 0, R + 22, ink.pink, 0.3 * p);
    if (first > 0) tube(g, ink.cyan, 1, 1, ring(R + 0.6, -Math.PI / 2, -Math.PI / 2 + TAU * first));
    if (second > 0) tube(g, ink.pink, 1, 1, ring(R + 5.4, -Math.PI / 2, -Math.PI / 2 + TAU * second));
    for (let i = 0; i < 6; i++) at(g, 0, 0, (i * TAU) / 6, 1, () => plate(g, -1.3, -R - 8.6, 2.6, 4, 0.7, steel, 0.45));
    at(g, -6, R + 10, 0, 1, () => says(g, 0, { kind: "flat", says: "exit 0", ink: "lime", size: 6.6 }, second));
  };

  return {
    land,
    onward,
    shelf: {
      // One corner late at night: the tea house between two tall houses, and somebody on the way to it.
      stands: [
        [-84, corner, 1.16],
        [
          94,
          (g) => {
            house(g, 34, 60, 27);
            town.roof(g, 8, -61, 1, light ? 0.3 : 0.22);
            at(g, 18, 0, 0, 1, () => says(g, -38, { kind: "tall", says: "NaN", ink: "cyan", size: 9 }));
          },
          1.12,
        ],
        [-46, (g) => machine(g, 0, 0, 1, 0.7), 0.94],
        [14, teaHouse, 1.36],
        [-138, (g) => walker(g, 0, 0, ink.cyan), 1.44],
        [140, (g) => walker(g, 0, 0, ink.violet), 1.44],
      ],
      // A stop under the line, where a few people wait, and quiet streets on both sides of it.
      farther: [[MAST_HOUSE.x, (g) => block(g, MAST_HOUSE.wide, 52, 44, 0), MAST_HOUSE.size], [-560, trainStop], [DISH_HOUSE.x, (g) => block(g, DISH_HOUSE.wide, 70, 51, 2), DISH_HOUSE.size]],
      few: [[-28, (g) => machine(g, 0, 0, 1, 0.7), 1.1], [16, teaHouse, 1.05]],
      moves: (g, put, t, from) => {
        put(16, (g) => steam(g, 0.64, t), isCorner(from) ? 1.05 : 1.36);
        if (isCorner(from)) return;
        traffic(g, from, t);
        // Its first house has a sign that hangs out over the line.
        trainBy(g, from, -118, t, [DISH_HOUSE, MAST_HOUSE]);
        put(82, (g) => at(g, 0, -64, 0, 1, () => drone(g, 0, 0, 1, smooth(Math.sin((t / 20) * TAU) * 2 + 1), (t / 8) * TAU)));
      },
    },
    library: {
      // Where everything is kept: the archive never closes, and its cooler hums outside.
      stands: [[-54, archive, 1.05], [24, (g) => cooler(g, 0, 0, 1, 0, 0), 1.2], [66, (g) => machine(g, 0, 0, 1, 0.7), 1.1], [112, (g) => walker(g, 0, 0, ink.pink), 1.7]],
      farther: [[-318, (g) => stall(g, 0, 0, 1, 0, 0), 1.2], [-286, (g) => walker(g, 0, 0, ink.lime), 1.4], [-352, (g) => walker(g, 0, 0, ink.cyan), 1.4], [-560, (g) => block(g, 40, 40, 73, 2), 0.95], [-606, (g) => block(g, 22, 72, 80, 1), 0.88]],
      moves: (g, _, t, from) => {
        if (from < -LINE_FROM) trainBy(g, from, -LINE_ENDS, t);
      },
    },
    calendar: {
      // The bar where the night's jobs wait for their hour.
      stands: [[44, nightJobs, 1.05], [-50, (g) => stall(g, 0, 0, 1, 0, 0), 1.7], [-104, (g) => walker(g, 0, 0, ink.violet), 1.7], [92, (g) => walker(g, 0, 0, ink.cyan), 1.7]],
    },
    facts: [
      teaHouse,
      kiosk,
      (g) => {
        house(g, 24, 44, 9);
        at(g, -12, 0, 0, 1, () => says(g, -26, { kind: "tall", says: "ok", ink: "lime", size: 9 }));
        walker(g, 21, 0, ink.pink);
      },
    ],
    perch: (g) => {
      cooler(g, -22, 0, 1.36, 0, 0);
      walker(g, -50, 0, ink.pink);
      for (const x of [-98, -68]) stroke(g, [[x, 0], [x, -20]], 1.2, steel);
      stroke(g, [[-98, -8], [-68, -8]], 0.7, steel);
      at(g, -83, 0, 0, 1, () => says(g, -26, { kind: "flat", says: "^C ^V", ink: "cyan", size: 11 }));
      at(g, -118, 0, 0, 1, () => town.roof(g, 0, 0, 0, light ? 0.4 : 0.32));
    },
    panel: (g, { w, r }) => {
      for (const [from, to, colour] of [[r + 8, r + 74, ink.pink], [w - r - 60, w - r - 8, ink.cyan]] as const) {
        tube(g, colour, 0.9, 0.8, () => {
          g.beginPath();
          g.moveTo(from, 0);
          g.lineTo(to, 0);
          g.stroke();
        });
        for (const u of [from, to]) plate(g, u - 1.4, -1.3, 2.8, 2.6, 0.7, steel, 0.4);
      }
    },
    key: (g, w, index) => {
      const x = index % 2 ? w - 6 : 6;
      plate(g, x - 2.4, -1.6, 4.8, 2, 0.6, steel, 0.4);
      dot(g, x, -2.2, 0.8, [ink.lime, ink.amber, ink.pink, ink.cyan][index % 4]);
      line(g, tone(0.4, ink.wall), 0.6, `M${x + (index % 2 ? -2.4 : 2.4)} -.6 H${index % 2 ? w * 0.3 : w * 0.7}`);
    },
    lost: deadEnd,
    welcome,
    working,
    strip,
    parts,
    medal,
  };
}
