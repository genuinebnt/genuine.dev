import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { bodies, type Build } from "./bodies";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** One movement takes four seconds, and there are five of them. In the last round everybody does the first one as the smallest does. */
const [BEAT, ROUND, HER_WAY] = [4, 5, 2];
/** How far everybody leans over to a side. */
const LEANS = 0.14;
/** How a body stands: where each arm points, 0 straight down and the more the further out to the right, how far it leans over, how deep it goes down, and how far the fingers are spread. */
type Pose = readonly [left: number, right: number, lean: number, down: number, spread: number];
const POSES = {
  left: [-1.68, -1.12, -LEANS, 0.05, 1],
  right: [1.12, 1.68, LEANS, 0.05, 1],
  up: [-2.6, 2.6, 0, 0, 1],
  knees: [-0.5, 0.5, 0, 1, 0.5],
  rest: [-0.17, 0.17, 0, 0, 0],
} satisfies Record<string, Pose>;
type Name = keyof typeof POSES;
const EVERYBODY: readonly Name[] = ["left", "right", "up", "knees", "rest"];
/** She has her own order, and is very sure of it. */
const HERS: readonly Name[] = ["right", "left", "knees", "up", "rest"];

/** Somebody in the row. There is so much room between two of them that no hand gets in the way of another. */
type InTheRow = Build & { x: number; hasTowel?: boolean; hasCard?: boolean; blinksAt: number };

