import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place, type Skin } from "../../people";
import { blinks } from "../../small";
import { outOfSight, type Cloth } from "./outOfSight";

/** Where the wall is, how thick, and how high up to its little roof: as wide as somebody is, and only eyes come over it. */
const WALL = { x: 46, half: 13, high: 59 };
/** How far from it they stand, and how much lower they are before they get up. */
const [BESIDE, SINKS] = [37, 25];
/** Three times a minute, and always all four at the same moment. A page opens when they are eye to eye; then they bow, wobble, look the other way, and are gone in a puff of smoke. Later there is another puff, and they try it once more. */
const [ROUND, BOWS, WOBBLES, LEAVES, GONE, COMES, RISES, SEES] = [20, 1.5, 2.8, 5.5, 6.1, 14.6, 15.8, 17.3];
/** The one below holds the one on the shoulders. */
type Pair = { low: Cloth & { skin: Skin }; high: Cloth & { skin: Skin; band: string } };

/** Guestbook: two want to look over the wall in secret, and on the other side two have had the same idea. Good evening. */
export const overTheSameWall: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, pick, wash, cloths, red, stone, stoneDark, wood, plate, earth, shade, shine, paperLamp, hood, ends, pale, near, behind, mist, smoke, skins, dark, TAU } = kit;
  const pairs: readonly [Pair, Pair] = [
    { low: { ...cloths.rust, skin: skins.fair }, high: { ...cloths.indigo, skin: skins.tan, band: red } },
    { low: { ...cloths.plum, skin: skins.warm }, high: { ...cloths.pine, skin: skins.dark, band: wash(ink.gold, 0.84, 0.78) } },
  ];
  const [plaster, plasterDark] = [pick("#fbf6ea", "#9aa0ae"), pick("#e4dac4", "#767d92")];
  /** What is further away of it is paler. */
  const [wall1, wall2, wall3] = [pick("#f1eadb", "#4d5468"), pick("#d5dbdc", "#363d50"), wash(ink.roof, 0.42, 0.42)];
  const [tile, tileDark] = [wash(ink.roof, 0.8, 0.72), wash(ink.roof, 1, 0.5)];

  /** How it goes on behind the two on the right, further and further away: from its end to where one no longer sees it. */
  const goesOn = (g: Pen) => {
    const [x0, x1] = [WALL.x + WALL.half - 1, 236];
    const edge = (y0: number, y1: number) => (x: number) => y0 + (y1 - y0) * (1 - (1 - (x - x0) / (x1 - x0)) ** 1.7);
    const [foot, stones, top, ridge] = [edge(0, -15), edge(-10, -18), edge(-WALL.high, -33), edge(-WALL.high - 9, -38)];
    const xs = Array.from({ length: 24 }, (_, i) => x0 + ((x1 - x0) * i) / 23);
    const band = (colour: string, upper: (x: number) => number, lower: (x: number) => number) => fill(g, colour, `M${xs.map((x) => `${x} ${upper(x)}`).join("L")}L${[...xs].reverse().map((x) => `${x} ${lower(x)}`).join("L")}Z`);
    band(wash(ink.moss, 0.3, 0.22), foot, () => 0);
    band(wall1, top, stones);
    band(wall2, stones, foot);
    band(wall3, ridge, (x) => top(x) + 2.4);
    for (let i = 1; i < 16; i++) {
      const x = x0 + (x1 - x0) * (i / 16) ** 0.8;
      line(g, tileDark, 0.7, `M${x} ${ridge(x) + 0.6}L${x + 1.6} ${top(x) + 2}`);
    }
  };
  /** The wall, seen from its end: plaster on stones, and a little roof, or the rain would get in. */
  const wall = (g: Pen) => {
    const { half, high } = WALL;
    plate(g, plaster, `M${-half} -8V${-high}H${half}V-8Z`, 0.8);
    fill(g, plasterDark, `M${half - 5} -8V${-high}H${half - 0.4}V-8Z`);
    plate(g, stone, `M${-half - 3} 0Q${-half - 4} -11 ${-half} -12H${half}Q${half + 4} -11 ${half + 3} 0Z`, 0.8);
    line(g, stoneDark, 0.9, `M${-half - 2} -5.6H${half + 2}M-6 -12V-5.6M6 -12V-5.6M-11 -5.6V0M0 -5.6V0M10 -5.6V0`);
    plate(g, wood, `M${-half - 2} ${-high}H${half + 2}V${-high - 2.4}H${-half - 2}Z`, 0.6);
    plate(g, tile, `M-20 ${-high - 1.6}Q-12 ${-high - 3} -7 ${-high - 10}H7Q12 ${-high - 3} 20 ${-high - 1.6}L19 ${-high + 0.8}Q10 ${-high - 1.6} 0 ${-high - 1.8}Q-10 ${-high - 1.6} -19 ${-high + 0.8}Z`, 0.8);
    line(g, tileDark, 1.2, `M-12 ${-high - 2.6}Q-7 ${-high - 4.4} -5 ${-high - 9.4}M12 ${-high - 2.6}Q7 ${-high - 4.4} 5 ${-high - 9.4}M-4.6 ${-high - 2.8}L-2 ${-high - 9.4}M4.6 ${-high - 2.8}L2 ${-high - 9.4}`);
    plate(g, tileDark, `M-8 ${-high - 9.4}Q0 ${-high - 13.4} 8 ${-high - 9.4}Z`, 0.7);
  };
  /** A puff of smoke in which two can come and go, `age` seconds old: it is there at once, stands for a moment, and then every ball of it gets smaller on its way up. */
  const puff = (g: Pen, age: number) => {
    if (age <= 0 || age > 2.8) return;
    const [grows, goes] = [1 - (1 - Math.min(1, age / 0.5)) ** 2, smooth((age - 0.8) / 2)];
    const balls = ([[-13, -10, 14], [13, -10, 14], [0, -5, 10], [-17, -27, 15], [14, -28, 15], [-1, -25, 15], [-20, -51, 17], [15, -53, 17], [-2, -49, 18], [-12, -75, 16], [9, -78, 14]] as const).map(([x, y, r], i) =>
      [x * (0.5 + 0.5 * grows + 0.4 * goes), y * (0.6 + 0.4 * grows) - (8 + 5 * (i % 3)) * goes, r * grows * (1 - goes)] as const);
    for (const [colour, moves, less] of [[pick("#c6d0d8", "#4a526b"), 0, 0], [pick("#e6ebef", "#666f8c"), -1.6, 1.8]] as const) {
      for (const [x, y, r] of balls) if (r > less) oval(g, colour, x + moves, y + moves, r - less);
    }
    // A few strokes in it: it turns in itself.
    const turns = [balls[4], balls[6], balls[10]].filter(([, , r]) => r > 7);
    line(g, pick("#b4c0ca", "#4a526b"), 1.3, turns.map(([x, y, r]) => `M${x - r * 0.5} ${y + r * 0.1}Q${x - r * 0.3} ${y - r * 0.6} ${x + r * 0.2} ${y - r * 0.4}T${x + r * 0.1} ${y + r * 0.2}`).join(""));
  };
  /** Two, one on the shoulders of the other, 91 high, on the left of the wall. `down` is how far they are gone, `bow` how deep the upper one bows, `flails` how much that was too much. */
  const pair = (g: Pen, { low, high }: Pair, m: { down: number; bow: number; flails: number; wave: number; met: number; casual: number; open: number; breath: number }) => {
    const drop = SINKS * m.down;
    const lean = -0.1 * m.flails;
    for (const side of [-1, 1]) {
      const knee: Place = [side * (6 + 9 * m.down), -13 + 3 * m.down];
      line(g, low.shade, 9, `M${side * 4.6} ${-23 + drop * 0.72}L${knee}L${side * 5.4} -5`);
      fill(g, dark, `M${side * 1.6} 0V-3.6Q${side * 5} -6 ${side * 9} -3.6Q${side * 12} -2.6 ${side * 11.6} 0Z`);
    }
    at(g, 0, -20 + drop * 0.9, lean, 1, () => {
      fill(g, low.cloth, `M-9 -25C-14.6 -20 -14 -8 -12.4 3H12.4C14 -8 14.6 -20 9 -25Z`);
      line(g, low.shade, 3.4, "M-12.4 -2.4H12.4");
      // Who is above sits quite well, his feet before the chest of the other.
      at(g, 0, -23, -lean * 2.4 - 0.1 * m.flails * m.wave, 1, () => {
        const nods = 0.36 * m.bow;
        at(g, 0, -1, nods, 1, () => {
          fill(g, high.cloth, "M-8.6 -21C-12.6 -16 -12.4 -6 -11 2H11C12.4 -6 12.6 -16 8.6 -21Z");
          line(g, high.shade, 1.3, "M-5 -21L6 -7M5 -21L-1 -13");
          ends(g, high.band, -1, 0.7 * m.wave);
          at(g, 3.4, -20.6 + 0.3 * m.breath, 0.2 * m.bow, 1.06, () =>
            hood(g, high, { gaze: mix(mix([-0.4, -0.8], [0.2, 0.3], 1 - m.casual), [1, 0.1], m.met), open: Math.min(m.open, 1 - 0.62 * m.casual) * (1 - 0.9 * smooth((m.bow - 0.5) * 3)), wide: 0.9 * m.met, brows: 1.7 * m.met + 0.8 * m.casual }));
          for (const side of [-1, 1]) {
            const [from, holds]: readonly Place[] = [[side * 8.6, -17], side > 0 ? [17, -13.6 + 14 * m.down * (1 - m.down)] : [-7, -2]];
            const hand = mix(mix(holds, [side * 9, -1], side > 0 ? smooth(m.down * 2.4) : 0), [side * 24, -25 + 7 * m.wave * side], m.flails);
            const bent = elbow(from, hand, 10.8, [side * 0.5, 0.8]);
            for (const [colour, wide] of [[high.shade, 6.8], [high.cloth, 5.6]] as const) line(g, colour, wide, `M${from}L${bent}L${mix(hand, bent, 0.2)}`);
            oval(g, high.skin.skin, ...hand, 2.9);
          }
        });
      });
      at(g, 1, -24, 0, 1, () => hood(g, low, { gaze: mix(mix([0.7, -0.7], [0.1, -1], m.down * (1 - m.casual)), [-0.6, -0.3], m.casual), open: Math.min(m.open, 1 - 0.5 * m.casual), brows: 1.2 * m.flails + 1.2 * m.down * (1 - m.casual), wide: 0.8 * m.flails }));
      for (const side of [-1, 1]) {
        // A whole leg, a bit of skin, and a shoe under it that hangs with its toes down: without the leg the shoes were taken for somebody's gloves.
        at(g, side * 7, -11, -side * 0.3, 1, () => {
          line(g, high.skin.skin, 4.4, "M0 -1V3");
          fill(g, dark, "M-3.6 2.4Q-4.8 10 0 10.4Q4.8 10 3.6 2.4Z");
        });
        for (const [colour, wide] of [[high.shade, 8.4], [high.cloth, 7]] as const) line(g, colour, wide, `M${side * 8.4} -25Q${side * 9.6} -18 ${side * 7.4} -13.6`);
        const bent: Place = [side * 18, -13];
        for (const [colour, wide] of [[low.shade, 7.8], [low.cloth, 6.6]] as const) line(g, colour, wide, `M${side * 12.4} -21L${bent}L${side * 14.6} -14`);
        oval(g, low.skin.skin, side * 11.8, -15, 3.1);
      }
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A house on either side, and both are the same.
          for (const x of [-92, 184]) {
            fill(g, pale, `M${x - 34} 0V-34H${x + 34}V0Z`);
            fill(g, near, `M${x - 52} -32C${x - 34} -36 ${x - 26} -52 ${x - 21} -62H${x + 21}C${x + 26} -52 ${x + 34} -36 ${x + 52} -32L${x + 50} -28H${x - 50}Z`);
            line(g, near, 3.4, `M${x - 24} -63.4H${x + 24}`);
            for (const dx of [-24, -8, 8]) fill(g, near, `M${x + dx} -24h13v24h-13Z`);
          }
          fill(g, pale, "M-330 0V-18Q-300 -26 -270 -20T-200 -22T-146 -18V0Z");
          mist(g, -92, -4, 70, 7, 0.7);
          mist(g, 184, -4, 60, 7, 0.7);
        });
        earth(g);
        goesOn(g);
        shade(g, WALL.x, -0.8, 24);
        for (const x of [-46, 124, 160]) line(g, wash(ink.moss, 0.9, 0.66), 1.4, `M${x} -1q-1 -5 -4 -7M${x + 2} -1q0 -6 1 -9M${x + 4} -1q1 -4 4 -6`);
        at(g, WALL.x - 72, -0.8, 0, 1, () => paperLamp(g, 13, 17));
        shine(g, WALL.x - 72, -10, 50);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => smoke(g, -92, -64, t, 30));
        const s = t % ROUND;
        const between = (from: number, to: number, quick = 0.5) => smooth((s - from) / quick) * (1 - smooth((s - to) / quick));
        for (const [i, both] of pairs.entries()) {
          const isThere = s < GONE || s > COMES + 0.55;
          const down = s < GONE ? 0 : 1 - smooth((s - RISES) / (SEES - RISES));
          const flails = between(WOBBLES, 4.4, 0.4);
          const casual = between(LEAVES - 0.9, GONE + 0.6);
          const met = s < 10 ? 1 - smooth((s - LEAVES + 1) / 0.5) : smooth((s - SEES) / 0.2);
          if (isThere) at(g, WALL.x + (i ? BESIDE : -BESIDE), -0.8, 0, 1, () => {
            g.scale(i ? -1 : 1, 1);
            shade(g, 0, 0, 20);
            pair(g, both, { down, bow: between(BOWS, BOWS + 0.9, 0.45), flails, wave: Math.sin((t / 60) * TAU * 80 + i), met, casual, open: blinks(t + i * 7, 11), breath: often(14, i * 2) });
          });
        }
        at(g, WALL.x, -0.8, 0, 1, () => wall(g));
        for (const side of [-1, 1]) at(g, WALL.x + side * BESIDE, -0.8, 0, 1, () => {
          g.scale(-side, 1);
          puff(g, s - LEAVES);
          puff(g, s - COMES);
        });
      },
    },
  };
};
