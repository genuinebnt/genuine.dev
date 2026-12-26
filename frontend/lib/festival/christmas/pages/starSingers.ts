import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES, COLOURED } from "../../props";
import { PICTURE_LOOP } from "../../stage";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the walls end and the snow of the street begins. */
const FOOT = -11;
/** A house is this wide, its door is this far from its left side, and between two houses a lane goes off. */
const HOUSE = { w: 128, lane: 24, door: 56, doorW: 28, doorH: 52 };
const houseAt = (i: number) => -190 + i * (HOUSE.w + HOUSE.lane);
/** A minute of the story begins when the bell is rung at the first door, and that is so long ago when the picture is first seen: they sing already. */
const BEFORE = 2.8;
/** The two doors they sing at: when they knock, when the door is open, when their star stays there, and when the door shuts again. */
const DOORS = [
  { house: 1, knocks: 0, opens: 0.5, star: 14.4, shuts: 17 },
  { house: 2, knocks: 22, opens: 23, star: 39, shuts: 52.4 },
] as const;
const doorX = (i: number) => houseAt(i) + HOUSE.door;
/** They stand between the two doors, sing to the one at the left, turn round and sing to the one at the right. Then they leave, and come back round the corner of the house before. */
const TURNS = 17.8;
const RUNS = { from: 18.2, takes: 3.2 };
const LEAVES = { from: 42.6, takes: 5.8, far: 172 };
const COMES = { from: 49.6, takes: 7.4, far: 232 };
const CORNER = houseAt(0) + HOUSE.w;
/** The cat lies in wait over the second door. */
const CAT = { x: houseAt(2) + 65, y: -86.4 };

/** Everybody of the group: how tall, and where they stand. The child with the bell is always the one next to the door, and runs from one to the other. `last` is how many go before them on their way here, and `out` on their way on. */
const GROUP = [
  { s: 41, x: 107, last: 2, out: 3 },
  { s: 30, x: 61, runsTo: 163, last: 4, out: 0 },
  { s: 44, x: 131, last: 1, out: 2 },
  { s: 34, x: 84, last: 3, out: 4 },
  { s: 39, x: 151, last: 0, out: 1 },
] as const;
/** Between two seconds: 0 before, 1 after. */
const since = (t: number, from: number, takes: number) => smooth((t - from) / takes);

