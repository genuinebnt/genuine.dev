import type { MakeOwnPage } from "../../costume";
import { flowing, tapered } from "../../flowing";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";
import { volumes } from "./volumes";

/** The fold of the great book, how wide and how high it is on its slope, and the line in question, from its first word to its last. */
const [FOLD, WIDE, HIGH, SILL] = [122, 164, 78, -9];
/** The desk with all that is on it is a little smaller, and so far to the left, so that there is room for whoever wants to read. */
const HERE = { x: -34, size: 0.9 };
/** The reader sits so far to the left of the places below. */
const READER = -10;
/** The shoulder of the arm that is nearer to us, and how much larger than others this reader is, for the cat is as large as a cat. */
const [SHOULDER, SIZE]: readonly [Place, number] = [[203, -43], 1.62];
const ANSWER = { y: -31, from: 52, to: 193 };
/** Second by second of every twenty: where the fingertip is. It lifts the tail, waits and drums on the ledge, runs along the line while it is free, and has to wait again. */
const finger = waypoints([[2.6, 187, -43], [3.1, 208, -40], [4, 206, -13], [10.5, 206, -13], [11.4, 183, -24], [12.9, 197, -24], [13.4, 207, -40], [14.2, 206, -13], [15.6, 206, -13], [16.4, 200, -24], [17.4, 187, -43]]);

