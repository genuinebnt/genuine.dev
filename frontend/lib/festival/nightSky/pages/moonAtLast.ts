import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { quietNight } from "./quietNight";

/** Where the two heads lie: the one who will wake up is in front, and the one who only snores behind. */
const [WAKES, SNORES, TORCH] = [{ x: 4, y: -13 }, { x: 50, y: -28 }, -40];
/** The moon where it stands over the hill, how large it is, how far below that it begins, and the hill, on the other side of the water. */
const [MOON, R, BEHIND] = [{ x: -92, y: -58 }, 17, 42];
const HILL = "M-170 -5C-152 -20 -132 -31 -112 -32C-88 -33 -70 -28 -50 -17Q-34 -9 -8 -5";
/** Twenty seconds: it comes up; a cloud has it; somebody looks whether it is there yet; and sleeps again. */
const [ROUND, RISES, IS_UP, CLOUD, OPEN, SHUT] = [20, 0, 6.4, 11.4, 13.4, 17.6];
/** So far it has gone at the beginning. */
const BEGINS = 6.6;

/** Follow: they have waited for the moon the whole evening. There it is at last, and both of them are asleep. */
export const moonAtLast: MakeOwnPage = (look) => {
  const { light, ink, ground, others, fullMoon, moonlight, burns, lamp, pick, pale, near, behind, dark, wood, woodDark } = quietNight(look);
  const { skinOf, hairOf, face } = faces(look, { ink, dark, lamp });
  const [own, asleep] = [skinOf("dark"), skinOf("fair")];
  const [black, ginger] = [hairOf([52, 44, 50]), hairOf([204, 116, 62])];
  const bagOf = (colour: Rgb) => ({ bag: ink(0.92, 0.7, colour), deep: ink(0.94, 0.54, colour.map((v) => v * 0.76)), soft: ink(0.7, 0.56, colour) });
  const snoring = ink(0.92, 0.5, [92, 42, 50]);
  const [orange, blue] = [bagOf([238, 118, 52]), bagOf([96, 128, 172])];

  /** Somebody in a sleeping bag, 92 long, on the back, the head raised a little: the hood is round the face, and at the other end two toes stand up. */
  const bag = (g: Pen, { bag: colour, deep, soft }: ReturnType<typeof bagOf>, breath: number, toes: number, inside: () => void) => {
    const top = -6.4 - 2.4 * breath;
    fill(g, colour, `M-6 14.6C-16 14 -18 4 -15 -4C-12 -13 0 -17 10 -12C24 ${top - 1} 40 ${top + 1} 54 -3C62 0 66 ${-3 - toes} 72 ${-4 - toes}C78 ${-4 - toes} 80 2 79 9Q78.6 14.6 73 14.6Z`);
    // Its seams.
    line(g, deep, 0.9, `M19 13.4Q14 3 18.6 ${top - 1.4}M35 13.4Q30.6 4 34 ${top + 0.6}M50 13.4Q46.6 6 49 -3.6M64 13.4Q61.6 7 63.4 ${-1.6 - 0.6 * toes}`);
    line(g, soft, 1.2, `M24 ${top + 4}Q28 ${top + 3} 31 ${top + 4.4}M39.6 ${top + 5.6}Q43 ${top + 5.4} 46 ${top + 7}`);
    // The hood, and its lining.
    oval(g, deep, -2.4, -1, 14, 14.4);
    oval(g, colour, -3, -1.2, 13.4, 13.8);
    oval(g, deep, -1.4, -0.8, 10.8, 11.2);
    g.save();
    g.beginPath();
    g.ellipse(-1.4, -0.8, 10.4, 10.8, 0, 0, TAU);
    g.clip();
    inside();
    g.restore();
    line(g, colour, 2.4, "M-11.6 3.6A10.8 11.2 0 0 0 9 4");
  };

  /** The jetty: its planks, its posts, and what is under it. */
  const jetty = (g: Pen) => {
    fill(g, ink(0.62, 0.5, [150, 112, 84]), "M-68 -.6L-46 -17H112L136 -.6Z");
    line(g, woodDark, 0.6, Array.from({ length: 12 }, (_, i) => `M${-53.6 + i * 16.4} -.8L${-35.8 + i * 13.2} -16.6`).join(""));
    fill(g, wood, "M-68 -1H136V2H-68Z");
    for (const [x, high] of [[-64, 20], [130, 16]] as const) {
      fill(g, woodDark, `M${x - 2.8} 1V${-high}H${x + 2.8}V1Z`);
      oval(g, wood, x, -high, 2.8, 1.2);
    }
    line(g, pick("#d8c49c", "#8a7a5e"), 1.4, "M-67 -13Q-64 -11 -61 -13M-67 -10.6Q-64 -8.6 -61 -10.6");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-20Q-270 -36 -220 -24Q-180 -14 -150 -5H60V0ZM60 0V-14Q120 -34 170 -24Q200 -20 230 -30V0Z");
        });
        ground(g, light ? [170, 142, 118] : [96, 78, 72]);
      },
      moves: (g, t) => {
        const s = (t + BEGINS) % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const hidden = smooth((s - CLOUD - 0.6) / 1.6);
        const isUp = smooth((s - RISES) / (IS_UP - RISES));
        const height = MOON.y + BEHIND * (1 - isUp);
        behind(g, () => {
          g.save();
          // What is behind the hill.
          g.clip(new Path2D(`${HILL}H40V-140H-290V-5Z`));
          g.globalAlpha = 1 - hidden;
          if (!light) glow(g, MOON.x, height, 38, moonlight, 0.5 * isUp);
          at(g, MOON.x, height, 0, 1, () => fullMoon(g, R));
          g.restore();
          fill(g, near, HILL);
          // Two old trees on its top, so that one sees how large the moon is.
          for (const [x, y, size] of [[-122, -31, 1], [-70, -27, 0.7]] as const) at(g, x, y, 0, size, () => {
            line(g, near, 2.2, "M0 2V-10");
            for (const [dx, dy, r] of [[-5, -12, 5.6], [5, -11.6, 5.2], [0, -17, 6.4]] as const) oval(g, near, dx, dy, r, r * 0.82);
          });
          // The cloud that has it comes from the right, and is gone to the left before it is needed again.
          const drifts = 59 - 11.2 * ((s - CLOUD + 4.4 + ROUND) % ROUND);
          g.globalAlpha = smooth((s - CLOUD + 2.4) / 2) * (1 - smooth((s - 18.4) / 1.4));
          at(g, MOON.x + drifts, MOON.y + 3, 0, 1, () => fill(g, near, "M-44 8Q-46 0 -34 -1Q-32 -12 -18 -10Q-12 -20 2 -17Q14 -19 18 -9Q32 -11 34 0Q46 1 44 8Q0 12 -44 8Z"));
          g.globalAlpha = 1;
          // What of the moon lies on the water.
          for (const [i, wide] of [22, 30, 18, 26].entries()) {
            g.globalAlpha = (1 - hidden) * isUp * (0.7 + 0.3 * often(11, i * 2));
            line(g, light ? near : `rgb(${moonlight})`, 1.2, `M${MOON.x - wide / 2 + 3 * often(9, i)} ${-4 + i}h${wide}`);
          }
          g.globalAlpha = 1;
        });
        jetty(g);
        others(g, [[-196, -80], [-30, -84], [20, -72], [52, -88], [96, -64], [140, -82], [176, -70], [204, -86]], t);
        // The torch lies on the planks, and somebody has forgotten it is on.
        if (burns) {
          const beam = g.createLinearGradient(TORCH, 0, TORCH + 74, 0);
          for (const [share, alpha] of [[0, light ? 0.5 : 0.42], [0.5, 0.2], [1, 0]] as const) beam.addColorStop(share, `rgba(${light ? [255, 207, 116] : lamp},${alpha})`);
          fill(g, beam, `M${TORCH + 6} -8L${TORCH + 74} -32V-2H${TORCH + 6}Z`);
        }
        const awake = momentOf(s, [OPEN], SHUT - OPEN, 0.5);
        /** Each breath goes up a little way over the nose, and is gone. */
        const snores = ({ x, y }: typeof SNORES, late: number, much: number) => {
          const p = ((t / 60) * 14 + late) % 1;
          g.globalAlpha = smooth(p / 0.2) * (1 - smooth((p - 0.5) / 0.4)) * much;
          line(g, pick("rgba(130,148,192,.8)", "rgba(206,216,240,.5)"), 1.5, `M${x + 3} ${y - 17 - 9 * p}q2.6 -2.4 .6 -4.6t.6 -4.6`);
          g.globalAlpha = 1;
        };
        const breath = (late: number) => 0.5 + 0.5 * Math.sin((t / 60) * TAU * 14 + late);
        at(g, SNORES.x, SNORES.y, 0, 1, () => bag(g, blue, 1.6 * breath(0), 0, () => at(g, -1.4, -0.4, -0.28, 1, () => {
          oval(g, ginger, 0, -3, 10.6, 9.8);
          const { x, mouth } = face(g, asleep, ginger, { turn: 0.25, open: 0, down: 0.3, lift: 0.3 + 0.6 * breath(0), smile: 0 });
          fill(g, ginger, "M-9 -.6C-10 -10 10 -10 9 -.6Q6 -5.6 1 -5Q-4 -4.4 -5 -5.6Q-8 -4 -9 -.6Z");
          oval(g, snoring, x, mouth + 1.2, 1.5 + 0.6 * breath(0), 0.8 + 1.4 * breath(0));
        })));
        snores(SNORES, 0, 1);
        // The other one lifts its head and looks over there. Nothing yet.
        const looks = smooth((s - OPEN - 0.3) / 0.7) * (1 - smooth((s - SHUT + 0.6) / 0.6));
        const sighs = momentOf(s, [15.6], 1.4, 0.5);
        const lies = { x: WAKES.x, y: WAKES.y - 3 * awake };
        at(g, WAKES.x, WAKES.y, 0, 1, () => bag(g, orange, 1.4 * breath(1.7) * (1 - awake) + 1.6 * sighs, 0, () => at(g, -1.4, -2.2 * awake, -0.2 - 0.12 * looks, 1, () => {
          oval(g, black, 0, -3, 10.8, 9.8);
          const { x, mouth } = face(g, own, black, { turn: 0.3 - 1.2 * looks, down: 0.3 - 1.3 * looks, open: smooth((awake - 0.3) / 0.3) * (0.7 + 0.3 * looks), lift: 0.2 + 1.2 * looks, smile: 0.4 - 1.2 * looks, r: 1.6 });
          if (awake < 0.9) oval(g, snoring, x, mouth + 0.8, (1.4 + 0.5 * breath(1.7)) * (1 - awake), (0.9 + 1.2 * breath(1.7)) * (1 - awake));
          fill(g, black, "M-9.4 -1C-10.4 -10.6 10.4 -10.6 9.4 -1Q7 -6.4 0 -6.8Q-7 -6.4 -9.4 -1Z");
        })));
        snores(lies, 0.5, 1 - awake);
        at(g, TORCH, -4.4, 0, 1, () => {
          fill(g, ink(0.86, 0.62, [214, 74, 66]), "M-15 -2.4H0V2.4H-15Z");
          fill(g, ink(0.6, 0.6, [130, 142, 172]), "M0 -2.6L6 -4.4V4.4L0 2.6Z");
          fill(g, burns ? (light ? "#ffcf74" : "#fff0c8") : pick("#eef2f9", "#59607c"), "M6 -4.2H7.6V4.2H6Z");
        });
      },
    },
  };
};
