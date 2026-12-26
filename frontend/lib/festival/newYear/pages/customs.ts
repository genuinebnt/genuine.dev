import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

/** The rooms of the street, from the right to the left: each is `W` wide and open to it. */
const W = 60;
const FIRST = 146;
const STEP = 66;
const ROOM = { floor: -7, top: -73 };
const NAMES = ["JUMP IN", "WAX", "GRAPES", "NOODLES", "DOUGHNUTS", "PLATES"] as const;
/** The minute begins in the middle of it: six have struck, and six are still to come. */
const STARTS = 24;
/** Seconds: twelve strokes, one after another, then it is the new year. The case goes round the block before and after. */
const STRIKES = { first: 17, every: 1.5 };
const TWELVE = STRIKES.first + 11 * STRIKES.every;
const DAY = { pours: 7, lifts: 12, lands: TWELVE + 0.75, calm: 47 };
/** In which room it happens: from when, and how long. The light goes there, and the others wait. */
const TURNS: readonly (readonly [number, number])[][] = [[[31.4, 9.6], [53.4, 3.2]], [[6.8, 8.8], [40.8, 5]], [[15.4, 7.8], [27.6, 4.2], [49.6, 3.8]], [[1.4, 5.8], [45.6, 4.2]], [[22.4, 5.8]], [[58, 3.6]]];
/** What the wax becomes. */
const SHIP = "M-19 4C-12 6.4 10 6.4 20 2C18 10 12 13 6 13L-9 13C-15 13-18 9-19 4ZM-1 3L-1-17L1-17L1 3ZM-3.4 1.6C-13 1-15-6-14-8C-9-9-4.6-13-3.4-16ZM3 1.6L3-15C6-9 12-5 16-4C15 0 9 2 3 1.6ZM1-17L8-19.6L1-21Z";

