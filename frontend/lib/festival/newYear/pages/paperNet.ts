import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes } from "../../folk";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { PICTURE_LOOP } from "../../stage";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

/** Where the lane runs to, and how far its two walls are from there. Whoever looks stands on the ground: their eye is 28 up. */
const EYE = { x: 104, y: -28 };
const [LEFT, RIGHTWARDS] = [-150, 112];
const FLOOR = 28;
/** A place in the lane, `z` as far away as the corner of it is. */
const spot = (x: number, y: number, z: number): [number, number] => [EYE.x + x / z, EYE.y + y / z];
/** The houses along it: up to where each goes, how high it is. */
const HOUSES = [[1, 1.52, 150], [1.52, 2.3, 126], [2.3, 3.4, 142], [3.4, 5.2, 118]] as const;
const STOREY = [-16, -56, -95];
/** The balconies: which wall, how far, which floor. */
const BALCONIES = [
  [LEFT, 1.16, 0], [LEFT, 1.16, 1], [LEFT, 1.8, 0], [LEFT, 1.8, 1], [LEFT, 1.8, 2], [LEFT, 2.75, 1], [LEFT, 2.75, 2],
  [RIGHTWARDS, 1.22, 0], [RIGHTWARDS, 1.22, 1], [RIGHTWARDS, 1.86, 0], [RIGHTWARDS, 1.86, 1], [RIGHTWARDS, 1.86, 2], [RIGHTWARDS, 2.75, 1], [RIGHTWARDS, 2.75, 2],
] as const;
/** Who throws to whom, when, and how deep the paper hangs: every one at its own height, and none before the clock over the gate. */
const THROWS = [[1, 8, 3, 17], [10, 3, 5, 9.4], [0, 8, 8, 15], [11, 2, 10, 5], [4, 9, 12.5, 6.4], [7, 1, 14.5, 12.4], [13, 5, 16, 3.4], [3, 8, 18, 10.4], [6, 12, 19.5, 3.6], [11, 4, 21.5, 4], [2, 7, 23.5, 12], [8, 4, 25.5, 10.6]] as const;
/** Seconds: it is midnight as soon as everybody is tied to somebody, later a basket goes over, and then everything is wound up again for next year. */
const DAY = { twelve: 27.4, basket: 37, there: 44, winds: 48.5 };
/** Whoever opens the page sees half a net, and midnight eleven seconds later. */
const BEFORE = 16;
/** Who puts the first light to the paper. */
const FIRST = 8;
/** Where the lane ends, and the gate in it. */
const END = 5.2;
const GATE = { x: EYE.x + (LEFT + RIGHTWARDS) / 2 / END, foot: EYE.y + FLOOR / END, half: 11, high: 23.4 };
/** What opens over the roofs: where, how large, and how long after midnight. */
const PALMS = [[106, -97, 30, 1.6], [82, -92, 23, 3.8], [126, -95, 25, 5.4], [98, -98, 30, 7.4], [118, -93, 23, 9.4], [102, -96, 34, 11.4]] as const;

