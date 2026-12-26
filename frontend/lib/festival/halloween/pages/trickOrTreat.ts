import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { blinks, eyes, momentOf } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { quietEve } from "./quietEve";

const DOOR = -48;
/** The street behind them: where each house stands, how wide it is, how high up to its roof, how high the roof is, and how it leans. What is further away comes first. */
const FURTHER = [[-306, 26, 13, 11, 1], [-232, 28, 25, 17, -1], [-150, 40, 27, 21, 2], [-14, 40, 12, 11, 0], [58, 30, 9, 10, 1], [112, 30, 20, 16, -1]];
const NEARER = [[-272, 34, 18, 17, 1], [-194, 36, 36, 27, 3], [22, 36, 9, 9, -1], [82, 32, 13, 10, 1]];
/** These stand before the moon. */
const TALL = [[186, 40, 34, 24, -2], [148, 34, 46, 34, 4]];
const [MOON_X, MOON_Y] = [134, -58];
const REACHES = [-330, 290] as const;
/** Seconds of the minute at which the bowl comes out of the door, and for how long. Each time another child gets something. */
const [COMES, LONG] = [[2, 22, 42], 8] as const;
const THROWS = 3;
/** Where the three stand, and where the opening of each bag is, seen from there. */
const [GHOST, WITCH, SMALLEST] = [
  { x: 10, bag: [-20, -27] },
  { x: 52, bag: [-18, -24] },
  { x: 94, bag: [-17, -18] },
] as const;
const CHILDREN = [GHOST, WITCH, SMALLEST];
const FROM = COMES[0] + THROWS + 0.62;

