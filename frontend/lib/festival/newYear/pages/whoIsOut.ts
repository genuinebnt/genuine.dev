import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const HORIZON = -60;
/** The lamp of the lighthouse, and the tower it is on. */
const LAMP = { x: 178, y: -81 };
/** The child on the last stone. */
const SHORE = { x: 128, y: -7 };
/** Who is out there tonight: a rowing boat, somebody with a hat, and the ones over there who wrote the letter. */
const ROWERS = { x: 56, y: -30 };
const WHALE = { x: -24, y: -42 };
const TOWN = 34;
/** Where the light looks, and when: it goes past the one with the hat, thinks for a moment, and comes back. */
const LOOKS = [[0, 10, -40], [2.6, ROWERS.x, ROWERS.y - 6], [8.6, ROWERS.x, ROWERS.y - 6], [10.6, WHALE.x, WHALE.y], [12, -84, -46], [13.4, -84, -46], [14.8, WHALE.x, WHALE.y - 5], [21, WHALE.x, WHALE.y - 5], [24, 76, -14], [35, 108, -11], [38, 120, -16], [47, 120, -18], [52, -320, -44], [60, 10, -40]] as const;
/** The minute begins when the light is still with the rowers, and has not yet seen who else is out. */
const STARTS = 8;
/** Seconds: the net goes in, the cork comes out, over there it is midnight, and an answer is on its way. */
const DAY = { net: 34.6, out: 37, reads: 39.6, twelve: 42.5, folds: 50, throws: 52.6, lands: 54.4 };

/** What goes up over the town: when it opens, where, how wide, and its place among the papers. */
const WILLOWS = [[43.4, 36, -79, 25, 0], [45.2, 66, -78, 20, 1], [46.6, 6, -79, 21, 3], [48.4, 44, -78, 27, 0], [49.8, 80, -79, 16, 2]] as const;

