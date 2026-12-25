import { TAU, glow, seeded, smooth, type Pen } from "../../look";
import { RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

/** The height of the eye: what is above it is seen from below, and the other way round. */
const EYE = -52;
/** The two towers the newest bridge goes between, with the sides they turn to the street. */
const LEFT = { front: -136, back: -120 };
const RIGHT_TOWER = { front: 186, back: 170 };
/** Where the last piece is missing, the roof of the newest bridge, and the arm of the crane that brings it. */
const GAP = { from: 20, to: 62 };
const NEWEST = -86;
const ARM = -104;
/** The roof of the bridge people have moved into already. */
const LIVED = -56;

/** The left tower was built like everything here, one age on top of the other: how far each of them goes up. */
const AGES = { brick: -17, concrete: -37, glass: -75 };

/** Changelog: the building site, three hundred metres up. Every version is another bridge between the towers, and the newest is one piece short. */
export function siteDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, afar, homes, traffic } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const { somebody } = people;
  const beam = c(pick([200, 78, 48], [226, 108, 74]), 0.92, 0.72);
  const beamDark = c(pick([146, 60, 44], [150, 74, 62]), 0.9, 0.6);
  const beamLight = c(pick([236, 130, 92], [255, 168, 126]), 0.92, 0.76);
  const yellow = c(ink.sign, 0.92, 0.78);
  const concrete = c(pick([206, 202, 198], [116, 124, 142]), 0.94, 0.5);
  const HELMET = { legs: ink.steel, hat: "helmet", stripe: ink.sign } as const;
  const WORDS = "800 {} ui-sans-serif, system-ui, sans-serif";

  /** An iron beam from the side, with its two edges. */
  const girder = (g: Pen, x: number, y: number, w: number, h = 3) => {
    box(g, x, y, w, h, beam);
    box(g, x, y, w, h * 0.26, beamLight);
    box(g, x, y + h * 0.74, w, h * 0.26, beamDark);
  };
  /** A bridge that is only iron so far, `h` high, with its top at `y`. */
  const truss = (g: Pen, x1: number, x2: number, y: number, h = 9) => {
    let d = "";
    for (let x = x1; x < x2 - 1; x += h) d += `M${x} ${y + h}L${Math.min(x2, x + h / 2)} ${y + 1}L${Math.min(x2, x + h)} ${y + h}`;
    draw(g, d, 1.1, beamDark);
    girder(g, x1, y, x2 - x1, 2.4);
    girder(g, x1, y + h - 1.4, x2 - x1, 2.2);
  };
  /** A bridge with rooms in it: `floors` of them under a roof at `y`. `k` is how much of it comes through the air. */
  const bridge = (g: Pen, x1: number, x2: number, y: number, floors: number, storey: number, k: number, seed: number) => {
    const high = floors * storey;
    const G = g.createLinearGradient(0, y, 0, y + high);
    G.addColorStop(0, c(pick([226, 230, 236], ink.steel), 0.96 * k, 0.5 * k));
    G.addColorStop(1, c(ink.steel, 0.62 * k, 0.24 * k));
    g.fillStyle = G;
    g.fillRect(x1, y, x2 - x1, high);
    const q = seeded(seed);
    const step = storey * 0.62;
    for (let r = 0; r < floors; r++) for (let x = x1 + step * 0.4; x < x2 - step * 0.7; x += step) {
      const isOn = isLit(Math.round(x * 3 + r * 11)) && q() < 0.86;
      box(g, x, y + r * storey + storey * 0.3, step * 0.66, storey * 0.5, isOn ? shine(light ? [255, 220, 140] : ink.lamp, (0.55 + q() * 0.4) * Math.min(1, k * 1.3)) : pick(shine([110, 168, 200], 0.55 * k), shine([8, 14, 26], 0.5)));
    }
    box(g, x1, y + high, x2 - x1, storey * 0.16, c(ink.line, 0.7 * k, 0.3 * k));
    box(g, x1, y - storey * 0.1, x2 - x1, storey * 0.12, c(ink.cloth, 0.96 * k, 0.6 * k));
  };
  /** The oldest one goes away from us, to a tower that nobody can see the end of. */
  const oldest = (g: Pen) => {
    const [x1, y1, h1] = [-120, -15, 6.4];
    const [x2, y2, h2] = [84, -31, 2.8];
    const at0 = (u: number, v: number) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + (h1 + (h2 - h1) * u) * v] as const;
    const quad = (u1: number, u2: number, v1: number, v2: number, colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      for (const [u, v] of [[u1, v1], [u2, v1], [u2, v2], [u1, v2]]) g.lineTo(...at0(u, v));
      g.fill();
    };
    quad(0, 1, 0, 1, c(pick([210, 218, 228], ink.steel), 0.7, 0.3));
    // Windows close together where it is far away.
    for (let i = 0; i < 46; i++) {
      const u = 1 - 0.965 ** (i * 1.6);
      quad(u, u + (1 - u) * 0.03, 0.26, 0.74, isLit(i * 7) && i % 5 !== 2 ? shine(light ? [255, 220, 140] : ink.lamp, 0.8) : pick(shine([110, 168, 200], 0.5), shine([8, 14, 26], 0.4)));
    }
    quad(0, 1, -0.1, 0.06, c(ink.cloth, 0.8, 0.44));
  };
  /** Homes on two floors, and every balcony is somebody's. */
  const lived = (g: Pen, x1: number, x2: number, y: number) => {
    box(g, x1, y - 1, x2 - x1, 16.4, c(pick([222, 222, 222], ink.steel), 0.96, 0.42));
    const q = seeded(77);
    for (let r = 0; r < 2; r++) for (let x = x1 + 1, i = 0; x < x2 - 6; x += 7.2, i++) homes.home(g, { x, y: y + 0.6 + r * 7.2, w: 6.4, h: 6.4, seed: i * 31 + r * 7 + 5, isIn: q() < 0.74 && isLit(i * 3 + r), isOut: q() < 0.16 });
    box(g, x1, y - 1.2, x2 - x1, 1.3, c(ink.cloth, 0.98, 0.62));
    box(g, x1, y + 14.8, x2 - x1, 1.2, c(ink.line, 0.7, 0.24));
  };
  const name = (g: Pen, says: string, x: number, y: number, s: number, isNew = false) => {
    const w = (says.length * 3.5 + 4) * s;
    if (isNew && !light) glow(g, x + w / 2, y, 12, ink.sign, 0.4);
    plate(g, x, y - 3.4 * s, w, 6.8 * s, 0.8 * s, isNew ? yellow : c(ink.steel, 0.98, 0.24), 0.4 * s);
    label(g, says, x + w / 2, y, 5 * s, isNew ? "#1c2233" : "#fff", WORDS);
  };
  /** A crane that stands on a wall: its foot, its arm and how far it reaches to the left. */
  const crane = (g: Pen, x: number, foot: number, arm: number, reach: number, s = 1) => {
    let d = `M${x - 3 * s} ${foot}L${x - 3 * s} ${arm}M${x + 3 * s} ${foot}L${x + 3 * s} ${arm}`;
    for (let y = foot; y > arm; y -= 6 * s) d += `M${x - 3 * s} ${y}L${x + 3 * s} ${y - 6 * s}M${x + 3 * s} ${y}L${x - 3 * s} ${y - 6 * s}`;
    d += `M${x - reach} ${arm}L${x + 40 * s} ${arm}M${x - reach + 5 * s} ${arm - 5 * s}L${x + 6 * s} ${arm - 5 * s}M${x - reach} ${arm}L${x - reach + 5 * s} ${arm - 5 * s}`;
    for (let u = 5 * s; u < reach; u += 7 * s) d += `M${x - u} ${arm}L${x - u - 3.5 * s} ${arm - 5 * s}L${x - u - 7 * s} ${arm}`;
    draw(g, d, 0.9 * s, yellow);
    draw(g, `M${x - reach * 0.6} ${arm - 5 * s}L${x} ${arm - 13 * s}L${x + 36 * s} ${arm}M${x} ${arm}L${x} ${arm - 13 * s}`, 0.6 * s);
    box(g, x + 28 * s, arm, 11 * s, 7 * s, c(ink.steel, 0.8, 0.44));
    plate(g, x - 9 * s, arm + 1, 6 * s, 7 * s, 0.8, light ? c(ink.cloth, 0.95) : shine(ink.lamp, 0.85), 0.5);
    lamp(g, x, arm - 13 * s, 1.1 * s, ink.red, 1, 10 * s);
    lamp(g, x - reach, arm, 1 * s, ink.red, 1, 8 * s);
  };
  const fence = (g: Pen, x1: number, x2: number, s: number) => {
    for (let x = x1; x < x2; x += 15 * s) at(g, x, LIVED, s, () => {
      plate(g, 0, -7.4, 14, 5.4, 0.6, c(ink.cloth, 0.96, 0.7), 0.4);
      for (const u of [0, 7]) form(g, `M${u + 1}-2L${u + 4}-2L${u + 7}-7.4L${u + 4}-7.4Z`, c(ink.red, 0.9, 0.7), 0);
      draw(g, "M2-2L1 0M12-2L13 0", 0.9);
    });
  };
  const tree = (g: Pen, x: number, y: number, s: number) => {
    draw(g, `M${x} ${y}l0 ${-4 * s}`, 0.7 * s, c(ink.rust, 0.8, 0.5));
    for (const [dx, dy, r] of [[-1.6, -5, 2.1], [1.5, -5.4, 2.2], [0, -7.2, 2.3]]) disc(g, x + dx * s, y + dy * s, r * s, c(ink.green, 0.72, 0.42), 0);
  };
  /** Work lamps under the newest bridge, and what they fall on. */
  const LAMPS = [-104, -64, -22, 84, 124, 156] as const;
  const worklight = (g: Pen, from: number) => {
    for (const x of LAMPS) if (x > from) {
      if (!light) {
        const G = g.createLinearGradient(0, NEWEST + 10, 0, LIVED);
        G.addColorStop(0, shine(ink.lamp, 0.34));
        G.addColorStop(1, shine(ink.lamp, 0.05));
        form(g, `M${x - 1.6} ${NEWEST + 10}L${x + 1.6} ${NEWEST + 10}L${x + 17} ${LIVED}L${x - 17} ${LIVED}Z`, G, 0);
        g.fillStyle = shine(ink.lamp, 0.22);
        g.beginPath();
        g.ellipse(x, LIVED, 18, 1.6, 0, 0, TAU);
        g.fill();
      }
      lamp(g, x, NEWEST + 10.4, 1.1, ink.lamp, light ? 0 : 1, 9);
    }
  };
  /** The older end of the site, which a wide page shows: bridges nobody remembers building. */
  const older = (g: Pen, from: number) => {
    afar.front(g, { x: -520, w: 78, top: -126, foot: 2, seed: 41 });
    afar.flank(g, -442, -430, -126, 2, EYE, ink.steel, 0.8);
    bridge(g, -430, -292, -34, 2, 6, 0.86, 12);
    truss(g, -430, -292, -72, 8);
    crane(g, -372, -72, -96, 60, 0.7);
    bridge(g, -430, -292, -8, 1, 5, 0.6, 17);
    name(g, "beta", -424, -28, 0.8);
    name(g, "alpha", -424, -4.6, 0.62);
    if (from > -540) return;
    afar.front(g, { x: -780, w: 92, top: -126, foot: 2, seed: 47 });
    afar.flank(g, -688, -674, -126, 2, EYE, ink.steel, 0.8);
    bridge(g, -674, -520, -58, 2, 6, 0.8, 21);
    name(g, "v0.1", -668, -52, 0.8);
    truss(g, -674, -560, -92, 8);
    bridge(g, -674, -520, -20, 1, 5, 0.56, 27);
  };

  /** What a tower looks like that nobody ever took down to build it again: the oldest part carries all the others. */
  const grown = (g: Pen) => {
    const [x1, x2] = [-292, LEFT.front];
    const { brick, concrete: poured, glass } = AGES;
    const q = seeded(19);
    // On top it is still only steel, with floors and no walls.
    const far = pick(0.5, 0.7);
    box(g, x1 + 62, -126, 13, 126 + glass, c(pick([190, 192, 198], [70, 78, 96]), 0.8, 0.5));
    for (let y = glass - 10.4; y > -130; y -= 10.4) {
      box(g, x1, y, x2 - x1, 1.5, concrete);
      box(g, x1, y + 1.5, x2 - x1, 1.2, shine([20, 28, 50], pick(0.22, 0.4)));
      for (let x = x1 + 8, i = 0; x < x2 - 8; x += 14, i++) {
        const kind = q();
        if (kind < 0.2) {
          form(g, `M${x} ${y + 1.6}L${x + 13} ${y + 1.6}L${x + 13} ${y + 9}Q${x + 9} ${y + 7.6} ${x + 6} ${y + 9}T${x} ${y + 8.8}Z`, c(pick([84, 140, 196], [58, 98, 150]), 0.86, 0.6), 0);
          draw(g, `M${x + 3} ${y + 2}L${x + 3.6} ${y + 8}M${x + 8} ${y + 2}L${x + 7.4} ${y + 7.6}`, 0.3, shine(ink.line, 0.3));
        } else if (kind < 0.4) draw(g, `M${x} ${y + 10.4}L${x + 13} ${y + 1.5}M${x} ${y + 1.5}L${x + 13} ${y + 10.4}`, 0.7, beamDark);
        else if (kind < 0.56) lamp(g, x + 6.6, y + 3.2, 0.9, [255, 232, 186], light ? 0 : 1, 12);
        else if (kind < 0.66) homes.person(g, x + 6, y + 10.4, 6.4, [ink.sign, ink.red, ink.cyan][i % 3], i % 2 ? 1.4 : 0);
        else if (kind < 0.76) (box(g, x + 3, y + 7.4, 6, 3, c(ink.rust, 0.8, 0.5)), box(g, x + 4.4, y + 5.4, 4, 2, c(ink.rust, 0.7, 0.42)));
      }
    }
    for (let x = x1 + 7; x < x2; x += 14) box(g, x, -126, 1.4, 126 + glass, beam);
    box(g, x2 - 1.4, -126, 1.4, 126 + glass, beam);
    // Then the glass that everybody wanted thirty years ago.
    g.save();
    g.beginPath();
    g.rect(x1, glass, x2 - x1, poured - glass);
    g.clip();
    afar.front(g, { x: x1, w: x2 - x1, top: -126, foot: 2, seed: 31 });
    g.restore();
    // Before that everything was poured, had round corners and teal balconies.
    const wall = c(pick([214, 206, 194], [122, 118, 124]), 0.95, 0.48);
    box(g, x1, poured, x2 - x1, brick - poured, wall);
    for (let r = 0; r < 3; r++) {
      const y = poured + 1.4 + r * 6.6;
      box(g, x1, y + 5.4, x2 - x1, 0.5, shine([30, 34, 50], pick(0.16, 0.3)));
      for (let x = x1 + 4, i = 0; x < x2 - 8; x += 9.7, i++) {
        const isOn = isLit(i * 7 + r * 3) && q() < 0.7;
        plate(g, x, y, 6.6, 4.2, 1.5, isOn ? shine(light ? [255, 222, 150] : q() < 0.8 ? ink.lamp : [255, 176, 112], light ? 0.95 : 0.86) : pick(shine([110, 150, 176], 0.7), shine([10, 16, 28], 0.7)), 0.3);
        box(g, x + 3.1, y, 0.4, 4.2, wall);
        if ((i + r) % 3 === 0) (plate(g, x - 1, y + 2.6, 8.6, 2.9, 0.9, c(pick([70, 160, 158], [58, 132, 136]), 0.9, 0.62), 0.3), box(g, x + 1, y + 1.2, 1.4, 1.5, c(ink.green, 0.8, 0.5)));
      }
    }
    // And at the bottom are the bricks it began with.
    const [clay, mortar] = [c(pick([176, 104, 80], [104, 58, 52]), 0.96, 0.8), shine(pick([255, 236, 216], [20, 12, 14]), pick(0.22, 0.4))];
    box(g, x1, brick, x2 - x1, 20, clay);
    for (let y = brick + 1.4; y < 3; y += 1.5) box(g, x1, y, x2 - x1, 0.28, mortar);
    for (let i = 0; i < 90; i++) box(g, x1 + q() * 154, brick + 0.4 + Math.floor(q() * 13) * 1.5, 2.2, 1, c(pick([150, 80, 60], [82, 44, 42]), 0.9, 0.7));
    const arch = (x: number, y: number, w: number, h: number) => `M${x} ${y}L${x} ${y - h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y - h + w / 2}L${x + w} ${y}Z`;
    for (let r = 0; r < 2; r++) for (let x = x1 + 5, i = 0; x < x2 - 6; x += 10.6, i++) {
      if (r && i === 12) continue;
      const y = brick + 8.6 + r * 9.6;
      form(g, arch(x - 0.7, y + 0.5, 5.8, 7.4), c(pick([232, 214, 194], [140, 108, 98]), 0.94, 0.56), 0);
      form(g, arch(x, y, 4.4, 6.2), isLit(i * 5 + r) && q() < 0.62 ? shine(light ? [255, 222, 150] : ink.lamp, 0.92) : pick("rgb(92,104,122)", "rgb(22,24,34)"), 0);
      draw(g, `M${x + 2.2} ${y}L${x + 2.2} ${y - 6}M${x} ${y - 3.2}L${x + 4.4} ${y - 3.2}`, 0.35, c(ink.cloth, 0.9, 0.36));
    }
    // The stair on the outside, for when the lift is broken, which it always was.
    const iron = c(ink.line, 0.8, 0.14);
    for (const [i, y] of [poured + 6.4, poured + 13, brick - 0.2, brick + 9.2].entries()) {
      box(g, -232, y, 26, 0.8, iron);
      draw(g, `M-232 ${y - 2.6}L-206 ${y - 2.6}` + Array.from({ length: 9 }, (_, k) => `M${-232 + k * 3.25} ${y}l0-2.6`).join(""), 0.3, iron);
      const [a, b] = i % 2 ? [-228, -210] : [-210, -228];
      draw(g, `M${a} ${y}L${b} ${y + (i < 2 ? 6.6 : 9.4)}`, 1.1, iron);
    }
    // Somebody still lives behind the first door.
    const door = x1 + 5 + 12 * 10.6;
    form(g, arch(door - 1.2, 2, 7.4, 10), c(pick([232, 214, 194], [140, 108, 98]), 0.94, 0.56), 0);
    form(g, arch(door, 2, 5, 8.6), c(ink.cyan, 0.8, 0.5), 0.35);
    lamp(g, door + 8, -6.4, 0.9, ink.lamp, light ? 0 : 1, 10);
    // Each of them juts out a little over the one below it.
    for (const y of [brick, poured, glass]) {
      box(g, x1, y - 0.9, x2 - x1 + 0.6, 1.8, c(ink.cloth, 0.98, 0.56));
      box(g, x1, y + 0.9, x2 - x1, 1.5, shine([16, 22, 44], pick(0.24, 0.4)));
    }
    // The side it turns to the street is of the same ages.
    const { front, back } = LEFT;
    const slant = (y: number) => y + (EYE - y) * 0.16;
    for (const [top, foot, tint, k] of [[-126, glass, [112, 104, 110], 0.62], [glass, poured, ink.steel, pick(0.78, 1.3)], [poured, brick, pick([190, 182, 172], [122, 118, 124]), 0.9], [brick, 3, pick([150, 86, 68], [116, 62, 54]), 1.1]] as const) {
      g.save();
      g.beginPath();
      for (const [x, y] of [[front, top], [back, slant(top)], [back, slant(foot)], [front, foot]]) g.lineTo(x, y);
      g.clip();
      afar.flank(g, front, back, -126, 4, EYE, tint, k * (top === -126 ? far : 1));
      g.restore();
    }
  };
  /** Two who clean the sign, and are ready for tomorrow. */
  const cradle = (g: Pen) => {
    draw(g, "M-163-86L-163-59M-141-86L-141-59", 0.4);
    somebody(g, -158.6, -58.6, 8.6, { coat: ink.sign, ...HELMET }, { near: 2, far: 1.9 });
    plate(g, -157.6, -71.2, 5.6, 6, 0.5, c(pick([250, 246, 236], [214, 218, 226]), 0.97, 0.9), 0.35);
    label(g, "1", -154.8, -68.1, 4.8, "rgb(52,140,84)", WORDS);
    somebody(g, -146, -58.6, -8.4, { coat: ink.cyan, ...HELMET }, { near: 1.3 });
    plate(g, -151.4, -65.4, 1.7, 3, 0.4, c(ink.red, 0.9, 0.8), 0.25);
    box(g, -165, -58.8, 26, 1.5, yellow);
    draw(g, "M-165-62.6L-139-62.6M-165-62.6L-165-58M-152-62.6L-152-58M-139-62.6L-139-58", 0.45, yellow);
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      afar.sky(g, from, RIGHT, ink.glare);
      afar.plane(g, from, RIGHT, { seed: 5, k: 0.2, low: 20, high: 108, wide: [9, 13] });
      afar.thread(g, 106, 0, 0.7);
      afar.giants(g, from, [[-700, 30, 0.3], [-590, 22, 0.24], [-404, 24, 0.3], [-322, 18, 0.24], [-60, 21, 0.3], [2, 15, 0.24], [74, 25, 0.32], [138, 16, 0.26]]);
      afar.plane(g, from, RIGHT, { seed: 8, k: 0.42, low: 8, high: 56, wide: [10, 18] });
      afar.haze(g, from, RIGHT, -44, 2);
      afar.ears(g, 107, -3, 15);
      afar.giants(g, from, [[80, 17, 0.44]]);
      oldest(g);
      name(g, "v1", -112, -12, 0.74);
      afar.giants(g, from, [[-98, 30, 0.56], [124, 27, 0.56]]);
      bridge(g, -70, 126, -36, 1, 6.6, 0.8, 7);
      name(g, "v2", -65, -32.2, 0.8);
      if (from < -240) older(g, from);

      // The towers themselves run out of the picture at both ends.
      grown(g);
      afar.front(g, { x: RIGHT_TOWER.front, w: 60, top: -126, foot: 2, seed: 37, tint: pick([128, 146, 172], ink.steel) });
      afar.flank(g, RIGHT_TOWER.front, RIGHT_TOWER.back, -126, 2, EYE, ink.steel, pick(1.2, 1.3));
      cradle(g);
      plate(g, -166.6, -92, 29, 19, 1, c(pick([250, 246, 236], [210, 214, 224]), 0.97, 0.8), 0.5);
      label(g, "DAYS WITHOUT", -152, -88.6, 3.5, "#1c2233", WORDS);
      label(g, "A BUG", -152, -84.6, 3.5, "#1c2233", WORDS);
      label(g, "0", -152, -78, 9, "rgb(196,48,40)", WORDS);

      lived(g, -120, 170, LIVED);
      name(g, "v3", -116, LIVED + 7.4, 1);
      worklight(g, from);
      for (const [x, s] of [[-102, 1.15], [-93, 0.8], [140, 1.2], [149, 0.9]] as const) tree(g, x, LIVED, s);
      plans(g, -84, LIVED - 9, 26);
      draw(g, `M-84 ${LIVED}l0-9M-58 ${LIVED}l0-9`, 0.5);
      digger(g, -30, LIVED, 0.52);
      pipes(g, 92, LIVED, 0.5);
      pipes(g, 111, LIVED, 0.5);
      fence(g, 18, 62, 0.55);
      for (const [x, s, coat, near] of [[-50, 7.4, ink.sign, 1.1], [70, 7.4, ink.sign, 1], [77.6, -7.4, ink.red, 0.8], [-108, 7, ink.violet, 0.2], [128, -7, ink.cyan, 0.4], [6, -7.4, ink.sign, 1.5]] as const) somebody(g, x, LIVED, s, { coat, ...HELMET }, { near });
      form(g, `M71.4 ${LIVED - 8}L76 ${LIVED - 8.6}L76.2 ${LIVED - 5.6}L71.8 ${LIVED - 5}Z`, c(ink.cloth, 0.97, 0.86), 0.3);

      truss(g, -120, GAP.from, NEWEST);
      truss(g, GAP.to, 170, NEWEST);
      name(g, "v4", -115, NEWEST + 4.8, 1, true);
      // Lunch is on the end of it, with their feet over the city.
      for (const [i, x] of [-44, -36.6, -30, -22.4, -16, -9].entries()) {
        const pose = { sits: true, near: i === 2 ? 1.3 : 0.8, far: 0.5 };
        if (i === 4) people.traveller(g, x, NEWEST + 3.2, 7.6, pose, [13, -12]);
        else somebody(g, x, NEWEST + 3.2, i % 2 ? -7.6 : 7.6, { coat: [ink.sign, ink.cyan, ink.rust, ink.red, ink.sign, ink.green][i], ...HELMET }, pose);
      }
      somebody(g, GAP.from - 6, NEWEST, 7.6, { coat: ink.rust, ...HELMET, hat: "visor" }, { near: 0.9, far: 0.8, lean: 0.06 });
      somebody(g, GAP.to + 5, NEWEST, -7.6, { coat: ink.sign, ...HELMET }, { near: 1.4, far: 1.1 });
      somebody(g, 112, NEWEST, 7.4, { coat: ink.cyan, ...HELMET }, { near: 0.5, step: 0.8 });
      crane(g, 178, -40, ARM, 170);
      form(g, "M171-40L186-40L186-31.6Z", c(ink.steel, 0.94, 0.5), 0.5);
      box(g, 169.4, -41, 17, 1.8, yellow);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      // Far down there it is an ordinary day. The towers stand in front of it.
      g.save();
      g.beginPath();
      for (const [x1, x2] of [[-674, -520], [-430, -292], [-120, 170]]) g.rect(x1, -20, x2 - x1, 22);
      g.clip();
      for (const [y, count, way, size] of [[-9, 9, 1, 5], [-4, 7, -1, 7]] as const) for (let i = 0; i < count; i++) {
        const u = (i / count + turn * 2 * way + 2) % 1;
        traffic.car(g, from + (RIGHT - from) * u, y, size, way, [ink.steel, ink.sign, ink.cloth, ink.rust][i % 4]);
      }
      g.restore();
      // The last piece comes down into the gap, and it is one off. It goes back up, and the next one is on its way.
      const u = (turn * 2 + 0.42) % 1;
      const over = smooth(u / 0.3) - smooth((u - 0.76) / 0.22);
      const down = smooth((u - 0.32) / 0.14) - smooth((u - 0.6) / 0.14);
      const x = 128 - over * 87;
      const y = NEWEST - 9.4 + down * 9.4;
      box(g, x - 4, ARM, 8, 1.8, c(ink.line, 0.9, 0.4));
      draw(g, `M${x - 1.4} ${ARM + 1.6}L${x - 1.4} ${y - 5}M${x + 1.4} ${ARM + 1.6}L${x + 1.4} ${y - 5}M${x} ${y - 4}L${x - 13} ${y}M${x} ${y - 4}L${x + 13} ${y}`, 0.4);
      disc(g, x, y - 4.4, 1.3, yellow, 0.4);
      girder(g, x - 16.4, y, 32.8, 3.2);
      plate(g, x - 5, y + 0.3, 10, 2.6, 0.4, yellow, 0.25);
      label(g, "n \u2212 1", x, y + 1.6, 2.3, "#1c2233", WORDS);
      if (Math.sin(t * 0.8) > -0.3) spark(g, GAP.from - 1, NEWEST - 2.4, t);
      const paper = afar.adrift(turn, 0.2, [-110, -40], [168, -74]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.9);
      g.globalAlpha = 1;
    },
  };
  const spark = (g: Pen, x: number, y: number, t: number) => {
    const beat = 0.6 + 0.4 * Math.abs(Math.sin(t * 31) * Math.sin(t * 17));
    glow(g, x, y, 11 * beat, light ? [120, 190, 255] : [190, 226, 255], light ? 0.7 : 0.9);
    disc(g, x, y, 0.9, "#fff", 0);
    for (let i = 0; i < 6; i++) {
      const v = (t * 1.1 + i / 6) % 1;
      box(g, x + Math.sin(i * 12.9) * 6 * v, y + 26 * v * v - 2 * v, 0.7, 0.7, shine(light ? [240, 140, 20] : ink.sign, 1 - v));
    }
  };
  const digger = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    plate(g, -14, -6, 26, 6, 3, c(ink.line, 0.86, 0.24), 0.5);
    for (const dx of [-10, -4, 2, 8]) disc(g, dx, -3, 1.8, c(ink.steel, 0.8, 0.5), 0.3);
    plate(g, -13, -16, 20, 9, 1.4, yellow, 0.5);
    plate(g, -1, -24, 9, 9, 1, light ? c(ink.cyan, 0.5) : shine(ink.lamp, 0.6), 0.5);
    draw(g, "M7-13L22-28L34-15", 3.4, yellow);
    draw(g, "M8-10L20-22", 1, c(ink.steel, 0.9, 0.6));
    form(g, "M31-16L38-15L37-6C33-6 30-9 31-16Z", c(ink.steel, 0.9, 0.5), 0.5);
  });
  /** The plans of the next one, hung up to dry. */
  const plans = (g: Pen, x: number, y: number, w: number) => {
    draw(g, `M${x} ${y}Q${x + w / 2} ${y + 1.6} ${x + w} ${y}`, 0.35);
    for (const [i, u] of [1.6, 8, 13.4, 19].entries()) {
      const wide = [5.4, 4.4, 4.6, 5.6][i];
      box(g, x + u, y + 0.7, wide, 4.6 - (i % 2) * 0.8, c(pick([42, 98, 160], [60, 116, 184]), 0.94, 0.84));
      draw(g, [`M${x + u + 1} ${y + 3.8}l0-2l1.4-.8l1.4 .8l0 2Z`, `M${x + u + 0.8} ${y + 2.8}l2.6 0m-1.3-1.2l0 2.2`, `M${x + u + 1} ${y + 3.4}l1-1.8l1 1.4l.8-1`, `M${x + u + 0.8} ${y + 3.6}l3.8-1.8m-3.8 0l3.8 1.8`][i], 0.35, "rgba(255,255,255,.9)");
      for (const v of [0.5, wide - 0.9]) box(g, x + u + v, y + 0.2, 0.5, 1.1, yellow);
    }
  };
  const pipes = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [dx, dy] of [[-9, -4], [0, -4], [9, -4], [-4.5, -11.6], [4.5, -11.6], [0, -19]]) (disc(g, dx, dy, 4.3, concrete, 0.6), disc(g, dx, dy, 2.7, c(ink.line, 0.72, 0.12), 0.4));
  });

  // ── On the cards ──
  const planner = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Holds the plan, and looks at it from all four sides.
    somebody(g, -8, 0, 31, { coat: ink.sign, legs: ink.steel, hat: "helmet", stripe: ink.red }, { near: 1, far: 1 });
    at(g, 9, -20, 1, () => {
      form(g, "M-7-9L11-9L11 8L-7 8Z", c(pick([42, 98, 160], [48, 104, 168]), 0.96, 0.86), 0.5);
      draw(g, "M-4 5L-4-3L2-7L8-3L8 5ZM-1 5L-1 1L3 1L3 5M-4-3L8-3", 0.6, "rgba(255,255,255,.9)");
    }, -0.06 + on * Math.sin(since * 3) * 0.5);
  });
  const mixer = (g: Pen, x: number, on: number, since: number) => at(g, x, Math.sin(since * 30) * 0.3 * on, 1, () => {
    draw(g, "M-13 0L-5-16L6-16L14 0M-9-8L10-8", 1.6, c(ink.steel, 0.95, 0.6));
    disc(g, -12, -4, 4, c(ink.line, 0.92, 0.2), 0.6);
    disc(g, -12, -4, 1.4, c(ink.cloth, 0.9, 0.6), 0.3);
    at(g, 0, -20, 1, () => {
      form(g, "M-13-6C-14 4-10 11 0 11C9 11 12 6 14-3L18-13L5-18Z", c(ink.red, 0.88, 0.7), 0.6);
      form(g, "M18-13L5-18C3-16 15-10 18-13Z", c(ink.line, 0.8, 0.16), 0.5);
      const turn = since * 4 * on;
      for (const i of [0, 1, 2]) draw(g, `M${-9 + ((i * 8 + turn * 3) % 22)}-${5 - i} l3 13`, 1, c(ink.cloth, 0.9, 0.7));
    });
  });
  const barrier = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M-18 0L-15-20M-12 0L-15-20M18 0L15-20M12 0L15-20", 1.5, c(ink.steel, 0.95, 0.6));
    plate(g, -24, -25, 48, 9, 1, c(ink.cloth, 0.96, 0.78), 0.6);
    for (let u = -23; u < 20; u += 11) form(g, `M${u}-16.4L${u + 5}-16.4L${u + 9}-24.6L${u + 4}-24.6Z`, c(ink.red, 0.9, 0.74), 0);
    for (const [i, dx] of [-15, 15].entries()) (plate(g, dx - 2.6, -28, 5.2, 3, 0.6, c(ink.line, 0.9, 0.3), 0.4), lamp(g, dx, -30.4, 2.8, ink.sign, on > 0.02 ? (Math.floor(since * 4 + i) % 2 ? 1 : 0.25) : 0.8, 14));
    plate(g, -13, -13.4, 26, 8, 0.8, yellow, 0.45);
    label(g, "WIP", 0, -9.4, 6, "#1c2233", "800 {} ui-sans-serif, system-ui, sans-serif");
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      girder(g, -26, -3.4, 50, 3.4);
      for (let u = -23; u < 24; u += 6) disc(g, u, -1.7, 0.6, beamDark, 0);
    },
    (g) => {
      draw(g, "M-22-1.4L-4-1.4", 1.6, c(ink.rust, 0.86, 0.7));
      plate(g, -26, -4.2, 5.4, 4.4, 0.6, c(ink.steel, 0.9, 0.6), 0.4);
      // A tape measure, pulled out as far as it has to be.
      plate(g, 3, -6.6, 8, 6.6, 1.6, yellow, 0.5);
      disc(g, 7, -3.4, 1.9, c(ink.cloth, 0.97, 0.84), 0.4);
      box(g, 11, -1.6, 14, 1.4, c(ink.cloth, 0.97, 0.84));
      for (let x = 13; x < 25; x += 2.4) box(g, x, -1.6, 0.5, 0.8, c(ink.line, 0.95, 0.12));
      box(g, 24.6, -2.4, 0.8, 2.4, c(ink.steel, 0.95, 0.6));
    },
    (g) => {
      for (const [x, y] of [[-22, 0], [-13, 0], [-4, 0], [-17.5, -3.1], [-8.5, -3.1], [14, 0], [5, 0]]) box(g, x, y - 3, 8.4, 2.8, c([ink.rust, ink.red][Math.abs(x) % 2 < 1 ? 0 : 1], 0.84, 0.62));
    },
  ];

  return {
    beside,
    onPage: {
      things: [planner, barrier, mixer],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          form(g, "M-6 0L-1.4-14L1.4-14L6 0Z", c(ink.red, 0.92, 0.78), 0.5);
          form(g, "M-3.8-6.4L-2.6-10L2.6-10L3.8-6.4Z", c(ink.cloth, 0.97, 0.88), 0);
          box(g, -8, -1.6, 16, 1.8, c(ink.red, 0.92, 0.7));
        } else (form(g, "M-8-3C-8-12.6 8-12.6 8-3Z", yellow, 0.55), form(g, "M-10-3L11-3L11-1.2L-10-1.2Z", yellow, 0.5), draw(g, "M-1.6-10.4L-1.6-3.2M2-10.4L2-3.2", 0.6));
      }),
      // The hook of a crane, on a long line, looks for something to lift.
      drifts: (i, size) => ({
        half: 13,
        sway: 0,
        draw: (g, turn) => at(g, 0, 0, 0.86 + size * 0.3, () => {
          // The crane is far above.
          for (const [from, to, alpha] of [[-46, -36, 0.25], [-36, -26, 0.55], [-26, -16, 1]]) draw(g, `M0 ${from}L0 ${to}`, 0.6, shine(ink.steel, alpha));
          draw(g, "M0-16L-8 1M0-16L8 1", 0.5);
          disc(g, 0, -16, 1.6, yellow, 0.4);
          if (i % 2) girder(g, -11, 1, 22, 3);
          else for (const r of [0, 1, 2]) box(g, -7, 1 + r * 2.6, 14, 2.3, c(ink.rust, 0.84, 0.62 - r * 0.06));
        }, Math.sin(turn * TAU * 4) * 0.05),
      }),
    },
  };
}
