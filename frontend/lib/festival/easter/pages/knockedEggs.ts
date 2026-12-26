import { branches } from "../../branches";
import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { skins } from "../../skins";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { eggs } from "../eggs";
import { faces, type Mood } from "./faces";
import { quietMeadow } from "./quietMeadow";

/** Where the two eggs meet, and how long they are. */
const [MEET, LONG] = [{ x: 47, y: -45 }, 18.5];
/** A hand holds an egg so far from its foot. */
const GRIP = 5;
/** Seconds of a round. In the first two of a minute the challenger's egg cracks, and in the last one, at last, the red one. */
const ROUND = 20;
/** The picture begins so long after a knock: at second 0 one sees what has happened. */
const AFTER = 0.5;
const DESIGNS = [1, 4, 5];
/** Within a round: they hit at 0. The loser looks at the crack, the winner is pleased and knocks on the table for the next one, which the loser takes out of the bowl and kisses for luck. Then there are two feints before the next blow. */
const [LOOKS, PLEASED, KNOCKS, SWAPS, KISSES, FEINTS] = [1.3, 1.7, [5.8, 6.5, 7.2], 7.7, 10.4, [14.6, 16.8]] as const;
/** In the last round the challenger puts the egg that has won back as well, and takes a fresh one. */
const SWAPS_TOO = 10.6;
const [TREE, LANTERN] = [-116, [-72, -80]] as const;
const TABLE = { y: -17, from: -84 };
/**
 * The two who play, each as she sits at the left and looks to the right, from the middle between them: where she sits, how high her shoulders and the middle of her
 * head are, how large that is, and how long either half of an arm. Standing the challenger is 86 high, and the champion 94.
 */
const CHALLENGER = { x: -46, wide: 9, shoulders: -40, head: -58, R: 11, half: 16 };
const CHAMPION = { x: -50, wide: 10, shoulders: -44, head: -63.4, R: 12, half: 17.6 };
type Player = typeof CHALLENGER;
/** What somebody does with an egg, and what her face says to it. */
type Doing = { hand: Place; points: number; free: Place; bends: Place; freeBends: Place; knocks: number; lean: number; turn: number; nods: number; mood: Mood; perks: number };

