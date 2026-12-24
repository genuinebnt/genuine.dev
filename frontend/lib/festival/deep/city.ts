import { ownOf } from "../../themeOptions";
import { HOW_MANY } from "../amount";
import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP, twilight, type Airs } from "../twilight";
import { fadeScene } from "../world";
import type { Life } from "./life";

const FLOOR = 172;
/** Where the submarine sails, over the first spire and the domes. It is too heavy to swim: it keeps level all the way, and nothing that swims comes into it. */
const SUBMARINE_DEPTH = 66;
/**
 * One coral for each finished post, in the order they are planted: all along the sand, each with room round it and clear of the anchor,
 * the clam, the reef and the feet of the domes.
 */
const CORALS: readonly (readonly [x: number, y: number, h: number])[] = [
  [935, 181, 21], [1121, 180, 13], [1388, 180, 19], [1074, 177, 19], [1322, 183, 19], [1015, 180, 19], [1280, 183, 14], [950, 176, 13],
  [1160, 182, 18], [1408, 183, 15], [1099, 183, 17], [1346, 178, 13], [1059, 183, 15], [1307, 177, 15], [975, 183, 16], [1263, 180, 21],
];

/** Down here the evening comes from above: gold at the surface, and the blue goes on below it. */
const UNDER_WATER: Airs = {
  dusk: {
    day: { top: [255, 208, 146], middle: [178, 204, 190], low: [104, 164, 196], strength: 0.7 },
    night: { top: [132, 104, 188], middle: [76, 88, 166], low: [26, 60, 116], strength: 0.56 },
  },
  dawn: {
    day: { top: [255, 226, 200], middle: [186, 220, 222], low: [112, 176, 206], strength: 0.66 },
    night: { top: [120, 168, 190], middle: [58, 104, 146], low: [24, 60, 112], strength: 0.5 },
  },
};

