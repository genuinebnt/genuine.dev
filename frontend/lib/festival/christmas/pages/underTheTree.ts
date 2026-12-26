import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the floor ends at the wall, and how deep it is from there to our feet, in the same units as the width. */
const WALL = -38;
const DEEP = 170;
/** The door stands ajar: its frame at the left, its hinge at the right, and the lamp in the hall behind it. */
const DOOR = { jamb: 6, hinge: 62 };
const LAMP = { x: 20, z: -60 };
/** The trunk is as thick as a house, for somebody who is as tall as a thimble. */
const TRUNK = { x: 100, w: 38, foot: -18 };
/** The railway round it: a long flat ring, whose far side runs behind the trunk. `z` is how deep it is on the floor. */
const RING = { x: 72, y: -19.8, wide: 94, deep: 6, z: 27 };
const ROUNDS = 3;
const COUPLED = 23.4;
/** When the train is at the right end of its ring. Then the rails are free for whatever slides over them, and later for those who carry it away. */
const BENDS = 26.4;
/** Between the door and the tree somebody lives in the skirting board. */
const HOLE = 79;
/** What happens in the minute: steps in the hall, the door opens, something small slides in, and the door is left as it was. */
const STEPS = 28.4;
const OPENS = 30.4;
const SLIDES = 32.8;
const CLOSES = 35;
const GONE = 38;
/** The slipper they come out of, where the three of them stop, where the small parcel comes to lie, and when they are off with it. */
const SLIPPER = -268;
const HIDES = -28;
const FOUND = { x: 8, y: -3 };
const OFF = 46.5;

const during = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
/** How high up in the picture something stands that is `z` away from the wall. */
const floorAt = (z: number) => WALL * (1 - z / DEEP);
/** Where the light that passes x at `z` comes to our feet. */
const lands = (x: number, z: number) => LAMP.x + ((x - LAMP.x) * (DEEP - LAMP.z)) / (z - LAMP.z);

/** The ring, measured along its rails, so that the train runs evenly: from its right end over the far side to the left, and back in front. */
const RAILS = (() => {
  const angles: number[] = [0];
  const along: number[] = [0];
  for (let i = 1; i <= 240; i++) {
    const [a, b] = [((i - 1) / 240) * TAU, (i / 240) * TAU];
    angles.push(b);
    along.push(along[i - 1] + Math.hypot((Math.cos(b) - Math.cos(a)) * RING.wide, (Math.sin(b) - Math.sin(a)) * RING.z));
  }
  const long = along[240];
  const angleAt = (way: number) => {
    const s = ((way % long) + long) % long;
    let i = 1;
    while (along[i] < s) i++;
    return -(angles[i - 1] + ((angles[i] - angles[i - 1]) * (s - along[i - 1])) / (along[i] - along[i - 1]));
  };
  return { long, angleAt };
})();

