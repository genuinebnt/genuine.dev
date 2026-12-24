import { TAU, haze, seeded, smooth, type Pen } from "../look";
import { nightStars, THIN, isCorner, type Place, type Stand, type WorldTools } from "../worldTools";
import type { OvergrownCity } from "./city";
import { POUR, type OvergrownGarden } from "./garden";
import type { OvergrownPlants } from "./plants";

/** Seconds of one round of what moves beside a title. */
const PERIOD = 60;
/** The birds over the valley: how fast they go, and where they are out of sight. It is well before whatever stands at the row's right end. */
const FLOCK = { speed: 21, gone: 150 };
/** Leaves on their way down from the trees on the bridge: where each lets go, and when, as a share of `LEAF_FALLS` seconds. */
const LEAVES = [[-66, -86, 0.1], [126, -96, 0.45], [-48, -80, 0.72]] as const;
const LEAF_FALLS = 20;

/** The same city further along: beside the titles, under the facts of ⌘K, and where a page comes to nothing. */
export function overgrownPlaces(plants: OvergrownPlants, garden: OvergrownGarden, city: OvergrownCity): Pick<WorldTools, "land" | "onward" | "shelf" | "library" | "calendar" | "lost"> {
  const { look, ink, pens, c, stem, leaf, tuft, flower, fern, umbel, ivy, trail, tree, seedling, bird, farBird, fireflies, lit } = plants;
  const { robot, cabbage, tomato, sunflower, bed, slat, barrow, bench, inkOnPaper, paper } = garden;
  const { streetSign, shelter, rack, bookBox, streetClock, deer, fox, hedgehog, mushrooms } = city;
  const { light, tone } = look;
  const { form, plate, at, label } = pens;
  const clear = (colour: string) => colour.replace("rgb(", "rgba(").replace(")", ",0)");
  /** A colour that is gone at both ends of a stretch. */
  const thin = (g: Pen, x: number, w: number, colour: string, end = Math.min(THIN * 1.2, w * 0.3)) => {
    const G = g.createLinearGradient(x, 0, x + w, 0);
    for (const [u, tint] of [[0, clear(colour)], [end / w, colour], [1 - end / w, colour], [1, clear(colour)]] as const) G.addColorStop(u, tint);
    return G;
  };
  /** How much of something there is that stands at `at1` on such a stretch. */
  const thereAt = (x: number, w: number, at1: number) => smooth((at1 - x - 8) / THIN) * smooth((x + w - at1 - 8) / THIN);
  const paleTints = [c(ink.deep, 0.42, 0.28), c(ink.deep, 0.5, 0.32), c(ink.leaf, 0.46, 0.32), c(ink.fresh, 0.5, 0.36)] as const;

  // ── The land ──
  /** Grown-over rubble with grass on it: how high it is at x. */
  const rise = (x: number) => -7 - 2.8 * Math.sin(x * 0.011 + 2) - 1.8 * Math.sin(x * 0.029);
  const meadow = (g: Pen, x: number, w: number, y: number, size: number) => {
    g.fillStyle = thin(g, x, w, c(ink.moss, 0.34, 0.22));
    g.beginPath();
    g.moveTo(x, y + 1);
    for (let u = x; u <= x + w; u += 6) g.lineTo(u, y + rise(u) * size);
    g.lineTo(x + w, y + 1);
    g.fill();
    const q = seeded(52);
    for (let i = 0; i < w / 6; i++) {
      const u = x + 16 + q() * (w - 32);
      g.globalAlpha = thereAt(x, w, u);
      tuft(g, u, y + Math.min(0.5, rise(u) * size + 1 + q() * 7), (2.4 + q() * 3) * Math.max(0.7, size), 5, q, 0.5);
    }
    g.globalAlpha = 1;
  };
  /** Two towers nobody has been up in for a long time, pale with distance, and the trees between them. */
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    const s = high / 34;
    if (light) haze(g, x + w / 2, y - 4, w * 0.33, high * 0.7, 0, tone(0.3, ink.haze), 0.4);
    else haze(g, x + w / 2, y - 4, w * 0.33, high * 1.1, 0, tone(0.34, [80, 130, 156]), 0.7);
    for (const [u, tall, wide] of [[0.3, 58, 13], [0.36, 34, 16], [0.71, 44, 14]]) {
      const tx = x + w * u;
      g.globalAlpha = thereAt(x, w, tx);
      at(g, tx, y - 4 * s, s, () => {
        form(g, `M${-wide / 2} 0L${-wide / 2} ${-tall}L${-wide * 0.1} ${-tall - 4}L0 ${-tall + 2}L${wide * 0.3} ${-tall + 1}L${wide * 0.34} ${-tall * 0.8}L${wide / 2} ${-tall * 0.78}L${wide / 2} 0Z`, c(ink.far, 0.26, 0.26), 0);
        for (let v = 5; v < tall - 4; v += 4) stem(g, c(ink.far, 0.38, 0.34), 0.4, -wide / 2, -v, wide * 0.3, -v);
        ivy(g, -wide / 2, 0, wide * 0.6, tall * 0.8, 5, 1.7, tall, { k: 0.36, tints: paleTints });
      }, 0.03);
    }
    const q = seeded(Math.round(w));
    for (const u of [0.18, 0.24, 0.44, 0.57, 0.62, 0.8]) {
      const tx = x + w * (u + q() * 0.02);
      g.globalAlpha = thereAt(x, w, tx);
      tree(g, tx, y - 4 * s, (16 + q() * 16) * s, 3 + Math.round(u * 50), { k: 0.46, size: 1.8 * s + 0.4, many: 6, levels: 3, tints: paleTints });
    }
    g.globalAlpha = 1;
    meadow(g, x, w, y, 0.6 * s + 0.2);
  };

  // ── The motorway bridge ──
  /** It gets smaller all the way to the left: how high its road is over the ground at x. */
  const roadway = (x: number) => -30 - 62 * smooth((x + 900) / 1250) ** 1.5;
  const near = (x: number) => -roadway(x) / 90;
  /** Here it broke, long ago. */
  const GAP = [-352, -304] as const;
  const viaduct = (g: Pen, x: number, w: number) => {
    const [pale, shade, rim] = [c(ink.far, 0.27, 0.27), c(ink.far, 0.36, 0.2), c(ink.far, 0.46, 0.42)];
    const q = seeded(6);
    const seen = (u: number) => thereAt(x, w, u);
    for (const u of [-1010, -930, -838, -742, -668, -590, -506, -414, -252, -128, 14, 176]) {
      if (u < x + 20) continue;
      const s = near(u);
      const top = roadway(u) + 5.4 * s;
      g.globalAlpha = seen(u);
      form(g, `M${u - 11 * s} ${top}L${u + 11 * s} ${top}L${u + 5 * s} ${top + 7 * s}L${u + 5.4 * s} -5L${u - 5.4 * s} -5L${u - 5 * s} ${top + 7 * s}Z`, pale, 0);
      form(g, `M${u + 1.4 * s} ${top}L${u + 11 * s} ${top}L${u + 5 * s} ${top + 7 * s}L${u + 5.4 * s} -5L${u + 1.4 * s} -5Z`, shade, 0);
      ivy(g, u - 7 * s, -5, 14 * s, -top - 5, 7, 1.7 * s + 0.4, 90 + Math.abs(u), { k: 0.34, rise: (v) => 0.4 + v * 0.6, tints: paleTints });
    }
    g.globalAlpha = 1;
    const deck = (from: number, to: number) => {
      const [upper, lower]: [number[], number[]] = [[], []];
      for (let u = from; ; u = Math.min(to, u + 12)) {
        upper.push(u, roadway(u) - 3.4 * near(u));
        lower.unshift(u, roadway(u) + 5.4 * near(u));
        if (u === to) break;
      }
      g.beginPath();
      for (let i = 0; i < upper.length; i += 2) g.lineTo(upper[i], upper[i + 1]);
      for (let i = 0; i < lower.length; i += 2) g.lineTo(lower[i], lower[i + 1]);
      g.fillStyle = thin(g, x, w, pale, THIN);
      g.fill();
      g.strokeStyle = thin(g, x, w, rim, THIN);
      g.lineWidth = 0.6;
      for (const side of [upper, lower]) {
        g.beginPath();
        for (let i = 0; i < side.length; i += 2) g.lineTo(side[i], side[i + 1]);
        g.stroke();
      }
    };
    const end = x + w;
    if (x < GAP[0] - THIN) {
      deck(x, GAP[0]);
      deck(GAP[1], end);
      for (const [u, way] of [[GAP[0], 1], [GAP[1], -1]]) {
        for (const [dy, l, drop] of [[-2, 6, 2.4], [0, 8, 1], [2, 5, 3], [3.4, 7, 4]]) stem(g, rim, 0.5, u, roadway(u) + dy, u + way * l * 0.6, roadway(u) + dy + drop * 0.3, u + way * l, roadway(u) + dy + drop);
        for (let i = 0; i < 5; i++) trail(g, u - way * (1 + i * 3.4), roadway(u) + 2, 8 + q() * 17, 2, q, 0.42);
      }
    } else deck(x, end);
    for (let u = x + 20; u < end - 8; u += 7 + q() * 24) {
      if (u > GAP[0] - 6 && u < GAP[1] + 6) continue;
      const s = near(u);
      g.globalAlpha = seen(u);
      if (q() < 0.6) trail(g, u, roadway(u) - 2 * s, (6 + q() * 20) * s, 1.9 * s, q, 0.42);
      else tuft(g, u, roadway(u) - 3 * s, 6 * s, 7, q, 0.42, 4 * s);
    }
    for (const [u, h, seed] of [[-268, 21, 5], [-60, 24, 18], [132, 20, 9], [-452, 15, 12], [-640, 10, 6]]) if (u > x + 30) {
      g.globalAlpha = seen(u);
      tree(g, u, roadway(u) - 2 * near(u), h, seed, { k: 0.42, size: 1.7 * near(u) + 0.3, many: 7, levels: 3, tints: paleTints });
    }
    g.globalAlpha = 1;
  };
  const onward: WorldTools["onward"] = (g, x, w) => {
    // The air ends where the ground does, and before both ends of the picture.
    g.save();
    g.beginPath();
    g.rect(x, -90, w, 91);
    g.clip();
    if (light) haze(g, x + w / 2, -16, w * 0.33, 46, 0, tone(0.34, ink.haze), 0.6);
    else haze(g, x + w / 2, -18, w * 0.33, 56, 0, tone(0.36, [80, 130, 156]), 0.85);
    g.restore();
    if (!light) nightStars(g, x, w);
    viaduct(g, x, w);
    meadow(g, x, w, 0, 1);
  };
  /** Trees on that meadow, a long way off, and deer on the crest of its hill, with the sky behind their legs. */
  const farTree = (h: number, seed: number) => (g: Pen) => tree(g, 0, -6, h, seed, { k: 0.48, size: 1.7 + h * 0.012, many: 7, levels: h > 22 ? 4 : 3, tints: paleTints });
  const FARTHER: readonly Stand[] = [[-960, farTree(16, 9)], [-706, farTree(20, 3)], [-690, farTree(13, 14)], [-604, (g) => (deer(g, 0, rise(-604) + 1, -0.4, true), deer(g, 19, rise(-585) + 1, 0.37, false))], [-546, farTree(29, 21)], [-462, farTree(17, 8)], [-378, farTree(36, 27)], [-356, farTree(23, 16)], [-268, farTree(31, 33)]];

  // ── Beside the titles ──
  const flowers = (...stalks: (readonly [x: number, h: number, kind: Parameters<typeof flower>[4]])[]) => (g: Pen) => {
    const q = seeded(stalks.length * 7 + stalks[0][1]);
    for (const [x, h] of stalks) tuft(g, x + 3, 0.5, h * 0.7, 8, q, 0.8);
    for (const [x, h, kind] of stalks) flower(g, x, 0.4, h, kind, q);
  };
  const cowParsley = (g: Pen) => {
    const q = seeded(12);
    umbel(g, -1, 0.4, 27, q);
    umbel(g, -12, 0.4, 20, q, 0.74);
    tuft(g, -6, 0.5, 7, 9, q);
  };
  const tomatoBed = (g: Pen) => {
    const q = seeded(31);
    bed(g, -39, 0.4, 78, 7, 4);
    for (let i = 0; i < 4; i++) tomato(g, -30 + i * 11, -9, 28 + q() * 5, q);
    for (let i = 0; i < 2; i++) cabbage(g, 16 + i * 13.6, -7.4, 0.88);
    lit(g, 40, -18, 46, 0.4, 0.42);
  };
  const GARDENER = -33;
  /** It leans a little this way and that, so that every root gets some. */
  const watering = (g: Pen, t: number, side: 1 | -1) => robot(g, 0, -0.4, side, { tip: POUR + Math.sin((t / 6) * TAU) * 0.035, falls: 18, flow: t * 16 });
  /** Three birds that cross the sky over the bridge, each with a rhythm of its own: some beats, and then it glides. */
  const flock = (g: Pen, t: number, from: number) => {
    const start = from + 40;
    // When the page opens they are half way.
    const at0 = (FLOCK.gone - start) / FLOCK.speed / 2;
    const x = start + ((t + at0) % PERIOD) * FLOCK.speed;
    for (const [i, [dx, dy, s]] of [[0, 0, 0.8], [-17, -5, 0.66], [-23, 6, 0.6]].entries()) {
      const seen = smooth((x + dx - start) / 60) * smooth((FLOCK.gone - x - dx) / 60);
      if (!seen) continue;
      const beats = smooth(Math.sin((t / 5) * TAU + i * 1.7) * 2 + 0.6);
      g.globalAlpha = seen;
      farBird(g, x + dx, -101 + dy + Math.sin((t / 10) * TAU + i) * 2, s, 0.5 + Math.sin(t * TAU * 1.4 + i * 2) * 0.9 * beats, 0.6);
    }
    g.globalAlpha = 1;
  };
  const LEAF_TINTS = [c(ink.fresh, 0.8), c(ink.leaf, 0.7), c(ink.straw, 0.9)];
  const falling = (g: Pen, t: number) => {
    for (const [i, [x, y, later]] of LEAVES.entries()) {
      // It is in the air for little more than half of its time, and lies out of sight for the rest.
      const u = ((t / LEAF_FALLS + later) % 1) / 0.6;
      if (u >= 1) continue;
      const sway = Math.sin(u * 13 + i * 2);
      g.globalAlpha = smooth(u / 0.08) * smooth((1 - u) / 0.12);
      leaf(g, x + u * 34 + sway * 5, y - y * 0.88 * u - Math.abs(sway) * 1.6, 4.4, 1.7, 0.6 + sway * 0.9, LEAF_TINTS[i]);
    }
    g.globalAlpha = 1;
  };
  const shelf: WorldTools["shelf"] = {
    stands: [
      [-212, cowParsley], [-168, (g) => slat(g, 0, 0.4, "0 6 * * * water", 60, 10, 6.4, 17, -0.02)], [-150, flowers([0, 10, "poppy"], [9, 8, "poppy"])], [-100, tomatoBed],
      [34, (g) => rack(g, 0, 0.4, 1)], [104, (g) => shelter(g, 0, 0.4, 1)], [174, flowers([0, 12, "bell"], [8, 9, "buttercup"])],
    ],
    farther: FARTHER,
    few: [[24, (g) => { const q = seeded(3); for (const [x, s] of [[0, 0.9], [13, 0.8]]) cabbage(g, x, 0.4, s); tuft(g, 22, 0.5, 8, 8, q); }]],
    moves: (g, put, t, from) => {
      if (isCorner(from)) return put(-18, (pen) => watering(pen, t, 1));
      flock(g, t, from);
      falling(g, t);
      put(GARDENER, (pen) => watering(pen, t, -1));
      fireflies(g, [[-160, -46, 1], [-236, -34, 0.8], [-104, -56, 0.8], [6, -62, 0.7], [72, -30, 0.9], [168, -36, 0.9], [-119, -16, 0.8]], t / PERIOD);
    },
  };
  /** The old tree over the books. */
  const oldTree = (g: Pen) => tree(g, 0, 0.4, 104, 58, { k: 0.72, size: 3.2, many: 12 });
  const library: Place = {
    stands: [
      [-132, oldTree], [-74, (g) => (bench(g, 0, 0.4, 1), fox(g, 0, -10.8, 0.86)), 1.1], [-12, (g) => bookBox(g, 0, 0.4, 1.2)],
      [48, (g) => {
        // What has been read waits here to be put back.
        for (const [dy, w, tint] of [[0, 15, ink.blue], [-3.4, 13, ink.coral], [-6.4, 14, ink.sage]] as const) plate(g, -w / 2, dy - 3, w, 3.2, 0.5, c(tint, 0.84, 0.6), 0.45);
        bird(g, 0, -9.4, 0.9);
      }],
      [96, (g) => robot(g, 0, 0.4, -1, { tip: -0.06 }), 1.1], [150, (g) => sunflower(g, 0, 0.4, 44, -0.8)], [160, (g) => sunflower(g, 0, 0.4, 32, 0.8)],
    ],
    farther: FARTHER,
    moves: (g, _put, t, from) => { if (!isCorner(from)) fireflies(g, [[-168, -30, 1], [-104, -62, 0.8], [22, -88, 0.7], [126, -58, 0.9], [66, -30, 0.8]], t / PERIOD); },
  };
  /** One seed was put in on each day of a week, counted from 0, so the first one is the tallest. */
  const week = (g: Pen) => {
    bed(g, -80, 0.4, 160, 9, 4);
    const q = seeded(44);
    for (let day = 0; day < 7; day++) {
      const x = -68 + day * 22.6;
      const age = 6 - day;
      if (age > 4) sunflower(g, x, -10, age === 6 ? 50 : 38, 0.5);
      else if (age > 1) {
        const h = [0, 0, 12, 20, 28][age];
        stem(g, c(ink.leaf, 0.86), 1, x, -10, x, -10 - h);
        for (let v = 0.25; v <= 1; v += 0.25) for (const side of [-1, 1]) leaf(g, x, -10 - h * v, 7 - v * 3, 2.2 - v, Math.PI * (side < 0 ? 1 : 0) - side * 0.5, c(q() < 0.5 ? ink.leaf : ink.fresh, 0.86), 0.25);
      } else if (age) seedling(g, x, -10, 6);
      else plate(g, x - 3, -11.6, 6, 1.6, 0.8, c(ink.soil, 0.95), 0.3);
      plate(g, x - 3.4, -8, 6.8, 6.4, 0.6, paper, 0.35);
      label(g, `${day}`, x, -4.8, 4.8, inkOnPaper);
    }
  };
  const calendar: Place = {
    stands: [[-160, (g) => streetClock(g, 0, 0.4, 1.3)], [-128, flowers([0, 11, "daisy"], [9, 9, "poppy"])], [-36, week], [80, (g) => robot(g, 0, 0.4, -1, { step: 0.12 }), 1.06], [146, (g) => barrow(g, 0, 0.4, 1.06)]],
    farther: FARTHER,
    moves: (g, _put, t, from) => { if (!isCorner(from)) fireflies(g, [[-132, -56, 0.8], [-78, -70, 0.9], [16, -44, 0.8], [112, -64, 1], [180, -28, 0.8]], t / PERIOD); },
  };

  // ── Where the road stops ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 52, empty: 88, lost: 118 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.1;
      const y = (top + h) / 2 - (phone ? 6 : 10);
      const mid = phone ? w - 84 : Math.min(w - 260, besideNumber + 30);
      const comes = (colour: string) => {
        const G = g.createLinearGradient(from, 0, from + w * 0.26, 0);
        G.addColorStop(0, clear(colour));
        G.addColorStop(1, colour);
        return G;
      };
      land(g, from + w * 0.06, w * 1.1, y + 2, 38 * s);
      g.fillStyle = comes(c(ink.moss, 0.42, 0.24));
      g.fillRect(from, y, w, h - y);
      // The road comes from the left as far as this.
      const [back, front, stop] = [y + 9 * s, y + 25 * s, mid - 24 * s];
      g.beginPath();
      for (const [dx, dy] of [[from, back], [stop - 8 * s, back], [stop - 2 * s, back + 4 * s], [stop - 9 * s, back + 7 * s], [stop + 5 * s, back + 11 * s], [stop - 4 * s, front], [from, front]]) g.lineTo(dx, dy);
      g.fillStyle = comes(c(ink.stone, 0.5, 0.3));
      g.fill();
      for (let u = stop - 26 * s; u > from + w * 0.1; u -= 30 * s) form(g, `M${u} ${back + 7 * s}l${-14 * s} 0l${-1.6 * s} ${2.2 * s}l${14 * s} 0Z`, c(ink.cream, 0.74, 0.4), 0);
      const q = seeded(21);
      for (let i = 0; i < 9; i++) tuft(g, stop - 12 * s + q() * 22 * s, back + q() * (front - back) + 1, (5 + q() * 6) * s, 8, q, 0.76);
      for (let i = 0; i < w / 15; i++) {
        const [x, v] = [from + w * (0.16 + q() * 0.84), q()];
        const ty = v < 0.35 ? y + 2 + q() * 5 * s : front + 3 + q() * (h - front - 6);
        if (i % 6 === 2 && x > mid) flower(g, x, ty, (6 + q() * 5) * s, (["daisy", "poppy", "buttercup", "bell"] as const)[i % 4], q);
        else tuft(g, x, ty, (3 + q() * 5) * s, 7, q, 0.7);
      }
      at(g, mid + 20 * s, y + 12 * s, s, () => {
        plate(g, -1.3, -46, 2.6, 46, 0.4, c(ink.steel, 0.76), 0.5);
        at(g, 0, -50, 1.16, () => streetSign(g, -17.5, -5.3, `${number} St`));
        ivy(g, -2.4, 0, 4.8, 34, 3, 3.2, 21, { edge: 0.22 });
      });
      at(g, mid - (phone ? 40 : 46) * s, y + 20 * s, s, () => {
        if (!light) haze(g, 16, -20, 44, 28, 0, tone(0.8, ink.lamp), 0.2);
        robot(g, 0, 0, 1, { tip: 0.1 });
      });
      if (phone) return;
      at(g, mid + 72 * s, y + 14 * s, s, () => cowParsley(g));
      at(g, mid + 104 * s, y + 20 * s, s, () => (mushrooms(g, 0, 0, 1, q), hedgehog(g, 20, 0.4, 1)));
      at(g, mid + 150 * s, y + 3 * s, s, () => tree(g, 0, 0, 52, 33, { k: 0.64, size: 2.6, many: 9 }));
      fern(g, mid + 178 * s, y + 24 * s, 12 * s);
    },
  };

  return { land, onward, shelf, library, calendar, lost };
}