/** Guestbook: a ghost, a witch and a very small pumpkin have rung the bell. */
export const trickOrTreat: MakeOwnPage = (look) => {
  const { light } = look;
  const { eve, crooked, pick, ink, lamp, burns, glass, shine } = quietEve(look);
  const { pale, near, hint, window, behind } = farAway(look, { day: [96, 84, 124], night: [150, 144, 196] });
  const lit = burns ? window([255, 190, 96], 0.46) : near;
  const { tan, dark, fair, eye } = skins(look);
  const [wall, wallDark, roof, roofDark] = [pick("#a7a2b4", "#454259"), pick("#8d889c", "#353348"), pick("#6b6479", "#2a283a"), pick("#575066", "#1f1e2d")];
  const [orange, orangeDark, green, violet] = [ink(0.92, 0.84, [232, 140, 66]), ink(0.92, 0.72, [206, 108, 48]), ink(0.84, 0.72, [112, 140, 84]), ink(0.84, 0.72, [122, 92, 158])];
  const [felt, feltDark] = [pick("#574d6e", "#4d4568"), pick("#443b58", "#3a3450")];
  const paper = pick("#e9d3ae", "#cdb189");
  const inside = glass("#ead9bd", "#ffd891");

  const house = (g: Pen) => {
    fill(g, wall, "M-44 1L-43 -76H36L35 1Z");
    line(g, wallDark, 0.7, "M-43 -60H-22M-43.4 -44H-25M-43.6 -28H-22M-44 -12H-24M24 -52H35.6M22 -36H35.4M24 -20H35.2");
    fill(g, roof, "M-52 -74L-38 -94H31L45 -74Z");
    line(g, roofDark, 0.9, "M-47 -80.6H40M-42.4 -87.4H35.4");
    fill(g, inside, "M-17 -2V-50Q-17 -64 0 -64Q17 -64 17 -50V-2Z");
    line(g, roof, 2.6, "M-17 -2V-50Q-17 -64 0 -64Q17 -64 17 -50V-2");
    fill(g, wallDark, "M-23 1V-3.6H23V1Z");
    // Whoever opened stands behind the door.
    fill(g, orangeDark, "M-15.8 -2.4V-50Q-15.6 -60 -4 -62.4L-2 -62.8V-1Z");
    line(g, roofDark, 0.6, "M-12.6 -30V-48Q-12 -54 -5.4 -56V-30ZM-12.6 -6V-25H-5.4V-5.4Z");
    oval(g, inside, -4.4, -28, 0.9);
  };
  const paint = (g: Pen, colour: string, houses: readonly (readonly number[])[]) => fill(g, colour, houses.map(crooked).join(""));
  const panes = (g: Pen, places: readonly (readonly [number, number])[]) => {
    for (const [x, y] of places) fill(g, lit, `M${x} ${y}h4.4v-6h-4.4z`);
  };
  /** The moon hangs low at the end of the street, and one cloud takes a minute to go past it. */
  const cloud = (g: Pen, t: number) => {
    const share = (t / PICTURE_LOOP + 0.42) % 1;
    g.globalAlpha = Math.min(1, share * 6, (1 - share) * 6);
    const x = MOON_X + 62 - 124 * share;
    for (const [dx, dy, rx, ry] of [[0, 0, 34, 2.1], [9, -5, 20, 1.6], [-13, 4.6, 17, 1.5]]) oval(g, pick("#e6e4ee", "#24242f"), x + dx, MOON_Y + 6 + dy, rx, ry);
    g.globalAlpha = 1;
  };
  /** A cardigan, a slipper and a hand: more of whoever opened does not look round the door. `reaches` is how far the bowl is held out; at 0 it is before the stomach. */
  const bowl = (g: Pen, reaches: number) => {
    const back = 34 * (1 - reaches);
    fill(g, ink(0.84, 0.62, [92, 84, 116]), "M-40 -24H-19.6L-20.6 -2.6H-40Z");
    fill(g, pick("#d4626a", "#b8545c"), "M-34 -.6V-5.4H-20Q-12.6 -4.6 -12.4 -.6Z");
    fill(g, green, "M-40 -52Q-26 -53 -21 -46L-18.6 -20H-40Z");
    line(g, ink(0.9, 0.62, [84, 112, 62]), 0.7, "M-24.6 -47L-22.6 -21");
    line(g, green, 7.6, `M-23 -43L${-14.6 - 0.5 * back} ${-33.6 + 0.16 * back}L${-9.4 - back} -34`);
    g.translate(-back, 0);
    line(g, ink(0.9, 0.62, [84, 112, 62]), 7.6, "M-8.8 -34H-8.4");
    for (const [i, x] of [-1, 3, 7, 11].entries()) oval(g, [orange, violet, green, pick("#e5626a", "#d6606a")][i], x, -39 - (i % 2) * 0.8, 2.5, 2.2);
    fill(g, pick("#f8f2ea", "#ded5cc"), "M-5 -39H15Q14 -29.6 5 -29.6Q-4 -29.6 -5 -39Z");
    line(g, pick("#c9bcae", "#a99c90"), 0.6, "M-5 -39H15Q14 -29.6 5 -29.6Q-4 -29.6 -5 -39Z");
    // The thumb is over the rim, the fingers are round the bowl.
    oval(g, fair.skin, -4.4, -34.4, 3.2, 3.4);
    line(g, fair.skin, 2.3, "M-4 -36L-1.8 -40M-3 -33L4 -34.4M-3 -31.4L4.4 -31.8M-2.4 -30L3 -29.6");
    line(g, fair.blush, 0.4, "M-.6 -32.4L4 -33.2M-.6 -30.6L4 -30.8");
  };
  /** Its opening is at 0, 0, and it is `long` from there to its foot. */
  const bag = (g: Pen, long: number, half: number, colour: string) => {
    fill(g, colour, `M${-half} 0Q${-half * 1.2} ${long * 0.8} ${-half * 0.8} ${long}H${half * 0.8}Q${half * 1.2} ${long * 0.8} ${half} 0Z`);
    oval(g, feltDark, 0, 0, half, half * 0.3);
  };
  const shoes = (g: Pen, colour: string, stocking: string) => {
    line(g, stocking, 3.2, "M-5 -10V-2.6M5 -10V-2.6");
    fill(g, colour, "M-10.6 0Q-10.6 -3.4 -6.6 -3.4H-3V0ZM-.6 0Q-.6 -3.4 3.4 -3.4H7V0Z");
  };

  const ghost = (g: Pen, open: number) => {
    shoes(g, pick("#d4626a", "#b8545c"), tan.skin);
    const cloth = g.createLinearGradient(-20, 0, 16, 0);
    for (const [share, day, night] of [[0, "#fff6e6", "#ffecc8"], [0.45, "#f2eff6", "#dcd4de"], [1, "#d9d5e4", "#a19bb4"]] as const) cloth.addColorStop(share, pick(day, night));
    const sheet = "M-10 -34C-9 -45 -4 -49 1 -49C7 -49 11 -44 12 -36C13.4 -27 14.6 -17 15 -7Q12 -4.4 9 -6.6Q5.4 -3.8 2 -6.2Q-2 -3.8 -5.4 -6.2Q-8.6 -4.4 -11.8 -6.6C-12 -12 -11.6 -15 -11 -18.6Q-16 -18.4 -19.6 -21.4Q-21.4 -24 -19.4 -27Q-14 -29.4 -10 -34Z";
    fill(g, cloth, sheet);
    line(g, pick("#bdb7cc", "rgba(90,84,112,.6)"), 0.6, `${sheet}M-10.4 -19Q-7 -19.6 -4.6 -22M5 -8Q5.4 -15 4 -21M10 -9Q10.6 -14 9.6 -19`);
    for (const x of [-5.4, 3]) {
      oval(g, felt, x, -37.4, 3.2, 3.7);
      oval(g, "#fffaf0", x, -37.4, 2.1, 2.3 * open + 0.01);
      oval(g, eye, x - 0.7, -37.4, 1.2, 1.4 * open + 0.01);
    }
  };
  /** `slips` from 0 to 1: her hat is far too large. */
  const witch = (g: Pen, slips: number, open: number) => {
    shoes(g, feltDark, orange);
    for (const y of [-8.6, -5.6]) line(g, feltDark, 1.1, `M-6.6 ${y}H-3.4M3.4 ${y}H6.6`);
    for (const x of [-9, 9.4]) {
      line(g, ink(0.86, 0.6, [92, 62, 52]), 3.4, `M${x} -34Q${x * 1.3} -28 ${x * 1.16} -22`);
      line(g, orange, 1.4, `M${x * 1.16 - 2} -22.4h4`);
    }
    fill(g, violet, "M-12 -9.6Q-7 -20 -6 -28H6.4Q8 -20 13 -9.6Q0 -6.6 -12 -9.6Z");
    line(g, violet, 5, "M-3.6 -25Q-9 -21.6 -14 -23");
    oval(g, tan.skin, -15.4, -23.4, 2.4);
    oval(g, tan.skin, 0, -36, 9.8, 9.6);
    oval(g, tan.blush, -6, -32.4, 2.2, 1.6);
    oval(g, tan.blush, 4.6, -32.4, 2.2, 1.6);
    fill(g, eye, "M-4.8 -32.2Q-1.6 -31 1.4 -32.2Q1 -28.2 -1.8 -28.2Q-4.4 -28.2 -4.8 -32.2Z");
    eyes(g, [[-5, -36], [2.6, -36]], 1.4, open, eye);
    oval(g, tan.blush, -1.8, -34, 1.2, 1);
    at(g, 0, -41 + 7 * slips, -0.08 - 0.06 * slips, 1, () => {
      fill(g, felt, "M-12 0C-9.6 -9 -6 -18 0 -25C4 -29.4 11 -30 16 -24C11 -25 8.6 -22.4 9 -17C9.6 -11 11 -5 12.6 0Z");
      fill(g, orange, "M-11.4 -1.6L-9.8 -6.4Q0 -3.4 10.4 -6.4L12.2 -1.6Z");
      fill(g, felt, "M-20 .4C-12 -4 -10 -1.6 0 -1C10 -1.6 12 -4 20 .4C13 4.6 -13 4.6 -20 .4Z");
    });
  };
  const smallest = (g: Pen, open: number) => {
    shoes(g, green, green);
    line(g, green, 4.4, "M-9 -23Q-12 -20 -14 -18.6");
    oval(g, dark.skin, -15.4, -18.4, 2.2);
    for (const [x, rx, ry, colour] of [[-10.6, 6.4, 10, orangeDark], [10.6, 6.4, 10, orangeDark], [-5.6, 6.6, 11.4, orange], [5.6, 6.6, 11.4, orange], [0, 5.6, 12, ink(0.94, 0.9, [242, 160, 88])]] as const) oval(g, colour, x, -17, rx, ry);
    oval(g, dark.skin, 0, -35.6, 9.4, 9);
    oval(g, dark.blush, -6, -32.6, 2.2, 1.5);
    oval(g, dark.blush, 4.8, -32.6, 2.2, 1.5);
    eyes(g, [[-4.8, -36], [2.6, -36]], 1.5, open, eye);
    line(g, eye, 0.9, "M-3.8 -32Q-1.2 -29.4 1.6 -32");
    fill(g, green, "M-10 -36.6C-10.6 -46 -5 -48 -1.4 -48L-1.8 -53L2 -53.6L2 -48C6 -47.6 10.6 -45 10 -36.6L6.4 -40.4L3.4 -38L0 -41L-3.6 -38L-6.6 -40.4Z");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // By day it is as pale as the moon is by day.
          oval(g, hint(light ? [196, 192, 212] : [238, 226, 196], light ? 0.32 : 0.42), MOON_X, MOON_Y, 25);
          for (const [x, y, r] of [[-8, -7, 5], [5, 4, 6.4], [-10, 9, 3.4], [9, -11, 3]]) oval(g, hint(light ? [172, 168, 194] : [206, 194, 170], light ? 0.36 : 0.38), MOON_X + x, MOON_Y + y, r, r * 0.86);
          paint(g, pale, FURTHER);
          paint(g, near, NEARER);
          panes(g, [[-256, -8], [-182, -20], [-172, -8]]);
        }, REACHES);
        eve(g, [], [], [-120, 200, 26]);
        shine(g, DOOR + 22, -34, 58);
        at(g, DOOR, 0, 0, 1, () => house(g));
        if (burns) haze(g, DOOR + 60, 0, 84, 5, 0, `rgb(${light ? [255, 208, 124] : lamp})`, 0.6);
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        behind(g, () => {
          cloud(g, t);
          paint(g, pale, TALL.slice(0, 1));
          paint(g, near, TALL.slice(1));
          panes(g, [[156, -30], [198, -16]]);
          // Somebody over there comes home, and goes out again.
          g.globalAlpha = momentOf(t, [12], 30, 0.7);
          panes(g, [[168, -14]]);
          g.globalAlpha = 1;
        }, REACHES);
        const out = momentOf(t, COMES, LONG, 1.1);
        // First it steps to the door, then it holds out the bowl; and takes it back before it goes.
        const reaches = momentOf(t, COMES.map((when) => when + 0.7), LONG - 1.1, 0.4);
        const turn = Math.floor(((t - COMES[0] + PICTURE_LOOP) % PICTURE_LOOP) / 20);
        const flight = (t - COMES[turn] - THROWS) / 1.2;
        const [fromX, fromY] = [DOOR + 29, -39];
        at(g, DOOR, 0, 0, 1, () => {
          g.beginPath();
          g.rect(-1.8, -64, 60, 64);
          g.clip();
          at(g, 24 - 44 * (1 - out), 0, 0, 1, () => bowl(g, reaches));
        });
        const gets = CHILDREN[turn];
        if (flight > 0 && flight < 1) at(g, fromX + (gets.x + gets.bag[0] - fromX) * flight, fromY + (gets.bag[1] + 3 - fromY) * flight - 26 * 4 * flight * (1 - flight), flight * 9, 1, () => {
          fill(g, pick("#e5626a", "#ea6e74"), "M-5 -2L-1.8 0L-5 2ZM5 -2L1.8 0L5 2Z");
          oval(g, pick("#e5626a", "#ea6e74"), 0, 0, 2.5, 2.1);
        });
        CHILDREN.forEach((child, i) => {
          // From one foot to the other: nobody can stand still before a door like that.
          const rocks = Math.sin((t / 60) * TAU * 22 + i * 2.1) * 0.055;
          const hop = i === turn ? Math.sin(smooth((flight - 1) / 0.6) * Math.PI) * 5 : 0;
          const foot = rocks > 0 ? 5 : -5;
          at(g, child.x + foot, -hop, rocks, i === 2 ? 0.88 : 1, () => {
            g.translate(-foot, 0);
            const open = blinks(t, 9 + i * 3);
            if (child === GHOST) ghost(g, open);
            else if (child === WITCH) witch(g, momentOf(t, [15, 35, 55], 1.8, 0.4), open);
            else smallest(g, open);
            at(g, child.bag[0], child.bag[1] - 2.4 * out, -0.1 * out, 1, () => {
              if (child === GHOST) bag(g, 15, 5.6, orange);
              else if (child === WITCH) bag(g, 14, 5.4, paper);
              else bag(g, 18, 8, violet);
            });
          });
        });
      },
    },
  };
};