/** Discover: under the tree on the night before, seen by a mouse. Everything is huge, and then the door opens. */
export const underTheTree: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, white, gift, bauble, star, pool } = festive(look);
  const { form, draw, disc, plate, at, label, inside } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const LIT: Rgb = pick([255, 250, 230], [255, 208, 128]);
  const DARK: Rgb = pick([84, 84, 148], [14, 10, 30]);

  // ── The room, which is too large to be seen ──
  const room = (g: Pen, from: number) => {
    const W = g.createLinearGradient(0, -124, 0, WALL);
    W.addColorStop(0, c(mix(ink.pine, ink.dusk, 0.5), 0.4, 0.2));
    W.addColorStop(1, c(pick([232, 214, 200], [92, 66, 92]), 0.86, 0.46));
    box(g, from, -124, RIGHT - from, 124 + WALL, W);
    // A chair as high as a tower, and another one after it.
    for (const x of [-158, -420, -700]) {
      if (x + 160 < from) continue;
      const far = c(ink.bark, 0.26, 0.24);
      for (const v of [0, 26, 104, 130]) box(g, x + v, -92, 7, 92 + WALL, far);
      for (const v of [0, 104]) box(g, x + v, -64, 32, 3.4, far);
      form(g, `M${x - 6}-104Q${x + 68}-110 ${x + 144}-104L${x + 142}-92L${x - 4}-92Z`, c(ink.red, 0.2, 0.24), 0);
    }
    // The wall is only thought of: it thins out upwards and to the right.
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -124, 0, -84);
    up.addColorStop(0, "rgba(0,0,0,1)");
    up.addColorStop(1, "rgba(0,0,0,0)");
    box(g, from, -124, RIGHT - from, 40, up);
    const right = g.createLinearGradient(RIGHT - 46, 0, RIGHT, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(0,0,0,.9)");
    box(g, RIGHT - 46, -124, 46, 124 + WALL, right);
    g.restore();
    box(g, from, WALL - 15, RIGHT - from, 15, c(ink.cream, 0.8, 0.22));
    box(g, from, WALL - 15, RIGHT - from, 1.2, c(ink.cream, 1, 0.34));
    box(g, from, WALL - 1.4, RIGHT - from, 1.4, shine(ink.bark, 0.4));
    // The boards run towards us, and the carpet lies on them.
    const F = g.createLinearGradient(0, WALL, 0, 0);
    F.addColorStop(0, c(ink.wood, 0.6, 0.3));
    F.addColorStop(1, c(ink.wood, 0.9, 0.44));
    box(g, from, WALL, RIGHT - from, -WALL, F);
    for (let x = Math.ceil((from - 60) / 40) * 40; x < RIGHT + 60; x += 40) draw(g, `M${x * 0.86 + 8} ${WALL}L${x * 1.08} 0`, 0.7, shine(ink.bark, 0.4));
    const C = g.createLinearGradient(0, -33, 0, -6);
    C.addColorStop(0, c(ink.red, 0.6, 0.28));
    C.addColorStop(1, c(ink.red, 0.76, 0.42));
    form(g, `M${from}-33L${RIGHT}-33L${RIGHT}-6Q${RIGHT - 60}-4 ${(RIGHT + from) / 2}-5T${from}-6Z`, C, 0);
    for (const y of [-31.4, -7.4]) box(g, from, y, RIGHT - from, y < -20 ? 0.7 : 1, shine(ink.gold, light ? 0.8 : 0.4));
    for (let x = Math.ceil(from / 12) * 12; x < RIGHT; x += 12) form(g, `M${x}-10.4l2.6-1.4l2.6 1.4l-2.6 1.4Z`, shine(ink.gold, light ? 0.55 : 0.26), 0);
    for (let x = Math.ceil(from / 5) * 5; x < RIGHT; x += 5) draw(g, `M${x} ${-5.4 + Math.sin(x * 0.013) * 0.5}l-.6 2.6`, 0.6, shine(ink.gold, light ? 0.8 : 0.45));
  };
  /** A shadow on the floor, away from the lamp in the hall. `z` is how far from the wall the thing stands. */
  const shadow = (g: Pen, x: number, w: number, z: number, long: number, k = pick(0.34, 0.6)) => {
    const end = z + (z - LAMP.z) * long;
    const G = g.createLinearGradient(0, floorAt(z), 0, floorAt(end));
    G.addColorStop(0, shine(DARK, k));
    G.addColorStop(1, shine(DARK, k * 0.12));
    const away = (v: number) => v + (v - LAMP.x) * long;
    form(g, `M${x} ${floorAt(z) - 1}L${x + w} ${floorAt(z) - 1}L${away(x + w).toFixed(1)} ${floorAt(end).toFixed(1)}L${away(x).toFixed(1)} ${floorAt(end).toFixed(1)}Z`, G, 0);
  };

  // ── The door ──
  /** The free edge of its leaf comes towards us as it opens. */
  const edgeOf = (open: number) => {
    const turn = 0.66 + open * 0.46;
    const leaf = DOOR.hinge - DOOR.jamb;
    return { x: DOOR.hinge - leaf * Math.cos(turn), z: leaf * Math.sin(turn) };
  };
  const wedgeOf = (open: number) => {
    const { x, z } = edgeOf(open);
    return `M${DOOR.jamb} ${WALL}L${x.toFixed(2)} ${WALL}L${x.toFixed(2)} ${floorAt(z).toFixed(2)}L${lands(x, z).toFixed(2)} 0L${lands(DOOR.jamb, 0).toFixed(2)} 0Z`;
  };
  /** Whoever comes along the hall: where each foot is, and how high it is lifted. One of them gives the parcel a push. */
  const feet = (t: number) => {
    const x = 90 - 69 * during(t, STEPS, OPENS) - 84 * during(t, CLOSES + 1.2, GONE);
    const walks = t > STEPS && t < GONE && (t < OPENS || t > CLOSES + 1.2);
    const push = during(t, SLIDES - 0.5, SLIDES) * (1 - during(t, SLIDES + 0.3, SLIDES + 0.9));
    return [-9, 9].map((side, i) => ({ x: x + side - i * push * 3, up: walks ? Math.max(0, Math.sin(t * TAU * 0.9 + i * Math.PI)) * 5 : -i * push * 3 }));
  };
  const leg = (g: Pen, x: number, up: number) => at(g, x, WALL - 0.6 - up, 1, () => {
    form(g, "M-4-128L4-128L5.4-9L-5.4-9Z", c(ink.blue, 0.7, 0.2), 0);
    for (const v of [-0.72, -0.24, 0.24, 0.72]) draw(g, `M${v * 4}-128L${v * 5.4}-9`, 1.1, c(ink.cloth, 0.66, 0.28));
    form(g, "M-6.4 0C-7.8-5-6-9.6-3.8-11.4L3.8-11.4C6-9.6 7.8-5 6.4 0Z", c(ink.red, 0.86, 0.3), 0);
    form(g, "M-5.8-9.4C-5-12.6 5-12.6 5.8-9.4C4.4-7.4-4.4-7.4-5.8-9.4Z", c(ink.cream, 0.96, 0.4), 0);
    disc(g, 0, -5.4, 2.5, c(ink.cream, 0.98, 0.5), 0);
    // The lamp is behind them: only their edges have light.
    for (const s of [-1, 1]) draw(g, `M${s * 4}-128L${s * 5.4}-10Q${s * 7.4}-5 ${s * 6.2}-.6`, 0.9, light ? "rgba(255,255,255,.8)" : shine(ink.lamp, 0.9));
  });
  const upwards = (g: Pen, x: number, w: number, y: number) => {
    const G = g.createLinearGradient(0, -124, 0, y);
    G.addColorStop(0, "rgba(0,0,0,.95)");
    G.addColorStop(1, "rgba(0,0,0,0)");
    g.save();
    g.globalCompositeOperation = "destination-out";
    box(g, x, -130, w, y + 130, G);
    g.restore();
  };
  const door = (g: Pen, t: number, open: number) => {
    const { jamb, hinge } = DOOR;
    const edge = edgeOf(open);
    const foot = floorAt(edge.z);
    // The hall, where it is still evening.
    const H = g.createLinearGradient(0, -124, 0, WALL);
    H.addColorStop(0, pick("rgb(255,236,190)", "rgb(246,176,92)"));
    H.addColorStop(1, pick("rgb(255,250,226)", "rgb(255,236,186)"));
    const middle = (jamb + edge.x) / 2;
    if (!light) (glow(g, middle, -66, 66 + open * 34, ink.lamp, 0.34 + open * 0.12), glow(g, middle, WALL, 44 + open * 20, ink.lamp, 0.4));
    box(g, jamb, -126, edge.x - jamb, 126 + WALL, H);
    const wedge = wedgeOf(open);
    const L = g.createLinearGradient(0, WALL, 0, 0);
    for (const [share, day, night] of [[0, 0.95, 0.96], [0.4, 0.74, 0.62], [1, 0.56, 0.42]] as const) L.addColorStop(share, shine(LIT, pick(day, night)));
    form(g, wedge, L, 0);
    const legs = feet(t);
    inside(g, wedge, () => {
      for (const { x, up } of legs) for (const [soft, k] of [[1.4, 0.34], [0, 0.6]] as const) {
        const [a, b] = [x - 5 - soft, x + 5 + soft];
        const z = -5 + Math.max(0, up);
        form(g, `M${a.toFixed(2)} ${WALL - 1}L${b.toFixed(2)} ${WALL - 1}L${lands(b, z).toFixed(1)} 0L${lands(a, z).toFixed(1)} 0Z`, shine(DARK, k * pick(0.6, 1)), 0);
      }
    });
    if (legs.some(({ x }) => x < edge.x + 9 && x > jamb - 9)) inside(g, `M${jamb}-130L${edge.x.toFixed(2)}-130L${edge.x.toFixed(2)} ${foot.toFixed(2)}L${jamb} ${foot.toFixed(2)}Z`, () => {
      // It is behind the slipper until the slipper pushes it.
      if (t > OPENS && t < SLIDES) parcel(g, legs[1].x - 1, WALL - 0.6, 0.72);
      legs.forEach(({ x, up }) => leg(g, x, up));
    });
    // The leaf is dark on our side.
    const paint = (k: number) => c(mix(ink.cream, ink.shade, pick(0.8, 0.4)), pick(0.74, 0.84) * k, 0.2 * k);
    form(g, `M${hinge} ${WALL}L${edge.x.toFixed(2)} ${foot.toFixed(2)}L${edge.x.toFixed(2)}-126L${hinge}-126Z`, paint(1), 0);
    const along = (u: number) => [hinge + (edge.x - hinge) * u, WALL + (foot - WALL) * u] as const;
    const [[ax, ay], [bx, by]] = [along(0.2), along(0.82)];
    form(g, `M${ax.toFixed(2)} ${(ay - 12).toFixed(2)}L${bx.toFixed(2)} ${(by - 12).toFixed(2)}L${bx.toFixed(2)}-126L${ax.toFixed(2)}-126Z`, paint(0.8), 0);
    draw(g, `M${edge.x.toFixed(2)}-126L${edge.x.toFixed(2)} ${foot.toFixed(2)}`, 1.4, shine(LIT, 0.95));
    for (const [x, w] of [[jamb - 9, 9], [hinge, 8]]) (box(g, x, -126, w, 126 + WALL, paint(1.3)), box(g, x + (x < jamb ? 0 : w - 1), -126, 1, 126 + WALL, paint(0.7)));
    box(g, jamb - 1.6, -126, 1.6, 126 + WALL, shine(LIT, 0.7));
    // As long as it is all there is on this sheet, it can thin out upwards like the wall.
    upwards(g, jamb - 20, hinge - jamb + 40, -90);
    if (!light) glow(g, middle, -58, 50, ink.lamp, 0.14);
  };

  // ── The tree ──
  /** One of the lowest branches: a stem over us, and its needles hang down. Needles of one green are one line, so that a frame is quick. */
  const branchOf = (x: number, y: number, w: number, way: number, seed: number) => {
    const q = seeded(seed);
    const greens = ["", "", "", ""];
    for (let i = 0; i < w * 1.5; i++) {
      const u = i / (w * 1.5);
      const [bx, by] = [x + way * w * u, y + u * u * w * 0.16];
      const long = (8 + q() * 8) * (1 - u * 0.36);
      const lean = way * (0.3 + q() * 0.5) + (q() - 0.5) * 0.5;
      greens[Math.floor(q() * 4)] += `M${bx.toFixed(1)} ${by.toFixed(1)}l${(lean * long).toFixed(1)} ${((i % 3 === 0 ? -0.34 : 0.92) * long).toFixed(1)}`;
    }
    return { ends: Math.max(x, x + way * w), stem: `M${x} ${y}Q${x + way * w * 0.5} ${y + w * 0.02} ${x + way * w} ${y + w * 0.16}`, greens };
  };
  const HANGING: readonly (readonly [x: number, y: number, w: number, way: number, seed: number])[] = [[118, -118, 118, 1, 3], [106, -116, 150, -1, 5], [-60, -121, 140, -1, 9], [-190, -122, 150, -1, 14], [-330, -120, 150, -1, 17], [-480, -122, 160, -1, 21], [-640, -121, 170, -1, 25]];
  const BRANCHES = HANGING.map((b) => branchOf(...b));
  const branches = (g: Pen, from: number) => {
    for (const { ends, stem, greens } of BRANCHES) {
      if (ends < from) continue;
      draw(g, stem, 2.4, c(ink.bark, 0.86, 0.44));
      greens.forEach((d, i) => draw(g, d, 0.8, c(mix(mix(ink.pine, light ? [255, 255, 255] : [10, 30, 34], i * 0.12), [20, 40, 40], 0.2), 0.95, 0.72)));
    }
  };
  const trunk = (g: Pen, open: number) => {
    const { x, w, foot } = TRUNK;
    const G = g.createLinearGradient(x, 0, x + w, 0);
    G.addColorStop(0, light ? c(mix(ink.bark, ink.wood, 0.7), 0.96) : `rgb(${mix([150, 102, 66], [196, 134, 80], open).map(Math.round)})`);
    G.addColorStop(0.36, c(mix(ink.bark, ink.wood, 0.5), 0.94, 0.56));
    G.addColorStop(1, c(ink.bark, 0.84, 0.34));
    form(g, `M${x + 2}-24C${x + 6}-54 ${x + 4}-90 ${x + 6}-124L${x + w - 6}-124C${x + w - 4}-90 ${x + w - 6}-54 ${x + w - 2}-24Z`, G, 0.7);
    const q = seeded(8);
    for (let i = 0; i < 24; i++) {
      const [bx, by] = [x + 7 + q() * (w - 14), -118 + q() * 78];
      draw(g, `M${bx.toFixed(1)} ${by.toFixed(1)}q${(2 - q() * 4).toFixed(1)} 5 0 ${(7 + q() * 8).toFixed(1)}`, 0.9, c(ink.bark, 0.96, 0.24));
    }
    // It stands in a green iron foot, with a screw in it.
    form(g, `M${x - 12} ${foot}L${x - 4} ${foot - 16}L${x + w + 4} ${foot - 16}L${x + w + 12} ${foot}Q${x + w / 2} ${foot + 3.4} ${x - 12} ${foot}Z`, c(ink.pine, 0.94, 0.52), 0.7);
    draw(g, `M${x - 11} ${foot - 1}L${x - 3.6} ${foot - 15}`, 1.2, shine(LIT, 0.6));
    box(g, x - 6, foot - 18, w + 12, 3.2, c(ink.gold, 0.98, 0.72));
    for (const v of [6, w / 2, w - 6]) disc(g, x + v, foot - 8, 1.9, c(ink.gold, 0.98, 0.72), 0.4);
  };
  const BALLS: readonly (readonly [x: number, y: number, r: number, tint: Rgb])[] = [[74, -112, 11, ink.red], [-14, -111, 8, ink.gold], [-62, -112, 12, ink.blue], [146, -110, 7, ink.blue], [211, -104, 9, ink.red], [-181, -112, 8, ink.red], [-262, -110, 10, ink.gold], [-354, -108, 13, ink.pine], [-428, -111, 8, ink.gold], [-577, -112, 9, ink.red], [-663, -110, 8, ink.blue]];
  /** Each of them has the whole room in it, and so the door. */
  const ball = (g: Pen, [x, y, r, tint]: (typeof BALLS)[number], turn: number, open: number) => {
    bauble(g, x, y, r, tint, 7, turn);
    const [side, high] = [(x < LAMP.x ? 1 : -1) * r * 0.42, 7 + r * 1.2];
    at(g, x, y, 1, () => draw(g, `M${side} ${high - r * 0.36}Q${side * 1.24} ${high} ${side} ${high + r * 0.36}`, r * (0.1 + open * 0.1), shine(LIT, pick(0.7, 0.8))), turn);
  };
  /** Lamps in the branches. They are only just on: the door is the light of this picture. */
  const cordInTree = (g: Pen, t: number, from: number) => {
    const bulb = (i: number) => [206 - i * 27, -106 + Math.sin(i * 2.1) * 6] as const;
    for (let i = 0; i < 40; i++) {
      const [x, y] = bulb(i);
      const [x2, y2] = bulb(i + 1);
      if (x < from) return;
      draw(g, `M${x} ${y - 2.6}Q${(x + x2) / 2} ${Math.max(y, y2) + 5} ${x2} ${y2 - 2.6}`, 0.7, c(ink.pine, 0.95, 0.44));
      const bright = light ? 0 : 0.45 + 0.55 * Math.sin((t / 60) * TAU * (10 + (i % 4) * 3) + i * 1.7) ** 2;
      if (bright) glow(g, x, y, 12, COLOURED[i % 4], 0.36 * bright);
      disc(g, x, y, 1.6, shine(mix(COLOURED[i % 4], [255, 255, 255], bright * 0.3), light ? 1 : 0.86), 0, 2.4);
    }
  };

  // ── Whoever lives here ──
  type Mouse = { step?: number; tint?: Rgb; up?: number; carries?: "nut" | "light"; low?: number };
  /** `up` is how high its paw is with what it carries. Whoever is afraid is `low`, with their ears down and the light under their paws. */
  const mouse = (g: Pen, x: number, y: number, s: number, { step = 0, tint = ink.stone, up = 0, carries, low = 0 }: Mouse) => at(g, x, y, s / 16, () => {
    const fur = c(mix(tint, ink.wood, 0.3), 0.95, 0.74);
    // Whoever is close to us is larger, and not drawn with a thicker pen.
    const edge = 0.5 * Math.min(1, 20 / Math.abs(s));
    draw(g, `M-6-3C-12-2-13-8-18-${5 + up * 3 - low * 4}`, 1, c(ink.skin, 0.9, 0.7));
    const run = Math.sin(step) * 2;
    for (const [bx, k] of [[-3, run], [2, -run]]) draw(g, `M${bx}-2L${(bx + k).toFixed(2)}-.2`, 1.5, fur);
    const [px, py] = [10 + low * 3, -4.8 - up * 4 + low * 1.4];
    if (carries === "light") {
      draw(g, `M${px - 1} ${py + 1}L${px + 3} ${py - 8 + low * 4}`, 0.8);
      plate(g, px + 0.8, py - 6.4 + low * 4, 4.4, 5.4, 0.8, light ? c(ink.cream) : `rgb(${mix([255, 226, 150], [96, 66, 48], low).map(Math.round)})`, 0.5);
    }
    if (carries === "nut") (disc(g, px + 2.4, py - 0.6, 3.4, c(ink.wood, 0.95, 0.8), 0.45), draw(g, `M${px - 0.6} ${py - 1}q3-2.4 6 0`, 1.4, c(ink.bark, 0.95, 0.7)));
    g.scale(1, 1 - low * 0.2);
    form(g, "M-7-1.4C-9-7-4-10.6 1-9.4C3-12 7.6-12.4 9.4-9.6L13-7C12-5 9-4.8 7-5C6-2.4 5-1 4-1Z", fur, edge);
    disc(g, 3.4 - low * 1.4, -11.6 + low * 1.6, 2.5, fur, edge, 2.5 - low);
    disc(g, 3.4 - low * 1.4, -11.6 + low * 1.6, 1.3, c(ink.skin, 0.95, 0.74), 0, 1.3 - low * 0.6);
    disc(g, 8.6, -8.9, 0.6 + low * 0.25, "#15131b", 0);
    disc(g, 13, -7, 0.75, c(ink.red, 0.8, 0.8), 0.2);
    draw(g, "M11-6.4l3 1.4M11-6.8l3.6 .2", 0.25);
    draw(g, `M4-5L${px} ${py}`, 1.3, fur);
    disc(g, px, py, 0.9, c(ink.skin, 0.95, 0.8), 0.2);
    if (low > 0.4) draw(g, `M5-3L${px + 3} ${py - 1.4}`, 1.5, fur);
  });
  /** The same mouse from the front or the back, as it is seen where the train turns. */
  const mouseFromTheEnd = (g: Pen, x: number, y: number, front: boolean) => {
    const fur = c(mix(ink.cream, ink.wood, 0.3), 0.95, 0.74);
    for (const v of [-2.8, 2.8]) (disc(g, x + v, y - 11, 2.3, fur, 0.45), front && disc(g, x + v, y - 11, 1.2, c(ink.skin, 0.95, 0.74), 0));
    disc(g, x, y - 5, 4.2, fur, 0.5, 5);
    disc(g, x, y - 8, 3.2, fur, 0.4);
    if (front) for (const [v, h, r] of [[-1.3, -8.8, 0.5], [1.3, -8.8, 0.5], [0, -7, 0.7]]) disc(g, x + v, y + h, r, h > -8 ? c(ink.red, 0.8, 0.8) : "#15131b", 0);
  };
  /** The front door of those who live here: the train stops at it, and somebody looks whether anyone has come. */
  const mouseHole = (g: Pen, t: number) => {
    const arch = (r: number) => `M${HOLE - r} ${WALL}L${HOLE - r} ${WALL - 6}C${HOLE - r} ${WALL - 7 - r * 1.2} ${HOLE + r} ${WALL - 7 - r * 1.2} ${HOLE + r} ${WALL - 6}L${HOLE + r} ${WALL}`;
    form(g, `${arch(5.6)}Z`, pick("rgb(92,70,76)", "rgb(96,60,42)"), 0);
    if (!light) inside(g, `${arch(5.6)}Z`, () => glow(g, HOLE - 3, WALL - 4, 12, ink.lamp, 0.55));
    const since = (t + 9.6) % 20;
    const out = t > STEPS && t < GONE + 2 ? 0 : during(since, 0, 1) * (1 - during(since, 5, 6));
    if (out > 0) inside(g, `M${HOLE - 5.6} ${WALL - 14}L${HOLE + 14} ${WALL - 14}L${HOLE + 14} ${WALL + 1}L${HOLE - 5.6} ${WALL + 1}Z`, () => mouse(g, HOLE - 16 + out * 13, WALL + 0.6, 10.5, { tint: ink.wood, up: 0.8 + Math.sin(t * TAU) * 0.5 }));
    draw(g, arch(6.4), 1.2, c(ink.pine, 0.92, 0.5));
    for (const s of [-1, 1]) disc(g, HOLE + s * 5.4, WALL - 9.6, 0.8, c(ink.red, 0.96, 0.7), 0);
    // They have hung up a stocking too.
    form(g, `M${HOLE + 9} ${WALL - 10}l2.4 0l.2 4.4q2.2 .4 2 2l-4 0q-1-1-.6-2.6Z`, c(ink.red, 0.95, 0.7), 0.25);
    box(g, HOLE + 8.7, WALL - 10.6, 3, 1.4, c(ink.cloth, 0.96, 0.7));
  };
  /** There is paper round it, and everybody knows what it is. */
  const parcel = (g: Pen, x: number, y: number, s: number, turn = 0) => at(g, x, y, s, () => {
    form(g, "M-8 0L8 0L8-9Z", c(ink.cream, 0.98, 0.94), 0.5);
    form(g, "M-8 0L8-9L9.6-7.4L9.6-.8L8 0Z", c(mix(ink.cream, ink.wood, 0.3), 0.98, 0.8), 0.4);
    draw(g, "M8-4.6L-.4-4.4M2.6 0L2.6-6", 1.2, c(ink.red, 0.96, 0.9));
    form(g, "M2.6-6.4C-1-10.6-3-6.6 2.6-6.4C8-6.6 6-10.8 2.6-6.4Z", c(ink.red, 0.96, 0.9), 0.35);
  }, turn);
  const nutcracker = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const v of [-1, 1]) (box(g, v * 6 - 4.4, -26, 8.8, 26, c(ink.blue, 0.92, 0.6)), plate(g, v * 6 - 5.4, -5, 11, 5, 1.6, c(ink.line, 0.94, 0.3), 0.5));
    plate(g, -13, -58, 26, 34, 3, c(ink.red, 0.95, 0.66), 0.7);
    for (const y0 of [-52, -45, -38]) (draw(g, `M-9 ${y0}L9 ${y0}`, 1.4, gold), disc(g, 0, y0, 1.7, gold, 0.3));
    box(g, -13, -31, 26, 4, c(ink.line, 0.94, 0.3));
    for (const v of [-1, 1]) (plate(g, v * 17 - 4, -57, 8, 28, 3, c(ink.red, 0.88, 0.56), 0.6), disc(g, v * 17, -28, 3.6, c(ink.skin, 0.95, 0.8), 0.4), plate(g, v * 17 - 6, -60, 12, 5, 2, gold, 0.4));
    plate(g, -10, -78, 20, 21, 4, c(ink.skin, 0.96, 0.82), 0.6);
    for (const v of [-4.4, 4.4]) (disc(g, v, -71, 2, "#fff", 0.35), disc(g, v + 0.5, -71, 0.9, "#15131b", 0), draw(g, `M${v - 2.4}-74.6L${v + 2.4}-74.2`, 1.1, c(ink.line, 0.94, 0.3)));
    box(g, -6, -65.4, 12, 4.4, "#fff");
    for (let v = -4; v < 6; v += 2) draw(g, `M${v}-65.4l0 4.4`, 0.3);
    form(g, "M-8-61C-6-52 6-52 8-61Z", white, 0.5);
    draw(g, "M-6-67Q0-64.6 6-67", 2, white);
    plate(g, -11, -97, 22, 20, 2, c(ink.line, 0.95, 0.3), 0.7);
    box(g, -11, -81, 22, 3, gold);
    star(g, 0, -89, 4, gold);
  });

  // ── The railway ──
  const track = (g: Pen, far: boolean) => {
    for (let i = 0; i < 78; i++) {
      const a = (i / 78) * TAU;
      if (Math.sin(a) < 0 !== far) continue;
      const [x, y, k] = [RING.x + Math.cos(a) * RING.wide, RING.y + Math.sin(a) * RING.deep, 1 + Math.sin(a) * 0.2];
      draw(g, `M${x - 2.6 * Math.cos(a) * k - 0.6} ${y - 1.4 * k}l${1.2 + 4 * Math.cos(a) * k} ${2.8 * k}`, 1.3 * k, c(ink.wood, 0.94, 0.5));
    }
    for (const r of [-1, 1.2]) {
      g.beginPath();
      g.ellipse(RING.x, RING.y + r * 0.6, RING.wide + r * 2, RING.deep + r * 0.7, 0, far ? Math.PI : 0, far ? TAU : Math.PI);
      g.strokeStyle = c(ink.stone, 1, 0.66);
      g.lineWidth = 0.9;
      g.stroke();
    }
  };
  const wheels = (g: Pen, xs: readonly number[], r: number, tint: Rgb, t: number) => {
    for (const v of xs) (disc(g, v, -r, r, c(tint, 0.95, 0.66), 0.5), disc(g, v, -r, r * 0.34, gold, 0), draw(g, `M${v} ${-r}l${(Math.cos(t * TAU) * r * 0.8).toFixed(2)} ${(Math.sin(t * TAU) * r * 0.8).toFixed(2)}`, 0.6, gold));
  };
  const engineSide = (g: Pen, t: number) => {
    plate(g, -13, -21, 11, 17, 1, c(ink.red, 0.95, 0.7), 0.6);
    box(g, -11, -18.6, 7, 6, light ? "rgb(214,232,246)" : "rgb(240,190,112)");
    plate(g, -15, -23, 15, 3, 1, c(ink.line, 0.94, 0.34), 0.5);
    plate(g, -3, -15, 17, 11, 4.4, c(ink.pine, 0.95, 0.68), 0.6);
    for (const v of [1, 9]) box(g, v, -15, 1.6, 11, gold);
    wheels(g, [-9, 0, 8], 3.4, ink.red, t);
  };
  /** Its face, which has seen every tree so far; or the back of its cab. */
  const engineEnd = (g: Pen, front: boolean) => {
    box(g, -6, -5, 12, 3, c(ink.red, 0.95, 0.7));
    if (!front) (plate(g, -6, -21, 12, 17, 1, c(ink.red, 0.9, 0.6), 0.6), box(g, -4, -18.6, 8, 6, light ? "rgb(214,232,246)" : "rgb(240,190,112)"), plate(g, -7, -23, 14, 3, 1, c(ink.line, 0.94, 0.34), 0.5));
    else {
      disc(g, 0, -10, 5.8, c(ink.pine, 0.95, 0.68), 0.6);
      disc(g, 0, -10, 4, c(ink.pine, 0.8, 0.5), 0.4);
      form(g, "M-6-3L6-3L4 0L-4 0Z", c(ink.red, 0.95, 0.7), 0.45);
    }
  };
  /**
   * One of the train, `h` the way it goes: across from -1 to 1, and `h.z` towards us. Its side is as long as it goes across, and its end as wide as
   * it comes or goes, so that it turns round in the bend as a thing with corners does.
   */
  const car = (g: Pen, i: number, a: number, t: number) => {
    const [x, y, k] = [RING.x + Math.cos(a) * RING.wide, RING.y + Math.sin(a) * RING.deep, 0.94 * (1 + Math.sin(a) * 0.2)];
    const [dx, dz] = [Math.sin(a) * RING.wide, -Math.cos(a) * RING.z];
    const [across, near] = [dx / Math.hypot(dx, dz), dz / Math.hypot(dx, dz)];
    const way = across < 0 ? -1 : 1;
    pool(g, x, y + 0.6, 8 + 9 * Math.abs(across), DARK, pick(0.3, 0.6), 2.4);
    at(g, x, y, k, () => {
      const [half, wide] = [i === 0 ? 14 : 11, (i === 0 ? 6.4 : 5.6) * Math.abs(near)];
      const end = way * Math.sign(near) * half * Math.abs(across);
      const side = (content: () => void) => Math.abs(across) > 0.04 && at(g, 0, 0, 1, () => (g.scale(across, 1), content()));
      const ofEnd = (content: () => void) => wide > 0.6 && at(g, end, 0, 1, () => (g.scale(Math.abs(near), 1), content()));
      if (i === 0) {
        at(g, 9.4 * across, 0, 1, () => form(g, "M-1.6-12L-2.9-22L2.9-22L1.6-12Z", c(ink.line, 0.94, 0.34), 0.5));
        disc(g, 4 * across, -16, 1.9, gold, 0.4);
        side(() => engineSide(g, t));
        ofEnd(() => engineEnd(g, near > 0));
        const nose = across * half;
        if (Math.abs(across) > 0.3) form(g, `M${nose - way * 1.6} -5L${nose + way * 5} -1L${nose - way * 3} -1Z`, c(ink.red, 0.95, 0.7), 0.45);
        if (near > -0.4) {
          disc(g, nose + way * 0.8 * Math.abs(across), -10, 1.7, light ? c(ink.cream) : "rgb(255,236,170)", 0.4);
          if (!light) (glow(g, nose + way * 2, -10, 15, ink.lamp, 0.6), pool(g, nose + way * 16 * Math.abs(across), 0, 15, ink.lamp, 0.42, 3));
        }
        return;
      }
      const paint = [ink.blue, ink.gold, ink.plum][i - 1];
      const loadAt = (v: number) => v * across;
      if (i === 1) for (const [v, r, tint] of [[-6, 3.4, ink.red], [7, 3, ink.pine], [1, 3.8, ink.gold]] as const) disc(g, loadAt(v), -12, r, c(tint, 0.96, 0.76), 0.4);
      if (i === 2) (gift(g, loadAt(-5) - 4.5, -9, 9, 8, ink.red, ink.gold, 0.9), gift(g, loadAt(5) - 4, -9, 8, 10, ink.pine, ink.cloth, 0.9));
      if (i === 3) Math.abs(across) < 0.5 ? mouseFromTheEnd(g, 0, -9, near > 0) : mouse(g, -way, -9, way * 15, { tint: ink.cream, up: 0.7 + 0.3 * Math.sin((t / 6) * 5 * TAU) });
      side(() => (plate(g, -11, -11, 22, 8, 1, c(paint, 0.95, 0.68), 0.6), wheels(g, [-6.6, 6.6], 2.5, ink.line, t)));
      ofEnd(() => (plate(g, -5.6, -11, 11.2, 8, 1, c(paint, 0.8, 0.54), 0.6), box(g, -5, -3, 2, 3, c(ink.line, 0.94, 0.4)), box(g, 3, -3, 2, 3, c(ink.line, 0.94, 0.4))));
    });
  };
  const train = (g: Pen, t: number, far: boolean) => {
    const way = ((t - BENDS) / 60) * ROUNDS * RAILS.long;
    const cars = [0, 1, 2, 3].map((i) => ({ i, a: RAILS.angleAt(way - i * COUPLED) }));
    for (const { i, a } of cars.sort((p, q) => Math.sin(p.a) - Math.sin(q.a))) if (Math.sin(a) < 0 === far) car(g, i, a, t);
  };

  // ── What has been brought so far ──
  type Print = "stars" | "dots" | "stripes" | "plain";
  type Gift = readonly [x: number, foot: number, w: number, h: number, paper: Rgb, ribbon: Rgb, print: Print, turn?: number];
  const GIFTS: readonly Gift[] = [
    [-122, -31, 34, 56, ink.blue, ink.red, "stars"], [-176, -26, 50, 42, ink.red, ink.gold, "dots"], [-92, -20, 32, 21, ink.gold, ink.pine, "stripes", -0.03], [-142, -12, 27, 17, ink.pine, ink.cloth, "plain", 0.06],
    [156, -32, 44, 48, ink.plum, ink.gold, "stars"], [188, -20, 46, 28, ink.gold, ink.red, "stripes", 0.04],
    [-226, -31, 40, 56, ink.plum, ink.cloth, "stripes"], [-256, -18, 44, 26, ink.blue, ink.gold, "dots", -0.05], [-340, -28, 70, 46, ink.gold, ink.pine, "stars"], [-292, -16, 30, 22, ink.red, ink.cloth, "plain", 0.05], [-412, -30, 46, 60, ink.red, ink.cloth, "stripes"], [-560, -28, 84, 52, ink.blue, ink.gold, "stars"], [-500, -16, 40, 28, ink.pine, ink.red, "dots", -0.04], [-650, -30, 56, 58, ink.gold, ink.red, "dots"], [-616, -14, 34, 22, ink.plum, ink.gold, "plain", 0.05], [-734, -24, 58, 42, ink.pine, ink.gold, "stars"],
  ];
  /** One of them, its lit side towards the door. */
  const present = (g: Pen, [x, foot, w, h, paper, ribbon, print, turn = 0]: Gift) => {
    const way = x + w / 2 < LAMP.x ? -1 : 1;
    shadow(g, x + w * 0.04, w * 0.92, DEEP * (1 - foot / WALL), 0.42);
    at(g, way < 0 ? x + w : x, foot, way, () => {
      gift(g, 0, 0, w, h, paper, ribbon, pick(1, 0.84));
      const q = seeded(Math.round(Math.abs(x)));
      const tint = shine(ribbon, light ? 0.5 : 0.34);
      if (print !== "plain") inside(g, `M.4-.4L.4-${h - 0.4}L${w - 0.4}-${h - 0.4}L${w - 0.4}-.4Z`, () => {
        if (print === "stripes") for (let v = -h; v < w; v += 7) draw(g, `M${v} 0L${v + h} ${-h}`, 1.5, shine(ribbon, light ? 0.3 : 0.2));
        else for (let i = 0; i < 14; i++) {
          const [sx, sy] = [4 + q() * (w - 8), -4 - q() * (h - 8)];
          if (Math.abs(sx - w * 0.48) < w * 0.1 || Math.abs(sy + h * 0.57) < w * 0.1) continue;
          if (print === "stars") star(g, sx, sy, 1.7, tint, q(), 0);
          else disc(g, sx, sy, 1.3, tint, 0);
        }
      });
      draw(g, `M.7-1L.7-${h - 1}`, 1.1, shine(LIT, pick(0.5, 0.66)));
    }, turn);
  };
  /** Paper cannot hide everything. */
  const wrappedUkulele = (g: Pen) => at(g, -28, -31, 0.82, () => {
    form(g, "M-3.2-26L-2.6-50L-4.4-53L-3.8-59L3.8-59L4.4-53L2.6-50L3.2-26C9-25 9.4-18 6.6-15.4C12.6-12 11.6 0 0 0C-11.6 0-12.6-12-6.6-15.4C-9.4-18-9-25-3.2-26Z", c(mix(ink.blue, ink.pine, 0.4), 0.9, 0.56), 0.6);
    draw(g, "M2.8-26L2.4-49M8-22Q8.8-18 6.8-15.6M9.6-11Q10.6-4 4-.8", 1, shine(LIT, 0.7));
    draw(g, "M-5-30L4-34M-3-44L3-41", 1.1, c(ink.red, 0.95, 0.76));
    at(g, 0, -15.6, 1, () => form(g, "M0 0C-6-6-9-2.4 0 0C9-2.4 6-6 0 0ZM0 0L-4 4.4M0 0L4.4 4", c(ink.red, 0.95, 0.8), 0.45));
  }, 0.42);
  /** Whoever got this one last year has worn its nose thin. */
  const bear = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    const fur = c([176, 122, 74], 0.94, 0.62);
    const pale = c([226, 190, 146], 0.95, 0.66);
    for (const v of [-1, 1]) (disc(g, v * 11, -66, 6.4, fur, 0.7), disc(g, v * 11, -66, 3.4, pale, 0));
    form(g, "M-17-6C-24-24-15-40 0-40C15-40 24-24 17-6C10 1-10 1-17-6Z", fur, 0.7);
    disc(g, 0, -20, 10.4, pale, 0, 12);
    for (const v of [-1, 1]) (disc(g, v * 19, -27, 5.6, fur, 0.6, 11, v * -0.5), disc(g, v * 17, -5, 9.6, fur, 0.7, 8), disc(g, v * 18, -5, 5, pale, 0, 4.4));
    disc(g, 0, -54, 16, fur, 0.7, 14.6);
    disc(g, 0, -48.6, 7.4, pale, 0.4, 5.6);
    form(g, "M-3-52L3-52L0-48.8Z", c(ink.line, 0.94, 0.3), 0.3);
    draw(g, "M0-48.8L0-47M-3-46q3 2.4 6 0", 0.7);
    for (const v of [-6, 6]) disc(g, v, -57, 1.5, "#15131b", 0);
    form(g, "M0-39C-11-46-12-32 0-39C12-32 11-46 0-39Z", c(ink.red, 0.95, 0.76), 0.5);
  });
  /** A slipper somebody has kicked off, nearest to us. It is as good as a tunnel. */
  const slipper = (g: Pen) => at(g, SLIPPER, 3, 1, () => {
    form(g, "M0-2C2-14-10-23-24-23C-34-23-40-20-46-20C-52-24-66-27-72-22C-76-14-74-4-72-2Z", c(ink.plum, 0.72, 0.3), 0.7);
    form(g, "M-44-20C-50-24-66-27-71-21.4C-66-15-50-15-44-20Z", c(ink.line, 0.7, 0.14), 0.5);
    draw(g, "M-43.4-20C-49-24.6-66-27.4-71.6-21.6", 3.4, c(ink.cream, 0.94, 0.4));
    box(g, -73, -3, 73, 3, c(ink.bark, 0.8, 0.24));
    draw(g, "M-6-19C2-15 1-8 0-3", 1, shine(LIT, pick(0.8, 0.5)));
    disc(g, -20, -22, 4.4, c(ink.cream, 0.94, 0.44), 0.4);
  });
  /** Whose evening this is. It has a nut and a good place, and is only not there while the door is open. */
  const watcher = (g: Pen, t: number) => {
    const afraid = during(t, OPENS - 0.8, OPENS - 0.2) * (1 - during(t, GONE + 1, GONE + 2.4));
    const nibbles = Math.abs(Math.sin(t * TAU * 1.5)) * smooth(Math.sin((t / 60) * TAU * 6) * 3);
    pool(g, 193, -1.4, 34, DARK, pick(0.4, 0.6), 3.4);
    mouse(g, 199, afraid * 2, -40, { tint: mix(ink.stone, ink.plum, 0.2), up: 0.5 + nibbles * 0.22 - afraid * 0.4, carries: "nut", low: afraid });
    // The light of the door is on its nose.
    if (afraid < 0.5) at(g, 199, 0, -2.5, () => draw(g, "M12.8-7.3L9.5-9.7C8.8-10.8 7.8-11.3 6.6-11.2", 0.5, shine(LIT, pick(0.9, 0.7))));
  };
  /** Three who have been sent to look. They run, read a label, freeze when the door opens, and find what has been left for them. */
  const expedition = (g: Pen, t: number) => {
    const reads = during(t, 10.4, 11.4) * (1 - during(t, 14, 15));
    const afraid = during(t, OPENS - 1.2, OPENS - 0.6) * (1 - during(t, GONE, GONE + 0.8));
    const run = (late: number) => {
      const s = t - late;
      const off = Math.max(0, s - OFF);
      return SLIPPER - 20 + 172 * during(s, 0, 10.8) + (HIDES - SLIPPER - 152) * smooth((s - 14.4) / 15) + (FOUND.x - 21 - HIDES) * during(s, GONE + 0.8, GONE + 3) + off * off * 1.1 + off * 6;
    };
    const steps = (late: number) => (run(late) - run(late + 0.05) > 0.03 ? (t - late) * 2.4 * TAU : 0);
    const hops = Math.abs(Math.sin((t - GONE - 3.2) * TAU * 0.8)) * during(t, GONE + 3, GONE + 3.4) * (1 - during(t, OFF - 1.6, OFF - 1.2)) * 4;
    const leads = run(0) + 28 * during(t, OFF - 1.6, OFF - 0.3);
    // Their light is seen as soon as they are out of the slipper.
    const shines = (1 - afraid) * during(t, 1, 2.4);
    if (!light && shines > 0) (pool(g, leads + 16, -1, 30, ink.lamp, 0.5 * shines, 4), glow(g, leads + 16, -13, 26, ink.lamp, 0.6 * shines));
    // Two take it on their backs, and the light goes in front.
    const up = during(t, OFF - 0.6, OFF);
    if (up > 0) (mouse(g, run(0.5) - 2 + 6 * up, -0.6, 15, { step: steps(0.5) + 4, tint: ink.cream, up: 0.7 }), mouse(g, run(0.5) - 32 + 14 * up, -0.6, 16, { step: steps(0.5) + 2, tint: ink.wood, up: 0.7 }));
    if (t > SLIDES) {
      const slid = 1 - (1 - Math.min(1, (t - SLIDES) / 1.7)) ** 3;
      const z = -4 + (DEEP * (1 - FOUND.y / WALL) + 4) * slid;
      const goes = run(0.5) - 4 + 6 * up;
      if (up > 0) parcel(g, FOUND.x + (goes - FOUND.x) * up, FOUND.y - 9.4 * up, 1.4, 0);
      else parcel(g, 27 + (FOUND.x - 27) * slid, floorAt(z), 0.72 + slid * 0.68, (1 - slid) * 0.2);
    }
    if (up === 0) (mouse(g, run(1.6) - 54, -0.8 - hops * 0.7, 13, { step: steps(1.6) + 4, tint: ink.cream, up: hops * 0.3, low: afraid }), mouse(g, run(0.8) - 30, -0.4, 16, { step: steps(0.8) + 2, tint: ink.wood, low: afraid }));
    mouse(g, leads, -0.6 - hops * 0.3, 19, { step: steps(0), carries: "light", up: 0.4 + reads * 1.1 + hops * 0.2, low: afraid });
  };

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        if (from < -444) (shadow(g, -456, 24, 40, 0.4), nutcracker(g, -444, -28, 0.8));
        if (from < -780) (shadow(g, -802, 42, 40, 0.4), bear(g, -780, -26, 1));
        for (const it of GIFTS) if (it[0] + it[2] > from) present(g, it);
        shadow(g, -40, 20, 20, 0.5);
        wrappedUkulele(g);
        // A label that says for whom.
        at(g, -100, -62, 1, () => (draw(g, "M-2-7L6 0", 0.6), form(g, "M2 0L22-3L24 9L4 12Z", c(ink.cream, 0.98, 0.8), 0.5), label(g, "for you", 13, 4.6, 5.4, "rgb(90,56,44)", "italic 700 {} ui-serif, Georgia, serif")), 0.05);
      },
      moves: (g, t, from) => {
        const open = during(t, OPENS, OPENS + 1.4) * (1 - during(t, CLOSES, CLOSES + 1.4));
        const sway = (i: number) => Math.sin((t / 60) * TAU * (5 + (i % 3)) + i * 1.8);
        door(g, t, open);
        mouseHole(g, t);
        track(g, true);
        train(g, t, true);
        shadow(g, TRUNK.x - 6, TRUNK.w + 12, 60, 0.6, pick(0.26, 0.5));
        trunk(g, open);
        track(g, false);
        branches(g, from);
        cordInTree(g, t, from);
        BALLS.forEach((it, i) => it[0] > from && ball(g, it, sway(i) * 0.035, open));
        train(g, t, false);
        mouse(g, -108, -87 + 0.4 * sway(2), 14, { tint: ink.cream, up: 0.5 + 0.3 * sway(1), carries: "nut" });
        expedition(g, t);
        // All of it is seen, or nothing: half a slipper is only a dark thing in a corner.
        if (from < SLIPPER - 84) slipper(g);
        watcher(g, t);
        // A needle comes down now and then, and in the light of the door there is dust.
        const q = seeded(19);
        for (let i = 0; i < 12; i++) {
          const [x0, k] = [RIGHT - q() * 460, q()];
          const v = (k + (t / 60) * (2 + Math.floor(q() * 3))) % 1;
          if (x0 > from) at(g, x0 + Math.sin(v * 9 + i) * 5, -96 + v * 90, 1, () => draw(g, "M-2.6 0L2.6 0", 0.8, c(ink.pine, 0.95, 0.8)), v * 8 + i);
        }
        for (let i = 0; i < 22; i++) {
          const [u, k, r] = [q(), q(), q()];
          const v = (k + (t / 60) * (1 + Math.floor(r * 2))) % 1;
          const y = -92 + v * 84;
          disc(g, 14 - (92 + y) * 0.24 * u + Math.sin(v * TAU * 2 + i) * 4, y, 0.25 + r * 0.3, shine(LIT, 0.6 * smooth(v * 5) * smooth((1 - v) * 5)), 0);
        }
      },
    },
  };
};
