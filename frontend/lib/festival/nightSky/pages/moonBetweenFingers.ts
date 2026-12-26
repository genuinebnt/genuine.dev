import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietNight } from "./quietNight";

const CHILD = 6;
/** The moon, how large it is, and where it is when somebody has taken it down to look at it; the child counts from its own feet. */
const [MOON, R, LAP] = [{ x: 40, y: -58 }, 5.8, { x: 27, y: -27 }];
/** From the wrist to the middle of what is held, and how far finger and thumb are from that middle: with air round the moon, and when they have it. */
const [REACH, FREE, HOLDS] = [16, 8.7, 6.7];
/** How the hand is turned: along the look of the one eye that is open, and in the lap. */
const [AIMS, RESTS] = [-0.5, -0.08];
/** Seconds at which it is squeezed a little, and what comes after that: it is plucked, looked at, and put back, not quite straight; so it has to be pushed once more. */
const SQUEEZES = [4.6, 8.2, 11, 47, 51.6, 55] as const;
const [PLUCKS, HAS_IT, GIVES_BACK, IS_BACK, PUSHES] = [15, 17.4, 25, 28, 30.4];
/** The boats behind: where each lies, how high its mast is, and how it rocks. */
const BOATS = [[-128, 74, 0], [-92, 52, 1.7], [112, 60, 3.1], [160, 88, 0.6], [196, 50, 2.4]] as const;

