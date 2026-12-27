import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";
import { volumes } from "./volumes";

/** How high the board of the table is, where the glossary stands on its rest and how large it is, how large its letters are, and where she sits herself. */
const [BOARD, MIDDLE, WIDE, HIGH, SIZE, SHE] = [-20, 98, 96, 48, 18, 184];
/** Where the fold of the book begins, and where a letter lies that has another one on it, or none. */
const [FOOT, LOW, HEAPED] = [BOARD - 8.6, BOARD - 6.4, BOARD - 15.4];

type Letter = { letter: string; colour: Rgb; place: Place };
const [BLUE, GREEN, BROWN, RED]: readonly Rgb[] = [[62, 92, 138], [66, 116, 92], [134, 88, 56], [196, 72, 58]];
/** Large and in colours, as in an old book. No two of them next to each other make a word in any language that is kept here. */
const STAY: readonly Letter[] = [
  { letter: "K", colour: GREEN, place: [-39, -34] }, { letter: "V", colour: BROWN, place: [-24, -35] }, { letter: "B", colour: BLUE, place: [-9.6, -34] },
  { letter: "F", colour: BLUE, place: [-39, -14] }, { letter: "M", colour: GREEN, place: [-24, -15] }, { letter: "T", colour: BROWN, place: [-9.6, -14] },
];
/** Those of the right page: when each slides off, where it comes to lie on the table, and how. The red one is pulled out, and those next to it go first. She puts them back in this order. */
const FALL: readonly (Letter & { slips: number; heap: Place; lies: number })[] = [
  { letter: "G", colour: BLUE, place: [9.6, -34], slips: 2.72, heap: [118, HEAPED], lies: 0.44 },
  { letter: "Z", colour: BROWN, place: [24, -35], slips: 2.42, heap: [133, HEAPED + 0.6], lies: -0.62 },
  { letter: "R", colour: GREEN, place: [39, -34], slips: 2.1, heap: [146, LOW], lies: 0.98 },
  { letter: "Q", colour: BROWN, place: [9.6, -14], slips: 2.56, heap: [111, LOW], lies: -1.2 },
  { letter: "X", colour: BLUE, place: [24, -15], slips: 2.24, heap: [127, LOW], lies: 0.5 },
  { letter: "A", colour: RED, place: [39, -14], slips: 6.6, heap: [160, LOW + 0.4], lies: 2.72 },
];
/** When the first letter goes back, how long each of them takes, when the last one stands, and when it turns over by itself. */
const [BACK, EACH] = [7, 1.68];
const [ALL, OVER] = [BACK + EACH * FALL.length, 17.5];
/** Second by second of every twenty: the tip of the tweezers at the red letter, and what they do with it: they pull, it gives way all at once, and she holds it up. */
const [aX, aY] = [MIDDLE + 39, FOOT - 14];
const WAITS: Place = [aX + 15, aY - 27];
const beforeTheHeap = waypoints([[0, aX, aY], [0.9, aX, aY], [1.75, aX + 3.4, aY - 1], [2.05, 152, -62], [2.3, 154, -65], [5.9, 154, -65], [6.6, ...FALL[5].heap], [6.75, ...FALL[5].heap], [BACK, 140, -34]]);
const afterwards = waypoints([[ALL, aX, aY], [ALL + 0.4, ...WAITS], [19.2, ...WAITS], [19.8, aX, aY], [20, aX, aY]]);
/** Where the tweezers point from her hand, and how far she bends over the page. */
const pointsAndBends = waypoints([[0, 0.12, 1], [1.2, 0.12, 1], [1.8, 0.2, 0.86], [2.2, 1, -0.16], [2.6, 1, 0], [5.9, 1, 0], [6.6, -0.5, 0.2], [BACK, -0.62, 0.6], [BACK + EACH, -0.62, 0.66], [BACK + EACH * 2, -0.62, 0.3], [BACK + EACH * 3, -0.62, 0.5], [BACK + EACH * 4, -0.62, 0.66], [BACK + EACH * 5, -0.62, 0.4], [ALL - 0.3, -0.3, 0.4], [ALL + 0.4, 1.35, -0.1], [19.1, 1.35, -0.1], [19.8, 0.12, 1], [20, 0.12, 1]]);
const turnOfTheFace = waypoints([[0, -0.9, 0.7], [1.8, -0.9, 0.6], [2.2, -0.8, 0.1], [3.1, -0.8, 0.1], [3.5, -0.8, 1], [4.9, -0.8, 1], [5.2, 0, 0.1], [5.7, 0, 0.1], [6.1, -0.8, 0.8], [ALL, -0.8, 0.7], [ALL + 0.4, 0, 0], [19, 0, 0], [19.4, -0.9, 0.6], [20, -0.9, 0.7]]);