/** Series: half past six in the morning, the wireless on the wall. Half the street does its exercises, all arms to the left. One pair goes to the right. */
export const armsToTheLeft: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, wash, rim, soft, inked, round, pipe, arm, ground, shine, glass, burns, white, shade, paper, skins, pick, pale, near, behind, plate } = { ...kit, plate: kit.pens.plate };
  const { front } = neighbours(kit);
  const [black, brown, grey] = [pick("#3b3846", "#5a5670"), pick("#5d4336", "#77605a"), pick("#d2d5dc", "#b0b4c6")];
  const note = pick("#4a4654", "#c3c6dc");
  const row: readonly InTheRow[] = [
    { x: -31, who: { skin: skins.warm, hair: "perm", ink: grey }, shirt: wash([186, 160, 206]), low: wash([112, 106, 140]), shoe: wash(ink.wood), legs: 25, trunk: 21, arm: 9, head: 0.96, wide: 9, blinksAt: 4.4 },
    { x: 16, who: { skin: skins.brown, hair: "short", ink: grey, glasses: true }, shirt: shade, low: wash([190, 170, 140]), shoe: wash(ink.wood), hasTowel: true, legs: 25, trunk: 22, arm: 9.6, head: 1, wide: 9.6, blinksAt: 9 },
    { x: 63, who: { skin: skins.fair, hair: "cap", ink: brown, cap: wash([62, 128, 116]) }, shirt: wash([84, 158, 142]), low: wash([66, 78, 104]), shoe: wash([70, 70, 88]), legs: 28, trunk: 22, arm: 9.8, head: 0.96, wide: 9, blinksAt: 6.6 },
    { x: 107, who: { skin: skins.tan, hair: "crop", ink: black }, shirt: wash(ink.yellow), low: wash([86, 116, 158]), shoe: wash(ink.red), hasCard: true, legs: 18, trunk: 16, arm: 7.8, head: 0.94, wide: 7.6, blinksAt: 16.2 },
    { x: 158, who: { skin: skins.fair, hair: "bob", ink: black }, shirt: wash(ink.red), low: wash(ink.red), shoe: white, isSkirt: true, hasCard: true, legs: 13, trunk: 13, arm: 6.8, head: 0.92, wide: 6.6, blinksAt: 11.8 },
  ];

  const neighbour = (g: Pen, t: number, one: InTheRow, [toLeft, toRight, lean, down, spread]: Pose, bounce: number, { turn, laughs }: { turn: number; laughs: number }) => at(g, one.x, 0, 0, 1, () => {
    const { who, shirt, legs, arm: half, head, wide, hasTowel, hasCard, blinksAt } = one;
    bodies(kit).stands(g, one, { hips: -legs - 2.2 + legs * 0.3 * down + 0.4 * bounce, lean, apart: down }, (top) => {
      const w = wide;
      const wears = () => {
        if (hasCard) {
          // The card with a stamp for every morning.
          line(g, wash(ink.teal), 0.8, `M${-w * 0.4} ${top}L${2.4 * lean} ${top + 6}L${w * 0.4} ${top}`);
          at(g, 0, top + 5.4, -lean * 2.4, 1, () => { inked(g, paper, "M-3 0H3V5H-3Z", 0.6); for (const [cx, cy] of [[-1.4, 1.6], [0.4, 1.6], [-1.4, 3.4]] as const) oval(g, wash(ink.red), cx, cy, 0.6); });
        }
        if (hasTowel) inked(g, wash(ink.teal, 0.5, 0.5), `M-5 ${top - 1.4}Q0 ${top + 3.4} 5 ${top - 1.4}L7 ${top + 9}L4.4 ${top + 9.4}L3 ${top + 3}Q0 ${top + 5} -3 ${top + 3}L-4.4 ${top + 9.4}L-7 ${top + 9}Z`, 0.7);
      };
      at(g, 0, top - 10.4 * head, -lean * 0.5, head, () => front(g, who, { turn, open: blinks(t, blinksAt), laughs, brows: laughs * 0.6 }));
      // On the way from up to down both arms would hit the neighbours, so one bends one's elbows.
      const straight = 1.96 * (1 - Math.max(0, Math.sin(toRight) * Math.sin(-toLeft) - 0.45));
      // With both arms to one side they are next to each other: the one from the far shoulder goes before the chest, under the other one, and both have an elbow.
      const beside = smooth((Math.abs(lean) / LEANS - 0.6) / 0.36);
      const arms = [[-1, toLeft], [1, toRight]] as const;
      for (const [i, [side, points]] of (lean > 0 ? [arms[1], arms[0]] : arms).entries()) {
        const isAcross = side * lean < 0;
        const from = [side * (w - 1.8 - (isAcross ? 0.8 * beside : 0)), top + 4.4 + (isAcross ? 0.8 : -0.6) * beside] as const;
        const long = half * (straight - (isAcross ? 0.2 : 0.06) * beside);
        const to = [from[0] + Math.sin(points) * long, from[1] + Math.cos(points) * long] as const;
        arm(g, { from, to, half, bends: [side, 0.4] }, who.skin.skin, { colour: shirt, share: 0.56, wide: 5.6 }, (h) => {
          // An open hand, as the wireless says: right to the tips of the fingers.
          pipe(h, who.skin.skin, 2, `M1 -1.4L${4.4 + spread} ${-1.3 - 0.9 * spread}M1.4 0L${4.6 + 1.4 * spread} 0M1 1.4L${4.2 + spread} ${1.3 + 0.7 * spread}`, 1.3);
          round(h, who.skin.skin, 1, 0, 2.6, 2.5, 0, 0.7);
          oval(h, who.skin.skin, 2, 0, 2.2, 1.9);
        }, 3.8);
        // It grows out of the shoulder: between the sleeve and the shirt there is no line. The card stays free.
        const inwards = hasCard ? 0.6 : isAcross ? 1.7 - 0.5 * beside : 1.7 + 0.8 * beside;
        line(g, shirt, isAcross ? 5.7 - 0.9 * beside : 5.7, `M${from}l${-inwards * side} ${isAcross ? 0.5 - 0.7 * beside : 0.5}`);
        // An arm that goes across the chest lies over the card, any other one leaves it free.
        const isFree = hasCard && i === 1 ? Math.max(0, 1 - 3 * beside) : 0;
        if (i === 0 || isFree > 0) {
          const before = g.globalAlpha;
          g.globalAlpha = before * (i === 0 ? 1 : isFree);
          wears();
          g.globalAlpha = before;
        }
      }
    });
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A small harbour: roofs up the slope, the mole, and masts behind it.
          fill(g, pale, "M-330 0V-30Q-290 -52 -240 -44Q-190 -34 -150 -18L-96 -14V0Z");
          for (const [x, y, w] of [[-292, -34, 26], [-258, -40, 22], [-226, -30, 28], [-196, -24, 22], [-166, -16, 24]] as const) fill(g, near, `M${x - 3} ${y}L${x + w * 0.24} ${y - 7}H${x + w * 0.76}L${x + w + 3} ${y}H${x + w}V${y + 9}H${x}V${y}Z`);
          fill(g, pale, "M-120 0V-13H230V0Z");
          for (const [x, high] of [[-140, 30], [-118, 36], [-92, 28]] as const) { line(g, near, 1.2, `M${x} -8V${-high}M${x} ${-high + 5}L${x + 12} -9`); fill(g, near, `M${x - 11} -11H${x + 13}L${x + 9} -4H${x - 8}Z`); }
          fill(g, near, "M-150 0V-5H-54L-48 0Z");
          fill(g, near, "M-66 -5L-63 -44H-55L-52 -5ZM-65 -45H-53V-47.4H-55.4V-54L-59 -57.4L-62.6 -54V-47.4H-65Z");
        });
        ground(g, "street");
        // The wall, and on it the wireless.
        const stone = wash(ink.stone, 0.5, 0.44);
        plate(g, 186, -25, 60, 26, 0.6, stone, 0.8);
        line(g, soft, 0.6, "M186 -17H240M186 -8.6H240M200 -25V-17M218 -25V-17M194 -17V-8.6M210 -17V-8.6M202 -8.6V0M220 -8.6V0");
        inked(g, wash(ink.stone, 0.66, 0.54), "M184 -25V-28.4H246V-25Z");
        shine(g, 204, -36, 32, -29);
        line(g, rim, 0.8, "M196 -43L186 -62");
        inked(g, wash(ink.red, 0.84, 0.74), "M191 -28.6V-42.4Q191 -44 192.6 -44H214.4Q216 -44 216 -42.4V-28.6Z");
        line(g, rim, 1, "M196 -44V-47.4H211V-44");
        round(g, wash(ink.wood, 0.3, 0.5), 198.4, -36, 5.2, 5.2, 0, 0.7);
        line(g, soft, 0.6, "M194.6 -38.4H202.2M193.6 -36H203.2M194.6 -33.6H202.2");
        inked(g, glass(paper, "#ffe9b4"), "M206 -41.6H213.6V-37.6H206Z", 0.6);
        line(g, wash(ink.red), 0.7, "M210.6 -41.4V-37.8");
        for (const x of [207.4, 212]) round(g, white, x, -33, 1.5, 1.5, 0, 0.6);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // One boat goes out.
          const out = t / 60;
          const x = -34 + 250 * out;
          g.globalAlpha = smooth(out / 0.06) * (1 - smooth((out - 0.9) / 0.09));
          at(g, x, -12 + 0.5 * often(12), 0.01 * often(9), 0.9 - 0.3 * out, () => { fill(g, near, "M18 -4H-16L-11 5H13ZM-4 -4V-12H-12V-4Z"); line(g, near, 1.1, "M6 -4V-22M6 -20L-6 -6"); });
          g.globalAlpha = 1;
          if (burns) oval(g, kit.window(ink.lamp, 0.6), -59, -50.6, 2.2);
        });

        const bar = Math.floor(t / BEAT);
        const k = smooth(((t % BEAT) - (BEAT - 0.7)) / 0.7);
        const poseOf = (order: readonly Name[], n: number, isTheRow: boolean): Pose => {
          const [turn, step] = [Math.floor((n % (3 * ROUND)) / ROUND), n % ROUND];
          return POSES[isTheRow && turn === HER_WAY && step === 0 ? "right" : order[step]];
        };
        const between = (order: readonly Name[], isTheRow: boolean) => {
          const [a, b] = [poseOf(order, bar, isTheRow), poseOf(order, bar + 1, isTheRow)];
          return a.map((v, i) => v + (b[i] - v) * k) as unknown as Pose;
        };
        // Everybody springs a little on the beat, but not all of them on the same one.
        const beats = (late: number) => Math.sin((t / BEAT) * 2 * TAU + late);
        const isWithHer = momentOf(t, [2 * ROUND * BEAT + 0.4], BEAT - 1, 0.5);
        row.forEach((one, i) => {
          const isShe = i === row.length - 1;
          const [l, r, lean, down, spread] = between(isShe ? HERS : EVERYBODY, !isShe);
          const swing = 0.09 * beats(i * 0.5);
          const looks = isShe ? -0.9 * isWithHer + (lean > 0 ? 0.5 : lean < 0 ? -0.4 : 0) * (1 - isWithHer) : Math.sign(lean) * Math.min(1, Math.abs(lean) * 5) * 0.7 + isWithHer * 0.2;
          neighbour(g, t, one, [l + swing * Math.sign(l), r + swing * Math.sign(r), lean * (1 + 0.16 * beats(i * 0.5)), down, spread], 0.5 + 0.5 * beats(i * 0.5 + 1), { turn: looks, laughs: isShe ? 0.3 + 0.7 * isWithHer : 0 });
        });
        // What the wireless plays.
        for (const [i, late] of [0, 0.5].entries()) {
          const up = ((t / 60) * 12 + late) % 1;
          g.globalAlpha = Math.sin(up * Math.PI);
          at(g, 206 - 12 * up + 3 * Math.sin(up * 8 + i), -50 - 26 * up, 0.16 * Math.sin(up * 9), 1, () => { oval(g, note, 0, 0, 2, 1.5, -0.3); line(g, note, 1, i ? "M1.7 -.4V-8.4L5.6 -6.6" : "M1.7 -.4V-8.4Q5.4 -7.4 4.8 -4"); });
          g.globalAlpha = 1;
        }
      },
    },
  };
};
