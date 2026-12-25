import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import { mix } from "../../paint";
import type { Town } from "../town";
import type { District } from "./district";

/** The station is a ring that turns, and its town lies on the inside: how far the ground is from the middle, in metres. */
const RING = 820;
const EYE = { x: 34, y: -42, focus: 260, up: 40 };
/** What the ground looks like from one side to the other: steps up from the water, each so far from the middle and so high. */
const STEPS = [[0, 0], [10, 1], [38, 3], [62, 7], [88, 12], [116, 17], [150, 22]] as const;
const ROOF = 122;
/** The part of the ring that is seen, as angles round it: from under the reader's balcony to where the roof hides the rest. */
const NEAR = 0.115;
const FAR = 1.06;

/** Where the line runs: on posts over the third garden, on the left. */
const TRACK = { x: -78, up: 21 };
/** The second wheel, a long way off. */
const TWIN = { x: 164, y: -94, r: 24, flat: 0.34, turn: -0.3 };

/** One series: a town in orbit. Whoever walks along it long enough comes back to where they began, so it has only one line, and that is a loop. */
export function loopDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, signs, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.94, 0.56);
  const white = c(ink.cloth, 0.97, 0.8);
  const dark = c(ink.line, 0.9, 0.2);
  const air: Rgb = pick([196, 220, 240], [26, 34, 62]);

  /** Where a point of the town falls: `x` to the side, `up` from the ground and `round` along the ring. */
  const see = (x: number, up: number, round: number) => {
    const z = (RING - up) * Math.sin(round);
    return [EYE.x + (EYE.focus * x) / z, EYE.y - (EYE.focus * (RING - (RING - up) * Math.cos(round) - EYE.up)) / z] as const;
  };
  const metre = (round: number) => EYE.focus / (RING * Math.sin(round));
  /** A colour as it is that far away. */
  const away = (tint: Rgb, round: number) => mix(tint, air, 0.06 + 0.66 * smooth((round - NEAR) / (FAR - NEAR)));
  const rgb = (tint: Rgb) => `rgb(${tint.map(Math.round)})`;
  const quad = (g: Pen, colour: string, corners: readonly (readonly [number, number])[]) => {
    g.fillStyle = colour;
    g.beginPath();
    for (const [x, y] of corners) g.lineTo(x, y);
    g.fill();
  };

  const space = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -HIGH, 0, 0);
    for (const [v, tint] of pick([[0, [92, 134, 178]], [1, [176, 206, 230]]] as const, [[0, [8, 12, 26]], [1, [20, 30, 58]]] as const)) G.addColorStop(v, `rgb(${tint})`);
    g.fillStyle = G;
    g.fillRect(from, -HIGH, RIGHT - from, HIGH);
    const q = seeded(61);
    for (let i = 0; i < (RIGHT - from) / 3; i++) box(g, from + q() * (RIGHT - from), -HIGH + q() * HIGH, 0.6 + q() * 0.6, 0.6 + q() * 0.6, `rgba(255,255,255,${(0.2 + q() * 0.7) * pick(0.6, 1)})`);
    // The planet fills the lower windows, with one city on it that is seen from here.
    const [px, py, r] = [-292, -14, 158];
    glow(g, px, py, r * 1.3, pick([190, 226, 250], [80, 150, 220]), 0.6);
    const P = g.createRadialGradient(px + 70, py - 90, 10, px, py, r);
    for (const [v, tint] of pick([[0, [206, 230, 236]], [0.6, [132, 178, 206]], [1, [96, 146, 190]]] as const, [[0, [52, 92, 128]], [0.6, [22, 44, 80]], [1, [12, 22, 48]]] as const)) P.addColorStop(v, `rgb(${tint})`);
    g.save();
    g.beginPath();
    g.arc(px, py, r, 0, TAU);
    g.fillStyle = P;
    g.fill();
    g.clip();
    for (let i = 0; i < 26; i++) disc(g, px - r + q() * r * 2, py - r + q() * r * 1.4, 14 + q() * 34, `rgba(255,255,255,${pick(0.5, 0.09)})`, 0, 1.6 + q() * 3);
    if (!light) glow(g, -196, -72, 30, ink.glare, 0.9);
    for (let i = 0; i < 90; i++) {
      const [a, d] = [q() * TAU, q() ** 1.5 * 26];
      box(g, -196 + Math.cos(a) * d, -72 + Math.sin(a) * d * 0.6, 0.8, 0.8, light ? shine(ink.rust, 0.7) : shine(q() < 0.8 ? ink.lamp : ink.cyan, 0.9));
    }
    g.restore();
    // The other half of the station: the same wheel, turning the other way.
    at(g, TWIN.x, TWIN.y, 1, () => {
      const [rim, shade] = [rgb(pick([236, 240, 246], [150, 164, 190])), rgb(pick([150, 170, 198], [70, 84, 114]))];
      for (const [r, w, colour] of [[TWIN.r, 3.2, shade], [TWIN.r, 2.2, rim]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(0, 0, r, r * TWIN.flat, 0, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * TAU;
        if (isLit(i * 3) || light) box(g, Math.cos(a) * TWIN.r - 0.4, Math.sin(a) * TWIN.r * TWIN.flat - 0.3, 0.8, 0.7, light ? shine([60, 84, 120], 0.6) : "rgb(255,222,160)");
      }
    }, TWIN.turn);
    disc(g, 206, -98, 8, `rgb(${pick([232, 240, 248], [222, 220, 210])})`, 0);
    for (const [dx, dy, d] of [[-2.6, -2, 1.8], [2.4, 2, 2.2], [-1, 3.6, 1.2]] as const) disc(g, 206 + dx, -98 + dy, d, `rgb(${pick([210, 222, 236], [190, 188, 180])})`, 0);
  };
  /** A rib of the glass roof, with the panes between it and the next one. */
  const rib = (g: Pen, round: number, step: number) => {
    const wide = STEPS[6][0];
    const edge = STEPS[6][1];
    const arch = (a: number) => Array.from({ length: 13 }, (_, i) => {
      const u = (i / 12) * Math.PI;
      return see(Math.cos(u) * wide, edge + Math.sin(u) * (ROOF - edge), a);
    });
    const [here, next] = [arch(round), arch(round + step)];
    for (const i of [0, 1, 2, 3, 8, 9, 10, 11]) quad(g, shine(pick([255, 255, 255], [120, 190, 230]), pick(0.13, 0.05) * (1 + (i % 2))), [here[i], here[i + 1], next[i + 1], next[i]]);
    const m = metre(round);
    const line = (points: readonly (readonly [number, number])[], w: number, colour: string) => draw(g, `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`, w, colour);
    line(here, Math.max(0.5, 2.6 * m), rgb(away(pick([222, 230, 240], [92, 110, 138]), round)));
    line(here, Math.max(0.2, 0.7 * m), rgb(away(pick([140, 156, 182], [44, 56, 80]), round)));
    for (const i of [1, 2, 3, 9, 10, 11]) line([here[i], next[i]], Math.max(0.25, 0.8 * m), rgb(away(pick([200, 212, 226], [70, 88, 114]), round)));
  };
  const GREENS: readonly Rgb[] = pick([[142, 190, 124], [166, 204, 132], [118, 176, 126]], [[34, 62, 58], [40, 70, 60], [28, 54, 56]]);
  const WALLS: readonly Rgb[] = pick([[250, 248, 240], [244, 232, 212], [232, 238, 244], [246, 214, 190]], [[88, 96, 120], [104, 92, 104], [78, 92, 118], [98, 78, 88]]);
  const ROOFS: readonly Rgb[] = [ink.red, ink.cyan, ink.sign, ink.violet, ink.rust].map((tint) => mix(tint, [20, 26, 48], pick(0.08, 0.5)));
  /** One stretch of the town, `step` long. */
  const stretch = (g: Pen, round: number, step: number, index: number) => {
    const m = metre(round);
    const next = round + step * 1.06;
    for (const side of [-1, 1]) {
      const at0 = ([x, up]: readonly [number, number], a: number) => see(x * side, up, a);
      // Water in the middle, a promenade beside it, and then one garden over the other.
      quad(g, rgb(away(pick([112, 178, 214], [36, 74, 112]), round)), [at0(STEPS[0], round), at0(STEPS[1], round), at0(STEPS[1], next), at0(STEPS[0], next)]);
      quad(g, rgb(away(pick([240, 232, 214], [84, 82, 96]), round)), [at0(STEPS[1], round), at0([18, 1], round), at0([18, 1], next), at0(STEPS[1], next)]);
      for (let i = 1; i < 6; i++) {
        const [[x1, up1], [x2, up2]] = [i === 1 ? ([18, 1] as const) : STEPS[i], STEPS[i + 1]];
        quad(g, rgb(away(GREENS[(index * 2 + i * (side + 2)) % 3], round)), [at0([x1, up1], round), at0([x2, up1], round), at0([x2, up1], next), at0([x1, up1], next)]);
        quad(g, rgb(away(pick([226, 222, 214], [58, 60, 80]), round)), [at0([x2, up1], round), at0([x2, up2], round), at0([x2, up2], next), at0([x2, up1], next)]);
      }
      const q = seeded(index * 17 + side + 3);
      for (let i = 5; i > 0; i--) for (const half of [0.55, 0.05]) {
        const [[x1, up1], [x2]] = [STEPS[i], STEPS[i + 1]];
        const [kind, u, a, own] = [q(), q(), q(), q()];
        // No house stands in line with the one behind it, or their roofs lie on each other like pancakes.
        const aside = (x1 + 3 + (x2 - x1 - 6) * (((index * 2 + (half > 0.5 ? 1 : 0)) * 0.618 + u * 0.24) % 1)) * side;
        const [x, y] = see(aside, up1, round + step * (half + 0.4 * a));
        if (y - 16 * m > 0) continue;
        // Under the line there are gardens, and before it only low houses, so that nobody lives in its way.
        const toLine = aside - TRACK.x;
        if (kind < 0.6 && Math.abs(toLine) > 9) {
          const [w, h] = [(6 + own * 6) * m, (5 + ((own * 7) % 1) * (toLine > 0 && aside < 0 ? 3 : 11)) * m];
          box(g, x - w / 2, y - h, w, h, rgb(away(WALLS[Math.floor(own * 40) % 4], round)));
          box(g, x + w * 0.2, y - h, w * 0.3, h, shine([20, 26, 60], pick(0.1, 0.2)));
          quad(g, rgb(away(ROOFS[Math.floor(own * 50) % 5], round)), [[x - w * 0.56, y - h], [x - w * 0.34, y - h - 2 * m], [x + w * 0.34, y - h - 2 * m], [x + w * 0.56, y - h]]);
          for (let v = 0; v < Math.floor(h / (3.4 * m)); v++) for (const s of [-0.3, 0, 0.3]) {
            const isOn = isLit(Math.round(own * 90) + v * 3 + s * 10);
            box(g, x + w * s - 0.55 * m, y - h + (1.1 + v * 3.4) * m, 1.1 * m, 1.6 * m, isOn ? (light ? "rgb(255,220,140)" : `rgba(255,214,140,${1 - 0.4 * smooth(round - 0.3)})`) : shine([20, 30, 60], pick(0.4, 0.5)));
          }
        } else for (const [dx, s] of [[-3, 0.7], [1, 1], [4.6, 0.6]]) {
          box(g, x + dx * m - 0.25 * m, y - 3 * s * m, 0.5 * m, 3 * s * m, rgb(away(pick([140, 104, 80], [44, 36, 44]), round)));
          disc(g, x + dx * m, y - 4.6 * s * m, 2.7 * s * m, rgb(away(mix(GREENS[Math.floor(own * 30) % 3], [20, 70, 60], 0.36), round)), 0);
        }
      }
      if (index % 2 === 0) {
        const [x, y] = at0([17, 1], round);
        lamp(g, x, y - 5 * m, Math.max(0.35, 0.6 * m), ink.lamp, light ? 0 : 1, 6 * m + 1);
        box(g, x - 0.2 * m, y - 5 * m, 0.4 * m, 5 * m, dark);
      }
    }
    if (index % 6 === 3) {
      // A bridge over the water, for those who live on the other side.
      const [[x1, y1], [x2]] = [see(-20, 1, round), see(20, 1, round)];
      const up = 7 * m;
      g.strokeStyle = rgb(away(pick([250, 244, 230], [150, 140, 150]), round));
      g.lineWidth = Math.max(0.6, 1.8 * m);
      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo((x1 + x2) / 2, y1 - up * 2, x2, y1);
      g.stroke();
    }
  };
  const track = (g: Pen, a: number, b: number) => {
    const m = metre(a);
    const [[x1, y1], [x2, y2]] = [see(TRACK.x, TRACK.up, a), see(TRACK.x, TRACK.up, b)];
    const foot = see(TRACK.x, 7, a)[1];
    box(g, x1 - 0.5 * m, y1, m, foot - y1, rgb(away(pick([214, 220, 230], [84, 98, 124]), a)));
    draw(g, `M${x1} ${y1}L${x2} ${y2}`, Math.max(0.5, 1.4 * m), rgb(away(pick([255, 255, 255], [150, 170, 196]), a)));
  };
  const balcony = (g: Pen, from: number) => {
    // Where the reader stands: a floor, a rail, and who else has come out to look.
    box(g, from, -4, RIGHT - from, 4, c(ink.steel, 0.9, 0.34));
    box(g, from, -4.6, RIGHT - from, 1, white);
    const rail = c(ink.line, 0.8, 0.6);
    for (const y of [-16, -10.6]) box(g, from, y, RIGHT - from, y < -12 ? 1.2 : 0.5, rail);
    for (let x = Math.ceil(from / 21) * 21; x < RIGHT; x += 21) box(g, x, -16, 1, 12, rail);
    for (const x of [-232, 154, 196]) if (x > from) {
      plate(g, x - 7, -9.4, 14, 5.4, 1.4, white, 0.5);
      for (let i = 0; i < 7; i++) disc(g, x - 5.4 + i * 1.8, -10.4 - (i % 3), 2, c(ink.green, 0.8, 0.56), 0);
      for (const dx of [-4, 1, 5]) disc(g, x + dx, -12.6, 0.8, c(dx ? ink.red : ink.sign, 0.95, 0.9), 0);
    }
    somebody(g, 112, -4, 17, { coat: ink.sign, legs: ink.steel, hat: "bun" }, { near: 1.2 });
    somebody(g, 122, -4, 12, { coat: ink.cyan, legs: ink.steel }, { near: 1.9 });
    somebody(g, -118, -4, -17, { coat: ink.violet, legs: ink.steel, hat: "cap" }, { near: 0.6 });
    people.traveller(g, -62, -4, 17, { near: 1.1, far: 0.1 });
    town.cat.asleep(g, 24, -16, 0.72);
    signs.along(g, { x: 190, y: -36, says: "INFINITE LOOP", size: 7.4, ink: ink.cyan, isOn: true });
    draw(g, "M160-30L160-4M220-30L220-4", 1.4, rail);
    signs.along(g, { x: 190, y: -24.4, says: "5.2 km \u21BA", size: 5.4, ink: ink.sign, isOn: true });
  };
  const beside: District["beside"] = {
    view: (g, from) => {
      g.save();
      g.beginPath();
      g.rect(from, -HIGH - 4, RIGHT - from, HIGH + 2);
      g.clip();
      space(g, from);
      const step = 0.024;
      const all = Math.floor((FAR - NEAR) / step);
      for (let i = all; i >= 0; i--) {
        const round = NEAR + i * step * (0.4 + (0.6 * i) / all);
        const next = NEAR + (i + 1) * step * (0.4 + (0.6 * (i + 1)) / all);
        if (i % 4 === 0) rib(g, round, NEAR + (i + 4) * step * (0.4 + (0.6 * (i + 4)) / all) - round);
        stretch(g, round, next - round, i);
        track(g, round, next);
      }
      g.restore();
      balcony(g, from);
    },
    moves: (g, t) => {
      const turn = t / 60;
      // The far wheel is seen to turn by its spokes, and by the ship that has just left its hub.
      at(g, TWIN.x, TWIN.y, 1, () => {
        const spoke = rgb(pick([176, 192, 214], [96, 112, 142]));
        for (let i = 0; i < 6; i++) {
          const a = -turn * TAU * 2 + (i / 6) * TAU;
          draw(g, `M0 0L${(Math.cos(a) * (TWIN.r - 1)).toFixed(2)} ${(Math.sin(a) * (TWIN.r - 1) * TWIN.flat).toFixed(2)}`, 0.7, spoke);
        }
        disc(g, 0, 0, 3.2, rgb(pick([236, 240, 246], [168, 180, 204])), 0.4, 2.2);
        lamp(g, 0, 0, 0.9, ink.red, 1, 7);
      }, TWIN.turn);
      // The line goes up the town and out of sight, where it goes on: after a while the same train comes back from below.
      const u = (turn * 2) % 1;
      const first = NEAR + u * (FAR - NEAR + 0.1);
      for (let i = 5; i >= 0; i--) {
        const a = first - i * 0.026;
        if (a < NEAR + 0.01 || a > FAR - 0.05) continue;
        const [m, [x1, y1], [x2, y2]] = [metre(a), see(TRACK.x, TRACK.up + 3.4, a), see(TRACK.x, TRACK.up + 3.4, a + 0.022)];
        draw(g, `M${x1} ${y1}L${x2} ${y2}`, Math.max(1.2, 4.6 * m), rgb(away(pick([222, 74, 64], [236, 98, 84]), a)));
        draw(g, `M${x1} ${y1 - 0.8 * m}L${x2} ${y2 - 0.8 * m}`, Math.max(0.4, 1.4 * m), light ? "rgba(255,255,255,.95)" : "rgba(255,226,170,.95)");
      }
      // High over the water one weighs next to nothing, and may fly on wings of one's own.
      for (const [i, tint] of [ink.sign, ink.red, ink.cloth].entries()) {
        const v = (turn * (1 + (i % 2)) + i * 0.37) % 1;
        const [x, y, s] = [EYE.x - 70 + v * 150 * (i % 2 ? 1 : -1) + (i % 2 ? 0 : 150), -76 - i * 11 + Math.sin(v * TAU) * 7, 0.8 - i * 0.14];
        g.globalAlpha = smooth(v * 8) * smooth((1 - v) * 8);
        at(g, x, y, s * (i % 2 ? 1 : -1), () => {
          g.scale(1, i % 2 ? 1 : -1);
          form(g, "M8 0L-6-6L-3 0L-6 6Z", c(tint, 0.95, 0.86), 0.4);
          draw(g, "M-6 1.6L4 1.6", 1.3, dark);
        });
      }
      const paper = afar.adrift(turn, 0.5, [-60, -30], [120, -104]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards: work outside, where nothing weighs anything ──
  const suit = (g: Pen, wave: number) => {
    plate(g, -8.6, -24, 5, 13, 1.6, c(ink.steel, 0.9, 0.5), 0.5);
    draw(g, "M-1.6-10L-3-3L-5 0M2-10L4-4L3.4 0", 4.6);
    draw(g, "M-1.6-10L-3-3L-5 0M2-10L4-4L3.4 0", 3.5, white);
    plate(g, -4.6, -23.4, 9.6, 14.6, 3, white, 0.6);
    draw(g, `M3.4-20L8-${17 + wave * 4}L12-${19 + wave * 9}`, 3.8);
    draw(g, `M3.4-20L8-${17 + wave * 4}L12-${19 + wave * 9}`, 2.8, white);
    box(g, -2.6, -18, 5.4, 3.4, c(ink.line, 0.8, 0.3));
    for (const [x, tint] of [[-1.8, ink.red], [0, ink.green], [1.6, ink.sign]] as const) box(g, x, -17.2, 1, 1, `rgb(${tint})`);
    disc(g, 0.4, -28, 6, white, 0.6);
    disc(g, 1.8, -28, 4.3, light ? c(ink.line, 0.86) : shine(ink.cyan, 0.8), 0.45, 3.8);
    draw(g, "M3-30.4Q4.6-29.8 4.8-28", 0.8, "rgba(255,255,255,.85)");
    box(g, -4.6, -12.4, 9.6, 1.2, c(ink.red, 0.92, 0.8));
  };
  const cleaner = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Somebody has to do the windows, and does them in boots that stick to the wall.
    plate(g, 4, -38, 22, 38, 3, c(ink.steel, 0.92, 0.5), 0.6);
    const pane = light ? "rgb(150,190,220)" : "rgb(16,26,52)";
    plate(g, 7, -34, 16, 27, 4, pane, 0.6);
    const down = (Math.sin(since * 2.4 - 1.4) * 0.5 + 0.5) * on;
    const y = -29 + down * 15;
    pens.inside(g, "M11-34L19-34Q23-34 23-30L23-11Q23-7 19-7L11-7Q7-7 7-11L7-30Q7-34 11-34Z", () => {
      // What is not clean yet, and what one sees where it is.
      for (const [dx, dy, r] of [[10, -14, 5], [18, -11, 6], [14, -21, 5], [20, -25, 4]]) disc(g, dx, dy, r, shine(pick([110, 120, 140], [120, 130, 150]), 0.24), 0);
      box(g, 7, -34, 16, y + 34, pane);
      for (const [dx, dy] of [[10, -31], [16, -28], [20, -31.6], [12.4, -25]]) if (dy < y) disc(g, dx, dy, 0.6, "#fff", 0);
      draw(g, "M9-24L17-33", 1.2, "rgba(255,255,255,.4)");
    });
    for (const dx of [6, 24]) for (const dy of [-36, -4]) disc(g, dx, dy, 0.6, dark, 0);
    at(g, -9, -1.6, 1, () => {
      suit(g, 0.5 - down * 0.8);
      for (const dx of [-5, 3.4]) plate(g, dx - 2.6, -0.8, 6, 2.4, 0.8, c(ink.red, 0.92, 0.8), 0.4);
    });
    draw(g, `M3.4-${19 + (0.5 - down * 0.8) * 9}L9 ${y}`, 0.9, steel);
    plate(g, 7.6, y - 0.8, 14.6, 1.8, 0.6, c(ink.sign, 0.94, 0.8), 0.4);
    // The water stays in one piece, wherever it is let go of.
    for (const [dx, dy, r] of [[-22, -20, 2.4], [-19, -27, 1.3], [-24.4, -11, 1.6]]) (disc(g, dx, dy + Math.sin(since * 2 + dx) * on, r, light ? c(ink.cyan, 0.5) : shine(ink.cyan, 0.5), 0.35), disc(g, dx - r * 0.3, dy + Math.sin(since * 2 + dx) * on - r * 0.3, r * 0.26, "#fff", 0));
  });
  const arm = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // The long arm hands over the next piece of the ring.
    const sway = Math.sin(since * 1.4) * on;
    plate(g, -18, -6, 13, 6, 1.6, steel, 0.6);
    const [ex, ey, hx, hy] = [-20 + sway * 2, -29, 4 + sway * 4, -36 - on * 2];
    for (const [w, colour] of [[4.4, undefined], [3.2, white]] as const) draw(g, `M-11.6-6L${ex} ${ey}L${hx} ${hy}`, w, colour);
    for (const [px, py] of [[-11.6, -7], [ex, ey], [hx, hy]]) disc(g, px, py, 2.6, c(ink.sign, 0.94, 0.8), 0.5);
    draw(g, `M${hx} ${hy}L${hx} ${hy + 6}M${hx - 5} ${hy + 6}L${hx + 5} ${hy + 6}`, 1.2, steel);
    at(g, hx, hy + 6, 1, () => {
      form(g, "M-11 0L11 0L14 13L-14 13Z", white, 0.6);
      box(g, -12.8, 8, 25.6, 1.6, c(ink.red, 0.92, 0.8));
      for (const dx of [-7, 0, 7]) (plate(g, dx - 2, 2.4, 4, 3.6, 1, isLit(dx + 20) ? (light ? c(ink.cyan, 0.8) : "#ffe2ac") : dark, 0.35));
    });
    for (const dx of [6, 14]) box(g, dx - 1, -3, 2, 3, steel);
  });
  const thrower = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // In a house that turns nothing falls straight down: whoever throws a ball far enough ahead can catch it again.
    const way = (u: number) => {
      const a = -0.2 - u * 5.4;
      const r = 14.5 * (1 - Math.abs(u - 0.5) * 0.16);
      return [1 + Math.cos(a) * r * 1.16, -23.4 + Math.sin(a) * r] as const;
    };
    for (let i = 1; i < 19; i++) disc(g, ...way(i / 19), 0.62, shine(light ? ink.line : ink.cloth, 0.34 + (i / 19) * 0.4), 0);
    const [[sx, sy], [ex, ey]] = [way(0.96), way(1)];
    at(g, ex, ey, 1, () => draw(g, "M-3-2L0 0L-3 2", 0.9, shine(light ? ink.line : ink.cloth, 0.74)), Math.atan2(ey - sy, ex - sx));
    const [bx, by] = way(on > 0.02 ? (since * 0.62) % 1 : 0.3);
    disc(g, bx, by, 3.3, c(ink.red, 0.94, 0.86), 0.5);
    draw(g, `M${bx - 2.8} ${by - 0.8}Q${bx} ${by + 1.6} ${bx + 2.8} ${by - 0.8}`, 0.7, white);
    somebody(g, 0, 0, 22, { coat: ink.sign, legs: ink.cyan, hair: [150, 84, 40] }, { near: 1.1 + on * 0.3, far: 1.3, step: 0.4 });
    // The floor goes up on both sides, a little more than one is used to.
    for (const side of [-1, 1]) draw(g, `M${side * 9} -.2Q${side * 18} -.8 ${side * 25} -4.4`, 1.5, steel);
    plate(g, -24.4, -13, 2.4, 8.6, 1, white, 0.4);
    lamp(g, -23.2, -14.6, 1.7, ink.lamp, 1, 10);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // The rail that everybody outside holds on to, with one hook on it.
      for (const x of [-22, 0, 22]) box(g, x - 0.8, -4, 1.6, 4, steel);
      plate(g, -26, -5.4, 52, 2, 1, c(ink.sign, 0.94, 0.78), 0.45);
      g.strokeStyle = c(ink.red, 0.92, 0.84);
      g.lineWidth = 1.1;
      g.beginPath();
      g.ellipse(10, -3.6, 1.8, 2.8, 0, 0, TAU);
      g.stroke();
    },
    (g) => {
      for (let i = 0; i < 6; i++) (plate(g, -25 + i * 8.6, -5.6, 7.6, 4.2, 0.4, c(ink.cyan, 0.6, 0.42), 0.45), draw(g, `M${-22.4 + i * 8.6}-5.6l0 4.2M${-19.8 + i * 8.6}-5.6l0 4.2M${-25 + i * 8.6}-3.5l7.6 0`, 0.3, "rgba(255,255,255,.6)"));
      box(g, -25, -1.2, 50, 1.2, steel);
    },
    (g) => {
      // Tools stay where one lets go of them.
      at(g, -14, -3.4, 1, () => form(g, "M-8-1L3-1C4-3 7-3.4 8.6-2L5.8-.6L5.8.8L8.6 2.2C7 3.6 4 3.2 3 1.2L-8 1.2Z", white, 0.5), -0.1);
      for (const [x, y] of [[4, -4.4], [10, -2.6]]) (disc(g, x, y, 1.9, c(ink.sign, 0.94, 0.8), 0.45), disc(g, x, y, 0.8, dark, 0));
      at(g, 20, -3.6, 1, () => (plate(g, -5, -1.2, 7, 2.4, 1.1, c(ink.red, 0.9, 0.76), 0.45), box(g, 2, -0.5, 4, 1, steel)), 0.2);
    },
  ];
  return {
    beside,
    onPage: {
      things: [cleaner, arm, thrower],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // The wheel that keeps the ring from tumbling.
          form(g, "M-3.4 0L0-3.4L3.4 0Z", steel, 0.45);
          disc(g, 0, -9.4, 6, "rgba(0,0,0,0)", 1.1);
          for (const [rx, ry, turn, tint] of [[6, 2, 0.4, ink.sign], [6, 2.2, -1.2, ink.cyan]] as const) {
            g.strokeStyle = light ? c(tint, 0.95) : shine(tint, 0.95);
            g.lineWidth = 1.1;
            g.beginPath();
            g.ellipse(0, -9.4, rx, ry, turn, 0, TAU);
            g.stroke();
          }
          disc(g, 0, -9.4, 1.5, c(ink.red, 0.94, 0.82), 0.4);
          return;
        }
        // The wheel of an airlock. It is turned the way it says, and never in a hurry.
        plate(g, -8, -16, 16, 16, 2.4, white, 0.5);
        for (const [dx, dy] of [[-6.2, -14.2], [6.2, -14.2], [-6.2, -1.8], [6.2, -1.8]]) disc(g, dx, dy, 0.7, steel, 0);
        disc(g, 0, -8, 5.6, "rgba(0,0,0,0)", 2.4);
        g.strokeStyle = c(ink.red, 0.94, 0.82);
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(0, -8, 5.6, 0, TAU);
        g.stroke();
        for (const a of [0.4, 0.4 + TAU / 3, 0.4 + (TAU * 2) / 3]) draw(g, `M0-8L${Math.cos(a) * 5.4} ${-8 + Math.sin(a) * 5.4}`, 1, c(ink.red, 0.94, 0.82));
        disc(g, 0, -8, 1.3, dark, 0.3);
        disc(g, 4.4, -12, 1.1, c(ink.sign, 0.95, 0.84), 0.35);
        lamp(g, 0, -14.5, 0.7, ink.green, 1, 5);
      }),
      // A cabin on its way down, under what holds it up.
      drifts: (i, size) => ({
        half: 9,
        sway: 5,
        draw: (g, turn) => at(g, 0, 0, 0.9 + size * 0.24, () => {
          draw(g, "M-7.6-7L-1.6 4M7.6-7L1.6 4M-2.6-8L-.6 4M2.6-8L.6 4", 0.35);
          form(g, "M-8-7C-8-17 8-17 8-7C6-9 4-9 2.6-7.6C1-9-1-9-2.6-7.6C-4-9-6-9-8-7Z", c([ink.red, ink.sign, ink.cyan][i % 3], 0.92, 0.74), 0.5);
          form(g, "M-2.6-7.6C-2.8-12-1-14.4 0-14.4C1-14.4 2.8-12 2.6-7.6C1-9-1-9-2.6-7.6Z", white, 0.4);
          form(g, "M-1.8 4L1.8 4L4 10L-4 10Z", white, 0.5);
          form(g, "M-4 10L4 10C3 11.6-3 11.6-4 10Z", c(ink.rust, 0.86, 0.6), 0.4);
          disc(g, 0, 7, 1, light ? c(ink.line, 0.8) : "#ffe2ac", 0.3);
        }, Math.sin(turn * TAU * 4 + i) * 0.1),
      }),
    },
  };
}