/** One topic: one eye shut, and the moon is between finger and thumb. */
export const moonBetweenFingers: MakeOwnPage = (look) => {
  const { light, ink, ground, pick, fullMoon, moonlight, lamp, pale, near, behind, wood, woodDark, dark } = quietNight(look);
  const { skinOf, hairOf, warmEdge, face } = faces(look, { ink, dark, lamp });
  const small = skinOf("tan");
  const hair = hairOf([62, 48, 52]);
  const [red, redDark, trousers] = [ink(0.94, 0.7, [214, 66, 58]), ink(0.94, 0.56, [168, 40, 44]), ink(0.8, 0.5, [88, 108, 152])];

  /** The child sits on a crate, 50 high with it, and looks to the right. */
  const child = (g: Pen, up: number, squints: number, open: number, wonders: number, swings: number) => {
    // The crate.
    fill(g, wood, "M-13 1V-15H12V1Z");
    line(g, woodDark, 1, "M-13 -9.8H12M-13 -4.4H12M-13 -15H12");
    for (const x of [-10.6, 9.6]) line(g, woodDark, 2, `M${x} -14V0`);
    // Legs that hang down in front of it, and swing.
    for (const [x, late, colour] of [[1, 0.9, ink(0.84, 0.44, [72, 90, 132])], [5, 0, trousers]] as const) {
      const swing = 1.6 * Math.sin(swings + late);
      line(g, colour, 5.4, `M${x - 4} -17.4L${x + 6} -17Q${x + 8} -13 ${x + 7.4 + swing} -8`);
      fill(g, ink(0.9, 0.5, [84, 74, 92]), `M${x + 4.6 + swing} -7.6H${x + 10 + swing}V-6Q${x + 14.4 + swing} -5.4 ${x + 14 + swing} -3H${x + 4.6 + swing}Z`);
    }
    // It leans on the other hand.
    line(g, redDark, 5, "M-5 -29Q-11.6 -25 -11.6 -18.6");
    oval(g, small.shade, -11.8, -16.8, 2.6, 2);
    fill(g, red, "M-8.6 -15C-10.4 -22 -9.6 -29.6 -5.4 -32.4Q0 -34.4 5 -32.4C8.6 -29.6 9 -22 7.6 -15Q0 -13.6 -8.6 -15Z");
    line(g, redDark, 0.9, "M-8 -17.4Q0 -15.6 7.4 -17.4");
    // A hood lies on the shoulders.
    fill(g, redDark, "M-8.4 -30.6Q-9 -36 -2 -35.6Q4 -35.4 6 -32Q0 -28.6 -8.4 -30.6Z");
    at(g, 0.4, -41.4, -0.12 * up + 0.1 * wonders, 1, () => {
      oval(g, hair, -2.2, -1.8, 10.2, 10);
      const { x, mouth } = face(g, small, hair, { turn: 1, down: -1.3 * up + 1.2 * wonders, open, r: 1.6, lift: 0.4 + wonders, smile: wonders ? 0.6 + wonders : 0.5, shuts: squints > 0.5 ? -1 : undefined });
      // The tip of the tongue helps.
      if (squints > 0.5) oval(g, "#e0776f", x + 1.6, mouth + 1, 1.1, 0.9);
      at(g, -1.7, 0, 0, 1, () => fill(g, hair, "M-9 1.4C-10.6 -7 -6 -11.6 0 -11.4C6.4 -11.4 11 -8.4 10 -2.6C8 -5.6 5 -6.4 1.6 -6.2C-1 -6 -3.6 -5 -5 -2.6L-6 2.4Z"));
      line(g, hair, 1.3, "M-3 -11Q-4.6 -14 -7 -13.4M-1 -11.4Q-.6 -14.6 -3 -15.6");
      warmEdge(g, 1, 10, 10, -1.6);
    });
  };
  /** The hand from its side, its wrist at 0, 0, as large as the face: the first finger comes over the moon and the thumb under it, each `gap` from its middle, and the other three are curled up. */
  const fingers = (g: Pen, gap: number) => {
    const { skin, shade } = small;
    fill(g, skin, "M-3 -3C-2 -7 4 -8.4 7.4 -6C9.4 -3 8.6 3.4 6 5.6C2.6 7 -1.4 5.6 -3 3Z");
    // The ball of the thumb.
    oval(g, skin, 3.4, 3.4, 4.2, 3.4, 0.4);
    for (const [x, y] of [[7, 3], [7.6, 0.4], [7.2, -2.2]] as const) {
      oval(g, shade, x, y + 0.2, 2.6, 1.9);
      oval(g, skin, x, y - 0.2, 2.2, 1.5);
    }
    const [nail, tips] = [pick("#f6d9c6", "#dcb9a2"), REACH + 0.6];
    // Each has a round joint in the middle, gets thinner to its tip, and ends in a pad.
    for (const [side, from, joint, wide] of [[-1, [5, -4.6], [9.4, -gap - 2.4], 3.4], [1, [3.4, 4], [8.6, gap + 2.2], 3.9]] as const) {
      const [tx, ty] = [tips - (side > 0 ? 1.2 : 0), side * gap];
      const path = `M${from}Q${joint[0] - 1.6} ${joint[1] - side * 0.6} ${joint}Q${joint[0] + 3} ${joint[1] + side * 0.6} ${tx} ${ty + side * 0.6}`;
      line(g, shade, wide + 0.8, path);
      line(g, skin, wide, path);
      oval(g, skin, tx + 0.2, ty + side * 0.4, wide * 0.56, wide * 0.54);
      // The nail lies on the outside of the tip.
      at(g, tx + 0.7, ty + side * (0.5 + wide * 0.34), side * -0.24, 1, () => {
        oval(g, shade, 0, 0, 1.9, 0.95);
        oval(g, nail, 0.1, 0, 1.6, 0.7);
      });
      line(g, shade, 0.5, `M${joint[0] - 0.6} ${joint[1] + side * 1.2}q.8 ${side * -0.8} 1.6 0`);
    }
  };

  return {
    beside: {
      view: (g) => {
        ground(g, light ? [168, 164, 172] : [92, 92, 112]);
        // A ring to tie up a boat, and its rope.
        line(g, pick("#8b93a8", "#5a617a"), 1.4, "M-38 -.6a3.4 3.4 0 1 1 6.8 0");
        line(g, pick("#c9b48e", "#7d7058"), 1.6, "M-35 -5Q-52 5 -84 -1");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          fill(g, pale, "M-330 0V-20Q-270 -34 -200 -22Q-120 -12 -60 -15Q40 -20 90 -13Q170 -28 230 -18V0Z");
          for (const [x, high, late] of BOATS) at(g, x, 1, 0.022 * often(9, late), 1, () => {
            fill(g, near, "M-21 -9.6H20L14 0H-14ZM-9 -9.6V-15.6H5L8 -9.6Z");
            line(g, near, 1.5, `M0 -10V${-high}`);
            line(g, near, 0.8, `M0 ${-high + 2}L19 -10M0 ${-high + 2}L-20 -10M0 -17H-15`);
            line(g, near, 1.8, "M-1 -18.4H-15");
          });
        });
        const squeezed = momentOf(t, SQUEEZES, 0.8, 0.35);
        /** After it has been let go, it wobbles for a while. */
        const wobbles = SQUEEZES.concat().reduce((sum: number, when) => { const ago = t - when - 1.1; return ago > 0 && ago < 3 ? sum + 0.1 * Math.sin(ago * TAU * 1.6) * Math.exp(-ago * 1.7) : sum; }, 0);
        const away = smooth((t - PLUCKS) / (HAS_IT - PLUCKS)) * (1 - smooth((t - GIVES_BACK) / (IS_BACK - GIVES_BACK)));
        const lap = [CHILD + LAP.x, LAP.y + 0.5 * often(15)];
        // It was put back a little too low, and is pushed up once more.
        const low = t > HAS_IT ? 1 - smooth((t - PUSHES) / 0.5) : 0;
        const place = [MOON.x + 1.6 * low, MOON.y + 3.4 * low];
        const [mx, my] = mix(place, lap, away);
        const holds = smooth((t - PLUCKS + 0.5) / 0.5) * (1 - smooth((t - PUSHES - 0.7) / 0.5));
        const gap = FREE + (HOLDS - FREE) * holds + (R * 0.74 + 1.1 - FREE) * squeezed;
        if (!light) glow(g, mx, my, 32, moonlight, 0.34);
        const aim = AIMS + (RESTS - AIMS) * away + 0.03 * often(12) * (1 - away);
        const [wx, wy] = [mx - REACH * Math.cos(aim), my - REACH * Math.sin(aim)];
        at(g, CHILD, 0, 0, 1, () => child(g, 1 - away, away < 0.3 ? 1 : 0, blinks(t, 21), away, (t / 60) * TAU * 18));
        const [ex, ey] = mix([CHILD + 15, -37], [CHILD + 8, -17], away);
        for (const [colour, wide] of [[redDark, 6.2], [red, 5.2]] as const) line(g, colour, wide, `M${CHILD + 3} -29.4Q${ex} ${ey} ${wx - 1.6} ${wy + 1}`);
        at(g, mx, my, 0, 1, () => {
          g.scale(1 + 0.2 * squeezed - wobbles, 1 - 0.26 * squeezed + wobbles);
          fullMoon(g, R);
        });
        at(g, wx, wy, aim, 1, () => fingers(g, gap));
        // What it sheds on the face that looks at it.
        if (!light && away > 0) glow(g, mx, my, 26, moonlight, 0.2 * away);
      },
    },
  };
};