/** Wiki: what one wants to know is on this page, and on this page lies the cat. A finger lifts her tail: there it goes on. */
export const sheLiesOnTheAnswer: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, inked, round, pipe, reach, floor, shine, glass, burns, skins, pick, dark, white, dusk, pale, near, behind } = room;
  const { pointing, side, hand } = readers(room);
  const who: Reader = { skin: skins.warm, hair: "bob", ink: pick("#38333f", "#4a4452"), glasses: "round" };
  const [jumper, jumperDark, stripes] = [pick("#f1ece2", "#c6bfb4"), pick("#d9d3c8", "#aaa398"), wash([72, 104, 142], 0.92, 0.84)];
  const [jeans, brass] = [wash(ink.denim), wash(ink.brass, 0.95, 0.82)];
  const { open, writing } = volumes(room);
  /** Black as a cat can be: only her outline is darker, and what is under her chin a little less so. */
  const [coal, coalDark, bib] = [pick("#4d4857", "#4b4655"), pick("#3f3a48", "#3d3846"), pick("#5e5969", "#5b5665")];
  /** How her fur lies one sees by where it shines. */
  const sheen = pick("rgba(214,208,230,.42)", "rgba(206,200,224,.3)");
  const marker = pick("#f7d55c", "#b8923a");
  const motes = Array.from({ length: 16 }, (_, i) => { const q = seeded(40 + i); return [q(), q(), 0.5 + 0.5 * q(), q()] as const; });

  /** Long fur: an outline whose every tuft goes the way of the hair. */
  const fur = (places: readonly Place[], tuft: number, seed: number) => {
    const q = seeded(seed);
    return `M${places[0]}${places.slice(1).map((to, i) => {
      const from = places[i];
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const far = Math.hypot(dx, dy) || 1;
      const tip = tuft * (0.7 + 0.6 * q());
      return `Q${(from[0] + dx * 0.7 + (dy / far) * tip).toFixed(1)} ${(from[1] + dy * 0.7 - (dx / far) * tip).toFixed(1)} ${to[0].toFixed(1)} ${to[1].toFixed(1)}`;
    }).join("")}Z`;
  };

  const here = (g: Pen, draw: () => void) => at(g, HERE.x, 0, 0, HERE.size, draw);

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A pillar, the stair that goes round it, and a slit of a window at every turn.
          const slits = [[-128, -96], [-66, -62], [-128, -24]].map(([x, y]) => `M${x - 6} ${y + 14}V${y - 9}Q${x - 6} ${y - 16} ${x} ${y - 16}Q${x + 6} ${y - 16} ${x + 6} ${y - 9}V${y + 14}Z`);
          fill(g, pale, "M-168 2V-122H-30V2Z");
          for (const slit of slits) { fill(g, light ? "#fdfdfb" : "#10131d", slit); }
          dusk(g, slits.join(""), [-110, -10]);
          for (let turn = 0; turn < 3; turn++) for (let i = 0; i < 9; i++) {
            const [x, y] = [-160 + i * 15, 2 - turn * 40 - i * 4.4];
            fill(g, near, `M${x} ${y}h15.4v-4.4h-15.4Z`);
            if (turn < 3) line(g, near, 0.9, `M${x + 7} ${y - 4}v-14`);
          }
          for (let turn = 0; turn < 3; turn++) line(g, near, 1.6, `M-160 ${-16 - turn * 40}L-25 ${-55.6 - turn * 40}`);
          fill(g, near, "M-108 2V-122H-84V2Z");
        }, [-230, -4]);
        floor(g, "boards", 3.4);
        here(g, () => {
        // The slope, and the ledge that keeps the book on it.
        inked(g, wash(ink.wood, 0.8, 0.6), "M44 -6H204L200 .2H48Z");
        inked(g, wash([128, 92, 62], 0.9, 0.72), "M36 -6V-10H212V-6Z");
        at(g, FOLD, SILL - 1, 0, 1, () => open(g, WIDE, HIGH, ink.oxblood, (h, w) => {
          line(h, wash(ink.oxblood, 0.8), 2, `M14 9H${w - 18}`);
          writing(h, 10, 18, w - 20, 7, 5.6, 5, 1.5);
          writing(h, 10, 66, w - 20, 2, 5.6, 8, 1.5);
        }, (h, w) => {
          line(h, wash(ink.oxblood, 0.8), 2, `M12 9H${w - 34}`);
          writing(h, 10, 18, w - 20, 7, 5.6, 14, 1.5);
          writing(h, 10, 66, w - 20, 2, 5.6, 21, 1.5);
        }));
        // Somebody has marked the line that matters.
        fill(g, marker, `M${ANSWER.from} ${ANSWER.y - 4.4}L${ANSWER.to} ${ANSWER.y - 4}L${ANSWER.to + 1.4} ${ANSWER.y + 3.4}L${ANSWER.from - 1} ${ANSWER.y + 3}Z`);
        writing(g, ANSWER.from + 2, ANSWER.y - 0.4, 66, 1, 4, 33, 1.9, dark);
        writing(g, FOLD + 8, ANSWER.y - 0.4, 100, 1, 4, 34, 1.9, dark);
        // The lamp beside it: a ball of milky glass on a foot of brass.
        shine(g, 24, -40, 62, -3);
        line(g, rim, 4, "M24 -6V-30"); line(g, brass, 2.4, "M24 -6V-30");
        round(g, brass, 24, -18, 2.6, 2.6, 0, 0.8);
        inked(g, brass, "M12 -2.2C12 -5.4 18 -7.4 24 -7.4C30 -7.4 36 -5.4 36 -2.2Z", 1);
        round(g, glass("#e8ecea", "#fff0c4"), 24, -40, 11.6, 11.6, 0, 1.1);
        fill(g, burns ? "rgba(236,186,104,.3)" : "rgba(120,130,140,.2)", "M34.6 -44A11 11 0 0 1 14.6 -34.4Q29 -32 34.6 -44Z");
        line(g, "#ffffff", 2, "M16.2 -42Q17.2 -47 21.4 -48.2");
        inked(g, brass, "M18.4 -31.4H29.6L27.6 -27.4H20.4Z", 0.9);
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // Dust, in what falls in from the middle window.
          for (const [u, v, size, late] of motes) {
            const k = (u + t / 60) % 1;
            const [x, y] = [-88 + 78 * k, -60 + 46 * k + (v - 0.5) * 20 + 2 * often(3, late * 6)];
            oval(g, light ? `rgba(206,170,110,${0.5 * Math.sin(k * Math.PI) * size})` : `rgba(190,196,220,${0.3 * Math.sin(k * Math.PI) * size})`, x, y, 0.9 * size + 0.3);
          }
        }, [-230, -4]);

        const [tipX, tipY] = finger(s);
        const lifted = smooth((s - 16.2) / 0.7) + (1 - smooth((s - 2.7) / 0.45));
        /** How much the reader looks under the tail, and how much there is nothing to do but wait. */
        const peers = Math.min(1, lifted) + smooth((s - 10.6) / 0.6) * (1 - smooth((s - 13) / 0.4));
        const waits = smooth((s - 3.8) / 0.7) * (1 - smooth((s - 10) / 0.6)) + smooth((s - 14) / 0.6) * (1 - smooth((s - 15.8) / 0.6));

        // ── Whoever would like to know sits on the floor before the desk ──
        g.save();
        g.translate(READER, 0);
        const bow = 0.1 + 0.12 * peers - 0.04 * waits;
        const neck: Place = [207 - 34 * bow, -53 + 5 * bow];
        pipe(g, jeans, 11, "M218 -8L180 -14L200 -5", 2);
        /** The blue stripes of a sleeve, round the arm. */
        const ringed = (from: Place, to: Place, shares: readonly number[]) => {
          const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
          for (const [x, y] of shares.map((k) => mix(from, to, k))) line(g, stripes, 3, `M${x - 5 * Math.sin(a)} ${y + 5 * Math.cos(a)}L${x + 5 * Math.sin(a)} ${y - 5 * Math.cos(a)}`);
        };
        // One hand on a knee, or under the chin with the elbow on the other arm.
        const chin: Place = mix([188, -20], [neck[0] - 14.5, neck[1] + 10.5], waits);
        const [farElbow] = reach({ from: [204, -44], to: chin, half: 19, bends: [1, 0.6] });
        pipe(g, jumperDark, 10, `M204 -44L${farElbow}L${mix(farElbow, chin, 0.76)}`, 2);
        ringed([204, -44], farElbow, [0.75]);
        ringed(farElbow, chin, [0.24, 0.58]);
        const torso = `M194 0Q186 -26 ${neck[0] - 8} -44Q${neck[0] - 3} -52 ${neck[0] + 4} -51Q220 -49 227 -26Q230 -10 228 0Z`;
        inked(g, jumper, torso, 1.2);
        room.inside(g, torso, () => line(g, stripes, 3.4, [-40, -30, -20, -10, 0].map((y) => `M180 ${y - 3}Q206 ${y + 3} 236 ${y - 2}`).join("")));
        line(g, rim, 1.2, torso);
        at(g, neck[0] - 5 - 15 * bow, neck[1] - 11.6 + 5 * peers * bow, -bow - 0.16 * peers + 0.06 * waits, SIZE, () => {
          g.scale(-1, 1);
          side(g, who, { gaze: [0.5 - 0.5 * waits, 0.75 * peers - 0.8 * waits], open: blinks(t, 6.1) * (1 - 0.3 * waits), brows: 0.7 + 1.5 * peers, smile: 1.1 * (1 - waits), says: 0.35 * peers * Math.max(0, Math.sin(s * TAU * 0.3)) });
        });
        if (waits > 0.02) at(g, chin[0], chin[1], Math.atan2(chin[1] - farElbow[1], chin[0] - farElbow[0]), SIZE, () => hand(g, who.skin, 1));
        /** The arm that is nearer to us, from its shoulder to the tip of its finger, wherever that is on the desk. */
        const arm = () => at(g, READER, 0, 0, 1, () => {
          const shoulder: Place = [SHOULDER[0] - 5 * peers, SHOULDER[1]];
          const taps = waits * 4.6 * Math.max(0, Math.sin(s * 7.4));
          const tip: Place = [HERE.x - READER + HERE.size * tipX, HERE.size * tipY];
          const wrist: Place = [tip[0] + 20, tip[1] - 2 + 5 * smooth((tipY + 30) / 8) * smooth((204 - tipX) / 8)];
          const [elbow] = reach({ from: shoulder, to: wrist, half: 22, bends: [0.5, 1] });
          pipe(g, jumper, 11, `M${shoulder}L${elbow}L${mix(elbow, wrist, 0.86)}`, 2);
          ringed(shoulder, elbow, [0.3, 0.75]);
          ringed(elbow, wrist, [0.3, 0.7]);
          at(g, wrist[0], wrist[1], Math.atan2(tip[1] - wrist[1], wrist[0] - tip[0]), 0.64, () => { g.scale(-1, 1); pointing(g, who.skin, -taps); });
        });
        g.restore();

        // While it holds the tail up, the finger is under it.
        const isUnder = s < 3.05 || s > 15;
        if (isUnder) arm();

        here(g, () => {
        // She stretches: her hind end goes up, her chest stays where it is, and then she lets herself fall again.
        const stretch = smooth((s - 10.2) / 1.1) * (1 - smooth((s - 12.9) / 0.5));
        const breath = 0.8 * often(16);
        const flicks = momentOf(s, [5.4, 7.6], 0.5, 0.25);

        // ── The cat ──
        const rump: Place = [150 - 3 * stretch, -30 - 27 * stretch - 0.4 * breath];
        const root: Place = [170 - 11 * stretch, -26 - 34 * stretch];
        const tail = () => {
          const up = Math.min(1, lifted);
          const middle: Place[] = stretch > 0.02
            ? [root, mix([183, -23], [180, -70], stretch), mix([194, -26], [182, -98], stretch), mix([206, -32], [202, -92], stretch)]
            : [root, [180 - 2 * up, -22 - 34 * up], [193, -28 - 26 * up - 8 * flicks], [206, -32 + 4 * up - 14 * flicks + 1.4 * often(12)]];
          const [a, b, c, d] = middle;
          const long = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return mix(mix(mix(a, b, k), mix(b, c, k), k), mix(mix(b, c, k), mix(c, d, k), k), k); });
          // As thick at its root as further on, and it shines along its upper edge: thin there and with a line down its middle it would be a feather.
          const shape = tapered(long, (k) => 6.4 * (1 - k ** 7) + 1.6 * Math.sin(Math.PI * k));
          inked(g, coalDark, shape, 1);
          line(g, sheen, 1.1, flowing(long.slice(4, 9).map(([x, y]): Place => [x - 1, y - 4])));
        };
        // Her legs, when they are to be seen.
        if (stretch > 0.05) for (const [x, colour] of [[156, coalDark], [147, coal]] as const) {
          pipe(g, colour, 9, `M${x} ${rump[1] + 6}L${x + 5} ${-22 - 8 * stretch}L${x} -15`);
          inked(g, bib, `M${x - 8} -11.4Q${x - 9} -17 ${x - 2} -17H${x + 5}V-11.4Z`, 0.8);
        }
        tail();
        const back = -47 - breath * 0.5;
        const under = -13 - 26 * stretch;
        const body: Place[] = [[84, -20], [82, -32], [90, -42 + 3 * stretch], [106, back + 6 * stretch], [124, back - 1 - 6 * stretch], [142, back - 17 * stretch], [160 - 6 * stretch, back + 4 - 21 * stretch], [172 - 7 * stretch, -34 - 26 * stretch], [175 - 10 * stretch, -22 - 26 * stretch], [168 - 7 * stretch, under], [150, under + 1 - 2 * stretch], [128, under + 1 + 11 * stretch], [104, -12], [90, -12]];
        inked(g, coal, fur(body, -3.4, 9), 1);
        line(g, sheen, 1.1, `M${150} ${back + 7 - 18 * stretch}q14 ${3 - 2 * stretch} 15 ${14 - 2 * stretch}M118 ${back + 5}q-4 5 -3 10M130 ${back + 4 - 5 * stretch}q-4 5 -3 10M142 ${back + 6 - 12 * stretch}q-4 5 -3 10`);
        // The leg she lies on, drawn up under her. When she stands up behind she has the two others.
        if (stretch < 0.3) {
          g.save();
          g.globalAlpha *= 1 - smooth(stretch / 0.3);
          inked(g, bib, "M150 -17.6H134Q127 -17.4 125.6 -13.6Q125.4 -10.4 130 -10.4H154Z", 0.9);
          inked(g, coal, "M141 -13C133 -25 141 -39 154 -38.6C167 -38 172.6 -26 168 -15.4Q165 -10.4 156 -10.4H147Q143 -10.6 141 -13Z", 1);
          line(g, sheen, 1.1, "M147 -31q6 -4.4 12.6 -1.6");
          g.restore();
        }
        // The front paws, folded, or stretched as far as they go.
        for (const [x, y] of [[66, -13], [82, -11.6]] as const) inked(g, bib, `M${x + 22} ${y - 6}Q${x + 6 - 9 * stretch} ${y - 8} ${x + 1 - 9 * stretch} ${y - 4}Q${x - 2 - 9 * stretch} ${y + 1} ${x + 4 - 9 * stretch} ${y + 2}H${x + 20}Q${x + 27} ${y - 1.4} ${x + 22} ${y - 6}Z`, 0.9);
        const head: Place = [82 - 5 * stretch, -39 + 8 * stretch - 0.5 * breath];
        inked(g, bib, fur([[head[0] - 13, head[1] + 2], [head[0] - 15, head[1] + 12], [head[0] - 7, head[1] + 20], [head[0] + 2, head[1] + 23], [head[0] + 11, head[1] + 19], [head[0] + 17, head[1] + 10], [head[0] + 13, head[1]]], -3.4, 3), 0.9);
        const smug = momentOf(s, [0.6, 17.4], 1.6, 0.5);
        const asleep = smooth((s - 6) / 1.4) * (1 - smooth((s - 9.8) / 0.4));
        at(g, head[0], head[1], 0.05 * often(5) + 0.08 * stretch, 1.06, () => {
          for (const side of [-1, 1]) { inked(g, coal, `M${side * 3} -11L${side * 12} -20.6L${side * 13.6} -5Z`); fill(g, pick("#dcaeb0", "#a47a7e"), `M${side * 6} -11.4L${side * 11} -17L${side * 11.8} -8Z`); line(g, bib, 1, `M${side * 5.4} -9.6L${side * 9.4} -14.4M${side * 7.4} -8.6L${side * 11} -12.4`); }
          inked(g, coal, fur([[-13, -2], [-10.6, -9.6], [-4, -12.6], [4, -12.6], [10.6, -9.6], [13, -2], [13.4, 5], [7, 10.6], [0, 11.6], [-7, 10.6], [-13.4, 5]], -2.2, 6), 0.95);
          fill(g, bib, "M-3 2Q0 .6 3 2Q8 3 7.4 7Q4 10.6 0 10.6Q-4 10.6 -7.4 7Q-8 3 -3 2Z");
          for (const side of [-1, 1]) {
            const wide = Math.max(0.08, (0.8 - 0.3 * smug + 0.4 * momentOf(s, [2.9, 13.4], 1.4)) * (1 - asleep));
            if (wide < 0.14) { line(g, dark, 1.2, `M${side * 6.2 - 3.2} -1.4q3.2 2.2 6.4 0`); continue; }
            const eye = `M${side * 6.2 - 3.6} -1.6Q${side * 6.2} ${-1.6 - 6.4 * wide} ${side * 6.2 + 3.6} -1.6Q${side * 6.2} ${-1.6 + 5 * wide} ${side * 6.2 - 3.6} -1.6Z`;
            inked(g, pick("#9ccf63", "#94bd5c"), eye, 0.8);
            room.inside(g, eye, () => { oval(g, dark, side * 6.2 + 1.1 * (1 - smug), -1.8, 1.3, 2.8); oval(g, white, side * 6.2 + 0.7, -2.7, 0.55); });
            line(g, dark, 1.1, `M${side * 6.2 - 3.6} -1.6Q${side * 6.2} ${-1.6 - 6.4 * wide} ${side * 6.2 + 3.6} -1.6`);
          }
          inked(g, pick("#c98484", "#a56e70"), "M-1.8 2.2H1.8L0 4.4Z", 0.5);
          line(g, dark, 0.9, `M0 4.4V5.6M-4 ${5.4 - 1.2 * smug}Q-2.6 7.8 0 5.6Q2.6 7.8 4 ${5.4 - 1.2 * smug}`);
          line(g, white, 0.6, "M-6 4.4L-17 2.6M-6 5.6L-16.6 6.6M6 4.4L17 2.6M6 5.6L16.6 6.6");
        });

        });
        if (!isUnder) arm();
      },
    },
  };
};
