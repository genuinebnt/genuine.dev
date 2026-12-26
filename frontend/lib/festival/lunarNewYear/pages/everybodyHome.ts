import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow, jointOf } from "../../joints";
import { mix, people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

/** The opening of the door from its free side to its hinges, how high it is, and where the smallest pair belongs. */
const [FREE, HINGES, TOP, LAST] = [72, 112, -82, 58];
/** One round, and where in it the page opens: the row is complete, and the smallest looks round the door. */
const [ROUND, OPENS] = [20, 12.7];
/** How large the shoes are beside the door: larger than in life, for they are what counts. */
const SIZE = 1.36;
/** Where the two are when they are out, and when the door hides them. The father would stand 70 high, the smallest 38: half an arm of each. */
const [FATHER, SMALLEST, HIDDEN] = [84, 79, { father: 114, smallest: 112 }];
const HALF = { father: 15.4, smallest: 8.4 } as const;
/** From one second to another, and softly back at the end. */
const between = (s: number, from: number, to: number, slow = 1) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** The middles of the other doors of the corridor. */
const DOORS = [-122, 176] as const;

/** Status: the shoes at the door, from the old man's boots to the first pair of the smallest. All are there: everybody is home. Only the smallest likes its shoes so much that its father has to put them back every time. */
export const everybodyHome: MakeOwnPage = (look) => {
  const { light } = look;
  const { court, pick, dye, red, deep, gold, lamp, burns, shed, glass, wood } = quietCourt(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, hint, window, behind } = farAway(look, { day: [120, 108, 100], night: [180, 166, 160] });
  const [sole, soleDark] = [pick("#f1e6d2", "#cfc3ae"), pick("#3a2c30", "#2c2229")];

  /** A pair from the side, its toes to the left: the further one is `shade`, and stands a little behind. */
  const pair = (g: Pen, x: number, apart: number, [ink, shade]: readonly [string, string], shoe: (ink: string) => void) => {
    at(g, x + apart, -1.4, 0, SIZE, () => shoe(shade));
    at(g, x, 0, 0, SIZE, () => shoe(ink));
  };
  const row = (g: Pen) => {
    // His felt boots, her cloth shoes with a flower, the good black ones of the father, the mother's with a heel.
    pair(g, -62, 7, [pick("#8d6244", "#86604a"), pick("#734d34", "#6b4b3b")], (ink) => {
      fill(g, ink, "M-2.6 -23 H6.6 V-1.4 H-9.6 C-10.2 -5.6 -7.6 -8.4 -2.8 -9.6 Z");
      line(g, sole, 3.2, "M-2 -23 H6");
      line(g, soleDark, 1.8, "M-9 -.9 H6.4");
    });
    pair(g, -36, 6, [pick("#8d4766", "#8a4a68"), pick("#74384f", "#6d3a52")], (ink) => {
      fill(g, ink, "M7 -7.4 C4 -5.4 1.6 -6 -.4 -7.6 C-3.4 -7.4 -7.6 -5.4 -8 -1.6 H7.2 Z");
      line(g, sole, 1.8, "M-7.4 -.9 H6.8");
      line(g, dye(gold), 1.7, "M-3.4 -4 h.1");
    });
    pair(g, -9, 6.6, [pick("#4c4a60", "#5d5b74"), pick("#3a384c", "#4a485e")], (ink) => {
      fill(g, ink, "M8 -9 C5 -7 2.4 -7.4 .6 -9.4 C-1.6 -6.4 -9.6 -6.4 -10 -1.6 H8.2 Z");
      line(g, sole, 0.8, "M-.6 -7.6 l-2 -1.4 M-2.4 -6.4 l-1.8 -1.2");
      line(g, soleDark, 1.6, "M-9.4 -.8 H1 M4.4 -1 H7.6");
    });
    pair(g, 16, 5.8, [pick("#3f8f8c", "#40807f"), pick("#2f7371", "#336968")], (ink) => {
      fill(g, ink, "M-1.6 -14 H5.8 V-4.4 L6.2 0 H3.6 L3 -3 C-.6 -2.4 -3 -.4 -8.4 0 C-9.6 -2.4 -4.4 -4.4 -1.4 -7 Z");
      line(g, sole, 1.1, "M-1.4 -13.6 H5.6");
    });
    // The big ones just come off the feet somehow.
    const trainer = (ink: string) => {
      fill(g, ink, "M7.6 -9.6 C5 -7.4 2.6 -7.8 .6 -9.8 C-2 -6.6 -9.6 -6.8 -10.4 -2 H8 Z");
      line(g, pick("#4a78a8", "#5d86ad"), 1.6, "M4 -6.8 L1.4 -3 M1 -6.8 L-1.6 -3");
      line(g, pick("#e8824e", "#d87c50"), 2.4, "M-9.4 -1.2 H7.4");
    };
    at(g, 39, -1.6, 0, SIZE, () => trainer(pick("#ffffff", "#d5d8e0")));
    if (light) at(g, 39, -1.6, 0, SIZE, () => line(g, "rgba(84,98,130,.5)", 0.5, "M7.6 -9.6 C5 -7.4 2.6 -7.8 .6 -9.8 C-2 -6.6 -9.6 -6.8 -10.4 -2"));
    at(g, 34, -1, 0.07, SIZE, () => {
      fill(g, pick("#c9ced9", "#a9afbd"), "M-9 .6 C-11.6 -6.6 -4 -7.6 1 -6.4 C7 -7.4 10.6 -5 9.4 .6 Z");
      fill(g, pick("#e8824e", "#d87c50"), "M-9 1 C-11 -4.6 -4 -5.4 .6 -4.2 C6 -5 9.8 -3.4 8.8 1 Z");
      line(g, pick("#c9653a", "#b86540"), 0.9, "M-6.4 -2.6 v2.4 M-3.8 -3 v2.8 M-1.2 -2.8 v2.6 M4.2 -2.6 v2.2 M6.4 -2.4 v2");
    });
  };
  /** The shoes of the first New Year are little tigers. */
  const tigers = (g: Pen) => {
    for (const [x, ink] of [[3, pick("#cf6a2c", "#bb6535")], [-1.4, pick("#ee8a3c", "#db8342")]] as const) at(g, x * SIZE, 0, 0, SIZE, () => {
      fill(g, ink, "M4 -6.6 C2.6 -5 1 -5 0 -5.8 L.4 -7.8 L-1.6 -6.6 C-3.2 -6.8 -5 -5 -5 -2.6 Q-5 -.6 -3.4 -.6 H4.2 Z");
      line(g, sole, 1.2, "M-4 -.2 H4");
      line(g, soleDark, 1.1, "M-3.4 -3.6 h.05 M-1 -3.8 h.05");
      line(g, dye(red), 1, "M-2.6 -2.2 h1");
      line(g, sole, 0.7, "M1.6 -4 v2 M3 -4.2 v2");
    });
  };
  const [wool, woolDark] = [pick("#4b5f92", "#566798"), pick("#38497a", "#42527e")];
  const [rose, roseDark] = [pick("#e8a2ae", "#cf8f9c"), pick("#d98896", "#b97a88")];
  const slipper = "M3.6 1.2 V-3 H-.6 C-2 -2 -5.6 -1.8 -6 1.2 Z";
  /** The father, his feet at 0, 0 and his face to the left. He `squats` down as far as 1. What he does with his near hand is drawn after what he carries. */
  const father = (g: Pen, squats: number, hand: Place, gaze: Place, laughs: number) => {
    const hip: Place = [1 + 6 * squats, -31 + 21 * squats];
    const lean = 0.06 + 0.3 * squats;
    const up = (x: number, y: number): Place => [hip[0] + x * Math.cos(lean) + y * Math.sin(lean), hip[1] - x * Math.sin(lean) + y * Math.cos(lean)];
    const shoulders = [up(-5, -17.6), up(5, -17)] as const;
    /** One leg, whose knee goes forward and up as he sits down on his heels. */
    const leg = (ink: string, x: number) => {
      const from: Place = [hip[0] + x * 0.4, hip[1]];
      line(g, ink, 6.6, `M${from.join(" ")} L${jointOf(from, [x, -3], 15, 15, 1).join(" ")} L${x} -3`);
      fill(g, sole, `M${x - 3.3} -4.4 h6.6 v2.6 h-6.6 Z`);
      at(g, x, 0, 0, 1, () => fill(g, pick("#a87a52", "#7d5546"), slipper));
    };
    return {
      body: () => {
        leg(pick("#5a586e", "#575569"), -5);
        arm(g, woolDark, 6.4, skins.warm, shoulders[0], elbow(shoulders[0], [hand[0] + 1.6, hand[1] + 0.6], HALF.father, [0.4, 1]), [hand[0] + 1.6, hand[1] + 0.6]);
        at(g, ...hip, -lean, 1, () => {
          fill(g, wool, "M-10 3 C-11.6 -8 -10 -17 -4.4 -20 Q0 -21.4 4.4 -20 C10 -17 11.6 -8 10 3 Q0 5.6 -10 3 Z");
          line(g, woolDark, 1, "M-10 .6 Q0 3.2 10 .6");
        });
        leg(pick("#7c7a94", "#7a7892"), 4);
        at(g, ...up(-1.4, -20), -lean * 0.4, 1.02, () => head(g, { skin: skins.warm, hair: "short", ink: pick("#3a3038", "#4a4250") }, { gaze, laughs, brows: laughs * 0.7 }));
      },
      arm: () => arm(g, pick("#5a70a6", "#6476aa"), 6.8, skins.warm, shoulders[1], elbow(shoulders[1], hand, HALF.father, [0.5, 1]), hand),
    };
  };
  /** The smallest comes on its hands and knees; its shoulders are over 0, 0. */
  const smallest = (g: Pen, crawls: number, hand: Place, gaze: Place, laughs: number) => {
    const shoulder: Place = [0, -9.6];
    const step = 1.6 * Math.sin(crawls);
    return {
      body: () => {
        const stands: Place = [1.4 - step, -1.6];
        arm(g, roseDark, 4.4, skins.fair, [1, -9], elbow([1, -9], stands, HALF.smallest, [1, 0]), stands);
        line(g, roseDark, 5.4, `M15 -8.4 L${14 - step} -3 L${22 - step} -2.4`);
        fill(g, rose, "M-3.4 -7 C-4 -13 1 -15 6 -14.6 C14 -17.6 21 -14 20.4 -7.4 C19.6 -3.6 14 -3.6 9 -5 C4 -4 -2 -3.6 -3.4 -7 Z");
        line(g, rose, 5.6, `M14.6 -8 L${12.6 + step} -3 L${20.6 + step} -2.4`);
        at(g, -4.4, -11.6, 0.1, 0.84, () => {
          head(g, { skin: skins.fair, hair: "crop", ink: pick("#4a3a3c", "#5a4a4e") }, { gaze, laughs, brows: 0.5 });
          // All the hair there is so far is tied together on top.
          fill(g, pick("#4a3a3c", "#5a4a4e"), "M-1 -16.6 C-5 -20 -4.6 -23.4 -2.4 -23 L0 -20.6 L2.4 -23.4 C4.8 -23.4 5 -20 1 -16.6 Z");
          line(g, dye(red), 2, "M-1.4 -17.4 h2.8");
        });
      },
      arm: () => arm(g, rose, 4.8, skins.fair, shoulder, elbow(shoulder, hand, HALF.smallest, [0.3, 1]), hand),
    };
  };

  /** The neighbours in the corridor, each door with its red paper. */
  const corridor = (g: Pen) => {
    for (const x of DOORS) at(g, x, 0, 0, 1, () => {
      fill(g, near, "M-18 0 V-67 H18 V0 Z");
      fill(g, pale, "M-14.8 0 V-63.8 H14.8 V0 Z");
      fill(g, near, "M-10.4 -36 V-58 h20.8 v22 Z M-10.4 -6 V-27 h20.8 v21 Z");
      oval(g, near, 12, -31.6, 1.4);
      fill(g, hint(red, 0.27), "M-25.4 -58 h4.4 v33 h-4.4 Z M21 -58 h4.4 v33 h-4.4 Z");
      at(g, 0, -47, TAU / 8, 1, () => fill(g, pale, "M-4.6 -4.6 h9.2 v9.2 h-9.2 Z"));
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => corridor(g));
        court(g, { end: "open" });
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        // Behind one of the doors somebody gets up for a glass of water.
        behind(g, () => {
          const x = DOORS[0];
          const light = burns ? window(lamp, 0.6) : hint(lamp, 0.6);
          g.globalAlpha = smooth((t - 14) / 1.4) * (1 - smooth((t - 42) / 1.4));
          fill(g, light, `M${x - 14.8} -3 h29.6 v3 h-29.6 Z`);
          g.globalAlpha *= 0.4;
          fill(g, light, `M${x - 14.8} -2 h29.6 l10 3 h-49.6 Z`);
          g.globalAlpha = 1;
        });
        const s = ((t + OPENS + 4) % ROUND) - 4;
        // Nobody shuts the door quite tonight, so that good luck finds its way in: it moves with the draught.
        const opens = Math.max(between(s, -3.8, 3, 1.3), 0.84 * between(s, 10.2, 14.9, 1.05), 0.16 + 0.06 * Math.sin(beat * 18));
        /** How far each of the two is out of the door. */
        const comes = between(s, -3, 2.3, 1.5);
        const crawls = between(s, 11, 14, 1.4);
        const edge = FREE + 23 * opens;
        const flicker = 0.03 * Math.sin(beat * 37);

        /** Everything in the room ends where the door begins, else a bit of somebody would show under it. */
        const beforeDoor = (draw: () => void, from = -100) => {
          g.save();
          g.beginPath();
          g.rect(from, -110, edge - from, 112);
          g.clip();
          draw();
          g.restore();
        };
        // What one sees of the room is its light, and who walks about in it.
        const inside = glass("#ffe3a6", "#ffd694");
        fill(g, pick("#cdbba9", "#5a4a48"), `M${FREE - 4} 0 V${TOP - 4} H${HINGES + 4} V0 h-4 V${TOP} H${FREE} V0 Z`);
        fill(g, inside, `M${FREE} 0 V${TOP} H${HINGES} V0 Z`);
        for (const [when, way] of [[4.4, 1], [7.8, -1], [15.2, 1]] as const) {
          const walks = (s - when) / 3;
          if (walks > 0 && walks < 1) beforeDoor(() => [0, 1].forEach((foot) => {
            // One foot stands while the other one is lifted and goes past it.
            const step = walks * 4 + foot * 0.5;
            const goes = (Math.floor(step) + smooth(((step % 1) - 0.4) / 0.6)) / 4 - foot * 0.125;
            at(g, (way > 0 ? FREE - 6 : HINGES + 6) + way * goes * 52, -0.6 - 1.6 * Math.max(0, Math.sin(((step % 1) - 0.4) / 0.6 * Math.PI)) * (step % 1 > 0.4 ? 1 : 0), 0, 1, () => {
              g.scale(way, 1);
              fill(g, pick("#a87a52", "#7d5546"), "M-3 .4 V-4 H.4 C1 -2.6 4.4 -2.4 4.8 .4 Z");
            });
          }), FREE);
        }
        if (burns) {
          const falls = g.createLinearGradient(FREE + 8, 0, FREE - 92, 0);
          for (const [share, much] of [[0, 0.75], [0.4, 0.4], [1, 0]] as const) falls.addColorStop(share, `rgba(${lamp},${much * (0.3 + 0.7 * opens)})`);
          fill(g, falls, `M${FREE - 4} -2 H${FREE - 92} V1 H${FREE - 4} Z`);
          if (!light) shed(g, FREE + 4, -28, 52, (0.2 + 0.42 * opens) * (1 + flicker));
        }
        row(g);

        // The pair goes with whoever has it: the father puts it down, the smallest fetches it.
        const isHeld = s < 0.9;
        const isTaken = s > 13.9;
        const hisX = mix([HIDDEN.father, 0], [FATHER, 0], comes)[0];
        const itsX = mix([HIDDEN.smallest, 0], [SMALLEST, 0], crawls)[0];
        const down = smooth((s + 0.9) / 1.6);
        const squats = smooth((s + 2.6) / 1.4) * (1 - smooth((s - 2.7) / 1));
        const lets = smooth((s - 1) / 0.6);
        /** Both hands from where their owners are. */
        const his: Place = [-9 - 5 * squats - 5 * down + 6 * lets, -30 + 10 * squats + 5 * down - 5 * lets];
        const feels = 1.2 * Math.sin((s - 12) * 4) * between(s, 12.4, 13.2, 0.3);
        const its: Place = [-9 - 5.2 * smooth((s - 12) / 0.6) + feels, -4 - 3 * between(s, 11.8, 12.2, 0.4)];
        const shoes: Place = isTaken ? [itsX + its[0] - 6.8, 0] : isHeld ? [hisX + his[0] - 7, his[1] + 15] : [LAST, 0];
        const putPair = () => at(g, shoes[0], Math.min(0, shoes[1]), isHeld ? -0.1 * (1 - down) : 0, 1, () => tigers(g));
        beforeDoor(() => {
          if (comes > 0.01) {
            const looksUp = between(s, 1.5, 2.6, 0.4);
            const he = father(g, squats, his, [-0.8 + 0.8 * looksUp, 0.8 - 0.9 * looksUp], 0.6 * looksUp);
            at(g, hisX, 0, 0, 1, he.body);
            if (isHeld) line(g, dye(red), 0.8, `M${hisX + his[0] - 1} ${his[1]} L${shoes[0] + 1.4} ${shoes[1] - 7}`);
            putPair();
            at(g, hisX, 0, 0, 1, he.arm);
          } else if (crawls > 0.01) {
            const looksUp = between(s, 13.3, 13.9, 0.3);
            const it = smallest(g, itsX * 0.5, its, [-0.9 + 0.9 * looksUp, 0.5 - 0.6 * looksUp], 0.2 + 0.6 * smooth((s - 13) / 0.3));
            at(g, itsX, 0, 0, 1, it.body);
            putPair();
            at(g, itsX, 0, 0, 1, it.arm);
          } else if (s > 0 && s < 14) putPair();
        });

        // The door itself, and the red knot on it.
        const [high, low] = [TOP + 5 * opens, -2.2 - 1.6 * opens];
        fill(g, wood, `M${edge} ${high} L${HINGES} ${TOP} V-2.2 L${edge} ${low} Z`);
        const wide = HINGES - edge;
        for (const [a, b] of [[0.1, 0.4], [0.5, 0.92]] as const) line(g, pick("#744d37", "#59413a"), 1.1, `M${edge + wide * 0.16} ${high + (low - high) * a} H${HINGES - wide * 0.14} V${high + (low - high) * b} H${edge + wide * 0.16} Z`);
        line(g, dye(gold), 2.4, `M${edge + 3.6} -39 v5`);
        at(g, edge + wide * 0.52, -62, 0.05 * Math.sin(beat * 21) + 0.12 * Math.sin(s * 5) * between(s, 3, 4, 0.8), 1, () => {
          g.scale(0.5 + wide / 80, 1);
          line(g, dye(deep), 0.9, "M0 -8 V-4 M-1.6 9.6 V20 M0 9.6 V22 M1.6 9.6 V20");
          line(g, dye(red), 1.9, "M0 -4.6 L6.4 1.6 L0 7.8 L-6.4 1.6 Z M-3.2 -1.4 L3.2 4.8 M3.2 -1.4 L-3.2 4.8");
          line(g, dye(gold), 2.2, "M0 9.4 h.1");
        });
      },
    },
  };
};
