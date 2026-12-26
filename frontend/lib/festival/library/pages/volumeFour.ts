import type { MakeOwnPage } from "../../costume";
import { TAU, smooth } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { volumes } from "./volumes";

/** The table: its short leg, its good one, how high its board is, how thick volume four is, and so how far it tips without that. */
const [SHORT, GOOD, BOARD, THICK] = [124, 208, -52, 11];
const TIPS = -Math.asin(THICK / (GOOD - SHORT));
/** Volume four: where it belongs, how wide it is, and how far it has to come out before the leg has nothing under it any more. */
const [FOUR, WIDE, OUT] = [104, 36, 23];
/** The hips of the bird, and where its head is when it stands and when it has its beak on the floor. */
const [HIPS, HIGH, LOW]: readonly Place[] = [[40, -45], [62, -77], [0, -9.4]];
/** Second by second of every twenty: how far the book is out and how far the bird stoops; how far the table has tipped and where the cup is, from its place, 0, to the edge, 1. */
const bird = waypoints([[2.2, 1, 1], [3.9, 0, 1], [4.5, 0, 1], [6.6, 0, 0], [12.4, 0, 0], [14.2, 0, 1], [14.7, 0, 1], [17, 0.62, 1], [17.35, 1, 1]]);
const table = waypoints([[2.7, 1, 1], [3.7, -0.12, 1], [4.1, 0, 0.84], [5.2, 0, 0], [17.24, 0, 0], [17.5, 1, 0.04], [17.66, 0.9, 0.2], [17.8, 1, 0.34], [18.8, 1, 1]]);