/** Topics: one midnight and many ways to do it, door beside door. Twelve strokes is what they have in common. */
export const customs: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, pool, window, steam, flags, guests, PAPER, words, confetti } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.72 * k);
  const TINTS: readonly Rgb[] = [ink.blue, ink.plum, ink.mint, ink.brick, ink.gold, ink.slate];
  const left = (i: number) => FIRST - i * STEP;
  /** How much of its light a room has: it is a play with six stages, and one of them after another is the brightest. The others are quiet, but one can read them all. */
  const acts = (i: number, t: number) => Math.max(...TURNS[i].map(([from, lasts]) => {
    const since = (t - from + 60) % 60;
    return smooth(since / 0.7) * (1 - smooth((since - lasts + 0.7) / 0.7));
  }));
  /** The roof of house `i`, and its front under it. */
  const roofed = (g: Pen, i: number, front: Rgb) => {
    const [x, { floor, top }] = [left(i), ROOM];
    const high = top - 13 - (((i + 6) * 7) % 3) * 4;
    form(g, `M${x - 3} ${top - 8}L${x + 4} ${high - 7}L${x + W - 4} ${high - 7}L${x + W + 3} ${top - 8}Z`, c(mix(pick(ink.slate, ink.night), ink.brick, ((i + 6) % 3) * pick(0.35, 0.16)), 0.8, 0.7), 0.5);
    plate(g, x + 10 + ((i + 6) % 2) * 28, high - 14, 7, 12, 0.4, c(ink.brick, 0.8, 0.4), 0.4);
    box(g, x - 3, top - 9, W + 6, 9 - top + floor + 1.6, c(mix(front, pick(ink.stone, ink.night), pick(0.35, 0.6)), 0.8, 0.5));
    // The gutter.
    plate(g, x - 3.4, top - 10, W + 6.8, 1.8, 0.8, c(ink.iron, 0.8, 0.6), 0.35);
  };
  /** Further down the street the doors are shut, and here and there somebody is still up. */
  const quiet = (g: Pen, i: number) => {
    const [x, { floor }] = [left(i), ROOM];
    roofed(g, i, TINTS[(i + 7) % 6]);
    const q = seeded(i + 20);
    plate(g, x + 24, floor - 26, 13, 26.6, 0.8, c(mix(TINTS[(i + 9) % 6], ink.black, 0.3), 0.8, 0.6), 0.5);
    disc(g, x + 34, floor - 12, 0.8, c(ink.gold, 0.9, 0.7), 0);
    for (const [v, y] of [[7, -25], [43, -25], [7, -58], [25, -58], [43, -58]] as const) {
      window(g, x + v, y - 6, 11, 15, q() < 0.34 ? 0.72 : 0.06);
      draw(g, `M${x + v + 5.5} ${y - 6}l0 15M${x + v} ${y}l11 0`, 0.7, c(ink.cream, 0.9, 0.3));
    }
  };

  const room = (g: Pen, i: number) => {
    const x = left(i);
    const { floor, top } = ROOM;
    const tint = TINTS[i];
    const [paper, dark] = [mix(tint, ink.cream, 0.42), i === 1];
    roofed(g, i, tint);
    // By night the walls are blue, whatever they are by day: what is warm in there comes from the lamp.
    const G = g.createLinearGradient(0, top, 0, floor);
    G.addColorStop(0, light ? c(mix(paper, dark ? ink.plum : ink.cream, 0.3), 0.8) : `rgb(${mix(tint, dark ? [26, 30, 84] : [56, 50, 108], dark ? 0.86 : 0.66).map(Math.round)})`);
    G.addColorStop(1, light ? c(paper, 0.72) : `rgb(${mix(tint, dark ? [18, 20, 62] : [38, 34, 84], dark ? 0.9 : 0.76).map(Math.round)})`);
    box(g, x, top, W, floor - top, G);
    for (let v = x + 4; v < x + W; v += 8) box(g, v, top, 3, floor - top - 5, shine(i % 2 ? [255, 255, 255] : tint, light ? 0.16 : 0.05));
    box(g, x, floor - 5, W, 5, c(tint, 0.62, 0.3));
    box(g, x, floor - 0.6, W, 2.6, wood(0.9));
    // Its lamp. Where there is a clock it would hang before it, and wax is poured in the dark.
    if (i !== 2 && !dark) {
      if (!light) {
        glow(g, x + W / 2, top + 13, 30, ink.lamp, 0.5);
        pool(g, x + W / 2, floor - 10, 34, ink.lamp, 0.3, 16);
      }
      draw(g, `M${x + W / 2} ${top}l0 7`, 0.7);
      form(g, `M${x + W / 2 - 6} ${top + 12}L${x + W / 2 - 2.4} ${top + 6.6}L${x + W / 2 + 2.4} ${top + 6.6}L${x + W / 2 + 6} ${top + 12}Z`, c(PAPER[(i + 1) % 6], 0.95, 0.8), 0.45);
      if (!light) box(g, x + W / 2 - 5, top + 12, 10, 1, "rgb(255,240,200)");
    }
    // What they do in there is written over it.
    const name = NAMES[i];
    const wide = name.length * 4 + 8;
    plate(g, x + W / 2 - wide / 2, top - 8, wide, 8.2, 1.2, c(ink.black, 0.86, 0.95), 0.45);
    words(g, name, x + W / 2, top - 3.7, 5, c(ink.lamp, 1, 0.9));
    draw(g, `M${x} ${top}L${x} ${floor}M${x + W} ${top}L${x + W} ${floor}`, 1);
  };
  /** Twelve small lamps along the gutters, two a house. One is lit at every stroke, and the last one hangs over the couch. */
  const lamps = (g: Pen, t: number) => {
    for (let k = 0; k < 12; k++) {
      const [x, y] = [left(5 - Math.floor(k / 2)) + (k % 2 ? W - 3.4 : 3.4), ROOM.top - 8];
      const since = t - STRIKES.first - k * STRIKES.every;
      const on = smooth(since / 0.16) * (1 - smooth((t - DAY.calm - 1 - k * 0.6) / 0.8));
      const fresh = since > 0 ? Math.exp(-since * 2.6) : 0;
      if (!light && on > 0) glow(g, x, y + 4.6, 9 + fresh * 14, ink.lamp, on * (0.5 + fresh * 0.5));
      draw(g, `M${x} ${y}l0 2`, 0.6);
      disc(g, x, y + 4.6, 2.7, light ? c(mix(ink.stone, ink.gold, on), 0.98) : `rgb(${mix([48, 52, 96], mix(ink.lamp, [255, 255, 255], 0.4), on).map(Math.round)})`, 0.45, 2.9);
      box(g, x - 1.4, y + 1.4, 2.8, 0.9, c(ink.iron, 0.95, 0.8));
      if (light && fresh > 0.05) for (let i = 0; i < 6; i++) {
        const [u, v] = [Math.cos((i / 6) * TAU), Math.sin((i / 6) * TAU)];
        draw(g, `M${x + u * 4.4} ${y + 4.6 + v * 4.4}l${u * 2.6} ${v * 2.6}`, 0.7, shine(ink.gold, fresh));
      }
    }
  };
  const table = (g: Pen, x: number, w: number, cloth: Rgb) => {
    const { floor } = ROOM;
    draw(g, `M${x + 4} ${floor - 11}l-2 11M${x + w - 4} ${floor - 11}l2 11`, 1.6, wood(0.9));
    form(g, `M${x} ${floor - 12}L${x + w} ${floor - 12}L${x + w - 1.6} ${floor - 6}Q${x + w * 0.75} ${floor - 8.4} ${x + w / 2} ${floor - 6}Q${x + w * 0.25} ${floor - 3.8} ${x + 1.6} ${floor - 6}Z`, c(cloth, 0.95, 0.76), 0.5);
  };
  const clock = (g: Pen, x: number, y: number, t: number) => {
    const s = t - STRIKES.first;
    const rings = s >= 0 && s < 12 * STRIKES.every ? (s % STRIKES.every) / STRIKES.every : 1;
    plate(g, x - 6.4, y - 8, 12.8, 27, 1.4, wood(0.86), 0.5);
    form(g, `M${x - 7.6} ${y - 8}L${x} ${y - 14}L${x + 7.6} ${y - 8}Z`, wood(1), 0.5);
    disc(g, x, y, 5.4, light ? c(ink.cream, 0.98) : "rgb(255,240,206)", 0.5);
    const till = Math.min(0, s) / 60 + (t > DAY.calm ? -smooth((t - DAY.calm) / 12) * (STRIKES.first / 60) : 0);
    draw(g, `M${x} ${y}L${x + Math.sin(till * 3) * 2.8} ${y - Math.cos(till * 3) * 2.8}`, 1.1, "rgb(52,44,64)");
    draw(g, `M${x} ${y}L${x + Math.sin(till * 9) * 4.3} ${y - Math.cos(till * 9) * 4.3}`, 0.8, "rgb(52,44,64)");
    at(g, x, y + 7, 1, () => {
      draw(g, "M0 0L0 8", 0.6, c(ink.gold, 0.95));
      disc(g, 0, 8.4, 2, c(ink.gold, 0.98, 0.95), 0.3);
    }, Math.sin((t / 60) * TAU * 40) * 0.24);
    if (rings < 1) for (const way of [-1, 1]) for (const k of [0, 0.35]) {
      const u = rings + k * 0.4;
      if (u < 1) draw(g, `M${x + way * (8 + u * 9)} ${y - 6 - u * 3}q${way * 3} ${6 + u * 3} 0 ${12 + u * 6}`, 0.9, shine(pick(ink.brick, ink.lamp), 0.9 * (1 - u)));
    }
  };

  /** Into the new year with both feet. */
  const jump = (g: Pen, x: number, t: number, thump: number) => {
    const { floor } = ROOM;
    form(g, `M${x + 5} ${floor - 9}Q${x + 5} ${floor - 21} ${x + 11} ${floor - 21}L${x + 49} ${floor - 21}Q${x + 55} ${floor - 21} ${x + 55} ${floor - 9}Z`, c(ink.rose, 0.9, 0.66), 0.5);
    plate(g, x + 4, floor - 11 + thump, 52, 8, 2, c(ink.rose, 0.96, 0.78), 0.5);
    draw(g, `M${x + 30} ${floor - 10.4}l0 7`, 0.5);
    for (const v of [8, 52]) draw(g, `M${x + v} ${floor - 3}l0 3`, 1.4, wood());
    const strokes = Math.max(0, t - STRIKES.first) / STRIKES.every;
    const bend = t > STRIKES.first && t < TWELVE ? 0.5 - 0.5 * Math.cos(strokes * TAU) : 0;
    [[14, 27, 2], [30, 19, 3], [46, 27, 1]].forEach(([v, s, who], j) => {
      const go = TWELVE - 0.1 + j * 0.09;
      const u = Math.min(1, Math.max(0, (t - go) / 0.85));
      const back = smooth((t - 53.8 - j * 0.6) / 1.4);
      const y = u >= 1 ? floor + 1.2 + (floor - 11 - floor - 1.2) * back - 6 * 4 * back * (1 - back) * 0.6 : floor - 11 + 12.2 * u * u - 17 * 4 * u * (1 - u) + bend * 1.4;
      const party = t > DAY.lands && t < DAY.calm + 4 ? Math.abs(Math.sin((t / 60) * TAU * 32 + j)) : 0;
      somebody(g, x + v, y - (u >= 1 && back === 0 ? party * 2.4 : 0), j === 2 ? -s : s, guests[who], { near: u > 0 && u < 1 ? 2.1 : u >= 1 && back < 0.5 ? 1 + party * 0.9 : 0.3 + bend * 0.9, far: u > 0 && u < 1 ? 2 : u >= 1 && back < 0.5 ? 0.9 + party * 0.9 : 0.2 + bend * 0.8, step: u > 0 && u < 1 ? 0.7 : 0.15, up: u < 1 || back > 0 });
    });
  };
  /** What the wax has become is seen best on the wall: the candle is the only light in there, and the small thing before it is as large as a real ship. */
  const wax = (g: Pen, x: number, t: number) => {
    const { floor, top } = ROOM;
    const pours = smooth((t - DAY.pours) / 0.6) * (1 - smooth((t - DAY.pours - 2.4) / 0.6));
    const lifted = smooth((t - DAY.lifts) / 1.6) * (1 - smooth((t - 54) / 2));
    const flickers = 0.92 + 0.05 * Math.sin((t / 60) * TAU * 70) + 0.03 * Math.sin((t / 60) * TAU * 113);
    // First it is nothing, then it turns, and it is a ship.
    const known = 0.2 + 0.8 * Math.abs(Math.cos((t / 60) * TAU * 3 + 0.7));
    const flame = [x + 22.6, floor - 18.4] as const;
    inside(g, `M${x + 1} ${top + 1}L${x + W - 1} ${top + 1}L${x + W - 1} ${floor - 0.6}L${x + 1} ${floor - 0.6}Z`, () => {
      if (!light) glow(g, flame[0] + 4, flame[1] - 16, 46, [255, 186, 104], 0.62 * flickers);
      if (lifted > 0.05) at(g, x + 31, floor - 40 + (1 - lifted) * 10, 1.3 * (0.4 + 0.6 * lifted), () => {
        g.scale(known, 1);
        form(g, SHIP, shine(light ? [70, 40, 90] : [16, 14, 52], (light ? 0.36 : 0.86) * lifted), 0);
      }, 0.006 * Math.sin((t / 60) * TAU * 31));
    });
    const reach = 1.12 + pours * 0.04 + lifted * 0.6;
    somebody(g, x + 14, floor + 1, 27, guests[0], { near: reach, far: 0.5, lean: 0.015 });
    somebody(g, x + 52, floor + 1, -21, guests[3], { near: lifted > 0.5 ? 1.5 + 0.1 * Math.sin((t / 60) * TAU * 24) : 0.6, far: 0.4, lean: lifted * 0.02 });
    table(g, x + 17, 30, ink.cream);
    // A bowl of water, the candle behind it, and the spoon.
    plate(g, flame[0] - 1.6, floor - 15, 3.2, 3, 0.3, c(ink.cream, 1, 0.95), 0.35);
    form(g, `M${flame[0]} ${floor - 15 - 5 * flickers}q2 3 0 4.6q-2-1.6 0-4.6Z`, light ? "rgb(242,150,50)" : "rgb(255,244,206)", 0);
    if (!light) glow(g, flame[0], flame[1], 15, ink.lamp, 0.85 * flickers);
    form(g, `M${x + 28} ${floor - 15.6}L${x + 42} ${floor - 15.6}Q${x + 41} ${floor - 12} ${x + 38} ${floor - 12}L${x + 32} ${floor - 12}Q${x + 29} ${floor - 12} ${x + 28} ${floor - 15.6}Z`, c(ink.blue, 0.9, 0.8), 0.45);
    const [hx, hy] = [x + 14 + handOf(27, reach, { lean: 0.015 })[0], floor + 1 + handOf(27, reach, { lean: 0.015 })[1]];
    if (lifted < 0.05) {
      draw(g, `M${hx - 2.6} ${hy - 0.4}L${hx + 5} ${hy + 0.4 + pours * 0.8}`, 0.9, c(ink.iron, 1, 0.95));
      disc(g, hx + 6, hy + 0.5 + pours, 1.8, c(ink.iron, 1, 0.95), 0.3, 1.1, pours * 0.6);
      if (pours > 0.4) draw(g, `M${hx + 7} ${hy + 1.6}L${hx + 7.2} ${floor - 14.6}`, 1.2, c(ink.gold, 1, 1));
    } else at(g, hx + 1.2, hy - 2.2, 0.14, () => {
      g.scale(known, 1);
      form(g, SHIP, c(ink.gold, 1, 0.98), 1);
    });
    const hiss = smooth((t - DAY.pours - 0.7) / 0.8) * (1 - smooth((t - DAY.lifts) / 1.6));
    if (hiss > 0) steam(g, x + 34, floor - 16, 12, t, 14, 0.9, 0.4 * hiss);
    if (light) return;
    // What the candle does not reach stays blue.
    const G = g.createRadialGradient(flame[0] + 4, flame[1] - 8, 0, flame[0] + 4, flame[1] - 8, 62);
    for (const [share, k] of [[0, 0], [0.42, 0.04], [0.8, 0.5], [1, 0.66]] as const) G.addColorStop(share, `rgba(14,16,58,${k})`);
    box(g, x, top, W, floor - top + 2, G);
  };
  /** One grape for every stroke, and it is not easy. */
  const grapes = (g: Pen, x: number, t: number) => {
    const { floor } = ROOM;
    clock(g, x + 30, floor - 45, t);
    const s = (t - STRIKES.first) / STRIKES.every;
    const eaten = Math.min(12, Math.max(0, Math.floor(s) + (s > 0 ? 1 : 0)));
    const back = Math.floor(12 * Math.min(1, Math.max(0, (t - 50) / 7)));
    const full = eaten === 12 && t < TWELVE + 5;
    const bite = s >= 0 && s < 12 ? 1 - Math.min(1, (s % 1) * 2.2) : 0;
    const joy = t > TWELVE + 5 && t < DAY.calm + 2 ? 1 : 0;
    const beat = Math.sin((t / 60) * TAU * 32);
    somebody(g, x + 10, floor + 1, 27, guests[4], { near: s >= 0 && s < 12 ? 1.1 + 0.55 * bite : joy ? 1.7 + beat * 0.2 : 0.7, far: joy * 1.6, lean: bite * 0.012 });
    somebody(g, x + 50, floor + 1, -27, guests[6], { near: s >= 0 && s < 12 ? 1.1 + 0.55 * bite : joy ? 1.7 - beat * 0.2 : 0.7, far: joy * 1.6, lean: bite * 0.012 });
    // Their mouths are full of the old year.
    if (eaten > 5 && t < TWELVE + 5) for (const [v, way] of [[10, 1], [50, -1]] as const) disc(g, x + v + way * 2.4, floor - 22.8, 1 + (eaten / 12) * 0.7 + (full ? 0.2 * beat : 0), c(mix(ink.skin, ink.rose, 0.3), 1, 0.95), 0.3);
    table(g, x + 15, 30, ink.rose);
    plate(g, x + 16, floor - 13.8, 28, 1.8, 0.7, c(ink.cream, 1, 0.95), 0.4);
    for (let i = 0; i < 12; i++) {
      // They go from both ends, so the last two are in the middle.
      const order = i < 6 ? i * 2 : (11 - i) * 2 + 1;
      if (t < 50 ? order < eaten : 11 - order >= back) continue;
      disc(g, x + 18 + i * 2.2, floor - 14.9, 1.25, c(i % 2 ? ink.mint : mix(ink.mint, ink.gold, 0.4), 1, 0.96), 0.3);
    }
    if (bite > 0) for (const way of [-1, 1]) {
      const [hx, hy] = handOf(way * 27, 1.1 + 0.55 * bite, { lean: bite * 0.012 });
      disc(g, x + 30 - way * 20 + hx + way * 0.8, floor + hy, 1.3, c(ink.mint, 1, 0.96), 0.3);
    }
  };
  /** Long noodles, long life. Somebody wants to know it exactly, and has fetched the ladder. */
  const noodles = (g: Pen, x: number, t: number) => {
    const { floor } = ROOM;
    const pull = smooth((t - 1.5) / 6) * 0.55 + smooth((t - 18) / 14) * 0.45 - smooth((t - 46) / 8);
    const climbs = (t > 1.5 && t < 7.5) || (t > 18 && t < 32) || (t > 46 && t < 54);
    const beat = Math.sin((t / 60) * TAU * 22);
    const [bowl, rises] = [x + 31, 25 * pull];
    draw(g, `M${x + 55} ${floor}L${x + 49} ${floor - 32}`, 1.2, wood(0.8));
    somebody(g, x + 11, floor + 1, 27, guests[7], { near: 1.05, far: 0.9, lean: 0.01 + 0.006 * beat });
    table(g, x + 17, 24, ink.mint);
    const child = -21;
    const near = 1.3 + 0.6 * pull;
    const [hx, hy] = [x + 46.6 + handOf(child, near)[0], floor + 1 - rises + handOf(child, near)[1]];
    const high = floor - 15 - hy;
    for (let i = 0; i < 4; i++) {
      const v = (i - 1.5) * 1.5;
      draw(g, `M${bowl + v * 0.6} ${hy}C${bowl + v + beat * 1.4} ${hy + high * 0.4} ${bowl + v * 1.6 - beat} ${hy + high * 0.7} ${bowl + v * 1.4} ${floor - 15}`, 1.05, light ? "rgb(236,196,110)" : "rgb(250,222,150)");
    }
    draw(g, `M${x + 41} ${floor}L${x + 46} ${floor - 32}L${x + 50} ${floor - 32}M${x + 42} ${floor - 6}l7 0M${x + 43} ${floor - 12.6}l6.6 0M${x + 44} ${floor - 19}l6 0M${x + 45} ${floor - 25.4}l5 0`, 1.4, wood(1));
    somebody(g, x + 46.6, floor + 1 - rises, child, guests[3], { near, far: 0.8 + pull * 0.4, step: climbs ? 0.4 + 0.4 * Math.sin((t / 60) * TAU * 70) : 0.2, up: rises > 0.4 });
    draw(g, `M${bowl - 3.6} ${hy + 0.7}L${hx + 1} ${hy + 0.3}M${bowl - 3.6} ${hy - 1}L${hx + 1} ${hy - 0.3}`, 0.8, c(ink.brick, 1, 0.95));
    form(g, `M${bowl - 7} ${floor - 16.6}L${bowl + 7} ${floor - 16.6}Q${bowl + 6} ${floor - 12} ${bowl + 3} ${floor - 12}L${bowl - 3} ${floor - 12}Q${bowl - 6} ${floor - 12} ${bowl - 7} ${floor - 16.6}Z`, c(ink.blue, 0.95, 0.84), 0.45);
    draw(g, `M${bowl - 5.8} ${floor - 14.4}l11.6 0`, 0.8, c(ink.cream, 1, 0.9));
    steam(g, bowl - 4, floor - 17, 14, t, 14, 0.7);
  };
  const doughnut = (g: Pen, x: number, y: number, i: number, bitten = 0) => {
    // A bite is a round piece that is not there.
    const [w, h] = [3.4, 2.5];
    const gap = Math.sign(bitten) * w;
    const whole = new Path2D();
    whole.rect(x - 8, y - 8, 16, 16);
    if (bitten) whole.arc(x + gap, y - 0.8, 2.3 * Math.abs(bitten), 0, TAU);
    g.save();
    g.clip(whole, "evenodd");
    disc(g, x, y, w, c(mix(ink.wood, ink.gold, 0.4), 1, 0.9), 0.4, h);
    disc(g, x, y - 1, 2.6, c([ink.rose, ink.cream, ink.plum][i % 3], 1, 0.94), 0, 1.3);
    g.restore();
  };
  /** In one of them there is mustard. */
  const doughnuts = (g: Pen, x: number, t: number) => {
    const { floor } = ROOM;
    const takes = smooth((t - 23) / 0.6) * (1 - smooth((t - 27.4) / 0.8));
    const bites = smooth((t - 24) / 0.6) * (1 - smooth((t - 25) / 0.6));
    const hot = smooth((t - 25.6) / 0.6) * (1 - smooth((t - 33) / 1.4));
    const shake = hot * Math.sin(t * 22) * 0.7;
    // Later there are two new ones, from under the table.
    const again = smooth((t - 48) / 1) * (1 - smooth((t - 50.4) / 0.8));
    // Much later the rest is eaten all the same.
    const eats = smooth((t - 45.4) / 0.8) * (1 - smooth((t - 47.8) / 0.4));
    const near = 0.7 + takes * 0.34 + bites * 0.62 + eats * 0.96 - again * 0.16;
    somebody(g, x + 11, floor + 1, 27, guests[6], { near, far: 0.4 });
    somebody(g, x + 50 + shake, floor + 1, -27, guests[5], { near: near + hot * 0.1, far: 0.4 + hot * 1.3 });
    // Sugar round both mouths, and on one side what was inside.
    const sugar = smooth((t - 24.6) / 0.3) * (1 - smooth((t - 44) / 2));
    if (sugar > 0) for (const [mx, way] of [[x + 11, 1], [x + 50 + shake, -1]] as const) for (const [u, v] of [[3, -25.4], [3.4, -24.4], [2.8, -23.6], [1.8, -23.8]] as const) disc(g, mx + way * u, floor + 1 + v, 0.6, shine([255, 255, 255], sugar), 0);
    if (hot > 0.1) form(g, `M${x + 47.8 + shake} ${floor - 23}q-1.6 .4-1.4 2.4q.8 1.4 1.6 0Z`, c([232, 186, 40], hot), 0.3);
    table(g, x + 15, 30, ink.gold);
    for (let i = 0; i < 4; i++) doughnut(g, x + 21 + i * 6, floor - 14, i);
    for (const [i, way] of [[4, 1], [5, -1]] as const) {
      const rest = [x + 30 - way * 3, floor - 17.4] as const;
      const reach = way > 0 ? near : near + hot * 0.1;
      const hand = [x + (way > 0 ? 11 : 50 + shake) + handOf(way * 27, reach)[0] + way * 1.6, floor + handOf(way * 27, reach)[1] - 1] as const;
      const u = t < 47.8 ? takes + smooth((t - 45.4) / 0.8) : 1 - smooth((t - 49.4) / 0.8);
      if (t > 47.8 && t < 48.6) continue;
      // What has been bitten into once goes back to the others, and nobody wants to know which one it was.
      doughnut(g, rest[0] + (hand[0] - rest[0]) * u, rest[1] + (hand[1] - rest[1]) * u, i, t < 48 ? -way * (smooth((t - 24.6) / 0.2) + 2 * smooth((t - 46.2) / 1.4)) : 0);
    }
  };
  const THROWER: Clothes = { coat: mix(ink.blue, ink.cream, 0.62), legs: ink.wood, hair: [66, 46, 40], hat: "party", hatInk: ink.gold, scarf: ink.rose };
  /** Broken plates at a door mean many friends. */
  const plates = (g: Pen, x: number, t: number) => {
    const { floor } = ROOM;
    const u = (t % 5) / 5;
    const flies = (u - 0.2) / 0.14;
    const near = 0.9 + 0.75 * smooth(u / 0.18) - 0.75 * smooth((u - 0.18) / 0.06);
    form(g, `M${x + 42} ${floor}l0-34l14 0l0 34Z`, c(ink.plum, 0.9, 0.7), 0.5);
    disc(g, x + 45, floor - 16, 0.9, c(ink.gold, 1, 0.9), 0.3);
    // How many there still are.
    for (let i = 0; i < 5; i++) disc(g, x + 27, floor - 11.6 - i * 1.3, 4.4, c(ink.cream, 1, 0.9), 0.35, 1);
    draw(g, `M${x + 21} ${floor - 10}l12 0M${x + 23} ${floor - 10}l-1 10M${x + 31} ${floor - 10}l1 10`, 1.4, wood());
    somebody(g, x + 11, floor + 1, 27, THROWER, { near, far: 0.6, lean: 0.03 * smooth((u - 0.16) / 0.05) * (1 - smooth((u - 0.3) / 0.1)) });
    const [hx, hy] = handOf(27, near);
    if (flies < 0) disc(g, x + 11 + hx + 3.6, floor + 0.4 + hy, 3.6, c(ink.cream, 1, 0.95), 0.4, 1.2);
    else if (flies < 1) disc(g, x + 21 + flies * 21, floor - 23 + 10 * flies - 9 * 4 * flies * (1 - flies) * 0.4, 3.6, c(ink.cream, 1, 0.95), 0.4, 1.2, flies * 5);
    const q = seeded(3);
    for (let i = 0; i < 9; i++) form(g, `M${x + 36 + q() * 12} ${floor}l${2 + q() * 2}-${1 + q() * 2}l${1 + q()} ${1.6}Z`, c(ink.cream, 1, 0.92), 0.3);
    const falls = (u - 0.34) / 0.12;
    if (falls > 0 && falls < 1) for (let i = 0; i < 7; i++) disc(g, x + 41 - falls * (2 + i * 1.6), floor - 13 - (i % 3) * 4 * falls + 13 * falls * falls, 1, c(ink.cream, 1, 0.95), 0.25, 0.6, i);
  };
  const DOING = [jump, wax, grapes, noodles, doughnuts, plates] as const;

  /** An empty case, once round the block: then there will be journeys. */
  const caseFor = (g: Pen, x: number, way: number, t: number) => {
    const run = Math.sin((t / 60) * TAU * 100);
    const y = 0.4;
    somebody(g, x, y, way * 27, { coat: ink.gold, legs: ink.black, hair: [120, 74, 44], hat: "cap", hatInk: ink.brick, scarf: ink.rose }, { near: 0.35, far: 1.2 + run * 0.5, step: run, lean: 0.04 });
    const [hx, hy] = handOf(way * 27, 0.35, { lean: 0.04 });
    at(g, x + hx, y + hy, 0.9, () => {
      draw(g, "M-2.6 2.2L-2.6 0L2.6 0L2.6 2.2", 0.9, c(ink.black, 1, 0.9));
      plate(g, -7.6, 2, 15.2, 9.6, 1.4, c([176, 96, 66], 0.98, 0.86), 0.5);
      for (const v of [-4.4, 4.4]) box(g, v - 0.6, 2.2, 1.2, 9.2, c(ink.cream, 0.9, 0.7));
      disc(g, 0.4, 6.6, 1.8, c(ink.blue, 0.98, 0.9), 0.3);
    }, run * 0.06);
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, ink.night, ink.plum, -60, pick(1, 1.3));
        stars(g, from, RIGHT, -96);
        for (let i = -1; left(i) + W > from; i++) if (i < 0 || i > 5) quiet(g, i);
        for (let i = 0; i < 6; i++) if (left(i) + W > from) room(g, i);
        // The pavement.
        box(g, from, ROOM.floor + 2, RIGHT - from, 12, c(mix(ink.stone, ink.night, pick(0, 0.5)), 0.7, 0.5));
        draw(g, `M${from} ${ROOM.floor + 2}L${RIGHT} ${ROOM.floor + 2}`, 0.7);
      },
      moves: (g, sinceOpened, from) => {
        const t = (sinceOpened + STARTS) % 60;
        const thump = t > DAY.lands ? Math.exp(-(t - DAY.lands) * 3.4) * Math.sin((t - DAY.lands) * 24) * 1.7 : 0;
        for (let i = 0; i < 6; i++) {
          const [x, { floor, top }] = [left(i), ROOM];
          if (x + W < from) break;
          const lit = acts(i, t);
          if (!light) {
            // The light of the one whose turn it is falls out into the street.
            glow(g, x + W / 2, top + 26, 34, ink.lamp, (i === 1 ? 0 : 0.2) * lit);
            pool(g, x + W / 2, -1, 36, ink.lamp, 0.12 + 0.5 * lit, 5);
          }
          // Whatever stands in a room feels it when next door has landed.
          g.save();
          g.translate(0, thump * Math.max(0, 1 - i * 0.24));
          DOING[i](g, x, t, thump);
          g.restore();
          if (i === 0) flags(g, [x + 1, top + 3], [x + W - 1, top + 3], 5, t);
          confetti(g, x + 2, x + W - 2, t - TWELVE - 0.5 - (i % 3) * 0.5, 7, i ? 24 : 60, 60, floor, 4 + i);
          box(g, x, top, W, floor - top + 2, light ? `rgba(236,238,250,${0.16 * (1 - lit)})` : `rgba(18,16,52,${0.22 * (1 - lit) * (i === 1 ? 0.5 : 1)})`);
        }
        lamps(g, t);
        // First to the left, and later home again: always past rooms that wait, never before the one that is lit.
        const [out, home] = [(t - 1) / 17, (t - 42.8) / 17];
        if (out > 0 && out < 1) caseFor(g, 262 - out * 700, -1, t);
        if (home > 0 && home < 1) caseFor(g, -438 + home * 700, 1, t);
      },
    },
  };
};
