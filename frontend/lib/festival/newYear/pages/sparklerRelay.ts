import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { PICTURE_LOOP } from "../../stage";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const DECK = -8;
/** Where the light changes hands, along the mole, and where it is going. */
const POSTS = [-156, -76, 4, 84] as const;
const STARTS_AT = -236;
const WHEEL = { x: 184, y: -50, r: 32 };
/** The tubes sit on a circle of this size, and this is the place where somebody on the ground can reach one. */
const RIM = WHEEL.r * 0.72;
const REACHED = { x: WHEEL.x - RIM * Math.SQRT1_2, y: WHEEL.y + RIM * Math.SQRT1_2 };
/** Where the last one lights it, and where they run to, because one does. */
const [LIGHTS_AT, SAFE] = [154, 126];
/** Seconds: one leg after the other, then the wheel burns, then the dog brings the stick back to the start, and the wheel gets new tubes. */
const RUN = { leg: 4.6, lights: 23.2, burns: 25, dies: 43, stops: 45.4, dogLeaves: 45.6, dogArrives: 59.3, renews: 48, tube: 1.9 };
/** Whoever opens the page sees the last hand-over: the wheel burns nine seconds later. */
const BEFORE = 16;
const ROUNDS = 18;
const DOG = { starts: STARTS_AT + 19, waits: POSTS[2] + 17, ends: POSTS[3] - 13, takes: POSTS[3] - 4 };
/** The box with new tubes: it stands well away from the fire, and is carried to the wheel when that is out. */
const BOX = { home: 110, near: 148 };

