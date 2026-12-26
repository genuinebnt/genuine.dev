import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { PICTURE_LOOP } from "../../stage";
import { RIGHT } from "../../vista";
import { fireworks } from "../fireworks";
import { midnight } from "./brush";

const GROUND = -3;
/** A rack: four boards, and over them a card with the flower that is in it. The cat on it has to fit on a phone, which shows the lower 94. */
const RACK = { w: 52, h: 67, step: 56 };
const RACKS = [-36, 20, 76] as const;
const BOARDS = [GROUND - 4, GROUND - 18.8, GROUND - 32, GROUND - 49.8];
/** The door to the quay. */
const DOOR = { x: 146, w: 50, h: 84 };
/** Where the ladder stands for the one that was ordered, and how high its board is. */
const LADDER = 70;
/** The fifth of its ten rungs. */
const REACH = (RACK.h / 11) * 5;
/** Where the cat sits, where the little one lands, and where it stops. */
const CAT = 121;
/** Where a bucket stands in case of need. */
const BUCKET = 134;
const LANDS = 108;
const STOPS = 93;
/** The flower: where it opens, and how large it gets. */
const FLOWER = { x: STOPS - 8, y: -58, r: 35 };
/** Seconds of the evening. */
const DAY = { up: 5, down: 14, cart: 18, paw: 23, falls: 24.4, stops: 27, bucket: 28.8, lifts: 32.4, flower: 36.5, turns: 38.2, back: 45, scolds: 49, leaves: 49.5, home: 54.4 };
/** Whoever opens the page sees the cat first. */
const BEFORE = 22;

