import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

type Spot = readonly [x: number, y: number];
/** Where the wall ends and the floor begins, and what stands along the wall. */
const FLOOR = -13;
const ALONG = -10;
/** How many lamps the knot has, and how close two of them have to be for a cord to run between them. */
const LAMPS = 60;
const REACH = 26;
const KNOT = { x: 62, y: -79, wide: 90, high: 31 };
/** Right of this it stays dark, until the smallest of them finds the lamp that was loose. */
const CORNER = 112;
/** The hooks in the beam that hold it up while they look for the other end. */
const HOOKS = [-8, 34, 78, 122];
/** Seconds from the moment the plug is in: the light runs from cord to cord, the loose lamp is turned, somebody pulls the plug again. It was put in shortly before the minute begins, so that nobody comes to a dark attic. */
const LIT = { from: 57, runs: 22, cats: 24.4, corner: 45, out: 55.4 };
/** The first lamps follow each other quickly, the last ones take their time. */
const SPREADS = 2.4;
const sincePlugged = (t: number) => (t - LIT.from + 60) % 60;
/** The cat hits the lamp over it three times. */
const BATS = [23.6, 25, 26.4];
const CAT = { x: 64, y: -4.4, lamp: [77, -53] as Spot, cord: 27 };
const SOCKET: Spot = [-68.5, -38];

/** The knot: lamps strewn evenly, each tied to its neighbours. It is the page's own picture, in lights. */
const knot = () => {
  const q = seeded(77);
  const spots: Spot[] = [];
  for (let tries = 0; spots.length < LAMPS && tries < 6000; tries++) {
    const [u, v] = [q() * 2 - 1, q() * 2 - 1];
    if (u * u + v * v > 1) continue;
    const spot: Spot = [KNOT.x + u * KNOT.wide, KNOT.y + v * KNOT.high];
    if (spots.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) > 8.8)) spots.push(spot);
  }
  const ties: [number, number, number][] = [];
  spots.forEach(([x, y], i) => {
    const near = spots.map(([a, b], j) => [Math.hypot(a - x, b - y), j] as const).filter(([d, j]) => j > i && d < REACH).sort((a, b) => a[0] - b[0]);
    for (const [, j] of near.slice(0, 3)) ties.push([i, j, q() * 5 - 1]);
  });
  // How far each lamp is from the plug, along the cords.
  const far = spots.map(() => Infinity);
  const first = spots.reduce((best, [x], i) => (x < spots[best][0] ? i : best), 0);
  const queue = [first];
  far[first] = 0;
  for (let i = queue.shift(); i !== undefined; i = queue.shift())
    for (const [a, b] of ties) {
      const other = a === i ? b : b === i ? a : -1;
      if (other >= 0 && far[other] === Infinity) (far[other] = far[i] + 1), queue.push(other);
    }
  const nearest = ([x, y]: Spot) => spots.reduce((best, [a, b], i) => (Math.hypot(a - x, b - y) < Math.hypot(spots[best][0] - x, spots[best][1] - y) ? i : best), 0);
  const most = Math.max(...far.filter((steps, i) => Number.isFinite(steps) && spots[i][0] < CORNER));
  return { spots, ties, far, first, nearest, most };
};

