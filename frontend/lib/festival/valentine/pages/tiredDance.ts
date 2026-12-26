import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

const [COUPLE, RADIO, DUCK] = [2, 49, -27];
/** Seconds of every twenty at which a foot is on the duck, and until when nobody dares to move. */
const [SQUEAKS, HOLDS] = [4, 6.8];
/** How often they have swayed at a second of the twenty. They are in the middle of a step when it begins, and it is three times in all. */
const swayed = (since: number) => (since < HOLDS ? -0.417 + (Math.min(since, SQUEAKS) / SQUEAKS) * 0.667 : 0.25 + ((since - HOLDS) / (20 - HOLDS)) * 2.333);
/** Between these seconds is the one step to the left that goes as far as the duck. */
const LONG_STEP = [2.5, 8.2];
/** The window, and out there the town. */
const PANE = { x: -118, y: -86, wide: 58, high: 52 };
/** Seconds of the minute in which an aeroplane goes by out there. */
const FLIES = [28, 48];

/** Status: all is well. The baby sleeps at last, the radio plays, and they dance in their socks, tired as they are. */
export const tiredDance: MakeOwnPage = (look) => {
  const kit = quietPark(look);
  const { ground, shine, glass, ink, pick, edge, wood, woodDark } = kit;
  const { skinOf, hairOf, warmEdge, face } = faces(look, kit);
  const { pale, near, lit, hint, dusk, behind } = smallTown(look);
  const [his, hers, small] = [skinOf("fair"), skinOf("tan"), skinOf("light")];
  const [hisHair, herHair] = [hairOf([140, 92, 62]), hairOf([52, 44, 52])];
  const [shirt, shirtDark] = [ink(0.86, 0.62, [120, 152, 184]), ink(0.9, 0.52, [88, 120, 156])];
  const [check, checkDark] = [ink(0.72, 0.46, [112, 122, 150]), ink(0.76, 0.4, [92, 100, 130])];
  const [cardigan, cardiganDark] = [ink(0.94, 0.74, [230, 86, 66]), ink(0.94, 0.62, [190, 58, 46])];
  const [romper, white] = [ink(0.88, 0.74, [244, 214, 140]), pick("#ffffff", "#dcd6d8")];
  const sock = ink(0.86, 0.6, [150, 176, 132]);
  const [duck, beak] = [ink(0.96, 0.8, [252, 204, 56]), ink(0.94, 0.72, [236, 140, 74])];

  /** A foot in a sock, and the leg down to it. */
  const leg = (g: Pen, trousers: string, sock: string, hip: number, foot: number, lifted: number, wide: number) => {
    line(g, trousers, wide, `M${hip} -20L${foot} ${-5 - lifted}`);
    oval(g, sock, foot + Math.sign(foot - hip || 1) * 0.8, -1.8 - lifted, 4.6, 2.3);
  };
  /** The baby, asleep over a shoulder at 0, 0. */
  const baby = (g: Pen, breathes: number, starts: number, sucks: number) => {
    for (const x of [-2.6, 3]) line(g, romper, 4.2, `M${x} 8L${x - 1} 15`);
    fill(g, romper, `M-7 0C${-9 - breathes} 5 -7 12 0 12.4C7 12 ${8 + breathes} 5 6 0Z`);
    line(g, romper, 3.4, `M-5.4 1.4Q-9.6 4 ${-9 - 2.4 * starts} ${8 - 4 * starts}`);
    oval(g, small.skin, -9 - 2.4 * starts, 9 - 4.6 * starts, 1.5);
    oval(g, small.skin, 0, -4.2, 6.4, 6);
    line(g, hisHair, 0.8, "M-1.6 -10Q-3.4 -12.4 -5 -10.8M-2.6 -9.4Q-5 -10.4 -5.8 -8.4");
    for (const x of [-4, 0.6]) line(g, pick("#2c2a38", "#15131a"), 0.7, `M${x - 1.2} -4.2q1.2 1.1 2.4 0`);
    oval(g, "rgba(224,110,110,.4)", 2.8, -2, 1.5, 1.1);
    // A dummy, that goes in and out.
    oval(g, ink(0.86, 0.7, [120, 168, 176]), -2 + 0.3 * sucks, -1.2, 2.3 - 0.2 * sucks, 1.8);
    oval(g, white, -2 + 0.3 * sucks, -1.2, 0.8);
  };
  const father = (g: Pen, tired: number, startled: number) => {
    fill(g, shirt, "M-9.4 -18C-11 -28 -12 -37 -7 -40.6Q0 -43 7 -40.6C12 -37 11 -28 9.4 -18Q0 -15.6 -9.4 -18Z");
    line(g, his.shade, 6, "M0 -40V-46");
    const turn = -0.42 + 0.3 * startled;
    at(g, 0.2, -53.2 - 0.6 * startled, -0.16 + 0.14 * startled, 1, () => {
      for (const [x, y, turn] of [[-6, -7, -0.7], [-2, -9, -0.2], [2.4, -9, 0.3], [5.8, -7.4, 0.8]] as const) at(g, x, y, turn, 1, () => fill(g, hisHair, "M-3 3Q-1 -3 .6 -4.6Q2.4 -1 3 3Z"));
      oval(g, hisHair, 0, -2, 9, 8.6);
      face(g, his, hisHair, { turn, down: 1 - startled, open: tired, lift: 1.6 * startled, smile: 1 - 1.4 * startled });
      fill(g, hisHair, "M-8.6 -2.6C-8 -7.6 -3 -8.6 0 -7.4C3 -8.8 7.6 -7.4 8.6 -2.4C9.4 -8 5.6 -10.6 0 -10.4C-5.6 -10.6 -9.6 -8 -8.6 -2.6Z");
      // What one gets from getting up at night.
      for (const a of [-0.42, 0.42]) line(g, "rgba(150,112,130,.42)", 0.6, `M${8.7 * Math.sin(a + turn * 0.8) - 1.1} ${2.2 - startled * 0.8}q1.1 .7 2.2 0`);
      warmEdge(g, 1, 9.4, 9.6, -1.4);
    });
  };
  const mother = (g: Pen, open: number, startled: number) => {
    line(g, cardiganDark, 5, "M20.6 -30Q24.6 -24 21 -17");
    fill(g, cardigan, "M7.4 -13C7 -24 5.6 -32 10 -34.4Q15 -36.6 20 -33.6C25 -30 24 -20 24.4 -13Q16 -10.6 7.4 -13Z");
    // His arm: from his shoulder behind her head, and over her far shoulder down to where his hand lies.
    for (const [colour, wide] of [[shirtDark, 6.4], [shirt, 5.2]] as const) line(g, colour, wide, "M7.6 -37Q17 -41.6 24.6 -36.8Q27 -34.6 25.6 -29.4");
    oval(g, his.skin, 23.8, -26.8, 2.6, 2.4, 0.7);
    for (const dy of [-1.5, 0, 1.5]) line(g, his.skin, 1.4, `M${23.2 + dy * 0.3} ${-26.6 + dy}l-3.2 ${1.4 + dy * 0.3}`);
    at(g, 13, -41.4 - 0.5 * startled, -0.3 + 0.12 * startled, 1, () => {
      oval(g, herHair, 6.4, -9.6, 4.6, 4.2);
      for (const d of [-0.5, 0.2, 0.9]) line(g, herHair, 0.8, `M7 -11q${3 + d} ${-3 + d * 2} ${4 + d} ${-1.4 + d * 3}`);
      oval(g, herHair, 0.8, -1.2, 9.4, 9.2);
      face(g, hers, herHair, { turn: -0.4, open, lift: 1.4 * startled, smile: 1 - 1.2 * startled });
      fill(g, herHair, "M-8.8 -1.6C-9 -8.6 -4 -10.6 0 -10.4C6 -10.4 10 -6 9.6 1.6C8.6 -2.6 5 -6.4 1 -7.4C-2 -4.4 -6 -2.6 -8.8 -1.6Z");
      warmEdge(g, 1, 10, 9.8, -1.2);
    });
  };
  /** The duck that squeaks. `flat` is how much of a foot is on it. */
  const toy = (g: Pen, flat: number) => {
    g.scale(1 + 0.16 * flat, 1 - 0.34 * flat);
    fill(g, duck, "M-7.4 -5.4C-5.6 -4.4 -4 -5 -2 -6H4C7.6 -5 7 0 3 0H-4C-7.6 0 -8.6 -3 -7.4 -5.4Z");
    oval(g, duck, 2.6, -8.6, 3.9, 3.7);
    fill(g, beak, "M5.8 -9.6L9.6 -8.4L5.8 -7.2Z");
    oval(g, pick("#4a4048", "#2a242a"), 3.6, -9.4, 0.7);
  };
  /** An old radio on a stool; the light behind its scale is the one light. */
  const radio = (g: Pen, hums: number) => {
    line(g, woodDark, 2, "M-6 -17L-8.6 1M6 -17L8.6 1M-7.4 -7H7.4");
    fill(g, wood, "M-10.4 -19H10.4V-16.4H-10.4Z");
    at(g, 0, -19, 0, 1, () => {
      g.scale(1 - 0.012 * hums, 1 + 0.02 * hums);
      line(g, pick("#9aa0aa", "#7d838e"), 0.8, "M9.6 -15L17 -30");
      fill(g, ink(0.86, 0.6, [122, 160, 156]), "M-13 -13Q-13 -16 -10 -16H10Q13 -16 13 -13V0H-13Z");
      fill(g, glass("#fff1cf", "#ffdc98"), "M-1 -13.4H10.6V-8H-1Z");
      line(g, ink(0.8, 0.6, [190, 80, 70]), 0.8, "M6 -13V-8.4");
      oval(g, pick("#e9efe9", "#a9b3ae"), -6.6, -8.4, 4.6);
      for (const y of [-10.4, -8.4, -6.4]) line(g, ink(0.6, 0.5, [96, 128, 124]), 0.7, `M-9.6 ${y}h6`);
      for (const x of [2, 7.4]) oval(g, white, x, -4.6, 1.6);
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          const { x, y, wide, high } = PANE;
          fill(g, pale, `M${x} ${y}h${wide}v${high}h${-wide}Z`);
          dusk(g, `M${x} ${y}h${wide}v${high}h${-wide}Z`, [y, y + high]);
          // The roofs of the town, and who is still awake there.
          fill(g, near, `M${x} ${y + high}v-15h9v-8h10v5l6 -7l6 7v4h6v-20l4.6 -7l4.6 7v18h5v-6h7.8v22Z`);
          for (const [dx, dy] of [[4, 41], [12, 33], [27, 39], [41, 30], [53, 42]] as const) fill(g, lit, `M${x + dx} ${y + dy}h2.8v3.8h-2.8Z`);
          line(g, near, 2.4, `M${x} ${y}h${wide}v${high}h${-wide}ZM${x + wide / 2} ${y}v${high}`);
          line(g, near, 3.4, `M${x - 4} ${y + high + 2}h${wide + 8}`);
        });
        ground(g);
        shine(g, RADIO + 4.6, -29.6, 46, 1.3);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        // A red light goes by between the stars.
        const flown = (t - FLIES[0]) / (FLIES[1] - FLIES[0]);
        if (flown > 0 && flown < 1) oval(g, hint([232, 72, 72], 0.3 + 0.4 * (0.5 + 0.5 * often(60))), PANE.x + 4 + (PANE.wide - 8) * flown, PANE.y + 11 - 5 * flown, 1.1);
        const side = Math.sin(swayed(since) * TAU);
        const startled = smooth((since - SQUEAKS - 0.1) / 0.2) * (1 - smooth((since - HOLDS + 0.5) / 0.8));
        const [left, right] = [Math.max(0, side), Math.max(0, -side)];
        const isLong = since > LONG_STEP[0] && since < LONG_STEP[1] ? 1 : 0;
        at(g, RADIO, 0, 0, 1, () => radio(g, often(96)));
        at(g, DUCK, 0.6, 0, 1, () => toy(g, smooth((left - 0.8) / 0.2) * isLong));
        at(g, COUPLE, 0, 0, 1, () => {
          const [hips, foot] = [-1.6 * side, 1 - 2 * Math.abs(0.5 - left)];
          leg(g, checkDark, ink(0.86, 0.6, [128, 168, 176]), 4 + hips, 5 + 2 * right, 0, 6.4);
          leg(g, check, ink(0.88, 0.62, [230, 160, 90]), -4 + hips, -6 - (6 + 6 * isLong) * left, 3.4 * foot + 1.6 * startled * left, 6.4);
          leg(g, ink(0.7, 0.44, [120, 112, 128]), sock, 12 + hips, 13 - 4 * left, 0, 5);
          leg(g, ink(0.74, 0.48, [136, 128, 144]), sock, 19 + hips, 21 + 6 * right, 4.6 * (1 - 2 * Math.abs(0.5 - right)), 5);
          at(g, hips, 0, -0.085 * side, 1, () => {
            father(g, Math.max(momentOf(since, [11], 3, 0.5), 1.15 * startled), startled);
            mother(g, 1.05 * startled, startled);
            // A cloth over the shoulder, one never knows.
            fill(g, pick("#f3eee8", "#e2dcdc"), "M-12.6 -30C-13.4 -37 -11 -41 -6 -41.6L-1.6 -40.6L-3 -28.6Z");
            line(g, edge, 0.5, "M-12.6 -30C-13.4 -37 -11 -41 -6 -41.6L-1.6 -40.6");
            at(g, -9, -36.8, -0.12, 1, () => baby(g, 0.5 + 0.5 * often(16), momentOf(since, [SQUEAKS + 0.3], 0.5, 0.2), Math.max(0, often(45)) * Math.max(0, often(6))));
            line(g, shirtDark, 6, "M-10.6 -33Q-19.6 -25 -8 -23.4");
            line(g, shirt, 5, "M-10.6 -33Q-19.6 -25 -8 -23.4");
            line(g, his.skin, 3.6, "M-8 -23.4H-3.4");
            // Her hand lies on the small back.
            line(g, cardiganDark, 5.6, "M12 -30Q6 -25.6 -1.6 -30");
            line(g, cardigan, 4.6, "M12 -30Q6 -25.6 -1.6 -30");
            oval(g, hers.skin, -3.6, -30.6, 2.5, 2.2);
          });
        });
      },
    },
  };
};
