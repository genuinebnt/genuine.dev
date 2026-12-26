import type { MakeOwnPage } from "../../costume";
import { edgeLight } from "../../edgeLight";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const GROUND = -5;
/** Where the sun comes up, low between two roofs. */
const SUN = { x: 112, y: -45, r: 7 };
/** Where all of it is swept to, and what stands on the square. */
const HEAP = 80;
const STATUE = 34;
const BENCH = 134;
const LAMPS = [-68, 60, 166] as const;
const DOOR = { x: -46, w: 18, h: 33 };
/** The one house that is awake before all others. */
const BAKERY = { x: -52, w: 62, h: 46 };
/** Seconds: a door opens, somebody small sees the heap, and the first sun of the year shines on what comes of it. Then a cloud passes, and it is all swept together again. */
const DAY = { door: 0.3, runs: 2, jumps: 6.6, sun: 7.4, joins: 10.4, rests: 18, home: 23, shuts: 29.6, cloud: 27, sweeps: 35.5, covers: 40, knocks: 48.6, together: 56, slips: 56.8 };
/** Whoever looks after everything stands before the lamps, the guest who is still there, and the statue. It takes them the whole minute. */
const ROUND = [[0, -57], [22, -57], [31, 157], [37.8, 157], [39.3, 148], [42.4, 148], [45, 69], [46.6, 69], [48.2, 47], [50.9, 47], [55.6, -57], [60, -57]] as const;
/** When they knock at the lamps to the right and in the middle, and when the left one is tried: on, and off again. */
const KNOCKS = [36.2, 45.4] as const;
const TRIED = { on: 58.1, off: 0.8 };

