import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietQuay } from "./quietQuay";

const CLOCK = { x: 16, face: -68, r: 13.6 };
/** Down to here it is green already. */
const PAINTED = -32;
/** Strokes of the brush in a minute, and when it stops and has a look. */
const STROKES = 15;
const LOOKS = [12, 32, 52] as const;
/** How long each half of its foreleg is. */
const ARM = 7.7;

/** Changelog: the street clock gets a new coat for the new year. The upper half is done. */
export const greenClock: MakeOwnPage = (look) => {
  const { quay, litter, pick, lamp } = quietQuay(look);
  const { burns, shed } = lamplight(look, lamp);
  const dark = pick("#33405a", "#2a3048");
  const [green, shadow] = [pick("#4f9a7f", "#4c8d76"), pick("#3a7f68", "#37705e")];

  const clock = (g: Pen) => {
    fill(g, pick("#9b9ca4", "#5d6272"), "M-9 .8 Q-7.6 -7 -3.4 -10 V-52 H3.4 V-10 Q7.6 -7 9 .8 Z");
    // Where the old coat has gone, there is rust.
    fill(g, pick("#b9775a", "#8d5c49"), "M-3.4 -22 q2.6 -1 2.4 1.4 q-.6 2 -2.4 1.6 Z M3.4 -14 q-2.4 .4 -1.8 2.4 l1.8 .6 Z M-5.6 -3 q2 -1.6 3 .4 q-1 1.6 -3 1.2 Z");
    fill(g, green, `M-3.6 -52 H3.6 V${PAINTED} q-1 3.4 -1.9 .4 q-1 -1 -1.6 1.6 q-.8 3.4 -1.8 -.6 q-1.2 -1.6 -1.9 -.8 Z`);
    fill(g, green, "M-6.4 -51 H6.4 L4 -46.6 H-4 Z");
    line(g, shadow, 1.5, `M2.4 -46 V${PAINTED - 1}`);
    shed(g, 0, CLOCK.face, 27, 0.5);
    const round = (r: number) => `M${-r} ${CLOCK.face} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;
    fill(g, green, round(CLOCK.r + 3));
    fill(g, green, "M-3 -86 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0");
    fill(g, shadow, round(CLOCK.r + 0.8));
    fill(g, burns ? "#ffeec6" : "#fffdf6", round(CLOCK.r));
    at(g, 0, CLOCK.face, 0, 1, () => {
      for (let i = 0; i < 12; i++) {
        const [c, s] = [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)];
        line(g, dark, i % 3 ? 0.7 : 1.5, `M${c * 11.8} ${s * 11.8} L${c * 9.8} ${s * 9.8}`);
      }
      // Five to twelve: there is time.
      line(g, dark, 2, "M0 0 L-.4 -6.6");
      line(g, dark, 1.4, "M0 0 L-4.8 -8.6");
      fill(g, dark, "M-1.4 0 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0");
    });
  };
  const ladder = (g: Pen) => {
    line(g, pick("#8d6c4c", "#604c3e"), 2, "M58 -17 L66 .4");
    line(g, pick("#b08a62", "#806650"), 2.2, "M38 -17 L33 .4 M55 -17 L58 .4 M35 -8.4 H56.4");
    fill(g, pick("#b08a62", "#806650"), "M33.6 -18.4 H62 V-15.6 H33.6 Z");
  };
  /** A beaver that looks to the right, 42 high, a hat of newspaper on its head. `up` is where its brush is, `rests` whether it only looks. */
  const beaver = (g: Pen, up: number, rests: number, open: number) => {
    const [fur, belly, leather] = [pick("#96664a", "#7f5843"), pick("#d6b18c", "#b3917a"), pick("#5e463c", "#46362f")];
    // The tail is held out behind, so that nobody falls off.
    fill(g, leather, "M-6 -9 C-13 -13.6 -22 -12.4 -29 -7.6 C-33 -3.6 -30 1.4 -24.6 .8 C-17.6 .4 -12 -.4 -6 -1.4 Z");
    line(g, pick("rgba(255,240,220,.3)", "rgba(255,240,220,.16)"), 0.6, "M-26 -8.4 L-19 .2 M-20 -10.6 L-13 -.8 M-28 -2 L-17.6 -11.2");
    fill(g, fur, "M-11 -1 C-15.6 -12 -10 -23 0 -25 C10 -23 13 -12 10.4 -1 Q0 1.6 -11 -1 Z");
    fill(g, belly, "M3 -22 C10 -19 11.4 -9 8 -1.4 C3 -.4 -1 -2 -1.4 -9 C-1.6 -15 0 -20 3 -22 Z");
    fill(g, leather, "M-6 1 a5 3 0 0 1 10 0 Z M3 1 a5 3 0 0 1 10 0 Z");
    fill(g, fur, "M-9.6 -34 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0");
    fill(g, fur, "M-9.4 -28 C-9.6 -35.6 -4 -39 2.4 -38.6 C8.6 -38.2 12 -34 12 -29 C12 -23.6 7.6 -20.8 1.6 -21 C-4.6 -21.2 -9.2 -23.4 -9.4 -28 Z");
    fill(g, belly, "M4 -27.6 C4.6 -31 9.4 -32 13 -30 C15.6 -28 15 -24 11.6 -22.8 C7.6 -21.8 3.6 -23.6 4 -27.6 Z");
    fill(g, "#fffdf4", "M11 -25.8 H14.8 L14.4 -22.2 H11.4 Z");
    line(g, "rgba(120,96,80,.7)", 0.5, "M11 -25.8 H14.8 L14.4 -22.2 H11.4 Z M12.9 -25.6 V-22.4");
    fill(g, "#2b2328", "M11.4 -31 a2.4 1.9 0 1 0 4.8 0 a2.4 1.9 0 1 0 -4.8 0");
    eyes(g, [[6.4, -32.4]], 1.5, open, "#2b2328");
    const folded = "M-9.6 -36.4 Q1 -40.6 11.4 -36.6 L10.4 -41 L1.4 -50 L-8.4 -40.8 Z";
    fill(g, pick("#fffdf6", "#d6cfc0"), folded);
    line(g, pick("rgba(84,98,130,.6)", "rgba(40,44,60,.4)"), 0.5, `${folded} M-8.4 -40.8 Q1 -44 10.4 -41`);
    const [hx, hy] = [16 - rests * 3, -13 - up * 9 + rests * 2];
    const bends = elbow([2, -16], [hx, hy], ARM, [0, 1]);
    line(g, pick("#7f543c", "#664636"), 4.8, `M2 -16L${bends}L${hx} ${hy}`);
    at(g, hx, hy, 0.2 - up * 0.3 - rests * 0.7, 1, () => {
      line(g, pick("#c8a06c", "#a08360"), 1.9, "M-3 0 H7");
      fill(g, pick("#8a93a6", "#8f98ac"), "M6.4 -3 H9.4 V3 H6.4 Z");
      fill(g, green, "M9.4 -3.2 L14.6 -2.6 L15.4 1.4 L9.4 3.2 Z");
    });
    fill(g, fur, `M${hx - 2.6} ${hy} a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0`);
  };
  /** The pot has run over a little. */
  const pot = (g: Pen) => at(g, 84, -10.4, 0, 1.1, () => {
    line(g, pick("#7b8599", "#8f98ac"), 0.8, "M-5 0 Q0 -9 5 0");
    fill(g, pick("#c3cad6", "#7c8598"), "M-5.6 0 H5.6 L5 10 H-5 Z");
    fill(g, green, "M-6 -1 H6 V1.4 Q4.6 5.6 3.4 2 Q2 .8 1 3.4 Q0 8.6 -1.4 3 Q-3 .8 -6 1.6 Z");
  });

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[-62, 1]], { end: 1 });
        litter(g, -30, 50, 7);
        at(g, CLOCK.x, 0, 0, 1, () => clock(g));
        ladder(g);
        pot(g);
        fill(g, green, "M27 .2 q3 -1.6 6 0 z");
      },
      moves: (g, t) => at(g, 47, -18.4, 0, 1, () => {
        const rests = momentOf(t, LOOKS, 2.6, 0.5);
        g.scale(-1, 1);
        beaver(g, (0.5 + 0.5 * Math.sin((t / 60) * TAU * STROKES)) * (1 - rests), rests, blinks(t, 6));
      }),
    },
  };
};