/** Wiki: where all the fireworks are kept, every flower on its own rack, and nobody may bring a flame. One small one has its own idea. */
export const rocketStore: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, somebody, pool, words } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const { burst } = fireworks(look);
  // By night wood and stone are blue: what is yellow is light.
  const timber: Rgb = pick(ink.wood, mix(ink.wood, [92, 84, 160], 0.4));
  const wood = (k = 1) => c(timber, 0.92 * k, 0.62 * k);
  const KINDS: readonly { name: string; tint: Rgb }[] = [{ name: "PEONY", tint: ink.rose }, { name: "WILLOW", tint: ink.gold }, { name: "STAR", tint: ink.blue }, { name: "RING", tint: ink.mint }, { name: "PALM", tint: ink.plum }];
  const keeper = { coat: ink.slate, legs: ink.iron, hair: [206, 208, 216] as Rgb, hat: "cap", hatInk: ink.brick, apron: ink.cream } as const;
  const porter = { coat: ink.mint, legs: ink.black, hair: [66, 46, 40] as Rgb, hat: "bobble", hatInk: ink.rose, scarf: ink.gold } as const;

  /** The flower of each kind, as somebody painted it on the card. */
  const flower = (g: Pen, x: number, y: number, r: number, kind: number, tint: string) => at(g, x, y, r / 7, () => {
    for (let i = 0; i < (kind === 2 ? 8 : 12); i++) {
      const a = (i / (kind === 2 ? 8 : 12)) * TAU;
      const [u, v] = [Math.cos(a), Math.sin(a)];
      if (kind === 1) draw(g, `M0-2Q${u * 5} ${-5 + v * 2} ${u * 6.4} ${3 + v * 2.4}`, 0.9, tint);
      if (kind === 0) for (const far of [2.4, 4.6, 6.6]) disc(g, u * far, v * far, far * 0.12 + 0.24, tint, 0);
      if (kind === 2) draw(g, `M${u * 1.4} ${v * 1.4}L${u * (i % 2 ? 4 : 7)} ${v * (i % 2 ? 4 : 7)}`, 1.1, tint);
      if (kind === 3) disc(g, u * 6, v * 6, 0.9, tint, 0);
      if (kind === 4 && i % 2) draw(g, `M0 0Q${u * 6}-6 ${u * 7} ${1 + v * 2}`, 1.5, tint);
    }
    if (kind === 3) disc(g, 0, 0, 1.4, tint, 0);
    if (kind === 4) draw(g, "M0 0L0 7", 0.9, tint);
  });
  /** A rocket on its stick, standing on x, y. */
  const rocket = (g: Pen, x: number, y: number, tint: Rgb, turn = 0, s = 1) => at(g, x, y, s, () => {
    draw(g, "M-1.5 0L-1.5-9", 0.8, wood(1.1));
    plate(g, -1.4, -13, 3.8, 9, 0.4, c(tint, 0.95, 0.82), 0.4);
    draw(g, "M-1.2-6.4L2.2-7.6M-1.2-9.4L2.2-10.6", 0.9, c(ink.cream, 0.95, 0.85));
    form(g, "M-2.2-13L.5-17.6L3.2-13Z", c(mix(tint, [60, 40, 90], 0.3), 0.95, 0.85), 0.4);
  }, turn);
  /** The end of a shell in its paper: it lies in the rack like a bottle. */
  const shell = (g: Pen, x: number, y: number, r: number, tint: Rgb, kind: number) => {
    disc(g, x, y, r, c(mix(ink.wood, ink.cream, 0.36), 0.94, 0.6), 0.45);
    disc(g, x, y, r * 0.74, c(tint, 0.95, 0.8), 0.35);
    flower(g, x, y, r * 0.52, kind, c(ink.cream, 0.98, 0.92));
  };
  const SHADE = "rgba(18,18,48,.36)";
  const rack = (g: Pen, x: number, kind: number, seed: number) => {
    const { w, h } = RACK;
    const { name, tint } = KINDS[kind];
    const q = seeded(seed);
    box(g, x, GROUND - h, w, h - 1, light ? c(mix(ink.wood, ink.night, 0.4), 0.42) : "rgba(20,20,42,.78)");
    BOARDS.forEach((y, row) => {
      if (row === 0) for (let i = 0; i < 3; i++) {
        plate(g, x + 4 + i * 15.4, y - 12.4, 13.6, 12.2, 0.6, wood(0.9 - i * 0.06), 0.45);
        draw(g, `M${x + 4 + i * 15.4} ${y - 8.6}l13.6 0M${x + 4 + i * 15.4} ${y - 3.6}l13.6 0`, 0.4);
        flower(g, x + 10.8 + i * 15.4, y - 6.1, 3, kind, c(tint, 0.95, 0.9));
      }
      if (row === 1) for (let i = 0; i < 4; i++) shell(g, x + 8.4 + i * 11.8, y - 5.6, 5.2, tint, kind);
      if (row === 2 || row === 3) for (let i = 0; i < 7; i++) rocket(g, x + 7 + i * 6.4, y, q() < 0.22 ? ink.cream : tint, (q() - 0.5) * 0.08, row === 3 ? 0.78 : 0.9);
      box(g, x, y, w, 1.8, wood(1));
      // A lip in front, so that nothing rolls out.
      if (row > 1) box(g, x, y - 3.4, w, 1.2, wood(0.82));
    });
    for (const px of [x - 1, x + w - 2]) plate(g, px, GROUND - h, 3, h, 0.3, wood(0.86), 0.4);
    plate(g, x - 2, GROUND - h - 2, w + 4, 3, 0.4, wood(1), 0.45);
    // Its card.
    const wide = 16 + name.length * 4.3;
    const left = kind === 2 ? x - 1 : x + (w - wide) / 2;
    plate(g, left, GROUND - h - 15, wide, 13.4, 1, c(ink.cream, 0.98, 0.8), 0.45);
    flower(g, left + 7.4, GROUND - h - 8.4, 5, kind, c(tint, 1, 1));
    words(g, name, left + 14 + name.length * 2.1, GROUND - h - 7.9, 5.6, light ? c(ink.black, 0.85) : "rgb(46,42,66)");
    if (light) return;
    // It stands in the shade, so that what happens before it is the bright thing.
    plate(g, x - 2.4, GROUND - h - 2.4, w + 4.8, h + 2.4, 0.4, SHADE, 0);
    plate(g, left - 0.3, GROUND - h - 15.3, wide + 0.6, 12.9, 1, SHADE, 0);
  };
  const wall = (g: Pen, from: number) => {
    const G = g.createLinearGradient(RIGHT - 36, 0, RIGHT, 0);
    G.addColorStop(0, c(pick(mix(ink.brick, ink.stone, 0.45), [96, 84, 156]), 0.5, 0.32));
    G.addColorStop(1, light ? "rgba(250,251,252,0)" : "rgba(11,13,18,0)");
    box(g, from, -126, RIGHT - from, 126, G);
    const q = seeded(9);
    for (let y = -121, row = 0; y < -6; y += 7, row++) for (let x = -890 + (row % 2) * 7; x < RIGHT - 30; x += 14) {
      const k = q();
      if (x > from && k < 0.4) plate(g, x, y, 13, 6, 0.6, shine(k < 0.2 ? [60, 26, 40] : [255, 226, 200], light ? 0.09 : 0.05), 0);
    }
    box(g, from, GROUND, RIGHT - from, 5, c(pick(ink.stone, [104, 100, 168]), 0.8, 0.44));
    draw(g, `M${from} ${GROUND}L${RIGHT - 20} ${GROUND}`, 0.6);
    // Iron ribs under the vault.
    for (let x = 134; x > -880; x -= 168) {
      if (x < from) continue;
      box(g, x, -126, 7, 124, c(ink.iron, 0.6, 0.42));
      draw(g, `M${x} -96Q${x - 10} -116 ${x - 32} -122M${x + 7} -96Q${x + 17} -116 ${x + 39} -122`, 2, c(ink.iron, 0.6, 0.42));
    }
  };
  /** A lamp that cannot set fire to anything: its light is behind thick glass and a cage. */
  const caged = (g: Pen, x: number, y: number) => {
    draw(g, `M${x} -126L${x} ${y - 8}`, 0.9, c(ink.iron, 0.9, 0.8));
    form(g, `M${x - 8} ${y - 4}L${x - 3} ${y - 9}L${x + 3} ${y - 9}L${x + 8} ${y - 4}Z`, c(ink.iron, 0.94, 0.8), 0.5);
    form(g, `M${x - 4.6} ${y - 4}L${x - 4.6} ${y + 2}Q${x} ${y + 7} ${x + 4.6} ${y + 2}L${x + 4.6} ${y - 4}Z`, light ? c(ink.cream, 0.9) : "rgb(240,204,138)", 0.5);
    draw(g, `M${x - 1.6} ${y - 4}l0 8.6M${x + 1.6} ${y - 4}l0 8.6M${x - 4.6} ${y}l9.2 0`, 0.5, c(ink.iron, 0.94, 0.7));
  };
  /** The ring of a hatch in the floor. Whatever falls on iron strikes a spark. */
  const hatch = (g: Pen) => {
    plate(g, LANDS - 11, GROUND - 0.4, 23, 1.6, 0.4, c(ink.iron, 0.94, 0.84), 0.3);
    draw(g, `M${LANDS - 3.4} ${GROUND - 0.6}q-.6-4.6 3.4-4.6t3.4 4.6`, 1.3, c(ink.iron, 0.96, 0.95));
  };
  /** `since` is the time after it hit the iron: half a second, and one spark was enough. */
  const strikes = (g: Pen, since: number) => {
    const u = since / 0.55;
    if (u <= 0 || u >= 1) return;
    const [x, y, far] = [LANDS, GROUND - 5, 1 - (1 - u) ** 2.4];
    if (!light) glow(g, x, y, 24, [255, 236, 190], 0.95 * (1 - u));
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * (0.04 + (i / 8) * 0.92);
      const long = (i % 2 ? 9 : 14) * far;
      draw(g, `M${x + Math.cos(a) * long * 0.35} ${y + Math.sin(a) * long * 0.35 + u * u * 3}L${x + Math.cos(a) * long} ${y + Math.sin(a) * long + u * u * 5}`, 1.2 * (1 - u * 0.5), shine(light ? [226, 128, 20] : [255, 240, 200], (1 - u) ** 0.6));
    }
  };
  const redBucket = (g: Pen, x: number, y: number, s: number, turn = 0, tint: Rgb = [206, 70, 72], handle = 0) => at(g, x, y, s, () => {
    if (handle > 0.05) draw(g, `M-5.6-10.6Q0 ${-10.6 - 9.4 * handle} 5.6-10.6`, 0.9, c(ink.iron, 0.96, 0.95));
    form(g, "M-6-11L6-11L4.6 0L-4.6 0Z", c(tint, 0.95, 0.78), 0.5);
    draw(g, "M-5.6-8.4L5.6-8.4", 0.8, c(ink.cream, 0.9, 0.7));
  }, turn);
  const door = (g: Pen) => {
    const { x, w, h } = DOOR;
    const arch = `M${x} ${GROUND}L${x} ${GROUND - h + 20}Q${x + w / 2} ${GROUND - h - 14} ${x + w} ${GROUND - h + 20}L${x + w} ${GROUND}Z`;
    form(g, arch, light ? "rgb(206,226,244)" : "rgb(26,32,70)", 0);
    inside(g, arch, () => {
      // Water, the other side of the harbour, and a moon that has nothing to do with it.
      const q = seeded(6);
      for (let v = x - 2; v < x + w; ) {
        const [ww, hh] = [5 + q() * 7, 8 + q() * 18];
        box(g, v, GROUND - 22 - hh, ww, hh, light ? "rgb(174,196,222)" : "rgb(44,50,96)");
        if (!light) for (let k = 0; k < 3; k++) if (q() < 0.6) box(g, v + 1 + q() * (ww - 3), GROUND - 20 - q() * (hh - 4) - 4, 1.2, 1.6, "rgb(255,214,140)");
        v += ww + 0.4;
      }
      box(g, x, GROUND - 22, w, 22, light ? "rgb(150,184,216)" : "rgb(24,34,78)");
      box(g, x, GROUND - 6, w, 6, c(ink.stone, 0.8, 0.5));
    });
    draw(g, arch.replace("Z", ""), 3.4, c(ink.stone, 0.8, 0.56));
    // Its two leaves stand open.
    for (const [a, way] of [[x - 1.6, -1], [x + w + 1.6, 1]] as const) {
      form(g, `M${a} ${GROUND}L${a} ${GROUND - h + 19}L${a + way * 11} ${GROUND - h + 13}L${a + way * 11} ${GROUND + 1}Z`, c([176, 70, 72], 0.9, 0.56), 0.5);
      draw(g, `M${a} ${GROUND - 14}l${way * 11} .4M${a} ${GROUND - 50}l${way * 11}-3`, 1.1, c(ink.iron, 0.9, 0.7));
    }
  };
  const noFlame = (g: Pen, x: number, y: number) => {
    disc(g, x, y, 8, c(ink.cream, 0.98, 0.86), 0.4);
    draw(g, `M${x - 3} ${y + 4}L${x + 1} ${y - 2}`, 1.2, "rgb(150,104,70)");
    form(g, `M${x + 1} ${y - 1.4}c-2.4-1-.6-3 .8-4.8c.4 1.6 2.6 2.6 1 4.6Z`, "rgb(240,150,50)", 0.2);
    pens.draw(g, `M${x + 6.6} ${y}a6.6 6.6 0 1 1-13.2 0a6.6 6.6 0 1 1 13.2 0M${x - 4.6} ${y - 4.6}L${x + 4.6} ${y + 4.6}`, 1.7, light ? "rgb(206,64,66)" : "rgb(206,80,80)");
  };
  /** The cat of the house, sitting; `paw` is how far one of its feet is out, and `looks` where its nose points (-1 left, 1 right). */
  const cat = (g: Pen, x: number, y: number, tail: number, paw: number, looks: number) => at(g, x, y, 1, () => {
    const fur = c([84, 76, 98], 0.96, 0.95);
    draw(g, `M5-1.4Q12 ${-1 - tail} 11 ${-7 - tail}Q10 ${-10 - tail} 13 ${-11 - tail * 1.4}`, 2, fur);
    form(g, "M-4.4 0C-5-6-3.4-9.6-1-11C3-11 6.6-5 6.6 0Z", fur, 0.45);
    if (paw > 0.02) draw(g, `M-3-4.4Q-5.6 ${-6 - paw} ${-4 - paw * 5} ${-3.4 - paw * 0.6}`, 1.9, fur);
    at(g, -1.6 + looks * 0.8, -12.6, 1, () => {
      form(g, "M-4 0C-4-4-3-4.6-3.4-7L-1-5.2L1.2-5.2L3.4-7C3-4.6 4-4 4 0C3.4 3.4-3.4 3.4-4 0Z", fur, 0.45);
      for (const v of [-1.5, 1.5]) disc(g, v + looks * 0.8, -1.2, 0.8, light ? "rgb(214,226,110)" : "rgb(226,240,130)", 0);
      for (const v of [-1.5, 1.5]) box(g, v + looks * 1.1 - 0.18, -1.9, 0.4, 1.5, "rgb(24,22,34)");
      form(g, `M${looks * 0.8 - 0.6} .3l1.2 0l-.6 .8Z`, c(ink.rose, 0.95), 0);
    });
    form(g, "M-1.6-9.4L3-9.4L.8-7.2Z", c(ink.rose, 0.95, 0.9), 0.3);
  });
  const ladder = (g: Pen, x: number) => {
    const [foot, top] = [[x - 9, GROUND], [x, GROUND - RACK.h]] as const;
    for (const v of [0, 7]) draw(g, `M${foot[0] + v} ${foot[1]}L${top[0] + v} ${top[1] - 3}`, 1.8, wood(1.05));
    for (let i = 1; i < 11; i++) {
      const u = i / 11;
      draw(g, `M${foot[0] + (top[0] - foot[0]) * u} ${foot[1] + (top[1] - foot[1]) * u}l7 0`, 1.2, wood(1.1));
    }
  };

  /** The one that wanted to be a flower, `since` seconds after it opened. By night it is made of light, and by day of paper. Its petals come down one after the other, and all of them into the bucket. */
  const PETALS = [[10, 1, 0.26], [8, 0.72, 0.24], [6, 0.44, 0.2]] as const;
  const paperFlower = (g: Pen, since: number, catcher: readonly [number, number]) => {
    const { x, y, r } = FLOWER;
    const open = (late: number) => {
      const u = Math.min(1, Math.max(0, (since - late) / 1));
      return 1 - (1 - u) ** 3 * Math.cos(u * 4);
    };
    const G = g.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [share, day, night, much] of [[0, [255, 236, 200], [255, 246, 214], 0.95], [0.42, [240, 150, 160], [255, 176, 170], 0.8], [1, ink.rose, [255, 104, 140], 0.62]] as const) G.addColorStop(share, shine(light ? day as Rgb : night as Rgb, light ? 0.97 : much));
    const petal = (long: number, wide: number, fill: string | CanvasGradient) => {
      form(g, `M0 0Q${long * 0.45} ${-long * wide * 1.3} ${long * 0.9} ${-long * wide * 0.6}Q${long * 1.04} 0 ${long * 0.9} ${long * wide * 0.6}Q${long * 0.45} ${long * wide * 1.3} 0 0Z`, fill, light ? 0.45 : 0);
      draw(g, `M${long * 0.2} 0L${long * 0.8} 0`, 0.5, shine(light ? [150, 50, 80] : [255, 236, 220], light ? 0.4 : 0.7));
    };
    const turn = since * 0.07;
    let nth = 0;
    for (const [ring, [n, share, wide]] of PETALS.entries()) for (let i = 0; i < n; i++, nth++) {
      const a = (i / n) * TAU + ring * 0.4 + turn;
      // They let go in no order anybody could see.
      const falls = 3.2 + ring * 1 + ((i * 7) % n) * (1.5 / n);
      const u = (since - falls) / 1.6;
      if (u >= 1) continue;
      const long = r * share * open(ring * 0.12);
      if (u <= 0) at(g, x, y, 1, () => petal(long, wide, G), a);
      else {
        const [sx, sy] = [x + Math.cos(a) * long * 0.5, y + Math.sin(a) * long * 0.5];
        const way = smooth(u);
        const size = long * (1 - smooth(u * 2)) + 8 * smooth(u * 2);
        at(g, sx + (catcher[0] - sx) * way + Math.sin(u * 8 + nth) * 5 * (1 - u) * smooth(u * 4), sy + (catcher[1] - sy) * u ** 1.5, 1, () => {
          g.translate(-size * 0.5, 0);
          petal(size, wide + 0.08, shine(light ? [226, 110, 130] : mix([255, 150, 160], [255, 224, 190], ring / 2), 0.95));
        }, a + u * (nth % 2 ? 4 : -4));
      }
    }
    const heart = 1 - smooth((since - 7) / 0.6);
    if (heart > 0.02) for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + turn;
      const far = Math.sqrt(i) * 1.7 * open(0.2);
      disc(g, x + Math.cos(a) * far, y + Math.sin(a) * far, 1.5 * heart, light ? c(ink.gold, 0.98) : shine([255, 246, 206], heart), light ? 0.3 : 0);
    }
  };

  return {
    beside: {
      view: (g, from) => {
        wall(g, from);
        door(g);
        if (!light) {
          pool(g, 60, GROUND + 1, 120, ink.lamp, 0.42, 6);
          glow(g, 60, -80, 120, ink.lamp, 0.12);
        }
        // The light of the lamps is behind the cards, and not on the words.
        const lamps = [60, -120, -290, -460, -630, -800].filter((x) => x > from);
        if (!light) for (const x of lamps) glow(g, x, -101, 44, ink.lamp, 0.46);
        RACKS.forEach((x, i) => rack(g, x, i, 11 + i));
        for (let x = RACKS[0] - RACK.step * 2 - 56, i = 0; x > from - RACK.w; x -= RACK.step, i++) if (i % 5 !== 3) rack(g, x, 3 + (i % 2), 21 + i);
        for (const x of lamps) caged(g, x, -101);
        noFlame(g, -67, -80);
        // Sand, for the day it is needed. It is today.
        plate(g, -92, GROUND - 40, 48, 2.4, 0.4, wood(1), 0.4);
        words(g, "SAND", -68, GROUND - 60, 7, c(ink.cream, 0, 0.7));
        if (light) words(g, "SAND", -68, GROUND - 60, 7, c([176, 60, 62], 0.95));
        for (const x of [-82, -54]) redBucket(g, x, GROUND - 40, 1.05);
        plate(g, -90, GROUND - 17, 44, 17, 1, c([206, 70, 72], 0.9, 0.62), 0.5);
        form(g, `M-88 ${GROUND - 17}Q-78 ${GROUND - 25}-66 ${GROUND - 20}Q-54 ${GROUND - 25}-48 ${GROUND - 17}Z`, c([224, 196, 140], 0.95, 0.72), 0.45);
        draw(g, `M-64 ${GROUND - 19}l10-17`, 1.4, wood(1.1));
        ladder(g, LADDER);
        hatch(g);
      },
      moves: (g, now, from) => {
        const t = (now + BEFORE) % PICTURE_LOOP;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);

        // ── Far away, over the water, it has begun already ──
        const { x: dx, w: dw, h: dh } = DOOR;
        inside(g, `M${dx} ${GROUND - 40}L${dx} ${GROUND - dh + 20}Q${dx + dw / 2} ${GROUND - dh - 14} ${dx + dw} ${GROUND - dh + 20}L${dx + dw} ${GROUND - 40}Z`, () => {
          // Very small, and not while something larger is on.
          g.globalAlpha = 0.5;
          if (!light) for (let i = 0; i < 5; i++) {
            const u = ((now + BEFORE + 13 - i * 6 + PICTURE_LOOP) % PICTURE_LOOP) / 3;
            if (u < 1) burst(g, dx + 10 + ((i * 17) % 32), GROUND - 58 - ((i * 7) % 12), 5, u, [ink.gold, ink.rose, ink.mint][i % 3], i + 3);
          }
          g.globalAlpha = 1;
        });

        // ── What there is to see: the lamps are turned down for it, and its light is on everything ──
        const opened = t - DAY.flower;
        const glows = opened > 0 ? smooth(opened * 2) * (1 - smooth((opened - 3.6) / 3.8)) : 0;
        const lampsDown = smooth((opened + 0.4) / 0.6) * (1 - smooth((opened - 4) / 1.2));
        if (!light && lampsDown > 0.01) box(g, from, -126, RIGHT - from, 131, `rgba(10,11,32,${(0.56 * lampsDown).toFixed(3)})`);
        if (!light && glows > 0.01) {
          glow(g, FLOWER.x, FLOWER.y, 112, [255, 112, 140], 0.46 * glows);
          pool(g, FLOWER.x, GROUND + 1, 84, [255, 140, 150], 0.66 * glows, 5);
        }

        // ── The cart: it brings nobody any trouble, and leaves with one more ──
        const gone = smooth((t - DAY.leaves) / 5);
        const comes = smooth(t / 4);
        const cartAt = 178 + (1 - comes) * 74 + gone * 74;
        const drives = t < 4 || (t > DAY.leaves && t < DAY.leaves + 5);
        const looksIn = t > DAY.stops && t < DAY.back;
        // Going away they pull it behind them.
        const pulls = gone > 0;
        somebody(g, cartAt + (pulls ? 27.3 : 29), GROUND, pulls ? 27 : -27, porter, { near: pulls ? -0.6 : looksIn ? 1.5 : 0.85, far: pulls ? 0.3 : looksIn ? 1.3 : 0.8, step: drives ? 0.8 * Math.sin((cartAt / 13) * TAU) : 0.1, lean: looksIn ? -0.02 : pulls ? 0.03 : 0 });
        rocket(g, cartAt - 9, GROUND - 9, ink.mint, 0.08);
        rocket(g, cartAt - 3, GROUND - 9, ink.plum, -0.05);
        if (t > DAY.cart + 3.6) rocket(g, cartAt + 3.6, GROUND - 9, ink.gold, 0.05);
        plate(g, cartAt - 14, GROUND - 14, 25, 8, 0.6, c([206, 70, 72], 0.95, 0.7), 0.5);
        draw(g, `M${cartAt + 10} ${GROUND - 10}L${cartAt + 21} ${GROUND - 14.4}`, 1.3, wood(1.1));
        for (const v of [-8, 6]) at(g, cartAt + v, GROUND - 4, 1, () => {
          disc(g, 0, 0, 4, wood(0.9), 0.5);
          draw(g, "M-3.4 0L3.4 0M0-3.4L0 3.4", 0.7);
        }, cartAt / 4);

        // ── Whoever keeps all this ──
        const climb = smooth((t - DAY.up) / 5) * (1 - smooth((t - DAY.down) / 4));
        const [ladX, stand, works] = [LADDER - 6, 154, STOPS + 13];
        // Up and down, over to the cart, back in a hurry with a bucket, and at last to put it where it belongs.
        const walks = [[DAY.cart, DAY.cart + 3.2, ladX, stand], [DAY.falls + 0.6, DAY.bucket - 0.4, stand, works], [DAY.back, DAY.back + 3, works, BUCKET - 8], [DAY.home, 59.4, BUCKET - 8, ladX]] as const;
        let [kx, way, onFoot] = [ladX, 1, false];
        for (const [a, b, x1, x2] of walks) if (t >= a) {
          kx = x1 + (x2 - x1) * smooth((t - a) / (b - a));
          onFoot = t < b;
          way = Math.sign(x2 - x1);
        }
        if (t >= 59.4) way = 1;
        const rung = (t > DAY.up && t < DAY.up + 5) || (t > DAY.down && t < DAY.down + 4);
        const ordered = t > DAY.up + 5.6 && t < DAY.cart + 3.6;
        const hop = t > DAY.bucket && t < DAY.lifts ? Math.max(0, Math.sin((t - DAY.bucket) * 3.8)) ** 3 * Math.min(1, (t - DAY.bucket) / 0.6) : 0;
        const lift = smooth((t - DAY.lifts) / 1.2);
        const upright = smooth((t - DAY.turns) / 1);
        const carries = t > DAY.falls + 1.1 && t < DAY.back + 3.4;
        const scolds = t > DAY.scolds && t < DAY.home - 0.6;
        const looksUp = t > DAY.lifts + 1 && t < DAY.back;
        // On the way it hangs from its handle; over the shell and under the petals both hands are on it.
        const bucketHangs = 1 - smooth((t - DAY.bucket + 0.8) / 0.4) + smooth((t - DAY.back) / 0.4);
        const cx = kx + climb * 4;
        const near = climb > 0.02 ? (rung ? 1.35 + beat(60) * 0.3 : t < DAY.up + 5.6 ? 1.7 : 1.1) : ordered ? 1 : carries ? 0.8 + 0.3 * bucketHangs - 0.3 * smooth((t - DAY.bucket + 0.5) / 0.5) * (1 - lift) + hop * 0.5 : scolds ? 1.7 + beat(90) * 0.18 : 0.2;
        const lean = carries && !looksUp ? 0.03 : looksUp ? -0.02 : 0;
        somebody(g, cx, GROUND - climb * REACH, way * 27, keeper, {
          up: climb > 0.02,
          near,
          far: climb > 0.02 ? (rung ? 1.35 - beat(60) * 0.3 : 1.2) : carries && !looksUp ? 0.8 : looksUp ? 1.1 + glows * 0.6 : 0.1,
          step: climb > 0.02 ? 0.35 + (rung ? beat(60) * 0.35 : 0) : onFoot ? 0.8 * Math.sin((cx / 13) * TAU) : 0.1,
          lean,
        });
        const [hx, hy] = handOf(way * 27, near, { lean });
        if (ordered) rocket(g, cx + hx + 1, GROUND - climb * REACH + hy + 5, ink.gold, 0.1);

        // ── And the one that could not wait ──
        const falls = Math.min(1, Math.max(0, (t - DAY.falls) / 0.75));
        const rolls = smooth((t - DAY.falls - 0.75) / (DAY.stops - DAY.falls - 0.75));
        const TOP = GROUND - RACK.h - 4.6;
        const small = t < DAY.falls ? [CAT - 10 - smooth((t - DAY.paw - 0.6) / 0.8) * 3.4, TOP] : [CAT - 13.4 + (LANDS - CAT + 13.4) * falls + (STOPS - LANDS) * rolls, TOP + (RACK.h + 2) * falls * falls - Math.abs(Math.sin(rolls * TAU * 1.5)) * 5 * (1 - rolls)];
        // The cat has more of them behind its back.
        const another = smooth((t - 55.5) / 2.5);
        if (t > 55) small[0] = CAT - 10 * another, (small[1] = TOP);
        if (t < DAY.bucket || t > 55) {
          at(g, small[0], small[1], 1.15, () => {
            disc(g, 0, 0, 2.6, c(ink.rose, 0.98, 0.95), 0.45);
            flower(g, 0, 0, 1.7, 2, c(ink.cream, 0.98));
          }, t > 55 ? -another * TAU : -rolls * TAU * 2 - falls * TAU);
          const lit = t > 55 ? 0 : smooth((t - DAY.falls - 0.95) / 0.5);
          strikes(g, t - DAY.falls - 0.75);
          if (lit > 0) for (let i = 0; i < 7; i++) {
            const u = (t * 2.3 + i / 7) % 1;
            const a = i * 2.4 + Math.floor(t * 2.3 + i / 7);
            if (!light && i === 0) glow(g, small[0], small[1] - 2, 20, ink.lamp, 0.8 * lit);
            draw(g, `M${small[0] + Math.cos(a) * 3 * u} ${small[1] - 2 - u * 5}l${Math.cos(a) * 3} ${-2.4}`, 0.7, shine(light ? [214, 130, 30] : [255, 226, 160], (1 - u) * lit));
          }
        }
        // The bucket goes over it. It hops, and its rim is bright.
        const over = smooth((t - DAY.bucket + 0.5) / 0.5);
        if (over > 0.9 && t < DAY.flower) {
          const k = (0.35 + hop * 0.8 + lift * 0.5) * (1 - smooth((t - DAY.flower + 1) / 1));
          if (!light) glow(g, STOPS, GROUND - 2, 30 + hop * 14, ink.lamp, 0.8 * k);
          pool(g, STOPS, GROUND + 0.6, 17, light ? [240, 170, 50] : ink.lamp, k, 3);
        }
        const inHand = [kx + hx, GROUND + hy + 11] as const;
        const [away, put] = [smooth((t - DAY.back + 0.2) / 0.6), smooth((t - DAY.back - 3) / 0.4)];
        const stays = [BUCKET, GROUND - 6] as const;
        const between = (a: readonly [number, number], b: readonly [number, number], share: number) => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share] as const;
        const upsideDown = [STOPS, GROUND - 6 - hop * 5 - lift * 4] as const;
        const catches = [STOPS, GROUND - 9] as const;
        const bucketAt = put > 0 ? between(inHand, stays, put) : away > 0 ? between(catches, inHand, away) : over > 0 ? between(between(inHand, upsideDown, over), catches, upright) : between(stays, inHand, smooth((t - DAY.falls - 1.1) / 0.3));

        // It only wanted to be a flower. Everybody looks up.
        const rise = smooth((t - DAY.lifts - 0.5) / (DAY.flower - DAY.lifts - 0.5));
        if (rise > 0 && opened < 0) {
          const high = GROUND - 6 - FLOWER.y;
          for (let i = 0; i < 7; i++) {
            const v = Math.max(0, rise - i * 0.03);
            const [fx, fy] = [STOPS - 4 * v + Math.sin(v * 9) * 5 * (1 - v), GROUND - 6 - v * high];
            if (!light && i === 0) glow(g, fx, fy, 26, ink.lamp, 0.85);
            disc(g, fx, fy, 1.5 - i * 0.18, shine(light ? [220, 130, 30] : [255, 230, 170], 1 - i * 0.14), 0);
          }
        }
        // The cat has seen nothing.
        const looks = t < DAY.paw ? 0.6 * Math.sign(beat(3, 1)) * smooth(Math.abs(beat(3, 1)) * 4) : t < DAY.falls + 4 ? -1 : t < DAY.back ? -0.7 : -0.7 + 1.7 * smooth((t - DAY.back) / 0.6) * (1 - smooth((t - 58) / 1.6));
        cat(g, CAT, GROUND - RACK.h - 2, 1.4 + beat(14) * 1.4, smooth((t - DAY.paw) / 0.7) * (1 - smooth((t - DAY.falls - 0.2) / 0.6)), looks);
        if (!light && glows > 0.01) {
          g.save();
          g.globalCompositeOperation = "source-atop";
          const G = g.createRadialGradient(FLOWER.x, FLOWER.y, 14, FLOWER.x, FLOWER.y, 118);
          G.addColorStop(0, `rgba(255,150,160,${(0.46 * glows).toFixed(3)})`);
          G.addColorStop(1, "rgba(255,150,160,0)");
          box(g, FLOWER.x - 118, -126, 236, 126 + GROUND, G);
          g.restore();
        }
        const falling = opened > 0 && opened < 8.4;
        if (falling) paperFlower(g, opened, [bucketAt[0], bucketAt[1] - 5]);
        // What has fallen into the bucket still shines a little.
        const kept = smooth((opened - 4.4) / 2) * (1 - smooth((t - 52) / 2));
        if (!light && kept > 0.01) glow(g, bucketAt[0], bucketAt[1] - 6, 14, [255, 150, 160], 0.7 * kept);
        at(g, bucketAt[0], bucketAt[1], 1.1, () => {
          g.translate(0, 5.5);
          redBucket(g, 0, 0, 1, 0, [206, 70, 72], bucketHangs);
        }, (Math.PI * over - lift * 0.7) * (1 - upright) + hop * Math.sin(t * 6) * 0.16);
      },
    },
  };
};
