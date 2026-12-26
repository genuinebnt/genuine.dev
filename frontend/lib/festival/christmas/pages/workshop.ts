import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the wall ends and the floor begins. */
const FOOT = -9;
/** The belt that carries everything through the room, as high as an elf's elbow, and how far apart two things stand on it. */
const BELT = { from: -420, to: 168, y: -19, gap: 28 };
/** So many things go by in a minute. The belt waits a moment under the press that makes a parcel of each. */
const STEPS = 12;
const BEAT = 60 / STEPS;
/** The press stands here, over a place where a thing waits. */
const PRESS = { x: 70, y: -70 };

type Toy = "bear" | "engine" | "duck" | "doll" | "drum" | "boat" | "rocket" | "blocks";
const TOYS: readonly Toy[] = ["bear", "engine", "duck", "doll", "drum", "boat", "rocket", "blocks"];
/** The boards of a rack, from the lowest up. */
const BOARDS = [-38, -61, -84, -107];
/** How large the toys are on the shelves, and on the belt: seen across a whole page they are small enough. */
const LARGE = 1.4;
/** The ladder at the right rack, and the duck that belongs beside it. Seconds: it is carried up and set in its place, looks round, and rolls off again. */
const LADDER = { x: 133, leans: 9 };
const DUCK = { x: 153.5, y: BOARDS[2], lifted: 11, there: 21.4, stands: 24.4, rolls: 50.4, caught: 51.6 };
/** This place on the belt stays empty for somebody who only wants to sit down for a moment. */
const EMPTY = 9;
const NAP = { up: 22.6, sits: 24, wrapped: 43.4, off: 1.9, walks: 3.6, there: 21, bed: -42 };