/** Graph: a lane, and paper from window to window, until everybody is tied to everybody. */
export const paperNet: MakeOwnPage = (look) => {
  const { light, ink, c, shine, box, pens, sky, stars, somebody, pool, window, guests, PAPER, confetti, front, lampPost, words, flags, rocket, pick } = midnight(look);
  const { form, draw, disc, plate, at } = pens;
  const path = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  // By night every wall is blue or violet: yellow is only where there is light.
  const TINTS: readonly Rgb[] = [[206, 132, 110], [150, 142, 190], [222, 178, 128], [200, 132, 146]].map((tint) => pick(tint, mix(tint, [70, 62, 150], 0.66)) as Rgb);

  /** One side of the lane, from its far end to the corner. */
  const wall = (g: Pen, side: number) => {
    [...HOUSES].reverse().forEach(([near, far, high], i) => {
      const tint = mix(TINTS[(i + (side > 0 ? 1 : 0)) % 4], ink.stone, 0.3);
      const k = 1 - i * 0.08;
      const face = path([spot(side, FLOOR, near), spot(side, -high, near), spot(side, -high, far), spot(side, FLOOR, far)]);
      form(g, `${face}Z`, c(mix(tint, ink.night, 0.34 - i * 0.07), 0.62 * k, 0.36 + i * 0.03), 0.5);
      // Its cornice, and a line at every floor.
      const out = Math.sign(-side) * 5;
      form(g, `${path([spot(side, -high, near), spot(side + out, -high - 5, near), spot(side + out, -high - 5, far), spot(side, -high, far)])}Z`, c(tint, 0.8, 0.5), 0.4);
      for (const y of STOREY) draw(g, path([spot(side, y + 2, near), spot(side, y + 2, far)]), 0.5);
      // Windows and doors, longer than they look.
      const n = i === 3 ? 2 : 1;
      for (let j = 0; j <= n; j++) STOREY.forEach((y, floor) => {
        const z = near + ((far - near) * (j + 0.5)) / (n + 1);
        const wide = 0.055 * z;
        if (y - 34 < -high || BALCONIES.some(([s, bz, f]) => s === side && f === floor && Math.abs(bz - z) < 0.2 * z)) return;
        opening(g, side, z - wide, z + wide, y - 28, y - 8, (j * 7 + floor * 3 + i) % 5 < 3 ? 0.8 : 0.05);
      });
      if (i > 1) opening(g, side, near + (far - near) * 0.6, near + (far - near) * 0.6 + 0.16, FLOOR - 32, FLOOR, 0.5);
    });
  };
  const opening = (g: Pen, side: number, z1: number, z2: number, y1: number, y2: number, on: number) => {
    const shape = `${path([spot(side, y1, z1), spot(side, y1, z2), spot(side, y2, z2), spot(side, y2, z1)])}Z`;
    const [x, y] = spot(side, (y1 + y2) / 2, (z1 + z2) / 2);
    if (!light && on > 0.3) glow(g, x, y, 11 / z1, ink.lamp, 0.34 * on);
    form(g, shape, light ? `rgb(${mix([168, 198, 224], ink.lamp, on * 0.55).map(Math.round)})` : `rgb(${mix([26, 32, 60], ink.lamp, on * 0.82).map(Math.round)})`, 0.7);
  };
  const lane = (g: Pen) => {
    const [a, b, d, e] = [spot(LEFT, FLOOR, 1), spot(LEFT, FLOOR, 5.2), spot(RIGHTWARDS, FLOOR, 5.2), spot(RIGHTWARDS, FLOOR, 1)];
    // Where it ends: a gate, and a square behind it that is full of light.
    const [gx, gy] = spot(LEFT, FLOOR, END);
    const gw = spot(RIGHTWARDS, 0, END)[0] - gx;
    box(g, gx, gy - 36, gw, 36, c(mix(pick(ink.stone, [92, 84, 156]), ink.night, 0.3), 0.6, 0.5));
    form(g, `M${gx - 1} ${gy - 36}L${gx + gw / 2} ${gy - 58}L${gx + gw + 1} ${gy - 36}Z`, c(ink.slate, 0.7, 0.6), 0.5);
    const { x: mid, half, high } = GATE;
    const arch = `M${mid - half} ${gy}l0-${high - half}a${half} ${half} 0 0 1 ${half * 2} 0l0 ${high - half}Z`;
    if (!light) glow(g, mid, gy - 10, 34, ink.lamp, 0.42);
    const L = g.createLinearGradient(0, gy - high, 0, gy);
    L.addColorStop(0, light ? "rgb(214,226,240)" : "rgb(214,150,104)");
    L.addColorStop(1, light ? "rgb(255,244,214)" : "rgb(252,216,150)");
    form(g, arch, L, 0.7);
    // Far away there are people on the square.
    for (const [dx, h] of [[-7, 5.4], [-4.4, 4], [6.6, 5.6]] as const) (draw(g, `M${mid + dx} ${gy - 0.6}l0-${h * 0.66}`, 1.6, light ? c(ink.slate, 0.8) : "rgb(136,84,84)"), disc(g, mid + dx, gy - h - 0.4, 0.85, light ? c(ink.slate, 0.8) : "rgb(136,84,84)", 0));
    const G = g.createLinearGradient(0, b[1], 0, a[1]);
    G.addColorStop(0, c(ink.stone, 0.5, 0.4));
    G.addColorStop(1, c(ink.stone, 0.76, 0.3));
    form(g, `${path([a, b, d, e])}Z`, G, 0);
    // Its light comes towards us over the stones, and is wider the nearer it is.
    const W = g.createLinearGradient(0, GATE.foot, 0, 1);
    for (const [share, k] of [[0, 0.95], [0.3, 0.55], [1, 0.1]] as const) W.addColorStop(share, light ? `rgba(255,244,208,${k * 0.8})` : `rgba(255,206,132,${k})`);
    const wide = (z: number) => (GATE.half * END) / z + (END - z) * 2.4;
    const middle = (z: number) => EYE.x + ((LEFT + RIGHTWARDS) / 2) / z;
    form(g, `M${GATE.x - GATE.half} ${GATE.foot}L${GATE.x + GATE.half} ${GATE.foot}L${middle(1) + wide(1)} 0L${middle(1) - wide(1)} 0Z`, W, 0);
    // Stones, larger the nearer they are.
    for (let z = 1.06; z < 5; z *= 1.13) {
      const [x1, y] = spot(LEFT, FLOOR, z);
      draw(g, `M${x1} ${y}L${spot(RIGHTWARDS, FLOOR, z)[0]} ${y}`, 0.6 / z, shine([24, 24, 50], light ? 0.2 : 0.5));
    }
    for (let x = LEFT + 14; x < RIGHTWARDS; x += 21) draw(g, path([spot(x, FLOOR, 1), spot(x, FLOOR, 5)]), 0.35, shine([24, 24, 50], light ? 0.16 : 0.4));
  };

  /** Two who dance before the light: by night they are nearly only shapes. */
  const DANCERS = [guests[0], { ...guests[7], hat: "cap" } as Clothes].map((who): Clothes => {
    const dim = (tint: Rgb = ink.black): Rgb => pick(tint, mix(tint, [22, 16, 44], 0.64));
    return { ...who, coat: dim(who.coat), legs: dim(who.legs), hair: dim(who.hair), hatInk: dim(who.hatInk), skin: dim(ink.skin), ...(who.scarf && { scarf: dim(who.scarf) }) };
  });
  /** One of each: who lives at which balcony. */
  const NEIGHBOURS: readonly Clothes[] = [
    guests[2],
    { ...guests[6], hair: [206, 208, 216], hat: "bun" },
    guests[5],
    guests[3],
    { coat: ink.brick, legs: ink.black, hair: [40, 34, 40], hat: "cap", hatInk: ink.slate, scarf: ink.cream },
    guests[0],
    { coat: ink.blue, legs: ink.black, hair: [206, 160, 92], skirt: true, scarf: ink.gold },
    { coat: ink.cream, legs: ink.iron, hair: [150, 70, 44], scarf: ink.mint },
    { ...guests[7], hair: [176, 178, 188] },
    guests[1],
    { coat: ink.mint, legs: ink.black, hair: [66, 46, 40], hat: "bun", scarf: ink.rose },
    { coat: ink.gold, legs: ink.black, hair: [40, 34, 40], hat: "chef" },
    { coat: ink.rose, legs: ink.black, hair: [120, 74, 44], hat: "party", hatInk: ink.mint },
    { coat: ink.plum, legs: ink.black, hair: [206, 160, 92] },
  ];
  /** Where a balcony is on the page: the wall behind it, and to which side it looks. */
  const seat = (i: number) => {
    const [side, z, floor] = BALCONIES[i];
    const [x, y] = spot(side, STOREY[floor], z);
    return { x, y, way: -Math.sign(side), k: 1 / z };
  };
  /** The end of a streamer is in somebody's hand. */
  const hand = (i: number) => {
    const { x, y, way, k } = seat(i);
    return [x + way * 19 * k, y - 21 * k] as const;
  };
  const NET = THROWS.map(([a, b, at, slack], i) => {
    const [from, to] = [hand(a), hand(b)];
    return { a, b, from, to, at, tint: PAPER[[1, 0, 2, 3, 1, 5, 0, 3, 2, 1, 0, 2][i]], slack, thick: (1.7 * (seat(a).k + seat(b).k)) / 2 };
  });
  const along = ({ from, to, slack }: (typeof NET)[number], v: number, sway = 0) => [from[0] + (to[0] - from[0]) * v, from[1] + (to[1] - from[1]) * v + (slack + sway) * 4 * v * (1 - v)] as const;
  /** Where two of them lie on each other, they hold on to each other: at one place, and not where there is a knot already. */
  type Knot = { x: number; y: number; at: number; tint: Rgb; on: readonly (readonly [net: number, v: number])[] };
  const KNOTS: Knot[] = [];
  NET.forEach((one, i) => NET.slice(0, i).forEach((other, j) => {
    const [lo, hi] = [Math.max(Math.min(one.from[0], one.to[0]), Math.min(other.from[0], other.to[0])), Math.min(Math.max(one.from[0], one.to[0]), Math.max(other.from[0], other.to[0]))];
    const share = (net: typeof one, x: number) => (x - net.from[0]) / (net.to[0] - net.from[0]);
    const height = (net: typeof one, x: number) => along(net, share(net, x))[1];
    for (let x = lo + 5; x < hi - 6; x++) {
      if ((height(one, x) - height(other, x)) * (height(one, x + 1) - height(other, x + 1)) >= 0) continue;
      const y = height(one, x);
      if (KNOTS.every((knot) => Math.hypot(knot.x - x, knot.y - y) >= 8)) KNOTS.push({ x, y, at: one.at + 1.6, tint: one.tint, on: [[i, share(one, x)], [j, share(other, x)]] });
      return;
    }
  }));
  /** At midnight a light runs along the paper. A place is a balcony, or a knot (they are counted after the balconies); this is every piece of paper between two places. */
  const PIECES = NET.flatMap((net, i) => {
    const places = [{ v: 0, place: net.a }, { v: 1, place: net.b }, ...KNOTS.flatMap(({ on }, k) => on.filter(([n]) => n === i).map(([, v]) => ({ v, place: BALCONIES.length + k })))].sort((p, q) => p.v - q.v);
    const long = Math.hypot(net.to[0] - net.from[0], net.to[1] - net.from[1]);
    return places.slice(1).map((end, k) => ({ net: i, start: places[k], end, takes: 0.12 + ((end.v - places[k].v) * long) / 62 }));
  });
  /** When it comes to each place, counted from midnight: over every piece it goes on to wherever it has not been. */
  const REACHED = (() => {
    const when = Array.from({ length: BALCONIES.length + KNOTS.length }, (_, i) => (i === FIRST ? 0 : Infinity));
    for (let round = 0; round < when.length; round++) for (const { start, end, takes } of PIECES) {
      when[end.place] = Math.min(when[end.place], when[start.place] + takes);
      when[start.place] = Math.min(when[start.place], when[end.place] + takes);
    }
    return when;
  })();
  /** The curls of a paper from one share of its way to another; `heads` are where the light is just now: there it jumps. */
  const curled = (net: (typeof NET)[number], v1: number, v2: number, sway: number, heads: readonly number[]) => {
    const curls = Math.round(Math.abs(net.to[0] - net.from[0]) / 9);
    const steps = Math.max(1, Math.ceil(curls * 7 * (v2 - v1)));
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const v = v1 + ((v2 - v1) * i) / steps;
      const [x, y] = along(net, v, sway);
      const a = v * curls * TAU;
      const jumps = heads.reduce((sum, head) => sum + 2.6 * Math.exp(-(((v - head) * 14) ** 2)), 0);
      d += `${i ? "L" : "M"}${(x + Math.sin(a) * net.thick).toFixed(1)} ${(y - jumps + Math.cos(a) * net.thick * 0.9).toFixed(1)}`;
    }
    return d;
  };
  const ribbon = (g: Pen, net: (typeof NET)[number], u: number, sway: number, heads: readonly number[]) => {
    if (u <= 0) return;
    const wide = net.thick;
    draw(g, curled(net, 0, u, sway, heads), wide * 0.72, c(net.tint, 0.95, 0.74));
    // What is left of the roll flies in front.
    if (u < 1) disc(g, ...along(net, u, sway), 1 + wide * 1.5 * (1 - u * 0.6), c(net.tint, 0.95, 0.9), 0.4);
  };

  const balcony = (g: Pen, i: number) => {
    const { x, y, way, k } = seat(i);
    const w = 20 * k;
    const left = way > 0 ? x : x - w;
    form(g, `M${x} ${y + 9 * k}L${x} ${y}L${x + way * w} ${y}Z`, c(ink.iron, 0.8, 0.6), 0.4);
    box(g, left - 0.4, y - 0.6, w + 0.8, 2.2 * k + 0.6, c(ink.stone, 0.9, 0.62));
    plate(g, left, y - 12.6 * k, w, 12.4 * k, 0.5 * k, c([ink.rose, ink.blue, ink.mint, ink.gold, ink.plum][i % 5], 0.86, 0.58), 0.4);
    for (let j = 1; j < 4; j++) draw(g, `M${left + (w * j) / 4} ${y - 12 * k}l0 ${11.6 * k}`, 0.4 * k + 0.2, shine([30, 20, 50], 0.3));
    box(g, left - 0.8 * k, y - 14 * k, w + 1.6 * k, 1.8 * k, c(ink.cream, 0.95, 0.72));
  };
  /** On the corner is the shop where all this paper comes from. */
  const paperShop = (g: Pen, x: number) => {
    plate(g, x, -44.6, 74, 6, 0.6, c(pick(ink.blue, [84, 96, 176]), 0.9, 0.8), 0.5);
    words(g, "PAPER & STRING", x + 37, -41.4, 4.6, c(ink.cream, 0.98, 0.86));
    window(g, x + 4, -36, 46, 27, light ? 0.92 : 0.6);
    if (!light) pool(g, x + 30, 0, 40, ink.lamp, 0.34, 5);
    draw(g, `M${x + 4} -21.4l46 0`, 1, c(ink.wood, 0.95, 0.7));
    const roll = (rx: number, ry: number, r: number, tint: Rgb) => {
      disc(g, rx, ry, r, c(tint, 0.95, 0.82), 0.4);
      for (const k of [0.68, 0.4]) disc(g, rx, ry, r * k, c(mix(tint, ink.cream, 0.3), 0.95, 0.8), 0.3);
      disc(g, rx, ry, r * 0.16, c(ink.black, 0.9), 0);
    };
    for (let i = 0; i < 4; i++) roll(x + 10.6 + i * 11, -14.6, 5, PAPER[i]);
    for (let i = 0; i < 5; i++) roll(x + 9.6 + i * 8.6, -25.6, 3.6, PAPER[(i * 2 + 1) % 6]);
    form(g, `M${x + 56} 0l0-34l14 0l0 34Z`, c(pick(ink.plum, [92, 76, 150]), 0.8, 0.7), 0.5);
    window(g, x + 58.4, -31, 9.2, 15, light ? 0.8 : 0.5);
  };
  /** The houses of this town have steps up to their roofs. */
  const stepped = (g: Pen, x: number, w: number, h: number, tint: Rgb, seed: number) => {
    const [step, up] = [w / 9, 6];
    let d = `M${x} ${-h}`;
    for (let i = 0; i < 4; i++) d += `l0-${up}l${step} 0`;
    d += `l${step} 0`;
    for (let i = 0; i < 4; i++) d += `l${step} 0l0 ${up}`;
    form(g, `${d}Z`, c(tint, 0.72, 0.44), 0.4);
    front(g, x, w, h, tint, seed, 0.5);
    window(g, x + w / 2 - 2.2, -h - 14, 4.4, 7, seed % 2 ? 0.8 : 0.04);
  };
  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, mix(ink.night, ink.plum, 0.3), mix(ink.rose, ink.gold, 0.4), 0);
        stars(g, 20, 190, -60);
        lane(g);
        wall(g, LEFT);
        wall(g, RIGHTWARDS);
        // The two houses on the corners look at the square.
        const [x1, x2] = [EYE.x + LEFT, EYE.x + RIGHTWARDS];
        const corner = c(pick(mix(ink.plum, ink.stone, 0.4), [92, 82, 160]), 0.66, 0.42);
        box(g, Math.max(from, x1 - 84), -126, 84 - Math.max(0, from - x1 + 84), 126, corner);
        box(g, x2, -126, RIGHT - x2, 126, corner);
        for (const x of [x1, x2]) draw(g, `M${x}-126L${x} 0`, 1);
        for (let y = -118; y < -60; y += 32) for (let i = 0; i < 3; i++) window(g, x1 - 74 + i * 25, y, 12, 19, (i + y) % 3 ? (light ? 0.85 : 0.62) : 0.06);
        draw(g, `M${x1 - 84}-52L${x1}-52`, 1.4, c(ink.cream, 0.8, 0.46));
        paperShop(g, x1 - 80);
        for (let x = x1 - 84, i = 0; x > from - 70; i++) {
          const w = 54 + ((i * 23) % 26);
          stepped(g, x - w, w, 66 + ((i * 31) % 22), TINTS[(i + 1) % 4], 5 + i);
          x -= w;
        }
        // The square in front of them.
        box(g, from, 0, RIGHT - from, 6, c(ink.stone, 0.8, 0.36));
        draw(g, `M${from} 0L${x1} 0M${x2} 0L${RIGHT} 0`, 0.6);
        for (const x of [-168, -330, -500, -690]) if (x > from) lampPost(g, x, 0, 44, 0.66);
        for (const i of BALCONIES.keys()) {
          const [side, z, floor] = BALCONIES[i];
          opening(g, side, z - 0.06 * z, z + 0.07 * z, STOREY[floor] - 32, STOREY[floor], light ? 0.95 : 0.5);
        }
      },
      moves: (g, now, from) => {
        const t = (now + BEFORE) % PICTURE_LOOP;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const since = t - DAY.twelve;
        const ends = 1 - smooth((t - DAY.winds + 1.6) / 1.4);
        /** How long the light has been at a place, as a share: from then on it is bright there, and somebody cheers. */
        const lit = (place: number, takes = 0.5) => smooth((since - REACHED[place]) / takes) * ends;

        // ── Over the roofs at the end of the lane ──
        const life = 3.8;
        for (const [i, [x, y, r, late]] of PALMS.entries()) {
          const u = (since - late) / life;
          rocket(g, [GATE.x + (x - GATE.x) * 0.4, -62], [x, y], r, u, PAPER[[0, 1, 3, 0, 2, 0][i]], i + 3, "palm");
          const shines = u * life - life * 0.3;
          if (light || shines <= 0 || shines > 1.3) continue;
          // For a second it lies on both sides of the lane.
          const [G, k] = [g.createRadialGradient(x, y, 20, x, y, 120), smooth(shines * 9) * (1 - smooth((shines - 0.2) / 1.1))];
          G.addColorStop(0, shine(mix(PAPER[[0, 1, 3, 0, 2, 0][i]], [255, 240, 214], 0.3), 0.3 * k));
          G.addColorStop(1, shine(PAPER[[0, 1, 3, 0, 2, 0][i]], 0));
          box(g, x - 120, -126, 240, 126, G);
        }
        // The clock over the gate goes round once, and strikes when its hand is at the top.
        const [cx, cy, a] = [GATE.x, GATE.foot - 29.4, (since / PICTURE_LOOP) * TAU];
        disc(g, cx, cy, 4.6, light ? c(ink.cream, 0.97) : "rgb(232,214,178)", 0.6);
        draw(g, `M${cx} ${cy}l0-2.2M${cx} ${cy}l${Math.sin(a) * 3.7} ${-Math.cos(a) * 3.7}`, 0.75, "rgb(50,42,74)");

        // ── Down in the lane, two of them have no window, and no need of one ──
        const spin = (t / 60) * TAU * 14;
        const turn = Math.cos(spin);
        const deep = 2;
        const [px, py] = spot((LEFT + RIGHTWARDS) / 2 + 8 + beat(3) * 15, FLOOR, deep);
        const joy = lit(FIRST);
        for (const s of turn > 0 ? [-1, 1] : [1, -1]) {
          const x = px + s * turn * 4;
          // The light is behind them, so their shadows come towards us.
          const out = (x - GATE.x) / (py - GATE.foot);
          const S = g.createLinearGradient(0, py, 0, 1);
          S.addColorStop(0, light ? "rgba(86,90,140,.5)" : "rgba(16,14,40,.85)");
          S.addColorStop(1, light ? "rgba(86,90,140,.1)" : "rgba(16,14,40,.25)");
          form(g, `M${x - 2} ${py}L${x + 2} ${py}L${x + 6 - out * py} 1L${x - 6 - out * py} 1Z`, S, 0);
        }
        for (const s of turn > 0 ? [-1, 1] : [1, -1]) somebody(g, px + s * turn * 4, py, (s * turn >= 0 ? -1 : 1) * 14.4, DANCERS[s > 0 ? 0 : 1], { near: 1.1 + joy * 0.7, far: 1, step: 0.3 + 0.3 * Math.abs(Math.sin(spin)) });

        // ── The net ──
        const up = (i: number) => {
          const { at: when } = NET[i];
          const wound = smooth((t - DAY.winds - i * 0.3) / 3.4);
          const u = Math.min(1, Math.max(0, (t - when) / 1.5));
          return wound > 0 ? 1 - wound : 1 - (1 - u) ** 1.6;
        };
        const people = (i: number) => {
          const { x, y, way, k } = seat(i);
          const thrown = NET.findIndex(({ a: one }) => one === i);
          const all = NET.flatMap(({ a: one, b, at: when }, j) => (one === i || b === i ? [{ throws: one === i, when, j }] : []));
          const busy = all.find(({ when, throws }) => t > when - (throws ? 1.2 : 0.2) && t < when + 1.8);
          const holds = all.some(({ j }) => up(j) > 0.96 || (all[0].j === j && up(j) > 0.02 && t < DAY.winds));
          const winds = t > DAY.winds && all.some(({ j, throws }) => throws && up(j) > 0.02 && up(j) < 0.99);
          const idle = 0.5 + 0.2 * beat(8 + (i % 4), i);
          const [side, z, floor] = BALCONIES[i];
          const [cheers, bright] = [lit(i, 0.4), lit(i)];
          let [near, far] = [holds ? 1.25 : idle, 0.4];
          // It is lifted beside the face, never before it.
          if (busy?.throws) near = t < busy.when - 0.2 ? 1.2 + 0.4 * smooth((t - busy.when + 1.2) / 0.9) : 1.6 - 0.6 * smooth((t - busy.when + 0.2) / 0.4);
          else if (busy) [near, far] = [1.6, 1.5];
          if (winds) [near, far] = [1.2 + 0.25 * Math.sin(t * 14), 1.2 - 0.25 * Math.sin(t * 14)];
          if (cheers > 0) far = far + (1.9 + 0.2 * beat(66, i) - far) * cheers;
          const waits = (i === 1 && t > DAY.basket + 2 && t < DAY.there + 1) || (i === 8 && t > DAY.basket - 1.5 && t < DAY.basket + 1.5);
          if (waits) far = 1.5;
          // The light has come: their room is bright, and the wall beside it.
          if (bright > 0.01 && !light) {
            const [wx, wy] = spot(side, STOREY[floor] - 16, z);
            glow(g, wx + way * 6 * k, wy, 32 * k, ink.lamp, 0.42 * bright);
            form(g, `${path([spot(side, STOREY[floor] - 32, z - 0.06 * z), spot(side, STOREY[floor] - 32, z + 0.07 * z), spot(side, STOREY[floor], z + 0.07 * z), spot(side, STOREY[floor], z - 0.06 * z)])}Z`, `rgba(255,214,144,${(0.72 * bright).toFixed(3)})`, 0.5);
          }
          const [feet, size] = [x + way * (8 + (busy?.throws ? 2 : 0)) * k, way * 29 * k];
          const lean = busy?.throws ? 0.03 : 0;
          somebody(g, feet, y, size, NEIGHBOURS[i], { near, far, lean, up: true });
          // Until it is thrown, the roll is in their hand.
          if (thrown >= 0 && t < NET[thrown].at && t > NET[thrown].at - 2.6) {
            const [hx, hy] = handOf(size, near, { lean });
            disc(g, feet + hx + way * k, y + hy, 2.6 * k, c(NET[thrown].tint, 0.95, 0.9), 0.4);
          }
          // Whoever has the first light holds it to the paper.
          if (i === FIRST && since > -3 && since < 0.6 && !light) {
            const [hx, hy] = hand(i);
            const near2 = smooth((since + 3) / 1) * (1 - smooth(since / 0.6));
            glow(g, hx, hy, 14, ink.lamp, 0.8 * near2);
            disc(g, hx, hy, 1.4 * near2, "rgb(255,244,214)", 0);
          }
          balcony(g, i);
        };
        const far = [...BALCONIES.keys()].sort((p, q) => BALCONIES[q][1] - BALCONIES[p][1]);
        for (const i of far) people(i);
        const sway = (i: number) => beat(6 + (i % 5), i * 2) * 0.9;
        /** What of each paper has its light, and where the light is just now. */
        const shares: { net: number; v1: number; v2: number }[] = [];
        const heads: { net: number; v: number }[] = [];
        if (since > 0 && ends > 0) for (const { net, start, end, takes } of PIECES) {
          const [one, other] = [(since - REACHED[start.place]) / takes, (since - REACHED[end.place]) / takes];
          const [p, q] = [Math.min(1, Math.max(0, one)), Math.min(1, Math.max(0, other))];
          const long = end.v - start.v;
          if (p + q >= 1) shares.push({ net, v1: start.v, v2: end.v });
          else {
            if (p > 0) shares.push({ net, v1: start.v, v2: start.v + long * p }), heads.push({ net, v: start.v + long * p });
            if (q > 0) shares.push({ net, v1: end.v - long * q, v2: end.v }), heads.push({ net, v: end.v - long * q });
          }
        }
        for (const i of [...NET.keys()].sort((p, q) => NET[p].thick - NET[q].thick)) {
          const [net, here] = [NET[i], heads.filter(({ net: n }) => n === i).map(({ v }) => v)];
          ribbon(g, net, up(i), sway(i), here);
          if (!light) for (const { net: n, v1, v2 } of shares) if (n === i) {
            // Paper that has its light glows: a wide soft line, and the paper itself once more.
            const line = Array.from({ length: 9 }, (_, k) => along(net, v1 + ((v2 - v1) * k) / 8, sway(i)));
            draw(g, path(line), net.thick * 5, shine(mix(net.tint, ink.lamp, 0.5), 0.13 * ends));
            draw(g, curled(net, v1, v2, sway(i), here), net.thick * 0.8, shine(mix(net.tint, [255, 240, 206], 0.46), ends));
          }
          for (const v of here) {
            const [x, y] = along(net, v, sway(i));
            if (!light) glow(g, x, y - 2.6, 10, [255, 224, 160], 0.8);
            disc(g, x, y - 2.6, 1.7, light ? c(ink.gold, 0.98) : "rgb(255,250,230)", light ? 0.3 : 0);
          }
        }
        const whole = 1 - smooth((t - DAY.winds + 0.6) / 0.8);
        for (const [i, { x, y, at: when, tint }] of KNOTS.entries()) {
          const [k, bright] = [smooth((t - when) / 0.4) * whole, lit(BALCONIES.length + i, 0.3)];
          if (k < 0.05) continue;
          if (!light && bright > 0.01) glow(g, x, y + 0.4, 8, ink.lamp, 0.6 * bright * k);
          disc(g, x, y + 0.4, (1.4 + 0.4 * bright) * k, light ? c(mix(mix(tint, ink.black, 0.3), ink.gold, bright), 0.95) : shine(mix(mix(tint, [40, 34, 70], 0.3), [255, 244, 214], bright), 1), 0.3);
        }
        // Something sweet for the neighbour, by the shortest way.
        const goes = smooth((t - DAY.basket) / (DAY.there - DAY.basket));
        if (t > DAY.basket - 1 && t < DAY.there + 1.4) {
          const [x, y] = along(NET[0], 1 - (0.02 + goes * 0.96), sway(0) + 3 * Math.sin(goes * Math.PI));
          at(g, x, y, 1.3, () => {
            if (!light) glow(g, 0, 6, 16, ink.lamp, 0.6);
            draw(g, "M0 0L-4.4 8M0 0L4.4 8", 0.7, c(ink.cream, 0.95, 0.9));
            form(g, "M-3.6 8.2C-3.4 5.4 3.4 5.4 3.6 8.2Z", c(ink.rose, 0.95, 0.95), 0.4);
            draw(g, "M0 5.8L0 3.2", 0.7, c(ink.cream, 0.98));
            if (!light) disc(g, 0, 2.6, 0.7, "rgb(255,240,190)", 0);
            form(g, "M-5 8L5 8L3.8 13L-3.8 13Z", c(ink.wood, 0.95, 0.9), 0.5);
            draw(g, "M-4.4 10.4L4.4 10.4", 0.4);
          }, beat(24) * 0.12);
        }
        confetti(g, 30, 176, since - 0.6, 13, 44, 128, -2, 5);
        flags(g, [EYE.x + LEFT - 2, -60], [EYE.x + LEFT - 82, -56], 5, t);
        if (from < -160) flags(g, [EYE.x + LEFT - 86, -62], [-250, -58], 8, t);
      },
    },
  };
};