/** A city on the sea bed: houses and gardens under glass, towers grown like shells, and tubes from one to the next. */
export function city(look: Look, sea: Life) {
  const { light, tone, ground, finished, hour, isLit } = look;
  const own = ownOf("deep", look);
  const { ink, pens, white, glass, coral, kelp, fish, jelly, submarine, bubble } = sea;
  const { wash, form, draw, disc, plate, at, lamp, inside, label } = pens;
  const { aside, stamp, fadeLeft } = backdrop(look);
  const { wash: evening } = twilight(look, FLOOR, UNDER_WATER);
  const pane = light ? "#fff3cf" : `rgb(${ink.lamp})`;
  const wall = light ? "#f6fbfd" : tone(0.44, [176, 206, 232]);

  const window = (g: Pen, x: number, y: number, w: number, h: number, on = true) => {
    const isOn = on && isLit(x * 3 + y);
    if (isOn) glow(g, x, y, 5, light ? EVENING_LAMP : ink.lamp, 0.4);
    plate(g, x - w / 2, y - h / 2, w, h, w / 2, isOn ? (light ? "#ffb93c" : pane) : on && light ? pane : tone(0.3, ink.line), 0.35);
  };
  /** A small lamp that is on after dark; by day only its colour shows. */
  const beacon = (g: Pen, x: number, y: number, r: number, colour: Rgb, reach: number) => {
    const isOn = isLit(x);
    if (light && isOn) glow(g, x, y, reach * 0.7, colour, 0.4);
    lamp(g, x, y, r, colour, light || isOn ? 1 : 0, reach);
  };
  /** A tower that grew like a shell, turn over turn. */
  const spire = (g: Pen, x: number, y: number, h: number, w: number, colour: Rgb, seed: number) => {
    const q = seeded(seed);
    const turns = Math.round(h / 11);
    for (let i = 0; i < turns; i++) {
      const [from, to] = [i / turns, (i + 1) / turns];
      const [a, b] = [w * (1 - from * 0.86), w * (1 - to * 0.86)];
      const [low, high] = [y - h * from, y - h * to];
      g.beginPath();
      g.moveTo(x - a, low);
      g.bezierCurveTo(x - a * 1.16, low - (low - high) * 0.5, x - b * 1.1, high + 1, x - b, high);
      g.lineTo(x + b, high - 2);
      g.bezierCurveTo(x + b * 1.3, high + 2, x + a * 1.2, low - (low - high) * 0.4, x + a, low - 2);
      g.closePath();
      g.fillStyle = tone((light ? 0.24 : 0.36) + (i % 2) * 0.07, colour);
      g.fill();
      g.strokeStyle = pens.line;
      g.lineWidth = 0.5;
      g.stroke();
      g.fillStyle = light ? "rgba(40,80,120,.1)" : "rgba(4,12,40,.3)";
      g.beginPath();
      g.moveTo(x + a * 0.3, low - 1);
      g.lineTo(x + b * 0.3, high);
      g.lineTo(x + b, high - 2);
      g.bezierCurveTo(x + b * 1.3, high + 2, x + a * 1.2, low - (low - high) * 0.4, x + a, low - 2);
      g.fill();
      for (let k = 0; k < 3; k++) if (q() < 0.7 && a > 3) window(g, x + (k - 1) * a * 0.5, (low + high) / 2, 1.7, 3, q() < 0.8);
    }
    beacon(g, x, y - h - 3, 1.1, ink.glow, 12);
    draw(g, `M${x} ${y - h}L${x} ${y - h - 3}`, 0.6);
  };
  /** Glass over a small world. `inner` draws what stands in it, from its middle and floor. */
  const dome = (g: Pen, x: number, y: number, r: number, inner: (g: Pen) => void, name?: string) => {
    const shell = `M${x - r} ${y}C${x - r} ${y - r * 1.34} ${x + r} ${y - r * 1.34} ${x + r} ${y}Z`;
    if (isLit(x)) glow(g, x, y - r * 0.4, r * 1.7, light ? EVENING_LAMP : ink.glow, light ? 0.36 : 0.3);
    form(g, shell, light ? (isLit(x) ? "rgba(255,240,206,.86)" : "rgba(255,255,255,.72)") : tone(isLit(x) ? 0.2 : 0.1, ink.glow), 0);
    inside(g, shell, () => at(g, x, y, 1, () => inner(g)));
    form(g, shell, light ? "rgba(214,240,248,.26)" : "rgba(150,230,255,.07)", 0.8);
    draw(g, `M${x - r * 0.72} ${y - r * 0.46}C${x - r * 0.6} ${y - r * 0.78} ${x - r * 0.3} ${y - r * 0.92} ${x - r * 0.1} ${y - r * 0.95}`, 1.1, "rgba(255,255,255,.85)");
    draw(g, `M${x} ${y - r}C${x - r * 0.34} ${y - r * 0.8} ${x - r * 0.4} ${y - r * 0.3} ${x - r * 0.4} ${y}M${x} ${y - r}C${x + r * 0.34} ${y - r * 0.8} ${x + r * 0.4} ${y - r * 0.3} ${x + r * 0.4} ${y}`, 0.4, light ? "rgba(60,110,140,.4)" : "rgba(170,220,250,.34)");
    plate(g, x - r - 2, y - 1, r * 2 + 4, 4.4, 1.6, wash(ink.brass, 0.7), 0.5);
    if (name) {
      plate(g, x - 13, y + 1.8, 26, 6.6, 1.4, light ? tone(0.86, ink.abyss) : tone(0.16, ink.abyss), 0.5);
      label(g, name, x, y + 5.2, 4.4, light ? "#eafcff" : `rgb(${ink.glow})`);
    }
    for (let i = -2; i <= 2; i++) if (!name || Math.abs(i) === 2) beacon(g, x + (i * r) / 2.3, y + 1.2, 0.7, ink.lamp, 5);
  };
  const house = (g: Pen, x: number, w: number, h: number, colour: Rgb) => {
    plate(g, x - w / 2, -h, w, h, 0.6, wall, 0.45);
    form(g, `M${x - w * 0.66} ${-h}C${x - w * 0.3} ${-h - w * 0.2} ${x - w * 0.1} ${-h - w * 0.5} ${x} ${-h - w * 0.9}C${x + w * 0.1} ${-h - w * 0.5} ${x + w * 0.3} ${-h - w * 0.2} ${x + w * 0.66} ${-h}Z`, wash(colour, 0.7), 0.45);
    for (let v = 3.4; v < h - 1; v += 5) window(g, x, -h + v, 1.8, 2.8);
  };
  const tree = (g: Pen, x: number, r: number, colour: Rgb) => {
    draw(g, `M${x} 0L${x} ${-r * 2}`, 0.9, tone(0.6, ink.sand));
    for (const [a, b, k] of [[-0.6, -2, 0.8], [0.6, -2.1, 0.8], [0, -2.8, 0.9]]) disc(g, x + a * r, b * r, k * r, wash(colour, 0.62), 0);
  };
  const tube = (g: Pen, d: string) => {
    draw(g, d, 5.4, pens.line);
    draw(g, d, 4.4, light ? "#eef9fc" : tone(0.3, ink.glow));
    draw(g, d, 0.6, light ? "rgba(60,120,150,.34)" : "rgba(160,230,255,.4)");
  };
  /** Light that comes down from the surface: straight by day, and aslant, in gold, from a low sun. */
  const lean = (hour.rising ? -90 : 170) * hour.warm;
  // Gold on dark water is mud, so by night's look the last light is rose.
  const lowSun = hour.rising ? [255, 236, 214] : light ? [255, 208, 140] : [236, 160, 190];
  const beam = (light ? [255, 255, 255] : [150, 210, 255]).map((v, i) => Math.round(v + (lowSun[i] - v) * hour.warm));
  const shafts = (g: Pen, amount: number, sway: number) => {
    for (const [x, w, k] of [[930, 26, 0.7], [1010, 40, 1], [1096, 22, 0.8], [1180, 46, 1], [1276, 28, 0.7], [1352, 40, 0.9]]) {
      const G = g.createLinearGradient(0, 0, 0, 160);
      G.addColorStop(0, `rgba(${beam},${amount * k})`);
      G.addColorStop(1, `rgba(${beam},0)`);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(x, -2);
      g.lineTo(x + w * 0.7, -2);
      g.lineTo(x + w * 0.2 - 40 + sway * k, 164);
      g.lineTo(x - w - 40 + sway * k, 164);
      g.fill();
    }
  };

  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, FLOOR);
        G.addColorStop(0, tone(light ? 0.26 : 0.34, ink.water));
        G.addColorStop(1, tone(light ? 0.46 : 0.5, ink.abyss));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 300);
        evening(c);
        if (own.light) shafts(c, light ? 0.5 : 0.09 + hour.warm * 0.13, lean);
        // The city goes on behind, fainter with every row.
        for (const [k, seed, h] of [[light ? 0.36 : 0.46, 4, 72], [light ? 0.44 : 0.4, 9, 50]]) {
          const q = seeded(seed);
          for (let x = 960; x < 1450; x += 14 + q() * 20) {
            const [w, t] = [5 + q() * 9, h * (0.4 + q() * 0.9)];
            c.fillStyle = tone(k, ink.abyss);
            c.beginPath();
            c.moveTo(x - w, FLOOR);
            c.quadraticCurveTo(x - w, FLOOR - t * 0.7, x, FLOOR - t - w);
            c.quadraticCurveTo(x + w, FLOOR - t * 0.7, x + w, FLOOR);
            c.fill();
            for (let i = 0; i < 5; i++)
              if (q() < 0.6) {
                const [wx, wy, isOn] = [x - w * 0.4 + q() * w * 0.7, FLOOR - t * (0.2 + q() * 0.7), isLit(x + i * 11)];
                c.fillStyle = isOn && light ? "#ffe08a" : `rgba(${ink.lamp},${light ? 0.7 : isOn ? 0.5 : 0.06})`;
                c.fillRect(wx, wy, 1, 1.6);
              }
          }
          haze(c, 1200, FLOOR - 8, 300, 26, 0, tone(light ? 0.4 : 0.46, ink.abyss), 0.6);
        }
        spire(c, 1118, FLOOR, 96, 13, ink.pink, 3);
        spire(c, 1292, FLOOR, 128, 16, ink.violet, 8);
        spire(c, 1411, FLOOR, 104, 13, ink.coral, 5);
        tube(c, "M1052 148C1080 144 1092 128 1118 128C1150 128 1160 118 1188 118");
        tube(c, "M1236 122C1262 122 1270 112 1292 112C1330 112 1330 134 1358 138");
        // The great dome on its stalk, and the two smaller ones on short feet.
        for (const [x, y] of [[1040, 154], [1364, 156]]) form(c, `M${x - 11} ${FLOOR + 2}C${x - 6} ${FLOOR - 4} ${x - 6} ${y + 4} ${x - 7} ${y}L${x + 7} ${y}C${x + 6} ${y + 4} ${x + 6} ${FLOOR - 4} ${x + 11} ${FLOOR + 2}Z`, tone(0.36, ink.rock), 0.55);
        form(c, `M1200 ${FLOOR}C1206 150 1206 140 1204 126L1220 126C1218 140 1218 150 1226 ${FLOOR}Z`, tone(light ? 0.36 : 0.36, ink.rock), 0.55);
        draw(c, `M1209 ${FLOOR}C1211 150 1211 140 1210 128`, 0.5);
        dome(c, 1212, 124, 37, (d) => {
          form(d, "M-40 0C-20-6 20-6 40 0Z", wash(ink.kelp, 0.5), 0);
          house(d, -17, 8, 13, ink.coral);
          house(d, -5, 9, 21, ink.glow);
          house(d, 8, 8, 14, ink.violet);
          tree(d, -27, 3.2, ink.kelp);
          tree(d, 17, 4.2, ink.pink);
          tree(d, 25, 3, ink.kelp);
        }, "port 443");
        dome(c, 1040, 150, 23, (d) => {
          form(d, "M-26 0C-10-5 10-5 26 0Z", wash(ink.kelp, 0.5), 0);
          tree(d, -11, 4, ink.kelp);
          house(d, 1, 8, 11, ink.brass);
          tree(d, 12, 3.2, ink.pink);
        }, "port 22");
        dome(c, 1364, 152, 24, (d) => {
          form(d, "M-26 0C-10-4 10-4 26 0Z", wash(ink.sand, 0.5), 0);
          house(d, -9, 7, 9, ink.pink);
          house(d, 2, 8, 15, ink.coral);
          house(d, 13, 7, 8, ink.glow);
        }, "port 8080");
        // The bed: sand in ripples, rocks, weed.
        c.fillStyle = tone(light ? 0.42 : 0.36, ink.sand);
        c.beginPath();
        c.moveTo(SCENE.left, FLOOR + 4);
        for (let x = SCENE.left; x <= 1444; x += 8) c.lineTo(x, FLOOR - 3 + Math.sin(x * 0.021) * 3 + Math.sin(x * 0.07) * 1.2);
        c.lineTo(1444, 300);
        c.lineTo(SCENE.left, 300);
        c.fill();
        for (let i = 0; i < 5; i++) draw(c, `M${880 + i * 110} ${FLOOR + 5 + (i % 3) * 3}c10-2.4 18-2.4 28 0c10 2.4 18 2.4 28 0`, 0.6, tone(light ? 0.6 : 0.5, ink.sand));
        for (const [x, r] of [[964, 9], [1158, 7], [1262, 8], [1440, 12]]) form(c, `M${x - r} ${FLOOR + 1}C${x - r} ${FLOOR - r} ${x - r * 0.2} ${FLOOR - r * 1.2} ${x} ${FLOOR - r}C${x + r * 0.6} ${FLOOR - r * 1.1} ${x + r} ${FLOOR - r * 0.4} ${x + r} ${FLOOR + 1}Z`, tone(light ? 0.42 : 0.4, ink.rock), 0.5);
        for (const [x, h] of [[868, 104], [882, 84], [900, 118], [916, 70], [934, 92]]) kelp(c, x, FLOOR + 1, h, 10, light ? 0.52 : 0.5);
        // An anchor somebody dropped and forgot, chain and all.
        at(c, 988, FLOOR + 5, 1, () => {
          draw(c, "M0-22L0-1M-4-17L4-17M-9-7C-8 1 8 1 9-7M-9-7L-11-4M9-7L11-4", 2, wash(ink.rock, 1));
          disc(c, 0, -24, 2.2, "rgba(0,0,0,0)", 1.2);
        }, 0.4);
        const colours = [ink.coral, ink.pink, ink.violet, ink.brass, ink.glow];
        const planted = CORALS.map(([x, y, h], i) => ({ x, y, h, i, colour: colours[i % 5] }));
        for (const { x, y, h, i, colour } of planted.sort((a, b) => a.y - b.y)) {
          if (i < finished) coral(c, x, y, h, i, colour);
          else disc(c, x, y - 1, 1.8, tone(0.4, colour), 0.4, 1.3);
        }
        fadeScene(c, fadeLeft, 186);
      }),
    );

  const move = (g: Pen, t: number, period: number, moving: boolean) => {
    const turn = t / period;
    const q = turn * TAU;
    const rising = Math.round(4 * HOW_MANY[own.bubbles]);
    // A shoal that keeps together and turns as one. It is at its highest when the submarine passes under it.
    const r = seeded(5);
    const [sx, sy] = [1110 + Math.sin(q) * 130, 45 + Math.sin(q * 2 - 0.94) * 12];
    const way = Math.cos(q) >= 0 ? 1 : -1;
    if (own.shoal) for (let i = 0; i < 17; i++) fish(g, sx + (((i * 0.618) % 1) - 0.5) * 104 * Math.sqrt(1.1 - (i / 8 - 1) ** 2), sy + (i / 16 - 0.5) * 38 + Math.sin(q * 6 + i) * 1.6, way * (0.5 + r() * 0.26), i % 4 ? ink.brass : ink.coral, Math.sin(q * 30 + i));
    for (const [x, y, s, colour, k] of [[976, 114, 0.9, ink.pink, 0], [1338, 90, 1.1, ink.violet, 2], [1424, 38, 0.7, ink.glow, 4]] as const) jelly(g, x, y + Math.sin(q * 3 + k) * 6, s, colour, Math.sin(q * 12 + k));
    for (const [x, y, k] of [[1062, 128, 0], [1248, 96, 0.3], [1386, 116, 0.6], [964, 160, 0.8]])
      for (let i = 0; i < rising; i++) {
        const u = (turn * 8 + k + i / rising) % 1;
        bubble(g, x + Math.sin(u * 7 + i) * 3, y - u * 70, 1 + u * 1.4, Math.sin(Math.PI * u));
      }
    if (!moving) return submarine(g, 1160, SUBMARINE_DEPTH, 0.74, light ? 0 : 0.4, 0.6);
    const u = turn % 1;
    g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 14);
    submarine(g, 930 + u * 470, SUBMARINE_DEPTH, 0.74, light ? 0 : 0.5, q * 60);
    g.globalAlpha = 1;
  };
  return { still, move, spire, dome, house, tree, tube, white, glass, ground };
}
export type City = ReturnType<typeof city>;
