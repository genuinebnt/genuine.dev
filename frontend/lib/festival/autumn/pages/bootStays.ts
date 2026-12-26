import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** Where the boot is stuck, and where the other one stands. */
const [STUCK, STANDS] = [14, 52];
/** How long each half of his arms is. */
const ARM = 13.8;
/** How large the foot in its sock is drawn: it has to look as if it fitted into that boot. */
const SOCK = 0.74;
/** Seconds of every twenty: the foot tries to find its boot again, and he almost loses his balance. */
const [TRIES, REELS] = [4.4, 7.6];

/** One topic: one boot. It has stayed where it was, and the foot has come on without it. */
export const bootStays: MakeOwnPage = (look) => {
  const { light, lamp, ground, leavesLie, lantern, sleeve, pick, ink, pale, near, behind, skinOf, face, warmEdge } = quietWood(look);
  const own = skinOf("fair");
  const white = ink(0.5, 0.7, light ? [176, 172, 184] : [206, 202, 212]);
  const [red, redDark] = [ink(0.96, 0.74, [206, 60, 50]), ink(0.96, 0.6, [152, 38, 36])];
  const [coat, coatFar, coatDark, trousers] = [ink(0.88, 0.62, [70, 98, 92]), ink(0.9, 0.58, [58, 84, 80]), ink(0.9, 0.5, [44, 68, 66]), ink(0.84, 0.54, [120, 104, 88])];
  const [wool, woolDark, heel] = [ink(0.94, 0.78, [240, 212, 158]), ink(0.94, 0.62, [206, 166, 108]), ink(0.94, 0.7, [214, 122, 62])];
  const [mud, mudDark, wet] = [ink(0.8, 0.5, [142, 104, 74]), ink(0.86, 0.42, [104, 72, 52]), ink(0.36, 0.44, [178, 146, 116])];

  /** A rubber boot, 20 high, its toe to the right. */
  const boot = (g: Pen) => {
    fill(g, red, "M-5.6 0V-19H5.6V-7.6Q13.6 -7.6 14.4 -2V0Z");
    fill(g, redDark, "M-6.6 -20H6.6V-16.8H-6.6ZM-6.2 -2H14.8V1.4H-6.2Z");
    line(g, pick("rgba(255,255,255,.6)", "rgba(255,220,200,.3)"), 1.4, "M2.4 -14V-8.6");
  };
  /** A foot in a woollen sock, a little too long for it. Its ankle is at 0, 0, the leg goes up from there, the heel is at the left and the toes at the right; the short empty end behind them wags. */
  const sock = (g: Pen, wags: number) => {
    const shape = "M-4.4 -12H4.4C4.4 -6 4.6 -3.6 6.4 -2.2C9.6 0 14.6 .6 16 3.4C17 6.4 14.6 8 11 7.8C7 7.6 4 7.4 0 7.6C-5 7.8 -7 5 -6.2 1.4C-5.4 -2 -4.4 -6 -4.4 -12Z";
    const end = 4 + 3 * wags;
    fill(g, heel, `M12.6 1.2C17 1.8 ${18.6 - end * 0.1} ${end - 2.4} 21 ${end - 1}Q22.6 ${end + 1} 20.6 ${end + 2}C18 ${end + 2.6} 15.6 7.6 11 7.8Z`);
    fill(g, wool, shape);
    g.save();
    g.clip(new Path2D(shape));
    oval(g, heel, -5.6, 5.4, 5.6, 5.2);
    fill(g, heel, "M12.4 -3L10.6 10H20V-3Z");
    fill(g, woolDark, "M-9 6.2Q3 5 18 6.8V10H-9Z");
    line(g, woolDark, 0.7, "M-2.4 -12V-7.6M0 -12V-7.6M2.4 -12V-7.6M-6 -7.2H6");
    g.restore();
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A ploughed field that rises to the wood.
          fill(g, pale, "M-330 0V-20Q-240 -34 -140 -31Q-20 -27 60 -18Q150 -10 230 -14V0Z");
          for (const [a, b, c] of [[-330, -286, -250], [-262, -214, -214], [-190, -140, -180], [-116, -66, -146], [-44, 2, -110], [28, 70, -74]] as const) fill(g, near, `M${a} 0Q${(a + c) / 2 - 8} -18 ${c} -30H${c + 5}Q${(b + c) / 2 - 8} -18 ${b} 0Z`);
          for (const [x, high] of [[-318, 20], [-304, 27], [-290, 22], [-272, 17]] as const) fill(g, near, `M${x - 9} -24C${x - 11} ${-24 - high} ${x + 11} ${-24 - high} ${x + 9} -24Z`);
        });
        ground(g, light ? [186, 152, 120] : [86, 66, 52]);
        if (!light) haze(g, STANDS + 26, 0, 60, 5, 0, `rgb(${lamp})`, 0.32);
        leavesLie(g, 96, 190, 6);
        fill(g, mud, "M-24 1C-20 -4.6 -4 -3.4 4 -4.4C18 -6 30 -3.6 38 -3.4C46 -3 48 0 46 1Z");
        line(g, wet, 1.4, "M-14 -1.8H-4M26 -1.6H37");
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The tractor goes up and down its field, and at each end it takes its time to turn.
          const along = (t / 60) * TAU;
          const side = Math.max(-1, Math.min(1, 5 * Math.cos(along)));
          at(g, -150 + 70 * Math.sin(along), -29, 0, 1.25, () => {
            g.scale(Math.abs(side) < 0.16 ? 0.16 : side, 1);
            fill(g, near, "M-9 -4V-17H1V-10H12V-3H-9ZM8 -10V-16H9.6V-10Z");
            fill(g, pale, "M-6.6 -14.6H-1V-9H-6.6Z");
            oval(g, near, -5, -3.4, 5);
            oval(g, near, 9, -2, 3.2);
          });
        });
        const tries = momentOf(since, [TRIES], 2.4, 1.1);
        const reels = momentOf(since, [REELS], 1.9, 0.5);
        const sways = 0.035 * often(14) + 0.13 * reels * Math.sin((since - REELS) * 5.4);
        // The boot that has stayed, and the mud round it that does not let go.
        at(g, STUCK, 2, -0.1, 1, () => boot(g));
        const tugs = 1 + 0.12 * tries * often(110);
        fill(g, mud, `M${STUCK - 14 * tugs} 1C${STUCK - 11} ${-4 * tugs} ${STUCK - 6} -2.6 ${STUCK} -3.4C${STUCK + 8} ${-5 * tugs} ${STUCK + 14} -3 ${STUCK + 21 * tugs} 1Z`);
        line(g, mudDark, 0.9, `M${STUCK - 8} -1Q${STUCK} -3 ${STUCK + 9} -1.4`);
        at(g, STANDS, 0, sways, 1, () => {
          // He leans forward as one who was going to take the next step.
          const hip = [-8, -34];
          const foot = mix([-36.6, -43 + 0.8 * often(21)], [-37, -37.6], tries);
          const knee = mix([-22, -24], [-23, -20], tries);
          sleeve(g, trousers, coatDark, 8, `M${hip[0]} ${hip[1]}L${knee[0]} ${knee[1]}L${foot[0] + 4.4} ${foot[1] + 4.8}`);
          at(g, foot[0], foot[1], 2.2 - 0.36 * tries, SOCK, () => sock(g, (1 - tries) * often(33) + tries * often(60)));
          // Its lower end stands in the boot, however far he reels: only the hip goes with him.
          line(g, trousers, 8.4, `M${hip[0]} ${hip[1]}Q-1 -28 ${-17 * Math.sin(sways)} -17`);
        });
        at(g, STANDS, 1, 0, 1, () => boot(g));
        at(g, STANDS, 0, sways, 1, () => {
          // The arm at the back, spread out like that of somebody on a rope.
          const back: Place = [-25, -62 - 5 * reels * often(75)];
          oval(g, own.skin, back[0] - 2.4, back[1] - 0.6, 2.8);
          // It begins at the shoulder, right below the collar.
          fill(g, coat, "M-17 -31C-16 -42 -9 -55 -2 -59Q4 -61 8 -57C11 -50 8 -38 3 -28.6Q-7 -25.6 -17 -31Z");
          line(g, coatDark, 0.9, "M7 -54Q8 -42 1 -29");
          sleeve(g, coatFar, coatDark, 6, `M-1.4 -55.4L${elbow([-1.4, -55.4], back, ARM, [0, 1])}L${back}`);
          line(g, coatDark, 2.6, "M-1.4 -58.6Q3 -55.4 7.6 -57");
          const looksBack = 0.35 + 0.65 * Math.max(tries, momentOf(since, [13], 3.4, 0.5));
          at(g, 6.4, -67, 0.1 - 0.12 * looksBack, 1, () => {
            const turn = 0.5 - 1.4 * looksBack;
            const { x, mouth } = face(g, own, white, { turn, down: 1.5 * looksBack, open: blinks(t, 11), lift: 0.4 + 1.2 * reels, smile: -0.5 - 0.6 * reels, r: 1.5 });
            // A moustache, and a flat cap.
            fill(g, white, `M${x} ${mouth - 2.4}Q${x - 6.4} ${mouth - 2.6} ${x - 7} ${mouth + 1.6}Q${x - 2.6} ${mouth + 1.6} ${x} ${mouth}Q${x + 2.6} ${mouth + 1.6} ${x + 7} ${mouth + 1.6}Q${x + 6.4} ${mouth - 2.6} ${x} ${mouth - 2.4}Z`);
            fill(g, coatDark, "M-9.8 -4C-11.6 -13 11.6 -13 9.8 -4Q0 -6.8 -9.8 -4Z");
            oval(g, coatDark, 7.6 * turn, -5, 7.4, 2, 0.12 * turn);
            warmEdge(g, 1, 9.4, 9.4, -1);
          });
          // In front the lantern, held out as far as it goes.
          const front: Place = [27 + 2 * reels, -50 - 5 * reels * often(75, 1)];
          sleeve(g, coat, coatDark, 6, `M5 -52L${elbow([5, -52], front, ARM, [0, 1])}L${front}`);
          at(g, front[0], front[1] + 16, 0, 1, () => at(g, 0, -16, -1.6 * sways + 0.06 * often(19), 1, () => lantern(g, 0, 16, false)));
          oval(g, own.skin, front[0], front[1], 2.8);
        });
        // One bubble comes up out of the mud from time to time.
        const rises = smooth((since - 11) / 1.4) * (1 - smooth((since - 13) / 0.25));
        if (rises > 0) { oval(g, mudDark, -6, -3 - rises, 3.4 * rises, 3 * rises); oval(g, wet, -7, -4.4 - rises, 0.9 * rises); }
      },
    },
  };
};
