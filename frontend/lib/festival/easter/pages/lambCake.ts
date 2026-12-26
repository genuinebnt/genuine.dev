import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { momentOf } from "../../small";
import { quietMeadow } from "./quietMeadow";

type Place = readonly [x: number, y: number];
const TABLE = { y: -23, from: -54, to: 114 };
const [OVEN, BOOK, LAMB] = [-86, -23, 42];
/** The neck of the lamb, on which its head sits on a toothpick, and the middle of the sieve. */
const [NECK, SIEVE] = [[LAMB - 16.6, TABLE.y - 22], LAMB + 15] as const;
/** Seconds of every twenty at which the sieve is tapped; at which the head slides off to its back, a hand puts it straight, it slides to the other side, and is put straight again. */
const [TAPS, SLIDES, STRAIGHT, AGAIN, AND_AGAIN] = [[-4.2, 15.8], 2.4, 7, 9.4, 13.9] as const;
const [GRAINS, FALLS, LONG] = [80, 1.3, 5.8] as const;

/** Wiki: grandmother's recipe, with a picture of how it should look. The head has come off in the oven, and a toothpick has to hold it. */
export const lambCake: MakeOwnPage = (look) => {
  const { burns, lit, paints, shine, ink, pick, edge, dark } = quietMeadow(look);
  const { tan } = skins(look);
  const { pale, near, behind, smoke } = farAway(look, { day: [126, 116, 116], night: [172, 164, 172] });
  const [cloth, clothDark] = [ink(0.42, 0.44, paints.b), ink(0.56, 0.34, paints.b)];
  const [cake, cakeDark, cakeLight] = [ink(0.98, 0.8, [214, 138, 62]), ink(0.98, 0.68, [168, 94, 40]), ink(0.96, 0.84, [238, 184, 116])];
  const sugar = pick("#ffffff", "#f4f1ee");
  const falling = pick("#d5dcea", "#ffffff");
  const page = pick("#fbf1de", "#d9cdb8");
  const [sleeve, cuff] = [ink(0.88, 0.74, paints.o), ink(0.92, 0.62, paints.o.map((v) => v * 0.86))];
  const apron = pick("#fbf7ef", "#d8d0c6");
  const metal = ink(0.7, 0.66, [150, 156, 170]);
  const [enamel, enamelDark] = [pick("#ebeeeb", "#2b2f30"), pick("#d6dbd6", "#3d4343")];

  /** The kitchen: a shelf with jars, and a whisk on its hook. */
  const kitchen = (g: Pen) => {
    fill(g, near, "M-300 -58H-134V-54.6H-300Z");
    for (const [x, w, h] of [[-282, 14, 18], [-262, 12, 24], [-244, 16, 14], [-206, 13, 22], [-188, 16, 16], [-166, 11, 25]]) {
      fill(g, pale, `M${x} -58V${-58 - h}h${w}V-58Z`);
      fill(g, near, `M${x - 1} ${-58 - h}h${w + 2}v-3.6h${-w - 2}Z`);
    }
    line(g, near, 1.6, "M-146 -54V-46M-146 -46C-154 -40 -152 -28 -146 -27C-140 -28 -138 -40 -146 -46V-27");
  };
  /** The stove, and what the lamb came out of an hour ago. */
  const stove = (g: Pen) => {
    fill(g, enamel, "M-23 -1V-43H23V-1Z");
    fill(g, enamelDark, "M-26 -43H26V-47H-26ZM-21 1V-3H-15V1ZM15 1V-3H21V1Z");
    for (const x of [-15, -5, 5, 15]) oval(g, enamelDark, x, -38.6, 1.9);
    line(g, enamelDark, 1.6, "M-15 -31.6H15");
    fill(g, lit("#ecd3aa", "#f4b45c"), "M-16 -27H16V-8H-16Z");
    if (burns) fill(g, "#ffd68c", "M-13 -24.6H13V-14H-13Z");
    line(g, enamelDark, 1, "M-16 -15.4H16M-16 -27H16V-8H-16Z");
    fill(g, enamelDark, "M-15 -47V-57H9V-47ZM9 -55.4H21V-53H9Z");
    line(g, enamelDark, 1.6, "M-17 -57H11");
  };

  const book = (g: Pen) => {
    fill(g, ink(0.86, 0.6, [170, 92, 84]), "M-27 0L-24.6 -37H24.6L27 0Z");
    fill(g, page, "M0 -1Q-11 -4.6 -24.4 -2L-22.4 -36Q-10 -38.6 0 -34.6Q10 -38.6 22.4 -36L24.4 -2Q11 -4.6 0 -1Z");
    line(g, edge, 0.6, "M0 -34.6V-1");
    line(g, ink(0.6, 0.4, [120, 96, 84]), 0.9, "M-19 -30Q-12 -31.6 -5 -30M-19.4 -25.4Q-12 -27 -4 -25.6M-19.6 -21Q-13 -22.4 -7 -21.4M-20 -16.6Q-12 -18 -4 -16.8M-20.4 -12.2Q-14 -13.4 -9 -12.6");
    // That is how it should look.
    at(g, 12.6, -13, 0, 1, () => {
      line(g, ink(0.7, 0.5, paints.g), 0.9, "M-8 2.6H9");
      for (const [x, y, r] of [[-1, -2.6, 3.4], [3, -3.4, 3.6], [6, -1.4, 3], [1, 0, 3]]) oval(g, cakeLight, x, y, r);
      oval(g, cakeDark, -4.4, -8, 3, 3.4);
      oval(g, cakeLight, -4.4, -11, 2.4, 1.8);
      for (const x of [-7.6, -1.2]) oval(g, cakeDark, x, -9, 1.6, 0.9);
    });
    // Somebody had flour on their hand.
    for (const [x, y, rx, ry, turn] of [[12, -29, 3.2, 2.8, 0], [8.8, -31.6, 0.9, 1.9, -0.6], [11, -33, 0.9, 2, -0.2], [13.4, -33, 0.9, 2, 0.2], [15.6, -31, 0.9, 1.8, 0.7]]) oval(g, sugar, x, y, rx, ry, turn);
  };
  const iced = (g: Pen, where: string) => {
    fill(g, sugar, where);
    line(g, edge, 0.5, where);
  };
  const lamb = (g: Pen, tilt: number) => {
    fill(g, pick("#eef2f6", "#b9bdc9"), "M-32 -3.4H30L24 0H-26Z");
    line(g, edge, 0.5, "M-32 -3.4H30");
    for (const [x, y, r] of [[-15, -12, 9], [-6, -15, 10], [6, -16, 10.4], [16, -12, 9.4], [0, -9, 9], [12, -8, 8], [-10, -8, 8]]) oval(g, cake, x, y, r);
    line(g, cakeDark, 0.9, "M-6 -12q3 -4 6 0t6 0M4 -18q2.6 -3.4 5.6 0M10 -7q2.6 -3 5.4 0M-8 -6q2.4 -3 5 0");
    for (const x of [-15, -5]) fill(g, cakeDark, `M${x - 6} -3.4Q${x - 7} -8 ${x} -8T${x + 6} -3.4Z`);
    iced(g, "M-9 -22C-6 -27 2 -25.4 4 -26.4C12 -28 17 -22 19 -21C25 -19 25.6 -13 24.4 -11Q22 -14 20 -12.4Q18 -17 14.6 -15.6Q12 -20 8 -18.4Q4 -22 .4 -19Q-3 -22 -5 -18.4Z");
    // The neck, a toothpick, and then the head.
    oval(g, cakeDark, -16.4, -21, 5, 2.8, -0.3);
    at(g, NECK[0] - LAMB, NECK[1] - TABLE.y, tilt, 1, () => {
      line(g, ink(0.9, 0.8, [232, 202, 150]), 1.3, "M0 3V-8");
      at(g, -0.6, -13.4, -0.05, 1, () => {
        for (const side of [-1, 1]) oval(g, cakeDark, side * 9, -1.6, 4.6, 2.4, side * 0.5);
        oval(g, cake, 0, 0, 7.4, 8.6);
        oval(g, cakeLight, 0, 3.4, 4.6, 4);
        for (const [x, y] of [[-5, -6.4], [0, -8.4], [5, -6.4]]) oval(g, cake, x, y, 4);
        iced(g, "M-9 -6.4C-8.4 -12 -3.6 -12 -2.4 -12.4C1 -14 5 -12 5.6 -10.4C9 -10 9.4 -6.6 8.8 -5.4Q6.6 -7.4 4.6 -5.6Q2 -8 -.4 -6Q-3 -8 -5 -5.6Q-7 -7.4 -9 -6.4Z");
        for (const x of [-3.4, 3.4]) oval(g, dark, x, -0.6, 1.2, 1.4);
        line(g, dark, 0.8, "M-1.2 3L0 4L1.2 3M0 4V5.2Q-1.6 6.8 -3 5.6M0 5.2Q1.6 6.8 3 5.6");
      });
    });
  };
  /** An arm of whoever bakes, who stands beyond the edge of the picture: a sleeve down to the elbow, rolled up below it, and then the forearm to the hand. */
  const arm = (g: Pen, own: string, [fromX, fromY]: Place, [elbowX, elbowY]: Place, [x, y]: Place) => {
    const [midX, midY] = [elbowX + (x - elbowX) * 0.24, elbowY + (y - elbowY) * 0.24];
    const [beforeX, beforeY] = [elbowX + (fromX - elbowX) * 0.24, elbowY + (fromY - elbowY) * 0.24];
    line(g, tan.skin, 7.4, `M${midX} ${midY}L${x} ${y}`);
    line(g, own, 14, `M${fromX} ${fromY}L${beforeX} ${beforeY}Q${elbowX} ${elbowY} ${midX} ${midY}`);
    const [long, dx, dy] = [Math.hypot(x - midX, y - midY), x - midX, y - midY];
    line(g, apron, 4, `M${midX - (dy / long) * 5.6} ${midY + (dx / long) * 5.6}L${midX + (dy / long) * 5.6} ${midY - (dx / long) * 5.6}`);
  };
  const sieving = (g: Pen, tap: number, leans: number) => {
    const x = SIEVE + tap;
    const hand: Place = [x + 32, -66];
    arm(g, cuff, [262, -92], [146 - 4 * leans, -47], hand);
    line(g, metal, 1.8, `M${x + 13} -69.6L${x + 34} -65.6`);
    at(g, x, 0, 0, 1, () => {
      fill(g, metal, "M-15 -74.6H15V-70H-15Z");
      fill(g, pick("#e3e7ee", "#8f95a4"), "M-14 -70H14Q11.4 -64 0 -64T-14 -70Z");
      line(g, metal, 0.5, "M-9.4 -70Q-8 -65.4 -6 -64.6M-4 -70V-64.2M0 -70V-64M4 -70V-64.2M9.4 -70Q8 -65.4 6 -64.6M-12.6 -67.6H12.6");
      iced(g, "M-11 -74.6Q0 -79.4 11 -74.6Z");
    });
    oval(g, tan.skin, hand[0], hand[1], 4.8, 4.2);
    line(g, tan.blush, 0.5, `M${hand[0] - 2.6} ${hand[1] - 1}l2 .3M${hand[0] - 2.8} ${hand[1] + 0.8}l2 .3`);
  };
  /** The other hand lies on the table. When it is needed it takes the head by its wool, wherever that has slid to; `there` is how far it has come. */
  const helping = (g: Pen, there: number, tilt: number) => {
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    const [x, y] = [NECK[0] + 5.4 * cos + 23 * sin, NECK[1] + 5.4 * sin - 23 * cos];
    const away = 1 - there;
    // It goes up from the table first, and comes down on the head from above the back of the lamb.
    const [handX, handY] = [x + (TABLE.to - 14 - x) * away, y + (TABLE.y - 3.6 - y) * away - 10 * Math.sin(Math.PI * there)];
    arm(g, sleeve, [266 - 26 * there, -62 - 6 * there], [172 - 46 * there, -33 - 9 * there], [handX, handY]);
    oval(g, tan.skin, handX, handY, 5, 4.2, 0.3 * there);
    line(g, tan.skin, 2.4, `M${handX - 1} ${handY - 1.6}L${handX - 5} ${handY - 2.6}M${handX - 1} ${handY + 0.6}L${handX - 5.2} ${handY + 0.2}M${handX} ${handY + 2}L${handX - 4} ${handY + 2.8}`);
  };
  const table = (g: Pen) => {
    const { y, from, to } = TABLE;
    let hem = `M${from} ${y}H${to}V-3`;
    for (let i = 0; i < 12; i++) hem += `q${(from - to) / 24} 4.6 ${(from - to) / 12} 0`;
    fill(g, cloth, `${hem}Z`);
    line(g, clothDark, 0.9, `M${from} ${y + 1}H${to}M-36 -5Q-34 -12 -35 -17M12 -5Q14 -11 13 -16M88 -5Q86 -12 87 -17`);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => kitchen(g), [-330, 290]);
        shine(g, OVEN, -17, 66);
        at(g, OVEN, 0, 0, 1, () => stove(g));
      },
      moves: (g, seconds) => {
        behind(g, () => smoke(g, OVEN - 4, -58, seconds, 32));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        const slid = (from: number, straight: number) => smooth((t - from) / 2) * (1 - smooth((t - straight) / 0.6));
        // First it lies down on its own back, and after that it hangs over to the other side.
        const tilt = 0.56 * slid(SLIDES, STRAIGHT) - 0.46 * slid(AGAIN, AND_AGAIN) + 0.016 * often(26) + 0.03 * momentOf(t, [STRAIGHT + 0.6, AND_AGAIN + 0.6], 0.5, 0.2) * often(150);
        const there = momentOf(t, [STRAIGHT - 1.2, AND_AGAIN - 1.2], 1.9, 0.7);
        sieving(g, momentOf(t, TAPS, LONG, 0.4) * often(140) * 1.3, there);
        at(g, BOOK, TABLE.y, 0, 1, () => book(g));
        at(g, LAMB, TABLE.y, 0, 1, () => lamb(g, tilt));
        table(g);
        helping(g, there, tilt);
        const q = seeded(19);
        for (let i = 0; i < GRAINS; i++) {
          const [x, late, big] = [SIEVE - 11 + q() * 22, q() * FALLS, 0.35 + q() * 0.3];
          const age = (seconds + late) % FALLS;
          const left = (t - age + 20) % 20;
          if (!TAPS.some((from) => left > from && left < from + LONG)) continue;
          const y = -63 + age * 20;
          if (y < -45 + 0.02 * (x - LAMB) ** 2) oval(g, falling, x + 0.6 * Math.sin(age * 4 + i), y, big);
        }
      },
    },
  };
};
