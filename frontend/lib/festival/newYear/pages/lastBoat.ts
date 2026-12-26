import type { MakeOwnPage } from "../../costume";
import { edgeLight, type EdgeLight } from "../../edgeLight";
import { handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const HORIZON = -50;
/** The quay: its edge and its top. The ferry lies a little deeper, with her bow just before it. */
const QUAY = { x: 80, y: -14 };
const FLOAT = -8;
const BERTH = QUAY.x - 13;
/** Her foredeck, where the gangway begins, and the door they all come out of, counted from her bow. */
const DECK = { x: BERTH - 9, y: FLOAT - 23 };
const DOOR = { x: -32, w: 13, h: 28.6 };
/** When it is open: for the captain, for the one who unties her, and for all who come home. */
const OPEN = [[2.5, 4.5], [18.1, 23.6], [43.5, 50.4]] as const;
const CABIN = BERTH + DOOR.x + DOOR.w / 2;
const FOOT = 91;
/** On wide pages one sees where she turns round. */
const FAR = -330;
/** Seconds: a child waits before a dark ship, whoever turned off the lights comes last, and at midnight the ship answers. Then she goes over once more, and brings the others. */
const DAY = { captain: 3.2, meets: 5.9, twelve: 9, answers: 10, home: 18.4, unties: 18.6, leaves: 24.4, there: 32.8, turns: 33.2, lands: 45, first: 47, each: 2.3, dark: 56.5 };
/** Who waits where, who comes to them, and when they are there again with their lantern. */
const PAIRS = [{ x: 166, waits: 0, comes: 1, tint: 2, enters: 29 }, { x: 136, waits: 6, comes: 5, tint: 3, enters: 27.6 }] as const;
/** Nobody stands nearer to anybody than this. */
const APART = 12.5;
const CHILD = { waits: 111, sits: 99.4, enters: 26 };
const PACE = 30;
/** Every evening, whatever evening it is, somebody has to go out with the dog. */
const WALK = { x: 91, comes: 21.4, sits: 28.2, goes: 39.4, pace: 24 };
const LAMP_POST = 180;
/** How tall they are: hers is the measure for the ship, because all of them have to go through her door. */
const [TALL, CAPTAIN, SMALL] = [24, 26, 17];

/** Follow: the last boat of the year. Everybody on the quay waits for somebody, and the smallest one waits longest. */
export const lastBoat: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, pool, window, cord, guests, PAPER, words, rocket, lampPost, flags } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const DARK: Rgb = pick([86, 100, 168], [10, 12, 44]);
  const water = pick<Rgb>([140, 176, 208], [24, 36, 88]);
  const GLOW: Rgb = [255, 176, 104];
  const small = { coat: ink.gold, legs: ink.black, hair: [150, 70, 44] as Rgb, hat: "bobble", hatInk: ink.mint, scarf: ink.rose } as const;
  const captain = { coat: pick([54, 62, 104], [64, 74, 130]) as Rgb, legs: ink.black, hair: [186, 188, 198] as Rgb, hat: "cap", hatInk: ink.cream, scarf: ink.cream } as const;
  const mate = { coat: ink.slate, legs: ink.black, hair: [66, 46, 40] as Rgb, hat: "cap", hatInk: ink.black } as const;
  const stroller = { coat: ink.brick, legs: ink.slate, hair: [196, 198, 208] as Rgb, hat: "hood", scarf: ink.mint } as const;
  const inLight = edgeLight();
  /** Somebody in the light of a lantern before them: it is on their face and on their coat, and behind them it is night. */
  const byLantern = (g: Pen, x: number, y: number, s: number, clothes: Clothes, pose: Pose, k = 1, tint: Rgb = GLOW) => {
    const tall = Math.abs(s);
    const lit: EdgeLight = { lamp: tint, dark: DARK, side: s < 0 ? -1 : 1, wide: 0.9, edge: pick(0.3, 0.95) * k, shade: pick(0.1, 0.46), wash: pick(0.06, 0.26) * k };
    inLight(g, [x - tall * 0.7, y - tall - 6, tall * 1.4, tall + 9], (p) => somebody(p, x, y, s, clothes, pose), lit);
  };

  /** A paper lantern on a stick, held at x, y. */
  const lantern = (g: Pen, x: number, y: number, way: number, tint: Rgb, sway: number, k = 1, bright = 1) => {
    const [tx, ty] = [x + way * 8.4 * k, y - 10.4 * k];
    const stick = `M${x - way * 1.8} ${y + 2.6}L${tx} ${ty}`;
    at(g, tx, ty, k, () => {
      if (!light) (glow(g, 0, 6.4, 24, mix(tint, ink.lamp, 0.5).map(Math.round), 0.66 * bright), glow(g, 0, 6.4, 10, [255, 240, 206], 0.5 * bright));
    }, sway);
    // The stick is nearer to the light than anything, so one sees it by night as well.
    draw(g, stick, 1.6, c(DARK, 0.7, 0.9));
    draw(g, stick, 0.9, light ? c(ink.wood, 1) : "rgb(206,150,104)");
    at(g, tx, ty, k, () => {
      draw(g, "M0 0L0 1.8", 0.5);
      disc(g, 0, 6.4, 4.6, light ? c(tint, 0.95) : `rgb(${mix(tint, [255, 176, 84], 0.5).map(Math.round)})`, 0.45, 4.8);
      // The flame is in its middle: paper is palest there and glows like an orange at its edge.
      if (!light) (glow(g, 0, 7, 5.4, [255, 244, 204], 0.62 + 0.38 * bright), glow(g, 0, 7.4, 2.6, [255, 252, 236], 0.9 * bright));
      for (const v of [-1.8, 1.8]) draw(g, `M${v} 2.2Q${v * 2.1} 6.4 ${v} 10.8`, 0.4, shine([120, 50, 40], 0.4));
      for (const v of [1.2, 10.6]) plate(g, -1.8, v, 3.6, 1.2, 0.3, c(ink.black, 0.95), 0.2);
    }, sway);
    disc(g, x, y, 1.2, c(ink.skin, 0.95, 0.95), 0.3);
  };

  /** A small dog that looks to where `way` goes. `sits` from 0 to 1, `runs` moves its legs and `wags` its tail. */
  const dog = (g: Pen, x: number, y: number, way: number, sits: number, runs: number, wags: number) => at(g, x, y, 1, () => {
    g.scale(way, 1);
    const fur = c([186, 118, 72], 0.95, 0.74);
    for (const [v, s] of [[-3.4, 1], [2.6, -1], [-2.4, -1], [3.4, 1]] as const) if (!(sits > 0.5 && v < 0)) (draw(g, `M${v} -3.6L${v + runs * s * 1.8} 0`, 1.9), draw(g, `M${v} -3.6L${v + runs * s * 1.8} 0`, 1.2, fur));
    at(g, 2.6, -4, 1, () => {
      const tail = `M-6.6 ${-1 + sits}q-2.8-1.4 ${-2.6 + wags} -4.6`;
      draw(g, tail, 2);
      draw(g, tail, 1.3, fur);
      form(g, "M-7.4 1.4C-8.4-2-6-3 0-2.8C1.6-2.8 2.4-1 1.6 1.6Z", fur, 0.45);
    }, -0.62 * sits);
    // Its head stays where it is, whether it sits or stands.
    at(g, 3.4, -7.2 - sits * 2.4, 1, () => {
      draw(g, "M-1.2 3L.2.6", 3.4);
      draw(g, "M-1.2 3L.2.6", 2.6, fur);
      form(g, "M-2.2-1.6C-1.4-3.6 1-3.6 2-2.2L5-1.2C5.4-.2 4.6.6 3 .8C.6 1.4-2 1.2-2.2-1.6Z", fur, 0.45);
      form(g, "M-1.8-2.6C-3.6-2-3.6.8-2.6 1.6C-1.2 1-.8-1.4-1-2.8Z", c([120, 72, 46], 0.95, 0.8), 0.35);
      disc(g, 5, -0.9, 0.6, c(ink.black, 1, 1), 0);
      disc(g, 1.4, -1.6, 0.45, c(ink.black, 1, 1), 0);
    });
  });

  // ── The ship ──
  /** How she is drawn: `lit` says how much light is behind a window at x, `string` how far the lamps on her line have come, from the bow to the stern. */
  type Ship = { t: number; waves: number; lit: (v: number) => number; string: number; sparks: number; tint: Rgb };
  const ferry = (g: Pen, x: number, { t, waves, lit, string, sparks, tint }: Ship) => at(g, x, FLOAT + waves, 1, () => {
    const some = (lit(-120) + lit(-60) + lit(-20)) / 3;
    // Paint is only white where there is light: a dark ship is as blue as the night.
    const white = c(mix(ink.cream, [78, 92, 178], pick(0, 0.86 - 0.42 * some)), 0.98, 0.5 + 0.06 * some);
    const red = c(ink.rose, 0.92, 0.42 + 0.12 * some);
    const G = g.createLinearGradient(-120, 0, -104, 0);
    G.addColorStop(0, red);
    G.addColorStop(1, c(mix(ink.rose, DARK, 0.5), 0.92, 0.4));
    form(g, "M-122-52L-119.6-79L-104-79L-104-52Z", G, 0.55);
    box(g, -120.4, -72, 16, 4.6, white);
    draw(g, "M-60-74L-60-88M-66-82L-54-82", 1.2, c(ink.iron, 0.95, 0.6));
    // One high deck, and the bridge on it: whoever is on board can stand in both.
    form(g, "M-88-52L-86-75L-42-75L-36-52Z", white, 0.55);
    for (let i = 0; i < 3; i++) window(g, -82.6 + i * 13.4, -71.4, 11.4, 9.6, 0.05 + 0.8 * lit(-80 + i * 13));
    plate(g, -91, -77.6, 53, 3, 0.8, red, 0.45);
    // A boat for the boat.
    draw(g, "M-150-53l0-9M-130-53l0-9", 0.9, c(ink.iron, 0.9, 0.6));
    form(g, "M-155-61.4L-125-61.4C-126-55.4-131-54.4-140-54.4C-149-54.4-154-55.4-155-61.4Z", red, 0.5);
    draw(g, "M-154.6-60.2L-125.4-60.2", 1, white);
    plate(g, -160, -53, 144, 31, 1, white, 0.55);
    draw(g, "M-159-49.6L-17-49.6", 0.5, shine(DARK, 0.25));
    for (let i = 0; i < 7; i++) {
      const [wx, k] = [-154 + i * 17, lit(-154 + i * 17)];
      window(g, wx, -45, 13, 13, 0.05 + 0.86 * k);
      // They have not waited for land with their hats.
      if (i % 3 !== 1 && t > 34 && t < 51 + i * 0.4 && k > 0.5) {
        const hx = wx + 6.5 + Math.sin((t / 60) * TAU * 12 + i) * 1.4;
        inside(g, `M${wx}-52l13 0l0 20l-13 0Z`, () => {
          form(g, `M${hx - 3.4}-31C${hx - 3.4}-35.4 ${hx + 3.4}-35.4 ${hx + 3.4}-31Z`, light ? c(ink.plum, 0.7) : "rgb(82,52,72)", 0);
          disc(g, hx, -37, 2.5, light ? c(ink.plum, 0.7) : "rgb(82,52,72)", 0);
          form(g, `M${hx - 2.4}-38.6L${hx}-44.2L${hx + 2.4}-38.6Z`, c(PAPER[i % 6], 0.95, 0.8), 0);
        });
      }
      draw(g, `M${wx + 6.5} -45l0 13`, 0.5, shine(DARK, 0.4));
    }
    draw(g, "M-15-23L-15-32L-5-32", 0.8, c(ink.iron, 0.9, 0.6));
    // The hull.
    const H = g.createLinearGradient(0, -23, 0, 1);
    H.addColorStop(0, c(mix(ink.blue, ink.night, 0.2), 0.95, 0.5 + 0.1 * some));
    H.addColorStop(1, c(mix(ink.blue, DARK, 0.5), 0.95, 0.5));
    form(g, "M-172-23L-6-23L0-15L-4 1L-160 1C-168-4-171-12-172-23Z", H, 0.6);
    form(g, "M-168.6-5L-2.4-5L-4 1L-160 1C-164-1-167-3-168.6-5Z", c([176, 60, 76], 0.92, 0.42), 0);
    draw(g, "M-171-19L-3-19", 1.3, white);
    words(g, "LITTLE STAR", -48, -12, 6.4, light ? "#fffaf0" : `rgb(${mix([150, 156, 206], [255, 238, 206], some).map(Math.round)})`);
    draw(g, "M-91-12a3 3 0 1 0 6 0a3 3 0 1 0-6 0", 1.7, c([226, 86, 70], 0.98, 0.6));
    // What opens in the sky lies on her roofs for a moment.
    if (sparks > 0.02) {
      const edge = shine(mix(tint, [255, 250, 230], 0.4), sparks);
      draw(g, "M-159.6-53.4L-88-53.4M-36-53.4L-16.4-53.4M-91-78L-38-78M-119.6-79.2L-104-79.2", 1.1, edge);
      if (!light) glow(g, -60, -56, 60, tint.map(Math.round), 0.16 * sparks);
    }
    // Her line, from the bow over the mast to the stern: lamps by night, and by day all the flags she has.
    const from = 2 - 170 * string;
    const bow = [-5, -32] as const;
    const mast = [-60, -87] as const;
    const stern = [-166, -25] as const;
    const line = (on: boolean) => {
      if (light && on) (flags(g, bow, mast, 4, t, 8), flags(g, mast, stern, 9, t, 8));
      else if (light) draw(g, `M${bow.join(" ")}Q${(bow[0] + mast[0]) / 2} ${(bow[1] + mast[1]) / 2 + 8} ${mast.join(" ")}Q${(stern[0] + mast[0]) / 2} ${(stern[1] + mast[1]) / 2 + 18} ${stern.join(" ")}`, 0.5, c(ink.line, 0.7));
      else (cord(g, bow, mast, 4, on ? t : null, { every: 7, tints: on ? CANDLES : [[96, 108, 160]] }), cord(g, mast, stern, 9, on ? t : null, { every: 7, tints: on ? CANDLES : [[96, 108, 160]] }));
    };
    if (string < 1) inside(g, `M-190-100L${from} -100L${from} 0L-190 0Z`, () => line(false));
    if (string > 0) inside(g, `M${from} -110L14-110L14 0L${from} 0Z`, () => line(true));
    const top = smooth((string - 0.34) / 0.05);
    if (!light && top > 0) (glow(g, -60, -88, 11, [255, 240, 220], 0.9 * top), disc(g, -60, -88, 1.6, "rgb(255,250,236)", 0));
    // She has a voice, too.
    for (const [since, strong] of [[DAY.answers + 2.6, 1], [DAY.answers + 4.2, 0.8]] as const) {
      const u = (t - since) / 3;
      if (u > 0 && u < 1) for (let i = 0; i < 5; i++) disc(g, -112 - u * 16 - i * 2 + Math.sin(i * 2.4) * 4 * u, -81 - u * (10 + i * 4), 1.6 + u * (4 + i), shine(pick([255, 255, 255], [196, 200, 236]), 0.42 * strong * (1 - u)), 0);
    }
    const steams = smooth((t - 22) / 2) * (1 - smooth((t - 46) / 3));
    if (steams > 0) for (let i = 0; i < 5; i++) {
      const u = ((t / 60) * 14 + i / 5) % 1;
      disc(g, -112 - u * 24, -80 - u * 17, 2.2 + u * 5.6, shine(pick([170, 176, 200], [120, 128, 180]), 0.3 * (1 - u) * steams), 0);
    }
  }, Math.sin((t / 60) * TAU * 10) * 0.004);
  /** The door in her side, `open` from 0 to 1. Whoever stands in it is painted before its leaf slides over them. */
  const cabin = (g: Pen, bow: number, waves: number, open: number, warm: number, who?: () => void) => {
    const [x, y] = [bow + DOOR.x, FLOAT - 23 + waves];
    box(g, x, y - DOOR.h, DOOR.w, DOOR.h, light ? `rgb(${mix([84, 92, 140], [255, 226, 170], warm * 0.7).map(Math.round)})` : `rgb(${mix([20, 22, 58], [255, 212, 140], warm).map(Math.round)})`);
    who?.();
    const leaf = DOOR.w * (1 - open * 0.86);
    if (leaf > 1) {
      plate(g, x, y - DOOR.h, leaf, DOOR.h, 0.4, c(ink.blue, 0.8, 0.44), 0.5);
      if (open < 0.4) disc(g, x + leaf / 2, y - 21, 2.6, light ? c(ink.cream, 0.9) : `rgb(${mix([30, 34, 74], [255, 212, 140], warm).map(Math.round)})`, 0.4);
    }
    draw(g, `M${x} ${y}l0 ${-DOOR.h}l${DOOR.w} 0l0 ${DOOR.h}`, 0.7);
  };
  /** A few long threads of gold that hang down like the branches of a willow. `p` is its age, from 0 to 1. */
  const willow = (g: Pen, x: number, y: number, r: number, p: number, tint: Rgb, seed: number) => {
    const q = seeded(seed);
    const [open, alive] = [1 - (1 - p) ** 2.2, smooth((1 - p) * 2.2)];
    glow(g, x, y + r * 0.3, r * 1.8, tint.map(Math.round), 0.3 * alive * smooth(p * 10));
    for (let i = 0; i < 17; i++) {
      const a = -Math.PI * (0.02 + (0.96 * (i + q() * 0.6)) / 16.6);
      const far = r * (0.62 + q() * 0.42);
      const on = (v: number) => [x + Math.cos(a) * far * v, y + Math.sin(a) * far * 0.8 * v + v * v * r * (0.3 + p * 1.5)] as const;
      const start = Math.max(0, open - 0.78);
      for (let k = 0; k < 5; k++) {
        const [v, w] = [start + ((open - start) * k) / 5, start + ((open - start) * (k + 1)) / 5];
        draw(g, `M${on(v).map((n) => n.toFixed(1)).join(" ")}L${on(w).map((n) => n.toFixed(1)).join(" ")}`, 0.55 + k * 0.08, shine(mix(tint, [255, 244, 206], k / 6), alive * (0.2 + k * 0.17)));
      }
      const [ex, ey] = on(open);
      disc(g, ex, ey, 0.8, shine([255, 248, 222], alive * (0.55 + 0.45 * Math.sin(p * 36 + i * 2))), 0);
    }
  };

  // ── Where they wait ──
  const shore = (g: Pen, from: number) => {
    const q = seeded(23);
    for (const [k, high, tint] of [[0.6, 1.5, mix(ink.night, ink.plum, 0.6)], [1, 1, mix(ink.night, ink.plum, 0.3)]] as const) for (let x = FARTHEST; x < RIGHT; ) {
      const [w, h, pointed] = [5 + q() * 8, (4 + q() * 9) * high, q()];
      if (x > from - 14) {
        form(g, `M${x} ${HORIZON + 0.6}L${x} ${HORIZON - h}${pointed < 0.3 ? `L${x + w / 2} ${HORIZON - h - 3 - pointed * 9}` : ""}L${x + w} ${HORIZON - h}L${x + w} ${HORIZON + 0.6}Z`, c(tint, 0.3 + 0.3 * k, pick(0, 0.34 + 0.18 * k)), 0);
        if (k === 1 && q() < 0.42) box(g, x + 1 + q() * (w - 3), HORIZON - h * (0.3 + q() * 0.5), 1.1, 1.4, light ? "rgba(255,255,255,.8)" : "rgba(255,214,150,.8)");
      }
      x += w + 0.2;
    }
  };
  const quay = (g: Pen) => {
    const { x, y } = QUAY;
    const stone = mix(ink.stone, ink.slate, 0.4);
    const G = g.createLinearGradient(0, y, 0, 8);
    G.addColorStop(0, c(stone, 0.9, 0.4));
    G.addColorStop(1, c(mix(stone, DARK, 0.4), 0.86, 0.36));
    box(g, x, y, RIGHT - x, 24, G);
    for (let v = y + 7, row = 0; v < 8; v += 6, row++) for (let u = x + (row % 2) * 8; u < RIGHT; u += 16) draw(g, `M${u} ${v}l0-6M${u} ${v}l16 0`, 0.4, shine(DARK, 0.4));
    box(g, x - 1.4, y - 1, RIGHT - x + 2, 2.8, c(stone, 0.98, 0.56));
    draw(g, `M${x} ${y + 1.8}L${x} 8M${x} ${y + 1.8}L${RIGHT} ${y + 1.8}`, 0.5, shine(DARK, 0.5));
    // What is softer than stone hangs where she comes in.
    for (const v of [-6, 2]) (disc(g, x - 1.4, v, 3.6, c(ink.black, 0.95, 0.9), 0.4), disc(g, x - 1.4, v, 1.5, c(ink.slate, 0.7, 0.4), 0.3));
    for (const u of [CHILD.sits - 0.6, 226]) (pool(g, u - 3, y, 9, DARK, 0.5, 1.4), form(g, `M${u - 2.6} ${y - 0.6}L${u - 2} ${y - 5}L${u - 3.6} ${y - 7.4}L${u + 3.6} ${y - 7.4}L${u + 2} ${y - 5}L${u + 2.6} ${y - 0.6}Z`, c(ink.black, 0.92, 0.8), 0.45));
    // A roof for the rainy days, and a board nobody needs tonight.
    draw(g, `M187 ${y}L187 ${y - 33}M218 ${y}L218 ${y - 33}M193 ${y - 38}l0-7M212 ${y - 38}l0-7`, 1.8, c(ink.iron, 0.95, 0.56));
    form(g, `M181 ${y - 32}L186 ${y - 39}L219 ${y - 39}L224 ${y - 32}Z`, c(ink.mint, 0.92, 0.36), 0.5);
    // The board is on the roof, where nobody can stand before it.
    plate(g, 185, y - 60, 35, 19, 0.8, light ? "rgb(70,76,116)" : "rgb(24,24,54)", 0.5);
    words(g, "LAST BOAT", 202.5, y - 54.4, 5.2, light ? "rgb(255,232,180)" : "rgb(206,172,120)");
    words(g, light ? "16:15" : "23:45", 202.5, y - 46.6, 7, light ? "#fff" : "rgb(206,200,216)");
    plate(g, 190, y - 9, 25, 2.2, 0.5, c(ink.wood, 0.95, 0.5), 0.4);
    draw(g, `M193 ${y - 7}l0 6M212 ${y - 7}l0 6`, 1.4, c(ink.iron, 0.9, 0.6));
  };
  /** The other side of the bay. Somebody waits there as well. */
  const otherQuay = (g: Pen, from: number) => {
    const end = FAR - 176;
    if (from > end) return;
    box(g, from, QUAY.y, end - from, 24, c(mix(ink.stone, ink.slate, 0.4), 0.88, 0.36));
    box(g, from, QUAY.y - 1, end - from + 1.4, 2.8, c(mix(ink.stone, ink.slate, 0.4), 0.98, 0.5));
    form(g, `M${end - 120} ${QUAY.y}L${end - 120} -46L${end - 92} -58L${end - 64} -46L${end - 64} ${QUAY.y}Z`, c(mix(ink.night, ink.plum, 0.4), 0.5, 0.5), 0.5);
    for (const v of [-112, -96, -80]) window(g, end + v, -40, 7, 9, v === -96 ? 0.8 : 0.04);
    lampPost(g, end - 30, QUAY.y, 42, 0.5);
    somebody(g, end - 44, QUAY.y, TALL, guests[3], { near: 0.5 });
    somebody(g, end - 16, QUAY.y, TALL, guests[7], { near: 1.2, far: 0.2 });
  };
  /** How high somebody stands who is at x: on the deck, on the gangway, on the quay. */
  const footing = (x: number) => (x < DECK.x ? DECK.y : x < FOOT ? DECK.y + ((QUAY.y - DECK.y) * (x - DECK.x)) / (FOOT - DECK.x) : QUAY.y);

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, ink.night, pick(mix(ink.rose, ink.gold, 0.4), mix(ink.plum, ink.blue, 0.35)), HORIZON, pick(1.2, 1.1));
        stars(g, from, RIGHT, HORIZON - 14);
        shore(g, from);
        const G = g.createLinearGradient(0, HORIZON, 0, 6);
        G.addColorStop(0, `rgb(${pick([190, 204, 230], [50, 54, 112])})`);
        G.addColorStop(1, `rgb(${pick(water, [18, 26, 68])})`);
        box(g, from, HORIZON, RIGHT - from, 56, G);
        mist(g, from, RIGHT, HORIZON - 14, HORIZON + 1, pick([255, 255, 255], [92, 92, 160]), 0.34);
        const q = seeded(29);
        // The lights over there lie on the water, too.
        if (!light) for (let i = 0; i < 70; i++) {
          const x = FARTHEST + q() * 1130;
          if (x > from) box(g, x, HORIZON + 1, 0.9, 3 + q() * 9, shine(ink.lamp, 0.2));
        }
        otherQuay(g, from);
        quay(g);
      },
      moves: (g, t, from) => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const { x: qx, y: qy } = QUAY;

        // ── Midnight ──
        const shows = Array.from({ length: 6 }, (_, i) => ({ x: [-86, 34, -116, -20, 62, -78][i], y: [-96, -93, -91, -97, -95, -94][i], r: [15, 12, 13, 17, 12, 15][i], u: (t - DAY.twelve - [0, 1.5, 2.9, 4.4, 5.8, 7][i]) / 4.6, tint: ([ink.gold, ink.rose, ink.gold, ink.gold, ink.mint, ink.gold] as Rgb[])[i], seed: i + 6 }));
        let [sparks, tint]: [number, Rgb] = [0, ink.gold];
        for (const one of shows) {
          const p = (one.u - 0.3) / 0.7;
          if (one.u <= 0 || one.u >= 1) continue;
          if (light || p < 0) rocket(g, [one.x * 0.5 - 20, -62], [one.x, one.y], one.r, one.u, one.tint, one.seed);
          else willow(g, one.x, one.y, one.r, p, one.tint, one.seed);
          const k = p > 0 ? smooth(p * 8) * (1 - p) ** 1.6 : 0;
          if (k > sparks) [sparks, tint] = [k, one.tint];
          // In the water it opens a second time.
          if (!light && k > 0) for (let i = 0; i < 6; i++) {
            const wide = one.r * (1.2 - i * 0.12);
            draw(g, `M${(one.x - wide + beat(50, i) * 2).toFixed(1)} ${HORIZON + 4 + i * 4.4}l${(wide * 2).toFixed(1)} 0`, 1.2, shine(one.tint, 0.5 * k * (1 - i * 0.12)));
          }
        }
        const q = seeded(7);
        for (let i = 0; i < 150; i++) {
          const [x0, far, size, late] = [FARTHEST + q() * 980, q() ** 1.3, q(), q()];
          const y = HORIZON + 3 + far * 50;
          const x = x0 + beat(5, late * TAU) * (1 + far * 4);
          const wide = (3 + size * 9) * (0.4 + far);
          if (x > from && x + wide < qx) draw(g, `M${x.toFixed(1)} ${y.toFixed(1)}q${(wide / 2).toFixed(1)} ${(-0.8 - far).toFixed(1)} ${wide.toFixed(1)} 0`, 0.4 + far * 0.5, shine(pick([255, 255, 255], [120, 140, 214]), (0.3 + 0.24 * beat(9, late * TAU)) * pick(1, 0.7)));
        }

        // ── Her way over and back ──
        const bow = BERTH + (FAR - BERTH) * (smooth((t - DAY.leaves) / (DAY.there - DAY.leaves)) - smooth((t - DAY.turns) / (DAY.lands - DAY.turns)));
        /** The windows go out from the stern, and come on again from the bow. */
        const lit = (v: number) => (t < DAY.dark ? smooth((t - DAY.answers - ((-16 - v) / 140) * 2.5) / 0.3) : 1 - smooth((t - DAY.dark - ((v + 156) / 140) * 2.4) / 0.3));
        const string = t < DAY.dark ? smooth((t - DAY.answers - 2) / 3) : 1 - smooth((t - DAY.dark) / 2.2);
        const waves = beat(16) * 0.7;
        if (!light) for (let i = 0; i < 9; i++) {
          // Every window has a long one in the water.
          const [x, k] = [bow - 145 + i * 14, lit(-150 + i * 14)];
          if (x > from && k > 0) for (let j = 0; j < 4; j++) draw(g, `M${(x - 3 + beat(40, i + j) * 1.4).toFixed(1)} ${FLOAT + 3 + j * 3}l6 0`, 1.6, shine(ink.lamp, 0.42 * k * (1 - j * 0.2)));
        }
        pool(g, bow - 86, FLOAT + 3, 96, DARK, pick(0.4, 0.6), 4);
        ferry(g, bow, { t, waves, lit, string, sparks, tint });
        const foam = shine([255, 255, 255], pick(0.9, 0.3));
        draw(g, `M${bow - 168} ${FLOAT + 1.6}q8-2.4 16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0`, 1, foam);
        const sails = t > DAY.leaves + 0.6 && t < DAY.lands && (t < DAY.there || t > DAY.turns);
        if (sails) for (let i = 0; i < 5; i++) {
          const way = t > DAY.turns ? 1 : -1;
          draw(g, `M${bow + (way > 0 ? 0 : -172) - way * i * 5} ${FLOAT + 2 + i * 1.6}q${way * 7}-1.4 ${way * 12} ${1 + i * 0.4}`, 1.2, shine([255, 255, 255], pick(0.8, 0.4) * (1 - i * 0.18)));
        }
        // The gangway comes down when she is there, and goes up before she leaves.
        const down = t < DAY.leaves ? 1 - smooth((t - DAY.leaves + 1.5) / 1.3) : smooth((t - DAY.lands - 0.2) / 1.2);
        if (Math.abs(bow - BERTH) < 1) {
          const long = Math.hypot(FOOT - DECK.x, QUAY.y - DECK.y);
          at(g, DECK.x, DECK.y + waves * 0.4, 1, () => {
            draw(g, `M0 0L${long} 0`, 2.6, c(ink.wood, 0.95, 0.6));
            for (let v = 4; v < long; v += 5) draw(g, `M${v} -1.2l0 2.4`, 0.5, shine(DARK, 0.6));
            draw(g, `M1-9L${long - 2} -9M1 0L1-9M${long / 2} 0L${long / 2}-9M${long - 2} 0L${long - 2}-9`, 0.7, c(ink.iron, 0.95, 0.7));
          }, Math.atan2(QUAY.y - DECK.y, FOOT - DECK.x) * down - 1.3 * (1 - down));
        }

        // ── The rope, and the one who has it in their hands ──
        const door = OPEN.reduce((sum, [on, off]) => sum + smooth((t - on) / 0.5) * (1 - smooth((t - off) / 0.6)), 0);
        const out = bow - BERTH;
        const bollard = [CHILD.sits - 0.6, qy - 6.4] as const;
        const cleat = [bow - 11, FLOAT - 25 + waves] as const;
        const goesOut = smooth((t - DAY.unties - 0.1) / 1.8) - smooth((t - DAY.unties - 3.2) / 1.8);
        const onDeck = smooth((t - DAY.lands + 1) / 0.7) - smooth((t - DAY.lands - 0.5) / 0.7);
        const mx = t < 30 ? CABIN + (91 - CABIN) * goesOut : CABIN + out + 14 * onDeck;
        const lifts = smooth((t - DAY.unties - 1.9) / 0.4) * (1 - smooth((t - DAY.unties - 2.4) / 0.2));
        const throws = t < 30 ? smooth((t - DAY.unties - 2.4) / 0.3) * (1 - smooth((t - DAY.unties - 3) / 0.4)) : smooth((t - DAY.lands + 0.3) / 0.3) * (1 - smooth((t - DAY.lands - 0.3) / 0.3));
        const mateWay = t < 30 ? (t < DAY.unties + 2.4 ? 1 : -1) : t < DAY.lands + 0.45 ? 1 : -1;
        const matePose = { near: 0.5 + lifts * 0.36 + throws * 1.1, far: 0.3 + lifts * 0.5 + throws * 0.6, lean: lifts * 0.05, step: Math.min(goesOut, 1 - goesOut) > 0.01 || Math.min(onDeck, 1 - onDeck) > 0.01 ? Math.abs(beat(76)) * 0.85 : 0.12 } as const;
        const showsMate = () => byLantern(g, mx, t < 30 ? footing(mx) : DECK.y + waves, mateWay * TALL, mate, matePose, 0.5);
        const [isOut, isIn] = [goesOut > 0.02 || onDeck > 0.02, t > DAY.captain - 0.7 && t < DAY.captain];
        cabin(g, bow, waves, door, t > DAY.answers ? lit(DOOR.x) : 0, () => {
          if (isIn) byLantern(g, CABIN, DECK.y, CAPTAIN, captain, {}, 0.4);
          else if (!isOut && t > OPEN[1][0] && t < OPEN[1][1] + 0.6) showsMate();
          else if (!isOut && t > OPEN[2][0] && t < DAY.lands) showsMate();
        });
        // She is tied up, untied, and tied up again, and every time somebody has the end of it.
        const flies = t < 30 ? smooth((t - DAY.unties - 2.5) / 0.7) : 1 - smooth((t - DAY.lands) / 0.7);
        if (flies < 1) {
          const [hx, hy] = handOf(mateWay * TALL, matePose.near, matePose);
          const held = [bollard[0] + (mx + hx - bollard[0]) * lifts, bollard[1] + (qy + hy - bollard[1]) * lifts] as const;
          const [ex, ey] = [held[0] + (cleat[0] - held[0]) * flies, held[1] + (cleat[1] - held[1]) * flies - 60 * flies * (1 - flies)];
          const hangs = 7.4 * (1 - flies) + 2;
          draw(g, `M${cleat.map((n) => n.toFixed(1)).join(" ")}Q${((cleat[0] + ex) / 2 - 2).toFixed(1)} ${((cleat[1] + ey) / 2 + hangs * 2).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, 1.5, c(DARK, 0.6, 0.8));
          draw(g, `M${cleat.map((n) => n.toFixed(1)).join(" ")}Q${((cleat[0] + ex) / 2 - 2).toFixed(1)} ${((cleat[1] + ey) / 2 + hangs * 2).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, 0.9, c(ink.cream, 0.95, 0.62));
          // Its end is a loop: it lies round the bollard, and opens when it flies.
          const loop = `M${(ex - 3.4).toFixed(1)} ${ey.toFixed(1)}a3.4 ${(1.3 + 6 * flies * (1 - flies)).toFixed(1)} 0 1 0 6.8 0${flies > 0 || lifts > 0 ? `a3.4 ${(1.3 + 6 * flies * (1 - flies)).toFixed(1)} 0 1 0-6.8 0` : ""}`;
          draw(g, loop, 1.5, c(DARK, 0.6, 0.8));
          draw(g, loop, 0.9, c(ink.cream, 0.95, 0.62));
        }
        if (isOut) showsMate();

        // ── The street lamp is nearly out while the child is alone ──
        const lamp = 0.24 + 0.4 * (smooth((t - DAY.answers) / 2.4) - smooth((t - DAY.dark) / 3));
        lampPost(g, LAMP_POST, qy, 46, lamp);

        // ── Those who wait, and those they wait for ──
        /** They come one by one, and each goes to where they always stand. */
        const enters = (home: number, when: number) => home + (252 - home) * (1 - smooth((t - when) / ((252 - home) / 25)));
        const strolls = t < WALK.goes ? WALK.x + Math.max(0, WALK.sits - t) * WALK.pace : WALK.x + (t - WALK.goes) * WALK.pace;
        if (t > WALK.comes && strolls < 250) {
          const [walks, way] = [strolls > WALK.x + 0.1, t > WALK.goes ? 1 : -1];
          const rests = smooth((t - WALK.sits - 0.4) / 0.5) * (1 - smooth((t - WALK.goes + 0.5) / 0.4));
          const pose = { near: 0.5, far: rests * (0.9 + 0.7 * Math.max(0, beat(4, 1.4))), step: walks ? Math.abs(beat(60)) * 0.8 : 0.12 } as const;
          const [hx, hy] = handOf(way * TALL, pose.near);
          byLantern(g, strolls, qy, way * TALL, stroller, pose, 0.6);
          const dx = strolls + way * (13 - 4 * smooth((WALK.sits + 0.6 - t) / -0.6) * (1 - smooth((t - WALK.goes + 0.4) / 0.8)));
          draw(g, `M${strolls + hx} ${qy + hy}Q${(strolls + hx + dx) / 2} ${qy - 5} ${dx - way * 0.6} ${qy - 6.6 - rests * 2}`, 0.6, c(ink.rose, 0.95, 0.8));
          dog(g, dx - way * 2, qy, way, rests, walks ? beat(150) : 0, beat(rests > 0.5 ? 110 : 70));
        }
        PAIRS.forEach(({ x: home, waits, comes, tint: which, enters: when }, i) => {
          if (t < when) return;
          const off = DAY.first + i * DAY.each;
          const met = off + (home - APART - CABIN) / PACE;
          const leaves = met + 1.6;
          const gone = Math.max(0, t - leaves) ** 1.2 * 24;
          const x = t < 40 ? enters(home, when) : home + gone;
          const hugs = smooth((t - met) / 0.4) * (1 - smooth((t - leaves + 0.3) / 0.4));
          const sees = smooth((t - off - 0.2) / 0.5) * (1 - hugs) * (1 - smooth((t - leaves) / 0.3));
          const face = gone > 0.5 ? 1 : -1;
          const goes = gone > 0.5 || (t < 40 && x > home + 0.4);
          const paper = PAPER[which];
          if (x < 250) {
            const pose = { near: 0.95 + 0.7 * sees + sees * 0.12 * beat(80), far: 0.2 + hugs, step: goes ? Math.abs(beat(62, i)) * 0.8 : 0.12 } as const;
            if (!light) pool(g, x + face * 12, qy + 0.6, 22, mix(paper, ink.lamp, 0.5), 0.4, 2);
            byLantern(g, x, qy, face * TALL, guests[waits], pose, 0.8, mix(paper, GLOW, 0.5));
            const [hx, hy] = handOf(face * TALL, pose.near);
            lantern(g, x + hx, qy + hy, face, paper, beat(22, i) * 0.12, 1, 0.7);
          }
          if (t > off && gone < 130) {
            const px = t < met ? CABIN + (home - APART - CABIN) * ((t - off) / (met - off)) : home - APART + gone;
            const moving = t < met || gone > 0.5;
            const pose = { near: 0.4 + hugs * 0.9, far: 0.2 + hugs * 0.9, step: moving ? Math.abs(beat(66, i)) * 0.85 : 0.12, lean: hugs * 0.02 } as const;
            const py = footing(px);
            byLantern(g, px, py, TALL, guests[comes], pose, 0.7);
            // Nobody comes with empty hands.
            const [hx, hy] = handOf(TALL, pose.far);
            if (i === 1) (plate(g, px + hx - 4, py + hy + 1.4, 8, 7, 0.5, c(ink.rose, 0.98, 0.7), 0.4), draw(g, `M${px + hx} ${py + hy + 1.4}l0 7M${px + hx - 2} ${py + hy}q2 2.6 4 0`, 0.9, c(ink.cream, 1, 0.9)));
            else (plate(g, px + hx - 4.6, py + hy + 1.6, 9.2, 7, 1, c(i ? ink.brick : ink.blue, 0.98, 0.6), 0.4), draw(g, `M${px + hx - 1.6} ${py + hy + 1.6}l0-1.6l3.2 0l0 1.6`, 0.7));
          }
        });

        // ── Whoever turns off the light comes last ──
        const meeting = 89;
        const homeward = Math.max(0, t - DAY.home) ** 1.15 * 22;
        const held = smooth((t - DAY.meets) / 0.7);
        const awe = smooth((t - DAY.twelve - 0.3) / 0.6) * (1 - smooth((t - DAY.home + 0.8) / 0.6));
        const lateNight = t < 26;
        /** Both of them look at the ship when she answers, and then they go home. */
        const turned = awe > 0.5 ? -1 : 1;
        const shared: Rgb = sparks > 0.3 ? mix(GLOW, tint, 0.5) : GLOW;
        const cx = Math.min(meeting, CABIN + Math.max(0, t - DAY.captain) * ((meeting - CABIN) / (DAY.meets - DAY.captain - 0.3))) + homeward;
        if (t > DAY.captain && cx < 250 && lateNight) {
          const walks = cx < meeting - 0.1 || homeward > 0.5;
          const y = footing(cx);
          const opens = smooth((t - 4.4) / 0.5) * (1 - held);
          if (!light && held > 0) pool(g, cx + 6, qy + 0.6, 30, GLOW, 0.5, 2.6);
          byLantern(g, cx, y, turned * CAPTAIN, captain, { near: 0.4 + opens * 0.7 + held * 0.75, far: 0.3 + opens * 0.8 + held * 0.6, step: walks ? Math.abs(beat(66)) * 0.85 : 0.12, lean: opens * 0.02 }, Math.max(0.5, held), shared);
        }
        const back = t > CHILD.enters;
        const sees = back ? 0 : smooth((t - DAY.captain - 0.7) / 0.4);
        const tired = back ? smooth((t - 57.6) / 0.9) : 1 - smooth((t - DAY.captain - 0.5) / 0.5);
        const runs = back ? 0 : smooth((t - 5) / 0.9);
        const entered = enters(CHILD.waits, CHILD.enters);
        const x = back ? entered + (CHILD.sits - CHILD.waits) * smooth((t - 56) / 1.4) : held > 0 ? CHILD.sits - 5 + (cx + turned * 4.9 - CHILD.sits + 5) * held : CHILD.sits - 5 * runs;
        if ((back || lateNight) && x < 250) {
          const carried = held > 0.4 && !back;
          const y = qy - tired * 5.6 - (back ? 0 : held * 11.4);
          const face = carried ? turned : -1;
          const walks = back ? (entered > CHILD.waits + 0.4 ? 1 : t > 56 && t < 57.3 ? 0.6 : 0) : runs > 0 && runs < 1 ? 1 : 0;
          const hopes = tired > 0.5 ? 0.04 * beat(7) : 0;
          const near = 0.92 + hopes + sees * (1 - held) * 0.75 + awe * 0.16 * beat(56);
          const pose = { near, far: tired * 0.5 + sees * (1 - held) * 1.5 + awe * (1.5 + 0.12 * beat(66)), sits: tired > 0.5 || carried, up: true, step: walks ? Math.abs(beat(92)) * 0.9 : 0.12 } as const;
          if (!light) (pool(g, x + face * 9, qy + 0.6, 26, GLOW, 0.62 * (1 - held * 0.6), 2.4), glow(g, x + face * 8, y - 12, 34, GLOW, 0.16));
          byLantern(g, x, y, face * SMALL, small, pose, 1, shared);
          const [hx, hy] = handOf(face * SMALL, near, pose);
          lantern(g, x + hx, y + hy, face, ink.gold, beat(22, 3) * 0.12, 0.86);
        }

      },
    },
  };
};
