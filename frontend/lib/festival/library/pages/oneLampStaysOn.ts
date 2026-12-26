import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";
import { lineByLine, volumes } from "./volumes";

/** The board of the table, where the two of them sit behind it, where the fold of their book is, how wide one page of it is, and from where all that is counted, to the left. */
const [BOARD, HE, SHE, FOLD, PAGE, TURNED] = [-38, 105, 176, 136, 30, 256];
/** The table is round: its middle, and how wide and how deep its board is to each side of that. */
const [MIDDLE, WIDE, DEEP] = [143, 97, 8.6];
/** Second by second of every twenty: how far the page has gone over, from 0 to 1. A quarter of the way it waits for one of them: further up one would see it from its edge, and that is no page but a stick. */
const goesOver = waypoints([[3, 0.27, 0], [4.1, 1, 0], [4.101, 0, 0], [15.8, 0, 0], [16.8, 0.27, 0]]);
/** Her hand that turns the pages, while it does not. */
const free = waypoints([[4.2, 114, -46], [5.6, 158, -42], [14.8, 158, -42], [15.8, 166, -46]]);

/** Status: the stools are up, and he has come to lock the house. One lamp stays on, because he wants to know how it ends as well. She has moved the book over, and does not turn a page before the other one nods. */
export const oneLampStaysOn: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, inside, floor, shine, glass, tone, white, paper, dark, skins, pick, hint, burns, dusk, pale, near, behind } = room;
  const { front, hand } = readers(room);
  const { writing } = volumes(room);
  const she: Reader = { skin: skins.tan, hair: "scarf", ink: pick("#4a3936", "#54423e"), hat: wash([92, 150, 142], 0.94, 0.8), band: wash([228, 214, 176]) };
  const he: Reader = { skin: skins.fair, hair: "cap", ink: pick("#a8784e", "#8a6442"), hat: wash([158, 70, 66], 1, 0.94), band: wash([120, 48, 50], 1, 0.94), moustache: pick("#b98a5c", "#94704c"), brows: pick("#a8784e", "#8a6442") };
  const [dress, dressDark] = [wash([214, 132, 108]), wash([186, 106, 86])];
  const [coat, coatDark] = [wash([158, 164, 168], 0.92, 0.72), wash([130, 137, 143], 0.92, 0.74)];
  const [wood, woodDark, board] = [wash(ink.wood), wash(ink.wood, 0.8, 0.62), wash([176, 130, 86], 0.94, 0.76)];
  const brass = wash(ink.brass, 1, 0.92);
  /** The aisle between the dark shelves, and the high window at its end. */
  const PANE = "M-104 -34V-96Q-104 -108 -92 -110Q-80 -108 -80 -96V-34Z";

  const [amber, leaf, berry] = ([[232, 178, 84], [104, 154, 104], [190, 84, 70]] as const).map((own) => tone(burns ? 0.96 : light ? 0.84 : 0.7, own));
  /** The last one: a dome of coloured glass, 45 high, one leaf beside the other round its edge. Its foot is at 0, 0. */
  const lastLamp = (g: Pen) => {
    shine(g, 0, -28, 48, 0, { mouth: [-26, 15], wide: 26 });
    line(g, rim, 4, "M0 -3V-28"); line(g, brass, 2.4, "M0 -3V-28");
    inked(g, brass, "M-9 .4C-9 -2.6 -4 -4.4 0 -4.4C4 -4.4 9 -2.6 9 .4Z", 0.8);
    round(g, brass, 0, -12, 2.4, 2.4, 0, 0.7);
    round(g, glass("#ffffff", "#fff0c4"), 0, -25.4, 3, 3, 0, 0.6);
    const dome = "M-18 -25C-17 -37 -9 -42 -3.6 -43H3.6C9 -42 17 -37 18 -25Q15.6 -23 13.5 -25T9 -25T4.5 -25T0 -25T-4.5 -25T-9 -25T-13.5 -25T-18 -25Z";
    inked(g, amber, dome, 0.9);
    inside(g, dome, () => {
      for (const x of [-14, -7, 0, 7, 14]) { fill(g, leaf, `M${x} -24Q${x - 4.4} -29 ${x * 0.9} -34.4Q${x + 4.4} -29 ${x} -24Z`); }
      for (const x of [-10.6, -3.6, 3.6, 10.6]) round(g, berry, x, -27.4, 1.7, 1.7, 0, 0.4);
      line(g, soft, 0.6, "M-9 -24Q-10 -36 -2.4 -43M9 -24Q10 -36 2.4 -43M-18 -34.6Q0 -38.4 18 -34.6");
    });
    line(g, rim, 0.9, dome);
    inked(g, brass, "M-4 -43Q0 -47.4 4 -43Z", 0.7);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // Shelf behind shelf, each smaller than the one before.
          fill(g, pale, "M-250 2V-124H44V2Z");
          fill(g, light ? "#fdfdfb" : "#141826", PANE);
          dusk(g, PANE, [-108, -34]);
          line(g, near, 2, `${PANE}M-92 -110V-34M-104 -90H-80M-104 -72H-80M-104 -54H-80`);
          for (const [i, far] of [[0, 30], [1, 56], [2, 92]] as const) {
            const [top, low] = [-78 - 18 * i, -10 + 6 * i];
            g.globalAlpha = 0.55 + 0.22 * i;
            for (const way of i ? [-1] : [-1, 1]) {
              const [a, b] = [-92 + way * far, -92 + way * (far + 28 + 10 * i)];
              fill(g, near, `M${a} ${low}V${top}H${b}V${low}Z`);
              const rows = [0.06, 0.29, 0.52, 0.75].map((k) => top + (low - top) * k);
              for (const [row, y] of rows.entries()) {
                const deep = (low - top) * 0.17;
                const backs = [0.08, 0.2, 0.3, 0.45, 0.56, 0.7, 0.82].filter((_, n) => (n + row + i) % 5 !== 2);
                fill(g, light ? "rgba(255,255,255,.62)" : "rgba(12,14,20,.42)", backs.map((k, n) => { const x = Math.min(a, b) + Math.abs(b - a) * k; const wide = Math.abs(b - a) * 0.08; return `M${x} ${y + deep}V${y + (n % 3) * deep * 0.16}H${x + wide}V${y + deep}Z`; }).join(""));
              }
            }
            g.globalAlpha = 1;
          }
          // The next table is done: its stools stand on it, their legs in the air.
          fill(g, near, "M-60 -34H40V-29.4H-60ZM-54 -30H-49.4V2H-54Z");
          for (const x of [-43, -14]) { fill(g, near, `M${x - 12} -39H${x + 12}V-33H${x - 12}Z`); line(g, near, 3, `M${x - 8} -38L${x - 10} -64M${x + 8} -38L${x + 10} -64M${x - 9} -50H${x + 9}`); }
        }, [-250, 40]);
        floor(g, "boards");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The last lamp but one, over the aisle. It goes out; somebody has forgotten something, and it goes on once more. By day it only swings.
          const on = 1 - momentOf(t, [27], 24, 0.5);
          at(g, -134, -124, 0.03 * often(8), 1, () => {
            line(g, near, 1.4, "M0 0V26"); fill(g, near, "M-9 34Q-8 26 0 26T9 34Z");
            if (burns && on > 0) { fill(g, hint(ink.lamp, 0.9 * on), "M-4 34a4 3.4 0 0 0 8 0Z"); fill(g, `rgba(${ink.lamp},${(light ? 0.16 : 0.09) * on})`, "M-8 34H8L30 124H-30Z"); }
          });
        }, [-250, 40]);

        const [over] = goesOver(s);
        /** She has got to the end first, and waits. */
        const waits = smooth((s - 16.4) / 0.6) + 1 - smooth((s - 2.8) / 0.7);
        const nod = momentOf(s, [1.9], 1.2, 0.2) * Math.max(0, Math.sin((s - 1.9) * 10.4));
        const thanks = momentOf(s, [2], 1.4, 0.3);
        /** That was to be expected, and yet nobody has expected it. */
        const gasps = momentOf(s, [10], 2.6, 0.2);
        const glance = momentOf(s, [11.2], 1.7, 0.3);
        /** From the one side to the other, line by line. */
        const along = 1 - 2 * lineByLine(s / 2.5);
        const breath = 0.4 * often(14);

        // All of it is drawn the other way round: for those two the page goes over from their right to their left.
        at(g, TURNED, 0, 0, 1, () => {
          g.scale(-1, 1);
          // ── Two stools, the last that are not up, and what is under the table ──
          for (const x of [HE, SHE]) {
            for (const side of [-1, 1]) inked(g, woodDark, `M${x + side * 11} -19H${x + side * 14.6}L${x + side * 17} .2H${x + side * 13.6}Z`, 0.8);
            inked(g, wood, `M${x - 17} -22.4H${x + 17}V-18.4H${x - 17}Z`, 0.9);
          }
          for (const side of [-1, 1]) {
            pipe(g, wash([112, 104, 100]), 7.4, `M${HE + side * 6} -20L${HE + side * 7} -5`);
            inked(g, wash([104, 78, 62]), `M${HE + side * 7 - 5} .2Q${HE + side * 7 - 5.4} -6 ${HE + side * 7} -6.4T${HE + side * 7 + 5} .2Z`, 0.8);
            inked(g, dark, `M${SHE + side * 5 - 4.4} .2Q${SHE + side * 5 - 4.8} -5 ${SHE + side * 5} -5.4T${SHE + side * 5 + 4.4} .2Z`, 0.8);
          }
          inked(g, dress, `M${SHE - 13} -24H${SHE + 13}L${SHE + 15} -4.6Q${SHE} -2.6 ${SHE - 15} -4.6Z`, 0.9); line(g, soft, 0.9, `M${SHE - 5} -21L${SHE - 6} -5M${SHE + 5} -21L${SHE + 6} -5`);

          // ── The two of them, one beside the other ──
          const near2 = 0.05 + 0.03 * gasps;
          const his = { x: HE + 1.4 * gasps, tilt: near2, neck: [HE + 1.4 * gasps + 30 * near2, BOARD - 29 + breath] as Place };
          // With the page in her hand she sits back, or that arm would be folded up before her.
          const back = 0.12 * waits - near2 * 0.7;
          const hers = { x: SHE - 1 * gasps, tilt: back, neck: [SHE - 1 * gasps + 30 * back, BOARD - 29 - breath] as Place };
          at(g, his.x, BOARD + 3, his.tilt, 1.1, () => {
            inked(g, coat, "M-16 4L-15 -18Q-14 -26 -5 -28H5Q14 -26 15 -18L16 4Z");
            inked(g, white, "M-6 -28L0 -14L6 -28Q0 -25 -6 -28Z", 0.7); line(g, soft, 0.9, "M0 -14V4M-7 -27L-9 -19L-1 -12M7 -27L9 -19L1 -12");
            inked(g, coatDark, "M5.4 -14H12.4V-6H5.4Z", 0.7); line(g, wash([226, 176, 74], 1, 0.9), 1.8, "M10 -14V-18.6");
          });
          at(g, hers.x, BOARD + 3, hers.tilt, 1.1, () => { inked(g, dress, "M-14.6 4L-13.6 -17Q-12.6 -25 -5 -27H5Q12.6 -25 13.6 -17L14.6 4Z"); line(g, soft, 0.9, "M-4 -14Q-5 -4 -4 4M4 -14Q5 -4 4 4"); });

          /** An arm with a hand on it, and where the hand really is. */
          const arm = (from: Place, to: Place, bends: Place, colour: string, who: Reader, grips = 0, turn?: number): Place => {
            const [elbow, wrist] = reach({ from, to, half: 16.6, bends });
            pipe(g, colour, 7, `M${from}L${elbow}L${mix(elbow, wrist, 0.8)}`);
            const way = turn ?? Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]);
            at(g, wrist[0], wrist[1], way, 1.06, () => { g.scale(1, Math.cos(way) < 0 ? -1 : 1); hand(g, who.skin, grips); });
            return wrist;
          };
          // What brought him here: he was about to lock up, and still has the keys of the house in his other hand. They jingle when he starts.
          const holds: Place = [HE - 40, BOARD - 31 - 3 * gasps];
          at(g, holds[0] - 1.6, holds[1] + 0.6, 0.07 * often(17) + 0.12 * gasps * Math.sin(s * 11), 1.24, () => {
            const ring = "M0 4.6m-4.8 0a4.8 4.8 0 1 0 9.6 0a4.8 4.8 0 1 0 -9.6 0";
            line(g, rim, 2.8, ring); line(g, brass, 1.5, ring);
            for (const [i, turn] of [-0.46, 0.04, 0.5].entries()) at(g, -4.8 * Math.sin(turn), 4.6 + 4.8 * Math.cos(turn), turn * 0.7 + 0.1 * gasps * Math.sin(s * 13 + i), 1, () => { const key = `M0 0V${9.4 + i}M0 ${8.8 + i}h3.2M0 ${6 + i}h2.6`; line(g, rim, 3, key); line(g, brass, 1.6, key); round(g, brass, 0, 0, 2.2, 2.2, 0, 0.6); });
          });
          arm([his.x - 15, BOARD - 20], holds, [-0.4, 1], coat, he, 1);

          at(g, his.neck[0], his.neck[1] - 10.6 + 3.4 * nod, 0.06 + 0.08 * nod, 1.14, () => front(g, he, {
            turn: 0.35 + 0.35 * glance + 0.4 * thanks, gaze: [glance + thanks > 0.3 ? 0.9 : 0.35 + 0.5 * along, glance + thanks > 0.3 ? -0.1 : 0.95], open: blinks(t, 5.7) * (1 + 0.15 * gasps),
            brows: 0.8 + 2.4 * gasps + 0.8 * thanks, smile: 1.2, says: gasps > 0.05 ? 1.1 * gasps : 0.24 * (1 - thanks) * Math.max(0, Math.sin(s * TAU * 1.1)), blush: 0.7,
          }));
          at(g, hers.neck[0], hers.neck[1] - 10.6, -0.05 - 0.05 * waits, 1.14, () => front(g, she, {
            turn: -0.3 - 0.4 * waits - 0.3 * glance, gaze: [waits > 0.5 || glance > 0.3 ? -0.9 : -0.35 + 0.5 * along, waits > 0.5 ? 0.15 : glance > 0.3 ? -0.1 : 0.95], open: blinks(t, 9.3) * (1 + 0.15 * gasps),
            brows: 0.6 + 2.2 * gasps + 0.8 * waits, smile: 1.2 + 0.4 * waits, says: 1 * gasps, blush: 0.6,
          }));

          // ── The table, and what has been put up on it ──
          // It stands on one leg, and that on three feet.
          at(g, MIDDLE - 5, 0, 0, 1, () => {
            inked(g, woodDark, "M-4 -13Q-9 -5 -20 -3.4Q-23 -2.6 -22 .2H-15Q-8 -2 0 -2T15 .2H22Q23 -2.6 20 -3.4Q9 -5 4 -13Z", 0.9);
            inked(g, wood, "M-4.4 -30H4.4Q3 -26 5.4 -21Q7.4 -15 3.4 -11H-3.4Q-7.4 -15 -5.4 -21Q-3 -26 -4.4 -30Z", 0.9);
          });
          const [from, to, y] = [MIDDLE - WIDE, MIDDLE + WIDE, BOARD + 3];
          inked(g, woodDark, `M${from} ${y}A${WIDE} ${DEEP} 0 0 0 ${to} ${y}V${y + 4.4}A${WIDE} ${DEEP} 0 0 1 ${from} ${y + 4.4}Z`);
          inked(g, board, `M${from} ${y}A${WIDE} ${DEEP} 0 0 1 ${to} ${y}A${WIDE} ${DEEP} 0 0 1 ${from} ${y}Z`);
          at(g, 229, BOARD + 2, 0, 1, () => lastLamp(g));

          // ── The one book ──
          at(g, FOLD, BOARD, 0, 1, () => {
            inked(g, wash(ink.oxblood), `M${-PAGE - 3} 1L${-PAGE + 2} -13H${PAGE - 2}L${PAGE + 3} 1Z`, 0.9);
            for (const side of [-1, 1]) inked(g, paper, `M0 -1Q${side * 10} -4.6 ${side * PAGE} -1L${side * (PAGE - 4)} -13Q${side * 9} -16 0 -12.4Z`, 0.7);
            writing(g, -PAGE + 5, -11.4, PAGE - 9, 3, 3.4, 5, 1.2); writing(g, 4, -11.4, PAGE - 9, 3, 3.4, 9, 1.2);
          });
          const turned = over * Math.PI;
          /** Off the others, or still lying on them. */
          const isUp = smooth(over / 0.08) * (1 - smooth((over - 0.92) / 0.08));
          const tip: Place = [FOLD + (PAGE - 0.5) * Math.cos(turned), BOARD - 1 - 4 * isUp - 25 * Math.sin(turned)];
          // She has the corner of the page, and lets go of it where it has come to lie. Her arm is behind the page: before it, it would hide what she holds there.
          const has = smooth((s - 15.5) / 0.5) + 1 - smooth((s - 4.05) / 0.4);
          const corner: Place = s > 4.1 && s < 8 ? [FOLD - PAGE + 5, BOARD - 14] : [tip[0] + 3 - 2 * isUp, tip[1] - 9 + 7 * isUp];
          arm([hers.x - 13 + 21 * hers.tilt, BOARD - 21], mix(free(s), corner, Math.min(1, has)), [0.4, 1], dress, she, over > 0 ? 1 : 0);
          if (over > 0.003 && over < 0.997) {
            const [mx, my]: Place = [FOLD + PAGE * 0.55 * Math.cos(turned) + 3 * Math.sin(turned), BOARD - 4 - 3 * isUp - 9 * Math.sin(turned)];
            inked(g, paper, `M${FOLD} ${BOARD - 1}Q${mx} ${my} ${tip}L${tip[0] - (4 + 3 * isUp) * Math.cos(turned)} ${tip[1] - 12 - isUp}Q${mx + 2} ${my - 11} ${FOLD} ${BOARD - 12.4}Z`, 0.8);
            line(g, room.written, 1.1, [0.3, 0.55, 0.8].map((share) => { const on = (k: number) => { const [x, y] = mix(mix([FOLD, BOARD - 1], [mx, my], k), mix([mx, my], tip, k), k); return `${x - share * k * (4 + 3 * isUp) * Math.cos(turned)} ${y - 11 * share}`; }; return [[0.2, 0.42], [0.5, 0.66], [0.74, 0.9]].map(([a, b]) => `M${on(a)}L${on(b)}`).join(""); }).join(""));
          }
          // A finger under the last line, so that it does not get away.
          const isLastLine = 1 - smooth((s - 2.9) / 0.6) + smooth((s - 16) / 0.6);
          const underIt = smooth(((s < 10 ? s + 20 : s) - 16.4) / 5.4);
          const follows: Place = [FOLD + (4 + 9 * underIt) * isLastLine + (-15 + 7 * along) * (1 - isLastLine), BOARD - 1];
          arm([his.x + 14, BOARD - 20], [follows[0] - 5, follows[1] - 2.4], [-0.2, 1], coatDark, he, 0, 0.12);
          // While she waits she leans on the elbow of the other one.
          arm([hers.x + 13 + 21 * hers.tilt, BOARD - 20], mix([hers.x + 14, BOARD - 4], [hers.neck[0] + 11.4, hers.neck[1] - 2], Math.min(1, waits)), [1, 0.5], dressDark, she, waits > 0.5 ? 1 : 0);
        });
      },
    },
  };
};