/** Wiki: the workshop, where every kind of toy has a board of its own, and somebody small knows which. */
export const workshop: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, somebody, pool, elf, white, snowOn, gift, star, steam, stars } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const plank = (k: number) => c(mix(ink.wood, ink.gold, 0.18), k, k * 0.78);
  const beam = c(ink.bark, 0.9, 0.5);
  const dark: Rgb = pick([86, 100, 158], [10, 12, 34]);
  /** Two who are seen on no other page: one who came in a nightshirt, and the old one who knows the press. */
  const SLEEPY: Clothes = { coat: [142, 166, 214], legs: [214, 206, 196], hair: [206, 120, 60], hat: "pointed", hatInk: [96, 124, 190], stripe: ink.cloth };
  const MASTER: Clothes = { coat: [88, 92, 112], legs: ink.bark, hair: [214, 214, 222], hat: "pointed", hatInk: ink.pine, apron: [178, 124, 74], scarf: ink.red };

  const toy: Record<Toy, (g: Pen, tint: Rgb) => void> = {
    bear: (g, tint) => {
      const fur = c(mix(ink.wood, tint, 0.16), 0.92, 0.84);
      for (const s of [-1, 1]) (disc(g, s * 2.4, -11.6, 1.4, fur, 0.35), disc(g, s * 3, -1.4, 1.7, fur, 0.35), disc(g, s * 3.4, -5, 1.3, fur, 0.35, 2));
      disc(g, 0, -4, 3.4, fur, 0.4, 4);
      disc(g, 0, -9.4, 3, fur, 0.4);
      disc(g, 0, -8.6, 1.3, c(ink.cream, 0.95, 0.9), 0.2, 0.9);
      for (const s of [-1, 1]) disc(g, s * 1.2, -10, 0.4, "#1c1822", 0);
      form(g, "M0-6.4L-2.4-7.6L-2.4-5.2ZM0-6.4L2.4-7.6L2.4-5.2Z", c(tint, 0.95, 0.9), 0.25);
    },
    engine: (g, tint) => {
      plate(g, -6.4, -7, 5, 5.4, 0.4, c(tint, 0.94, 0.84), 0.4);
      plate(g, -1.6, -5.2, 7.4, 3.6, 1.4, c(mix(tint, ink.pine, 0.6), 0.94, 0.84), 0.4);
      box(g, -7.2, -8, 6.6, 1.2, c(ink.gold, 0.95, 0.88));
      form(g, "M2.6-5L2.2-8.4L5-8.4L4.6-5Z", c(ink.line, 0.9, 0.44), 0.3);
      for (const x of [-4.6, -0.6, 3.6]) disc(g, x, -1.2, 1.4, c(ink.gold, 0.95, 0.88), 0.35);
    },
    duck: (g) => {
      form(g, "M-6-3C-4.6-6.4-1-4.6.6-5.4C-.6-9 2-11 4-9.8C5.4-9 5.4-7 4.4-5.8C6-3 3.6-1.4-1-1.4C-4-1.4-5.4-1.8-6-3Z", c([248, 206, 70], 0.95, 0.9), 0.4);
      form(g, "M5-8.4L7.6-7.8L5-7Z", c([236, 130, 50], 0.95, 0.9), 0.25);
      disc(g, 3.6, -8.4, 0.45, "#1c1822", 0);
      for (const x of [-2.6, 2.4]) disc(g, x, -0.9, 1, c(ink.red, 0.95, 0.88), 0.3);
    },
    doll: (g, tint) => {
      form(g, "M-4 0L-1.4-7L1.4-7L4 0Z", c(tint, 0.94, 0.84), 0.4);
      draw(g, "M-1.2-6.4L-3.4-4M1.2-6.4L3.4-4", 1);
      disc(g, 0, -9, 2.4, c(ink.skin, 0.95, 0.9), 0.35);
      form(g, "M-2.6-8.4C-3-12.4 3-12.4 2.6-8.4C1.6-10 -1.6-10-2.6-8.4Z", c([170, 96, 44], 0.95, 0.86), 0.3);
    },
    drum: (g, tint) => {
      form(g, "M-5-7L-5-1.4Q0 .6 5-1.4L5-7Z", c(tint, 0.94, 0.84), 0.4);
      draw(g, "M-5-6L-2.6-.6L0-6L2.6-.6L5-6", 0.5, gold);
      disc(g, 0, -7, 5, c(ink.cream, 0.97, 0.9), 0.4, 1.4);
      draw(g, "M-1-7.4L4.6-11M-2-7.2L-5.4-11", 0.7, c(ink.wood, 0.95, 0.9));
    },
    boat: (g, tint) => {
      form(g, "M-6-3.4L6-3.4L4-.2L-4-.2Z", c(tint, 0.94, 0.84), 0.4);
      draw(g, "M0-3.4L0-12", 0.6);
      form(g, "M.6-11.6L5.4-4.4L.6-4.4Z", c(ink.cloth, 0.98, 0.92), 0.35);
      form(g, "M-.6-10L-4.4-4.4L-.6-4.4Z", c(ink.red, 0.94, 0.86), 0.35);
    },
    rocket: (g, tint) => {
      form(g, "M-3.4 0L-1.8-4.4L1.8-4.4L3.4 0Z", c(ink.red, 0.95, 0.86), 0.35);
      form(g, "M-2.2-1.6C-3-6-2-10.4 0-13C2-10.4 3-6 2.2-1.6Z", c(mix(tint, [255, 255, 255], 0.5), 0.96, 0.88), 0.4);
      disc(g, 0, -7.4, 1.1, c(ink.blue, 0.95, 0.9), 0.3);
    },
    blocks: (g) => {
      ["A", "B", "C"].forEach((t, i) => {
        const [x, y] = [[-5, 0], [0.4, 0], [-2.3, -5]][i];
        plate(g, x, y - 5, 5, 5, 0.4, c([ink.red, ink.blue, ink.gold][i], 0.94, 0.84), 0.35);
        label(g, t, x + 2.5, y - 2.4, 3.8, "#fff", "800 {} ui-serif, Georgia, serif");
      });
    },
  };
  const TINTS = [ink.red, ink.blue, ink.pine, ink.plum, ink.gold];

  // ── The room ──
  const wall: Rgb = mix(ink.wood, ink.gold, 0.4);
  const room = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, 0);
    G.addColorStop(0, c(mix(ink.wood, ink.brick, 0.3), 0.34, 0.2));
    G.addColorStop(1, c(wall, 0.36, 0.3));
    box(g, from, -124, RIGHT - from, 124, G);
    for (let x = Math.ceil(from / 11) * 11; x < RIGHT; x += 11) box(g, x, -122, 0.5, 113, shine(ink.bark, light ? 0.13 : 0.3));
    // Its roof beams, and the posts that carry them.
    box(g, from, -122, RIGHT - from, 5, beam);
    for (const x of [-210, -318, -432, -604, -652].filter((v) => v > from)) {
      box(g, x, -122, 5, 113, beam);
      form(g, `M${x - 13}-117L${x + 18}-117L${x + 5}-101L${x}-101Z`, beam, 0);
    }
  };
  const floor = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, FOOT, 0, 0);
    G.addColorStop(0, plank(0.5));
    G.addColorStop(1, plank(0.7));
    box(g, from, FOOT, RIGHT - from, -FOOT, G);
    box(g, from, FOOT, RIGHT - from, 1, shine(ink.bark, 0.5));
    // Its boards come towards us from under the press.
    for (let i = -34; i < 13; i++) draw(g, `M${PRESS.x + i * 21} ${FOOT}L${PRESS.x + i * 24} 0`, 0.5, shine(ink.bark, 0.36));
  };
  /** A window with the northern lights behind it. */
  const outside = (g: Pen, x: number) => {
    g.save();
    g.beginPath();
    g.rect(x, -92, 38, 44);
    g.clip();
    const G = g.createLinearGradient(0, -92, 0, -48);
    G.addColorStop(0, light ? "rgb(160,198,232)" : "rgb(14,22,52)");
    G.addColorStop(1, light ? "rgb(226,238,248)" : "rgb(40,64,110)");
    box(g, x, -92, 38, 44, G);
    if (!light) {
      stars(g, x, x + 38, -60);
      for (let i = 0; i < 9; i++) box(g, x + i * 5 - 3, -88 + Math.sin(i * 0.9) * 5, 5.4, 22, `rgba(${i % 2 ? "90,230,170" : "120,150,240"},.16)`);
    }
    form(g, `M${x - 2}-47L${x - 2}-58Q${x + 10}-68 ${x + 20}-60T${x + 42}-62L${x + 42}-47Z`, light ? white : "rgb(120,138,184)", 0);
    g.restore();
    for (const v of [x - 1.4, x + 18, x + 37.4]) box(g, v, -93, 2, 46, c(ink.cream, 0.96, 0.44));
    for (const y of [-93.4, -72, -49]) box(g, x - 1.4, y, 41, 2, c(ink.cream, 0.96, 0.44));
    snowOn(g, `M${x}-49.6L${x + 37}-49.6`, 2.4);
  };
  /** A rack of shelves, every board with one kind of toy on it. All of it is behind the belt: it takes on a little of the colour of the wall. */
  const rack = (g: Pen, x: number, w: number, first: number) => {
    box(g, x - 7, -112, 6, 103, shine(dark, light ? 0.16 : 0.3));
    box(g, x, -114, w, 105, c(ink.bark, 0.42, 0.42));
    BOARDS.forEach((y, row) => {
      const kind = TOYS[(first + row) % TOYS.length];
      const n = Math.floor((w - 4) / 22);
      for (let i = 0; i < n; i++) {
        const at0 = x + 2 + ((i + 0.5) * (w - 4)) / n;
        // One place is empty, and before two others are the wheels.
        const isFree = y === DUCK.y && Math.abs(at0 - DUCK.x) < 1;
        const isHidden = (row === 1 || row === 2) && at0 > 10 && at0 < 40;
        if (isFree || isHidden) continue;
        at(g, at0, y, LARGE, () => toy[kind](g, TINTS[(i + row * 2 + first) % TINTS.length]));
      }
      box(g, x, y + 2.6, w, 3, shine(dark, light ? 0.16 : 0.34));
      plate(g, x - 1, y, w + 2, 2.8, 0.5, plank(0.86), 0.4);
    });
    // At the bottom are boxes, with what has no name yet.
    for (let i = 0; i < Math.floor(w / 18); i++) plate(g, x + 3 + i * 18, -24, 14, 15, 0.8, plank(0.7 - (i % 2) * 0.12), 0.45);
    for (const v of [x - 2, x + w - 1]) box(g, v, -116, 3, 107, plank(0.9));
    box(g, x - 3, -117, w + 6, 3, plank(0.9));
    box(g, x - 7, -118, w + 11, 109, light ? "rgba(236,222,206,.14)" : "rgba(34,24,30,.16)");
  };
  /** Walls have no end: they thin out at the top and at the right, and what stands in the room stays. */
  const thinned = (g: Pen, from: number) => {
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -124, 0, -92);
    const right = g.createLinearGradient(196, 0, RIGHT, 0);
    for (const [share, k] of [[0, 1], [1, 0]] as const) (up.addColorStop(share, `rgba(0,0,0,${k})`), right.addColorStop(1 - share, `rgba(0,0,0,${k})`));
    box(g, from, -126, RIGHT - from, 34, up);
    box(g, 196, -126, RIGHT - 196, 126 + FOOT, right);
    g.restore();
  };
  const lamp = (g: Pen, x: number, y: number, k: number) => {
    draw(g, `M${x}-124L${x} ${y - 6}`, 0.6);
    if (!light) (glow(g, x, y + 4, 30, ink.lamp, 0.5 * k), pool(g, x, -4, 40, ink.lamp, 0.4 * k, 5));
    form(g, `M${x - 8} ${y}C${x - 7} ${y - 6} ${x + 7} ${y - 6} ${x + 8} ${y}Z`, c(ink.pine, 0.94, 0.7), 0.5);
    disc(g, x, y + 0.8, 1.9, light ? c(ink.cream) : "rgb(255,232,170)", 0.3, 1.3);
  };
  /** The one lamp that matters hangs over the press, and what it lights is a cone. */
  const cone = (g: Pen) => {
    if (light) return;
    const { x } = PRESS;
    const G = g.createLinearGradient(0, -108, 0, 0);
    for (const [share, k] of [[0, 0.5], [0.4, 0.26], [1, 0.16]] as const) G.addColorStop(share, shine(ink.lamp, k));
    for (const spread of [0, 5]) form(g, `M${x - 5 - spread * 0.3}-108L${x + 5 + spread * 0.3}-108L${x + 36 + spread} -3L${x - 36 - spread} -3Z`, G, 0);
    pool(g, x, -4, 56, ink.lamp, 0.86, 7);
  };
  const ladder = (g: Pen, x: number, leans: number) => {
    for (const v of [0, 7]) draw(g, `M${x + v} ${FOOT + 2}L${x + v + leans} -114`, 1.3, plank(1));
    for (let u = 0.05; u < 1; u += 0.075) draw(g, `M${x + leans * u} ${FOOT + 2 - (112 + FOOT) * u}l7 0`, 1, plank(1));
  };

  // ── The belt and what stands over it ──
  const belt = (g: Pen, from: number) => {
    const { y, to } = BELT;
    const start = Math.max(from, BELT.from);
    pool(g, (start + to) / 2 - 6, -5, (to - start) / 2 + 16, dark, pick(0.4, 0.5), 4);
    for (let x = to - 20; x > start; x -= 66) (box(g, x, y + 4, 3.4, -y - 9, c(ink.line, 0.7, 0.34)), box(g, x - 3, -6, 9.4, 1.8, c(ink.line, 0.8, 0.4)));
    plate(g, start - 4, y, to - start + 8, 6.4, 3.2, c(ink.line, 0.84, 0.34), 0.6);
  };
  const press = (g: Pen) => {
    const { x, y } = PRESS;
    pool(g, x - 8, -7, 38, dark, pick(0.4, 0.4), 3.4);
    for (const v of [-23, 19]) (box(g, x + v, y, 4, -y - 7, c(ink.red, 0.92, 0.78)), box(g, x + v, y, 1.2, -y - 7, shine(dark, 0.3)), plate(g, x + v - 2, -8, 8, 2.4, 0.8, c(ink.red, 0.8, 0.6), 0.5));
    draw(g, `M${x + 20} ${y - 18}L${x + 20} ${y - 26}L${x + 27} ${y - 26}`, 2.4, c(ink.stone, 0.9, 0.7));
    plate(g, x - 28, y - 18, 56, 21, 3, c(ink.red, 0.95, 0.86), 0.8);
    box(g, x - 27, y - 0.6, 54, 3, shine(dark, 0.26));
    if (!light) box(g, x - 25, y - 17.4, 50, 1.4, "rgba(255,220,160,.6)");
    plate(g, x - 21, y - 14, 42, 12.6, 2, c(ink.cream, 0.96, 0.94), 0.5);
  };
  /** 0 up, 1 down over what waits under it. It is a hood: nobody sees how it is done. */
  const HOOD = { w: 27, h: 19.6 };
  const stamp = (g: Pen, down: number, t: number) => {
    const { x, y } = PRESS;
    const top = y + 4 + down * (BELT.y - HOOD.h + 0.6 - (y + 4));
    draw(g, `M${x} ${y + 2}L${x} ${top}`, 5, c(ink.stone, 0.94, 0.76));
    plate(g, x - HOOD.w / 2, top, HOOD.w, HOOD.h, 3, c(ink.gold, 0.95, 0.9), 0.7);
    box(g, x - HOOD.w / 2 + 0.6, top + 3, 4, HOOD.h - 3.6, shine(dark, 0.2));
    box(g, x - HOOD.w / 2, top + HOOD.h - 3.6, HOOD.w, 1.6, c(ink.red, 0.95, 0.86));
    star(g, x, top + 8.4, 4.4, c(ink.red, 0.95, 0.86), 0, 0.4);
    // The dials: one runs, the other shows how hard it presses.
    for (const [v, a] of [[-12, (t / 60) * TAU * 6], [12, -2.2 + down * 3.4]] as const) {
      disc(g, x + v, y - 7.6, 4.4, light ? "#fff" : "rgb(250,240,216)", 0.5);
      draw(g, `M${x + v} ${y - 7.6}l${(Math.cos(a) * 3.2).toFixed(2)} ${(Math.sin(a) * 3.2).toFixed(2)}`, 0.8, c(ink.red, 1));
    }
    COLOURED.forEach((tint, i) => disc(g, x - 4.4 + i * 3, y - 7.6, 1.1, shine(tint, Math.floor(t * 2) % 4 === i ? 1 : 0.35), 0.2));
  };
  const cog = (g: Pen, x: number, y: number, r: number, turn: number, tint: Rgb) => at(g, x, y, 1, () => {
    const n = Math.round(r * 1.1);
    g.beginPath();
    for (let i = 0; i < n * 4; i++) {
      const a = ((i + 0.5) / (n * 4)) * TAU;
      const R = i % 4 < 2 ? r : r * 0.82;
      g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    g.closePath();
    g.fillStyle = c(tint, 0.9, 0.66);
    g.fill();
    g.strokeStyle = pens.line;
    g.lineWidth = 0.6;
    g.stroke();
    disc(g, 0, 0, r * 0.5, c(mix(ink.wood, ink.gold, 0.4), 0.5, 0.24), 0.5);
    for (let i = 0; i < 4; i++) draw(g, `M0 0L${(Math.cos((i * TAU) / 4) * r * 0.56).toFixed(2)} ${(Math.sin((i * TAU) / 4) * r * 0.56).toFixed(2)}`, r * 0.13, c(tint, 0.9, 0.66));
    disc(g, 0, 0, r * 0.16, gold, 0.4);
  }, turn);
  /** Away from the lamp over the press everything sinks into the evening. `moves` are only darkened where something is. */
  const evening = (g: Pen, from: number, strong: number) => {
    if (light) return;
    const G = g.createLinearGradient(PRESS.x - 130, 0, PRESS.x + 130, 0);
    for (const [share, k] of [[0, 0.5], [0.34, 0.26], [0.42, 0], [0.58, 0], [0.7, 0.22], [1, 0.4]] as const) G.addColorStop(share, `rgba(16,12,30,${k * strong})`);
    box(g, from, -126, RIGHT - from, 128, G);
  };

  // ── What happens on the belt ──
  /** The belt goes one place on and waits. `u` is how far the beat is, `gone` how far it has gone in it, from 0 to 1. */
  const beatOf = (t: number) => {
    const step = Math.floor(t / BEAT);
    const u = (t / BEAT) % 1;
    return { step, u, gone: smooth(u / 0.46), down: smooth((u - 0.5) / 0.12) * smooth((0.94 - u) / 0.16) };
  };
  const placeOf = (i: number, gone: number) => PRESS.x - (i - gone) * BELT.gap;
  /** After the last place a parcel slides down behind those that are there already. */
  const slides = (x: number): readonly [number, number, number] => {
    const over = Math.max(0, x - 160) / 22;
    return [x + over * 3, BELT.y + over * over * 12, over * 0.24];
  };
  const SMALL = 23;
  const bow = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => form(g, "M0 0C-6-6.6-9-2.4 0 0C9-2.4 6-6.6 0 0ZM0 0L-4.4 3M0 0L4.4 3", gold, 0.5));
  /** The one in the nightshirt: sits down for a moment, falls asleep, is made a parcel of, and walks back to try again. */
  const sleepy = (g: Pen, t: number) => {
    const { step, gone } = beatOf(t);
    const ride = t > 30 || t < NAP.off ? placeOf(((EMPTY - step + 3) % STEPS) - 3, gone) : placeOf(EMPTY - step, gone);
    const seat = BELT.y + 5.8;
    if (t >= NAP.sits || t < NAP.off) {
      const isParcel = t >= NAP.wrapped || t < NAP.off;
      const jump = t < NAP.off ? t / NAP.off : 0;
      const x = t < NAP.off ? 154 + jump * 13 : ride;
      const y = seat + (t < NAP.off ? jump * (-1 - seat) - Math.sin(jump * Math.PI) * 9 : 0);
      const awake = isParcel ? 1 : 0;
      somebody(g, x - 2, y, SMALL, SLEEPY, { sits: true, up: true, near: 0.5, far: 0.4, lean: awake ? Math.sin(t * TAU) * 0.008 : 0.045 + Math.sin((t / 60) * TAU * 15) * 0.008 });
      if (isParcel) {
        // Everything is wrapped but the head and the feet.
        plate(g, x - 9.4, y - 14.8, 15.6, 9.6, 0.6, c(ink.red, 0.94, 0.8), 0.6);
        box(g, x + 1.6, y - 14.5, 4.3, 9, shine(dark, 0.16));
        box(g, x - 2.6, y - 14.8, 2, 9.6, gold);
        box(g, x - 9.4, y - 10.8, 15.6, 1.8, gold);
        bow(g, x - 2.6, y - 20.8, 0.52);
      } else
        for (let i = 0; i < 3; i++) {
          const u = ((t / 60) * 20 + i / 3) % 1;
          label(g, "Z", x + 3 + u * 6 + Math.sin(u * 7) * 1.4, y - 23 - u * 17, 2.6 + u * 3, shine(light ? [86, 96, 150] : [206, 218, 250], smooth(u * 5) * smooth((1 - u) * 3) * 0.95 * smooth((t - NAP.sits - 0.6) / 1.4)), "800 {} ui-rounded, system-ui, sans-serif");
        }
      return;
    }
    // On foot, with the bow still on the hat.
    const u = Math.min(1, Math.max(0, (t - NAP.walks) / (NAP.there - NAP.walks)));
    const x = 167 + (NAP.bed - 167) * (u * 0.8 + smooth(u) * 0.2);
    const walks = Math.min(1, Math.sin(u * Math.PI) * 6);
    const up = smooth((t - NAP.up) / (NAP.sits - NAP.up));
    const yawns = smooth((t - NAP.there) / 0.5) * (1 - smooth((t - NAP.up + 0.3) / 0.4));
    const isBack = u > 0 && u < 1;
    const y = -0.8 + up * (seat + 0.8) - Math.sin(up * Math.PI) * 6;
    somebody(g, x, y, isBack ? -SMALL : SMALL, SLEEPY, { near: 0.2 + yawns * 1.2 + Math.sin(x * 0.24) * 0.3 * walks, far: 0.2 + yawns * 2.2, step: Math.sin(x * 0.24) * 0.6 * walks + 0.1, lean: yawns * -0.02, up: up > 0.05, sits: up > 0.6 });
    if (t < NAP.up) bow(g, x + (isBack ? 0.6 : -0.6), y - 23.8, 0.46);
    // The paper does not hold him.
    const torn = (t - NAP.off) / 1.4;
    if (torn < 1) for (let i = 0; i < 7; i++) at(g, 166 + (i - 3) * (1 + torn * 6), -8 - Math.sin(torn * Math.PI) * (6 + (i % 3) * 5) + torn * 6, 1, () => box(g, -2, -1.6, 4, 3.2, shine(i % 3 ? ink.red : ink.gold, 1 - torn)), torn * (3 + i));
  };
  /** The duck, and the one who thinks it belongs on the shelf. */
  const duckElf = (g: Pen, t: number) => {
    const { lifted, there, stands, rolls, caught } = DUCK;
    const climbs = smooth((t - lifted) / (there - lifted)) * (1 - smooth((t - 28) / 5));
    const rung = climbs * 5;
    const y = -51 - 18.4 * ((Math.floor(rung) + smooth((rung % 1) * 1.6)) / 5);
    const x = LADDER.x + LADDER.leans * ((FOOT + 2 - y) / (112 + FOOT)) + 3;
    const sets = smooth((t - there) / (stands - there));
    const isUp = t > lifted && t < 33;
    const gives = isUp ? sets * (1 - smooth((t - stands) / 1)) : 0;
    const waits = smooth((t - rolls + 0.6) / 0.5) * (1 - smooth((t - caught) / 0.6));
    const reach = 1.02 + gives * 0.46 + waits * 0.16;
    const pose: Pose = { near: reach, far: 1.3 + 0.24 * Math.sin(rung * TAU) * smooth(climbs * 9) * smooth((1 - climbs) * 9), step: 0.16 + 0.34 * Math.sin((rung % 1) * Math.PI), up: true };
    somebody(g, x, y, 20, elf(1), pose);
    const [hx, hy] = [x + handOf(20, reach)[0], y + handOf(20, reach)[1]];
    const isHeld = t < stands || t > caught;
    if (isHeld) {
      const [dx, dy] = [hx + 4.4 + (DUCK.x - hx - 4.4) * sets * (t < stands ? 1 : 0), hy + 2.4 + (DUCK.y - hy - 2.4) * sets * (t < stands ? 1 : 0)];
      at(g, dx, dy, LARGE, () => toy.duck(g, ink.gold), sets > 0 && t < stands ? 0 : -0.06);
      disc(g, hx, hy, 0.86, c(ink.skin, 0.9, 0.8), 0.25);
    } else {
      // It has wheels.
      const falls = Math.max(0, (t - rolls - 0.5) / (caught - rolls - 0.5));
      const goes = smooth((t - rolls) / 0.6);
      at(g, DUCK.x - goes * 3 + Math.sin((t - stands) * 9) * 0.5 * (1 - smooth((t - stands) / 1)), DUCK.y + falls * falls * (hy + 2.4 - DUCK.y), LARGE, () => toy.duck(g, ink.gold), falls * 0.4 - goes * 0.1);
    }
  };

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        for (const x of [-88, -270, -592, -640]) if (x > from) outside(g, x);
        rack(g, 114, 104, 0);
        rack(g, -45, 87, 3);
        rack(g, -186, 96, 1);
        rack(g, -400, 100, 6);
        rack(g, -520, 84, 2);
        rack(g, -760, 110, 4);
        thinned(g, from);
        floor(g, from);
        evening(g, from, 0.46);
        // What stands near the lamp over the press gets some of its light.
        if (!light) glow(g, PRESS.x, -62, 150, ink.lamp, 0.26);
        for (const [x, y] of [[-209, -92], [-418, -94], [-545, -92]] as const) if (x > from) lamp(g, x, y, 0.6);
        // A bench by the window, where the names are painted.
        if (from < -560) {
          pool(g, -604, -4, 60, dark, pick(0.36, 0.5), 4);
          plate(g, -642, -25, 90, 3.4, 0.8, plank(1), 0.5);
          for (const x of [-638, -559]) box(g, x, -22, 3, 17, plank(0.9));
          ([["boat", -624, ink.red], ["bear", -606, ink.blue], ["doll", -574, ink.pine]] as const).forEach(([k, x, tint]) => at(g, x, -25, 1, () => toy[k](g, tint)));
          [ink.red, ink.gold, ink.blue, ink.pine].forEach((tint, i) => (plate(g, -596 + i * 4.4, -28.6, 3.4, 3.6, 0.5, c(ink.cloth, 0.9, 0.7), 0.3), box(g, -595.6 + i * 4.4, -28.8, 2.6, 0.9, c(tint, 0.98, 0.94))));
          for (const [x, i] of [[-546, 3], [-650, 6]] as const) somebody(g, x, -4, i === 6 ? SMALL : -SMALL, elf(i), { near: 1.3, far: 0.8 });
        }
        cone(g);
        ladder(g, LADDER.x, LADDER.leans);
        ladder(g, -176, 12);
        belt(g, from);
        lamp(g, PRESS.x, -108, 1.5);
        press(g);
        somebody(g, -167, -44, 20, elf(2), { near: 1.8, far: 1, step: 0.24, up: true });
      },
      moves: (g, t, from) => {
        const { step, u, gone, down } = beatOf(t);
        const { y, to, gap } = BELT;
        const start = Math.max(from, BELT.from);
        for (let x = to - ((((to - start) / 5.6 - ((step + gone) * gap) / 5.6) % 1) + 1) * 5.6 + 5.6; x > start; x -= 5.6) disc(g, x, y + 3.2, 1.5, c(ink.stone, 0.8, 0.5), 0.3);
        // What stands on it is counted from the place under the press.
        for (let i = -3; i < (PRESS.x - start) / gap + 1; i++) {
          const which = (((step + i) % STEPS) + STEPS) % STEPS;
          if (which === EMPTY) continue;
          const [x, foot, tips] = slides(placeOf(i, gone));
          if (x < start) continue;
          if (i < 1 || (i === 1 && u > 0.68)) at(g, x, foot, 1, () => gift(g, -8.6, 0, 17.2, 14.4, TINTS[(which * 3 + 1) % TINTS.length], which % 2 ? ink.gold : ink.cloth), tips);
          else at(g, x, y, LARGE * 0.94, () => toy[TOYS[(which * 3) % TOYS.length]](g, TINTS[which % TINTS.length]));
        }
        const isOnTheBelt = t >= NAP.sits || t < 0.4;
        if (isOnTheBelt) sleepy(g, t);
        stamp(g, down, t);
        // The wheels that drive it all.
        cog(g, 29, -80, 11.4, (t / 60) * TAU * 4, ink.gold);
        cog(g, 16.4, -92.6, 7, (-t / 60) * TAU * 6 + 0.2, ink.stone);
        // The parcels at the end, as high as they can be piled.
        pool(g, 194, -3, 32, dark, pick(0.36, 0.5), 3);
        ([[176, -3, 18, 14, 0], [194, -3, 20, 17, 1], [180, -17, 14, 12, 2], [196, -20, 16, 11, 3], [184, -29, 11, 9, 4], [214, -3, 14, 12, 2]] as const).forEach(([x, foot, w, h, i]) => gift(g, x, foot, w, h, TINTS[i], i === 4 ? ink.red : ink.gold));
        // Those who work at the belt lay a hand on what stops before them.
        const busy = smooth((u - 0.44) / 0.1) * smooth((1 - u) / 0.08);
        const pats = Math.sin(u * TAU * 5) * 0.07 * busy;
        const alarm = smooth((t - 37) / 0.6) * smooth((43.6 - t) / 0.8);
        const laughs = smooth((t - 45) / 0.8) * smooth((50 - t) / 1);
        const WORKERS: readonly (readonly [x: number, foot: number, s: number, who: Clothes, near: number, far: number])[] = [
          [28, -3, SMALL, elf(3), 0.7 + busy * 0.6 + pats + alarm * 0.5, 0.5 + busy * 0.4 + alarm * 1.6],
          [112, -9, -SMALL, MASTER, 0.6 + busy * 0.62 - pats + laughs * 0.3, 0.5 + busy * 0.7 + laughs * 1.4],
          [-84, -3, -SMALL, elf(4), 0.8 + busy * 0.5 + pats, 0.6 + busy * 0.4],
          [-196, -3, SMALL, elf(5), 0.8 + busy * 0.5 - pats, 0.6],
          [-252, -3, -SMALL, elf(1), 0.7 + busy * 0.6, 0.6 + busy * 0.4],
          [-336, -3, SMALL, elf(6), 0.7 + busy * 0.5 + pats, 0.6],
        ];
        plate(g, 105, -9, 13, 7, 0.6, plank(0.9), 0.5);
        for (const [x, foot, s, who, near, far] of WORKERS) if (x > from) somebody(g, x, foot, s, who, { near, far, step: 0.14 });
        duckElf(g, t);
        if (!isOnTheBelt) sleepy(g, t);
        // Whoever is near the lamp is warm from it, and all others belong to the evening.
        if (!light) {
          g.save();
          g.globalCompositeOperation = "source-atop";
          evening(g, from, 0.3);
          glow(g, PRESS.x, -40, 58, ink.lamp, 0.24);
          g.restore();
        }
        if (down > 0.7) for (let i = 0; i < 6; i++) star(g, PRESS.x + Math.cos((i * TAU) / 6) * 19, y - 9 + Math.sin((i * TAU) / 6) * 13, 1.5, gold, 0, 0);
        steam(g, PRESS.x + 27, PRESS.y - 26, 12, t, 20, 0.8, 0.5);
      },
    },
  };
};
