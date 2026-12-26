import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietEve } from "./quietEve";

/** The child, the box it stands on and how high that is, the pumpkin, and the crate with the light. */
const [CHILD, BOX, PUMPKIN, CRATE] = [12, 11, 47, 100] as const;
/** How high the hips are over the feet: there it bends over. */
const HIP = 14;
/** How long each half of the arm is. */
const HALF = 9.8;
/** Where the pumpkin has been cut open: how high, and how wide. */
const [RIM, WIDE] = [-32.4, 17] as const;
const [INSIDE, SHOWN, BOWL, OVER]: readonly Place[] = [[41.6, -27], [35.6, -50], [15.4, -32.6], [41, -41.6]];
/** Seconds of every twenty: out it comes, into the bowl with it, once more over the hole, and in again. */
const [PULLS, DROPS, AGAIN, DIVES] = [4.4, 9, 11.4, 14.2] as const;
/** Only when all of it is in the bowl does the child laugh: with an open mouth over a full hand it would look as if it ate it. */
const LANDS = DROPS + 1.6;

/** TIL: what a pumpkin has inside, and how that feels between the fingers. */
export const armInThePumpkin: MakeOwnPage = (look) => {
  const { eve, pick, ink, glass, burns, shine, pumpkin } = quietEve(look);
  const { skins, head } = people(pick);
  const { pale, near, behind } = farAway(look, { day: [122, 104, 108], night: [158, 146, 176] });
  const { skin, shade } = skins.tan;
  const [wool, woolDark] = [ink(0.86, 0.72, [72, 150, 150]), ink(0.9, 0.7, [48, 114, 118])];
  const [denim, denimDark, denimLight] = [pick("#4d5f8c", "#46567e"), pick("#3b4a70", "#364468"), pick("#7a8bb4", "#6b7ba4")];
  const [flesh, fleshDark, hollow] = [pick("#f6b765", "#d89a55"), pick("#e2923f", "#b87538"), pick("#a4541f", "#5c2f1c")];
  const pulp = pick("#f0953e", "#dc8238");
  const [seed, seedDark] = [pick("#fff3d6", "#efdfbd"), pick("#d9bd8a", "#b89c70")];
  const [wood, woodDark] = [ink(0.8, 0.6, [170, 128, 92]), ink(0.86, 0.5, [124, 88, 64])];
  const [china, chinaDark] = [pick("#f2efe8", "#cfc9c8"), pick("#c9c6d0", "#8e8a98")];
  const iron = pick("#4a4853", "#6a6570");

  /** The field where they grow, and the barn. */
  const field = (g: Pen) => {
    fill(g, pale, "M-330 1V-13Q-230 -20 -120 -13T60 -9Q150 -7 230 -15V1Z");
    fill(g, near, "M-262 -14V-48L-250 -66L-226 -76L-202 -66L-190 -48V-14Z");
    fill(g, pale, "M-238 -13V-36H-214V-13ZM-232 -52H-220V-62H-232Z");
    line(g, near, 1.4, "M-238 -36L-214 -13M-214 -36L-238 -13");
    for (const [x, y, r] of [[-172, -10, 6], [-154, -6, 8], [-86, -9, 6], [-66, -5, 9], [-300, -8, 7], [146, -8, 6], [166, -5, 8.6]] as const) {
      oval(g, near, x, y, r, r * 0.74);
      line(g, near, 1.4, `M${x} ${y - r * 0.6}q.4 -2.4 2 -3`);
    }
  };
  /** Somebody made of straw, with a sleeve that the wind plays with. */
  const straw = (g: Pen, wind: number, late: number) => at(g, -116, -8, 0.05, 1, () => {
    line(g, near, 1.8, "M0 4V-34M-17 -29H17");
    fill(g, near, "M-6 -32H6L8 -10L3 -12L0 -9L-4 -12L-8 -10Z");
    for (const [side, blows] of [[-1, wind], [1, late]] as const) at(g, side * 5, -30, side * -0.16 * blows, 1, () => fill(g, near, `M0 -2.4Q${side * 7} ${-3.4 - blows} ${side * 14} ${-2 + 2 * blows}L${side * 12.6} ${5 + 3 * blows}Q${side * 7} ${3 + blows} 0 3.6Z`));
    oval(g, near, 0, -38, 5, 5.4);
    fill(g, near, "M-10 -41Q0 -43.4 10 -41L5 -42L3.6 -49Q0 -51 -4 -48.4L-5 -42Z");
  });

  const opened = (g: Pen) => {
    g.save();
    g.clip(new Path2D(`M-20 4V${RIM + 12}H${PUMPKIN - WIDE - 9}Q${PUMPKIN - WIDE - 8} ${RIM + 2} ${PUMPKIN - WIDE + 2} ${RIM}H${PUMPKIN + WIDE - 2}Q${PUMPKIN + WIDE + 8} ${RIM + 2} ${PUMPKIN + WIDE + 9} ${RIM + 12}H120V4Z`));
    pumpkin(g, PUMPKIN, 0, 1.28, { n: 4, seed: 12, leaf: 0 });
    g.restore();
    oval(g, flesh, PUMPKIN, RIM, WIDE, 4.6);
    oval(g, fleshDark, PUMPKIN, RIM + 0.4, WIDE - 2.4, 3.5);
    oval(g, hollow, PUMPKIN, RIM + 0.9, WIDE - 3.6, 2.8);
    // Its lid leans on it, with its stem still on.
    at(g, PUMPKIN + 27, -12.6, 1.12, 1, () => {
      const [stem, stemDark] = [ink(0.94, 0.8, [112, 146, 74]), ink(0.94, 0.74, [82, 112, 58])];
      fill(g, flesh, "M-15.6 3.4Q0 10.6 15.6 3.4Q14 8 0 9.4T-15.6 3.4Z");
      fill(g, pick("#eb9a50", "#c07038"), "M-16 3.6C-15.4 -4.6 -8 -8 0 -8S15.4 -4.6 16 3.6Q0 9.4 -16 3.6Z");
      line(g, pick("#c8763a", "#8c4c28"), 0.9, "M-5 -7.4Q-11 -2 -10 5.4M-1.6 -7.8Q-4 -1 -3.6 6.4M1.6 -7.8Q4 -1 3.6 6.4M5 -7.4Q11 -2 10 5.4");
      fill(g, stem, "M-6.4 -6.8Q-2.6 -8 -2.6 -12Q-2.6 -16 .6 -19.4L6 -17Q3 -13.6 3 -11.6Q3 -8 6.4 -6.8Q0 -4.4 -6.4 -6.8Z");
      line(g, stemDark, 0.8, "M-1 -7.6Q0 -12 3 -17.6M2 -7.4Q1.6 -11.6 4.6 -16.8");
    });
  };
  const lantern = (g: Pen) => at(g, CRATE, 0, 0, 1, () => {
    fill(g, wood, "M-13 1V-15H13V1Z");
    line(g, woodDark, 0.9, "M-13 -15H13V1M-13 -15V1M-13 -9.6H13M-13 -4.4H13M-9.6 -15V1M9.6 -15V1");
    at(g, -1, -15, 0, 1, () => {
      line(g, iron, 0.9, "M-6 -14C-9 -28 9 -28 6 -14");
      fill(g, iron, "M-6.6 0L-5.6 -4H5.6L6.6 0ZM-3.4 -17.6L-2 -21H2L3.4 -17.6Z");
      fill(g, glass("#e4e9f0", "#f4bf6a"), "M-4 -4C-7 -9 -6 -14 -3.4 -17.6H3.4C6 -14 7 -9 4 -4Z");
      line(g, iron, 0.8, "M-5.6 -4L-5.4 -17.6H5.4L5.6 -4");
    });
  });
  const flame = (g: Pen, flickers: number) => {
    if (burns) at(g, CRATE - 1, -20, 0.08 * flickers, 1, () => {
      fill(g, "#fff3c8", "M0 0C-2.6 -1.4 -2.4 -4.6 0 -9C2.4 -4.6 2.6 -1.4 0 0Z");
      fill(g, "#ef9036", "M0 0C-1.2 -.8 -1.2 -2 0 -3.6C1.2 -2 1.2 -.8 0 0Z");
    });
  };

  /** Two legs on a box, for the pumpkin is as high as the child. */
  const legs = (g: Pen, leans: number) => {
    fill(g, wood, `M-13 1V${-BOX}H14V1Z`);
    line(g, woodDark, 0.9, `M-13 ${-BOX}H14V1M-13 ${-BOX}V1M-13 ${-BOX / 2}H14M-9.6 ${-BOX}V1M10.6 ${-BOX}V1`);
    for (const x of [-4, 5]) {
      line(g, denimDark, 6, `M${x + 6 * leans} ${-BOX - HIP}L${x} ${-BOX - 5}`);
      fill(g, ink(0.92, 0.76, [206, 96, 62]), `M${x - 3.4} ${-BOX - 5.6}H${x + 3.4}V${-BOX - 3}Q${x + 6} ${-BOX - 2.6} ${x + 6} ${-BOX}H${x - 3.6}Z`);
    }
  };
  /** Dungarees and a jumper. */
  const child = (g: Pen, shrugs: number) => {
    fill(g, wool, `M-8 ${-30 - shrugs}Q0 -34 8.6 ${-30 - shrugs}L9.6 -14H-9Z`);
    fill(g, denim, "M-9.4 -17.6L-6 -18L-5.6 -26H6L6.4 -18L9.8 -17.6L10 -10Q.4 -7.4 -9.6 -10Z");
    line(g, denim, 2, "M-5 -25L-5.6 -31.6M5.4 -25L6 -31.6");
    for (const x of [-4.4, 4.8]) oval(g, pick("#e3b04b", "#c4984a"), x, -24.6, 1);
    line(g, denimLight, 0.6, "M-3 -22.4H3.4V-17.6Q0 -16.4 -3 -17.6Z");
  };
  /** The bowl, held in the other arm against the stomach. */
  const bowl = (g: Pen, isFront: boolean, leans: number) => at(g, 2, -18.6, -leans, 1, () => {
    if (!isFront) {
      oval(g, chinaDark, 0, 0, 9, 2);
      for (const [x, y] of [[-5, 0], [-2, -0.8], [1.6, -1], [4.8, 0], [-0.4, 0.4]] as const) oval(g, seed, x, y, 2, 1.2, x * 0.2);
      return;
    }
    fill(g, china, "M-9.4 0Q0 3.4 9.4 0C9 5 5.6 8.4 0 8.4S-9 5 -9.4 0Z");
    line(g, ink(0.7, 0.6, [84, 128, 180]), 1, "M-8.4 2.8Q0 6 8.4 2.8");
  });
  const drop = (g: Pen, [x, y]: Place, turn: number) => at(g, x, y, turn, 1, () => {
    fill(g, seed, "M-2.9 0Q-.4 -2 2 -1.3Q3 0 2 1.3Q-.4 2 -2.9 0Z");
    line(g, seedDark, 0.5, "M-2.2 .5Q0 1.7 2 1.1");
  });
  /** The threads that come along: from the hand down into the hole, longer and thinner, until they let go. */
  const threads = (g: Pen, [x, y]: Place, pulls: number, sways: number, inBowl: number) => {
    if (pulls > 0 && pulls < 1) {
      g.globalAlpha = Math.min(1, (1 - pulls) * 3);
      for (const [i, to] of [[-1.6, 38], [-0.6, 43], [0.4, 48], [1.4, 54]] as const) line(g, i === 0.4 ? fleshDark : pulp, 1.9 - pulls, `M${x + i} ${y + 2}Q${(x + to) / 2 + 3 * i} ${(y + RIM) / 2 + 7} ${to} ${RIM + 1}`);
      g.globalAlpha = 1;
    }
    for (const [i, hangs] of [[-3, 9], [-1, 14], [1, 11], [3, 7]] as const) {
      const long = hangs + (3 - hangs) * inBowl;
      line(g, i === 1 ? fleshDark : pulp, 1.5, `M${x + i} ${y}Q${x + i * 1.3 + sways * 1.4} ${y + long * 0.6} ${x + i * 0.9 + 2.6 * sways} ${y + long}`);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => field(g));
        eve(g, [], [], [-150, 210, 22]);
        shine(g, CRATE, -26, 56, 1.1);
        lantern(g);
        opened(g);
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => straw(g, 0.5 + 0.5 * often(13), 0.5 + 0.5 * often(13, 1.6)));
        flame(g, often(41));
        const t = seconds % 20;
        const isOut = smooth((t - PULLS) / 1) * (1 - smooth((t - DIVES) / 0.4));
        const [toBowl, back] = [smooth((t - DROPS) / 0.8), smooth((t - AGAIN) / 0.9)];
        // In the hole it feels its way round; outside it goes from one place to the next.
        const feels: Place = [INSIDE[0] + 3 * often(31), INSIDE[1] + 1.6 * often(47)];
        const shows = mix(mix(SHOWN, BOWL, toBowl), OVER, back);
        const ugh = Math.max(momentOf(t, [-9, 15], 13, 0.4) * (1 - smooth((t - PULLS - 0.5) / 0.5)), momentOf(t, [DIVES + 0.1], 6, 0.2), momentOf(t, [PULLS + 2.1], DROPS - PULLS - 1.9, 0.3), 0.7 * momentOf(t, [AGAIN + 0.8], 2, 0.4));
        const worst = Math.max(momentOf(t, [1.4, DIVES + 0.2], 1.7, 0.2), 0.8 * momentOf(t, [PULLS + 2.1], DROPS - PULLS - 2.2, 0.2));
        const joy = Math.max(momentOf(t, [PULLS + 0.9], 1, 0.3), momentOf(t, [LANDS], 1.7, 0.4));
        /** The hand is up before its face with all of that. */
        const up = t > PULLS + 1 && t < DROPS + 0.4;
        const shudders = worst * Math.sin(t * 40) * 0.5;
        const falls = t - DROPS - 1.1;
        const deep = 1 - isOut;
        // An arm is only as long as an arm: whoever wants to get to the bottom has to go in up to the shoulder.
        const leans = 0.36 * deep + 0.2 * back * (1 - deep) - 0.05 * ugh + 0.03 * joy;
        const [sin, cos] = [Math.sin(leans), Math.cos(leans)];
        const [aside, over] = [8.6, HIP - 28.4 - 2.4 * ugh];
        const shoulder: Place = [CHILD + aside * cos - over * sin, -BOX - HIP + aside * sin + over * cos];
        const wants: Place = isOut < 0.5 ? mix(feels, OVER, isOut * 2) : mix(OVER, t > DROPS ? shows : SHOWN, isOut * 2 - 1);
        const hand = mix(shoulder, wants, Math.min(1, (2 * HALF - 0.2) / Math.hypot(wants[0] - shoulder[0], wants[1] - shoulder[1])));
        // From the bowl to the hole the elbow goes over the top, and the hand hangs down from it.
        const bends = elbow(shoulder, hand, HALF, mix(mix([1, 0.5], [0.5, -1], toBowl), [0, -1], deep));

        at(g, CHILD, 0, 0, 1, () => legs(g, leans));
        at(g, CHILD, -BOX - HIP, leans, 1, () => {
          g.translate(0, HIP);
          child(g, 2 * ugh);
          bowl(g, false, leans);
          // The arm that holds the bowl.
          line(g, woolDark, 5.6, "M-7.6 -27.6L-12.4 -18.4L-7.6 -13.4");
          bowl(g, true, leans);
          line(g, skin, 3.6, "M-7.6 -13.2L-2.8 -12.6");
          at(g, shudders, -32.4 - 0.6 * ugh, -0.6 * leans - 0.17 * ugh, 1, () => {
            const open = blinks(t, 7.4) * (1 - (up ? 0.5 : 0.94) * worst) * (1 - 0.35 * ugh);
            const gaze: Place = [0.95 * joy * (1 - 0.5 * toBowl) - (up ? -0.9 : 0.8) * ugh + 0.5 * (1 - joy - ugh), -0.35 * joy - (up ? 0.3 * ugh : 0) + 1.1 * momentOf(t, [DROPS + 0.4], 1.4, 0.4) - 0.3 * ugh];
            head(g, { skin: skins.tan, hair: "bunches", ink: pick("#3b2b2c", "#4a3b40") }, { gaze, open, laughs: Math.max(0.75 * joy, 0.62 * ugh), brows: 1.6 * joy - 1.3 * ugh });
            // Ugh.
            if (worst > 0.05) at(g, 3 * gaze[0], 1.7 * gaze[1] - 2.7, 0, 1, () => fill(g, pick("#f08c8a", "#d47a7c"), `M-1.9 -.6V${1.6 * worst}Q-1.8 ${4.4 * worst} 0 ${4.4 * worst}T1.9 ${1.6 * worst}V-.6Z`));
          });
        });

        g.save();
        // What is in the pumpkin is behind its front.
        if (isOut < 0.5) g.clip(new Path2D(`M-60 4V-120H150V${RIM}H${PUMPKIN + WIDE - 2.4}C${PUMPKIN + WIDE - 4} ${RIM + 5} ${PUMPKIN - WIDE + 4} ${RIM + 5} ${PUMPKIN - WIDE + 2.4} ${RIM}L${PUMPKIN - WIDE - 8} ${RIM + 8}V4Z`));
        const pulls = t > PULLS && t < 9 ? (t - PULLS - 0.4) / 1.5 : 0;
        if (t > PULLS && t < DROPS + 1.4) threads(g, hand, pulls, 0.8 * often(37), toBowl);
        // The sleeve is pushed up to the elbow.
        const cuff = mix(shoulder, bends, 0.84);
        line(g, shade, 5, `M${cuff} L${bends}`);
        line(g, skin, 4.4, `M${cuff} L${bends} L${hand}`);
        line(g, wool, 6.4, `M${shoulder} L${cuff}`);
        oval(g, skin, ...hand, 3);
        // Before it goes in again the fingers have to get ready for it.
        if (back > 0.5 && isOut > 0.5) line(g, skin, 1.5, [-1, 0, 1].map((i) => `M${hand[0] + 1 + 1.4 * i} ${hand[1] + 1}l${1.4 * i + 0.8} ${3 + 0.7 * Math.sin(t * 9 + i * 2)}`).join(""));
        const holds = t > PULLS && falls < 0;
        if (holds) {
          for (const [x, y, r] of [[-2.6, -2.4, 2.8], [1.4, -3.4, 3], [3.8, -1, 2.4], [0, 1, 2.8]] as const) oval(g, pulp, hand[0] + x, hand[1] + y, r, r * 0.86);
          for (const [x, y, turn] of [[-3.4, -3.6, 0.5], [1, -5.2, -0.4], [5, -2, 1], [0.6, -0.6, -0.2]] as const) drop(g, [hand[0] + x, hand[1] + y], turn);
          line(g, skin, 1.5, `M${hand[0] - 3} ${hand[1] - 1}l-1.4 -3M${hand[0] + 3} ${hand[1]}l2.2 -2.6`);
        }
        g.restore();
        if (falls >= 0 && falls < 0.5) for (const [i, x] of [-3, 0.4, 3, 5].entries()) {
          const down = 60 * Math.max(0, falls - i * 0.05) ** 2;
          if (down < 3.4) drop(g, [BOWL[0] - 1 + x, BOWL[1] + down], 5 * falls + i);
        }
      },
    },
  };
};