/** Graph: two aunts in their Sunday hats, two eggs, one knock. Whose egg stays whole has won, and the red one has not lost all day. */
export const knockedEggs: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, shine, ink, pick, dark, edge, wood, leaf, grassland } = quietMeadow(look);
  const { egg } = eggs(look);
  const { limb } = branches(look);
  const { brown, fair } = skins(look);
  const face = faces(look);
  const { pale, near, hint, behind } = farAway(look, { day: [116, 138, 108], night: [150, 172, 148] });
  const [red, redDark, redLight] = [ink(0.96, 0.84, [206, 50, 52]), ink(0.96, 0.7, [166, 34, 42]), ink(0.96, 0.9, [238, 124, 116])];
  const [plum, plumDark, plumLight] = [ink(0.84, 0.66, [142, 92, 150]), ink(0.9, 0.84, [112, 68, 122]), ink(0.7, 0.8, [226, 200, 230])];
  const [petrol, petrolDark] = [ink(0.84, 0.64, [62, 122, 134]), ink(0.9, 0.86, [44, 94, 108])];
  const [straw, strawDark, rose] = [ink(0.8, 0.82, [240, 206, 136]), ink(0.84, 0.68, [206, 162, 88]), ink(0.88, 0.7, [206, 84, 104])];
  const [felt, feltDark] = [ink(0.86, 0.72, [226, 134, 92]), ink(0.9, 0.6, [190, 98, 62])];
  const [black, chestnut] = [ink(0.94, 0.66, light ? [58, 46, 52] : [92, 76, 84]), ink(0.88, 0.66, light ? [140, 82, 58] : [160, 100, 74])];
  const sound = `rgb(${mix(light ? [226, 160, 70] : [255, 220, 150], [255, 200, 120], 0.3)})`;
  const pearl = pick("#fffaf2", "#e6ddd2");

  const [linen, linenLight, linenDark] = [pick("#f1e4cc", "#b3a489"), pick("#faf3e4", "#cabda3"), pick("#dccbab", "#93836b")];

  /** Far off in the orchard the long table is laid. */
  const garden = (g: Pen) => {
    fill(g, pale, "M-330 1V-9Q-200 -15 -60 -11Q80 -7 230 -13V1Z");
    for (const [x, h, r] of [[178, 60, 26]]) {
      line(g, near, r * 0.17, `M${x} -8V${-h * 0.6}`);
      for (const [dx, dy, s] of [[-0.6, 0.2, 0.7], [0.6, 0.2, 0.7], [0, 0, 1], [-0.2, -0.44, 0.7]]) oval(g, pale, x + dx * r, -h + dy * r + r * 0.4, r * s, r * s * 0.86);
    }
  };
  /** The cloth on it, and the wind in the cloth. */
  const laid = (g: Pen, t: number) => {
    const [from, to, y] = [-262, -140, -20];
    line(g, near, 2, "M-252 -18V-5M-201 -18V-5M-150 -18V-5");
    const hangs = Array.from({ length: 24 }, (_, i) => {
      const x = to - ((to - from) * i) / 23;
      return `${x + 1.6 * Math.sin((t / 60) * TAU * 8 + i * 0.7)} ${y + 9 + 1.7 * Math.sin((t / 60) * TAU * 8 + i * 0.9)}`;
    });
    fill(g, near, `M${from} ${y}H${to}L${hangs.join("L")}Z`);
    fill(g, pale, `M${from - 1} ${y - 1.8}H${to + 1}V${y + 1}H${from - 1}Z`);
    for (const [x, colour] of [[-246, "p"], [-214, "y"], [-186, "b"], [-156, "p"]] as const) oval(g, hint(paints[colour], 0.5), x, y - 4.4, 2.4, 3.2);
  };
  /** The apple tree at the end of the table, and the branch that the lantern hangs on. */
  const tree = (g: Pen) => {
    const q = seeded(12);
    limb(g, [[TREE - 4, 1], [TREE, -28], [TREE - 3, -54], [TREE - 12, -74], [TREE - 10, -88]], 11, 2.4, wood, q);
    limb(g, [[TREE - 2, -46], [TREE + 12, -66], [LANTERN[0] - 16, -78], [LANTERN[0] + 2, -80.6], [LANTERN[0] + 20, -86]], 5.4, 1.2, wood, q);
    limb(g, [[TREE - 3, -58], [TREE + 4, -74], [TREE + 14, -87]], 3.6, 1, wood, q);
    limb(g, [[TREE - 5, -50], [TREE - 22, -62], [TREE - 38, -66]], 3.8, 1, wood, q);
    const [petal, heart] = [pick("#f6d3da", "#cfaab2"), pick("#e0909e", "#a8707c")];
    for (const [x, y] of [[TREE - 10, -88], [TREE - 14, -77], [TREE + 14, -87], [TREE + 6, -77], [TREE + 9, -64], [TREE + 24, -75], [LANTERN[0] - 12, -81], [LANTERN[0] + 10, -83], [LANTERN[0] + 21, -87], [TREE - 38, -66], [TREE - 24, -63]] as const) {
      for (const turn of [0.5, 2.5]) at(g, x, y, turn + q() * 0.7 - Math.PI / 2, 1, () => oval(g, leaf, 5, 0, 4, 1.9));
      if (q() < 0.7) for (let i = 0; i < 5; i++) oval(g, petal, x + 2 * Math.cos(i * 1.257), y - 1 + 2 * Math.sin(i * 1.257), 1.6);
      oval(g, heart, x, y - 1, 0.8);
    }
  };
  /** A lantern of iron and glass, with a candle in it. */
  const lantern = (g: Pen, swings: number) => {
    const [x, y] = LANTERN;
    const iron = ink(0.84, 0.56, [92, 92, 104]);
    shine(g, x, y + 21, 36, 1.2);
    at(g, x, y, 0.07 * swings, 1, () => {
      line(g, iron, 1, "M0 -1V3M-3.4 7Q-3.4 2.6 0 2.6T3.4 7");
      fill(g, lit("#e8f0f2", "#f3bf68"), "M-6.4 13H6.4L7.4 29H-7.4Z");
      if (burns) oval(g, "#ffe6ae", 0, 21, 4.6, 6);
      fill(g, pick("#fffaf0", "#fff6dc"), "M-1.9 22.4H1.9V29H-1.9Z");
      if (burns) fill(g, "#f08c2e", "M0 22C-2 21.6 -1.8 19.2 0 16.4C1.8 19.2 2 21.6 0 22Z");
      line(g, iron, 1.2, "M-6.4 13L-7.4 29M6.4 13L7.4 29M-7 21H7");
      fill(g, iron, "M-8.6 13.4L-3.4 7H3.4L8.6 13.4ZM-9 28.6H9V31.4H-9Z");
    });
  };
  /** The near edge of the table, with its cloth of linen. */
  const table = (g: Pen) => {
    const { y, from } = TABLE;
    const ends = (colour: string) => {
      const along = g.createLinearGradient(RIGHT - 34, 0, RIGHT, 0);
      along.addColorStop(0, colour);
      along.addColorStop(1, `${colour}00`);
      return along;
    };
    // Its hem hangs free, in folds of which no two are alike.
    const FOLDS = [26, 34, 22, 40, 29, 24, 37, 30, 26, 42];
    const hem = (up: number) => FOLDS.map((wide) => `q${wide / 2} ${4.4 - up * 0.2} ${wide} 0`).join("");
    g.fillStyle = ends(pick("#c9b594", "#3b322b"));
    g.fill(new Path2D(`M${from + 1} -4H${RIGHT}V1H${from + 1}Z`));
    g.fillStyle = ends(linen);
    g.fill(new Path2D(`M${from} ${y}L${from - 2} -2.4${hem(0)}V${y}Z`));
    let x = from - 2;
    for (const [i, wide] of FOLDS.entries()) {
      x += wide;
      if (x < RIGHT - 34) line(g, linenDark, 1.4, `M${x} -2.8Q${x + 0.6} -8 ${x - 1.6 + (i % 3)} ${y + 5 + (i % 2) * 2.4}`);
    }
    g.lineWidth = 1.3;
    g.strokeStyle = ends(pick("#8fb0d0", "#7f93a6"));
    g.stroke(new Path2D(`M${from - 1.8} -4.8${hem(5)}`));
    g.fillStyle = ends(linenLight);
    g.fill(new Path2D(`M${from} ${y - 0.4}H${RIGHT}V${y + 3}H${from - 0.6}Z`));
  };

  /** The bowl with all that are still whole, and the back of it, into which one reaches. */
  const bowl = (g: Pen) => {
    for (const [x, y, colour] of [[-8.6, -13, "g"], [8.4, -13.2, "p"], [-0.4, -13.6, "b"], [-4.6, -12, "y"], [4.4, -12, "r"]] as const) oval(g, colour === "r" ? red : ink(0.9, 0.76, paints[colour]), x, y, 4.2, 4.8, x * 0.05);
    fill(g, pick("#e9eef3", "#a9b2bf"), "M-15 -12.4H15C14.6 -5 10 -1.6 6 -1V1H-6V-1C-10 -1.6 -14.6 -5 -15 -12.4Z");
    line(g, ink(0.8, 0.6, paints.b), 1.5, "M-13.6 -8.4Q0 -5.4 13.6 -8.4");
    line(g, edge, 0.5, "M-15 -12.4H15");
  };
  const redEgg = (g: Pen) => {
    const w = LONG * 0.37;
    fill(g, red, `M0 0C0 ${-w * 0.95} ${LONG * 0.3} ${-w * 1.12} ${LONG * 0.46} ${-w * 0.98}C${LONG * 0.78} ${-w * 0.84} ${LONG} ${-w * 0.42} ${LONG} 0C${LONG} ${w * 0.42} ${LONG * 0.78} ${w * 0.84} ${LONG * 0.46} ${w * 0.98}C${LONG * 0.3} ${w * 1.12} 0 ${w * 0.95} 0 0Z`);
    fill(g, redDark, `M0 0C0 ${w * 0.95} ${LONG * 0.3} ${w * 1.12} ${LONG * 0.46} ${w * 0.98}C${LONG * 0.78} ${w * 0.84} ${LONG} ${w * 0.42} ${LONG} 0Q${LONG * 0.8} ${w * 0.6} ${LONG * 0.4} ${w * 0.6}Q${LONG * 0.1} ${w * 0.5} 0 0Z`);
    line(g, redLight, 1.3, `M${LONG * 0.56} ${-w * 0.6}Q${LONG * 0.76} ${-w * 0.5} ${LONG * 0.86} ${-w * 0.2}`);
  };
  /** The tip of an egg is pushed in, the shell stands up round the hole, and cracks run away from there, over half of the egg. */
  const cracks = (g: Pen, much: number, shell: string) => {
    if (much <= 0) return;
    g.globalAlpha = Math.min(1, much * 3);
    at(g, LONG, 0, 0, 0.6, () => {
      const rim = "M-3.6 -7.4L-1.8 -4.4L-4 -2.6L-1.6 -.4L-3.8 2L-1.4 4.2L-3.4 7";
      fill(g, pick("#f3e8d8", "#cfc4b6"), `${rim}L-8 4.6L-9.6 0L-8 -4.8Z`);
      fill(g, dark, "M-4 -5.2L-3 -2.6L-3.4 0L-2.8 2L-4.2 4.8L-7.6 2.8L-8.4 -.6L-7.4 -3.6Z");
      // Two splinters stay behind at the edge.
      fill(g, shell, "M-3.8 -7.4L-.8 -5.2L-3 -3.4ZM-3.6 6.8L.2 4.6L-2.6 2.8Z");
      line(g, dark, 1.3, "M-9 -2L-12.4 -5L-14.6 -2.8L-19 -7M-9 2.6L-12.4 1.6L-15.4 5L-19.6 3.6M-7.6 -5.2L-10.4 -9.4");
    });
    g.globalAlpha = 1;
  };
  /** Her hand with an egg in it that points to the right. When it is over the bowl the egg `sinks` into that, and another one comes up. */
  const holds = (g: Pen, own: Skin, { hand, points }: Doing, sinks: number, drawEgg: () => void) => at(g, ...hand, points, 1, () => {
    oval(g, own.skin, -1.4, 0.8, 4.4, 5);
    at(g, 6.6 * sinks - GRIP, 0, 0, 1, drawEgg);
    line(g, own.skin, 2.8, `M-2.4 -4.4Q1 ${-7.4 + 3.4 * sinks} ${5 - 2.6 * sinks} ${-6.4 + 4 * sinks}`);
    for (const [i, x] of [6.4, 3.4, 0.4].entries()) {
      line(g, own.skin, 3, `M${x - 1} 6Q${x + 1.2} 3.6 ${x + 0.4} ${0.4 + i * 0.6}`);
      if (i) line(g, own.shade, 0.7, `M${x + 1.9} 5.4Q${x + 2.6} 3.4 ${x + 1.9} ${1 + i * 0.6}`);
    }
  });
  /** An arm in its sleeve. */
  const arm = (g: Pen, half: number, from: Place, to: Place, bends: Place, own: string, cuff: string) => {
    const [x, y] = elbow(from, to, half, bends);
    const on = (share: number) => `${x + (to[0] - x) * share} ${y + (to[1] - y) * share}`;
    line(g, own, 6.6, `M${from.join(" ")}L${x} ${y}L${on(0.66)}`);
    line(g, cuff, 6.6, `M${on(0.7)}L${on(0.76)}`);
  };
  /** She sits behind the table and leans on it, and her shoulders go along. */
  const LEANS_AT = TABLE.y + 3;
  const leaning = ({ x }: Player, lean: number, [dx, y]: Place): Place => [x + dx * Math.cos(lean) - (y - LEANS_AT) * Math.sin(lean), LEANS_AT + dx * Math.sin(lean) + (y - LEANS_AT) * Math.cos(lean)];
  const bodyOf = ({ wide, shoulders }: Player) => `M${-wide - 5} -10C${-wide - 6} -24 ${-wide - 4.6} ${shoulders + 4} ${-wide + 1} ${shoulders - 2.4}Q0 ${shoulders - 6} ${wide - 1} ${shoulders - 2.4}C${wide + 4.6} ${shoulders + 4} ${wide + 6} -24 ${wide + 5} -10Z`;

  type Skin = typeof fair;
  /** The challenger: plum with white dots, and a straw hat on which a flower nods. */
  const challenger = (g: Pen, { lean, turn, nods, mood, perks }: Doing) => {
    const own = CHALLENGER;
    at(g, own.x, LEANS_AT, lean, 1, () => at(g, 0, -LEANS_AT, 0, 1, () => {
      fill(g, plum, bodyOf(own));
      for (const [x, y] of [[-8, -34], [-1, -30], [7, -34], [-10, -25], [3, -23], [10, -26], [-4, -19], [-12, -17], [9, -18]]) oval(g, plumLight, x, y, 1);
      line(g, brown.shade, 6, `M0 ${own.shoulders - 2}V${own.shoulders - 8}`);
      for (let i = -3; i <= 3; i++) oval(g, pearl, i * 1.9, own.shoulders - 0.6 - 0.3 * i * i, 1.15);
      at(g, 1, own.head, nods, 1, () => {
        oval(g, black, -10.4, 4.6, 5, 5);
        face(g, { ...brown, hair: black }, own.R, turn, mood);
        at(g, -0.6, -5.6, -0.1, 1, () => {
          fill(g, straw, "M-9.6 0C-10 -11 -6 -12.4 0 -12.4S10 -11 9.6 0Z");
          fill(g, plum, "M-9.9 -4.4H9.9L9.6 0H-9.6Z");
          oval(g, strawDark, 0, 0.7, 17, 2.9);
          oval(g, straw, 0, 0, 17, 2.6);
        });
        // It is a flower on a wire, and it takes everything to heart.
        at(g, -5, -11, 0.2 + 1.7 * Math.max(0, -perks) - 0.2 * Math.max(0, perks), 1, () => {
          line(g, leaf, 1.2, "M0 0Q-1.4 -5 0 -9");
          oval(g, leaf, -2.6, -3.6, 2.6, 1.2, 0.5);
          for (let i = 0; i < 6; i++) oval(g, rose, 3.4 * Math.cos(i * 1.047), -12 + 3.4 * Math.sin(i * 1.047), 2.2, 2.2);
          oval(g, ink(0.94, 0.8, paints.y), 0, -12, 2);
        });
      });
    }));
  };
  /** The champion: petrol with a white collar, and a cap of felt with a long feather. */
  const champion = (g: Pen, { lean, turn, nods, mood, perks }: Doing) => {
    const own = CHAMPION;
    at(g, own.x, LEANS_AT, lean, 1, () => at(g, 0, -LEANS_AT, 0, 1, () => {
      fill(g, petrol, bodyOf(own));
      line(g, fair.shade, 6.6, `M0 ${own.shoulders - 2}V${own.shoulders - 8}`);
      fill(g, pearl, `M0 ${own.shoulders + 1}Q-3 ${own.shoulders + 6} -7.6 ${own.shoulders + 3.4}L-6 ${own.shoulders - 4.6}ZM0 ${own.shoulders + 1}Q3 ${own.shoulders + 6} 7.6 ${own.shoulders + 3.4}L6 ${own.shoulders - 4.6}Z`);
      for (const y of [10, 17]) oval(g, pearl, 0, own.shoulders + y, 1.1);
      at(g, 1, own.head, nods, 1, () => {
        for (const [x, y, r] of [[-9.6, 2, 5.4], [-10.6, 7, 4.8], [-7, 10, 4]]) oval(g, chestnut, x, y, r);
        face(g, { ...fair, hair: chestnut }, own.R, turn, mood);
        at(g, -2, -5.4, -0.16, 1, () => {
          // Her feather stands up when she has won.
          at(g, -7, -3, -0.5 - 0.9 * Math.max(0, -perks) + 0.3 * Math.max(0, perks), 1, () => {
            fill(g, ink(0.9, 0.76, paints.b), "M0 0C-6 -6 -7.4 -15 -2 -23C3 -17 4 -7 0 0Z");
            line(g, pearl, 0.8, "M0 1Q-2.6 -8 -2 -19");
          });
          fill(g, felt, "M-12.6 1C-13.4 -11 -5 -12.6 1 -12.2C9 -11.6 13 -7 12.6 0Q0 -3.4 -12.6 1Z");
          line(g, feltDark, 2.4, "M-12.4 0Q0 -4.4 12.4 -1");
        });
      });
    }));
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => garden(g));
        grassland(g);
        tree(g);
      },
      moves: (g, seconds) => {
        behind(g, () => laid(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const now = (seconds + AFTER) % 60;
        const round = Math.floor(now / ROUND);
        const t = now % ROUND;
        const isRedOut = round === 2;
        lantern(g, often(13));
        const onTheWay = ([x, y]: Place, to: Place, much: number): Place => [x + (to[0] - x) * much, y + (to[1] - y) * much];
        const apart = 7 * smooth((t - 0.8) / 0.7) * (1 - smooth((t - 19.62) / 0.38)) - 5 * momentOf(t, FEINTS, 0.1, 0.16);
        const circles = smooth((t - 13) / 1.2) * (1 - smooth((t - 18.6) / 0.8));
        const watches = smooth((t - 12.6) / 0.8) * (1 - smooth((t - 19.8) / 0.2));
        const winces = smooth((t - 19.55) / 0.2) * (1 - smooth((t - 19.88) / 0.12));
        const cracked = (isOut: boolean) => (isOut && t < SWAPS + 1.35 ? smooth(t / 0.08) : 0);

        /** What the one who has lost does, or the one who has won. */
        const doing = (own: Player, isOut: boolean, isChallenger: boolean): Doing => {
          const higher = own.head - CHALLENGER.head;
          const hit = momentOf(t, KNOCKS, 0.06, 0.13);
          const upset = isOut ? smooth((t - 0.06) / 0.42) * (1 - smooth((t - SWAPS) / 0.8)) : 0;
          const looks = isOut ? smooth((t - LOOKS) / 0.9) * (1 - smooth((t - SWAPS) / 0.9)) : 0;
          const swaps = isOut ? momentOf(t, [SWAPS], 1.8, 0.9) : isRedOut ? momentOf(t, [SWAPS_TOO], 1.8, 0.9) : 0;
          const kisses = isOut ? momentOf(t, [KISSES], 1.3, 0.6) : 0;
          const pleased = isOut ? 0 : momentOf(t, [PLEASED], 3, 0.5);
          const calls = isOut ? 0 : momentOf(t, [KNOCKS[0] - 0.4], 2, 0.3);
          const bounces = pleased * Math.abs(often(75));
          const late = isChallenger ? 0 : 2;
          // Up in the air with it, if one has waited for that all day. The other one is used to it.
          let hand: Place = [GRIP - LONG - apart + 1.2 * circles * often(38, late), MEET.y + 1.2 * circles * often(38, late + 1.6)];
          for (const [to, much] of [
            [[own.x + 21, -46 + higher], looks],
            [[-7, -35], swaps],
            [[own.x + 18, -41 + 1.1 * higher], kisses],
            [isChallenger ? [own.x + 21, -65 - 3 * bounces] : [own.x + 27, MEET.y - 3 - 3 * bounces], pleased],
          ] as [Place, number][]) hand = onTheWay(hand, to, much);
          const points = 0.05 * often(9, late) - 0.95 * looks + 1.25 * swaps - 1.4 * kisses - (isChallenger ? 1.2 : 0.5) * pleased;
          // The other hand lies on the table, goes to a cheek, or knocks there: next, please!
          let free: Place = [own.x - own.wide + 3, TABLE.y - 1.6];
          free = onTheWay(free, [own.x - own.wide - 3, TABLE.y - 1.6 - 5 * (1 - hit)], calls);
          const lean = 0.03 + 0.03 * circles + 0.13 * swaps - 0.05 * pleased - 0.04 * upset;
          free = onTheWay(free, [own.x - 7.4 - (own.head - LEANS_AT) * lean, own.head + own.R * 0.66], upset);
          // On its way up and down it goes round the shoulder.
          free = [free[0] - 44 * upset * (1 - upset), free[1]];
          const us = isOut ? momentOf(t, [4.4], 1.6, 0.4) : momentOf(t, [PLEASED + 0.6], 2, 0.4);
          return {
            hand, points, free, lean, knocks: calls * hit,
            bends: onTheWay([-0.1, 1], [1, 0.5], isChallenger ? pleased : 0),
            freeBends: onTheWay([-1, 0.2], [-0.16, 0.1], upset),
            // Far enough round that no sliver of the other eye is left at the edge of the face.
            turn: 0.84 - 0.38 * upset - 0.54 * us + 0.04 * often(7, late),
            nods: 0.1 * looks + 0.12 * swaps + 0.05 * watches - 0.1 * pleased + 0.04 * calls * hit,
            mood: {
              open: Math.min(blinks(t, 12), 1 - pleased * (1 - us), 1 - kisses, 1 - winces, 1 - 0.36 * watches),
              smile: 0.8 - 2 * upset + 0.7 * pleased - 0.5 * watches,
              says: Math.max(upset * (1 - smooth((t - 3.4) / 0.4)), 0.35 * kisses),
              brows: Math.max(upset, 0.5 * pleased, 0.6 * calls),
            },
            perks: pleased * (0.7 + 0.3 * often(75)) - upset,
          };
        };
        const [left, right] = [doing(CHALLENGER, !isRedOut, true), doing(CHAMPION, isRedOut, false)];
        const facing = (side: 1 | -1, draw: () => void) => at(g, MEET.x, 0, 0, 1, () => {
          g.scale(side, 1);
          draw();
        });
        facing(1, () => challenger(g, left));
        facing(-1, () => champion(g, right));
        table(g);
        const arms = (own: Player, does: Doing, skin: Skin, sleeve: string, cuff: string, sinks: number, drawEgg: () => void) => {
          const [free, busy] = [-own.wide, own.wide].map((x) => leaning(own, does.lean, [x, own.shoulders + 1]));
          arm(g, own.half, free, does.free, does.freeBends, sleeve, cuff);
          oval(g, skin.skin, ...does.free, 3.5, 3.2);
          if (does.knocks > 0.5) line(g, sound, 1.2, `M${does.free[0] - 5} ${TABLE.y - 5}l-3.4 -2.4M${does.free[0] - 6} ${TABLE.y - 1.4}h-4`);
          arm(g, own.half, busy, does.hand, does.bends, sleeve, cuff);
          holds(g, skin, does, sinks, drawEgg);
        };
        const sinks = momentOf(t, [SWAPS + 0.9], 0.6, 0.3);
        const sinksToo = momentOf(t, [SWAPS_TOO + 0.9], 0.6, 0.3);
        const isFresh = t > (isRedOut ? SWAPS_TOO : SWAPS) + 1.35;
        facing(1, () => arms(CHALLENGER, left, brown, plumDark, plumLight, isRedOut ? sinksToo : sinks, () => {
          at(g, 0, 0, Math.PI / 2, 1, () => egg(g, 0, 0, LONG, 0, DESIGNS[(round + (isFresh ? 1 : 0)) % 3]));
          cracks(g, cracked(!isRedOut), pick("#fbf3e4", "#d8ccba"));
        }));
        facing(-1, () => arms(CHAMPION, right, fair, petrolDark, pearl, isRedOut ? sinks : 0, () => {
          redEgg(g);
          cracks(g, cracked(isRedOut), red);
        }));
        at(g, MEET.x, TABLE.y + 1.4, 0, 1, () => bowl(g));
        // Tock!
        const rings = smooth(t / 0.06) * (1 - smooth((t - 1.1) / 0.5));
        if (rings > 0.01) {
          g.globalAlpha = rings;
          const far = 9 + 4 * smooth(t / 0.4);
          const rays = [-2.36, -1.83, -1.31, -0.78].map((a) => `M${MEET.x + Math.cos(a) * far} ${MEET.y + Math.sin(a) * far}L${MEET.x + Math.cos(a) * (far + 5)} ${MEET.y + Math.sin(a) * (far + 5)}`);
          line(g, sound, 1.7, rays.join(""));
          g.globalAlpha = 1;
        }
      },
    },
  };
};
