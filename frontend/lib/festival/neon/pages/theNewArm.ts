import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { stillAwake } from "./stillAwake";

/** Where the robot stands, and the bench it has just got up from. */
const [ROBOT, BENCH] = [70, -40];
/** Twenty seconds: it leaves off, holds the arm before its eyes, and goes on. */
const [ROUND, LEAVES_OFF, LOOKS, HAS_SEEN, GOES_ON] = [20, 12.2, 13.9, 17.8, 19.4];
/** Where both arms begin, how long one of the three parts of the new one is, and one of the two of the old. */
const [SHOULDER, PART, HALF]: readonly [Place, number, number] = [[17, -50], 10.4, 12.6];
/** How those three parts are turned, in degrees: out over the shoulder, on, and back to the back, so that all of them are to be seen one by one; and before the belly, where its eyes can have a look at it. */
const [BEHIND, BEFORE] = [[-32, 25, 116], [119, 148, 198]] as const;
/** The window of the workshop, with a round top. */
const GLASS = "M126 -22V-58C126 -100 212 -100 212 -58V-22Z";

/** Changelog: a new arm, in another colour, with a joint more. At last it can reach that place. */
export const theNewArm: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, wash, rim, shell, steel, steelDark, screen, plate, floor, shine, falls, glass, pale, near, farSign, behind, dusk, TAU } = kit;
  const [body, bodyDark] = [wash(ink.amber, 0.66, 0.64), wash(ink.amber, 0.96, 0.46)];
  const [fresh, freshDark] = [wash(ink.pink, 0.8, 0.8), wash(ink.pink, 1, 0.54)];
  const eyeInk = light ? "#a8ecf6" : wash(ink.cyan, 1, 1);

  /** A hand with three fingers and a thumb. `each` says how far each of them is stretched. */
  const hand = (g: Pen, place: Place, turn: number, colour: string, each: readonly number[]) => at(g, ...place, turn, 1, () => {
    for (const [i, out] of each.entries()) {
      const a = -Math.PI / 2 + (i - 1.2) * 0.5;
      const long = 3.4 + 4 * out;
      line(g, rim, 3.4, `M0 0L${long * Math.cos(a)} ${long * Math.sin(a)}`);
      line(g, colour, 2.1, `M0 0L${long * Math.cos(a)} ${long * Math.sin(a)}`);
    }
    oval(g, rim, 0, 0, 3.9);
    oval(g, colour, 0, 0, 3.1);
  });
  const tubes = (g: Pen, places: readonly Place[], colour: string, joint: string) => {
    for (const [ink0, wide] of [[rim, 6.4], [colour, 4.8]] as const) line(g, ink0, wide, `M${places.join("L")}`);
    for (const place of places.slice(0, -1)) { oval(g, rim, ...place, 4); oval(g, joint, ...place, 3.2); }
  };
  /** The robot: head and belly are one, round as an apple, and it is turned to the left. */
  const egg = (g: Pen, taps: number, breath: number, face: () => void) => {
    for (const [x, up] of [[-8, taps], [9, 0]] as const) {
      line(g, rim, 6.4, `M${x} -13V-5`);
      line(g, steel, 4.8, `M${x} -13V-5`);
      at(g, x + 3, 0, 0.3 * up, 1, () => plate(g, steelDark, "M-12 0Q-12 -5.4 -4 -5.6T3 0Z", 0.8));
    }
    plate(g, body, `M${-24 - breath} -41C${-24 - breath} -58 -14 -70 1 -70C16 -70 ${26 + breath} -58 ${26 + breath} -41C${26 + breath} -24 15 -12 1 -12C-13 -12 ${-24 - breath} -24 ${-24 - breath} -41Z`, 1.1);
    fill(g, bodyDark, "M-20.6 -28Q0 -20 22.6 -28C18.4 -18 10.4 -12.6 1 -12.6C-8.4 -12.6 -16.4 -18 -20.6 -28Z");
    // A handle on the top, for whoever has to carry it to the bench.
    line(g, rim, 3.4, "M-5 -69.6V-75H7V-69.6");
    line(g, steel, 1.8, "M-5 -69.6V-75H7V-69.6");
    plate(g, screen, "M-17.6 -47C-18.6 -60 -14 -66 -5 -66C4 -66 6 -60 5 -47C4.6 -43 -17 -43 -17.6 -47Z", 0.8);
    face();
  };
  const bench = (g: Pen) => {
    plate(g, wash(ink.violet, 0.5, 0.42), "M-34 0V-27H-27V0ZM27 0V-27H34V0Z", 0.8);
    plate(g, wash(ink.violet, 0.5, 0.42), "M-28 -13H28V-9H-28Z", 0.8);
    plate(g, shell, "M-40 -31H40V-26.4H-40Z", 0.9);
    // The old one has earned its rest.
    tubes(g, [[-32, -34.6], [-13, -36.4], [6, -34.4]], steel, steelDark);
    hand(g, [7, -34.4], 1.7, steelDark, [0.1, 0.4, 0.2, 0.3]);
    plate(g, wash(ink.pink, 0.8, 0.7), "M-23 -11.8V-20H-9V-11.8Z", 0.7);
    line(g, rim, 1.2, "M-19 -20v-2.6h6v2.6");
  };
  /** Its lamp: a foot, a knee and a shade, and the shade looks at what lies there. */
  const lamp = (g: Pen) => {
    line(g, steelDark, 2, "M28 -32L20 -55L38 -71");
    oval(g, steelDark, 20, -55, 2.2);
    plate(g, steelDark, "M21 -31Q22 -34 28 -34T35 -31Z", 0.7);
    at(g, 41, -70, -0.42, 1, () => {
      plate(g, wash(ink.cyan, 0.84, 0.6), "M-4 -7H4L10 5H-10Z", 0.9);
      fill(g, glass(tone(0.16, ink.wall), "#ffe3ad"), "M-8.6 5H8.6Q7 8.6 0 8.6T-8.6 5Z");
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          dusk(g, GLASS, [-90, -22]);
          g.save();
          g.clip(new Path2D(GLASS));
          fill(g, pale, "M120 -22V-39H142V-46H166V-34H190V-52H214V-22Z");
          farSign(g, ink.pink, "M131 -36V-25M135 -36V-25", 1.5);
          farSign(g, ink.amber, "M196 -46H208V-36H196Z", 1.5);
          farSign(g, ink.cyan, "M174 -32.6l-4 4.4h5l-3.4 4.4", 1.5);
          g.restore();
          line(g, near, 3.4, GLASS);
          line(g, near, 1.7, "M154 -88V-22M184 -88V-22M127 -48H211");
          line(g, near, 4.4, "M121 -20H217");
        }, [-330, 260]);
        floor(g);
        at(g, BENCH, -0.6, 0, 1, () => bench(g));
        shine(g, BENCH + 43, -62, 40);
        at(g, BENCH + 41, -70.6, -0.42, 1, () => falls(g, 0, [5, 9.6], 62));
        at(g, BENCH, -0.6, 0, 1, () => lamp(g));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          g.save();
          g.clip(new Path2D(GLASS));
          // A crane that one does not see brings a door across the yard, and takes the next one back.
          const x = 169 - 66 * Math.cos((t / 60) * TAU);
          at(g, x, -100, 0.05 * often(9), 1, () => {
            line(g, near, 1, "M0 0V33M0 33l-7 7M0 33l7 7");
            fill(g, near, "M-11 40H4L12 50V66H-11Z");
            fill(g, pale, "M-7.6 43H2.6L7.6 50H-7.6Z");
          });
          g.restore();
          line(g, near, 1.7, "M154 -88V-22M184 -88V-22M127 -48H211");
        }, [-330, 260]);

        const looks = smooth((s - LEAVES_OFF) / (LOOKS - LEAVES_OFF)) * (1 - smooth((s - HAS_SEEN) / (GOES_ON - HAS_SEEN)));
        const scratches = 1 - smooth(looks / 0.36);
        /** Three strokes in two seconds, and so a whole number of them in a round. */
        const strokes = s * TAU * 1.5;
        const rubs = scratches * Math.sin(strokes);
        const bliss = smooth((scratches - 0.5) / 0.4);
        const amazed = smooth((looks - 0.7) / 0.3);
        const leans = -0.05 * bliss + 0.02 * rubs;

        at(g, ROBOT, -0.8, 0, 1.12, () => at(g, 0, 0, leans, 1, () => {
          // The old arm, on the side that is turned away.
          const own: Place = [-29, -25 + 1.4 * often(9) - 2 * amazed];
          const from: Place = [-20, -44];
          tubes(g, [from, elbow(from, own, HALF, [-1, 0.2]), own], steel, steelDark);
          hand(g, own, 3 - 0.5 * amazed, steelDark, [0.4, 0.5, 0.4, 0.3]);
          egg(g, Math.max(0, scratches * Math.sin(strokes * 2)), 0.4 * often(14), () => {
            const open = blinks(t, 15.8);
            for (const x of [-12.4, -2.4]) {
              const [ex, ey] = [x - 1 * amazed, -55 + 0.6 * amazed];
              if (bliss > 0.5) line(g, eyeInk, 1.9, `M${ex - 3} ${ey + 1}q3 ${-3.4 * bliss} 6 0`);
              else oval(g, eyeInk, ex, ey, 2.4 + 1 * amazed, Math.max(0.6, (2.8 + 1.2 * amazed) * open * (1 - 0.8 * bliss)));
              if (amazed > 0.5) oval(g, screen, ex - 0.2, ey + 1.7, 1.3);
            }
            if (bliss > 0.5) line(g, eyeInk, 1.5, "M-10 -49.6q3 2.8 6 0");
            else oval(g, eyeInk, -7.6, -49, 1.5 + 0.4 * amazed, 1.2 + 0.7 * amazed);
          });
          // The new one goes up over the shoulder and has a joint left for the way down.
          const turns = BEHIND.map((angle, i) => ((angle + (BEFORE[i] - angle) * looks + [2, 5, 15][i] * rubs + [2, 3, 3][i] * looks * often(11, i)) * TAU) / 360);
          const places: Place[] = [SHOULDER];
          for (const a of turns) { const [x, y] = places[places.length - 1]; places.push([x + PART * Math.cos(a), y + PART * Math.sin(a)]); }
          tubes(g, places, fresh, freshDark);
          // Somebody has forgotten to take the ticket off.
          at(g, ...SHOULDER, 0.24 * often(26) + 0.1 * rubs, 1, () => { line(g, rim, 0.7, "M0 3V8"); plate(g, shell, "M-2.6 9.4L0 7.4L2.6 9.4V15.6H-2.6Z", 0.6); });
          // Where it goes to and fro.
          if (bliss > 0.05) line(g, wash(ink.amber, 1, 0.8), 1.2, `M39.4 ${-44 + 1.6 * rubs}q1.6 3.4 -.4 6.8M34.4 ${-35 + 1.6 * rubs}q.6 2.6 -1.4 5`);
          const wrist = turns[2] + Math.PI / 2 + 0.9 * scratches;
          hand(g, places[3], wrist, fresh, [0, 1, 2, 3].map((i) => 0.9 - 0.75 * momentOf(s, [14.3 + i * 0.62], 0.3, 0.2) - 0.35 * scratches * (0.6 + 0.4 * Math.sin(strokes + i))));
        }));
      },
    },
  };
};
