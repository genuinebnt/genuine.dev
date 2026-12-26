import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Who } from "./onBoard";

/** One number every so many seconds, from nought to fifteen, which is exactly the minute. It begins with seven. */
const [COUNT, FIRST] = [3.75, 7];
/** How long it takes until a flag is where it has to be. */
const SWINGS = 0.55;
/** The match they stand on, as long as a match is for somebody who is as tall as a grain of rice. */
const MATCH = { from: -118, to: 204, high: 11.4 };
/** Where they stand, from the eight to the one, and how large they are. */
const STANDS = [27, 67, 106, 145] as const;
const SIZE = 0.86;

/** The display that adds up what the flags say: its middle and its top. */
const SUM = { x: 196, y: -72 };
/** The seven bars of a digit, 12 wide and 20 high, and which of them each digit needs. */
const BARS = ["M2 0H10", "M11 1.4V8.6", "M11 11.4V18.6", "M2 20H10", "M1 11.4V18.6", "M1 1.4V8.6", "M2 10H10"] as const;
const DIGITS = ["012345", "12", "01346", "01236", "1256", "02356", "023456", "012", "0123456", "012356"] as const;

/** Series: four stand in a row and count: whose flag is up, counts. The display beside them adds it up. One of them has all the work, and one has fallen asleep. */
export const fourBits: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, board, rays, shine, rod, printed, person, faces, often, hint, near, behind, white, pick } = onBoard(look);
  const who: readonly Who[] = [
    { size: SIZE, head: faces.beard, coat: ink.dimm, legs: ink.slate },
    { size: SIZE * 1.06, head: faces.bun, coat: ink.gold, legs: ink.denim },
    { size: SIZE * 0.94, head: faces.crop, coat: ink.leaf, legs: ink.slate },
    { size: SIZE, head: faces.red, coat: ink.plum, legs: ink.denim },
  ];
  const top = FLOOR - MATCH.high;
  const [wood, woodDark, tip] = [wash([238, 212, 164], 0.9, 0.7), wash([206, 168, 112], 0.9, 0.6), wash(ink.red, 0.96, 0.8)];
  const q = seeded(9);
  const specks = Array.from({ length: 9 }, () => ({ x: -250 + 440 * q(), late: q(), r: 0.9 + 1.2 * q(), rounds: 1 + Math.floor(2 * q()) }));

  /** A flag on its stick, in the hand at 0, 0 and up. `blows` is how far its cloth hangs back. */
  const flag = (g: Pen, blows: number, counts: number, turn: number) => {
    line(g, rim, 2.2, "M0 5V-20");
    line(g, wash(ink.tin, 1, 0.8), 1, "M0 5V-20");
    plate(g, wash(ink.red, 0.88, 0.76), `M.8 -19.6Q6 ${-21 - blows} 14.4 ${-18.8 + blows}V${-8.4 + blows}Q6 ${-10.4 - blows} .8 -9Z`, 0.7);
    // What it counts for, and that stays upright as long as one can read it.
    if (turn < 1.2) printed(g, String(counts), 7.4, -14 - 0.4 * blows, 9.4, white);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The contacts on the foot of a memory stick: a fence of gold for those who live here.
          for (let x = -318; x < 226; x += 17) fill(g, hint(ink.gold, light ? 0.36 : 0.2), `M${x} -4V-61Q${x} -64 ${x + 3} -64H${x + 8}Q${x + 11} -64 ${x + 11} -61V-4Z`);
          fill(g, near, "M-330 -86H230V-73H-330Z");
          for (const x of [-262, -152, 12, 126]) fill(g, near, `M${x} -86H${x + 46}V-95H${x}Z`);
          rays(g, [[-190, 22], [-52, 15], [96, 26]]);
        });
        board(g, 5);
        // The display, on its pins, and what it sheds.
        shine(g, SUM.x, SUM.y + 13, 40, 0.8);
        for (const dx of [-14, -5, 5, 14]) rod(g, wash(ink.tin, 0.96, 0.7), 1.3, `M${SUM.x + dx} ${SUM.y + 30}V${FLOOR - 1}`);
        plate(g, wash([70, 78, 94], 0.96, 0.66), `M${SUM.x - 19} ${SUM.y}Q${SUM.x - 19} ${SUM.y - 3} ${SUM.x - 16} ${SUM.y - 3}H${SUM.x + 16}Q${SUM.x + 19} ${SUM.y - 3} ${SUM.x + 19} ${SUM.y}V${SUM.y + 30}H${SUM.x - 19}Z`, 0.9);
        fill(g, light ? "#2f3542" : "#12161d", `M${SUM.x - 16} ${SUM.y}H${SUM.x + 16}V${SUM.y + 27}H${SUM.x - 16}Z`);
        // The match.
        const [y, low] = [top, FLOOR + 0.4];
        plate(g, woodDark, `M${MATCH.from} ${low - 6}H${MATCH.to - 18}V${low}H${MATCH.from}Z`, 0.7);
        plate(g, wood, `M${MATCH.from} ${y - 1.6}H${MATCH.to - 18}V${low - 5}H${MATCH.from}Z`, 0.7);
        line(g, woodDark, 0.6, `M-96 ${y + 1.6}H-40M-26 ${y + 2.8}H14M36 ${y + 1.4}H60M78 ${y + 5}H98M118 ${y + 2.4}H141`);
        plate(g, tip, `M${MATCH.to - 21} ${y - 2.4}C${MATCH.to - 8} ${y - 5} ${MATCH.to + 3} ${y - 1} ${MATCH.to + 3} ${y + 5}C${MATCH.to + 3} ${y + 12} ${MATCH.to - 8} ${low + 2} ${MATCH.to - 21} ${low + 0.6}Q${MATCH.to - 24} ${y + 5} ${MATCH.to - 21} ${y - 2.4}Z`);
        line(g, light ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.3)", 1.2, `M${MATCH.to - 15} ${y + 0.6}Q${MATCH.to - 7} ${y - 0.6} ${MATCH.to - 3} ${y + 3}`);
        // What each of them counts for.
        for (const [i, x] of STANDS.entries()) printed(g, String(8 >> i), x, y + 4.6, 6.4, tone(light ? 0.9 : 0.24, [128, 88, 52]));
      },
      moves: (g, t) => {
        // Dust sinks past the fence.
        for (const { x, late, r, rounds } of specks) {
          const k = ((t / 60) * rounds + late) % 1;
          g.globalAlpha = 0.8 * Math.min(1, k * 8, (1 - k) * 8);
          oval(g, near, x + 5 * Math.sin(k * 9 + late * 6), -98 + 74 * k, r);
        }
        g.globalAlpha = 1;

        const step = Math.floor(t / COUNT);
        const since = t - step * COUNT;
        const number = (FIRST + step + 1) % 16;
        const before = (FIRST + step) % 16;
        // It has the sum as soon as the last flag is where it belongs.
        const shows = smooth((since - ((before ^ number) & 8 ? 1.6 : 0.95)) / 0.18);
        for (const [i, place] of [10, 1].entries()) for (const [bar, path] of BARS.entries()) {
          const isOn = (sum: number) => ((place === 10 && sum < 10) || !DIGITS[Math.floor(sum / place) % 10].includes(String(bar)) ? 0 : 1);
          const on = isOn(before) + (isOn(number) - isOn(before)) * shows;
          at(g, SUM.x - 13.4 + 15 * i, SUM.y + 3.4, 0, 1, () => line(g, `rgba(255,${Math.round(96 + 22 * on)},${Math.round(80 - 6 * on)},${0.13 + 0.87 * on})`, 2.3, path));
        }

        for (const [i, x] of STANDS.entries()) {
          const bit = 3 - i;
          // Whoever has slept needs a moment longer, and a neighbour.
          const isSlow = i === 0;
          const starts = isSlow ? 1.1 : 0.35 + 0.05 * i;
          const k = smooth((since - starts) / SWINGS);
          const [was, is] = [(before >> bit) & 1, (number >> bit) & 1];
          const up = was + (is - was) * k;
          const works = was === is ? 0 : Math.sin(Math.PI * Math.max(0, Math.min(1, (since - starts) / SWINGS)));
          /** Seconds until the one on the left is due, and since: twice a minute. */
          const due = ((t + 15) % 30) - 15;
          const wakes = isSlow ? smooth((due - 0.7) / 0.25) * (1 - smooth((due - 6) / 3)) : 1;
          const nudges = i === 1 ? smooth((due - 0.05) / 0.3) * (1 - smooth((due - 0.9) / 0.4)) : 0;
          const nudged = isSlow ? Math.sin(Math.PI * Math.max(0, Math.min(1, (due - 0.35) / 0.7))) : 0;
          const isTired = i === 3;
          const looksAtUs = isTired ? momentOf(t, [30.9], 3, 0.4) : 0;
          const pants = isTired ? Math.sin((t / COUNT) * TAU * 5) : 0;
          const size = who[i].size ?? 1;
          const lower: Place = [11, -15];
          // As far out as the arm goes, or the hand would be before the eye.
          const upper: Place = [15.6, -41.4 + 0.8 * pants];
          // The hand goes round in a bow, at the end of a stretched arm.
          const bow: Place = [mix(lower, upper, up)[0] + 3 * Math.sin(Math.PI * up), mix(lower, upper, up)[1]];
          const turns = 2.5 * (1 - up) + 0.1 * up;
          const other: Place = i === 1 && nudges > 0 ? mix([-9.6, -13], [-21, -24], nudges) : isTired ? [-7, -13] : [-9.4, -13.4];
          // The head sinks to the side on which no arm is up.
          const dozes = isSlow ? (1 - wakes) * (0.16 + 0.05 * often(t, 14)) * (1 - 2 * up) : 0;
          person(g, x, top - 1, who[i], {
            hands: [other, bow],
            hips: [isTired ? -0.8 : 0, -14 + (isTired ? 1 + 0.5 * pants : 0)],
            lean: dozes * 0.5 - 0.09 * nudged + (isTired ? 0.1 * (1 - looksAtUs) : 0),
            tilt: dozes * 1.7 + (isTired ? 0.12 * (1 - looksAtUs) : 0) + 0.05 * works,
            elbows: [[-1, 0.2], [0.6, 1]],
            mood: isSlow
              ? { gaze: [0.3, 0.4 - 0.6 * wakes], open: wakes * blinks(t, 4), says: 0.8 * smooth((due - 0.7) / 0.2) * (1 - smooth((due - 2) / 0.3)), brows: wakes }
              : isTired
                ? { gaze: [0.5 * (1 - looksAtUs), 0.7 * (1 - looksAtUs)], open: 0.62 * blinks(t, 16), says: looksAtUs > 0.3 ? 0 : 0.55 + 0.35 * pants, brows: -0.6 + 1.6 * looksAtUs }
                : { gaze: i === 1 && nudges > 0 ? [-0.9, 0] : [0.2, -0.1], open: blinks(t, 5 + 6 * i), laughs: 0.2 },
          }, ([, hand]) => at(g, ...hand, turns, 1, () => flag(g, 1.2 * often(t, 26, i) + 3 * works, 8 >> i, turns)));
          if (isTired) for (const [j, [dx, dy]] of ([[-11, -46], [11.4, -47], [-12.6, -38]] as const).entries()) {
            // Two drops fly off, and at once there are others.
            const k = ((t / COUNT) * 2 + j / 3) % 1;
            g.globalAlpha = Math.min(1, k * 6, (1 - k) * 4) * (1 - looksAtUs);
            fill(g, pick("#7fb4d4", "#8ab4d8"), `M${x + (dx * (1 + 0.5 * k)) * size} ${top + (dy - 3 * k + 8 * k * k) * size}q-1.7 3 0 3.6q1.8 -.6 0 -3.6Z`);
            g.globalAlpha = 1;
          }
        }
      },
    },
  };
};
