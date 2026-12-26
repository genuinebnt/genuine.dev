import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { faces } from "./faces";
import { quietMeadow } from "./quietMeadow";

const TABLE = { y: -30, from: -60, to: 100 };
const [OVEN, BOOK, LAMB, GRANDFATHER] = [-90, -31, 23, 79];
/** The lamb is a little smaller than it was in the tin, and this is where its neck is, on which the head sits on a toothpick. */
const [SMALL, NECK] = [0.82, [16.6, -24.4]] as const;
/** Either half of his arm; and where his shoulders are, seen from between his feet: the one on the side of the lamb, whose arm does all the work, and the other one. */
const HALF_ARM = 17.6;
const SHOULDERS: readonly [Place, Place] = [[-10.6, -58.6], [10.6, -58.6]];
/** When the head leans over it also comes up its toothpick a little: no more of that is seen than a finger is wide. */
const slips = (tilt: number) => 8 * Math.abs(tilt);
/** Seconds of every twenty at which the sieve is tapped; at which the head slides off to its back, he sees it and puts it straight; and at which it slides off to the other side, and he does so again. */
const [TAPS, SLIDES, STRAIGHT, AGAIN, AND_AGAIN] = [[-4.4, 15.6], 2.4, 6.8, 9.2, 13.6] as const;
/** The middle of the sieve over the lamb's back, and how far to the right of it its handle is held. */
const [SIEVE, HANDLE] = [[LAMB - 5.8, -75], 25] as const;
/** When no sugar falls, the sieve lies on the table before him. It gets there behind the lamb, and there its handle points to him. */
const LIES = [LAMB + 36, TABLE.y - 4.4, 13] as const;
const [PUT_DOWN, TAKEN_UP] = [[2.1, 3.5], [14.5, 15.6]] as const;
const HAND = waypoints([[PUT_DOWN[0], SIEVE[0] + HANDLE, SIEVE[1]], [PUT_DOWN[1], LIES[0] + LIES[2], LIES[1]], [TAKEN_UP[0], LIES[0] + LIES[2], LIES[1]], [TAKEN_UP[1], SIEVE[0] + HANDLE, SIEVE[1]]]);
/** Between the two his hand goes in a curve, so far from its shoulder that the arm is stretched while its elbow changes sides. */
const CURVE = [-12, 15] as const;
const [GRAINS, FALLS, LONG] = [72, 1.2, 6.4] as const;