/** Discover: the lighthouse turns its lamp over the dark water, and finds more than it was looking for. */
export const whoIsOut: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, window, pool, guests, PAPER, rocket, sparkler } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const water = pick<Rgb>([140, 178, 206], [34, 56, 104]);
  const keeper = { coat: ink.plum, legs: ink.black, hair: [206, 208, 216] as Rgb, hat: "cap", hatInk: ink.black, scarf: ink.cream } as const;
  const child = { coat: ink.gold, legs: ink.blue, hair: [150, 70, 44] as Rgb, hat: "party", hatInk: ink.rose, scarf: ink.rose } as const;

  const aim = (t: number) => {
    const i = Math.max(1, LOOKS.findIndex(([when]) => when > t));
    const [[a, x1, y1], [b, x2, y2]] = [LOOKS[i - 1], LOOKS[i]];
    const u = smooth((t - a) / (b - a));
    return [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u] as const;
  };
  /** The light where it lies on the water: this wide, and as flat as water is. */
  const lying = (y: number) => ({ wide: 58 + 16 * ((y - HORIZON) / -HORIZON), flat: 0.5 });
  /** The night on the water, but for what the lamp looks at. It has no edge, as no light has. */
  const night = (g: Pen, from: number, [x, y]: readonly [number, number], k: number) => {
    const { wide, flat } = lying(y);
    const G = g.createRadialGradient(0, 0, 0, 0, 0, wide);
    for (const [share, alpha] of [[0, 0], [0.42, 0.04], [0.62, 0.3], [0.82, 0.78], [1, 1]] as const) G.addColorStop(share, `rgba(${pick("206,218,234", "9,11,28")},${alpha * k})`);
    g.save();
    g.translate(x, y);
    g.scale(1, flat);
    box(g, from - x, (HORIZON - y) / flat, RIGHT - from, 74 / flat, G);
    g.restore();
  };
  /** The light on its way there, by night: many thin sheets of it, each a little narrower, so that it ends nowhere. */
  const beam = (g: Pen, [x, y]: readonly [number, number]) => {
    const [dx, dy] = [x - LAMP.x, y - LAMP.y];
    const long = Math.hypot(dx, dy);
    const [ux, uy] = [dx / long, dy / long];
    const { wide, flat } = lying(y);
    const half = Math.hypot(wide * uy, wide * flat * ux) * 0.86;
        for (let i = 0; i < 18; i++) {
      // Every sheet ends somewhere else, or together they would make a step where the last grain of light goes out.
      const G = g.createRadialGradient(LAMP.x, LAMP.y, 0, LAMP.x, LAMP.y, long * (0.82 + ((i * 7) % 18) * 0.02));
      for (const [share, alpha] of [[0, 0.11], [0.2, 0.066], [0.6, 0.026], [1, 0]] as const) G.addColorStop(share, shine([255, 236, 190], alpha));
      g.fillStyle = G;
      const [near, far] = [3.4 - i * 0.12, half * (1.24 - i * 0.064) * 1.16];
      const [ex, ey] = [LAMP.x + dx * 1.16, LAMP.y + dy * 1.16];
      g.fill(new Path2D(`M${LAMP.x + uy * near} ${LAMP.y - ux * near}L${ex + uy * far} ${ey - ux * far}L${ex - uy * far} ${ey + ux * far}L${LAMP.x - uy * near} ${LAMP.y + ux * near}Z`));
    }
  };
  /** What a light draws under itself on moving water: short strokes, wider and paler the nearer they come, and never a line. */
  const gleam = (g: Pen, x: number, y: number, long: number, wide: number, tint: Rgb, k: number, t: number) => {
    const n = Math.round(long / 2.6);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const sways = Math.sin((t / 60) * TAU * (26 + (i % 5) * 5) + i * 2.3 + x);
      const w = wide * (0.5 + u * 0.9) * (0.6 + 0.4 * Math.sin((t / 60) * TAU * (34 + (i % 4) * 7) + i * 1.3));
      if (w > 0.2) draw(g, `M${x + sways * (0.5 + u * 1.6) - w} ${y + u * long}l${w * 2} 0`, 0.7 + u * 0.7, shine(tint, k * (1 - u) ** 0.8));
    }
  };
  /** A rocket whose sparks do not go out at once: they fall in long golden threads, as far down as the roofs. `p` is its age, 0 to 1. */
  const willow = (g: Pen, x: number, y: number, r: number, p: number, tint: Rgb, seed: number) => {
    const q = seeded(seed);
    const threads = Array.from({ length: 26 }, (_, i) => [(i / 26) * TAU + q() * 0.2, r * (i % 3 === 1 ? 0.62 : 1) * (0.86 + q() * 0.2)] as const);
    const on = ([a, far]: readonly [number, number], w: number) => {
      const out = 1 - (1 - w) ** 3.4;
      return [x + Math.cos(a) * far * out, y + Math.sin(a) * far * 0.54 * out + w * w * r * 0.92] as const;
    };
    const [from, lasts] = [Math.max(0, p * 1.1 - 0.62), smooth((1 - p) * 2.6)];
    for (let i = 0; i < 5; i++) {
      let d = "";
      for (const thread of threads) for (const [j, v] of [0, 0.5, 1].entries()) d += `${j ? "L" : "M"}${on(thread, from + ((p - from) * (i + v)) / 5).map((n) => n.toFixed(1)).join(" ")}`;
      draw(g, d, 0.42 + i * 0.06, shine(mix(ink.gold, mix(tint, [255, 244, 214], 0.4), i / 4), (0.12 + i * 0.16) * lasts));
    }
    for (const [i, thread] of threads.entries()) {
      disc(g, ...on(thread, p), 0.5, shine(mix(tint, [255, 255, 255], 0.6), lasts), 0);
      const [gx, gy] = on(thread, from + (p - from) * ((i * 0.37 + p * 5) % 1));
      if (Math.sin(p * 60 + i * 2) > 0) disc(g, gx, gy + 0.8, 0.36, shine([255, 236, 190], 0.9 * lasts), 0);
    }
    glow(g, x, y + p * r * 0.5, r * 1.5, tint, 0.34 * (1 - p) ** 2);
  };
  /** How much of the light of a rocket that opened at `when` still lies on everything. It is a second, not more. */
  const flash = (t: number, when: number) => smooth((t - when) / 0.14) * (1 - smooth((t - when - 0.4) / 1.3));

  const lighthouse = (g: Pen) => {
    const { x, y } = LAMP;
    const foot = -19;
    const edge = (k: number, way: number) => x + way * (9 + 6 * k);
    const at2 = (k: number) => y + 9 + (foot - y - 9) * k;
    const G = g.createLinearGradient(x - 15, 0, x + 15, 0);
    G.addColorStop(0, c(ink.cream, 0.98, 0.6));
    G.addColorStop(1, c(mix(ink.cream, ink.night, 0.4), 0.9, 0.42));
    form(g, `M${edge(0, -1)} ${at2(0)}L${edge(1, -1)} ${foot}L${edge(1, 1)} ${foot}L${edge(0, 1)} ${at2(0)}Z`, G, 0.6);
    for (const [a, b] of [[0.16, 0.36], [0.56, 0.76]]) form(g, `M${edge(a, -1)} ${at2(a)}L${edge(b, -1)} ${at2(b)}L${edge(b, 1)} ${at2(b)}L${edge(a, 1)} ${at2(a)}Z`, c([204, 74, 76], 0.92, 0.6), 0.5);
    for (const k of [0.44, 0.84]) window(g, x - 2.4, at2(k), 4.8, 6.4, 0.8);
    // The gallery and the lamp's own small house.
    plate(g, x - 15, y + 6.6, 30, 3, 0.6, c(ink.iron, 0.95, 0.76), 0.5);
    form(g, `M${x - 7} ${y - 8}L${x} ${y - 15}L${x + 7} ${y - 8}Z`, c([204, 74, 76], 0.92, 0.66), 0.5);
    draw(g, `M${x} ${y - 15}l0-5`, 0.9);
    plate(g, x - 5.6, y - 8, 11.2, 14.8, 0.6, light ? c([196, 218, 236], 0.9) : "rgb(255,238,196)", 0.6);
    draw(g, `M${x - 1.9} ${y - 8}l0 14.6M${x + 1.9} ${y - 8}l0 14.6`, 0.5);
  };
  /** The stone it stands on, and the steps down to the last one. */
  const rock = (g: Pen) => {
    form(g, `M112 2C114-3 120-8 128-7.4C136-7 138-12 144-14C150-21 158-20 164-20L196-20C206-20 212-13 222-10L${RIGHT} -8L${RIGHT} 6L112 6Z`, c(mix(ink.slate, ink.stone, 0.3), 0.86, 0.52), 0.6);
    form(g, "M118 0C124-5 132-4 138-8C142-11 150-12 154-16C150-6 140 0 118 0Z", shine([20, 20, 50], light ? 0.12 : 0.3), 0);
    for (let i = 0; i < 5; i++) draw(g, `M${138 + i * 5} ${-9.6 - i * 2.4}l6 0`, 0.9, c(ink.cream, 0.9, 0.5));
    // The keeper's house beside the tower.
    plate(g, 198, -34, 26, 18, 0.5, c(ink.cream, 0.92, 0.52), 0.5);
    form(g, "M195-33L203-43L220-43L227-33Z", c(ink.brick, 0.9, 0.6), 0.5);
    window(g, 203, -29, 6, 7, 0.95);
    window(g, 214, -29, 6, 7, 0.95);
  };
  const town = (g: Pen, x0: number, wide: number, seed: number, over?: string) => {
    const q = seeded(seed);
    for (let x = x0; x < x0 + wide; ) {
      const [w, h] = [4 + q() * 5, 3 + q() * 7];
      form(g, `M${x} ${HORIZON + 0.6}L${x} ${HORIZON - h}L${x + w / 2} ${HORIZON - h - 2.4}L${x + w} ${HORIZON - h}L${x + w} ${HORIZON + 0.6}Z`, over ?? c(mix(ink.plum, ink.night, 0.4), 0.5, 0.42), 0);
      if (q() < 0.8 && !over) box(g, x + w / 2 - 0.5, HORIZON - h * 0.6, 1.1, 1.3, light ? c(ink.gold, 0.7) : "rgb(255,214,140)");
      x += w;
    }
  };
  const bottle = (g: Pen, x: number, y: number, s: number, turn: number, full = true) => at(g, x, y, s, () => {
    form(g, "M-2.8 5L-2.8-1C-2.8-3-1.2-3.4-1.2-5L-1.2-8L1.2-8L1.2-5C1.2-3.4 2.8-3 2.8-1L2.8 5Z", light ? "rgba(120,190,170,.75)" : "rgba(150,226,200,.7)", 0.45);
    if (full) plate(g, -1.4, -2.6, 2.8, 6.8, 0.6, c(ink.cream, 1, 0.96), 0.3), draw(g, "M-1.4 1L1.4 1", 0.8, c(ink.rose, 1));
    box(g, -1.1, -9.8, 2.2, 2.4, c(ink.wood, 1, 0.95));
  }, turn);

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, ink.night, pick(mix(ink.rose, ink.gold, 0.6), mix(ink.plum, ink.rose, 0.24)), HORIZON, pick(1, 1.3));
        stars(g, from, RIGHT, HORIZON - 10);
        town(g, TOWN - 30, 74, 5);
        // Further off there is only land, and hardly anybody awake on it.
        for (const [x, w, h] of [[-330, 150, 9], [-250, 90, 5], [-800, 260, 7], [-660, 150, 12]] as const) form(g, `M${x} ${HORIZON + 0.4}C${x + w * 0.2} ${HORIZON - h * 0.3} ${x + w * 0.3} ${HORIZON - h} ${x + w * 0.5} ${HORIZON - h}S${x + w * 0.85} ${HORIZON - h * 0.3} ${x + w} ${HORIZON + 0.4}Z`, c(mix(ink.plum, ink.night, 0.5), 0.34, 0.34), 0);
        if (!light) for (const [x, h] of [[-262, 3], [-257, 2], [-608, 5], [-596, 4], [-560, 2.4]] as const) box(g, x, HORIZON - h, 1, 1.2, "rgb(255,214,140)");
        const G = g.createLinearGradient(0, HORIZON, 0, 4);
        G.addColorStop(0, c(mix(water, ink.plum, light ? 0.1 : 0.3), 0.7, 0.9));
        G.addColorStop(0.3, c(water, 0.8, 0.95));
        G.addColorStop(1, c(mix(water, ink.night, 0.4), 0.9, 1));
        box(g, from, HORIZON, RIGHT - from, 72, G);
        draw(g, `M${from} ${HORIZON}L${RIGHT} ${HORIZON}`, 0.4);
      },
      moves: (g, sinceOpened, from) => {
        const t = (sinceOpened + STARTS) % 60;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const looks = aim(t);
        const seen = (x: number, y: number) => 1 - smooth((Math.hypot(x - looks[0], (y - looks[1]) * 1.6) - 14) / 16);
        const flashes = WILLOWS.map(([when]) => flash(t, when));
        const bright = Math.min(1, flashes.reduce((sum, k) => sum + k, 0));
        const cheers = smooth((t - DAY.twelve - 0.8) / 0.6) * (1 - smooth((t - 51) / 1));

        // ── The water, and what is on it ──
        const q = seeded(5);
        for (let i = 0; i < 170; i++) {
          const [x0, far, size, late] = [-890 + q() * 1120, q() ** 1.4, q(), q()];
          const y = HORIZON + 3 + far * 64;
          const x = x0 + beat(4, late * TAU) * (2 + far * 5);
          if (x < from) continue;
          const wide = (3 + size * 9) * (0.4 + far);
          draw(g, `M${x} ${y}q${wide / 2} ${-wide * 0.16} ${wide} 0`, 0.4 + far * 0.6, shine(pick([255, 255, 255], [150, 184, 236]), (0.3 + 0.3 * beat(9, late * TAU)) * (light ? 1 : 0.8)));
        }
        // Others are still at work, and have a lamp of their own.
        const boats = [[-128, -36, 0.8, 1], [-262, -22, 1.1, -1], [-470, -42, 0.6, 1], [-690, -28, 0.9, -1]] as const;
        for (const [x, y, s, way] of boats) if (x > from) at(g, x, y + beat(12, x) * 0.7, s, () => {
          g.scale(way, 1);
          form(g, "M-20-7L22-10L17 0L-16 0Z", c([ink.blue, ink.brick][x % 4 ? 0 : 1], 0.9, 0.7), 0.5);
          plate(g, -14, -19, 13, 12, 0.6, c(ink.cream, 0.95, 0.7), 0.5);
          window(g, -11, -16.4, 6, 5, 0.95);
          draw(g, "M4-8L4-32M4-30L20-11M4-30L-13-20", 0.8);
        }, beat(9, x) * 0.03);

        const bob = beat(15) * 0.9;
        const rowers = () => at(g, ROWERS.x, ROWERS.y + bob, 0.92, () => {
          const wave = Math.max(seen(ROWERS.x, ROWERS.y), cheers);
          somebody(g, -8, -1, 20, guests[2], { near: 1 + wave * (0.8 + 0.2 * beat(80)), far: 0.7, sits: true, up: true });
          somebody(g, 9, -1, -20, guests[1], { near: 1.62 + 0.06 * beat(20), far: 1 + wave * (0.7 - 0.2 * beat(80)), sits: true, up: true });
          form(g, "M-24-8.4C-14-5.6 14-5.6 25-9C23-2 18 1.6 12 2L-12 2C-19 1.6-23-3-24-8.4Z", c([204, 74, 76], 0.95, 0.76), 0.6);
          draw(g, "M-22-5.4C-12-2.6 12-2.6 22.6-5.8", 1, c(ink.cream, 0.95, 0.8));
          for (const v of [-1, 1]) draw(g, `M${v * 3}-6L${v * 25} ${3 + beat(30, v) * 1.4}`, 1.2, c(ink.wood, 1, 0.8));
        }, beat(11) * 0.03);
        rowers();

        // The one with the hat comes up when nobody looks.
        const upHere = smooth((t - 12.4) / 1.8) * (1 - smooth((t - 21) / 2));
        if (upHere > 0) {
          g.save();
          g.beginPath();
          g.rect(WHALE.x - 40, WHALE.y - 60, 80, 60);
          g.clip();
          at(g, WHALE.x, WHALE.y + 24 * (1 - upHere) + beat(10) * 0.6, 0.84, () => {
            const skin = c(mix(ink.blue, ink.slate, 0.3), 0.95, 0.86);
            form(g, "M-26 6C-33 2-34-6-39-9C-35-10-32-9-31-7C-31-10-29-13-26-13C-28-8-26-3-20 0Z", skin, 0.5);
            form(g, "M-24 6C-20-8-8-17 6-17C20-17 26-8 26 6Z", skin, 0.6);
            form(g, "M26 6C26 0 25-3 24-5C16-1 8 0-2 6Z", c(ink.cream, 0.95, 0.8), 0.4);
            const wink = t > 17 && t < 17.5;
            if (wink) draw(g, "M14.6-7.4q2 1.4 4 0", 0.9, "rgb(30,28,46)");
            else disc(g, 16.6, -7.6, 1.4, "rgb(30,28,46)", 0), disc(g, 17, -8.1, 0.45, "rgb(255,255,255)", 0);
            disc(g, 13, -3.6, 1.7, shine(ink.rose, 0.5), 0);
            at(g, 9, -16.4, 1, () => {
              form(g, "M-5 1L.6-13L5.4 .4Z", c(ink.gold, 0.98, 0.95), 0.5);
              draw(g, "M-3.4-3.4L3.8-4M-1.6-7.6L2.4-8", 1.2, c(ink.rose, 0.95));
              disc(g, 0.6, -13.4, 1.8, c(ink.cream, 0.98, 0.95), 0.4);
            }, 0.24);
          });
          // It says it with paper.
          const p = (t - 17.4) / 3;
          if (p > 0 && p < 1) for (let i = 0; i < 26; i++) {
            const a = -Math.PI / 2 + (((i * 7) % 13) / 13 - 0.5) * 1.5;
            const v = 26 + ((i * 11) % 9);
            const [x, y] = [WHALE.x - 5 + Math.cos(a) * v * p * 1.1, WHALE.y - 17 + Math.sin(a) * v * p * 1.6 + 46 * p * p];
            disc(g, x, y, Math.min(1.1, p * 9), c(PAPER[i % 6], 0.98, 0.95), 0, 0.4 + 0.7 * Math.abs(Math.sin(t * 7 + i)), i);
          }
          g.restore();
          draw(g, `M${WHALE.x - 30} ${WHALE.y}q7-2 14 0t14 0t14 0t12 0`, 1.1, shine([255, 255, 255], 0.7 * upHere));
        }

        // A bottle that has been under way since last year.
        const sails = t < DAY.lands ? Math.min(1, t / DAY.net) : 0;
        const [bx, by] = t > DAY.lands ? [46 - 8 * smooth((t - DAY.lands) / 5.6), -15] : [38 + 62 * sails, -15 + 10 * sails];
        const netDown = smooth((t - DAY.net) / 0.9) * (1 - smooth((t - DAY.net - 1) / 1.4));
        const caught = t > DAY.net + 1;
        const flies = (t - DAY.throws) / (DAY.lands - DAY.throws);
        if (!caught || t > DAY.lands) {
          bottle(g, bx, by - 1 + beat(20) * 0.7, 0.95, 1.15 + beat(16) * 0.16);
          draw(g, `M${bx - 9} ${by + 1.6}q4.5-2.4 9 0t9 0`, 1, shine([255, 255, 255], 0.7));
        }
        // ── The night over all this, but for what the lamp looks at, and what the rockets show for a second ──
        night(g, from, looks, pick(0.2, 0.8 - 0.42 * bright));
        for (const [i, [, x, , , tint]] of WILLOWS.entries()) if (flashes[i] > 0 && !light) {
          town(g, TOWN - 30, 74, 5, shine(mix(PAPER[tint], [255, 236, 200], 0.3), 0.5 * flashes[i]));
          pool(g, x, HORIZON + 8, 120, PAPER[tint], 0.3 * flashes[i], 34);
        }
        // ── Midnight on the water: every colour stands in it as a long broken column, and the boat is dark before it ──
        if (!light && t > DAY.twelve && t < 54) {
          const free = new Path2D(`M${from} ${HORIZON}H${RIGHT}V4H${from}ZM${ROWERS.x - 23} ${ROWERS.y - 8}h11v-13h26v13h10l-8 11h-31Z`);
          g.save();
          g.clip(free, "evenodd");
          for (const [i, [when, x, , r, tint]] of WILLOWS.entries()) {
            const k = smooth((t - when) / 0.3) * (1 - smooth((t - when - 1.6) / 2));
            if (k > 0) gleam(g, x, HORIZON + 2, 52, r * 0.26, mix(PAPER[tint], [255, 240, 210], 0.35), k * 0.8, t + i);
          }
          g.restore();
        }
        rock(g);
        lighthouse(g);
        // Foam round the stone.
        draw(g, `M108 ${2 - beat(15)}q5-3 9 0t9 0t9 0t9 0t9 0`, 1.2, shine([255, 255, 255], light ? 0.9 : 0.5));
        if (!light && bright > 0) {
          // It reaches the tower too, and the stone.
          const tint = WILLOWS.reduce<Rgb>((sum, [, , , , paper], i) => mix(sum, PAPER[paper], flashes[i]), PAPER[0]);
          glow(g, LAMP.x - 14, -46, 44, tint, 0.3 * bright);
          pool(g, SHORE.x + 8, -8, 30, tint, 0.5 * bright, 8);
        }
        if (!light) beam(g, looks), glow(g, LAMP.x, LAMP.y, 34, ink.lamp, 0.8);

        if (!light && (!caught || t > DAY.lands)) {
          // Glass finds a little light everywhere.
          const k = 0.35 + 0.65 * Math.max(0, beat(14)) ** 2;
          const [gx, gy] = [bx + 2.4, by - 3.4 + beat(20) * 0.7];
          glow(g, gx, gy, 7, [190, 236, 220], 0.5 * k);
          draw(g, `M${gx - 2.8 * k} ${gy}h${5.6 * k}M${gx} ${gy - 2.8 * k}v${5.6 * k}`, 0.6, shine([236, 255, 248], k));
        }

        // ── What has a light of its own is seen without help ──
        if (!light) for (const [x, y, s, way] of boats) if (x > from) {
          glow(g, x + way * -8 * s, y - 14 * s, 14 * s, ink.lamp, 0.6);
          disc(g, x + way * 4 * s, y - 32 * s, 1.2, "rgb(255,150,140)", 0);
          gleam(g, x - way * 8 * s, y + 3, 13 * s, 2.6 * s, ink.lamp, 0.7, t);
        }
        if (!light) {
          // Whoever has a sparkler is never quite in the dark.
          g.globalAlpha = 0.42;
          rowers();
          g.globalAlpha = 1;
        }
        // The sparkler is in the hand of the one with the paper hat.
        const [hx, hy] = handOf(-20, 1.62 + 0.06 * beat(20), { sits: true });
        const [sx, sy] = [ROWERS.x + (9 + hx) * 0.92, ROWERS.y + bob + (hy - 1) * 0.92];
        draw(g, `M${sx} ${sy}l-1.4-6`, 0.5, c(ink.iron, 0.9, 0.9));
        sparkler(g, sx - 1.5, sy - 6.6, 4.4, t, 0.8 + 0.2 * beat(30));
        if (!light) gleam(g, sx - 1, ROWERS.y + 5, 15, 2.8, ink.lamp, 0.8, t);
        // Whoever turns the lamp looks along it.
        somebody(g, LAMP.x - 11, LAMP.y + 6.6, -18, keeper, { near: 1.5 + 0.05 * beat(20), far: 1.3, up: true });
        const eye = [LAMP.x - 13.6, LAMP.y - 8.6] as const;
        // It dips a little more than it has to, so that one sees from down here where it looks.
        const dips = Math.atan2((looks[1] - eye[1]) * 1.3, eye[0] - looks[0]);
        at(g, ...eye, 1, () => {
          draw(g, "M0 0L-6 0", 2.6);
          draw(g, "M-5 0L-11.6 0", 3.4);
          draw(g, "M0 0L-6 0", 1.7, c(ink.gold, 0.98, 0.95));
          draw(g, "M-5 0L-11.6 0", 2.4, c(ink.gold, 0.98, 0.95));
        }, -dips);
        draw(g, `M${LAMP.x - 15} ${LAMP.y + 1}l30 0M${LAMP.x - 14.6} ${LAMP.y + 6}l0-5M${LAMP.x + 14.6} ${LAMP.y + 6}l0-5M${LAMP.x - 7} ${LAMP.y + 6}l0-5M${LAMP.x + 7} ${LAMP.y + 6}l0-5`, 0.7, c(ink.iron, 1, 0.9));

        // ── Over there it is midnight ──
        for (const [i, [when, x, y, r, tint]] of WILLOWS.entries()) {
          const u = (t - when + 1.2) / 4.8;
          if (light || u < 0.25) rocket(g, [x - 4 + (i % 3) * 4, HORIZON - 6], [x, y], r * 0.8, u < 0.25 ? u * 1.2 : 0.3 + (u - 0.25) * 0.93, PAPER[tint], i + 4);
          else if (u < 1) willow(g, x, y, r, (u - 0.25) / 0.75, PAPER[tint], i + 4);
        }

        // ── The child, the net, the letter ──
        const { x, y } = SHORE;
        const reads = smooth((t - DAY.reads) / 0.8) * (1 - smooth((t - DAY.folds) / 0.8));
        const swing = t > DAY.throws - 0.8 && t < DAY.throws + 0.5 ? smooth((t - DAY.throws + 0.8) / 0.8) : 0;
        const fishing = t > DAY.net - 2 && t < DAY.out + 0.6;
        const spots = smooth((t - 24.4) / 0.8) * (1 - smooth((t - DAY.net + 2) / 0.6));
        const near = fishing ? 1.1 : reads > 0 ? 1.05 - 0.2 * reads : t > DAY.out && t < DAY.throws + 0.5 ? 1.05 + swing * 1.2 : 0.25 + spots * (0.95 + 0.08 * beat(70));
        somebody(g, x, y, -21, child, { near, far: fishing ? 0.9 : 0.2 + 1.4 * smooth(reads * 2), step: spots * Math.max(0, beat(70)) * 0.3, lean: fishing ? 0.05 : 0 });
        if (fishing) {
          // Down to the water, and up with whatever is in it.
          const [ex, ey] = [x - 24 + 5 * (1 - netDown), y - 15 + 14.6 * netDown];
          const [handX, handY] = handOf(-21, 1.1, { lean: 0.05 });
          draw(g, `M${x + handX + 6} ${y + handY - 3.4}L${x + handX} ${y + handY}L${ex} ${ey}`, 1.2, c(ink.wood, 1, 0.9));
          disc(g, ex - 4, ey, 4.4, "rgba(0,0,0,0)", 0.9, 1.6);
          form(g, `M${ex - 8.4} ${ey}Q${ex - 7} ${ey + 8} ${ex - 4} ${ey + 8.6}Q${ex - 1} ${ey + 8} ${ex + 0.4} ${ey}Z`, shine(ink.cream, 0.34), 0.4);
          if (caught) bottle(g, ex - 4, ey + 3, 0.86, 0.5);
        }
        if (t >= DAY.out + 0.6 && t < DAY.throws) {
          const open = t > DAY.reads - 0.4 && t < DAY.folds + 0.8;
          if (!open) bottle(g, x - 8 + swing * 9, y - 12 - swing * 8, 0.86, 0.2 - swing);
          else bottle(g, x + 9, y - 3, 0.8, 0, false);
        }
        if (flies > 0 && flies < 1) bottle(g, x - 6 + (46 - x + 6) * flies, y - 20 + (5 + 8) * flies - 34 * 4 * flies * (1 - flies) * 0.7, 0.9, -flies * TAU * 1.5);
        if (reads > 0.04) {
          // It is held at its edge with both hands, and unrolls away from them. It is no writing: they have seen somebody too.
          const [w, h] = [3 + 23 * reads, 17];
          const [px, py] = [x - 5.4 - w, y - 24];
          if (!light) glow(g, px + w / 2, py + h / 2, 26, ink.lamp, 0.26 * reads);
          form(g, `M${px} ${py}Q${px + w * 0.5} ${py + 1.4} ${px + w} ${py}L${px + w} ${py + h}Q${px + w * 0.5} ${py + h + 1.4} ${px} ${py + h}Z`, light ? "rgb(255,252,240)" : "rgb(248,236,206)", 0.5);
          inside(g, `M${px} ${py}h${w}v${h + 1}h${-w}Z`, () => {
            const [cx, cy] = [x - 18.6, py + 11];
            form(g, `M${cx - 8} ${cy}C${cx - 7} ${cy - 6} ${cx + 5} ${cy - 7} ${cx + 7} ${cy}ZM${cx - 7.4} ${cy - 1}L${cx - 10.4} ${cy - 5}L${cx - 6.4} ${cy - 3.4}Z`, "rgb(84,128,190)", 0);
            disc(g, cx + 4, cy - 2, 0.6, "rgb(40,36,60)", 0);
            form(g, `M${cx - 1.4} ${cy - 5}L${cx + 0.8} ${cy - 9.6}L${cx + 2.8} ${cy - 4.6}Z`, "rgb(214,84,100)", 0);
            draw(g, `M${cx - 10} ${cy + 1.4}q2.5-1.4 5 0t5 0t5 0t5 0`, 0.7, "rgb(84,128,190)");
          });
          if (reads < 0.98) plate(g, px - 1.6, py - 1, 3.2, h + 2, 1.6, c(mix(ink.cream, ink.wood, 0.3), 1, 0.95), 0.4);
          for (const reach of [0.85, 1.6]) {
            const [hx, hy] = handOf(-21, reach);
            disc(g, x + hx, y + hy, 0.9, c(ink.skin, 0.95, 0.86), 0.3);
          }
        }
        if (!light) pool(g, SHORE.x + 2, SHORE.y + 1, 14, ink.lamp, 0.2, 2);
      },
    },
  };
};
