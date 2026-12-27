import type { MakeOwnPage } from "../../costume";
import { tapered } from "../../flowing";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { aloft, reaches } from "./aloft";

/** Three times a minute. */
const ROUND = 20;
/** Seconds of a round: the sparrow sees the crumbs, and it comes back. */
const [OFF, HOME] = [6, 13.4];
/** The meadow, where the basket hangs over it, and how far it goes up without a sparrow. */
const [GRASS, HANGS, UP] = [-4.4, { x: 50, y: -8 }, 8];
/** The rim of the basket from where that hangs, and the place of the sparrow on it. */
const [RIM, PERCH]: readonly [number, Place] = [-12, [15.4, -13]];
const CRUMBS: Place = [117, GRASS];
/** The sparrow, as long as it is not on the rim. */
const FLIGHT = waypoints([[OFF, HANGS.x + PERCH[0], HANGS.y + PERCH[1]], [OFF + 0.7, 88, -30], [OFF + 1.6, ...CRUMBS], [HOME - 1.5, ...CRUMBS], [HOME - 0.8, 92, -31], [HOME, HANGS.x + PERCH[0], HANGS.y + PERCH[1] - UP]]);

/** One series: when pigs fly. Everything has been thrown out, and the basket still hangs only a hand over the ground, for on its rim sits a sparrow. */
export const whenPigsFly: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, plate, bank, turf, keel, pale, near, behind, burns, shed } = aloft(look);
  const [back, front] = [bank(9, 12, false), bank(14, 8, true, -30)];
  const [pink, pinkDark, blush] = [tone(light ? 0.5 : 0.88, light ? [240, 148, 146] : [238, 180, 176]), tone(light ? 0.8 : 0.66, [224, 128, 130]), wash([222, 104, 110], 0.6, 0.6)];
  const hoof = wash([158, 96, 92], 0.9, 0.62);
  const [leather, leatherDark] = [wash([146, 98, 70], 0.86, 0.72), wash([124, 80, 58], 1, 0.56)];
  const [wicker, wickerDark] = [wash([206, 158, 96], 0.8, 0.66), wash([176, 126, 72], 1, 0.52)];
  const [canvas, canvasDark] = [tone(light ? 0.34 : 0.62, light ? [186, 166, 134] : [186, 180, 172]), tone(light ? 0.78 : 0.4, light ? [166, 144, 110] : [150, 144, 138])];
  const [feather, featherDark, cream] = [wash([172, 124, 88], 0.92, 0.8), wash([132, 90, 64], 1, 0.6), light ? "#f7ecdf" : tone(0.78, [236, 222, 206])];
  const dark = "#2b2430";

  const sandbag = (g: Pen, x: number, y: number, size: number, lies: number) =>
    at(g, x, y, lies, size, () => {
      plate(g, canvas, "M-2.4 -11.6C-9 -10 -9.6 0 -6.6 0H6.6C9.6 0 9 -10 2.4 -11.6L3.6 -15H-3.6Z", 0.6);
      line(g, wash(ink.coral, 0.9, 0.7), 1.3, "M-2.8 -11.6H2.8");
      line(g, canvasDark, 0.6, "M-5 -3.4Q0 -1.6 5 -3.4M-3 -8Q-4.6 -6.6 -4.8 -5");
    });
  /** The sparrow on its feet at 0, 0, looking to the right, or in the air: `beats` are its wings. */
  const sparrow = (g: Pen, way: number, flies: number, beats: number, pecks: number) =>
    at(g, 0, 0, 0, 0.86, () => {
      g.scale(way, 1);
      if (flies < 0.5) line(g, featherDark, 0.7, "M-1 -2.4V0M1.2 -2.4V0M-2 0H.4M.2 0H2.6");
      at(g, 0, -4, 0.85 * pecks, 1, () => {
        fill(g, featherDark, "M-4 -1.4L-11 1L-10.4 2.8L-3.6 1.6Z");
        fill(g, feather, "M-6 0C-5.4 -5 0 -5.4 1.4 -6.4C1.8 -10.4 8 -10.4 7.8 -5.6C7.6 0 4 2.8 -.4 2.8C-3.6 2.8 -5.8 2 -6 0Z");
        fill(g, cream, "M7.6 -4.6C7.4 0 4 2.6 .4 2.6C3 1 3.6 -2.6 4 -4.6Z");
        fill(g, tone(light ? 0.62 : 0.5, ink.line), "M1.6 -7.2C2.4 -10.4 7.2 -10.2 7.6 -7Q4.6 -8.4 1.6 -7.2Z");
        fill(g, wash(ink.gold, 1, 0.8), "M7.4 -6.8L10.2 -5.8L7.5 -4.8Z");
        oval(g, dark, 5.4, -6.4, 0.8, 0.85);
        if (flies < 0.5) fill(g, featherDark, "M1 -3.8Q-3.4 -4.4 -7 1.4Q-1.4 1.8 1.6 -1.6Z");
        else fill(g, featherDark, `M2 -3.4Q-1 ${-6 - 9 * beats} -6 ${-5 - 11 * beats}Q-6.4 ${-2 - 3 * beats} -3.4 -1Z`);
      });
    });

  /** The large pig from the scarf upwards. `spreads` is how far its hands are up and wave, 0 to 1. Its arms are short: with both of them out it is not wider than the balloon. */
  const pig = (g: Pen, gaze: Place, spreads: number, open: number, wind: number) => {
    const [gx, gy] = [gaze[0] * 2.8, gaze[1] * 1.6];
    for (const k of [-1, 1]) {
      const rests: Place = [k * 10.6, RIM + 0.4];
      const [joint, hand] = reaches([k * 9, -14.6], mix(rests, [k * 18.6 + 1.5 * wind, -28.6 - 0.5 * wind * k], spreads), 9.1, k > 0 ? 1 : -1);
      for (const [colour, more] of [[pinkDark, 0.5], [pink, 0]] as const) fill(g, colour, tapered([[k * 9, -14.6], joint, hand], (u) => 2.7 - 0.9 * u + more));
      // A small hoof with two toes.
      at(g, hand[0], hand[1], Math.atan2(hand[0] - joint[0], joint[1] - hand[1]), 1, () => fill(g, hoof, "M-2.3 1.2C-3 -1 -2.8 -3.4 -1.5 -4.2C-.6 -4.4 -.4 -3 0 -1.6C.4 -3 .6 -4.4 1.5 -4.2C2.8 -3.4 3 -1 2.3 1.2Q0 2 -2.3 1.2Z"));
    }
    fill(g, pink, "M-12.4 -9C-13 -16.6 -8 -19.6 0 -19.6C8 -19.6 13 -16.6 12.4 -9Z");
    line(g, wash(ink.teal, 0.8, 0.72), 4.6, "M-7.6 -18Q0 -14.8 7.6 -18");
    at(g, 0, -19.6, 0.05 * gaze[0], 0.94, () => {
      // Cap, ears, face, and the goggles pushed up.
      fill(g, leather, "M-11 -7C-11.6 -22 11.6 -22 11 -7L9.4 .4H-9.4Z");
      for (const k of [-1, 1]) {
        fill(g, pinkDark, `M${k * 6} -16.6L${k * 13.4} -21.4Q${k * 14.6} -15.4 ${k * 10.6} -11.6Z`);
        fill(g, pink, `M${k * 6.6} -16L${k * 11.6} -19.4Q${k * 12.4} -15 ${k * 9.8} -12.4Z`);
      }
      oval(g, pink, 0, -6.4, 9.4, 7.8);
      line(g, leatherDark, 1.5, "M-10 -12.6Q0 -15.4 10 -12.6");
      for (const k of [-1, 1]) {
        oval(g, wash(ink.gold, 0.96, 0.74), k * 4.3 + gx * 0.2, -13.4, 3.7, 3.3);
        oval(g, light ? tone(0.4, ink.teal) : tone(0.5, ink.teal), k * 4.3 + gx * 0.2, -13.4, 2.6, 2.3);
        line(g, "#ffffff", 0.7, `M${k * 4.3 + gx * 0.2 - 1.4} -14.2l1.2 -.9`);
      }
      for (const k of [-1, 1]) oval(g, blush, k * 6.6 + gx * 0.4, -3.4 + gy * 0.5, 1.9, 1.3);
      const isHappy = spreads > 0.6;
      for (const k of [-1, 1]) {
        const x = k * 4 + gx;
        if (isHappy || open < 0.25) line(g, dark, 1.1, `M${x - 1.5} ${-7 + gy}q1.5 ${isHappy ? -2 : 1.2} 3 0`);
        else {
          oval(g, dark, x, -7.2 + gy, 1.25, 1.4 * open);
          oval(g, "#ffffff", x + 0.3, -7.8 + gy, 0.4);
        }
      }
      oval(g, pinkDark, gx * 1.2, -3 + gy, 4.2, 3);
      oval(g, blush, gx * 1.2, -3.2 + gy, 3.7, 2.5);
      for (const k of [-1, 1]) oval(g, dark, k * 1.4 + gx * 1.2, -3.2 + gy, 0.6, 0.95);
      line(g, dark, 0.8, isHappy ? `M${-2.6 + gx} ${0.4 + gy * 0.6}q2.6 2.4 5.2 0` : `M${-1.6 + gx} ${0.8 + gy * 0.6}q1.6 .7 3.2 0`);
    });
  };

  const GORES = [[-17, white], [-6, wash(ink.gold, 0.8, 0.72)], [6, white]] as const;
  /** The envelope, its mouth at 0, 0. By night one sees from outside that there is a fire in it. */
  const envelope = (g: Pen) => {
    const shape = "M-7 0C-19 -8 -24.6 -16 -23.6 -23C-21.6 -40 21.6 -40 23.6 -23C24.6 -16 19 -8 7 0Z";
    g.save();
    g.clip(new Path2D(shape));
    fill(g, wash(ink.coral, 0.84, 0.7), shape);
    for (const [i, [x, colour]] of GORES.entries()) {
      const next = GORES[i + 1]?.[0] ?? 17;
      // Every gore is widest in the middle and comes together above and below.
      fill(g, colour, `M${x * 0.29} 0Q${x * 1.36} -20 ${x * 0.16} -37H${next * 0.16}Q${next * 1.36} -20 ${next * 0.29} 0Z`);
    }
    if (!light) glow(g, 0, -4, 26, ink.lamp, 0.62);
    else if (burns) glow(g, 0, -3, 16, [255, 214, 130], 0.7);
    fill(g, light ? "rgba(62,86,116,.1)" : "rgba(8,12,36,.2)", "M9 -38C22 -28 18 -10 3 0H26V-38Z");
    g.restore();
    line(g, rim, 0.8, shape);
    // It has been mended.
    plate(g, wash(ink.teal, 0.6, 0.6), "M-15 -23.4l6.4 -1.4l1 5.8l-6.4 1.2Z", 0.5);
    line(g, rim, 0.45, "M-16 -22l1.6 -.4M-9.4 -25.6l.3 1.6M-6.8 -20.4l-1.6 .3M-13.2 -16.8l-.3 -1.6");
    plate(g, wash(ink.line, 0.4, 0.34), "M-7.4 -1.4H7.4V.8H-7.4Z", 0.5);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A harbour in the clouds: masts, and at each of them a nose.
          for (const [x, high] of [[-196, 60], [-108, 50]] as const) {
            fill(g, near, `M${x - 1.4} 4L${x - 0.6} ${-high}H${x + 0.6}L${x + 1.4} 4Z`);
            line(g, near, 0.8, `M${x - 6} ${-high + 14}H${x + 6}M${x - 4.6} ${-high + 20}H${x + 4.6}`);
          }
          fill(g, pale, "M-197 -58C-204 -67 -224 -69 -240 -66Q-252 -63 -262 -58Q-252 -53 -240 -50C-224 -47 -204 -49 -197 -58ZM-248 -63L-262 -70L-259 -58L-262 -46L-248 -53Z");
          fill(g, near, "M-232 -48.4H-212L-215 -43.6H-229Z");
        });
        back(g);
        keel(g, `M-34 ${GRASS + 2}Q-26 4 -6 5H236V${GRASS + 2}Z`, 8, 0, 1);
        turf(g, -36, 236, GRASS, 6);
        sandbag(g, 4, GRASS + 0.6, 1, 0);
        sandbag(g, 17, GRASS + 0.8, 0.84, -0.16);
        sandbag(g, 176, GRASS + 0.6, 0.94, 0.1);
        // The lunch: a cloth, a loaf that somebody has begun, and an apple.
        fill(g, light ? tone(0.3, ink.coral) : tone(0.5, ink.coral), `M101 ${GRASS + 0.6}L107 ${GRASS - 2}H132L138 ${GRASS + 0.6}Z`);
        plate(g, wash([214, 160, 92], 0.86, 0.7), `M121 ${GRASS - 1.6}Q119 -14 127 -14.6Q136 -14 135 ${GRASS - 1.6}Z`, 0.6);
        line(g, wickerDark, 0.7, "M125 -12.6l1.6 -1.6M128.4 -12.4l1.6 -1.8");
        for (const [x, y] of [[112, 0.1], [115, -0.9], [118, 0.2]] as const) oval(g, wash([190, 136, 74], 1, 0.7), x, GRASS + y, 0.8, 0.6);
        // His boots.
        for (const [x, lies] of [[150, 0], [159, 0.06]] as const) at(g, x, GRASS + 0.6, lies, 1, () => {
          plate(g, wash(ink.leaf, 0.86, 0.6), "M-3 -13H3V-4.6Q8 -4.4 8 0H-3Z", 0.6);
          line(g, wash(ink.leaf, 0.4, 0.8), 1.2, "M-2.4 -12H2.4");
        });
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // One of them swings on its rope.
        at(g, -108, -48, 0.045 * often(4), 1, () => {
          g.globalAlpha = 0.9;
          fill(g, pale, "M1 0C7 -8 24 -10 38 -7.4Q50 -4.6 59 0Q50 4.6 38 7.4C24 10 7 8 1 0ZM46 -4.6L59 -11L56.4 0L59 11L46 4.6Z");
          fill(g, near, "M15 8.6H33L30 13.2H18Z");
          g.globalAlpha = 1;
        });

        const risen = smooth((s - OFF - 0.4) / 2.6) * (1 - smooth((s - HOME - 0.1) / 2.6));
        const y = HANGS.y - UP * risen + 0.7 * often(12) - 0.8 * momentOf(s, [OFF + 0.1], 0.3, 0.3);
        const x = HANGS.x + 1.4 * often(4, 1);
        const sits = s < OFF || s >= HOME;
        const spreads = smooth((s - OFF - 1.6) / 1.2) * (1 - smooth((s - HOME + 0.2) / 0.9));
        // What lies under it is a little in its shade.
        oval(g, light ? "rgba(40,84,70,.2)" : "rgba(0,0,0,.3)", x, GRASS + 0.6, 15 - 4 * risen, 1.1);

        at(g, x, y, 0.012 * often(8, 2), 1, () => {
          line(g, rim, 0.8, `M-14 ${RIM}L-7 -42.6M14 ${RIM}L7 -42.6`);
          // The fire, and over it the large mouth that wants it.
          if (!light) shed(g, 0, -42, 40, 0.42);
          const burnsHigh = 1 + 0.16 * Math.sin((t / 60) * TAU * 86) + 0.12 * Math.sin((t / 60) * TAU * 146) + 0.5 * momentOf(s, [2.4, 17.6], 1, 0.3);
          fill(g, wash(ink.coral, 0.9, 0.96), `M-2 -38.6Q-3.6 ${-40.6 - 2 * burnsHigh} 0 ${-39.6 - 6 * burnsHigh}Q3.6 ${-40.6 - 2 * burnsHigh} 2 -38.6Z`);
          fill(g, light ? "#ffd98a" : "#fff0c2", `M-1.1 -38.6Q-1.8 ${-39.6 - 1.4 * burnsHigh} 0 ${-39.2 - 3.6 * burnsHigh}Q1.8 ${-39.6 - 1.4 * burnsHigh} 1.1 -38.6Z`);
          plate(g, wash(ink.line, 0.6, 0.4), "M-2.6 -39H2.6V-37H-2.6Z", 0.5);
          line(g, rim, 0.7, "M-8.2 -37L-2.6 -38M8.2 -37L2.6 -38");
          at(g, 0, -43.4, 0, 0.96, () => envelope(g));

          const longLook: Place = [0.95, 0.55];
          const away: Place = [-0.1, -0.7];
          const follows: Place = s > OFF && s < OFF + 1.8 ? [1, 0.7] : longLook;
          pig(g, mix(follows, away, spreads), spreads, blinks(t, 4.6), often(30));
          // The basket.
          plate(g, wicker, `M-15 ${RIM}H15L12.6 0H-12.6Z`);
          line(g, wickerDark, 0.6, "M-14 -8.4H14M-13.4 -4.4H13.4M-9.6 -11.4L-8.4 -.6M-3.6 -11.4L-3.2 -.6M3.6 -11.4L3.2 -.6M9.6 -11.4L8.4 -.6");
          line(g, wickerDark, 2.6, `M-15.4 ${RIM}H15.4`);
          // The end of the scarf hangs out over the rim, and swings.
          const swings = 1.1 * often(15);
          line(g, wash(ink.teal, 0.96, 0.6), 3.6, `M1.6 -14.2Q2.2 -10 ${1 + swings} -5.6`);
          line(g, wash(ink.teal, 0.8, 0.72), 0.7, `M${-0.1 + swings} -4.8l-.3 2M${1.3 + swings} -4.8v2.2M${2.5 + swings} -4.9l.3 2`);
          if (sits) at(g, ...PERCH, 0, 1, () => {
            const preens = momentOf(s, [2, 16.8], 1, 0.3);
            sparrow(g, 1, 0, 0, 0.3 * preens + 0.1 * momentOf(s, [4.6], 0.3, 0.12));
          });
        });
        if (!sits) {
          const [bx, by] = FLIGHT(s);
          const pecks = s > OFF + 1.6 && s < HOME - 1.5;
          const nods = Math.max(0, Math.sin((s - OFF - 1.7) * 5.2)) * smooth((s - OFF - 1.7) / 0.2);
          // It goes there looking to the right, and turns while it eats.
          const way = 1 - 2 * smooth((s - OFF - 3) / 0.24);
          at(g, bx, by, 0, 1, () => sparrow(g, Math.abs(way) < 0.16 ? 0.16 * Math.sign(way || 1) : way, pecks ? 0 : 1, Math.sin(s * 26), pecks ? 0.95 * nods : -0.2));
        }
        front(g, 5 * often(1));
      },
    },
  };
};
