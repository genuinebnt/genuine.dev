import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix as blend } from "../../paint";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { streetLamp } from "../../streetLamp";
import { quietEve } from "./quietEve";

const [DRAGON, WALL, LAMP, SIZE] = [24, -19, 102, 1.24] as const;
/** How long each half of an arm is. */
const ARM = 9.4;
/** Seconds of every twenty: hops for joy until the lamp fails, sits down again, sighs; then the lamp tries once, and goes on. */
const [FAILS, SITS, SIGHS, TRIES, NOW] = [6.4, 7.8, 11.4, 17.8, 19.3] as const;
/** It leaves the wall a little after the light has come, and at 0 it is as high as it gets. */
const HOP = 0.9;

/** Follow: in full costume on the garden wall since two o'clock. They may go as soon as the street lamp is on, and that lamp is old. */
export const nowAtLast: MakeOwnPage = (look) => {
  const { light } = look;
  const { eve, leaf, flying, pick, ink, lamp, burns, shine } = quietEve(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, window, behind } = farAway(look, { day: [108, 98, 122], night: [150, 142, 178] });
  const [red, redDark, redLight] = [pick("#d0564a", "#b34d47"), pick("#a63f3c", "#8a3a3c"), pick("#e78a76", "#cb7a6c")];
  const [gold, goldDark] = [pick("#f3c75e", "#d8ac54"), pick("#d79f3c", "#b38638")];
  const [stone, stoneDark, stoneLight] = [ink(0.62, 0.46, [168, 144, 138]), ink(0.7, 0.42, [134, 110, 110]), ink(0.6, 0.52, [196, 176, 168])];
  const [pail, pailDark] = [pick("#4d7fa6", "#456f92"), pick("#38617f", "#31526c")];
  const street = streetLamp(look, lamp, true);

  /** The roofs of the street, all at home by now, and the tree in which the birds sleep. */
  const roofs = (g: Pen) => {
    fill(g, pale, "M-330 1V-30L-306 -50L-284 -32V-26H-262V-44L-240 -62L-214 -44V-22H-190V1ZM-76 1V-34H-54L-34 -51L-10 -34V-26H12V1ZM150 1V-34L172 -52L196 -34V-28H230V1ZM-222 -50V-64H-215V-44ZM-25 -42V-58H-18V-38ZM182 -46V-58H188V-40Z");
    fill(g, burns ? window([255, 200, 120], 0.34) : near, "M-246 -36h9v11h-9zM168 -30h8v10h-8zM-40 -32h9v10h-9z");
    line(g, near, 6, "M-138 1Q-136 -22 -141 -40");
    line(g, near, 3, "M-140 -34Q-152 -50 -170 -56M-141 -38Q-136 -56 -122 -66M-140 -30Q-126 -38 -106 -40");
    line(g, near, 1.4, "M-160 -52Q-166 -64 -164 -74M-132 -56Q-138 -70 -134 -80M-170 -56L-186 -56M-122 -66Q-112 -70 -108 -78M-118 -39Q-106 -50 -96 -52M-150 -46Q-148 -58 -152 -66");
  };
  const bird = (g: Pen, x: number, y: number, flaps: number) => at(g, x, y, 0, 1, () => {
    fill(g, near, "M-3.4 0C-3.4 -4 2 -5 2.6 -2.8L4.4 -2.2L2.6 -1.6C2 1 -1 1.4 -3.4 0ZM-2.6 -.8L-7 1.4L-2.4 .8Z");
    if (flaps) fill(g, near, `M-2 -2Q-3 ${-3 - 5 * flaps} -5 ${-3 - 7 * flaps}Q1 ${-3 - 5 * flaps} 1.4 -2Z`);
  });
  /** They sit close together on their branch, and make room once more for one who comes late. */
  const birds = (g: Pen, seconds: number) => {
    const away = smooth((seconds - 26) / 0.6) * (1 - smooth((seconds - 33.4) / 0.6));
    for (const [i, x] of [-181, -174.6, -168].entries()) bird(g, x - 2.6 * away * (1 - i * 0.3), -57.4 - Math.abs(Math.sin((seconds / 60) * TAU * 15 + i)) * 0.7, 0);
    const k = Math.max(0, Math.min(1, (seconds - 26) / 8));
    const round = smooth(k) * TAU;
    bird(g, -160.6 + 34 * Math.sin(round) * (1 - 0.3 * Math.cos(round)), -55 - 12 * (1 - Math.cos(round)), k > 0 && k < 1 ? 0.5 + 0.5 * Math.sin(seconds * 30) * Math.min(1, 8 * k, 8 * (1 - k)) : 0);
  };

  const wall = (g: Pen) => {
    fill(g, stone, `M-56 1V${WALL + 4}H78V1Z`);
    line(g, stoneDark, 0.7, "M-56 -9.4H-20M-8 -9.4H40M52 -9.4H78M-56 -4H-34M-22 -4H16M30 -4H78M-38 -15V-9.4M-14 -9.4V-4M8 -15V-9.4M22 -9.4V-4M46 -15V-9.4M62 -9.4V-4M-30 -4V1M0 -4V1M36 -4V1M70 -15V-9.4");
    fill(g, stoneLight, `M-60 ${WALL + 4.4}V${WALL + 0.6}Q-59 ${WALL} -57 ${WALL}H79Q81 ${WALL} 81 ${WALL + 0.6}V${WALL + 4.4}Z`);
    line(g, stoneDark, 0.6, `M-28 ${WALL + 0.4}V${WALL + 4}M4 ${WALL + 0.4}V${WALL + 4}M47 ${WALL + 0.4}V${WALL + 4}`);
  };

  /** What the lamp gives, from the first glimmer, 0, to 1. */
  const lightOf = (g: Pen, on: number) => {
    shine(g, LAMP, -57 * SIZE, 27, 1.2, on);
    if (!light) haze(g, LAMP - 26, -34, 62, 32, 0, `rgb(${lamp})`, 0.17 * on);
    at(g, LAMP, 0, 0, SIZE, () => {
      const [r, gr, b] = light ? blend([226, 232, 240], [255, 214, 120], on) : blend([84, 74, 78], [255, 231, 172], on);
      fill(g, `rgb(${Math.round(r)},${Math.round(gr)},${Math.round(b)})`, "M-3 -52.8L-4 -60.6h8L3 -52.8z");
      line(g, pick("#4c4a57", "#3c3a46"), 0.6, "M0 -60.6V-52.8");
    });
  };

  type Waits = { stands: number; bends: number; flies: number; cheers: number; props: number; kicks: number; swishes: number; gaze: Place; open: number; laughs: number; brows: number; sinks: number };
  /** A dragon of about six years, on the top of the wall at 0, 0. */
  const dragon = (g: Pen, { stands, bends, flies, cheers, props, kicks, swishes, gaze, open, laughs, brows, sinks }: Waits) => {
    // Before every hop it goes down in its knees, and in the air it is as long as it can.
    const hip = -3.6 - 10 * stands + 4.4 * bends - 2.2 * flies;
    const top = hip - 16.4 + 1.6 * sinks;
    // The tail lies along the wall, and its tip cannot keep still.
    const [tx, ty] = [-33 + 3 * swishes * stands, -5 - 5 * Math.max(0, swishes) - (9 + 6 * swishes) * stands];
    const [mx, my] = [-19, -0.6 + 1.5 * stands * swishes - 3 * stands];
    fill(g, redDark, `M-3 ${hip - 5}Q${mx} ${my - 4.6} ${tx} ${ty}Q${mx - 2} ${my + 3} -2 ${hip + 3.4}Z`);
    for (const k of [0.36, 0.56, 0.75]) {
      const [x, y] = mix(mix([-3, hip - 5], [mx, my - 4.6], k), mix([mx, my - 4.6], [tx, ty], k), k);
      fill(g, gold, `M${x - 2.6} ${y + 0.8}L${x - 1.4} ${y - 4}L${x + 2.4} ${y + 0.4}Z`);
    }
    at(g, tx, ty, 0.5 + 0.5 * swishes, 1, () => fill(g, gold, "M2 1.6L-5.4 1.6L-3 -1.2L-6 -5L1.4 -2.4Z"));
    fill(g, red, `M-6.6 ${top - 1.4}Q0 ${top - 4} 6.6 ${top - 1.4}C11.4 ${top + 6} 11.6 ${hip - 2} 9 ${hip + 3}Q0 ${hip + 5.6} -9 ${hip + 3}C-11.6 ${hip - 2} -11.4 ${top + 6} -6.6 ${top - 1.4}Z`);
    fill(g, gold, `M-4.4 ${top}H4.4C7 ${top + 6} 7 ${hip - 1} 5 ${hip + 3}Q0 ${hip + 4.4} -5 ${hip + 3}C-7 ${hip - 1} -7 ${top + 6} -4.4 ${top}Z`);
    line(g, goldDark, 0.7, `M-5.6 ${top + 5}Q0 ${top + 6.6} 5.6 ${top + 5}M-6 ${top + 10}Q0 ${top + 11.6} 6 ${top + 10}M-5.8 ${top + 15}Q0 ${top + 16.6} 5.8 ${top + 15}`);
    for (const side of [-1, 1]) {
      const foot = mix([side * 5.6 + 2 * kicks * side, 8.6 - 1.6 * Math.max(0, kicks * side)], [side * (5.4 + 0.8 * bends), -2.4 + 0.8 * flies], stands);
      line(g, side > 0 ? redDark : red, 6.4, `M${side * 5} ${hip + 1}Q${side * (5.2 + 7 * bends)} ${(hip + 1 + foot[1]) / 2} ${foot}`);
      fill(g, red, `M${foot[0] - 4.6} ${foot[1] + 2.4}Q${foot[0] - 4.6} ${foot[1] - 2.6} ${foot[0]} ${foot[1] - 2.6}T${foot[0] + 4.6} ${foot[1] + 2.4}Z`);
      fill(g, gold, [-3, 0, 3].map((x) => `M${foot[0] + x - 1.3} ${foot[1] + 2.4}l1.3 -2.4l1.3 2.4Z`).join(""));
    }
    at(g, 0, top - 1.4, -0.05 * props + 0.06 * cheers * swishes, 1, () => {
      head(g, { skin: skins.brown, hair: "crop", ink: pick("#2f2428", "#3a3036") }, { gaze, open, laughs, brows });
      const x = 2.2 * gaze[0];
      for (const side of [-1, 1]) fill(g, gold, `M${side * 4 - x * 0.4} -19Q${side * 6.4 - x * 0.4} -22 ${side * 10 - x * 0.4} -24.4Q${side * 10.4 - x * 0.4} -20 ${side * 8.6 - x * 0.4} -16Z`);
      fill(g, gold, `M${-x * 0.6 - 2.6} -20L${-x * 0.6} -25.4L${-x * 0.6 + 2.6} -20Z`);
      // The hood goes all round the face.
      fill(g, red, `M0 -21.4C-14.6 -21.4 -14 1.6 -6 2.4H6C14 1.6 14.6 -21.4 0 -21.4ZM${x} -16.4C${9.6 + x * 0.7} -16.4 ${8.6 + x * 0.7} 0 ${x * 0.6} 0S${-9.6 + x * 0.7} -16.4 ${x} -16.4Z`);
      line(g, redLight, 1, `M${-7 + x * 0.6} -13.6Q${-4 + x * 0.8} -16.6 ${x} -16.6T${7 + x * 0.6} -13.6`);
    });
    const [left, right]: readonly Place[] = [mix([-6.4, hip - 5], [-15, top - 15], cheers), mix(mix([6.4, hip - 5], [8.4, top - 3.4], props), [15.6, top - 15], cheers)];
    const rim = mix([0, hip - 7.6], [right[0], right[1] + 8.4], cheers);
    at(g, ...rim, 0.16 * cheers * swishes, 1, () => {
      line(g, pailDark, 1, "M-6 0C-6 -10.6 6 -10.6 6 0");
      oval(g, pailDark, 0, 0, 6.6, 1.7);
      fill(g, pail, "M-6.6 0Q0 3 6.6 0L5.2 9.4Q0 11 -5.2 9.4Z");
      line(g, pick("#a9c6da", "#88a6bc"), 0.8, "M-6.6 0Q0 3 6.6 0");
    });
    // The near arm lies in front of a costume of its own colour, so it has an edge.
    const nearElbow = elbow([-7.6, top + 2], left, ARM, [-1, 0.5]);
    arm(g, redDark, 6.8, skins.brown, [-7.6, top + 2], nearElbow, left);
    arm(g, red, 5.6, skins.brown, [-7.6, top + 2], nearElbow, left);
    arm(g, redDark, 5.6, skins.brown, [7.6, top + 2], elbow([7.6, top + 2], right, ARM, [1, 0.5]), right);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => roofs(g));
        eve(g, [], [], [-150, 210, 22]);
        at(g, LAMP, 0, 0, SIZE, () => street(g));
        wall(g);
        leaf(g, 62, WALL - 0.4, 2);
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => {
          flying(g, seconds, [[0, -70, -84, 6.8, -1], [0.06, -66, -72, 5, -1], [0.55, -90, -82, 5.8, 1]]);
          birds(g, seconds);
        });
        const t = seconds % 20;
        const early = t > 19 ? t - 20 : t;
        const on = Math.max(0.14 + 0.03 * often(130), t < FAILS + 0.2 ? 1 - 0.86 * smooth((t - FAILS) / 0.1) : 0, 0.6 * momentOf(t, [FAILS + 0.35], 0.1, 0.1), 0.75 * momentOf(t, [TRIES], 0.16, 0.1), 0.14 + 0.86 * smooth((t - NOW) / 0.14));
        lightOf(g, on);
        const hops = early > -HOP / 2 && early < HOP * 5.5 ? Math.abs(Math.cos((Math.PI * early) / HOP)) : 0;
        const isUp = early < 0 ? smooth((early + 0.62) / 0.3) : 0;
        const stands = Math.max(isUp, t < 19 ? 1 - smooth((t - SITS) / 0.9) : 0);
        const cheers = Math.max(isUp, t < 19 ? 1 - smooth((t - FAILS - 0.9) / 0.8) : 0);
        const isHopping = early > -HOP / 2 && early < HOP * 5.5;
        const bends = isHopping ? (1 - hops) ** 2 : early < 0 ? smooth((early + 0.78) / 0.3) : t < 19 ? 1 - smooth((early - HOP * 5.5) / 0.3) : 0;
        const sighs = momentOf(t, [SIGHS], 1.6, 0.6);
        const props = momentOf(t, [SITS + 1.6], TRIES - SITS - 1.8, 0.6);
        const hopes = momentOf(t, [TRIES + 0.1], 3, 0.2);
        const atUs = momentOf(t, [14], 1.8, 0.4);
        const joy = Math.max(isUp, t < 19 ? 1 - smooth((t - FAILS - 0.2) / 0.4) : 0);
        at(g, DRAGON, WALL - 9 * hops, 0, 1, () =>
          dragon(g, {
            stands,
            bends: stands * bends,
            flies: hops * hops,
            cheers,
            props: props * (1 - cheers),
            kicks: (1 - stands) * (1 - 0.6 * sighs) * often(33),
            swishes: joy * often(60) + (1 - joy) * often(21),
            gaze: mix([0.9, -0.7], [0.05, 0.2], Math.max(atUs, 0.7 * sighs)),
            open: blinks(t, 9.6) * (1 - 0.9 * sighs),
            laughs: joy,
            brows: 1.4 * joy + 1.4 * hopes - 0.6 * sighs,
            sinks: sighs,
          }),
        );
      },
    },
  };
};
