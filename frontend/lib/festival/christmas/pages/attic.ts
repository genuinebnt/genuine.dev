import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

type Spot = readonly [x: number, y: number];
/** How many lamps the knot has, and how close two of them have to be for a cord to run between them. */
const LAMPS = 64;
const REACH = 27;
const KNOT = { x: 58, y: -72, wide: 98, high: 39 };
/** The hooks in the beam that hold it up while they look for the other end. */
const HOOKS = [-14, 30, 74, 112];
/** Seconds: somebody finds the plug, and the light runs from lamp to lamp until the whole knot is on. */
const PLUG = { at: 6, takes: 16, out: 55 };

/** The knot: lamps strewn evenly, each tied to its neighbours. It is the page's own picture, in lights. */
const knot = () => {
  const q = seeded(77);
  const spots: Spot[] = [];
  for (let tries = 0; spots.length < LAMPS && tries < 4000; tries++) {
    const [u, v] = [q() * 2 - 1, q() * 2 - 1];
    if (u * u + v * v > 1) continue;
    const spot: Spot = [KNOT.x + u * KNOT.wide, KNOT.y + v * KNOT.high];
    if (spots.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) > 9.4)) spots.push(spot);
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
  return { spots, ties, far, first, most: Math.max(...far.filter(Number.isFinite)) };
};