/** Series, one of them: the star singers go from door to door, and each door is the next part. */
export const starSingers: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, upright, pens, sky, stars, somebody, pool, wool, fir, white, window, snowOn, snowfield, flakes, cord, star } = festive(look);
  const { form, draw, disc, plate, at, label, inside } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  /** By day no lamp burns: then there is only glass in it. */
  const LAMPLIGHT = light ? c(ink.cream, 0.8) : "rgb(255,212,136)";
  const dark: Rgb = pick([86, 100, 158], [10, 12, 34]);
  const WALLS: readonly Rgb[] = [mix(ink.cream, ink.gold, 0.4), ink.brick, mix(ink.blue, ink.cream, 0.3), mix(ink.pine, ink.cream, 0.36), mix(ink.plum, ink.cream, 0.3), mix(ink.stone, ink.cream, 0.4)];
  const PAINTS: readonly Rgb[] = [ink.red, ink.pine, ink.plum, ink.red, ink.blue, ink.pine];
  /** Three kings, the one who carries the bell, and a big sister who makes sure that nobody gets lost. */
  const evening = (colour: Rgb): Rgb => (light ? colour : mix(colour, [20, 24, 62], 0.26));
  const CLOTHES: readonly (Clothes & { cloak?: Rgb; isKing?: true })[] = [
    { coat: evening(ink.cloth), legs: ink.bark, hair: [150, 92, 50], skirt: true, cloak: evening([188, 44, 60]), isKing: true },
    { coat: evening([98, 128, 76]), legs: ink.bark, hat: "bobble", hatInk: [206, 96, 60], scarf: ink.cream },
    { coat: evening([70, 74, 120]), legs: ink.line, hair: [196, 150, 84], hat: "bun", scarf: [222, 150, 60] },
    { coat: evening([208, 158, 70]), legs: ink.line, hair: [40, 34, 40], skirt: true, cloak: evening([46, 96, 150]), isKing: true },
    { coat: evening([130, 78, 140]), legs: ink.bark, hair: [120, 74, 44], skirt: true, cloak: evening([40, 116, 96]), isKing: true },
  ];

  const wreath = (g: Pen, x: number, y: number, r: number, seed: number) => {
    const q = seeded(seed);
    const [near, far] = [c(ink.pine, 0.96, 0.8), c(mix(ink.pine, [20, 50, 44], 0.4), 0.96, 0.8)];
    g.lineWidth = 0.8;
    for (const [i, colour] of [near, far].entries()) {
      g.strokeStyle = colour;
      g.beginPath();
      for (let n = i * 40; n < 50 + i * 40; n++) {
        const [a, k] = [q() * TAU, r * (0.72 + q() * 0.3)];
        const b = a + 1.1 + q() * 0.8;
        const [px, py] = [x + Math.cos(a) * k, y + Math.sin(a) * k];
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(b) * r * 0.42, py + Math.sin(b) * r * 0.42);
      }
      g.stroke();
    }
    for (let i = 0; i < 6; i++) disc(g, x + Math.cos((i / 6) * TAU + 0.4) * r * 0.86, y + Math.sin((i / 6) * TAU + 0.4) * r * 0.86, r * 0.13, c(ink.red, 0.96, 0.84), 0.2);
    at(g, x, y + r * 0.9, r / 8, () => form(g, "M0 0C-5-4-6 3 0 0C6 3 5-4 0 0ZM0 0L-2.6 5L-.4 4ZM0 0L2.6 5L.4 4Z", c(ink.red, 0.96, 0.84), 0.4));
  };
  /** The lamp beside a door, and under it the number of the house. */
  const lantern = (g: Pen, x: number, y: number, number: number) => {
    draw(g, `M${x - 7} ${y - 9}L${x} ${y - 9}L${x} ${y - 6}`, 0.9, c(ink.line, 0.9, 0.4));
    if (!light) glow(g, x, y, 24, ink.lamp, 0.34);
    form(g, `M${x - 3} ${y - 4}L${x + 3} ${y - 4}L${x + 2.2} ${y + 5}L${x - 2.2} ${y + 5}Z`, light ? LAMPLIGHT : "rgb(226,176,108)", 0.6);
    form(g, `M${x - 4.4} ${y - 4}L${x} ${y - 7.6}L${x + 4.4} ${y - 4}Z`, c(ink.line, 0.9, 0.4), 0.5);
    snowOn(g, `M${x - 3.6} ${y - 4.8}L${x} ${y - 7.6}L${x + 3.6} ${y - 4.8}`, 1.4);
    plate(g, x - 4.4, y + 9, 8.8, 6.6, 0.9, c([52, 84, 140], 0.95, 0.66), 0.5);
    label(g, String(number), x, y + 12.4, 5, light ? "#fff" : "rgb(214,220,236)", "800 {} ui-serif, Georgia, serif");
  };

  // ── A lane between two houses, and what one sees of the town through it ──
  const lane = (g: Pen, x: number, seed: number) => {
    const { lane: w } = HOUSE;
    inside(g, `M${x} -126L${x + w} -126L${x + w} ${FOOT + 1}L${x} ${FOOT + 1}Z`, () => {
      box(g, x, -126, w, 126, upright(g, -126, FOOT, pick([206, 222, 242], [44, 54, 104]), [[0, 1], [1, 1]]));
      stars(g, x, x + w, -70);
      // At its end is a church, and before it one small house where they are still up.
      const [m, q] = [x + w / 2, seeded(seed)];
      const [far, nearer] = light ? ["rgb(178,198,228)", "rgb(152,174,212)"] : ["rgb(34,44,90)", "rgb(24,30,66)"];
      const spire = m + (q() - 0.5) * 5;
      form(g, `M${spire - 3.4} ${FOOT}L${spire - 3.4}-78L${spire}-104L${spire + 3.4}-78L${spire + 3.4} ${FOOT}Z`, far, 0);
      box(g, spire - 0.8, -74, 1.6, 3.4, light ? "rgb(214,226,244)" : "rgba(255,206,130,.55)");
      form(g, `M${m - 6} ${FOOT}L${m - 6}-38L${m}-48L${m + 6}-38L${m + 6} ${FOOT}Z`, nearer, 0);
      draw(g, `M${m - 6.6}-37.6L${m}-48L${m + 6.6}-37.6`, 1.6, light ? "#fff" : "rgb(150,166,206)");
      for (const [a, b] of [[-3.6, -36], [1, -36], [-3.6, -28], [1, -28]]) box(g, m + a, b, 2.6, 3.8, light ? "rgb(214,226,244)" : a < 0 && b > -30 ? "rgb(40,48,92)" : "rgba(255,206,130,.8)");
      form(g, `M${x} ${FOOT + 1}L${x + 9} ${FOOT - 5}L${x + 16} ${FOOT - 5}L${x + w} ${FOOT + 1}Z`, light ? "rgb(228,236,250)" : "rgb(96,112,160)", 0);
      // The sides of the two houses go back into it, and lie in the shadow.
      const side = light ? "rgb(150,152,186)" : "rgb(26,28,58)";
      form(g, `M${x} -126L${x + 5}-118L${x + 5} ${FOOT - 3}L${x} ${FOOT + 1}Z`, side, 0);
      form(g, `M${x + w} -126L${x + w - 5}-118L${x + w - 5} ${FOOT - 3}L${x + w} ${FOOT + 1}Z`, light ? "rgb(184,186,212)" : "rgb(34,36,70)", 0);
    });
  };

  // ── A house, from the step to the first floor; the rest is above the picture ──
  const front = (g: Pen, x: number, i: number) => {
    const n = ((i % 6) + 6) % 6;
    const { w, door, doorW, doorH } = HOUSE;
    const plinth = FOOT - 8;
    const [wall, paint] = [WALLS[n], PAINTS[n]];
    box(g, x, -124, w, 124 + FOOT, c(wall, 0.82, 0.34));
    const q = seeded(n * 5 + 1);
    // Bricks where the plaster has gone, or boards, or beams that end on the plinth.
    if (n % 3 === 1) for (let r = 0; r < 18; r++) for (let k = 0; k < 11; k++) draw(g, `M${x + 1 + k * 12 + (r % 2) * 6} ${-120 + r * 6}l${Math.min(11, Math.max(0, w - 2 - k * 12 - (r % 2) * 6))} 0`, 0.45, shine(ink.cream, light ? 0.44 : 0.1));
    else if (n % 3 === 2) for (let y = -120; y < plinth; y += 6.6) draw(g, `M${x} ${y}L${x + w} ${y}`, 0.5, shine(ink.line, light ? 0.2 : 0.2));
    else for (const d of [`M${x} -124L${x + 3.6} -124L${x + 3.6} ${plinth}L${x} ${plinth}Z`, `M${x + w - 3.6} -124L${x + w} -124L${x + w} ${plinth}L${x + w - 3.6} ${plinth}Z`, `M${x} -80L${x + w} -80L${x + w} -76.4L${x} -76.4Z`, `M${x + 3} -72L${x + 6} -74L${x + 27} -46L${x + 24} -44Z`, `M${x + w - 3} -72L${x + w - 6} -74L${x + w - 27} -46L${x + w - 24} -44Z`]) form(g, d, c(ink.bark, 0.92, 0.5), 0);
    box(g, x, plinth, w, 8, c(ink.stone, 0.74, 0.32));
    for (let k = 0; k < 8; k++) draw(g, `M${x + 5 + k * 16 + q() * 4} ${plinth}l0 8`, 0.5, shine(ink.line, 0.24));
    // The windows of the floor above, with their sills.
    for (const v of [12, 53, 94]) {
      const isCats = i === DOORS[1].house && v === 53;
      const on = isCats || q() < 0.6;
      window(g, x + v, -112, 24, 26, on ? 0.56 : 0.08);
      if (on) form(g, `M${x + v} -112L${x + v + 9} -112C${x + v + 8} -104 ${x + v + 4} -98 ${x + v} -96ZM${x + v + 24} -112L${x + v + 15} -112C${x + v + 16} -104 ${x + v + 20} -98 ${x + v + 24} -96Z`, c(ink.cloth, 0.95, 0.5), 0.3);
      box(g, x + v, -112, 24, 2.4, shine([60, 56, 110], light ? 0.26 : 0.4));
      for (const a of isCats ? [v - 1, v + 22.8] : [v - 1, v + 11.2, v + 22.8]) box(g, x + a, -113, 2, 28, c(ink.cream, 1, 0.5));
      for (const y of isCats ? [-113, -86.4] : [-113, -100, -86.4]) box(g, x + v - 1, y, 26, 1.8, c(ink.cream, 1, 0.5));
      for (const s of [-1, 1]) plate(g, x + v + (s < 0 ? -11 : 25), -113, 10, 28, 0.6, c(paint, 0.86, 0.44), 0.5);
      box(g, x + v - 2, -83, 26, 2, shine([60, 56, 110], light ? 0.2 : 0.3));
      snowOn(g, `M${x + v - 3} -84L${x + v + 27} -84`, 2.6);
    }
    // One long window below with a candle arch in it, or a narrow one with a star.
    if (n % 2 === 0) {
      const wx = x + 5;
      window(g, wx, -60, 40, 30, 0.72);
      for (const a of [wx - 1.4, wx + 19, wx + 39.4]) box(g, a, -61.4, 2.2, 32, c(ink.cream, 1, 0.5));
      for (const y of [-61.4, -50, -31]) box(g, wx - 1.4, y, 43, 2.2, c(ink.cream, 1, 0.5));
      // It stands on the sill before the bars, and its candles stand on it.
      const arch = (u: number) => [wx + 5 + 30 * u, -33 - Math.sin(u * Math.PI) * 9] as const;
      draw(g, `M${wx + 5} -31.6L${wx + 35} -31.6M${wx + 5} -31.6L${wx + 5} -33${Array.from({ length: 16 }, (_, k) => `L${arch((k + 1) / 16).map((a) => a.toFixed(1)).join(" ")}`).join("")}L${wx + 35} -31.6`, 1.3, c(ink.bark, 0.95, 0.3));
      for (const u of [0.02, 0.21, 0.4, 0.6, 0.79, 0.98]) {
        const [cx, cy] = arch(u);
        box(g, cx - 0.8, cy - 4.2, 1.6, 4, c(ink.cream, 1, 0.94));
        if (light) draw(g, `M${cx} ${cy - 4.2}l0-1`, 0.4);
        else (glow(g, cx, cy - 5.6, 6, ink.lamp, 0.6), disc(g, cx, cy - 5.8, 0.9, "rgb(255,196,96)", 0, 1.6));
      }
      snowOn(g, `M${wx - 3} -27.8L${wx + 43} -27.8`, 2.8);
    } else {
      const wx = x + 105;
      window(g, wx, -58, 17, 28, 0.66);
      star(g, wx + 8.5, -44.6, 6, c(ink.red, 0.95, 0.8), 0, 0.5);
      for (const a of [wx - 1.4, wx + 16.4]) box(g, a, -59.4, 2.2, 31, c(ink.cream, 1, 0.5));
      for (const y of [-59.4, -30]) box(g, wx - 1.4, y, 20, 2.2, c(ink.cream, 1, 0.5));
      snowOn(g, `M${wx - 3} -27L${wx + 20} -27`, 2.8);
      pool(g, x + 20, FOOT + 1, 16, dark, pick(0.34, 0.5), 3);
      plate(g, x + 14, FOOT - 11, 20, 12, 0.8, wood(0.9), 0.6);
      box(g, x + 14.4, FOOT - 8, 19.2, 0.6, shine(ink.bark, 0.6));
      fir(g, seeded(n + 40), x + 24, FOOT - 10, 38, pick(0.84, 0.5));
    }
    // The doorway: a frame with a small roof that throws its shadow on the wall, and a step that somebody has swept.
    const dx = x + door;
    const lintel = -doorH + FOOT - 4;
    form(g, `M${dx - 14} ${lintel + 3}L${dx + doorW + 4} ${lintel + 3}L${dx + doorW + 4} ${lintel + 8}L${dx - 6} ${lintel + 8}L${dx - 8} ${FOOT}L${dx - 4} ${FOOT}L${dx - 4} ${lintel}Z`, shine([60, 56, 120], light ? 0.26 : 0.32), 0);
    plate(g, dx - 4, lintel, doorW + 8, doorH + 4, 0.8, c(ink.cream, 1, 0.52), 0.7);
    form(g, `M${dx - 10} ${lintel}L${dx + doorW / 2} ${lintel - 11}L${dx + doorW + 10} ${lintel}Z`, c(paint, 0.92, 0.46), 0.7);
    snowOn(g, `M${dx - 9} ${lintel - 0.6}L${dx + doorW / 2} ${lintel - 11}L${dx + doorW + 9} ${lintel - 0.6}`, 3);
    lantern(g, dx + doorW + 12, -46, i + 9);
    plate(g, dx - 8, FOOT - 1, doorW + 16, 4.4, 0.8, c(ink.stone, 1, 0.5), 0.5);
    // A pipe down the edge.
    box(g, x + w - 3, -124, 2.4, 113, c(ink.stone, 0.7, 0.3));
  };
  /** A door that swings into the house, and those who come to it. `open` from 0 to 1, `waves` when it is time to say goodbye. */
  const door = (g: Pen, i: number, open: number, waves: number, t: number) => {
    const n = ((i % 6) + 6) % 6;
    const { doorW, doorH } = HOUSE;
    const [dx, y] = [doorX(i), -doorH + FOOT];
    // The youngest of the house stands behind the door leaf and comes out to the edge of the step when it is wide open.
    const out = smooth((open - 0.86) / 0.14);
    // Everybody looks to where the singers are: before the first door they stand at its right, before the second one at its left.
    const way = i < DOORS[1].house ? 1 : -1;
    const grown = way > 0 ? 9.5 : 18.5;
    const youngest = () => somebody(g, dx + (way > 0 ? 20 + out * 3 : 14 - out * 4), FOOT + out * 1.4, 25 * way, { ...wool[(n + 3) % 7], hat: undefined, scarf: undefined, skirt: undefined }, { near: 0.9 + waves * (0.9 + Math.sin(t * TAU + 1) * 0.2), far: 0.8, step: 0.2 + out * (1 - out) * 2 });
    if (open > 0.01) {
      inside(g, `M${dx} ${y}L${dx + doorW} ${y}L${dx + doorW} ${FOOT}L${dx} ${FOOT}Z`, () => {
        box(g, dx, y, doorW, doorH, upright(g, y, FOOT, pick([244, 212, 162], [240, 172, 96]), [[0, 1], [1, 1]]));
        if (!light) glow(g, dx + 12, y + 14, 30, [255, 232, 170], 0.7);
        box(g, dx, FOOT - 3, doorW, 3, wood(0.9));
        plate(g, dx + (way > 0 ? 18.4 : 4.6), y + 6, 8, 10, 0.4, c(ink.pine, 0.7, 0.5), 0.6);
        somebody(g, dx + grown, FOOT, 41 * way, { ...wool[(n * 2 + 4) % 7], hat: n % 2 ? "bun" : undefined, scarf: undefined, apron: n % 2 ? ink.cream : undefined }, { near: 0.95 + waves * (0.8 + Math.sin(t * TAU) * 0.16), far: 0.7 });
        if (out < 0.01) youngest();
      });
    }
    const w = Math.max(3, doorW * Math.cos(open * Math.PI * 0.46));
    plate(g, dx, y, w, doorH, 0.6, c(PAINTS[n], 0.95, 0.56), 0.7);
    g.save();
    g.beginPath();
    g.rect(dx, y, w, doorH);
    g.clip();
    g.translate(dx, 0);
    g.scale(w / doorW, 1);
    g.translate(-dx, 0);
    for (const [a, b, e, f] of [[3.4, 4, 21, 20], [3.4, 28, 9, 20], [15.4, 28, 9, 20]]) plate(g, dx + a, y + b, e, f, 0.8, c(PAINTS[n], 0.78, 0.42), 0.5);
    wreath(g, dx + doorW / 2, y + 15.6, 8.2, n + 3);
    disc(g, dx + doorW - 3.2, y + 31, 1.4, gold, 0.4);
    g.restore();
    if (out >= 0.01) youngest();
  };
  /** What comes out of an open door lies on the step and on the snow, but only where it is darker outside. */
  const lightOut = (g: Pen, i: number, open: number) => {
    if (light || open <= 0.01) return;
    const [x1, x2] = [doorX(i), doorX(i) + HOUSE.doorW];
    const G = g.createLinearGradient(0, FOOT, 0, 1);
    for (const [share, k] of [[0, 0.86], [1, 0.34]] as const) G.addColorStop(share, shine([255, 206, 130], k * open));
    form(g, `M${x1} ${FOOT + 0.4}L${x2} ${FOOT + 0.4}L${x2 + 15} 1L${x1 - 15} 1Z`, G, 0);
    pool(g, (x1 + x2) / 2, -5, 52, ink.lamp, 0.5 * open, 7);
    glow(g, (x1 + x2) / 2, -34, 56, ink.lamp, 0.4 * open);
  };
  /** What they leave at every door: a small star that was not there before. */
  const kept = (g: Pen, d: (typeof DOORS)[number], t: number) => {
    const [x, y] = [doorX(d.house) + HOUSE.doorW / 2, -HOUSE.doorH + FOOT - 8.2];
    // The great star takes it along when it comes by again.
    const isTaken = t > COMES.from && starAt(t)[0] > x;
    const here = isTaken ? 0 : since(t, d.star, 0.7) * (1 - since(t, 57.4, 1.6));
    if (here < 0.01) return;
    const flash = smooth((t - d.star) / 0.5) * (1 - since(t, d.star + 0.8, 2.4));
    if (!light) (glow(g, x, y, 13 + flash * 26, ink.lamp, (0.7 + flash * 0.3) * here));
    for (let i = 0; i < 8 && flash > 0.02; i++) {
      const a = (i * TAU) / 8 + 0.2;
      draw(g, `M${(x + Math.cos(a) * (7 + flash * 3)).toFixed(1)} ${(y + Math.sin(a) * (7 + flash * 3)).toFixed(1)}l${(Math.cos(a) * 5 * flash).toFixed(1)} ${(Math.sin(a) * 5 * flash).toFixed(1)}`, 0.9, shine(ink.gold, flash));
    }
    star(g, x, y, 4.6 * here * (1 + flash * 0.5), light ? gold : "rgb(255,226,140)", (1 - here) * 2, 0.4);
  };

  // ── Those who go from door to door ──
  /** Where one of them is at a moment, whether they go, and which way they look: 1 is right, -1 is left. They start one after the other. */
  const wayOf = (i: number, t: number) => {
    const { x: place, last, out, ...own } = GROUP[i];
    const there = "runsTo" in own ? own.runsTo : place;
    const legs = [
      { from: RUNS.from, takes: RUNS.takes, a: place, b: there },
      { from: LEAVES.from + out * 0.2, takes: LEAVES.takes, a: there, b: there + LEAVES.far },
      { from: COMES.from + last * 0.22, takes: COMES.takes, a: place - COMES.far, b: place },
    ];
    let [x, walks]: [number, number] = [place, 0];
    for (const leg of legs) {
      if (t < leg.from) break;
      const u = Math.min(1, (t - leg.from) / leg.takes);
      x = leg.a + (leg.b - leg.a) * (u * 0.45 + smooth(u) * 0.55);
      walks = leg.a === leg.b ? 0 : Math.min(1, Math.sin(u * Math.PI) * 3);
    }
    const isBack = COMES.from + last * 0.22 + COMES.takes + 0.1;
    const facing = -Math.cos((since(t, TURNS + (i % 3) * 0.16, 0.5) - since(t, isBack, 0.5)) * Math.PI);
    return { x, walks, facing };
  };
  /** The corner they come round is further back than the street. */
  const depth = (x: number, t: number) => -2 - (t > COMES.from ? 8 * (1 - smooth((x - CORNER) / 30)) : 0);
  const starAt = (t: number): readonly [number, number] => {
    const { x, facing, walks } = wayOf(0, t);
    return [x + 13.4 * facing + walks * 2, depth(x, t) - 67];
  };
  const crown = (g: Pen, tint: Rgb) => {
    form(g, "M-2.9-29.4L-3.6-34L-1.4-31.8L.6-35.4L2.6-31.8L4.6-34L4-29.4Z", gold, 0.4);
    for (const [x, y] of [[-3.6, -34.2], [0.6, -35.6], [4.6, -34.2]]) disc(g, x, y, 0.7, c(tint, 0.96, 0.9), 0.2);
  };
  const singer = (g: Pen, i: number, t: number, sings: number, joy: number) => {
    const { x, walks, facing } = wayOf(i, t);
    // Whoever turns round is narrow for a moment, never small.
    const [way, narrow] = [facing < 0 ? -1 : 1, Math.max(0.45, Math.abs(facing))];
    const s = GROUP[i].s * way;
    const k = Math.abs(GROUP[i].s) / 30;
    const { cloak, isKing, ...clothes } = CLOTHES[i];
    const stride = (x / 23) * TAU + i * 1.7;
    const y = depth(x, t) - Math.abs(Math.sin(stride)) * 0.8 * walks - Math.max(0, Math.sin((t / 2) * TAU + i)) * 0.6 * sings - Math.abs(Math.sin(t * TAU + i)) * 2 * joy;
    const knocks = i === 1 ? Math.max(...DOORS.map((d) => smooth((t - d.knocks) / 0.3) * smooth((d.opens - t) / 0.4))) : 0;
    const reach = [1.2, 0.95 + knocks * (0.4 + 0.25 * Math.sin(t * TAU * 3)), 1.02, 0.96, 1.05][i];
    const pose: Pose = { near: reach, far: i ? (joy && i > 1 ? reach + joy * 0.9 : reach * 0.86) : 0.85, step: Math.sin(stride) * 0.8 * walks + 0.12 * (1 - walks), lean: 0.006 * Math.sin((t / 2) * TAU + i) * sings };
    pool(g, x - 9 * k, y + 0.4, 12 * k, dark, pick(0.26, 0.3), 2.2);
    g.save();
    g.translate(x, 0);
    g.scale(narrow, 1);
    g.translate(-x, 0);
    if (cloak) at(g, x, y, s / 30, () => form(g, `M-.6-24.4C-5-22-7-12-${7.4 + walks * 1.4}-3.4Q-3.4-1.8.6-3.4L1.6-23Z`, c(cloak, 0.86, 0.66), 0.55));
    somebody(g, x, y, s, clothes, pose);
    if (isKing) at(g, x, y, s / 30, () => crown(g, [ink.red, ink.red, ink.red, ink.blue, ink.pine][i]));
    g.restore();
    const [hx, hy] = [x + handOf(s, reach)[0] * narrow, y + handOf(s, reach)[1]];
    if (i === 0) {
      // The pole stands in the snow while they sing, and is lifted when they go.
      const [sx, sy] = starAt(t);
      const foot = [hx - way * 1.2, y + 0.6 - walks * 5] as const;
      draw(g, `M${foot[0]} ${foot[1]}L${sx} ${sy}`, 2.2);
      draw(g, `M${foot[0]} ${foot[1]}L${sx} ${sy}`, 1.4, wood(1));
      const [px, py] = handOf(s, 0.85);
      disc(g, x + px * narrow, y + py, 1.5, c(ink.skin, 0.9, 0.78), 0.4);
    } else if (i === 2) {
      // A lantern for whoever reads the words.
      if (!light) glow(g, hx, hy + 7, 20, ink.lamp, 0.4);
      draw(g, `M${hx} ${hy}l0 3`, 0.6);
      plate(g, hx - 2.8, hy + 3, 5.6, 8, 1, LAMPLIGHT, 0.6);
      form(g, `M${hx - 3.6} ${hy + 3}l3.6-2.8l3.6 2.8Z`, c(ink.line, 0.9, 0.4), 0.4);
    } else if (i === 1) {
      // The bell, which is rung instead of knocking.
      at(g, hx, hy + 0.6, 1, () => (form(g, "M-3.4 6C-2.6 4.6-2.8 1 0 .6C2.8 1 2.6 4.6 3.4 6Z", gold, 0.5), disc(g, 0, 6.6, 0.9, c(ink.bark, 0.9, 0.5), 0.2)), knocks * Math.sin(t * TAU * 3) * 0.6);
    } else {
      form(g, `M${hx - way * 3.4} ${hy - 1.4}l${way * 4.6}-3.6l${way * 4.6} 2.8l0 6.2l${-way * 4.6}-2.4l${-way * 4.6} 3.2Z`, c(ink.cream, 1, 0.9), 0.45);
      draw(g, `M${hx + way * 1.2} ${hy - 4.8}l0 5.6`, 0.4);
    }
    disc(g, hx, hy, 1.1 * k, c(ink.skin, 0.9, 0.78), 0.4);
    // A mouth that is open where the note is long.
    if (sings > 0.3) disc(g, x + 2.6 * k * facing, y - 26.4 * k, 0.8 * k * (0.5 + 0.5 * Math.abs(Math.sin((t / 2) * TAU + i * 0.6))), "rgb(120,40,44)", 0);
  };
  const theStar = (g: Pen, t: number) => {
    const [x, y] = starAt(t);
    const turn = (t / 60) * TAU * 5;
    if (!light) glow(g, x, y, 24, [255, 236, 186], 0.85);
    star(g, x, y, 11, gold, turn, 0.6);
    star(g, x, y, 6.4, light ? "rgb(255,244,206)" : "rgb(255,246,210)", turn, 0.3);
    disc(g, x, y, 1.8, c(ink.red, 0.96, 0.9), 0.3);
  };
  const notes = (g: Pen, x: number, t: number, sings: number) => {
    if (sings < 0.02) return;
    for (let i = 0; i < 6; i++) {
      const u = ((t / 60) * 14 + i / 6) % 1;
      const [nx, ny] = [x + ((i * 23) % 62) + Math.sin(u * 6 + i) * 4 + u * 10, -50 - u * 42];
      const tint = c(COLOURED[i % 4], 0.96, 0.84);
      g.save();
      g.globalAlpha = sings * smooth(u * 6) * smooth((1 - u) * 3);
      if (i % 3) (disc(g, nx, ny, 2.2, tint, 0, 1.7), at(g, nx + 1.9, ny, 1, () => draw(g, "M0 0l0-8.6q.4 2.6 3.4 3.4", 0.9, tint)));
      else (disc(g, nx, ny, 2, tint, 0, 1.6), disc(g, nx + 7, ny - 1, 2, tint, 0, 1.6), at(g, nx + 1.7, ny, 1, () => draw(g, "M0 0l0-8.4l7-1l0 8.4", 1, tint)));
      g.restore();
    }
  };
  /** It lies on the sill and follows the star with its whole head, and with the tip of its tail. */
  const cat = (g: Pen, t: number) => {
    const [sx, sy] = starAt(t);
    const away = Math.max(-1, Math.min(1, (sx - CAT.x) / 80));
    const fur = c(ink.line, 0.86, 0.16);
    at(g, CAT.x, CAT.y, 1, () => {
      form(g, "M-7 0C-7.6-4.6-4-6.6 0-6.6C4-6.6 7.6-4.6 7 0Z", fur, 0);
      draw(g, `M5.6 -1q4.6 .4 4.8 ${(-3 - Math.sin((t / 60) * TAU * 12) * 1.6).toFixed(2)}`, 1.7, fur);
      at(g, away * 2.2, -6 + Math.min(1, (sy + 80) / 40) * 0.6, 1, () => {
        disc(g, 0, 0, 3.7, fur, 0, 3.2);
        form(g, `M${-3.5 + away * 0.5} -1L${-3 + away * 0.7} -5.4L${-0.4 + away * 0.6} -2.8ZM${3.5 + away * 0.5} -1L${3 + away * 0.7} -5.4L${0.4 + away * 0.6} -2.8Z`, fur, 0);
        for (const eye of [-1.5, 1.5]) disc(g, eye + away * 1.3, 0.1, 0.75, light ? "rgb(240,214,120)" : "rgb(255,224,120)", 0, 0.9);
      }, away * 0.16);
    });
  };
  /** The one who has stood here longest. It does not sing. */
  const snowman = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    pool(g, -3, 0, 12, dark, pick(0.34, 0.5), 2.6);
    disc(g, 0, -5.4, 6.8, white, 0.5, 6);
    disc(g, 0, -14.4, 4.7, white, 0.5);
    disc(g, 0, -21.4, 3.7, white, 0.5);
    form(g, "M-.6-21.4L-6-20.4L-.6-19.8Z", c([236, 128, 48], 0.96, 0.8), 0.3);
    for (const [a, b] of [[-1.8, -22.8], [1, -22.8], [-0.6, -15.6], [-0.6, -12.6]]) disc(g, a, b, 0.6, "rgb(40,36,50)", 0);
    draw(g, "M-3.4-18L3.4-17.8M2.4-17.6L4-12.4", 2, c([222, 150, 60], 0.95, 0.8));
    draw(g, "M4-15L10-19M8.4-18l2.8.4", 0.9, c(ink.bark, 0.95, 0.6));
    form(g, "M-3.6-24L-3-29.4L3-29.4L3.6-24ZM-5.4-24.4L5.4-24.4L5.4-23.2L-5.4-23.2Z", c(ink.line, 0.9, 0.36), 0.3);
    snowOn(g, "M-2.8-29.6L2.8-29.6", 1.3);
  });

  /** The first house that is drawn: every house hangs on the two with the doors. */
  const first = Math.floor((FARTHEST - houseAt(0)) / (HOUSE.w + HOUSE.lane));
  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([156, 188, 226], [34, 46, 96]), pick([246, 226, 214], [90, 74, 120]));
        for (let i = first; i < 3; i++) {
          const x = houseAt(i);
          if (x + HOUSE.w + HOUSE.lane < from || x > RIGHT) continue;
          lane(g, x + HOUSE.w, i + 60);
          front(g, x, i);
          if (i < 1) door(g, i, 0, 0, 0);
        }
        snowfield(g, from, RIGHT, (x) => FOOT + 2.6 + Math.sin(x * 0.05) * 0.5, 2);
        for (let i = first; i < 3; i++) if (houseAt(i) + HOUSE.w > from) plate(g, doorX(i) - 8, FOOT - 1, HOUSE.doorW + 16, 4.4, 0.8, c(ink.stone, 1, 0.5), 0.5);
        // The steps of all who have gone here today.
        const q = seeded(22);
        for (let x = -880; x < RIGHT; x += 11) if (x > from) disc(g, x + q() * 4, -2.2 + (Math.round(x / 11) % 2) * 1.6, 2, light ? "rgba(168,192,226,.75)" : "rgba(60,78,126,.6)", 0, 0.8);
        // Further down the street stand those who are only listening.
        for (const [x, i, s] of [[-250, 2, 42], [-268, 3, 28], [-420, 1, -41], [-520, 0, 43], [-538, 6, 30]] as const) if (x > from) somebody(g, x, -2, s, wool[i], { near: 0.4, step: 0.4 });
      },
      moves: (g, now, from) => {
        const t = (now + BEFORE) % PICTURE_LOOP;
        const open = DOORS.map((d) => since(t, d.opens, 1.5) * (1 - since(t, d.shuts, 1.5)));
        const sings = Math.max(...DOORS.map((d) => since(t, d.opens + 1.2, 1.2) * (1 - since(t, d.star - 1, 1))));
        const joy = Math.max(...DOORS.map((d) => since(t, d.star + 0.2, 0.5) * (1 - since(t, d.star + 1.8, 0.8))));
        const [x, y] = starAt(t);
        const isOut = smooth((x - CORNER) / 18);
        // The light first: that of the star goes along the walls and over the snow, that of a door lies before its step.
        if (!light) (pool(g, x, -4, 48, ink.lamp, 0.6 * isOut, 7), glow(g, x, y, 54, ink.lamp, 0.6 * isOut));
        DOORS.forEach((d, i) => (lightOut(g, d.house, open[i]), door(g, d.house, open[i], since(t, d.shuts - 7.4, 1) * i, t), kept(g, d, t)));
        for (let i = first; i < 3; i++) {
          const left = houseAt(i);
          if (left + HOUSE.w > from) cord(g, [left + 1, -81], [left + HOUSE.w - 1, -81], 3, t, { every: 9, size: 1.1, tints: CANDLES });
        }
        cat(g, t);
        DOORS.forEach((d, i) => sings > 0 && t > d.opens && t < d.star + 1 && notes(g, [58, 88][i], t, sings));
        g.save();
        if (t > COMES.from) {
          // Whoever is still behind the corner is not seen yet.
          g.beginPath();
          g.rect(CORNER, -126, RIGHT - CORNER, 130);
          g.clip();
        }
        // The child runs along before all the others.
        for (const i of [4, 3, 2, 0, 1]) singer(g, i, t, sings, joy);
        if (!light) {
          g.globalCompositeOperation = "source-atop";
          glow(g, x, y + 10, 70, [255, 206, 128], 0.5);
          open.forEach((k, i) => k > 0 && glow(g, doorX(DOORS[i].house) + 14, -30, 44, ink.lamp, 0.2 * k));
          g.globalCompositeOperation = "source-over";
        }
        theStar(g, t);
        g.restore();
        // He stands nearest, and lets everybody go by.
        snowman(g, 212, 0.4, 0.98);
        flakes(g, from, RIGHT, t, 6, 10);
      },
    },
  };
};