/** One series: a small light is carried from hand to hand, and every hand has only one part of the way. The last one lights the big wheel. */
export const sparklerRelay: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, limb, pool, steam, guests, PAPER, sparkler, front, streamer } = midnight(look);
  const { form, draw, disc, plate, at } = pens;
  const wood = (k = 1) => c(ink.wood, 0.95 * k, 0.62 * k);
  const JETS: readonly Rgb[] = [ink.gold, ink.rose, ink.gold, ink.mint];

  const harbour = (g: Pen, from: number) => {
    sky(g, from, RIGHT, ink.night, pick([252, 224, 200], [112, 86, 150]), -26);
    stars(g, from, RIGHT, -52);
    const q = seeded(8);
    for (let x = -900, i = 0; x < 240; i++) {
      const w = 15 + q() * 16;
      if (x + w > from) at(g, 0, -27, 1, () => front(g, x, w, 15 + q() * 15, mix(ink.slate, ink.night, 0.5), i + 40, 0.36, 0.62));
      x += w + (q() < 0.2 ? 6 : 1);
    }
    mist(g, from, RIGHT, -64, -26, pick([250, 236, 226], [70, 60, 118]), pick(0.7, 0.44));
    // Water, with the lights of the other shore in it.
    const G = g.createLinearGradient(0, -27, 0, 2);
    G.addColorStop(0, light ? "rgb(206,222,238)" : "rgb(50,54,104)");
    G.addColorStop(1, light ? "rgb(170,198,226)" : "rgb(24,28,64)");
    box(g, from, -27, RIGHT - from, 29, G);
    for (let i = 0; i < 90; i++) {
      const [x, y, w] = [-890 + q() * 1120, -25 + q() ** 1.4 * 18, 3 + q() * 9];
      if (x > from) box(g, x, y, w, 0.5, light ? "rgba(255,255,255,.75)" : shine(q() < 0.4 ? ink.lamp : [120, 130, 200], 0.22));
    }
  };
  /** The moon looks on, and lies on the water in pieces. */
  const moon = (g: Pen, x: number, y: number) => {
    if (light) {
      disc(g, x, y, 9, "rgb(255,238,196)", 0);
      return;
    }
    glow(g, x, y, 30, [196, 200, 232], 0.26);
    disc(g, x, y, 8, "rgb(204,202,206)", 0);
    for (const [dx, dy, r] of [[-2.6, -2, 1.9], [2.4, 1.4, 1.4], [-0.6, 3.4, 1.1]] as const) disc(g, x + dx, y + dy, r, "rgba(168,164,176,.5)", 0);
    const q = seeded(31);
    for (let i = 0; i < 13; i++) {
      const [yy, half] = [-26.4 + i * 1.35, 2 + i * 0.6];
      for (const side of [-1, 1]) if (q() < 0.86) box(g, x + (side < 0 ? -half * (0.4 + q() * 0.7) : -half * 0.2 + q() * 2), yy + (side > 0 ? 0.3 : 0), half * (0.7 + q() * 0.7), 0.7, shine([222, 218, 220], 0.5 - i * 0.012));
    }
  };
  /** It rolls a little by itself, `turn` far. Whoever goes about (`way` from 1 to -1) is narrow for a moment. */
  const boat = (g: Pen, x: number, y: number, s: number, tint: Rgb, turn: number, way = 1) => at(g, x, y, s, () => {
    g.scale(Math.sign(way || 1) * Math.max(0.24, Math.abs(way)), 1);
    form(g, "M-13-3Q0-1 13-4L10 3L-10 3Z", c(tint, 0.92, 0.6), 0.5);
    draw(g, "M0-3L0-24", 1, wood());
    form(g, "M1.4-23Q11-13 9.4-6L1.4-5Z", c(ink.cream, 0.96, 0.5), 0.4);
    form(g, "M-1.4-20Q-8-11-7-6L-1.4-5Z", c(ink.cream, 0.9, 0.42), 0.4);
  }, turn);
  /** All of them ride at anchor, only one is on its way: over to the wheel and back. */
  const ANCHORED = [[-116, -20, 0.62, ink.rose], [-34, -17, 0.8, ink.blue], [-250, -18, 0.8, ink.gold], [-340, -21, 0.6, ink.rose], [-430, -17, 0.84, ink.mint], [-560, -20, 0.64, ink.blue], [-680, -18, 0.8, ink.gold]] as const;
  const SAILS = { from: 26, to: 134, leaves: 44, turns: 14 };
  const boats = (g: Pen, t: number, from: number) => {
    const roll = (rounds: number, late: number) => Math.sin((t / 60) * TAU * rounds + late);
    for (const [i, [x, y, s, tint]] of ANCHORED.entries()) if (x > from - 14) boat(g, x, y + roll(12 + (i % 3), i * 2 + 1) * 0.5, s, tint, roll(11 + (i % 4), i * 2.3) * 0.075);
    // It has the wind from behind on one way, and has to work a little on the other.
    const { from: near, to: far, leaves, turns } = SAILS;
    const goes = 0.5 - 0.5 * Math.cos((((t - leaves + PICTURE_LOOP) % PICTURE_LOOP) / PICTURE_LOOP) * TAU);
    const x = near + (far - near) * goes;
    const heads = Math.cos((smooth((t - turns + 1.2) / 2.4) - smooth((t - leaves + 1.2) / 2.4)) * Math.PI);
    boat(g, x, -21.4 + roll(14, 0) * 0.4, 0.62, ink.mint, 0.05 * heads + roll(13, 2) * 0.05, -heads);
    if (Math.abs(x - POSTS[3]) < 14) post(g, POSTS[3]);
  };
  /** The mole they run on: planks on piles. */
  const mole = (g: Pen, from: number) => {
    for (let x = -880; x < RIGHT; x += 22) if (x > from) (box(g, x, DECK + 3, 3.4, 9, wood(0.7)), box(g, x, 0.4, 3.4, 1, shine([20, 20, 50], light ? 0.12 : 0.4)));
    box(g, from, DECK - 1.6, RIGHT - from, 5, wood(0.9));
    box(g, from, DECK + 2.6, RIGHT - from, 1.4, wood(0.6));
    for (let x = -880; x < RIGHT; x += 6.6) if (x > from) box(g, x, DECK - 1.6, 0.5, 4.2, shine([40, 24, 40], light ? 0.24 : 0.4));
  };
  const post = (g: Pen, x: number) => {
    plate(g, x - 1.6, DECK - 51, 3.2, 51, 0.6, wood(0.96), 0.5);
    draw(g, `M${x} ${DECK - 49}l7 0`, 1.2, wood(0.96));
  };
  /** A paper lantern on each post. It is lit when the light has come by, and dark again when the burnt stick has. */
  const lantern = (g: Pen, x: number, on: number, tint: Rgb, turn: number) => {
    const y = DECK - 48;
    if (!light && on > 0.02) {
      pool(g, x + 7, DECK - 0.6, 24, ink.lamp, 0.42 * on, 4);
      glow(g, x + 7, y + 7, 17, mix(tint, ink.lamp, 0.5), 0.62 * on);
    }
    at(g, x + 7, y, 1, () => {
      draw(g, "M0 0L0 3", 0.5);
      disc(g, 0, 7.6, 5, light ? c(mix(ink.cream, tint, 0.35 + on * 0.6), 0.96) : shine(mix(mix(tint, [28, 30, 72], 0.66), mix(tint, [255, 232, 190], 0.36), on * 0.9), 1), 0.45, 5.4);
      for (const v of [4.6, 7.6, 10.6]) draw(g, `M${-4.4 + Math.abs(v - 7.6) * 0.3} ${v}Q0 ${v + 1.4} ${4.4 - Math.abs(v - 7.6) * 0.3} ${v}`, 0.35, shine(ink.black, 0.4));
      draw(g, "M0 13L0 16", 0.9, c(ink.rose, 0.95, 0.8));
    }, turn);
  };

  /** By day a ribbon is tied to it. It flies behind whoever has it, and over nobody's head. */
  const ribbon = (g: Pen, [x, y]: readonly [number, number], [dx, dy]: readonly [number, number], t: number, lit: number) => {
    if (light) streamer(g, [x, y], [x + dx, y + dy + Math.sin((t / 60) * TAU * 60) * 1.6], ink.rose, { slack: 2, curls: 1.8, width: 1.7, u: lit });
  };
  /** What is handed on: a stick with a star at its end. When it has burnt down (`lit` 0) it is black. */
  const stick = (g: Pen, x: number, y: number, [dx, dy]: readonly [number, number], t: number, lit: number) => {
    draw(g, `M${x} ${y}l${dx} ${dy}`, 0.8, wood(1.2));
    if (lit < 0.03) {
      draw(g, `M${x + dx * 0.3} ${y + dy * 0.3}l${dx * 0.7} ${dy * 0.7}`, 1, c(ink.black, 0.95, 0.95));
      return;
    }
    sparkler(g, x + dx, y + dy, (light ? 3.4 : 5.4) * lit, t, lit);
  };
  /** The dog looks to the right with `way` 1 and to the left with -1; between them it turns round. `px` is what its feet go by. */
  const dog = (g: Pen, x: number, way: number, runs: number, tail: number) => at(g, x, DECK - Math.abs(Math.sin((x / 22) * TAU)) * 2 * runs, 0.86, () => {
    g.scale(Math.sign(way || 1) * Math.max(0.35, Math.abs(way)), 1);
    const coat = c([206, 160, 104], 0.95, 0.88);
    const k = Math.sin((x / 22) * TAU) * runs;
    for (const [a, b] of [[-6, k * 5], [-4.6, -k * 5], [5, -k * 5], [6.4, k * 5]] as const) limb(g, `M${a}-6L${a + b * 0.5}-3.4L${a + b} 0`, 1.7, coat);
    form(g, "M-8-6C-9-11-4-12 1-11.6C6-12 9-11 8.6-7C5-4.6-5-4.4-8-6Z", coat, 0.5);
    draw(g, `M-8-9.6q${-3.4 - tail}-2 ${-3.6 - tail * 1.4}-${6.4 + tail}`, 1.8, coat);
    form(g, "M6-10C6-15 9-17.4 12-16.6L17-13.6C17.4-12 15-11 12-11.4C10-9 8-8.6 6-10Z", coat, 0.5);
    form(g, "M8.4-16.4C6.4-16 5.4-13 6.4-10.6C8.4-11 9.4-14 8.4-16.4Z", c([140, 92, 60], 0.95, 0.88), 0.4);
    disc(g, 12.4, -14.2, 0.6, "rgb(40,32,40)", 0);
    disc(g, 17, -13.2, 0.8, "rgb(40,32,40)", 0);
    draw(g, "M6.4-9.8L9-8.6", 1.5, c(ink.rose, 0.95, 0.9));
  });
  const MOUTH = [13, -10.2] as const;

  // ── The wheel ──
  /** How far it has turned: it gains speed, keeps it, and runs out. */
  const spunAt = (t: number) => {
    const [u, soft] = [Math.min(1, Math.max(0, (t - RUN.burns) / (RUN.stops - RUN.burns))), 0.14];
    const way = u < soft ? (u * u) / (2 * soft) : u > 1 - soft ? 1 - soft - ((1 - u) * (1 - u)) / (2 * soft) : u - soft / 2;
    return (way / (1 - soft)) * ROUNDS * TAU;
  };
  /** Where a spark is that left the tube `i` some time ago: it flies away against the way the wheel turns, gets slower, and sinks. */
  const flown = (t: number, i: number, ago: number, aside: number, fast: number) => {
    const e = spunAt(t - ago) + (i / 8) * TAU;
    const [cos, sin] = [Math.cos(e), Math.sin(e)];
    const far = (fast * (1 - Math.exp(-4.4 * ago))) / 4.4;
    const [dx, dy] = [sin * Math.cos(aside) + cos * Math.sin(aside), -cos * Math.cos(aside) + sin * Math.sin(aside)];
    return { x: WHEEL.x + cos * (RIM + 1) + dx * (4 + far), y: WHEEL.y + sin * (RIM + 1) + dy * (4 + far) + 26 * ago * ago, dx, dy };
  };
  const frame = (g: Pen) => {
    const { x, y } = WHEEL;
    draw(g, `M${x - 15} ${DECK}L${x} ${y}L${x + 15} ${DECK}M${x - 9.6} ${DECK - 16}L${x + 9.6} ${DECK - 16}`, 2.4, wood(1.1));
  };
  /** `fresh` tells which tubes are new; the others are burnt out. */
  const wheel = (g: Pen, turn: number, burning: number, fresh: (i: number) => boolean) => at(g, WHEEL.x, WHEEL.y, 1, () => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const tip = [Math.cos(a) * RIM, Math.sin(a) * RIM] as const;
      const next = [Math.cos(a + TAU / 8) * RIM, Math.sin(a + TAU / 8) * RIM] as const;
      draw(g, `M0 0L${tip[0]} ${tip[1]}M${tip[0]} ${tip[1]}L${next[0]} ${next[1]}`, 1.1, wood(1.1));
      if (light) form(g, `M0 0L${tip[0]} ${tip[1]}Q${(tip[0] + next[0]) * 0.62} ${(tip[1] + next[1]) * 0.62} ${next[0] * 0.5} ${next[1] * 0.5}Z`, c(PAPER[i % 6], 0.94), 0.4);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const tip = [Math.cos(a) * RIM, Math.sin(a) * RIM] as const;
      const good = burning > 0 || fresh(i);
      const [ox, oy] = [Math.sin(a) * 4, -Math.cos(a) * 4];
      draw(g, `M${tip[0] - ox} ${tip[1] - oy}L${tip[0] + ox} ${tip[1] + oy}`, 4);
      draw(g, `M${tip[0] - ox} ${tip[1] - oy}L${tip[0] + ox} ${tip[1] + oy}`, 3, good ? c(JETS[i % 4], 0.95, 0.72) : c([92, 86, 104], 0.95, 0.7));
    }
    disc(g, 0, 0, 3, c(ink.gold, 0.96, 0.7), 0.5);
  }, turn);
  const fire = (g: Pen, t: number, burning: number) => {
    const { x, y, r } = WHEEL;
    if (!light) {
      glow(g, x, y, r * 2, mix(ink.lamp, ink.gold, 0.5), 0.36 * burning);
      glow(g, x, y, r * 1.05, [255, 222, 160], 0.26 * burning);
    }
    // Every tube draws an arm behind it: by day it is coloured smoke.
    for (let i = 0; i < 8; i++) {
      const arm = Array.from({ length: 23 }, (_, k) => flown(t, i, (k / 22) * 0.36 * burning, 0.12, 118)).map(({ x: ax, y: ay }, k) => `${k ? "L" : "M"}${ax.toFixed(1)} ${ay.toFixed(1)}`);
      for (const [much, width] of [[23, 1], [15, 1.4], [8, 1.7]] as const) draw(g, arm.slice(0, much).join(""), light ? 1.6 : width, shine(light ? JETS[i % 4] : mix([255, 240, 200], JETS[i % 4], 0.2 + much * 0.03), (light ? 0.42 : 0.3) * burning));
    }
    if (light) return;
    const q = seeded(77);
    for (let i = 0; i < 8; i++) for (let k = 0; k < 30; k++) {
      const [late, aside, fast] = [q(), (q() - 0.3) * 0.7, 84 + q() * 76];
      const age = (t * 1.9 + late) % 1;
      const s = flown(t, i, age * 0.62, aside, fast * (0.4 + 0.6 * burning));
      const long = 0.7 + 3.4 * (1 - age) ** 2;
      draw(g, `M${s.x.toFixed(1)} ${s.y.toFixed(1)}l${(-s.dx * long).toFixed(1)} ${(-s.dy * long).toFixed(1)}`, 1 - age * 0.4, shine(mix([255, 250, 228], mix(JETS[i % 4], [255, 255, 255], 0.16), Math.min(1, age * 1.7)), burning * Math.min(1, (1 - age) * 1.8)));
    }
  };
  /** The wheel in the water: gold, rose and green, in pieces that never lie still. */
  const mirrored = (g: Pen, t: number, burning: number) => {
    const q = seeded(52);
    for (let i = 0; i < 84; i++) {
      const [u, v, w, own] = [q() + q() - 1, q(), q(), q()];
      const y = -26.4 + v * 16;
      const x = WHEEL.x - 2 + u * (34 + v * 12);
      const wide = (3 + w * 9) * (0.6 + v * 0.7);
      const flickers = 0.5 + 0.5 * Math.sin((t / 60) * TAU * (50 + Math.floor(own * 40)) + own * 20);
      box(g, x - wide / 2, y, wide, 0.7 + v * 0.6, shine(mix(JETS[i % 4], [255, 240, 200], light ? 0 : 0.24), (light ? 0.42 : 1) * burning * (1 - Math.abs(u) * 0.7) * (0.25 + 0.75 * flickers)));
    }
  };
  /** The side of somebody that looks at the wheel is warm. */
  const warmEdge = (g: Pen, x: number, half: number, high: number, k: number) => {
    if (light || k < 0.02) return;
    g.save();
    g.globalCompositeOperation = "source-atop";
    const G = g.createLinearGradient(x - half * 0.5, 0, x + half, 0);
    G.addColorStop(0, "rgba(255,196,110,0)");
    G.addColorStop(1, `rgba(255,206,124,${(0.85 * k).toFixed(3)})`);
    box(g, x - half * 0.5, DECK - high, half * 1.5, high, G);
    g.restore();
  };

  // ── Those who run ──
  const S = 25;
  const RUNNERS = [
    { who: guests[3], s: 17, from: STARTS_AT, to: POSTS[0] - 7 },
    { who: { coat: ink.blue, legs: ink.iron, hair: [176, 178, 188] as Rgb, hat: "cap", hatInk: ink.brick, scarf: ink.cream }, s: S, from: POSTS[0] + 6, to: POSTS[1] - 10 },
    { who: { ...guests[0], hair: [206, 208, 216] as Rgb }, s: S, from: POSTS[1] + 6, to: POSTS[2] - 10 },
    null,
    { who: guests[1], s: S, from: POSTS[3] + 9, to: LIGHTS_AT },
  ] as const;
  /** Nobody starts or stops at once. */
  const eased = (u: number) => u * 0.6 + u * u * (3 - 2 * u) * 0.4;
  const passed = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  /** Where the dog is, where it looks, and whether it runs. */
  const dogAt = (t: number) => {
    const turned = (when: number, long = 0.45) => Math.cos(Math.PI * passed(t, when, when + long));
    if (t < 13) return { x: DOG.starts + (DOG.waits - DOG.starts) * passed(t, 0.6, 12.4), way: t < 6 ? -turned(0) : turned(12.5), runs: t > 0.6 && t < 12.4 };
    if (t < 18.4) return { x: DOG.waits + (DOG.ends - DOG.waits) * eased(passed(t, 14.2, 18.4)), way: -turned(13.8), runs: t > 14.2 };
    if (t < RUN.dogLeaves) return { x: DOG.ends + (DOG.takes - DOG.ends) * passed(t, 43, 44.4), way: turned(45.1), runs: t > 43 && t < 44.4 };
    return { x: DOG.takes + (DOG.starts - DOG.takes) * passed(t, RUN.dogLeaves, RUN.dogArrives), way: -1, runs: t < RUN.dogArrives };
  };
  const dogPasses = (x: number) => RUN.dogLeaves + ((DOG.takes - x) / (DOG.takes - DOG.starts)) * (RUN.dogArrives - RUN.dogLeaves);
  const tubes = (g: Pen, x: number, up: number) => {
    for (let i = 0; i < 5; i++) draw(g, `M${x - 5 + i * 2.6} ${DECK - 5 - up}l${(i % 3) - 1}-6`, 2, c(JETS[i % 4], 0.95, 0.66));
    plate(g, x - 7, DECK - 7 - up, 14, 7, 0.6, wood(1), 0.5);
  };
  const FIRE_AT = STARTS_AT - 13;
  const basket = (g: Pen) => {
    draw(g, `M${FIRE_AT - 5} ${DECK}l3-11M${FIRE_AT + 5} ${DECK}l-3-11M${FIRE_AT} ${DECK - 9}l0 9`, 1.1, c(ink.iron, 0.95, 0.8));
    form(g, `M${FIRE_AT - 5.6} ${DECK - 17}l11.2 0l-2.4 7l-6.4 0Z`, c(ink.iron, 0.95, 0.8), 0.5);
  };

  return {
    beside: {
      view: (g, from) => {
        harbour(g, from);
        moon(g, 92, -90);
        mole(g, from);
        for (const x of [...POSTS, -320, -410, -500, -620, -740]) if (x > from) post(g, x);
        for (const x of [-320, -410, -500, -620, -740]) if (x > from) lantern(g, x, 1, PAPER[Math.abs(x / 10) % 4], 0);
        for (const [x, s, who, k] of [[-352, 22, 6, 1.4], [-366, 15, 5, 1.7], [-440, 22, 2, 0.4], [-452, 22, 7, 0.4], [-570, -22, 0, 0.4], [-660, 22, 6, 1.2]] as const) if (x > from) somebody(g, x, DECK, s, guests[who], { near: k, far: 0.3, step: k < 0.5 ? 0.4 : 0.1 });
        if (from < FIRE_AT) basket(g);
        // Sand, because somebody has thought of that.
        plate(g, 210, DECK - 12, 11, 12, 1.6, c(ink.rose, 0.92, 0.5), 0.5);
        for (const v of [-9, -3]) draw(g, `M210 ${DECK + v}l11 0`, 0.8, c(ink.iron, 0.9, 0.7));
      },
      moves: (g, now, from) => {
        const t = (now + BEFORE) % PICTURE_LOOP;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const burning = smooth((t - RUN.burns + 0.7) / 1.8) * (1 - smooth((t - RUN.dies) / 2.4));
        /** The time since somebody began to put new tubes into the wheel: that goes on while the next light is already on its way. */
        const since = (t - RUN.renews + PICTURE_LOOP) % PICTURE_LOOP;
        const nth = Math.min(8, Math.floor(since / RUN.tube));
        const within = nth < 8 ? since - nth * RUN.tube : 9;
        const byHand = t < RUN.burns || t > RUN.renews ? ((nth + (nth < 8 ? smooth(within / 0.7) : 0)) / 8) * TAU : 0;

        boats(g, t, from);
        if (burning > 0.01) {
          mirrored(g, t, burning);
          if (!light) pool(g, WHEEL.x, DECK, 86, ink.lamp, 0.62 * burning, 5);
        }
        frame(g);
        const turn = spunAt(t) + byHand;
        wheel(g, turn, burning, (i) => t < RUN.burns ? since > ((10 - i) % 8) * RUN.tube + 1.2 : t > RUN.renews && since > ((10 - i) % 8) * RUN.tube + 1.2);
        if (burning > 0.01) fire(g, t, burning);

        POSTS.forEach((x, i) => {
          const [on, off] = [(i + 1) * RUN.leg, dogPasses(x + 7)];
          lantern(g, x, smooth((t - on + 0.3) / 0.7) * (1 - smooth((t - off) / 0.8)), PAPER[(i + 1) % 4], beat(12, i) * 0.05 + 0.1 * Math.exp(-Math.max(0, t - off)) * (t > off ? Math.sin((t - off) * 7) : 0));
        });
        // Where it begins there is a fire.
        if (from < FIRE_AT) {
          if (!light) glow(g, FIRE_AT, DECK - 20, 22, ink.lamp, 0.7);
          else steam(g, FIRE_AT, DECK - 18, 22, t, 14, 1);
          if (!light) for (const [dx, h, late] of [[-2.4, 7, 0], [0.4, 10, 2], [2.8, 6, 4]] as const) form(g, `M${FIRE_AT + dx - 2} ${DECK - 17}Q${FIRE_AT + dx - 1.6} ${DECK - 19 - h * 0.4} ${FIRE_AT + dx + beat(70, late)} ${DECK - 17 - h * (0.8 + 0.2 * beat(90, late))}Q${FIRE_AT + dx + 2} ${DECK - 19 - h * 0.3} ${FIRE_AT + dx + 2} ${DECK - 17}Z`, "rgb(255,196,104)", 0);
        }

        // ── Those who run, and those who wait ──
        const leg = Math.floor(t / RUN.leg);
        const lit = t < 28 ? (t < 0.4 ? smooth(t / 0.4) : 1 - smooth((t - 26) / 2)) : 0;
        const [dogX, dogWay, dogRuns] = ((d) => [d.x, d.way, d.runs] as const)(dogAt(t));
        RUNNERS.forEach((one, i) => {
          if (!one) {
            if (dogX < from) return;
            pool(g, dogX, DECK, 11, pick([86, 100, 158], [10, 12, 34]), 0.4, 1.8);
            const carries = (t > 13.8 && t < 18.4) || t > 44.8;
            if (carries && t < 40) ribbon(g, [dogX + (MOUTH[0] + 5) * dogWay, DECK + MOUTH[1] - 2], [-11 * dogWay, 9], t, lit);
            dog(g, dogX, dogWay, dogRuns ? 1 : 0, dogRuns ? 0 : 0.7 + 0.7 * beat(burning > 0.2 ? 150 : 50));
            warmEdge(g, dogX + 6, 10, 18, burning * 0.8);
            if (carries) stick(g, dogX + MOUTH[0] * dogWay, DECK + MOUTH[1], [6.4 * dogWay, t > 40 ? 0.6 : -3], t, t > 40 ? 0 : lit);
            return;
          }
          const { who, s, from: a, to: b } = one;
          const starts = i * RUN.leg;
          const u = i === 4 ? passed(t, starts, RUN.lights) : passed(t, starts, starts + RUN.leg);
          let [px, way, near, far] = [a + (b - a) * eased(u), 1, 0.2, 0.15];
          let [walks, lean] = [u > 0 && u < 1 ? 1 : 0, 0];
          const has = i === 4 ? t >= starts && t < 44.8 : t >= starts && t < starts + RUN.leg;
          if (u > 0 && u < 1) {
            // They take it behind them, and then they hold it before them.
            near = -0.8 + 2.1 * smooth((t - starts) / 0.5);
            lean = 0.03;
          } else if (u === 0 && leg === i - 1) near = -0.8 * smooth((t - starts + 1.4) / 0.6);
          if (i < 4 && u === 1) {
            const back = passed(t, 46 + i * 0.4, 56);
            px = b + (a - b) * back;
            way = back > 0 && back < 1 ? -1 : 1;
            walks = back > 0 && back < 1 ? 0.6 : 0;
            const joy = burning * (0.12 * beat(60, i));
            [near, far] = [0.2 + burning * 1.4 + joy, 0.15 + burning * 1.3 - joy];
          }
          if (i === 4 && t >= RUN.lights) {
            // Light it, run, look; and later there is work to do.
            const [runsOff, meets, comes] = [passed(t, 24.6, 26.2), passed(t, 42.8, 44.2), passed(t, 45.6, 47.9)];
            px = LIGHTS_AT + (SAFE - LIGHTS_AT) * smooth(runsOff) + (BOX.home - 9 - SAFE) * smooth(meets) + (REACHED.x + 3 - BOX.home) * smooth(comes);
            way = (runsOff > 0 && runsOff < 1) || (t > 42.8 && t < 45.2) ? -1 : 1;
            walks = runsOff > 0 && runsOff < 1 ? 1 : (meets > 0 && meets < 1) || (comes > 0 && comes < 1) ? 0.7 : 0;
            near = t < 24.6 ? 1.3 : t < 42.8 ? 0.9 + burning * 0.8 + burning * 0.1 * beat(60) : t < 45 ? 0.7 : 0.4;
            far = t > 26 && t < 42.8 ? burning * (1.6 - 0.1 * beat(60)) : 0.2;
          }
          const works = i === 4 && (t > RUN.renews || t < 10);
          if (works) {
            const goes = passed(since, 8 * RUN.tube + 0.3, 8 * RUN.tube + 6);
            px = REACHED.x - 6 + (a - REACHED.x + 6) * smooth(goes);
            way = goes > 0 && goes < 1 ? -1 : 1;
            walks = goes > 0 && goes < 1 ? 0.7 : 0;
            // One hand turns the wheel or puts a tube on it, the other one is in the box.
            near = nth < 8 ? (within < 0.7 ? 1.9 - 0.5 * smooth(within / 0.7) : 0.7 + 0.95 * smooth((within - 0.7) / 0.5)) : 0.3;
            far = nth < 8 ? -0.7 + 0.5 * Math.abs(within - 0.6) : 0.1;
          }
          if (px < from - 10) return;
          const phase = (px / (walks === 1 ? 17 : 11) / (s / S)) * TAU;
          const step = walks ? walks * Math.sin(phase) : 0.12;
          const hop = walks === 1 ? Math.abs(Math.cos(phase)) * 1.4 : 0;
          // The box is before them for as long as it is on its way.
          let carried = 0;
          if (i === 4 && walks === 0.7 && t > 45.2 && (px < BOX.near - 9 || way < 0)) carried = way > 0 ? smooth((t - 45.6) / 0.3) * smooth((BOX.near - 9 - px) / 3) : 0;
          if (i === 4 && works && way < 0) carried = smooth((BOX.near + 9 - px) / 3) * smooth((px - BOX.home - 9) / 3);
          if (i === 4) {
            const boxAt = t < 45.2 && !(works && t < 10) ? BOX.home : way > 0 && t > 45.2 ? Math.min(BOX.near, Math.max(BOX.home, px + 9)) : works && way < 0 ? Math.max(BOX.home, Math.min(BOX.near, px - 9)) : works && nth < 8 ? BOX.near : BOX.home;
            tubes(g, boxAt, 6 * carried);
          }
          if (carried > 0.05) [near, far] = [0.75, 0.6];
          else if (walks && !has) [near, far] = [0.2 + 0.5 * step, 0.2 - 0.5 * step];
          else if (walks) far = 0.2 - step * 0.8;
          const [hx, hy] = handOf(s * way, near, { lean });
          if (has) ribbon(g, [px + hx, DECK - hop + hy], [-20 * way, 2], t, lit);
          somebody(g, px, DECK - hop, s * way, who, { step, lean, near, far });
          warmEdge(g, px, s * 0.3, s + 8, burning * Math.max(0, 1 - Math.abs(WHEEL.x - px) / 190));
          if (has) stick(g, px + hx, DECK - hop + hy, [(near < 0 ? -2 : 3) * way * (s / S), -6.4 * (s / S)], t, lit);
          if (works && nth < 8 && within > 0.7 && within < 1.2) draw(g, `M${px + hx} ${DECK + hy + 3}l1.4-7`, 3, c(JETS[(10 - nth) % 4], 0.95, 0.72));
        });
        // It is held to the fuse, and that takes a moment.
        if (t > RUN.lights + 0.5 && t < RUN.burns) sparkler(g, REACHED.x + 1, REACHED.y - 1, 2 + 4 * passed(t, RUN.lights + 0.5, RUN.burns), t);
        // Over the town, far away, a small comet now and then.
        for (const [i, [cx, late]] of ([[30, 1.2], [-60, 5], [-170, 8.6], [-300, 3], [-470, 6.4], [-640, 10]] as const).entries()) {
          const p = (t - RUN.burns - late) / 2.6;
          if (p <= 0 || p >= 1 || cx < from) continue;
          const on = (v: number) => `${(cx + v * 26).toFixed(1)} ${(-50 - Math.sin(Math.min(1, v) * Math.PI * 0.62) * 34).toFixed(1)}`;
          const tail = Math.max(0, p - 0.3);
          const alive = smooth((1 - p) * 2.4) * 0.8;
          for (let k = 0; k < 6; k++) draw(g, `M${on(tail + ((p - tail) * k) / 6)}L${on(tail + ((p - tail) * (k + 1)) / 6)}`, 0.5 + k * 0.12, shine(light ? PAPER[i % 4] : mix(PAPER[i % 4], [255, 246, 220], k / 7), alive * (0.15 + k * 0.16)));
        }
      },
    },
  };
};