/** Glossary: one letter stands on its head. She pulls it out, and the whole page comes down with it. She puts them all back one by one, closes her eyes for being so proud, and the red one turns over again by itself. */
export const oneUpsideDown: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, floor, shine, glass, paper, white, skins, pick, hint, pale, near, behind } = room;
  const { front, hand } = readers(room);
  const { open } = volumes(room);
  const who: Reader = { skin: skins.dark, hair: "afro", ink: pick("#a5a09c", "#8b8683"), glasses: "round", frame: wash(ink.brass, 1, 0.9) };
  const [cardigan, cardiganDark] = [wash([204, 160, 82]), wash([178, 134, 64])];
  const [brass, steel] = [wash(ink.brass, 0.95, 0.82), pick("#a9b6bd", "#8b979e")];

  /** One of the large letters, cut out with a thin edge of paper round it, so that it stays a letter among others. */
  const put = (g: Pen, { letter, colour }: Letter, x: number, y: number, turn: number, size = 1) => at(g, x, y, turn, size, () => {
    g.font = `700 ${SIZE}px Georgia, 'Times New Roman', serif`;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.lineJoin = "round";
    g.lineWidth = 2.6;
    g.strokeStyle = paper;
    g.strokeText(letter, 0, SIZE * 0.34);
    g.fillStyle = wash(colour, 1, 0.94);
    g.fillText(letter, 0, SIZE * 0.34);
  });
  const home = ({ place }: Letter): Place => [MIDDLE + place[0], FOOT + place[1]];

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A corridor of small drawers, and beside them the lift for the books, in its shaft.
          fill(g, pale, "M-236 2V-122H-52V2Z");
          for (let row = 0; row < 8; row++) for (let x = -228; x < -62; x += 21) fill(g, near, `M${x} ${-10 - row * 14}h18v11h-18Z`);
          fill(g, light ? "rgba(255,255,255,.6)" : "rgba(10,12,18,.4)", Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (_x, i) => `M${-222 + i * 21} ${-7.6 - row * 14}h6.6v3h-6.6Z`).join("")).join(""));
          fill(g, near, "M-44 2V-122H-40V2ZM-2 2V-122H2V2Z");
        }, [-260, 44]);
        floor(g, "boards");
        // The lamp that bends over her work.
        const lamp = "M18 -22V-52L28 -73";
        shine(g, 32, -66, 48, BOARD, { mouth: [-65.4, 9.6], wide: 40 });
        line(g, rim, 3.2, lamp); line(g, brass, 1.7, lamp);
        round(g, brass, 18, -52, 2.2, 2.2, 0, 0.7);
        round(g, glass("#ffffff", "#fff0c4"), 32, -65.6, 2.8, 2.8, 0, 0.6);
        inked(g, wash(ink.navy, 0.9, 0.8), "M28.8 -79.4H35.2Q36.4 -74.4 42.4 -65.4H21.6Q27.6 -74.4 28.8 -79.4Z");
        inked(g, brass, `M8 ${BOARD}Q9 ${BOARD - 3.4} 18 ${BOARD - 3.6}T28 ${BOARD}Z`, 0.8);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // One of the drawers comes out, thinks about it, and goes in again. The lift goes up and down with what was ordered.
          const out = momentOf(t, [12, 41], 5, 0.8);
          if (out > 0) { g.globalAlpha = Math.min(1, 3 * out); fill(g, near, `M${-123 - out} ${-66 - out}h${18 + 2 * out}v${11 + 5 * out}h${-18 - 2 * out}Z`); fill(g, hint([255, 255, 255], light ? 0.7 : 0.1), `M${-121} ${-64}h14l1 -3h-16Z`); g.globalAlpha = 1; }
          const y = -34 - 34 * often(2);
          line(g, near, 1.4, `M-21 -122V${y - 30}`);
          fill(g, near, `M-38 ${y - 30}H-4V${y - 27}H-38ZM-38 ${y}H-4V${y + 3}H-38ZM-38 ${y - 30}H-36V${y}H-38ZM-6 ${y - 30}H-4V${y}H-6Z`);
          fill(g, near, `M-33 ${y}V${y - 15}H-28V${y}ZM-27 ${y}V${y - 18}H-23V${y}ZM-21.6 ${y}V${y - 14}H-17V${y}ZM-15.6 ${y}L-11 ${y - 15}L-7.6 ${y - 14}L-11.4 ${y}Z`);
        }, [-260, 44]);

        const breath = 0.4 * often(15);
        /** What she thinks of it: of the red letter, of having it, of the heap, and of the whole page. */
        const wonders = smooth((s - 19.1) / 0.4) + 1 - smooth((s - 1.9) / 0.3);
        const pleased = momentOf(s, [2.1], 0.9, 0.3) + momentOf(s, [ALL], 1.7, 0.4);
        const dismay = smooth((s - 3.3) / 0.3) * (1 - smooth((s - 6.6) / 0.6));
        const [points, bends] = pointsAndBends(s);
        // To bend that far she needs room for her arm, and steps back.
        const stands = SHE + 13 * smooth((bends - 0.6) / 0.4);
        /** A place on her, as she bends over the page: the higher up, the further. */
        const bent = (x: number, y: number): Place => [stands + x + 0.32 * bends * (y - BOARD), y + 0.14 * bends * (BOARD - y) * smooth((-40 - y) / 20)];

        // ── She, behind the table ──
        at(g, stands, BOARD, 0, 1, () => {
          g.transform(1, 0, 0.32 * bends, 1, 0, 0);
          g.translate(0, -BOARD);
          inked(g, cardigan, `M-19 ${BOARD}L-18 -50Q-17 -60 -6 -62H6Q17 -60 18 -50L19 ${BOARD}Z`);
          inked(g, white, "M-6 -62.4L0 -50L6 -62.4Q0 -60 -6 -62.4Z", 0.8);
          line(g, soft, 0.8, `M0 -50V${BOARD}`);
          for (const y of [-44, -36, -28]) round(g, brass, 2.6, y, 1.1, 1.1, 0, 0.5);
        });
        const [turn, down] = turnOfTheFace(s);
        const [headX, headY] = bent(1.6 * turn, -74);
        at(g, headX, headY + breath, 0.05 * turn - 0.1 * bends, 1.1, () => front(g, who, {
          turn, gaze: [0.8 * turn, down], open: blinks(t, 15), isMerry: pleased > 0.5 && Math.abs(turn) < 0.5, brows: 0.6 + 2 * wonders + 2.4 * dismay, smile: 0.7 + 0.6 * pleased - 0.7 * wonders - 1.9 * dismay, says: 0.9 * dismay * (1 - smooth((s - 5) / 0.3)), blush: 0.6 + 0.6 * pleased,
        }));

        // ── The book on its rest: while she pulls, the whole right page goes along a little ──
        const pulled = smooth((s - 0.9) / 0.85) * (1 - smooth((s - 1.8) / 0.12));
        at(g, MIDDLE, FOOT, 0, 1, () => {
          inked(g, wash(ink.wood, 0.8, 0.62), "M-34 3H-27L-25 8.6H-36ZM34 3H27L25 8.6H36Z", 0.8);
          open(g, WIDE, HIGH, ink.slate);
          inked(g, wash(ink.wood), "M-52 1.6H52V5.6H-52Z", 0.8);
        });
        for (const letter of STAY) put(g, letter, ...home(letter), 0);

        // ── The table ──
        inked(g, wash(ink.wood), `M8 ${BOARD + 4}H15L14 .2H10ZM216 ${BOARD + 4}H223L221 .2H217Z`);
        inked(g, wash(ink.wood, 0.8, 0.62), `M13 ${BOARD + 3}H218V${BOARD + 8.4}H13Z`, 0.8);
        inked(g, wash([176, 130, 86], 0.94, 0.76), `M0 ${BOARD}H228V${BOARD + 4.4}H0Z`);

        // ── The tweezers: at the letter whose turn it is, or on the way to it ──
        const nth = Math.min(FALL.length - 1, Math.max(0, Math.floor((s - BACK) / EACH)));
        const since = (s - BACK) / EACH - nth;
        let [tip, grip]: [Place, number] = [beforeTheHeap(s), 1 - smooth((s - 6.62) / 0.13)];
        /** From the heap to its place, and how far on the way it is by now. */
        const carried = smooth((since - 0.2) / 0.5);
        const over = (from: Place, to: Place, k: number, high: number): Place => { const [x, y] = mix(from, to, k); return [x, y - high * Math.sin(k * Math.PI)]; };
        if (s >= BACK && s < BACK + EACH * FALL.length) {
          const own = FALL[nth];
          tip = over(own.heap, home(own), carried, 5);
          if (since > 0.82 && FALL[nth + 1]) tip = over(home(own), FALL[nth + 1].heap, smooth((since - 0.82) / 0.18) * 0.5, 0);
          if (since < 0.18 && nth) tip = over(home(FALL[nth - 1]), own.heap, 0.5 + 0.5 * smooth(since / 0.16), 0);
          grip = smooth((since - 0.1) / 0.08) * (1 - smooth((since - 0.76) / 0.05));
        } else if (s > BACK) [tip, grip] = [afterwards(s), smooth((s - 19.75) / 0.2)];

        // ── The letters: those below in the heap first, and the one that she holds last ──
        const held: (() => void)[] = [];
        for (const [i, own] of [...FALL.entries()].sort(([, a], [, b]) => b.heap[1] - a.heap[1])) {
          const [x, y] = home(own);
          const isLast = i === FALL.length - 1;
          if (s < own.slips) {
            // The red one hangs in the tweezers. The others lean after it as long as it holds.
            if (isLast) held.push(() => put(g, own, ...tip, Math.PI - (Math.PI - own.lies) * smooth((s - 1.85) / 0.4) + 0.08 * pulled * Math.sin(s * 11)));
            else put(g, own, x + 2.4 * pulled, y + 0.8 * pulled, (0.1 + 0.012 * own.place[0] * (own.place[1] < -20 ? 0.5 : 0.2)) * pulled);
          } else if (s < BACK + EACH * i) {
            // Down the page, over the ledge, and a small jump on the table. The red one she lays there herself.
            const k = isLast ? 1 : Math.min(1, (s - own.slips) / 0.62);
            const lands = Math.max(0, Math.sin(Math.min(1, Math.max(0, (s - own.slips - 0.62) / 0.24)) * Math.PI));
            put(g, own, x + (own.heap[0] - x) * smooth(k * 1.1 - 0.1), y + (own.heap[1] - y) * k * k - 2.4 * lands, own.lies * smooth(k) + 0.1 * lands);
          } else if (i === nth && since < 0.8 && s < BACK + EACH * FALL.length) {
            const [lx, ly] = since < 0.2 ? own.heap : tip;
            held.push(() => put(g, own, lx, ly, own.lies * (1 - carried)));
          } else {
            // As soon as nobody looks the red one turns over, with a small hop.
            const k = isLast ? smooth((s - OVER) / 1.3) : 0;
            put(g, own, x, y - 2.6 * Math.sin(k * Math.PI), Math.PI * k);
          }
        }
        for (const one of held) one();

        // ── Her arms ──
        const arm = (from: Place, to: Place, side: 1 | -1, out: number, holds: () => void, before?: () => void) => {
          const [elbow, wrist] = reach({ from, to, half: 21, bends: [side * out, 1] });
          pipe(g, side < 0 ? cardigan : cardiganDark, 8.4, `M${from}L${elbow}L${mix(elbow, wrist, 0.82)}`);
          before?.();
          at(g, wrist[0], wrist[1], Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]), 1.06, () => { g.scale(1, side); holds(); });
        };
        const wrist: Place = [tip[0] + 4 + 17 * Math.cos(points), tip[1] - 4 + 17 * Math.sin(points)];
        const [wide, length] = [2.6 - 1.7 * grip, 17];
        const tweezers = () => at(g, wrist[0], wrist[1], points + Math.PI, 1, () => {
          const legs = `M-3 0Q${length * 0.5} ${wide * 1.5} ${length - 1} ${wide * 0.5}M-3 0Q${length * 0.5} ${-wide * 1.5} ${length - 1} ${-wide * 0.5}`;
          line(g, rim, 2.4, legs); line(g, steel, 1.1, legs);
        });
        arm(bent(-16, -54), wrist, -1, 0.5, () => hand(g, who.skin, 1), tweezers);
        const toCheek = smooth((s - 3.4) / 0.5) * (1 - smooth((s - 6.3) / 0.6));
        // Under the chin, with the elbow before her chest: nearer to the ear it would stand out beside her head.
        arm(bent(16, -54), mix([stands + 20, BOARD - 5], [stands + 7, -60 + breath], toCheek), 1, 0.6, () => hand(g, who.skin, 0));
      },
    },
  };
};