/** Wiki: grandmother's recipe, with a picture of how it should look, and grandmother's apron. This year grandfather bakes. The head has come off in the oven, and a toothpick has to hold it. */
export const lambCake: MakeOwnPage = (look) => {
  const { burns, lit, paints, shine, ink, pick, edge, dark } = quietMeadow(look);
  const { tan } = skins(look);
  const face = faces(look);
  const { pale, near, behind, smoke } = farAway(look, { day: [126, 116, 116], night: [172, 164, 172] });
  const [cloth, clothDark] = [ink(0.42, 0.44, paints.b), ink(0.56, 0.34, paints.b)];
  const [cake, cakeDark, cakeLight] = [ink(0.98, 0.82, [240, 194, 112]), ink(0.98, 0.68, [204, 144, 70]), ink(0.96, 0.86, [252, 226, 170])];
  const [ribbon, ribbonDark] = [ink(0.92, 0.8, [206, 70, 84]), ink(0.94, 0.66, [166, 44, 62])];
  const sugar = pick("#ffffff", "#f4f1ee");
  const falling = pick("#d5dcea", "#ffffff");
  const page = pick("#fbf1de", "#d9cdb8");
  const [shirt, sleeve] = [ink(0.8, 0.62, [112, 150, 122]), ink(0.82, 0.57, [100, 139, 112])];
  const [apron, apronDark, blossom] = [ink(0.7, 0.8, [244, 190, 198]), ink(0.86, 0.6, [214, 122, 140]), pick("#fffaf3", "#eadfd6")];
  const [white, whiteDark] = [pick("#e3e4ea", "#cfd0d8"), pick("#b9bbc8", "#9c9eac")];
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
    at(g, 11, -13, 0, 1, () => {
      g.scale(-1, 1);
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
  /** A curl of wool, as they are in the tin. */
  const curl = (x: number, y: number) => `M${x + 3} ${y + 0.6}a3 3 0 1 0 -3.4 2.6q2 -.2 1.8 -2t-2 -1.2`;
  /** Drawn with its head at the left, and turned round. */
  const lamb = (g: Pen, tilt: number) => {
    g.scale(-1, 1);
    fill(g, pick("#eef2f6", "#b9bdc9"), "M-34 -3.4H32L26 0H-28Z");
    line(g, edge, 0.5, "M-34 -3.4H32");
    // The tail, then all the wool of the body, up to the neck.
    oval(g, cakeDark, 26.4, -14.4, 5.2, 3.9, 0.5);
    oval(g, cake, 27, -15, 4.8, 3.5, 0.5);
    fill(g, cake, "M-22 -3.4V-22H-10L-4 -20H20L24 -3.4Z");
    for (const [x, y, r] of [[-19.4, -9, 5.4], [-21.4, -15, 5], [-20.4, -21, 4.6], [-16.6, -24.4, 5], [-11.6, -21.6, 4.8], [-6, -20.6, 5], [0.4, -22, 5.4], [7.4, -22.4, 5.6], [14.4, -21, 5.4], [20, -17, 5.4], [22.6, -11, 5], [21.6, -6.6, 4.6]]) oval(g, cake, x, y, r);
    line(g, cakeDark, 0.9, [[-18.6, -15], [-11.6, -16], [-14.6, -9.4], [-6.6, -9.6], [-0.4, -12.4], [7, -10.4], [13.6, -12.6], [19.4, -8.6]].map(([x, y]) => curl(x, y)).join(""));
    // Its legs are folded under it.
    for (const [x, long] of [[-13, 13], [15, 11]]) {
      fill(g, cakeDark, `M${x + 3.6} -3.4Q${x + 4} -8.4 ${x - long * 0.5} -7.6T${x - long} -3.4Z`);
      fill(g, cakeLight, `M${x + 3} -3.4Q${x + 3} -7.4 ${x - long * 0.5} -6.8T${x - long + 1} -3.4Z`);
    }
    // What has come down on it stays: all of its back is white.
    iced(g, "M-9.4 -21.6C-9 -27 -4.4 -26.6 -3.4 -26C-1 -29 4 -28.4 5 -27C8.4 -29.6 12.4 -28 13.4 -26C17.6 -27 20.6 -24 21 -22C25.4 -21.4 26.8 -16 25.4 -12.6Q23.6 -15.6 21.4 -13.4Q19.8 -17.8 16.4 -15.8Q14.4 -19 11 -16Q8.4 -18.6 5 -15.4Q2.6 -19.4 -.6 -16.8Q-3.4 -20 -5.6 -17.4Q-8 -18.4 -9.4 -21.6Z");
    // A toothpick is all that holds the head, and the ribbon is there so that nobody sees that.
    at(g, -NECK[0], NECK[1], -tilt, 1, () => {
      line(g, ink(0.9, 0.8, [232, 202, 150]), 1.4, "M0 3V-8");
      at(g, -0.4, -12.4 - slips(tilt), -0.05, 1, () => {
        for (const side of [-1, 1]) {
          oval(g, cakeDark, side * 10, 0.4, 5.2, 2.7, side * 0.62);
          oval(g, cakeLight, side * 9.8, 0.4, 3.2, 1.4, side * 0.62);
        }
        for (const [x, y] of [[-6.4, -4.6], [6.4, -4.6], [-7, 0], [7, 0]]) oval(g, cake, x, y, 3.4);
        oval(g, cakeLight, 0, 1, 7, 8.4);
        for (const [x, y] of [[-4.6, -7], [0, -8.6], [4.6, -7]]) oval(g, cake, x, y, 4);
        iced(g, "M-9 -6.4C-8.4 -12 -3.6 -12 -2.4 -12.4C1 -14 5 -12 5.6 -10.4C9 -10 9.4 -6.6 8.8 -5.4Q6.6 -7.4 4.6 -5.6Q2 -8 -.4 -6Q-3 -8 -5 -5.6Q-7 -7.4 -9 -6.4Z");
        for (const x of [-3.4, 3.4]) oval(g, dark, x, -0.4, 1.2, 1.5);
        fill(g, cakeDark, "M-1.7 3.4H1.7L0 5.2Z");
        line(g, dark, 0.7, "M0 5V6.2Q-1.6 7.8 -3 6.6M0 6.2Q1.6 7.8 3 6.6");
      });
    });
    at(g, -NECK[0], NECK[1], 0, 1, () => {
      line(g, ribbonDark, 4.6, "M-5 -1.6Q0 .8 5 -1.6");
      line(g, ribbon, 3.6, "M-5 -2Q0 .4 5 -2");
      fill(g, ribbon, "M-1 1.6L-5.4 10L-2.4 9L-1 11.4L1 3ZM.6 1.6L3.4 11L5 8.4L8 9L2.4 1.6Z");
      for (const side of [-1, 1]) {
        fill(g, ribbon, `M0 .6C${side * 3} -5 ${side * 9.6} -4.4 ${side * 9} 1C${side * 8.6} 5.6 ${side * 3} 4.6 0 .6Z`);
        line(g, ribbonDark, 0.8, `M${side * 2.4} .6Q${side * 5} -.8 ${side * 7} .4`);
      }
      oval(g, ribbonDark, 0, 0.8, 2.1, 2.3);
    });
  };
  /** The sieve, whose handle is held `handle` to the right of its middle. */
  const sieve = (g: Pen, x: number, y: number, handle: number) => at(g, x, y, 0, 0.76, () => {
    line(g, metal, 2, `M13 -2L${handle / 0.76 + 3} 0`);
    fill(g, metal, "M-15 -5H15V-.4H-15Z");
    fill(g, pick("#e3e7ee", "#8f95a4"), "M-14 -.4H14Q11.4 5.6 0 5.6T-14 -.4Z");
    line(g, metal, 0.5, "M-9.4 -.4Q-8 4.2 -6 5M-4 -.4V5.4M0 -.4V5.6M4 -.4V5.4M9.4 -.4Q8 4.2 6 5M-12.6 2H12.6");
    iced(g, "M-11 -5Q0 -9.8 11 -5Z");
  });
  /** An arm in its sleeve as far as the wrist, and its hand. */
  const arm = (g: Pen, from: Place, to: Place, bends: Place) => {
    const [x, y] = elbow(from, to, HALF_ARM, bends);
    const long = Math.hypot(to[0] - x, to[1] - y) || 1;
    const [alongX, alongY] = [(to[0] - x) / long, (to[1] - y) / long];
    oval(g, tan.skin, ...to, 3.7, 3.4);
    line(g, sleeve, 7.4, `M${from.join(" ")}L${x} ${y}`);
    line(g, sleeve, 6.8, `M${x} ${y}L${to[0] - alongX * 5.6} ${to[1] - alongY * 5.6}`);
    // Its cuff.
    line(g, shirt, 1.5, `M${to[0] - alongX * 3.4 - alongY * 2.9} ${to[1] - alongY * 3.4 + alongX * 2.9}l${alongY * 5.8} ${-alongX * 5.8}`);
  };
  /** Grandfather, 92 high, from the table up. `turn` is where he looks, from -1 to 1, and `back` how far he holds his head back while he bends. */
  const grandfather = (g: Pen, turn: number, back: number, { open, proud, brows, breath }: { open: number; proud: number; brows: number; breath: number }) => {
    const body = `M-13 -24C${-15 - breath * 0.4} -40 -14.6 -56 -8 -63Q0 -67 8 -63C14.6 -56 ${15 + breath * 0.4} -40 13 -24Z`;
    fill(g, shirt, body);
    line(g, tan.shade, 7, "M0 -62V-68");
    // Her apron: it has a frill, and small flowers.
    const bib = "M-9.4 -24Q-10.4 -40 -7.4 -53Q0 -50.4 7.8 -53Q10.8 -40 9.8 -24Z";
    line(g, apronDark, 1.8, "M-7 -52.6Q-7.6 -59 -5 -64.6M7.4 -52.6Q8 -59 5.4 -64.6");
    fill(g, apron, bib);
    line(g, apronDark, 1.3, "M-7.4 -53q1.8 -2.6 3.7 .8t3.8 .2t3.8 0t3.9 -1");
    for (const [x, y] of [[-4, -46], [4, -44.6], [0, -38], [-6, -36.6], [6.4, -36]]) {
      for (let i = 0; i < 5; i++) oval(g, blossom, x + 1.2 * Math.cos(i * 1.257), y + 1.2 * Math.sin(i * 1.257), 0.9);
      oval(g, apronDark, x, y, 0.7);
    }
    at(g, back + 1.4, -79 - 0.6 * proud, 0.05 * turn + 0.05 * proud, 1, () => {
      const [angle, R] = [turn * 1.25, 12];
      // No hair is left on the top, and round the ears there is a white wreath of it. What lies behind the head is drawn first.
      const wreath = (isBefore: boolean) => {
        for (const side of [-1, 1]) for (const [place, y, r] of [[1.5, -2.6, 2.4], [1.75, -4, 2.8], [2.05, -2.4, 3.2], [2.2, 1.6, 3.2], [2.35, 0.6, 3.4], [2.1, 3.6, 3], [2.6, 4.4, 3], [1.8, 5.4, 2.2]]) {
          const near = Math.cos(side * place + angle);
          const size = isBefore ? smooth(near / 0.25) : 1;
          if (size > 0) oval(g, white, 12.4 * Math.sin(side * place + angle), y, r * size);
        }
      };
      wreath(false);
      face(g, { ...tan, hair: tan.skin }, R, turn, { open, smile: 1.4 + 0.2 * proud });
      wreath(true);
      const x = 3.6 * Math.sin(angle);
      const wide = 10.56 - 1.44 * Math.abs(Math.sin(angle));
      const across = (place: number) => x + wide * 0.94 * Math.sin(place + angle);
      // Bushy brows, as white as the rest.
      for (const side of [-1, 1]) {
        const near = Math.cos(side * 0.46 + angle);
        const eye = Math.max(x - wide * 0.7, across(side * 0.46));
        line(g, white, 1.1 + 1.1 * near, `M${eye - 2.3 * near} ${-3.4 - 1.2 * brows + 0.5 * side}Q${eye} ${-5 - 1.4 * brows} ${eye + 2.3 * near} ${-3.4 - 1.2 * brows - 0.5 * side}`);
      }
      // A moustache like a brush, under the nose and over the mouth; its ends go up when he is proud. Its half on the far cheek is shorter.
      const nose = x + (wide + 3.4 * Math.abs(Math.sin(angle))) * Math.sin(angle);
      const [left, right] = [Math.min(nose - 2.4, across(-0.86)), across(0.86)];
      const ends = 6.4 - 2.4 * proud;
      const brush = `M${nose} 5.4C${nose + (left - nose) * 0.4} 4.4 ${nose + (left - nose) * 0.8} 5.4 ${left} ${ends}C${nose + (left - nose) * 0.9} 10.4 ${nose + (left - nose) * 0.3} 10.6 ${nose} 8.6C${nose + (right - nose) * 0.3} 10.6 ${nose + (right - nose) * 0.9} 10.4 ${right} ${ends}C${nose + (right - nose) * 0.8} 5.4 ${nose + (right - nose) * 0.4} 4.4 ${nose} 5.4Z`;
      fill(g, white, brush);
      line(g, whiteDark, 0.5, `M${nose} 6.4V8.4`);
      oval(g, tan.shade, nose, 4, 1.9, 1.6);
    });
  };
  const table = (g: Pen) => {
    const { y, from, to } = TABLE;
    let hem = `M${from} ${y}H${to}V-3`;
    for (let i = 0; i < 12; i++) hem += `q${(from - to) / 24} 4.6 ${(from - to) / 12} 0`;
    fill(g, cloth, `${hem}Z`);
    line(g, clothDark, 0.9, `M${from} ${y + 1}H${to}M-42 -5Q-40 -14 -41 -21M7 -5Q9 -13 8 -20M76 -5Q74 -14 75 -21`);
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
        const tilt = 0.42 * slid(AGAIN, AND_AGAIN) - 0.42 * slid(SLIDES, STRAIGHT) + 0.016 * often(26) + 0.03 * momentOf(t, [STRAIGHT + 0.6, AND_AGAIN + 0.6], 0.5, 0.2) * often(150);
        // He sees it a moment before his hand goes there.
        const sees = momentOf(t, [STRAIGHT - 1.9, AND_AGAIN - 1.9], 2.8, 0.3);
        const there = momentOf(t, [STRAIGHT - 1.3, AND_AGAIN - 1.3], 1.4, 0.8);
        const proud = momentOf(t, [STRAIGHT + 2, AND_AGAIN + 1.6], 2.2, 0.5) + momentOf(t, [-1.4, 18.6], 2.6, 0.5);
        const us = momentOf(t, [STRAIGHT + 1.9], 2.9, 0.5);
        const lean = -0.02 - 0.06 * there;
        const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
        /** He bends at the edge of the table, and his shoulders go along. */
        const turned = ([x, y]: Place): Place => [GRANDFATHER + x * cos - (y - TABLE.y) * sin, TABLE.y + x * sin + (y - TABLE.y) * cos];
        const [high, low] = SHOULDERS.map(turned);
        const [straightX, straightY] = HAND(t);
        /** How far the sieve is up, from where it lies. */
        const up = (LIES[1] - straightY) / (LIES[1] - SIEVE[1]);
        const midway = (share: number) => 4 * share * (1 - share);
        const [handX, handY] = [straightX + CURVE[0] * midway(up), straightY + CURVE[1] * midway(up)];
        const taps = momentOf(t, TAPS, LONG, 0.4) * often(140) * 1.3;
        const handle = LIES[2] + (HANDLE - LIES[2]) * up;
        /** The arm next to the lamb: it has the sieve, and when that lies there it puts the head straight. The other hand rests on the table. */
        const [neckX, neckY] = [LAMB + SMALL * NECK[0], TABLE.y + SMALL * NECK[1]];
        const cheekUp = 11.4 + slips(tilt);
        const cheek: Place = [neckX + SMALL * (11 * Math.cos(tilt) + cheekUp * Math.sin(tilt)), neckY + SMALL * (11 * Math.sin(tilt) - cheekUp * Math.cos(tilt))];
        const works = () => {
          sieve(g, handX - handle + taps, handY, handle);
          arm(g, high, [handX + taps + (cheek[0] - handX) * there + 0.6 * CURVE[0] * midway(there), handY + (cheek[1] - handY) * there + 0.6 * CURVE[1] * midway(there)], [-0.9, 1]);
        };
        at(g, GRANDFATHER, TABLE.y, lean, 1, () => at(g, 0, -TABLE.y, 0, 1, () => grandfather(g, 0.6 * us - 0.62, 3.4 * there, { open: Math.min(blinks(t, 3.4), 1 - proud * (1 - us)), proud, brows: 1.3 * sees, breath: often(17) })));
        at(g, BOOK, TABLE.y, 0, 0.88, () => book(g));
        // He stands behind the lamb, and so does his arm with the sieve; only the hand at its cheek is before it.
        if (!there) works();
        at(g, LAMB, TABLE.y, 0, SMALL, () => lamb(g, tilt));
        if (there) works();
        const q = seeded(19);
        for (let i = 0; i < GRAINS; i++) {
          const [gx, late, big] = [SIEVE[0] - 9 + q() * 17, q() * FALLS, 0.35 + q() * 0.3];
          const age = (seconds + late) % FALLS;
          const left = (t - age + 20) % 20;
          if (!TAPS.some((from) => left > from && left < from + LONG)) continue;
          const y = SIEVE[1] + 6 + age * 16;
          if (y < TABLE.y - 21 + 0.03 * (gx - LAMB) ** 2) oval(g, falling, gx + 0.5 * Math.sin(age * 4 + i), y, big);
        }
        arm(g, low, [GRANDFATHER + 9, TABLE.y - 2.6], [0.3, 1]);
        table(g);
      },
    },
  };
};