/** Graph: the attic, where last year's lights have been in a box all year, and are one great knot. */
export const attic: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, stars, somebody, pool, white, gift, bauble } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const { spots, ties, far, first, nearest, most } = knot();
  const plank = (k: number) => c(mix(ink.wood, ink.stone, 0.24), k, k * 0.62);
  const card = (k: number) => c([206, 164, 112], k, k * 0.56);
  const dark: Rgb = pick([86, 100, 158], [8, 10, 30]);
  const cable = light ? "rgb(40,92,66)" : "rgb(62,112,88)";

  // ── Under the roof ──
  const roof = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, 0);
    G.addColorStop(0, c(mix(ink.wood, ink.dusk, 0.35), 0.4, 0.18));
    G.addColorStop(1, c(mix(ink.wood, ink.gold, 0.3), 0.36, 0.26));
    box(g, from, -124, RIGHT - from, 124, G);
    // Its boards run with the roof.
    for (let y = -116; y < FLOOR; y += 9.4) box(g, from, y, RIGHT - from, 0.55, shine(ink.bark, light ? 0.18 : 0.42));
    // Posts and struts that carry it, each with its shadow on the boards.
    for (let x = Math.ceil(from / 214) * 214 - 72; x < RIGHT + 60; x += 214) {
      box(g, x - 5, -124, 5, 124 + FLOOR, shine(dark, light ? 0.2 : 0.34));
      form(g, `M${x} ${FLOOR + 2}L${x}-124L${x + 7}-124L${x + 7} ${FLOOR + 2}Z`, plank(1), 0.5);
      box(g, x + 0.4, -124, 2.2, 124 + FLOOR + 1.6, shine(dark, light ? 0.16 : 0.3));
      for (const s of [-1, 1]) form(g, `M${x + 3.5 + s * 3.5}-82L${x + 3.5 + s * 42}-124L${x + 3.5 + s * 34}-124L${x + 3.5 + s * 3.5}-90Z`, plank(0.94), 0.5);
    }
    box(g, from, -124, RIGHT - from, 6, plank(1));
    // Walls have no end: they thin out at the top and at the right, and what stands in the room stays.
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -124, 0, -96);
    const right = g.createLinearGradient(200, 0, RIGHT, 0);
    for (const [share, k] of [[0, 0.9], [1, 0]] as const) (up.addColorStop(share, `rgba(0,0,0,${k})`), right.addColorStop(1 - share, `rgba(0,0,0,${k})`));
    box(g, from, -126, RIGHT - from, 30, up);
    box(g, 200, -126, RIGHT - 200, 126 + FLOOR, right);
    g.restore();
    const F = g.createLinearGradient(0, FLOOR, 0, 0);
    F.addColorStop(0, plank(0.62));
    F.addColorStop(1, plank(0.86));
    box(g, from, FLOOR, RIGHT - from, -FLOOR, F);
    box(g, from, FLOOR, RIGHT - from, 0.8, shine(ink.bark, 0.6));
    for (let i = -26; i < 6; i++) draw(g, `M${62 + i * 32} ${FLOOR + 0.6}L${62 + i * 37} 0`, 0.5, shine(ink.bark, 0.42));
  };
  /** The round window in the gable: the moon is in it by night. */
  const eye = (g: Pen, x: number, y: number, r: number) => {
    if (!light) glow(g, x, y, r * 2.4, [130, 160, 240], 0.34);
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.clip();
    const G = g.createLinearGradient(0, y - r, 0, y + r);
    G.addColorStop(0, light ? "rgb(164,202,234)" : "rgb(22,34,78)");
    G.addColorStop(1, light ? "rgb(238,244,250)" : "rgb(66,88,150)");
    box(g, x - r, y - r, r * 2, r * 2, G);
    if (light) disc(g, x + r * 0.4, y - r * 0.34, r * 0.3, "rgba(255,248,220,.95)", 0);
    else (stars(g, x - r, x + r, y), glow(g, x + r * 0.4, y - r * 0.34, r * 0.9, [214, 222, 255], 0.5), disc(g, x + r * 0.4, y - r * 0.34, r * 0.3, "rgb(236,236,232)", 0));
    form(g, `M${x - r} ${y + r * 0.44}Q${x - r * 0.3} ${y + r * 0.1} ${x + r * 0.2} ${y + r * 0.5}T${x + r} ${y + r * 0.4}L${x + r} ${y + r}L${x - r} ${y + r}Z`, light ? white : "rgb(134,152,200)", 0);
    g.restore();
    draw(g, `M${x - r} ${y}L${x + r} ${y}M${x} ${y - r}L${x} ${y + r}`, 1.8, c(ink.cream, 0.96, 0.44));
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.strokeStyle = c(ink.cream, 0.96, 0.44);
    g.lineWidth = 3;
    g.stroke();
  };
  /** One beam comes in through it, slanting, and lies on the floor with the cross of the window in it. */
  const BEAM = { x: 176, y: -80, r: 20, foot: 112, wide: 25 };
  const beam = (g: Pen) => {
    const { x, y, r, foot, wide } = BEAM;
    const tint: Rgb = light ? [255, 244, 206] : [150, 176, 246];
    const G = g.createLinearGradient(x, y, foot, 0);
    G.addColorStop(0, shine(tint, pick(0.6, 0.3)));
    G.addColorStop(0.7, shine(tint, pick(0.3, 0.12)));
    G.addColorStop(1, shine(tint, 0));
    form(g, `M${x - r * 0.55} ${y - r * 0.84}L${x + r * 0.55} ${y + r * 0.84}L${foot + wide} -3L${foot - wide} -9Z`, G, 0);
    pool(g, foot, -6, wide * 1.6, tint, pick(0.5, 0.3), 6);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) form(g, `M${foot + a * 1.2 + b * 0.9} ${-6 + b * 0.5}L${foot + a * wide * 0.82 + b * 0.9} ${-6 + b * 0.5}Q${foot + a * wide * 0.8 + b * 3} ${-6 + b * 3.6} ${foot + a * 1.2 + b * 4} ${-6 + b * 4.6}Z`, shine(tint, pick(0.62, 0.44)), 0);
  };
  const carton = (g: Pen, x: number, y: number, w: number, h: number, words: string, open = false) => {
    pool(g, x + w / 2 - 6, y, w * 0.66, dark, pick(0.34, 0.5), 3);
    if (open) form(g, `M${x} ${y - h}L${x - 6} ${y - h - 5}L${x + w * 0.3} ${y - h - 3}L${x + w * 0.4} ${y - h}ZM${x + w} ${y - h}L${x + w + 6} ${y - h - 5}L${x + w * 0.7} ${y - h - 3}L${x + w * 0.6} ${y - h}Z`, card(0.66), 0.45);
    plate(g, x, y - h, w, h, 0.6, card(0.95), 0.6);
    box(g, x + 0.4, y - h + 0.4, w * 0.12, h - 0.8, shine(dark, light ? 0.14 : 0.3));
    box(g, x + w * 0.44, y - h, w * 0.12, h * 0.3, shine(ink.cream, light ? 0.6 : 0.2));
    if (words) label(g, words, x + w / 2, y - h * 0.4, Math.min(5.2, (w / words.length) * 1.3), "rgb(74,46,26)", "700 {} ui-rounded, system-ui, sans-serif");
  };
  const trunk = (g: Pen, x: number, y: number, w: number) => {
    pool(g, x + w / 2 - 6, y, w * 0.66, dark, pick(0.34, 0.5), 3);
    form(g, `M${x} ${y - 13}C${x} ${y - 23} ${x + w} ${y - 23} ${x + w} ${y - 13}Z`, c(ink.brick, 0.8, 0.44), 0.6);
    plate(g, x, y - 13, w, 13, 0.6, c(ink.brick, 0.9, 0.5), 0.6);
    for (const v of [0.16, 0.8]) box(g, x + w * v, y - 20, 2.2, 20, c(ink.gold, 0.9, 0.5));
    plate(g, x + w / 2 - 2.4, y - 15, 4.8, 5, 0.8, c(ink.gold, 0.96, 0.66), 0.4);
  };
  /** A long-case clock, a little higher than whoever winds it. */
  const CLOCK = { x: -188, s: 0.76 };
  const clock = (g: Pen) => at(g, CLOCK.x, ALONG, CLOCK.s, () => {
    form(g, "M-14 0L-14-76C-14-88 14-88 14-76L14 0Z", c(ink.bark, 0.92, 0.56), 0.7);
    disc(g, 0, -71, 9, c(ink.cream, 0.97, 0.66), 0.6);
    plate(g, -7, -54, 14, 42, 1.4, c(ink.bark, 0.6, 0.3), 0.5);
  });
  const oldThings = (g: Pen, from: number) => {
    // The sledge hangs on its nail till next year, and the skis lean where they were left in March.
    at(g, -136, -38, 0.86, () => {
      form(g, "M-6 0L-6-38L6-38L6 0Z", c(ink.wood, 0.9, 0.5), 0.6);
      draw(g, "M-6 1L-6-42q0-6 5-6M6 1L6-42q0-6 5-6", 1.6, c(ink.red, 0.9, 0.56));
      draw(g, "M-6-34Q0-46 0-50Q0-46 6-34", 0.6);
    });
    for (const [x, tint] of [[-98, ink.red], [-91, ink.blue]] as const) draw(g, `M${x} ${ALONG - 3}L${x + 12}-72q1-5 5-5`, 1.7, c(tint, 0.92, 0.6));
    clock(g);
    if (from < -210) at(g, -238, ALONG, 0.84, () => {
      form(g, "M-26 0C-22-24-20-56-14-64C-8-70 10-70 14-64C20-52 20-24 26 0Q14-3 0 0T-26 0Z", c(ink.cloth, 0.94, 0.4), 0.6);
      draw(g, "M-14-60Q-12-34-16-4M0-64Q-2-34 2-3M12-60Q10-34 16-3", 0.6, shine(ink.shade, light ? 0.9 : 0.3));
    });
    if (from < -300) {
      at(g, -350, ALONG, 0.74, () => {
        plate(g, -31, -90, 62, 90, 1.6, c(mix(ink.wood, ink.blue, 0.4), 0.8, 0.4), 0.8);
        for (const x of [-27, 1]) plate(g, x, -84, 26, 78, 1.2, c(mix(ink.wood, ink.blue, 0.4), 0.9, 0.5), 0.5);
        for (const x of [-3, 4]) disc(g, x, -44, 1.4, c(ink.gold), 0.4);
      });
      carton(g, -368, ALONG - 66.6, 36, 14, "PHOTOS");
      trunk(g, -444, ALONG, 48);
      carton(g, -438, ALONG - 19, 34, 16, "1998");
      carton(g, -506, ALONG, 40, 24, "BOOKS");
      carton(g, -500, ALONG - 24, 30, 17, "MORE BOOKS");
    }
    if (from < -540) {
      eye(g, -574, -76, 25);
      carton(g, -606, ALONG, 38, 22, "TENT");
      trunk(g, -662, ALONG, 46);
      carton(g, -720, ALONG, 44, 30, "CURTAINS");
      carton(g, -712, ALONG - 30, 30, 18, "?");
    }
  };

  // ── Those who have to do with it ──
  /** All of one family, and none of them is seen on another page. */
  const FAMILY = {
    father: { coat: [186, 74, 58], legs: [74, 82, 116], hair: [70, 48, 40], stripe: ink.cream },
    girl: { coat: [226, 170, 66], legs: ink.plum, hair: [150, 86, 44], hat: "bun" },
    mother: { coat: [70, 124, 150], legs: ink.bark, hair: [196, 140, 76], hat: "bun", skirt: true },
    grandpa: { coat: [92, 128, 84], legs: ink.bark, hair: [214, 214, 222], stripe: [196, 176, 120] },
    smallest: { coat: [200, 92, 128], legs: [74, 82, 116], hair: [70, 48, 40] },
  } satisfies Record<string, Clothes>;
  /** Everybody who holds a loop, with the reach of both arms. The smallest stands on a box. */
  const HOLDERS = [
    { who: "girl", x: -17, y: -3.4, s: 28, near: 1.72, far: 1.44 },
    { who: "mother", x: 27, y: -5, s: 40, near: 1.8, far: 1.5 },
    { who: "grandpa", x: 101, y: -5, s: -42, near: 1.74, far: 1.42 },
    { who: "smallest", x: 148, y: -21.4, s: -28, near: 1.62, far: 1.86 },
  ] as const;
  /** The cords that come down to a pair of hands, from the two lamps that are nearest to it. */
  const loops = HOLDERS.map(({ x, y, s, near, far: other }) => {
    const [a, b] = [near, other].map((reach) => handOf(s, reach)).map(([hx, hy]) => [x + hx, y + hy]);
    const middle = (a[0] + b[0]) / 2;
    // Before them, never across their faces.
    const lamps = [middle + Math.sign(s) * 2, middle + Math.sign(s) * 20].sort((one, two) => one - two);
    return lamps.map((x1) => nearest([x1, a[1] - 13]));
  });
  const [LAST] = HOLDERS.slice(-1);
  const loose = nearest([LAST.x + handOf(LAST.s, LAST.near)[0], LAST.y + handOf(LAST.s, LAST.near)[1]]);

  /** How bright a lamp is, that hangs so far from the plug. The loose one tries a few times before it stays on, and all of its corner with it. */
  const out = (tau: number) => 1 - smooth((tau - LIT.out) / 0.5);
  const lit = (i: number, tau: number) => {
    const [x, y] = spots[i];
    const tries = i === loose && tau > LIT.corner - 3.4 && tau < LIT.corner ? Math.max(0, Math.sin((tau - LIT.corner) * 5.4)) ** 6 * 0.8 : 0;
    if (x >= CORNER || !Number.isFinite(far[i])) return tries + smooth((tau - LIT.corner - Math.hypot(x - spots[loose][0], y - spots[loose][1]) / 34) / 0.5) * out(tau);
    return smooth((tau - (far[i] / most) ** SPREADS * LIT.runs) / 0.9) * out(tau);
  };
  /** What the knot throws on the floor and on those who stand under it: each colour where most of its lamps are. */
  const FALLS = [
    { x: -16, tint: COLOURED[1], on: 0.3 }, { x: 24, tint: COLOURED[0], on: 0.5 }, { x: 62, tint: COLOURED[2], on: 0.72 }, { x: 99, tint: COLOURED[3], on: 0.94 }, { x: 142, tint: COLOURED[1], on: -1 },
  ] as const;
  const falling = (on: number, tau: number) => (on < 0 ? smooth((tau - LIT.corner - 0.4) / 1) : smooth((tau - on ** SPREADS * LIT.runs) / 2)) * out(tau);
  /** The light from above lies as a thin edge on hair and shoulders. */
  const edge = (g: Pen, x: number, y: number, s: number, left: Rgb, right: Rgb, k: number) => {
    if (k < 0.02) return;
    at(g, x, y - (Math.abs(s) / 30) * 12.6, s / 30, () => {
      const [back, before] = s < 0 ? [right, left] : [left, right];
      draw(g, "M-2.4-16.4C-2.4-18.2-.8-19 .8-18.9", 0.55, shine(back, k));
      draw(g, "M1.4-18.8C2.8-18.6 3.6-17.8 3.7-16.8", 0.55, shine(before, k));
      draw(g, "M-3.5-7.4C-3.3-9.6-2.6-10.8-1.6-11.4", 0.6, shine(back, k));
    });
  };
  const turnedTo = (g: Pen, x: number, narrow: number, what: () => void) => {
    g.save();
    g.translate(x, 0);
    g.scale(narrow, 1);
    g.translate(-x, 0);
    what();
    g.restore();
  };
  /** The cat. `woken` from 0 to 1, `hits` how far its paw is out. */
  const cat = (g: Pen, t: number, woken: number, hits: number, lamp: Spot) => {
    pool(g, CAT.x - 2, CAT.y, 14, dark, pick(0.36, 0.5), 2.6);
    const coat = c([222, 138, 62], 0.92, 0.66);
    const stripes = c([150, 80, 36], 0.86, 0.6);
    at(g, CAT.x, CAT.y, 0.96, () => {
      g.save();
      g.scale(1, 1 + Math.sin((t / 60) * TAU * 15) * 0.03);
      form(g, "M-9.6 0C-12-6-6-10.4 1-10C8-9.6 11.4-5 10 0Z", coat, 0.55);
      draw(g, "M-5-9L-4.4-6.6M-1.4-9.8L-1-7.2M2-9.8L2-7.4", 0.9, stripes);
      draw(g, `M-9.4-1C-4 1.4 2 1.2 ${5 + woken * 2} ${(-0.4 - woken * (1.4 + Math.sin(t * 5) * 1.2)).toFixed(2)}`, 2.6, pens.line);
      draw(g, `M-9.4-1C-4 1.4 2 1.2 ${5 + woken * 2} ${(-0.4 - woken * (1.4 + Math.sin(t * 5) * 1.2)).toFixed(2)}`, 1.7, coat);
      g.restore();
      if (hits > 0.01 || woken > 0.5) {
        const [px, py] = [9 + ((lamp[0] - CAT.x) / 0.96 - 9.6) * hits, -1.4 + ((lamp[1] - CAT.y) / 0.96 + 3.4) * hits];
        draw(g, `M6.6-3.4Q${9.6 + hits * 2}-3.6 ${px} ${py}`, 3.1, pens.line);
        draw(g, `M6.6-3.4Q${9.6 + hits * 2}-3.6 ${px} ${py}`, 2.1, coat);
        disc(g, px, py, 1.3, c(ink.cream, 0.96, 0.8), 0.4);
      }
      at(g, 9.4, -4.8 - woken * 3.4, 1, () => {
        form(g, "M-5 1.4C-5.4-3.6-3.4-4.8-3-6.2L-.8-4.2C.4-4.4 1.4-4.2 2.2-3.8L4.6-5.4C4.6-3.2 5.2-1.8 4.6.4C3.8 3.4-4 4.2-5 1.4Z", coat, 0.55);
        draw(g, "M-1.6-3.8L-1.4-2.4M.6-4L.6-2.6", 0.8, stripes);
        draw(g, "M-2-.4q1 .9 2 0", 0.5);
        if (woken < 0.4) draw(g, "M1.6-.2q.9 .8 1.8-.1", 0.5);
        else (disc(g, 2.5, -0.5, 1.15, "rgb(190,226,110)", 0.3, 1.15 * woken), disc(g, 2.7, -0.6, 0.42, "#15121c", 0, 0.95 * woken));
        disc(g, 0.9, 0.9, 0.5, c([214, 110, 110], 0.96, 0.8), 0);
      }, -woken * 0.12);
    });
  };

  return {
    beside: {
      view: (g, from) => {
        roof(g, from);
        beam(g);
        eye(g, 176, -80, 23);
        oldThings(g, from);
        trunk(g, -160, ALONG, 40);
        gift(g, -152, ALONG - 20, 13, 10, ink.pine, ink.red, pick(1, 0.8));
        carton(g, -116, ALONG, 38, 18, "LIGHTS", true);
        carton(g, 176, ALONG + 2, 40, 24, "XMAS", true);
        for (const [x, tint, r] of [[182, ink.red, 4], [191, ink.gold, 4.6], [201, ink.blue, 4.2], [209, ink.red, 3.6]] as const) bauble(g, x, ALONG - 32 + r, r, tint, 0.4);
        carton(g, 137, -8.6, 21, 12.6, "STAR");
        // The socket is on the post, just as high as nobody ever needs it.
        plate(g, SOCKET[0] - 4.5, SOCKET[1] - 3.6, 9, 7.2, 1, c(ink.cream, 0.97, 0.7), 0.45);
        for (const x of [-1.6, 1.8]) disc(g, SOCKET[0] + x, SOCKET[1], 0.7, c(ink.line, 0.9, 0.2), 0);
      },
      moves: (g, t, from) => {
        const tau = sincePlugged(t);
        const wave = (rounds: number, shift = 0) => Math.sin((t / 60) * TAU * rounds + shift);
        // The dust is only seen where the beam goes.
        const dust = seeded(12);
        for (let i = 0; i < 26; i++) {
          const [x0, y0, k] = [dust(), dust(), dust()];
          const down = (y0 + t / 60) % 1;
          const x = BEAM.x - 6 + (BEAM.foot - BEAM.x + 6) * down + (x0 - 0.5) * 36 + wave(3, i) * 3;
          disc(g, x, BEAM.y + down * 72, 0.35 + k * 0.4, light ? "rgba(255,255,255,.95)" : "rgba(206,220,255,.6)", 0);
        }
        // The pendulum still goes, for no one.
        if (from < -170) at(g, CLOCK.x, ALONG, CLOCK.s, () => {
          at(g, 0, -52, 1, () => (draw(g, "M0 0L0 30", 0.8, c(ink.gold, 0.9, 0.5)), disc(g, 0, 31, 3.4, c(ink.gold, 0.96, 0.6), 0.5)), wave(30) * 0.13);
          for (const [turn, long] of [[t / 60, 7], [0.18, 4.6]]) draw(g, `M0-71l${(Math.sin(turn * TAU) * long).toFixed(2)} ${(-Math.cos(turn * TAU) * long).toFixed(2)}`, 0.9);
        });

        // They pull, and all of it gives a little.
        const pull = wave(9);
        const now = spots.map(([x, y], i): Spot => [x + pull * Math.sin(i * 1.9) * 1.1, y + wave(12, x * 0.05) * 0.9]);
        const all = falling(0.72, tau);
        const joy = smooth((tau - LIT.corner - 0.5) / 0.5) * smooth((LIT.corner + 5 - tau) / 1);
        if (!light) {
          glow(g, KNOT.x, KNOT.y, 120, [255, 176, 120], 0.15 * all);
          for (const { x, tint, on } of FALLS) pool(g, x, -6, 36, tint, 0.62 * falling(on, tau), 7);
        }

        // Somebody has to do with the plug, and is proud of it for the rest of the minute.
        const at0 = smooth((t - 49.4) / 0.6) * (1 - smooth((t - 59) / 0.6));
        const plugged = smooth((tau + 0.5) / 0.5) * (tau < LIT.out ? 1 : 0) + (tau > 59.4 ? smooth((tau - 59.4) / 0.6) : 0);
        // Whoever turns round is narrow for a moment, never small.
        const facing = Math.cos(at0 * Math.PI);
        const narrow = Math.max(0.45, Math.abs(facing));
        const fx = -46 + (1 - at0) * 4;
        const fs = facing < 0 ? -41 : 41;
        const fathers: Pose = { near: at0 > 0.5 ? 0.86 + 0.5 * plugged : 0.24 + joy * 1.5, far: at0 > 0.5 ? 0.4 : 0.3 + joy * 2.1, lean: at0 > 0.5 ? 0.012 * plugged : 0, step: 0.2 };
        const [px, py] = [fx + handOf(fs, fathers.near ?? 0)[0] * narrow, -4.4 + handOf(fs, fathers.near ?? 0)[1]];
        const isHeld = at0 > 0.5;
        const plug: Spot = isHeld ? [px - 2.6 + (SOCKET[0] + 5 - px + 2.6) * plugged, py + (SOCKET[1] - py) * plugged] : [SOCKET[0] + 5, SOCKET[1]];
        const [lx, ly] = now[first];
        draw(g, `M${plug[0] + 1} ${plug[1]}C${plug[0] + 14} ${plug[1] + 5} ${lx - 26} ${ly + 40} ${lx} ${ly}`, 1.1, cable);
        plate(g, plug[0] - 3.4, plug[1] - 2, 5, 4, 0.8, c(ink.cream, 0.97, 0.9), 0.4);
        turnedTo(g, fx, narrow, () => somebody(g, fx, -4.4, fs, FAMILY.father, fathers));

        const woken = smooth((t - 21.8) / 0.8) * (1 - smooth((t - 29) / 1.6));
        const hits = Math.max(...BATS.map((b) => smooth((t - b + 0.32) / 0.3) * (1 - smooth((t - b - 0.06) / 0.4))));
        let swing = wave(20) * 0.03;
        for (const b of BATS) if (t > b) swing += 0.42 * Math.exp(-(t - b) * 0.9) * Math.sin((t - b) * 4.4);
        const over = now[nearest(CAT.lamp)];
        const dangling: Spot = [over[0] + Math.sin(swing) * CAT.cord, over[1] + Math.cos(swing) * CAT.cord];
        cat(g, t, woken, hits, dangling);

        const turning = smooth((t - 38.4) / 0.6) * smooth((LIT.corner - 2.6 - t) / 0.4);
        const poses = HOLDERS.map(({ near, far: other }, i): Pose => ({ near: near + pull * 0.025 * (i % 2 ? 1 : -1) + (i === 3 ? turning * 0.05 * wave(150) : 0), far: other - pull * 0.02, step: 0.2, up: i === 3 }));
        const hopped = Math.abs(wave(60)) * 1.8 * joy;
        HOLDERS.forEach(({ who, x, y, s }, i) => somebody(g, x, y - (i === 3 ? hopped : 0), s, FAMILY[who], poses[i]));
        if (!light) {
          // The evening lies on all of them, and over it what comes from the lamps.
          g.save();
          g.globalCompositeOperation = "source-atop";
          box(g, from, FLOOR - 88, RIGHT - from, 98, `rgba(14,18,52,${0.42 - 0.2 * all})`);
          for (const { x, tint, on } of FALLS) glow(g, x, -58, 46, tint, 0.44 * falling(on, tau));
          g.restore();
          turnedTo(g, fx, narrow, () => edge(g, fx, -4.4, fs, COLOURED[3], COLOURED[1], 0.7 * falling(0.1, tau)));
          HOLDERS.forEach(({ x, y, s }, i) => edge(g, x, y - (i === 3 ? hopped : 0), s, FALLS[i].tint, FALLS[i + 1].tint, 0.7 * falling(FALLS[i + 1].on, tau)));
        }

        // ── The knot itself ──
        g.strokeStyle = cable;
        g.lineWidth = 1;
        g.beginPath();
        for (const x of HOOKS) {
          const [a, b] = now[nearest([x, -118])];
          g.moveTo(x, -119);
          g.quadraticCurveTo(x - 2, -115, a, b);
        }
        for (const [i, j, slack] of ties) {
          const [[ax, ay], [bx, by]] = [now[i], now[j]];
          g.moveTo(ax, ay);
          g.quadraticCurveTo((ax + bx) / 2 + slack, (ay + by) / 2 + 3 + Math.abs(slack), bx, by);
        }
        g.moveTo(over[0], over[1]);
        g.lineTo(dangling[0], dangling[1] - 2);
        // Three loops, and the loose end, are in somebody's hands.
        const hands = HOLDERS.map(({ x, y, s }, i) => [poses[i].near ?? 0, poses[i].far ?? 0].map((reach) => handOf(s, reach)).map(([hx, hy]): Spot => [x + hx, y - (i === 3 ? hopped : 0) + hy]));
        hands.forEach(([a, b], i) => {
          const [one, other] = (a[0] < b[0] ? [a, b] : [b, a]);
          const [start, end] = loops[i].map((lamp) => now[lamp]);
          g.moveTo(start[0], start[1]);
          g.quadraticCurveTo(start[0] + 1, one[1] + 3, one[0], one[1]);
          g.quadraticCurveTo((one[0] + other[0]) / 2, Math.max(one[1], other[1]) + 5, other[0], other[1]);
          g.quadraticCurveTo(end[0] + 1, other[1] + 2, end[0], end[1]);
        });
        g.stroke();
        const lampAt = (x: number, y: number, i: number, on: number) => {
          const tint = COLOURED[i % 4];
          const breath = 0.8 + 0.2 * wave(16, i * 1.7);
          if (on > 0.02 && !light) glow(g, x, y + 1, 12, tint, 0.56 * on * breath);
          box(g, x - 1, y - 2.6, 2, 2, cable);
          disc(g, x, y + 1.2, 1.9, shine(mix(mix(tint, light ? [150, 150, 162] : [50, 52, 66], light ? 0.55 : 0.6), mix(tint, [255, 255, 255], light ? 0.06 : 0.36), on), 1), 0.3, 2.6);
          if (on > 0.4) disc(g, x - 0.5, y + 0.6, 0.6, `rgba(255,255,255,${0.85 * on})`, 0, 0.9);
        };
        now.forEach(([x, y], i) => lampAt(x, y, i, lit(i, tau)));
        lampAt(dangling[0], dangling[1], 1, smooth((tau - LIT.cats) / 0.5) * out(tau));
        // The hands close over the cord.
        hands.forEach((pair, i) => {
          for (const [x, y] of pair) disc(g, x, y, (Math.abs(HOLDERS[i].s) / 30) * 1.15, c(ink.skin, 0.92, 0.72), 0.4);
        });
      },
    },
  };
};
