import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { drawn, softly, workday, type Place } from "./workday";

/** Where the goat stands, and the stone on which the reader sits. */
const [GOAT, READER] = [-34, 124];
/** Seconds between two bites, how many there are in twenty seconds, and how much of the scroll goes with each of them. After them the reader looks up. */
const [BITE, BITES, LOOKS] = [1.25, 14, 17.3];
/** How long the upper arm of the reader is, and as long is the lower one. */
const UPPER = 14.8;
/** After so much of the scroll the same words come again. */
const PATTERN = 40;
const MOUTHFUL = PATTERN / BITES;
/** From the near edge of the scroll to its far one: it lies away from us, and whoever reads has turned it to the light. */
const [LIES, TURNED] = [[5, -11], [-10, -6]] as const;
/** The words of three lines, from where to where in the pattern. */
const WORDS = [
  [0.24, 9, 14], [0.24, 16, 19], [0.24, 21, 29], [0.24, 31, 34], [0.24, 36, 40],
  [0.5, 9, 12], [0.5, 14, 21], [0.5, 23, 27], [0.5, 29, 37],
  [0.76, 9, 17], [0.76, 19, 23], [0.76, 25, 28], [0.76, 30, 35], [0.76, 37, 40],
] as const;

/** Wiki: everything is written on it, and it is as long as the meadow. At one end somebody very old reads it with a finger under the line, and at the other end a goat eats it. */
export const eatenFromTheEnd: MakeOwnPage = (look) => {
  const { light, inks, ink, wash, edge, soft, dark, white, whiteDark, inked, round, limb, ground, grass, lantern, pale, near, behind, skinOf, head, warmEdge } = workday(look);
  const own = skinOf("light");
  const [paper, shade, words] = [ink(0.96, 0.7, [248, 236, 208]), ink(0.96, 0.56, [222, 204, 166]), ink(0.6, 0.5, inks.line)];
  const [red, coat, coatDark, stone] = [wash(inks.trail, 0.92), wash(inks.slate, 0.8), wash([66, 84, 116], 0.86), wash(inks.rock, 0.76)];
  const [fur, furDark, horn, hoof] = [wash([206, 190, 168], 0.9), wash([166, 146, 124], 0.9), wash([140, 122, 104], 0.86), wash([90, 72, 60], 0.9)];

  /** Its head and neck, that grow out of 0, 0, look to the right and are turned by `nods`. */
  const goatHead = (g: Pen, nods: number, chews: number, up: number, open: number, ears: number) => {
    for (const [x, y] of [[8.6, -21], [5.6, -20]] as const) limb(g, horn, 2, `M${x} ${y}C${x - 1} ${y - 7} ${x - 7} ${y - 10} ${x - 12} ${y - 6}`);
    // However it holds its head, its neck ends at the same place on its back and on its chest.
    const onBody = (dx: number, dy: number): Place => [dx * Math.cos(nods) + dy * Math.sin(nods), dy * Math.cos(nods) - dx * Math.sin(nods)];
    const [[backX, backY], [chestX, chestY]] = [onBody(-8.4, 1.7), onBody(3.1, 10.2)];
    const [nape, throat] = [`M${backX} ${backY}C-4 -5 -1 -13 4 -18`, `14 -11C9 -5 ${chestX + 1.5} ${chestY - 7} ${chestX} ${chestY}`];
    fill(g, fur, `${nape}L${throat}Z`);
    line(g, edge, 0.9, `${nape}M${throat}`);
    // The lower jaw goes from side to side.
    at(g, 1.1 * chews, 0.5 * Math.abs(chews), 0, 1, () => {
      inked(g, whiteDark, "M12 -9.6Q15 -2 13.4 1Q18.6 -1.4 18 -8.4Z", 0.8);
      inked(g, fur, "M10 -11.6L22.4 -10.6Q22 -7 17 -7.2Q12.6 -7.6 10 -11.6Z", 0.8);
    });
    inked(g, fur, "M2.4 -16C2.6 -22 9 -23 13 -20.6L23 -14.6Q25.4 -11.8 22.6 -10.2Q17 -9.6 13 -11Q4 -10.4 2.4 -16Z");
    fill(g, white, "M12.6 -19.8L22 -14.4L21 -13Q16 -14.6 12 -17.4Z");
    oval(g, dark, 22, -13, 0.8, 0.7);
    if (open > 0.3) {
      oval(g, light ? "#f2cf78" : "#d9b45f", 11.4, -17.2, 2, 1.8 * open);
      line(g, dark, 1.2, `M${10.4 + 0.5 * up} ${-17.3 - 0.7 * up}h2`);
    } else line(g, dark, 0.8, "M9.6 -17.2q1.7 1.2 3.4 0");
    line(g, edge, 0.8, "M9 -19.6Q11.4 -20.6 13.8 -19");
    at(g, 4.4, -16.6, 0.5 + 0.4 * ears, 1, () => { inked(g, furDark, "M0 -1.8Q-6 -3 -10 1.6Q-5 4 0 2Z", 0.8); });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A monastery on its rock, so steep that everything goes up on a rope.
          fill(g, pale, "M-330 0V-14Q-250 -26 -180 -20Q-60 -10 40 -14Q140 -20 230 -12V0Z");
          fill(g, near, "M-150 0C-146 -18 -140 -30 -142 -44L-136 -56H-88L-84 -46C-86 -30 -78 -14 -74 0Z");
          fill(g, near, "M-134 -55V-68L-126 -75L-118 -68V-72H-106V-78L-100.4 -88L-95 -78V-66H-90V-55Z");
          fill(g, pale, "M-129 -58V-65H-124V-58ZM-114 -60V-66H-110V-60ZM-102.6 -68V-74H-98.4V-68Z");
          line(g, near, 1.6, "M-91 -63H-76V-60");
        });
        ground(g);
        for (const [x, wide, seed] of [[-92, 16, 3], [18, 10, 8], [168, 22, 5], [-22, 12, 14]] as const) grass(g, x, 0.6, wide, seed);
        lantern(g, 160);
        inked(g, stone, `M${READER - 12} 1Q${READER - 13} -14 ${READER - 6} -16.6Q${READER + 8} -19 ${READER + 15} -15Q${READER + 20} -8 ${READER + 18} 1Z`);
        line(g, soft, 0.7, `M${READER + 8} -13Q${READER + 13} -10 ${READER + 13} -4M${READER + 4} -4H${READER + 9}`);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The basket goes up empty and comes down with something in it, or the other way round.
          const y = -30 - 26 * Math.cos((t / 60) * TAU);
          line(g, near, 0.8, `M-76 -60V${y}`);
          fill(g, near, `M-80 ${y + 1}H-72L-73.4 ${y + 7}H-78.6ZM-79 ${y + 1}L-76 ${y - 4}L-73 ${y + 1}Z`);
        });
        const isEating = since < BITE * BITES;
        const looks = momentOf(since, [LOOKS], 2, 0.35);
        const inBite = isEating ? (since % BITE) / BITE : 0;
        const tugs = smooth(inBite / 0.14) * (1 - smooth((inBite - 0.2) / 0.5));
        const gone = (isEating ? Math.floor(since / BITE) + smooth((inBite - 0.02) / 0.2) : BITES) * MOUTHFUL;
        const chews = isEating ? Math.sin(inBite * TAU * 2) * smooth((inBite - 0.2) / 0.1) * (1 - smooth((inBite - 0.9) / 0.1)) : 0;

        // The goat, and where its mouth is.
        const nods = 0.42 - 0.12 * tugs - 0.5 * looks + 0.02 * often(15);
        const [neckX, neckY] = [GOAT + 14 - 1.4 * tugs, -29];
        const [mouthX, mouthY] = [neckX + 19 * Math.cos(nods) + 8.6 * Math.sin(nods), neckY + 19 * Math.sin(nods) - 8.6 * Math.cos(nods)];
        at(g, GOAT, 0, 0, 1, () => {
          for (const x of [-10, 12.6]) { limb(g, furDark, 3, `M${x} -15L${x - 0.6} -2`); line(g, hoof, 3.6, `M${x - 0.6} -1.4V-.6`); }
          at(g, -18, -31, 0.2 * often(26) + 0.3 * looks, 1, () => inked(g, fur, "M2 3Q-6 0 -7.4 -8Q-1 -7 4 -1.4Z"));
          inked(g, fur, "M-20 -27C-20 -34 -12 -35 0 -34C8 -34 14 -38 18 -34C21 -27 17 -16 10 -14.6Q-4 -12 -15 -14.4C-20 -16.6 -20.6 -22 -20 -27Z");
          line(g, soft, 0.6, "M-13 -17.6Q-2 -15 8 -17.4M-10 -20Q-3 -18 3 -19.6");
          for (const x of [-15, 8]) { limb(g, fur, 3.2, `M${x} -16L${x + 0.4} -2`); line(g, hoof, 3.8, `M${x + 0.4} -1.4V-.6`); }
        });

        at(g, READER, 0, 0, 1, () => {
          limb(g, coatDark, 8, "M2 -20Q-10 -21 -14 -19L-15 -6");
          inked(g, wash([104, 78, 60], 0.9), "M-11 -5V.6H-23Q-23 -4 -17 -5.4Z");
        });
        // The scroll: out of the goat's mouth, over the meadow in folds, up over the reader's knees.
        const fold = 7.4 * (1 - 0.3 * tugs) + 0.5 * often(9);
        const way = softly([
          [mouthX, mouthY + 5], [mouthX + 4, mouthY + 14], [14 - 2 * tugs, -2], [22 - 2 * tugs, -1.6], [30 - 1.6 * tugs, -1.4 - fold], [38 - 1.2 * tugs, -1.6], [46 - tugs, -1.4 - fold * 1.1],
          [54 - 0.6 * tugs, -1.6], [62 - 0.3 * tugs, -1.4 - fold], [70, -1.6], [80, -1.4], [91, -4], [101, -12], [110, -22], [114, -26],
        ], 6);
        const width = way.map(([x]) => mix(LIES, TURNED, smooth((x - 74) / 24)));
        const far = way.map(([x, y], i) => [x + width[i][0], y + width[i][1]] as const);
        const sheet = `${drawn(way)}L${drawn([...far].reverse()).slice(1)}Z`;
        fill(g, paper, sheet);
        // What goes down to the right lies in the shade.
        let shades = "";
        for (let i = 1; i < way.length; i++) if (way[i][1] - way[i - 1][1] > 0.35 && way[i][0] > 24) shades += `M${way[i - 1].join(" ")}L${way[i].join(" ")}L${far[i].join(" ")}L${far[i - 1].join(" ")}Z`;
        fill(g, shade, shades);
        const long = [0];
        for (let i = 1; i < way.length; i++) long.push(long[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
        const whole = long[long.length - 1];
        /** A place on the scroll: so far from the reader's end, and so far across it. */
        const on = (along: number, across: number): Place => {
          const s = whole - along;
          const i = Math.max(1, long.findIndex((reached) => reached >= s));
          const k = (s - long[i - 1]) / (long[i] - long[i - 1]);
          const edgeAt = mix(way[i - 1], way[i], k);
          const end = mix(far[i - 1], far[i], k);
          return [edgeAt[0] + (end[0] - edgeAt[0]) * across, edgeAt[1] + (end[1] - edgeAt[1]) * across];
        };
        const strip = (from: number, to: number, across: number) => drawn(Array.from({ length: 6 }, (_, i) => on(from + ((to - from) * i) / 5, across)));
        for (let start = (gone % PATTERN) - PATTERN; start < whole; start += PATTERN) {
          const shown = (a: number, b: number) => [Math.max(4, start + a), Math.min(whole - 1, start + b)] as const;
          const [a, b] = shown(1.6, 6.4);
          // Every chapter begins with a red letter.
          if (b - a > 1) fill(g, red, `${strip(a, b, 0.2)}L${strip(b, a, 0.82).slice(1)}Z`);
          let row = "";
          for (const [across, from, to] of WORDS) { const [c, d] = shown(from, to); if (d - c > 1) row += strip(c, d, across); }
          line(g, words, 0.8, row);
        }
        line(g, edge, 0.9, sheet);
        at(g, neckX, neckY, nods, 1, () => goatHead(g, nods, chews, looks, blinks(t, 7.4) * blinks(t, 14), 0.3 * often(13) + 0.6 * tugs));

        // Whoever reads.
        // Along the line, and quickly back to where the next one begins.
        const inLine = (t % 5) / 5;
        const reads = Math.min(inLine / 0.92, 1 - smooth((inLine - 0.92) / 0.08)) * (1 - looks);
        const breath = 0.5 * often(13);
        at(g, READER, 0, 0, 1, () => {
          limb(g, coatDark, 5, `M-4 -39L${elbow([-4, -39], [-16, -30], UPPER, [0.5, 1])}L-16 -30`);
          inked(g, coat, `M-9 -15C-12 -30 -10 -42 -4 -46Q4 -49 9 -44C15 -36 16 -24 13 -14Q2 -11 -9 -15Z`);
          line(g, soft, 0.8, "M8 -38Q12 -28 10 -16");
          // Her neck goes along with her head, up and down.
          const [headX, headY] = [-5 - 1.4 * looks, -55 + breath - 1.6 * looks];
          limb(g, own.shade, 7.8, `M2.6 -42L${headX + 3.6} ${headY + 4}`);
          // A shawl, with a knot in front.
          inked(g, red, "M-6.4 -45Q3 -50 9.4 -45C14 -40 16 -32 15 -25Q5 -26 -8 -33Q-9 -40 -6.4 -45Z");
          line(g, soft, 0.7, "M-5 -42Q4 -38 13.6 -34");
          at(g, headX, headY, 0.12 - 0.16 * looks, 1, () => {
            const turn = -0.78 - 0.1 * looks;
            // Her hair is in a knot behind.
            round(g, white, 10, -7.4, 4.4, 4.2);
            head(g, own, white, { turn, down: 1.8 - 2 * looks, lids: 0.3 * (1 - looks), open: blinks(t, 10.6), lift: 0.4 + 1.3 * looks, smile: 0.2, r: 1.4 });
            inked(g, white, "M-8.6 -4.4C-9 -12 4 -14.4 9 -6.4Q10.8 -2 8.8 2.4Q6.4 -3 2.6 -6.4Q-3 -6 -8.6 -4.4Z");
            line(g, soft, 0.6, "M-6 -7.4Q1 -9 7.6 -3M-3 -10Q4 -10 9 -5");
            // Glasses, low on the nose.
            g.strokeStyle = edge;
            g.lineWidth = 0.8;
            for (const x of [-7.6, -1.6]) { g.beginPath(); g.ellipse(x, 0.8, 2.5, 2.5, 0, 0, TAU); g.stroke(); }
            line(g, edge, 0.7, "M1 .4L7 -.6");
            warmEdge(g, 1, 9.4, 9.4, -0.6);
          });
          // One hand holds what has been rolled up, and one finger goes along under the line.
          round(g, shade, -14.6, -30, 3.4, 5.2, 0.5);
          line(g, soft, 0.7, "M-15.4 -31.6Q-13 -30 -14.6 -27.6");
          round(g, own.shade, -17.6, -28.4, 2.4, 2.4);
          const hand = [-20 - 5 * reads, -21.6 + 1.2 * reads - 2 * looks] as const;
          const wrist = reachOf([3, -40], [hand[0] + 6, hand[1] - 1], UPPER * 2);
          limb(g, coat, 5.4, `M3 -40L${elbow([3, -40], wrist, UPPER, [0.4, 1])}L${wrist}`);
          round(g, own.skin, hand[0] + 4.4, hand[1] - 0.8, 2.7, 2.3);
          limb(g, own.skin, 1.2, `M${hand[0] + 3} ${hand[1]}L${hand[0] - 1.6} ${hand[1] + 1.6}`);
        });
      },
    },
  };
};