/** Series: one, two, three, five. Volume four is not lost; it has been under the short leg of the table for years. The secretary has found it, and there is a full cup on that table. */
export const volumeFour: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, inside, floor, readingLamp, white, dark, pick, dusk, pale, near, hint, behind } = room;
  const { standing, lying } = volumes(room);
  const wood = wash(ink.wood);
  const [feather, wing, skin, beak, leg] = [pick("#d4d2d3", "#a3a1a8"), pick("#8f929c", "#70737f"), pick("#e88a52", "#cf7b4b"), pick("#8d99a8", "#7c8796"), pick("#e6b39a", "#b98d7b")];
  const tea = pick("#b5713c", "#94603a");

  /** A long hall with a gallery on both sides: how far away a place in it is, from 0 to 1, how far out and how high. */
  const hall = (away: number, side: number, up: number): string => {
    const k = 1 / (1 + 2.2 * away);
    return `${(-74 + side * 150 * k).toFixed(1)} ${(-42 + (42 - up) * k).toFixed(1)}`;
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          const disc = "M-96 -52a22 22 0 1 0 44 0a22 22 0 1 0 -44 0Z";
          dusk(g, disc, [-74, -30]);
          for (const side of [-1, 1]) {
            fill(g, pale, `M${hall(-0.2, side, 0)}L${hall(1.6, side, 0)}L${hall(1.6, side, 130)}L${hall(-0.2, side, 130)}Z`);
            // The bays, and in each of them a few rows of books.
            for (let bay = -1; bay < 6; bay++) for (const foot of [4, 74]) for (const row of [0, 1, 2]) {
              const [from, to, low] = [Math.max(-0.2, bay * 0.27 + 0.03), bay * 0.27 + 0.23, foot + row * 17];
              fill(g, near, `M${hall(from, side, low)}L${hall(to, side, low)}L${hall(to, side, low + 11)}L${hall(from, side, low + 11)}Z`);
            }
            line(g, near, 1.6, `M${hall(-0.2, side * 0.9, 62)}L${hall(1.6, side * 0.9, 62)}`);
            line(g, near, 0.8, `M${hall(-0.2, side * 0.9, 78)}L${hall(1.6, side * 0.9, 78)}${Array.from({ length: 27 }, (_, i) => `M${hall(i / 15 - 0.2, side * 0.9, 62)}L${hall(i / 15 - 0.2, side * 0.9, 78)}`).join("")}`);
          }
          line(g, near, 2.6, disc);
          line(g, near, 1.2, `M-74 -74V-30M-96 -52H-52M-89.6 -67.6L-58.4 -36.4M-89.6 -36.4L-58.4 -67.6`);
          line(g, near, 1.2, "M-82 -52a8 8 0 1 0 16 0a8 8 0 1 0 -16 0");
        }, [-300, 84]);
        floor(g, "boards");
      },
      moves: (g, t) => {
        const s = t % 20;
        const [out, stoops] = bird(s);
        const [tipped, slid] = table(s);
        const startled = smooth((s - 17.25) / 0.2) * 1 + (s < 2.4 ? 1 - smooth((s - 1.6) / 0.8) : 0);
        behind(g, () => {
          // Somebody goes along the gallery with a lamp, to its end and back.
          const away = 0.3 + 1.1 * (0.5 - 0.5 * Math.cos((t / 60) * TAU + 1.9));
          const [x, y] = hall(away, 0.86, 64).split(" ").map(Number);
          const k = 1 / (1 + 2.2 * away);
          at(g, x, y, 0, k * 1.5, () => { line(g, near, 7, "M0 -4V-13"); oval(g, near, 0, -21, 4); if (!light) oval(g, hint(ink.lamp, 0.3), -8, -12, 9); line(g, near, 1.2, "M-8 -17V-19L0 -11"); fill(g, room.burns ? hint(ink.lamp, 0.95) : near, "M-10.4 -17H-5.6L-5 -8H-11Z"); });
        }, [-300, 84]);

        // ── The table with all that is on it ──
        const four = FOUR - OUT * out;
        lying(g, four, -0.6, WIDE, THICK, ink.oxblood, "4");
        at(g, GOOD, 0, TIPS * tipped, 1, () => {
          const x = (place: number) => place - GOOD;
          inked(g, wash(ink.wood, 0.8, 0.62), `M${x(SHORT + 4)} ${BOARD + 9}H-4V${BOARD + 16}H${x(SHORT + 4)}Z`, 0.8);
          inked(g, wood, `M${x(SHORT - 3)} ${BOARD + 3}H${x(SHORT + 6)}L${x(SHORT + 3.4)} ${-THICK - 0.6}H${x(SHORT - 2)}Z`);
          inked(g, wood, `M-6 ${BOARD + 3}H4L3 0H-3Z`);
          inked(g, wash([176, 130, 86], 0.94, 0.76), `M${x(SHORT - 12)} ${BOARD + 4}V${BOARD}H9V${BOARD + 4}Z`);
          at(g, 0, BOARD, 0, 1, () => {
            at(g, x(152), 0, 0, 1, () => { g.scale(-1, 1); readingLamp(g, false); });
            for (const [i, [place, cloth, number]] of ([[160, ink.navy, "1"], [170, ink.moss, "2"], [180, ink.ochre, "3"]] as const).entries()) standing(g, x(place), 10, 29 - (i % 2), cloth, { number });
            // Five has leant over a little to where four was.
            at(g, x(209.6), 0, -0.22, 1, () => standing(g, -10, 10, 28, ink.plum, { number: "5" }));
            const cup = x(141 - 24 * slid);
            const rocks = slid > 0.9 ? 0.05 * Math.sin(s * 9) * (s < 2.6 || s > 18.4 ? 1 : 0) : 0;
            at(g, cup, -0.4, rocks, 1, () => {
              inked(g, white, "M-9 -1.4H9Q6 1 0 1T-9 -1.4Z", 0.8);
              pipe(g, white, 1.5, "M6 -9Q10.6 -9 9.4 -5.4Q8.4 -3.4 5 -3.4", 1.5);
              const bowl = "M-6.6 -11.6H6.6Q6.4 -3.6 3 -1.6H-3Q-6.4 -3.6 -6.6 -11.6Z";
              inked(g, white, bowl);
              // The tea stays level when the cup does not.
              const slope = 6.6 * Math.tan(TIPS * tipped + rocks) * -1;
              inside(g, bowl, () => fill(g, tea, `M-8 ${-10.6 - slope}L8 ${-10.6 + slope}V${-8.6 + slope}L-8 ${-8.6 - slope}Z`));
              line(g, wash(ink.oxblood, 0.8), 1, "M-6 -5.8Q0 -4.6 6 -5.8");
            });
          });
        });

        // ── The secretary, with her quills behind her ears ──
        const hips: Place = [HIPS[0] + 4 * stoops, HIPS[1] + 2 * stoops];
        const lean = -0.42 + 1.12 * stoops;
        const mouth: Place = [four + 2, -6];
        const down: Place = [mouth[0] - 15, LOW[1]];
        const looks = waypoints([[7, 0, 0], [8, 1, 0], [9.6, 1, 0], [10.4, 0, 1], [11.6, 0, 1], [12.4, 0, 0]])(s);
        // Her head goes down in a curve, not through her own breast.
        const head: Place = stoops <= 0 ? HIGH : (() => { const k = stoops; const over: Place = [HIGH[0] + 26, -52]; return mix(mix(HIGH, over, k), mix(over, down, k), k); })();
        const chest: Place = [hips[0] + 17 * Math.cos(lean), hips[1] - 3 + 17 * Math.sin(lean)];
        for (const [x, isFar] of [[8, true], [-6, false]] as const) {
          const [knee, foot]: readonly Place[] = [[HIPS[0] + x - 5 - 3 * stoops, -22 + 2 * stoops], [HIPS[0] + x + 2, -1.6]];
          pipe(g, leg, 2.6, `M${hips[0] + x * 0.4} ${hips[1] + 8}L${knee}L${foot}`, 1.6);
          line(g, rim, 3.6, `M${foot}l8 1.2M${foot}l6 2M${foot}l-5 1.6`); line(g, leg, 2, `M${foot}l8 1.2M${foot}l6 2M${foot}l-5 1.6`);
          // Black trousers down to the knee, as they all wear them.
          inked(g, isFar ? pick("#4a4650", "#413e48") : pick("#3c3842", "#4c4954"), `M${hips[0] + x * 0.5 - 7} ${hips[1] + 1}Q${hips[0] + x * 0.5} ${hips[1] - 5} ${hips[0] + x * 0.5 + 8} ${hips[1] + 1}Q${mix(hips, knee, 0.6)[0] + x * 0.4 + 6} ${hips[1] + 13} ${knee[0] + 2.4} ${knee[1] - 1}L${knee[0] - 2.4} ${knee[1] - 1}Q${mix(hips, knee, 0.6)[0] + x * 0.4 - 6} ${hips[1] + 13} ${hips[0] + x * 0.5 - 7} ${hips[1] + 1}Z`);
        }
        at(g, hips[0], hips[1] - 3, lean, 1, () => {
          for (const [turn, long, colour] of [[0.1, 34, wing], [-0.02, 28, feather]] as const) at(g, -13, 2, turn - 0.3 * lean, 1, () => inked(g, colour, `M4 -3.4Q${-long * 0.6} -5 ${-long} -1.6Q${-long - 2} .6 ${-long + 1} 1.4Q${-long * 0.5} 4 4 4Z`));
          inked(g, feather, "M-15 1C-13 -10 6 -13 15 -7C21 -2 17 8 8 9.6C-2 11.4 -13 9 -15 1Z");
          inked(g, wing, "M9 -6.6C0 -11.4 -14 -6 -21 3.4C-12 2.4 -9 7.4 0 6.4C8 5.4 13 -1 9 -6.6Z");
          line(g, soft, 0.8, "M-14 1.4Q-6 -.8 1 -1.4M-9 4Q-2 2.6 4 1.6");
        });
        const nape = mix(chest, head, 0.5);
        const bow: Place = [nape[0] + 7 * (1 - stoops) - 1, nape[1] + (stoops > 0.5 ? -4 : 3)];
        const neck = `M${chest[0] - 3} ${chest[1] - 1}Q${bow} ${head[0] - 2.4} ${head[1] + 3}`;
        line(g, rim, 11.6, neck); line(g, feather, 9.8, neck);
        // Her breast goes over the end of the line round her neck.
        oval(g, feather, chest[0] - 4, chest[1] + 1, 7.4, 6.4, lean);
        at(g, head[0], head[1], 0.12 * looks[0] - 0.24 * looks[1] + 0.1 * stoops, 1.08, () => {
          for (let i = 0; i < 7; i++) {
            const raised = 0.5 + 0.5 * Math.max(startled, 0.7 * looks[0]);
            const a = Math.PI + 0.62 - i * (0.17 + 0.19 * raised) + 0.03 * Math.sin(t * 1.3 + i);
            const long = 15 + (i % 3) * 3;
            at(g, 6.4 * Math.cos(a), 5.6 * Math.sin(a), a, 1, () => inked(g, i % 2 ? pick("#4c4852", "#5a5762") : dark, `M-1 -.7L${long - 5} -1Q${long} -3 ${long + 1} 0Q${long} 2.8 ${long - 5} 1L-1 .7Z`, 0.7));
          }
          round(g, feather, 0, 0, 8.6, 8);
          inked(g, skin, "M-2.6 -4.4Q3 -8.4 7.4 -4.4Q9.6 -1.4 8.4 2.4Q4 5.6 -.6 3.4Q-4.6 .4 -2.6 -4.4Z", 0.7);
          const open = blinks(t, 8.6);
          const up = s < 2.6 || s > 17.4;
          const seen = -0.9 * looks[0];
          if (open < 0.3) line(g, dark, 1.1, "M.2 -1.4q2.6 1.8 5.2 0");
          else { round(g, white, 2.8, -1.8, 2.9, 3.1 * open, 0, 0.6); oval(g, dark, 3.4 + 0.4 * looks[1], -1.8 + (up ? -1.1 : 0.9 * stoops + seen), 1.7, 1.8 * open); oval(g, "#ffffff", 3.9, -2.6 + (up ? -0.8 : 0), 0.55); }
          // Her lashes are longer than anybody's.
          line(g, dark, 0.9, "M.2 -3.8Q2.6 -6.2 5.6 -4M.8 -4.4l-1.8 -1.8M2.4 -5.2l-.8 -2.2M4.2 -5l.6 -2.2");
          inked(g, beak, "M7.6 -3.4Q13.6 -4 15 -.4Q15.8 1.8 14.4 3.8Q13 1.2 8.4 1.2Z", 0.8);
          inked(g, wash([112, 124, 140], 0.9), "M8 1.4Q12 1.2 13.6 3Q11 4.4 7.6 3.4Z", 0.7);
        });
      },
    },
  };
};