/** Graph: the attic, where last year's lights have been in a box all year, and are one great knot. */
export const attic: MakeOwnPage = (look) => {
  const { light, ink, c, shine, box, pens, stars, somebody, wool, white, gift, bauble, catAsleep } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const { spots, ties, far, first, most } = knot();
  const plank = (k: number) => c(mix(ink.wood, ink.stone, 0.24), k, k * 0.74);
  const card = (k: number) => c([206, 164, 112], k, k * 0.66);

  // ── Under the roof ──
  const roof = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, 0);
    G.addColorStop(0, c(mix(ink.wood, ink.dusk, 0.35), 0.44, 0.2));
    G.addColorStop(1, c(mix(ink.wood, ink.gold, 0.3), 0.36, 0.36));
    box(g, from, -124, RIGHT - from, 124, G);
    // Its boards run with the roof, and between them the day comes in.
    for (let y = -116; y < -8; y += 9.4) box(g, from, y, RIGHT - from, 0.55, shine(ink.bark, light ? 0.18 : 0.42));
    const q = seeded(4);
    for (let i = 0; i < 26; i++) {
      const x = RIGHT - q() * 1100;
      if (x > from) box(g, x, -116 + Math.floor(q() * 10) * 9.4 - 0.2, 12 + q() * 26, 0.8, light ? "rgba(255,255,255,.8)" : "rgba(150,176,240,.3)");
    }
    box(g, from, -6, RIGHT - from, 6, plank(0.9));
    for (let x = Math.ceil(from / 34) * 34; x < RIGHT; x += 34) box(g, x, -6, 0.6, 6, shine(ink.bark, 0.45));
    // Posts and struts that carry it.
    for (let x = Math.ceil(from / 214) * 214 - 72; x < RIGHT + 60; x += 214) {
      form(g, `M${x}-6L${x}-124L${x + 7}-124L${x + 7}-6Z`, plank(1), 0.5);
      for (const s of [-1, 1]) form(g, `M${x + 3.5 + s * 3.5}-78L${x + 3.5 + s * 46}-124L${x + 3.5 + s * 38}-124L${x + 3.5 + s * 3.5}-86Z`, plank(0.94), 0.5);
    }
    box(g, from, -124, RIGHT - from, 6, plank(1));
  };
  /** The round window in the gable: the moon is in it by night. */
  const eye = (g: Pen, x: number, y: number, r: number) => {
    if (!light) glow(g, x, y, r * 2.6, [130, 160, 240], 0.4);
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.clip();
    const G = g.createLinearGradient(0, y - r, 0, y + r);
    G.addColorStop(0, light ? "rgb(164,202,234)" : "rgb(22,34,78)");
    G.addColorStop(1, light ? "rgb(238,244,250)" : "rgb(66,88,150)");
    box(g, x - r, y - r, r * 2, r * 2, G);
    if (light) disc(g, x + r * 0.3, y - r * 0.2, r * 0.3, "rgba(255,248,220,.95)", 0);
    else (stars(g, x - r, x + r, y), disc(g, x + r * 0.3, y - r * 0.2, r * 0.32, "rgb(250,244,222)", 0));
    form(g, `M${x - r} ${y + r * 0.44}Q${x - r * 0.3} ${y + r * 0.1} ${x + r * 0.2} ${y + r * 0.5}T${x + r} ${y + r * 0.4}L${x + r} ${y + r}L${x - r} ${y + r}Z`, white, 0);
    g.restore();
    draw(g, `M${x - r} ${y}L${x + r} ${y}M${x} ${y - r}L${x} ${y + r}`, 1.8, c(ink.cream, 0.96, 0.6));
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.strokeStyle = c(ink.cream, 0.96, 0.6);
    g.lineWidth = 3;
    g.stroke();
  };
  const carton = (g: Pen, x: number, y: number, w: number, h: number, words: string, open = false) => {
    if (open) form(g, `M${x} ${y - h}L${x - 6} ${y - h - 5}L${x + w * 0.3} ${y - h - 3}L${x + w * 0.4} ${y - h}ZM${x + w} ${y - h}L${x + w + 6} ${y - h - 5}L${x + w * 0.7} ${y - h - 3}L${x + w * 0.6} ${y - h}Z`, card(0.66), 0.45);
    plate(g, x, y - h, w, h, 0.6, card(0.95), 0.6);
    box(g, x + w * 0.44, y - h, w * 0.12, h * 0.3, shine(ink.cream, light ? 0.6 : 0.3));
    if (words) label(g, words, x + w / 2, y - h * 0.4, Math.min(5.2, (w / words.length) * 1.5), "rgb(74,46,26)", "700 {} ui-rounded, system-ui, sans-serif");
  };
  const trunk = (g: Pen, x: number, y: number, w: number) => {
    form(g, `M${x} ${y - 13}C${x} ${y - 23} ${x + w} ${y - 23} ${x + w} ${y - 13}Z`, c(ink.brick, 0.8, 0.56), 0.6);
    plate(g, x, y - 13, w, 13, 0.6, c(ink.brick, 0.9, 0.62), 0.6);
    for (const v of [0.16, 0.8]) box(g, x + w * v, y - 20, 2.2, 20, c(ink.gold, 0.9, 0.66));
    plate(g, x + w / 2 - 2.4, y - 15, 4.8, 5, 0.8, c(ink.gold, 0.96, 0.84), 0.4);
  };
  const oldThings = (g: Pen, from: number) => {
    // Skis and a sledge lean where they were left in March.
    for (const x of [-58, -52]) draw(g, `M${x}-6L${x - 10}-84q-2-6-5-6`, 1.7, c(x === -58 ? ink.red : ink.blue, 0.92, 0.74));
    at(g, 4, 0, 1, () => {
      form(g, "M-116-6L-110-44L-98-44L-104-6Z", c(ink.wood, 0.9, 0.62), 0.6);
      draw(g, "M-116-6L-109-48q1-6 6-5M-104-6L-97-48q1-6 6-5", 1.5, c(ink.red, 0.9, 0.7));
    });
    // A long-case clock, a mirror under a sheet, a lamp and a wardrobe further along.
    if (from < -170) {
      form(g, "M-196-6L-196-82C-196-94-168-94-168-82L-168-6Z", c(ink.bark, 0.92, 0.66), 0.7);
      disc(g, -182, -77, 9, c(ink.cream, 0.97, 0.86), 0.6);
      plate(g, -189, -60, 14, 42, 1.4, c(ink.bark, 0.6, 0.36), 0.5);
      form(g, "M-262-6C-258-30-256-62-250-70C-244-76-226-76-222-70C-216-58-216-30-210-6Q-222-9-236-6T-262-6Z", c(ink.cloth, 0.94, 0.5), 0.6);
      draw(g, "M-250-66Q-248-40-252-10M-236-70Q-238-40-234-9M-224-66Q-226-40-220-9", 0.6, shine(ink.shade, light ? 0.9 : 0.3));
    }
    if (from < -300) {
      plate(g, -380, -96, 62, 90, 1.6, c(mix(ink.wood, ink.blue, 0.4), 0.8, 0.5), 0.8);
      for (const x of [-376, -348]) plate(g, x, -90, 26, 78, 1.2, c(mix(ink.wood, ink.blue, 0.4), 0.9, 0.6), 0.5);
      for (const x of [-352, -345]) disc(g, x, -50, 1.4, c(ink.gold), 0.4);
      carton(g, -372, -96, 44, 17, "PHOTOS");
      trunk(g, -444, -6, 48);
      carton(g, -438, -25, 34, 16, "1998");
      carton(g, -506, -6, 40, 24, "BOOKS");
      carton(g, -500, -30, 30, 17, "MORE BOOKS");
    }
    if (from < -540) {
      eye(g, -574, -76, 25);
      carton(g, -606, -6, 38, 22, "TENT");
      trunk(g, -662, -6, 46);
      carton(g, -720, -6, 44, 30, "CURTAINS");
      carton(g, -712, -36, 30, 18, "?");
    }
  };

  // ── The knot itself ──
  const tie = (a: Spot, b: Spot, slack: number) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${((a[0] + b[0]) / 2 + slack).toFixed(1)} ${((a[1] + b[1]) / 2 + 3 + Math.abs(slack)).toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  /** How bright a lamp is, that is so many cords away from the plug. */
  const lit = (steps: number, t: number) => (Number.isFinite(steps) ? smooth((t - PLUG.at - (steps / most) * PLUG.takes) / 1.2) * (1 - smooth((t - PLUG.out) / 1.6)) : 0);
  const PEOPLE: readonly (readonly [x: number, y: number, s: number, i: number, near: number, far: number])[] = [
    [-24, -6, 28, 0, 1.4, 1.1], [38, -6, 28, 1, 1.9, 1.6], [96, -6, -28, 2, 1.8, 1.4], [146, -6, -20, 3, 1.5, 1.3], [8, -6, 19, 6, 1.6, 0.9],
  ];

  return {
    beside: {
      view: (g, from) => {
        roof(g, from);
        eye(g, 176, -80, 23);
        oldThings(g, from);
        carton(g, 176, -6, 40, 24, "XMAS", true);
        for (const [x, tint, r] of [[182, ink.red, 4], [191, ink.gold, 4.6], [201, ink.blue, 4.2], [209, ink.red, 3.6]] as const) bauble(g, x, -40 + r, r, tint, 0.4);
        carton(g, 152, -6, 20, 12, "STAR");
        carton(g, -90, -6, 38, 20, "LIGHTS", true);
        trunk(g, -152, -6, 40);
        gift(g, -144, -26, 13, 10, ink.pine, ink.red);
        // A socket on the post, and the cord to it, longer than it needs to be.
        plate(g, -73, -34, 9, 7, 1, c(ink.cream, 0.97, 0.84), 0.45);
        for (const x of [-70.4, -67]) disc(g, x, -30.6, 0.7, c(ink.line, 0.9, 0.2), 0);
        // The cat has decided that the knot is for it.
        catAsleep(g, 122, -6, 0.96, ink.gold);
        PEOPLE.forEach(([x, y, s, i, near, far0]) => somebody(g, x, y, s, { ...wool[i], hat: i === 1 ? "bun" : undefined, scarf: undefined, skirt: undefined }, { near, far: far0, step: 0.22 }));
      },
      moves: (g, t, from) => {
        const dust = seeded(12);
        for (let i = 0; i < 30; i++) {
          const [x0, y0, k] = [dust() * 300 - 80, dust(), dust()];
          const y = -20 - ((y0 + (t / 60) * (1 + Math.floor(k * 2))) % 1) * 92;
          if (x0 > from) disc(g, x0 + Math.sin((t / 60) * TAU * 3 + i) * 5, y, 0.4 + k * 0.4, light ? "rgba(255,255,255,.8)" : "rgba(255,224,170,.32)", 0);
        }
        // The pendulum still goes, for no one.
        if (from < -170) {
          const a = Math.sin((t / 60) * TAU * 30) * 0.13;
          at(g, -182, -58, 1, () => (draw(g, "M0 0L0 30", 0.8, c(ink.gold, 0.9, 0.7)), disc(g, 0, 31, 3.4, c(ink.gold, 0.96, 0.84), 0.5)), a);
          for (const [turn, long] of [[t / 60, 7], [0.18, 4.6]]) draw(g, `M-182-77l${(Math.sin(turn * TAU) * long).toFixed(2)} ${(-Math.cos(turn * TAU) * long).toFixed(2)}`, 0.9);
        }
        // They pull, and all of it gives a little.
        const pull = Math.sin((t / 60) * TAU * 9);
        const now = spots.map(([x, y], i): Spot => [x + pull * Math.sin(i * 1.9) * 1.1, y + Math.sin((t / 60) * TAU * 12 + x * 0.05) * 0.9]);
        const cable = light ? "rgb(40,92,66)" : "rgb(70,128,98)";
        const plugged = smooth((t - PLUG.at + 1.6) / 1.4) * (1 - smooth((t - PLUG.out + 0.6) / 1));
        const plug: Spot = [-80 + plugged * 10, -13 - plugged * 17.4];
        draw(g, `M${now[first][0]} ${now[first][1]}C${now[first][0] - 12} ${now[first][1] + 44}-50 -2 ${plug[0] - 8} -9Q${plug[0] - 12} ${plug[1]} ${plug[0]} ${plug[1]}`, 1, cable);
        plate(g, plug[0] - 1, plug[1] - 2, 4.4, 4, 0.8, c(ink.cream, 0.97, 0.88), 0.4);
        for (const x of HOOKS) {
          const top = now.reduce((best, [a, b]) => (Math.hypot(a - x, b + 118) < Math.hypot(best[0] - x, best[1] + 118) ? [a, b] : best), now[0]);
          draw(g, `M${x}-118q-2 3 0 4L${top[0]} ${top[1]}`, 0.95, cable);
        }
        for (const [a, b, slack] of ties) draw(g, tie(now[a], now[b], slack), 0.95, cable);
        // Some of it hangs down to the floor, and one end is still in the box.
        for (const [i, dx] of [[4, 6], [19, -8], [33, 10]]) draw(g, `M${now[i][0]} ${now[i][1]}q${dx} 14 ${dx * 0.4} 26`, 0.9, cable);
        now.forEach(([x, y], i) => {
          const on = lit(far[i], t);
          const tint: Rgb = COLOURED[i % 4];
          const breath = 0.8 + 0.2 * Math.sin((t / 60) * TAU * 16 + i * 1.7);
          if (on > 0.02) glow(g, x, y + 1, light ? 7 : 11.5, tint, (light ? 0.42 : 0.56) * on * breath);
          box(g, x - 1, y - 2.6, 2, 2, cable);
          disc(g, x, y + 1.2, 1.9, shine(mix(mix(tint, [60, 60, 70], light ? 0.1 : 0.5), mix(tint, [255, 255, 255], 0.35), on), 1), 0.3, 2.6);
        });
      },
    },
  };
};