/** Status: the first morning. Everything is swept and looked at, the statue is still there, somebody has slept here, and the sun comes up as usual. */
export const morningAfter: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, stars, somebody, pool, guests, PAPER, strewn, words, steam } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.6 * k);
  const DARK: Rgb = pick([96, 100, 176], [16, 14, 56]);
  const GOLD: Rgb = [255, 206, 132];
  /** Everything that stands against the morning is one colour. */
  const TOWN: Rgb = pick([138, 140, 190], [52, 48, 104]);
  const vest: Rgb = [240, 140, 60];
  const sweeper = { coat: vest, legs: ink.iron, hair: [66, 46, 40] as Rgb, hat: "cap", hatInk: ink.iron, stripe: [250, 244, 200] as Rgb } as const;
  const keeper = { coat: ink.blue, legs: ink.black, hair: [206, 208, 216] as Rgb, hat: "cap", hatInk: ink.black, scarf: ink.gold } as const;
  const early = { coat: ink.rose, legs: ink.cream, hair: [206, 160, 92] as Rgb, hat: "bobble", hatInk: ink.blue, scarf: ink.cream } as const;
  const inLight = edgeLight();
  /** What stands left of the sun has its light on the right, and the other way round. */
  const bySun = (g: Pen, x: number, box4: readonly [number, number, number, number], k: number, content: (g: Pen) => void) =>
    inLight(g, box4, content, { lamp: GOLD, dark: DARK, side: x < SUN.x ? 1 : -1, wide: 0.9, edge: pick(0.5, 0.35) + pick(0.4, 0.6) * k, shade: pick(0.12, 0.42), wash: 0.1 + 0.2 * k });

  /** Every piece of paper on the square: where it lies, and how it gets back there. */
  const q0 = seeded(77);
  const PIECES = Array.from({ length: 170 }, (_, i) => ({ x: -92 + q0() * 316, y: GROUND + 0.6 + q0() * 4.6, late: q0(), high: 30 + q0() * 66, tint: PAPER[i % 6], turn: q0() }));

  // ── The morning ──
  const dawn = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -126, 0, -12);
    const colours: readonly (readonly [number, Rgb])[] = light
      ? [[0, [146, 176, 226]], [0.34, [186, 200, 236]], [0.6, [238, 214, 222]], [0.8, [255, 222, 190]], [1, [255, 226, 180]]]
      : [[0, [24, 26, 70]], [0.3, [52, 42, 104]], [0.52, [108, 62, 124]], [0.72, [198, 104, 112]], [0.9, [246, 162, 104]], [1, [255, 190, 118]]];
    for (const [share, tint] of colours) G.addColorStop(share, `rgb(${tint})`);
    box(g, from, -126, RIGHT - from, 120, G);
    // It is only morning where the sun comes: to both sides the night is still there.
    const night = pick<Rgb>([164, 184, 228], [26, 26, 72]);
    for (const [x1, x2] of [[SUN.x - 30, -240], [SUN.x + 40, 330]] as const) {
      const H = g.createLinearGradient(x1, 0, x2, 0);
      H.addColorStop(0, shine(night, 0));
      H.addColorStop(1, shine(night, pick(0.7, 0.84)));
      box(g, Math.min(x1, Math.max(x2, from)), -126, Math.abs(x1 - (x1 < x2 ? RIGHT : Math.max(x2, from))), 120, H);
    }
    if (from < -240) box(g, from, -126, -240 - from, 120, shine(night, pick(0.7, 0.84)));
    stars(g, from, RIGHT, -88);
    const R = g.createRadialGradient(SUN.x, SUN.y + 6, 4, SUN.x, SUN.y + 6, 92);
    for (const [share, k, tint] of [[0, 0.72, [255, 220, 150]], [0.3, 0.4, [255, 184, 120]], [0.62, 0.15, [236, 120, 120]], [1, 0, [200, 90, 130]]] as const) R.addColorStop(share, shine(pick(mix(tint, [255, 255, 240], 0.7), tint), k));
    box(g, SUN.x - 92, -126, 184, 120, R);
    // Long thin clouds, lit from below.
    for (const [x, y, w, k] of [[60, -84, 74, 0.8], [150, -92, 60, 0.7], [104, -71, 52, 1], [-30, -96, 80, 0.5], [-130, -86, 70, 0.4], [-300, -92, 90, 0.35], [-520, -88, 100, 0.35]] as const) if (x + w > from) {
      // Each is two or three torn strips, one beside the other.
      for (const [off, up, long] of [[0, 0, 1], [0.24, -2.4, 0.6], [-0.3, 1.8, 0.5]] as const) {
        const [m, v, l] = [x + off * w, y + up, long * w];
        form(g, `M${m - l / 2} ${v}Q${m - l * 0.1} ${v - 2.4} ${m + l / 2} ${v - 0.4}Q${m + l * 0.1} ${v + 0.9} ${m - l / 2} ${v}Z`, shine(pick([198, 190, 226], [112, 62, 126]), 0.62 * k), 0);
        draw(g, `M${m - l * 0.34} ${v + 0.2}Q${m} ${v + 0.9} ${m + l * 0.34} ${v}`, 0.6, shine(pick([255, 240, 222], [255, 172, 134]), 0.7 * k));
      }
    }
  };
  /** Low roofs where the sun is and higher ones to both sides, all of them dark, and each with a thread of light on the side that looks to it. */
  type House = { x: number; w: number; h: number; steep: number; i: number };
  const houses: House[] = [];
  {
    const q = seeded(23);
    for (let x = FARTHEST, i = 0; x < RIGHT + 30; i++) {
      const w = 24 + q() * 16;
      const m = x + w / 2;
      const low = smooth(1 - Math.max(0, Math.abs(m - 84) - 62) / 60);
      houses.push({ x, w, h: (60 + q() * 16) * (1 - low) + (28 + q() * 8) * low, steep: 9 + q() * 6 - low * 3, i });
      x += w;
    }
  }
  /** A second row behind it is nearly air. */
  const farRoofs: { x: number; w: number; h: number }[] = [];
  {
    const q = seeded(5);
    for (let x = FARTHEST; x < RIGHT + 20; ) {
      const [w, h] = [14 + q() * 16, 40 + q() * 9];
      farRoofs.push({ x, w, h });
      x += w;
    }
  }
  const chimneyOf = ({ x, w, i }: House) => x + w * (i % 2 ? 0.26 : 0.7);
  /** The edge of a roof with its chimney, from left to right: over it is the sky. */
  const edgeOf = (house: House) => {
    const { x, w, h, steep, i } = house;
    const top = -h - steep;
    const roof = i % 3 ? [[x, -h], [x + w / 2, top], [x + w, -h]] : [[x, -h], [x + 6, top], [x + w - 6, top], [x + w, -h]];
    const on = (v: number) => {
      const k = roof.findIndex(([rx]) => rx >= v);
      const [[ax, ay], [bx, by]] = [roof[k - 1], roof[k]];
      return ay + ((by - ay) * (v - ax)) / (bx - ax);
    };
    const [a, b] = [chimneyOf(house), chimneyOf(house) + 3.4];
    return [...roof.filter(([v]) => v < a), [a, on(a)], [a, top - 3], [b, top - 3], [b, on(b)], ...roof.filter(([v]) => v > b)];
  };
  const town = (g: Pen, from: number) => {
    for (const { x, w, h } of farRoofs) if (x + w > from) form(g, `M${x} -8L${x} ${-h + 6}L${x + w / 2} ${-h}L${x + w} ${-h + 6}L${x + w} -8Z`, shine(pick([188, 176, 214], [150, 82, 116]), 0.8), 0);
    for (const house of houses) {
      const { x, w, h, steep, i } = house;
      if (x + w < from) continue;
      const m = x + w / 2;
      const near = Math.max(0, 1 - Math.abs(m - SUN.x) / 330);
      const wall = c(mix(TOWN, pick([255, 226, 206], [150, 84, 120]), near * 0.24), 0.9, 0.86);
      form(g, `M${x} -8L${x} ${-h}L${x + w} ${-h}L${x + w} -8Z`, wall, 0);
      const roof = i % 3 ? `M${x - 1.4} ${-h}L${m} ${-h - steep}L${x + w + 1.4} ${-h}Z` : `M${x - 1.4} ${-h}L${x + 6} ${-h - steep}L${x + w - 6} ${-h - steep}L${x + w + 1.4} ${-h}Z`;
      const chimney = chimneyOf(house);
      box(g, chimney, -h - steep - 3, 3.4, steep + 2, c(mix(TOWN, DARK, 0.3), 0.96, 0.9));
      form(g, roof, c(mix(TOWN, DARK, 0.34), 0.96, 0.9), 0);
      // The first light lies on the roofs before it comes down to the doors.
      const lit = shine(GOLD, pick(0.95, 0.9) * (0.3 + 0.7 * near));
      const right = m < SUN.x;
      draw(g, i % 3 ? (right ? `M${m} ${-h - steep}L${x + w + 1} ${-h - 0.4}` : `M${m} ${-h - steep}L${x - 1} ${-h - 0.4}`) : `M${x + 6} ${-h - steep}L${x + w - 6} ${-h - steep}L${right ? x + w + 1 : x + w - 6} ${right ? -h - 0.4 : -h - steep}`, 1, lit);
      draw(g, right ? `M${chimney + 3.4} ${-h - steep - 3}l0 4` : `M${chimney} ${-h - steep - 3}l0 4`, 0.8, lit);
      const n = Math.max(2, Math.floor(w / 9));
      for (let y = -h + 5, row = 0; y < -20; y += 11, row++) for (let k = 0; k < n; k++) {
        const on = (i * 7 + row * 5 + k * 11) % 13 === 0;
        box(g, x + ((k + 0.5) * w) / n - 1.8, y, 3.6, 5.6, on ? (light ? "rgba(255,246,220,.9)" : shine(ink.lamp, 0.72)) : shine(light ? [255, 255, 255] : [20, 18, 56], light ? 0.34 : 0.5));
      }
      box(g, x, -h, 0.7, h - 8, shine(DARK, pick(0.16, 0.4)));
    }
  };
  /** Low, in front of the others, with a light in its window: they have been baking since four. */
  const bakery = (g: Pen) => {
    const { x, w, h } = BAKERY;
    const [y, top, r] = [GROUND + 1, GROUND + 1 - h, x + w];
    const sign = c(mix(ink.mint, DARK, pick(0.4, 0.3)), 0.96, 0.62);
    pool(g, x + w / 2, y + 1, w * 0.66, DARK, pick(0.3, 0.5), 2.6);
    if (!light) pool(g, -7, y + 2.6, 24, ink.lamp, 0.42, 3);
    form(g, `M${x + 8} ${top - 7}l0-9l5 0l0 9Z`, c(mix(TOWN, ink.rose, 0.36), 0.98, 0.86), 0.45);
    form(g, `M${x} ${y}V${top}H${r}V${y}Z`, `rgb(${pick([224, 204, 214], [92, 66, 108])})`, 0.55);
    box(g, x, top, 13, h, shine(DARK, pick(0.07, 0.2)));
    plate(g, x + 0.3, y - 4, w - 0.6, 4, 0, `rgb(${pick([172, 160, 194], [62, 48, 92])})`, 0.3);
    form(g, `M${x - 3} ${top}L${x + 5} ${top - 9}L${r - 5} ${top - 9}L${r + 3} ${top}Z`, c(mix(TOWN, DARK, 0.34), 1, 1), 0.5);
    draw(g, `M${x + 5} ${top - 9}L${r - 5} ${top - 9}L${r + 3} ${top}M${x + 13} ${top - 16}l0 6M${r - 0.5} ${top + 9}V${y - 1}`, 1, shine(GOLD, pick(0.95, 0.85)));
    plate(g, x + 1, top + 0.6, w - 2, 8, 0.4, sign, 0.4);
    words(g, "BAKERY", x + w / 2 + 5, top + 4.8, 7, light ? "rgb(255,252,240)" : "rgb(255,226,170)");
    // The sign of the guild: a pretzel.
    at(g, x + 12, top + 4.4, 1, () => draw(g, "M-2.6 2.2L1.2-1C3.6-3.4 6-1.6 5 .8C4 3.2 1.8 3.4 0 3.4C-1.8 3.4-4 3.2-5 .8C-6-1.6-3.6-3.4-1.2-1L2.6 2.2", 1.2, c(ink.gold, 1, 0.96)));
    // The window with what is ready.
    const [wx, wy, ww, wh] = [-22, y - 31, 28, 19];
    plate(g, wx - 1.4, wy - 1.4, ww + 2.8, wh + 3.4, 0.4, c(ink.cream, 0.98, 0.5), 0.45);
    const G = g.createLinearGradient(0, wy, 0, wy + wh);
    G.addColorStop(0, light ? "rgb(255,238,206)" : "rgb(255,214,140)");
    G.addColorStop(1, light ? "rgb(250,222,190)" : "rgb(226,142,86)");
    box(g, wx, wy, ww, wh, G);
    const crust = (k: number) => c(mix([206, 132, 66], [120, 66, 40], k), 1, 0.92);
    draw(g, `M${wx} ${wy + 10.6}h${ww}`, 0.8, crust(0.8));
    for (const [v, wide] of [[3.6, 3], [10, 2.6], [16.6, 3], [23.4, 2.8]] as const) (disc(g, wx + v, wy + 8.4, wide, crust(0.1), 0.3, 2.1), draw(g, `M${wx + v - 1} ${wy + 7.4}l.8 1.6M${wx + v + 0.8} ${wy + 7.2}l.8 1.6`, 0.4, crust(-0.5)));
    for (const [v, tilt] of [[4, -1.4], [6.8, 0], [9.6, 1.4]] as const) (draw(g, `M${wx + v} ${wy + wh - 2}l${tilt}-5.4`, 2.4), draw(g, `M${wx + v} ${wy + wh - 2}l${tilt}-5.4`, 1.8, crust(0)));
    form(g, `M${wx + 1.6} ${wy + wh - 3.6}h10.4l-1.4 3.6h-7.6Z`, crust(0.5), 0.3);
    for (const v of [18.4, 23.8]) (disc(g, wx + v, wy + wh - 2, 2.3, crust(0), 0.3, 2), disc(g, wx + v, wy + wh - 3.4, 1.2, c(ink.cream, 1, 0.96), 0));
    draw(g, `M${wx + ww / 2} ${wy}v${wh}`, 0.8, c(ink.cream, 0.98, 0.5));
    for (let i = 0; i < 8; i++) form(g, `M${wx - 2 + i * 4} ${wy - 3}h4l0 6.4q-2 2.4-4 0Z`, i % 2 ? c(ink.cream, 1, 0.74) : c(ink.rose, 0.95, 0.66), 0.3);
  };
  const square = (g: Pen, from: number) => {
    const F = g.createLinearGradient(0, -14, 0, 4);
    F.addColorStop(0, `rgb(${pick([206, 196, 220], [66, 54, 100])})`);
    F.addColorStop(1, `rgb(${pick([222, 218, 234], [46, 44, 92])})`);
    box(g, from, -14, RIGHT - from, 21, F);
    // Where the sky is bright the wet stones are, too.
    pool(g, SUN.x, -6, 150, pick([255, 226, 190], [240, 150, 110]), pick(0.9, 0.5), 9);
    for (let y = -10.6, step = 8; y < 4; y += 3.2, step += 2.6) for (let x = FARTHEST; x < RIGHT; x += step) if (x > from - step) draw(g, `M${x} ${y}q${step * 0.5}-1.8 ${step} 0`, 0.4, shine(DARK, pick(0.22, 0.44)));
  };
  /** A long shadow of something `high`, over the stones to the left and towards us. */
  const shadow = (g: Pen, x: number, wide: number, high: number, k: number, y = GROUND + 1) => {
    if (k < 0.02) return;
    const way = x < SUN.x ? -1 : 1;
    const long = high * 2.1 * way;
    const G = g.createLinearGradient(x, 0, x + long, 0);
    G.addColorStop(0, shine(DARK, k));
    G.addColorStop(1, shine(DARK, 0));
    form(g, `M${x - wide / 2} ${y}L${x + wide / 2} ${y}L${x + long + wide * 0.4} ${y + 5.4}L${x + long - wide * 0.8} ${y + 5.4}Z`, G, 0);
  };
  /** Somebody important in stone, who has been given a hat. */
  const statue = (g: Pen, x: number, knock: number) => at(g, x, GROUND, 1, () => {
    const stone = `rgb(${pick([112, 116, 164], [42, 40, 84])})`;
    plate(g, -14, -5, 28, 5.6, 0.6, stone, 0.5);
    form(g, "M-10-5L-9-29L9-29L10-5Z", stone, 0.5);
    plate(g, -7, -22, 14, 9, 0.4, shine(pick([240, 236, 250], [120, 110, 170]), 0.4), 0.3);
    words(g, "1927", 0, -17.4, 5.2, light ? "rgb(70,70,120)" : "rgb(230,206,190)");
    plate(g, -12, -32.4, 24, 3.6, 0.6, stone, 0.5);
    // A coat with a cape, one foot before the other, and an arm that shows the way.
    form(g, "M-7-32.4C-8-44-8.4-52-5.6-58.6L5.4-58.8C8-52 7-44 8.4-32.4L3-32.4L1.4-41L-1.4-32.4Z", stone, 0.55);
    form(g, "M-5-57.6C-11-50-12.4-42-10.4-33.6L-5.4-34C-6.6-44-5-52-2.6-57.8Z", stone, 0.45);
    draw(g, "M4-56L12-60L19-65.4", 5);
    draw(g, "M4-56L12-60L19-65.4", 4.2, stone);
    draw(g, "M18.6-65.2L22-68", 1.8, stone);
    disc(g, 1, -63.6, 4.5, stone, 0.5, 5.2);
    form(g, "M4.8-65L7-63L5-62.4Z", stone, 0);
    at(g, 0.4, -67.6, 1, () => {
      form(g, "M-4.8 1L.4-12.4L5.2 0Z", c(ink.rose, 0.98, 0.8), 0.5);
      draw(g, "M-3.2-3L3.6-3.6M-1.6-7L2.2-7.4", 1.1, c(ink.cream, 1, 0.86));
      disc(g, 0.4, -12.8, 1.7, c(ink.gold, 1, 0.95), 0.4);
    }, -0.16 + knock * 0.3);
    // Somebody also hung a streamer on them.
    draw(g, "M-6.4-53C1-47 8-49 7-43.6C5-39.6-6-42-7.6-36.4", 1.6, c(ink.gold, 0.98, 0.86));
  });
  const lampPost = (g: Pen, x: number, on: number) => {
    const y = GROUND + 1;
    if (!light && on > 0) (pool(g, x, y, 30, ink.lamp, 0.4 * on, 3.6), glow(g, x, y - 38, 24, ink.lamp, 0.44 * on));
    draw(g, `M${x} ${y}l0-32M${x - 3.6} ${y}l7.2 0M${x - 3} ${y - 27}l6 0`, 1.6, shine(pick([84, 86, 138], [30, 28, 66]), 1));
    form(g, `M${x - 3.2} ${y - 32}L${x + 3.2} ${y - 32}L${x + 4.6} ${y - 41}L${x - 4.6} ${y - 41}Z`, light ? "rgb(238,234,244)" : `rgb(${mix([84, 66, 118], [255, 220, 150], on).map(Math.round)})`, 0.6);
    form(g, `M${x - 6} ${y - 41}L${x} ${y - 46}L${x + 6} ${y - 41}Z`, shine(pick([84, 86, 138], [30, 28, 66]), 1), 0.4);
    if (!on || light) draw(g, x < SUN.x ? `M${x + 4.4} ${y - 40}l-1.3 7.6M${x + 0.8} ${y - 31}l0 29` : `M${x - 4.4} ${y - 40}l1.3 7.6M${x - 0.8} ${y - 31}l0 29`, 0.6, shine(GOLD, 0.8));
  };
  const heapAt = (g: Pen, x: number, k: number) => {
    if (k < 0.03) return;
    const [w, h] = [5 + 21 * k ** 0.6, 2 + 15 * k ** 0.7];
    form(g, `M${x - w} ${GROUND + 2}C${x - w * 0.6} ${GROUND + 1} ${x - w * 0.4} ${GROUND - h} ${x} ${GROUND - h}C${x + w * 0.4} ${GROUND - h} ${x + w * 0.6} ${GROUND + 1} ${x + w} ${GROUND + 2}Z`, c(mix(ink.rose, ink.plum, 0.5), 0.8, 0.56), 0.4);
    const q = seeded(5);
    for (let i = 0; i < 20 + 130 * k; i++) {
      const u = q() * 2 - 1;
      const up = q();
      const top = h * Math.exp(-u * u * 4);
      // The pieces on the side of the sun are the bright ones.
      disc(g, x + u * w, GROUND + 1.6 - up * top, 1.4, c(mix(PAPER[Math.floor(q() * 6)], u > 0 ? [255, 236, 200] : DARK, u > 0 ? u * 0.4 * up : -u * 0.36), 0.98, 0.92), 0, 0.78, q() * 2);
    }
  };
  /** The small car with the round brush. */
  const car = (g: Pen, x: number, brush: number, blinks: number) => at(g, x, GROUND - 1, 1, () => {
    g.scale(-1, 1);
    form(g, "M-22-5L-22-20L-6-22L0-32L14-32L17-15L19-5Z", c(vest, 0.96, 0.66), 0.55);
    form(g, "M1.6-30L12.6-30L14.4-18L-4-18Z", light ? "rgb(206,220,240)" : "rgb(70,58,110)", 0.45);
    box(g, -21.4, -12, 39, 2.4, c(ink.cream, 0.98, 0.76));
    if (!light) glow(g, 6, -35, 11, [255, 170, 70], 0.3 + 0.3 * blinks);
    plate(g, 3.4, -35, 5, 3, 0.8, light ? "rgb(240,150,50)" : "rgb(255,196,110)", 0.35);
    for (const v of [-14, 9]) (disc(g, v, -3.6, 4.4, c(ink.black, 0.95, 0.95), 0.4), disc(g, v, -3.6, 1.7, c(ink.stone, 0.95, 0.7), 0));
    at(g, 23, -3.8, 1, () => {
      disc(g, 0, 0, 5, c(ink.iron, 0.9, 0.6), 0.4);
      for (let i = 0; i < 10; i++) draw(g, `M0 0L${(Math.cos((i / 10) * TAU) * 5.4).toFixed(2)} ${(Math.sin((i / 10) * TAU) * 5.4).toFixed(2)}`, 0.7, c(ink.cream, 0.95, 0.7));
    }, brush);
    somebody(g, 3, -15, 19, { ...sweeper, hair: [176, 178, 188] }, { sits: true, up: true, near: 1.05, far: 0.9 });
    draw(g, "M8.6-23l2.6 4", 0.9, c(ink.black, 1, 0.9));
  });
  const bench = (g: Pen) => {
    const iron = shine(pick([84, 86, 138], [30, 28, 66]), 1);
    draw(g, `M${BENCH - 13} ${GROUND + 1}l0-9M${BENCH + 13} ${GROUND + 1}l0-9M${BENCH - 14} ${GROUND - 8}l-2-13M${BENCH + 14} ${GROUND - 8}l2-13`, 1.5, iron);
    for (const v of [12, 16.4]) plate(g, BENCH - 17, GROUND - v - 3, 34, 2.8, 0.5, wood(0.9), 0.4);
    plate(g, BENCH - 16, GROUND - 9.4, 32, 2.6, 0.5, wood(0.96), 0.4);
  };

  return {
    beside: {
      view: (g, from) => {
        dawn(g, from);
        town(g, from);
        square(g, from);
        bakery(g);
        if (from < -110) strewn(g, from, -110, () => GROUND + 1, 26, 6);
        // The cafe has its chairs on the tables.
        for (const x of [196, 215]) {
          pool(g, x + 6, GROUND + 1, 13, DARK, pick(0.4, 0.5), 2);
          plate(g, x - 7, GROUND - 13, 14, 2, 0.5, wood(0.9), 0.4);
          draw(g, `M${x} ${GROUND - 11}l0 11M${x - 4} ${GROUND + 1}l8 0`, 1.3, shine(pick([84, 86, 138], [30, 28, 66]), 1));
          draw(g, `M${x - 5} ${GROUND - 15}l10 0M${x - 4} ${GROUND - 15}l-2-9M${x + 4} ${GROUND - 15}l2-9M${x - 3} ${GROUND - 15}l0-7M${x + 3} ${GROUND - 15}l0-7`, 1.2, wood(1));
        }
        // Further on nobody has swept yet.
        for (const x of [-250, -430, -640]) if (x > from) lampPost(g, x, 0.7);
      },
      moves: (g, t, from) => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        /** The sun is there from the leap on, until a cloud comes that nobody has asked for. */
        const sun = smooth((t - DAY.sun) / 3.4) * (1 - smooth((t - DAY.cloud) / 6));

        // ── The first light of the year ──
        const [sx, sy] = [SUN.x, SUN.y + 9 * (1 - smooth((t - DAY.sun) / 5) + smooth((t - 36) / 10))];
        g.save();
        // It is behind the roofs, and only what is over them is seen.
        for (const edge of [houses.filter(({ x }) => x > -124).flatMap(edgeOf), farRoofs.filter(({ x }) => x > -124).flatMap(({ x, w, h }) => [[x, 6 - h], [x + w / 2, -h], [x + w, 6 - h]])]) {
          g.beginPath();
          g.moveTo(-124, -126);
          for (const [px, py] of edge) g.lineTo(px, py);
          g.lineTo(RIGHT, -126);
          g.clip();
        }
        if (sun > 0.01) {
          glow(g, sx, sy, 74, pick([255, 240, 200], [255, 206, 128]), 0.8 * sun);
          disc(g, sx, sy, SUN.r, light ? "rgb(255,252,236)" : "rgb(255,240,204)", 0);
          // Rays that turn so slowly that one has to look twice.
          for (let i = 0; i < 9; i++) {
            const a = Math.PI + (i / 9) * Math.PI + 0.17 + beat(1, i) * 0.05;
            const [far, w] = [50 + 16 * ((i * 5) % 3), 0.05 + 0.03 * (i % 2)];
            const G = g.createRadialGradient(sx, sy, 8, sx, sy, far);
            G.addColorStop(0, shine([255, 232, 184], 0.2 * sun));
            G.addColorStop(1, shine([255, 236, 190], 0));
            form(g, `M${sx} ${sy}L${(sx + Math.cos(a - w) * far).toFixed(1)} ${(sy + Math.sin(a - w) * far).toFixed(1)}L${(sx + Math.cos(a + w) * far).toFixed(1)} ${(sy + Math.sin(a + w) * far).toFixed(1)}Z`, G, 0);
          }
        }
        const cloud = SUN.x + 150 - 150 * smooth((t - DAY.cloud + 5) / 11) - 130 * smooth((t - 44) / 15);
        if (t > DAY.cloud - 5 && t < 59.5) {
          // It melts in the warm air until nothing of it is left.
          at(g, cloud, -38, 1 - smooth((t - 50) / 8.5), () => {
            const puffs = [[-44, -9, 7], [-32, -13, 8], [-20, -17, 9], [-6, -19, 10], [9, -17, 9], [22, -13, 8], [35, -10, 7], [46, -7, 5]] as const;
            for (const [v, y, r] of puffs) disc(g, v, y + 0.9, r + 0.9, shine(pick([255, 246, 230], [255, 190, 136]), 1), 0);
            const G = g.createLinearGradient(0, -28, 0, -2);
            G.addColorStop(0, `rgb(${pick([226, 214, 234], [164, 92, 126])})`);
            G.addColorStop(1, `rgb(${pick([244, 220, 216], [216, 124, 116])})`);
            for (const [v, y, r] of puffs) disc(g, v, y, r, G, 0);
            form(g, "M-50-9L-32-18L24-18L50-8L50 8L-50 8Z", G, 0);
          });
        }
        g.restore();
        if (sun > 0.01) {
          // Now the light is on the stones, and everything has a shadow as long as itself, twice.
          pool(g, SUN.x, GROUND, 130, [255, 214, 150], pick(0.5, 0.42) * sun, 7);
          g.save();
          g.beginPath();
          g.rect(-124, -126, RIGHT + 124, 126);
          g.rect(BAKERY.x - 3, GROUND - BAKERY.h - 8, BAKERY.w + 6, BAKERY.h + 9);
          g.clip("evenodd");
          for (const { x, w, h, steep, i } of houses) if (Math.abs(x - SUN.x) < 150) draw(g, i % 3 ? `M${x} ${-h}L${x + w / 2} ${-h - steep}L${x + w} ${-h}` : `M${x} ${-h}L${x + 6} ${-h - steep}L${x + w - 6} ${-h - steep}L${x + w} ${-h}`, 1.1, shine([255, 232, 180], 0.9 * sun * (1 - Math.abs(x - SUN.x) / 170)));
          g.restore();
        }
        const long = pick(0.3, 0.34) + pick(0.3, 0.4) * sun;
        steam(g, BAKERY.x + 10.5, GROUND - BAKERY.h - 16, 22, t, 9, 1, pick(0.5, 0.3));

        // ── The door of the day ──
        const opens = smooth((t - DAY.door) / 0.8) * (1 - smooth((t - DAY.shuts) / 1.2));
        const { x: dx, w: dw, h: dh } = DOOR;
        const hole = `M${dx} ${GROUND + 1}v${-dh}h${dw}v${dh}Z`;
        /** Who goes in or out is seen in the door only, for as long as they are on its other side. */
        const doorway = (hidden: boolean, paint: () => void) => (hidden ? inside(g, hole, paint) : paint());
        const warmth = g.createLinearGradient(0, GROUND + 1 - dh, 0, GROUND + 1);
        for (const [share, tint] of [[0, pick<Rgb>([250, 232, 204], [255, 212, 138])], [1, pick<Rgb>([238, 206, 184], [216, 132, 88])]] as const) warmth.addColorStop(share, `rgb(${mix(DARK, tint, opens * pick(1, 0.92)).map(Math.round)})`);
        box(g, dx, GROUND + 1 - dh, dw, dh, warmth);
        if (!light && opens > 0) (glow(g, dx + dw / 2, GROUND - 16, 24, ink.lamp, 0.34 * opens), pool(g, dx + dw / 2, GROUND + 2, 24, ink.lamp, 0.5 * opens, 3));

        // ── Whoever looks whether everything is still there ──
        const stop = Math.max(1, ROUND.findIndex(([when]) => when > t));
        const [[a, x1], [b, x2]] = [ROUND[stop - 1], ROUND[stop]];
        const u0 = (t - a) / (b - a);
        const kx = x1 + (x2 - x1) * (u0 * 0.7 + smooth(u0) * 0.3);
        const still = x1 === x2;
        const knock = t - DAY.knocks;
        const knocks = knock > 0 && knock < 2.24 ? Math.max(0, Math.sin(knock * 7)) : 0;
        const wobble = knock > 0.2 ? Math.exp((0.2 - knock) * 0.9) * Math.sin((knock - 0.2) * 9) * (1 - smooth((knock - 5.6) / 2)) : 0;
        LAMPS.forEach((x, i) => {
          const on = i ? 0 : t < 30 ? 1 - smooth((t - TRIED.off + 0.2) / 0.2) : smooth((t - TRIED.on) / 0.2);
          shadow(g, x, 3.4, 40, long);
          lampPost(g, x, on);
        });
        shadow(g, STATUE, 26, 34, long * 1.1);
        bySun(g, STATUE, [STATUE - 18, -92, 44, 94], sun, (p) => statue(p, STATUE, wobble));
        if (knocks > 0.6) for (const v of [0, 1]) draw(g, `M${STATUE + 14 + v * 2.4} ${GROUND - 20 - v}q2 3 0 ${6 + v * 2}`, 0.8, shine(pick(ink.plum, ink.lamp), 0.8 - v * 0.3));

        // ── From two sides ──
        const push = (t - DAY.sweeps) / (DAY.together - DAY.sweeps);
        const strokes = 13;
        const v = Math.min(1, Math.max(0, push)) * strokes;
        const swept = push < 0 ? 0 : (Math.floor(v) + smooth((v % 1) / 0.55)) / strokes;
        const broom = -96 + (HEAP - 13 + 96) * Math.min(1, swept);
        const drives = smooth((t - DAY.sweeps - 1) / 18);
        const brush = 250 + (HEAP + 13 - 250) * drives;
        const flown = t - DAY.jumps;
        const lies = flown > 0 && t < DAY.sweeps;

        // Paper that lies, and paper that flies: with the sun behind it, every piece is a small lamp.
        for (const { x, y, late, high, tint, turn } of PIECES) {
          if (flown < 0 || (!lies && (x < broom + 4 || x > brush - 4))) continue;
          const u = Math.min(1, flown / (4.6 + late * 6));
          if (u >= 1) {
            disc(g, x, y, 1.3, c(tint, 0.98, 0.8), 0, 0.55, turn * 3);
            continue;
          }
          const out = 1 - (1 - u) ** 2.6;
          const fx = HEAP + (x - HEAP) * out + Math.sin(u * 16 + turn * TAU) * 12 * u * (1 - u);
          const rise = Math.min(1, u * 4);
          const fy = GROUND - 4 - high * (rise < 1 ? 1 - (1 - rise) ** 2 : 1 - ((u - 0.25) / 0.75) ** 1.25) + (y - GROUND + 4) * u;
          const flat = Math.abs(Math.cos(u * 40 + turn * TAU));
          disc(g, fx, fy, 1.7, shine(mix(tint, [255, 240, 200], sun * 0.4 * flat), 0.98), 0, Math.max(0.3, 1.6 * flat), turn * 3 + u * 6);
        }
        const rest = 0.34 * (1 - smooth((flown - 1) / 9));
        const shape = flown < 0 || push >= 1 ? 1 : lies ? rest : 0;
        if (push >= 0 && push < 1) (heapAt(g, broom + 9, 0.5 * Math.min(1, swept)), drives < 1 ? heapAt(g, brush - 8, 0.4 * drives) : heapAt(g, HEAP, 0.5));
        else if (shape > 0) (shadow(g, HEAP, 38 * shape, 16 * shape, long), heapAt(g, HEAP, shape));

        // The car goes behind the bench, and quietly, because somebody is asleep there. It turns round as soon as the heap is whole.
        const cx = brush + 23 + 160 * smooth((t - DAY.together + 1.5) / 5);
        if (t > DAY.sweeps && cx < 258) (shadow(g, cx, 40, 20, long * 0.8), bySun(g, cx, [cx - 32, -58, 60, 64], sun, (p) => car(p, cx, -t * 7, beat(90))));

        // ── The guest who is still there ──
        const wakes = smooth((flown - 0.5) / 0.5) * (1 - smooth((t - 19) / 2));
        shadow(g, BENCH, 34, 14, long * 0.8);
        bySun(g, BENCH - 40, [BENCH - 24, -48, 48, 52], sun, (p) => {
          bench(p);
          somebody(p, BENCH, GROUND - 1 - wakes * Math.max(0, beat(70)) * 0.8, -26, guests[4], { sits: true, lean: 0.05 * (1 - wakes), near: 0.4 + wakes * (1.4 + 0.2 * beat(70)), far: 0.3 + wakes * (1.4 - 0.2 * beat(70)) });
          // At a quarter to seven somebody has put a blanket over them, and nobody knows who.
          // By the morning it has slipped down again.
          const warm = t < DAY.slips ? smooth((t - DAY.covers - 0.5) / 1.1) : 1 - Math.min(1, (t - DAY.slips) / 0.9) ** 2;
          const lift = 7 * Math.sin(Math.PI * smooth((t - DAY.covers - 0.5) / 1.1));
          const [q1, q2, q3, q4, q5, q6, q7, q8, q9] = ([[-17, 1.2, -9, -12], [-16, -4, -8.6, -15], [-10, -7.4, -6, -16.8], [-6.4, -4, -2, -16.8], [-4, -6.4, 2, -16.8], [2, -5.4, 5, -15], [4, 0.6, 5, -12], [6, 1.6, 5.6, -2], [-18, 1.6, -9.6, -3]] as const).map(([ox, oy, nx, ny]) => [BENCH + ox + (nx - ox) * warm, GROUND + oy + (ny - oy) * warm - lift].map((n) => n.toFixed(1)).join(" "));
          const blanket = `M${q1}C${q2} ${q3} ${q4}C${q5} ${q6} ${q7}L${q8}L${q9}Z`;
          form(p, blanket, c(ink.rose, 0.95, 0.74), 0);
          // It has checks, as such blankets have, and they go every way when it lies in a heap.
          inside(p, blanket, () => at(p, BENCH - 2, GROUND - 7 * warm - lift, 1, () => {
            for (let i = -4; i <= 4; i++) {
              const slant = (1 - warm) * i * 0.9;
              draw(p, `M${i * 4.4 + slant}-16L${i * 4.4 - slant} 14`, 2, shine(ink.cream, 0.52));
              draw(p, `M-22 ${i * 4.4 + slant}L22 ${i * 4.4 - slant * 0.6}`, 2, shine(ink.cream, 0.52));
            }
          }, 0.5 * (1 - warm)));
          draw(p, blanket, 0.5);
          const [ends, begins] = [q8, q9].map((q) => q.split(" ").map(Number));
          for (let i = 0; i <= 10; i++) draw(p, `M${(begins[0] + ((ends[0] - begins[0]) * i) / 10).toFixed(1)} ${(begins[1] + ((ends[1] - begins[1]) * i) / 10).toFixed(1)}l${i % 2 ? 0.3 : -0.3} 1.4`, 0.6, c(ink.cream, 0.98, 0.7));
          plate(p, BENCH + 9, GROUND - 13.4, 3.4, 4, 0.5, c(ink.cream, 0.98, 0.8), 0.35);
        });
        steam(g, BENCH + 10.8, GROUND - 14, 11, t, 12, 0.5, pick(0.6, 0.44));
        if (wakes < 0.2) for (let i = 0; i < 3; i++) {
          const u = ((t / 60) * 15 + i / 3) % 1;
          g.globalAlpha = Math.sin(u * Math.PI) * (1 - wakes * 5);
          words(g, "z", BENCH - 6 - u * 9 + Math.sin(u * 7) * 2, GROUND - 30 - u * 16, 4 + u * 4, light ? c(ink.plum, 0.95) : "rgb(255,232,214)");
          g.globalAlpha = 1;
        }

        const pulls = smooth((t - TRIED.on + 0.9) / 0.6);
        const taps = KNOCKS.reduce((sum, when) => sum + (t > when && t < when + 1.35 ? Math.max(0, Math.sin((t - when) * 7)) : 0), 0);
        const atPost = KNOCKS.some((when) => t > when - 0.3 && t < when + 1.5);
        const startled = flown > 0 && t < 21;
        const face = t < 21 || (t > 22 && t < 38.6) ? 1 : -1;
        const bends = smooth((t - DAY.covers + 0.5) / 0.5) * (1 - smooth((t - DAY.covers - 0.5) / 0.9));
        const covering = t > DAY.covers - 0.7 && t < 42.4;
        const pose = { near: t < 1.6 ? 1.8 * (1 - smooth((t - 0.9) / 0.7)) + 0.9 * smooth((t - 0.9) / 0.7) : pulls > 0 ? 0.9 + 0.9 * pulls : atPost ? 1 + taps * 0.3 : knock > 0 && knock < 2.24 ? 1 + knocks * 0.3 : startled ? 1.2 + 0.5 * smooth((t - 11) / 1) + 0.16 * beat(60) * smooth((t - 11) / 1) : covering ? 1.3 - 0.7 * bends : 0.9, far: startled ? 1.4 : covering ? 1.2 - 0.7 * bends : 0.8, step: still ? 0.12 : Math.abs(beat(62)) * 0.8, lean: 0.16 * bends };
        shadow(g, kx, 9, 24, long);
        bySun(g, kx, [kx - 20, -46, 40, 50], sun, (p) => {
          somebody(p, kx, GROUND + 1, face * 27, keeper, pose);
          if (startled || covering) return;
          // It is all in the little book, and has a tick.
          const [hx, hy] = handOf(face * 27, pose.far);
          plate(p, kx + hx - 2, GROUND - 4.4 + hy, 6, 7.6, 0.5, c(ink.cream, 1, 0.9), 0.4);
          const ticks = t < 30 || t > TRIED.on + 0.4 ? 3 : t > DAY.knocks + 2 ? 2 : t > KNOCKS[0] + 1.6 ? 1 : 0;
          for (let i = 0; i < ticks; i++) draw(p, `M${kx + hx - 1} ${GROUND - 2.4 + hy + i * 2}l.8.9l1.6-2`, 0.6, light ? "rgb(50,140,96)" : "rgb(30,130,84)");
        });

        // ── Those who sweep ──
        const joins = smooth((t - DAY.joins) / 0.5) * (1 - smooth((t - DAY.rests) / 1));
        const goesBack = smooth((t - 25) / 9);
        const sweeping = push >= 0 && push < 1;
        const sx1 = t < DAY.sweeps ? HEAP - 24 + (-107 - HEAP + 24) * goesBack : broom - 11;
        const stroke = sweeping ? smooth((v % 1) / 0.55) - smooth(((v % 1) - 0.55) / 0.45) : 0;
        const way = t > 25 && t < 34.6 ? -1 : 1;
        const aghast = flown > 0 && t < DAY.joins;
        shadow(g, sx1, 9, 24, long);
        bySun(g, sx1, [sx1 - 24, -48, 52, 52], sun, (p) => {
          somebody(p, sx1, GROUND + 1 - joins * Math.max(0, beat(66)) * 2.4, way * 27, sweeper, { near: sweeping ? 0.7 + stroke * 0.4 : joins > 0 ? 0.8 + joins * (0.9 + 0.3 * beat(66)) : aghast ? 1.2 : 0.8, far: sweeping ? 0.6 + stroke * 0.3 : joins > 0 ? 0.6 + joins * (1.1 - 0.3 * beat(66)) : aghast ? 1.8 : 0.6, lean: sweeping ? 0.03 + stroke * 0.02 : 0, step: goesBack > 0.01 && goesBack < 0.99 ? Math.abs(beat(66)) * 0.8 : sweeping ? 0.15 + stroke * 0.5 : 0.12 });
          if (joins < 0.02) {
            const [bx, by] = sweeping ? [broom + 2 + stroke * 1.6, GROUND + 1] : [sx1 + way * 11, GROUND + 1];
            draw(p, `M${sx1 + way * (sweeping ? 3 : 7)} ${GROUND - 21}L${bx} ${by - 4}`, 1.3, wood(1.2));
            form(p, `M${bx - 2} ${by - 5}L${bx + 2} ${by - 5}L${bx + 4.4} ${by + 0.6}L${bx - 3.4} ${by + 0.6}Z`, c(ink.gold, 0.95, 0.7), 0.45);
          }
        });
        if (joins >= 0.02) draw(g, `M${HEAP - 48} ${GROUND + 1.6}l26-.6`, 1.3, wood(1.2));

        // ── And the first one up ──
        const runs = (t - DAY.runs) / (DAY.jumps - 0.9 - DAY.runs);
        const leap = (t - DAY.jumps + 0.9) / 0.9;
        const back = smooth((t - DAY.home) / 5.6);
        const out = smooth((t - 0.6) / 0.8) - smooth((t - 28.6) / 1);
        if (out > 0) doorway(out < 0.98, () => {
          // A look to the left, a look to the right, and off.
          const run = Math.max(0, runs) ** 1.3;
          const x0 = dx + 9 + smooth((t - 1) / 0.9) * 8;
          const x = (leap < 0 ? x0 + (HEAP - 28 - x0) * Math.min(1, run) : leap < 1 ? HEAP - 28 + 28 * leap : HEAP + (dx + 9 - HEAP) * back) - 18 * (1 - out);
          const landed = leap >= 1 && back <= 0;
          const wild = landed ? beat(80) * (1 - smooth((t - 20) / 2)) : 0;
          const y = GROUND + 1 - (leap > 0 && leap < 1 ? 22 * 4 * leap * (1 - leap) * 0.86 + 4 * leap : landed ? Math.max(0, wild) * 3 - 1 : 0);
          const looksBack = t > 1.2 && t < 1.7;
          if (landed || leap < 0 || back > 0) shadow(g, x, 7, 17, long * out);
          bySun(g, x, [x - 18, y - 36, 36, 40], sun, (p) => somebody(p, x, y, back > 0 || looksBack ? -20 : 20, early, { near: leap > 0 ? (back > 0 ? 0.4 : 1.9 + 0.3 * wild) : 0.4 + 0.5 * smooth(run * 4), far: leap > 0 ? (back > 0 ? 0.3 : 1.9 - 0.3 * wild) : 0.3, step: leap > 0 && leap < 1 ? 0.9 : (run > 0.01 && leap < 0) || (back > 0 && back < 0.99) ? Math.abs(beat(104)) * 0.95 : 0.12, up: true }));
          if (landed) heapAt(g, HEAP, shape * 0.8);
        });
        // The door itself is in front of whoever has just gone in.
        plate(g, dx, GROUND + 1 - dh, Math.max(2.4, dw * (1 - opens * 0.86)), dh, 0.4, c(ink.mint, 0.9, 0.44), 0.5);
        if (opens < 0.4) disc(g, dx + dw * (1 - opens) - 3, GROUND - 14, 0.9, c(ink.gold, 0.95, 0.7), 0.2);
        draw(g, `M${dx - 1} ${GROUND + 1}v${-dh - 1}h${dw + 2}v${dh + 1}`, 1.8, c(ink.cream, 0.98, 0.5));
        // Another one begins at the far end, and is at the far end still when all of it is done.
        if (from < -180) {
          const [wx, to] = [-190 + beat(3) * 16, beat(3, TAU / 4) > 0 ? 1 : -1];
          const pushes = 0.5 + 0.5 * beat(48);
          const bx = wx + to * (11 + pushes * 4);
          somebody(g, wx, GROUND + 1, to * 26, { ...sweeper, hat: "bobble" }, { near: 0.7 + pushes * 0.4, far: 0.6 + pushes * 0.3, lean: 0.03, step: 0.15 + pushes * 0.35 });
          draw(g, `M${wx + to * 3} ${GROUND - 20}L${bx} ${GROUND - 3}`, 1.3, wood(1.2));
          form(g, `M${bx - 2} ${GROUND - 4}h4L${bx + 3.8} ${GROUND + 1.6}h-7.6Z`, c(ink.gold, 0.95, 0.7), 0.45);
        }
      },
    },
  };
};
