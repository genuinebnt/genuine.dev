import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { branches } from "../../branches";
import { TAU, seeded, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { blinks, momentOf } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { headDown } from "./headDown";
import { quietEve } from "./quietEve";

/** Where the house stands, and where the bat hangs from its bough. */
const [HOUSE, BAT] = [52, { x: -28, y: -63 }];
/** Seconds of the minute at which it winks. The bat answers a moment later. */
const WINKS = [2, 22, 42];
const FROM = WINKS[0] + 0.7;
const [EYE, EYES_Y] = [24, -57];
/** The neighbours: x, how wide, how high up to the roof, how high the roof. */
const NEIGHBOURS = [[-296, 66, 25, 17], [-196, 58, 29, 18], [136, 64, 27, 18]] as const;

/** Changelog: a house that has dressed up. Its windows are the eyes, there are paper teeth over the door, and somebody inside has a blind to pull. */
export const houseMakesAFace: MakeOwnPage = (look) => {
  const { eve, pick, ink, burns, glass, shine } = quietEve(look);
  const { limb } = branches(look);
  const bat = headDown(look);
  const { tan } = skins(look);
  const { pale, near, window, behind, smoke } = farAway(look, { day: [104, 98, 116], night: [156, 156, 186] });
  const [wall, wallDark] = [ink(0.78, 0.56, [226, 160, 92]), ink(0.84, 0.5, [198, 126, 70])];
  const [roof, roofDark] = [pick("#6b6479", "#3a3650"), pick("#575066", "#2b2839")];
  const [frame, frameDark] = [pick("#fdf6ea", "#d9cfc2"), pick("#cdbda8", "#a3968a")];
  const pane = glass("#f9e6b8", "#ffd891");
  const paper = pick("#2e2838", "#1e1a26");
  const red = ink(0.9, 0.78, [204, 70, 70]);
  const bark = pick("#8a7d8c", "#6d667e");

  const far = (g: Pen) => {
    for (const [x, r, h] of [[-226, 15, 34], [112, 13, 30], [214, 18, 40]]) {
      oval(g, pale, x, -h + r * 0.4, r, r * 1.06);
      fill(g, pale, `M${x - 1.6} 0V${-h + r}h3.2V0Z`);
    }
    for (const [x, w, h, up] of NEIGHBOURS) {
      fill(g, near, `M${x} 1V${-h}h-4L${x + 11} ${-h - up}H${x + w - 11}L${x + w + 4} ${-h}h-4V1ZM${x + w - 22} ${-h - up + 2}v-8h6v8Z`);
      for (const [dx, wide] of [[6, 7], [19, 12], [w - 14, 7]]) fill(g, pale, `M${x + dx} -10v-9h${wide}v9Z`);
    }
    fill(g, pale, "M-330 1V-7Q-240 -9.4 -140 -7.4Q-60 -6 -10 -7Q100 -8.4 230 -7V1Z");
  };
  const house = (g: Pen) => {
    fill(g, roofDark, "M24 -84L25.4 -95.8H35L34.4 -80Z");
    fill(g, wall, "M-49 1L-50 -74.6Q0 -84 50 -74.6L49 1Z");
    line(g, wallDark, 0.7, "M-49.4 -40H-39M-49.2 -24H-26M-49 -9H-30M39 -40H49.6M27 -24H49.2M30 -9H49M-6 -68H8");
    fill(g, roof, "M-60 -74Q-34 -82 -18 -94Q0 -98 18 -94Q34 -82 60 -74Q30 -77 0 -77T-60 -74Z");
    line(g, roofDark, 0.9, "M-42 -80.4Q0 -84.6 42 -80.4M-28 -87.4Q0 -91 28 -87.4");
    // The door is the mouth, and the mat on its steps is the tongue.
    fill(g, frame, "M-23 -8V-31Q-22 -39 -14 -39H14Q22 -39 23 -31V-8Z");
    fill(g, pick("#7c3f52", "#5c3044"), "M-20 -8V-30Q-19 -36 -13 -36H13Q19 -36 20 -30V-8Z");
    line(g, pick("#653042", "#472334"), 0.8, "M0 -36V-8M-15 -12V-26H-5V-12ZM5 -12V-26H15V-12Z");
    fill(g, pick("#c9c3d2", "#5d5a70"), "M-28 -8.4H28V-3.6H-28ZM-34 -3.6H34V1H-34Z");
    line(g, pick("#a8a1b4", "#444256"), 0.7, "M-28 -3.4H28");
    fill(g, red, "M-9.6 -8.6H9.6L11 -3.8Q12.4 1 0 1Q-12.4 1 -11 -3.8Z");
    line(g, ink(0.94, 0.66, [168, 50, 58]), 0.8, "M0 -8.4V-2.4M-10.8 -3.8H10.8");
  };
  /** An eye: a window with a round piece of paper in it. `shut` is how far its blind is down. */
  const eyeAt = (g: Pen, x: number, shut: number, pulls: number) => at(g, x, EYES_Y, 0, 1, () => {
    fill(g, frame, "M-14 -10.6Q0 -13.4 14 -10.6V11H-14Z");
    fill(g, pane, "M-11.6 -8.6Q0 -10.8 11.6 -8.6V8.8H-11.6Z");
    line(g, frame, 1.1, "M0 -10V9M-11.6 -.4H11.6");
    oval(g, paper, -1.6, 1.4, 6.4);
    oval(g, frame, -3.8, -0.6, 1.8);
    if (shut > 0.02) {
      const hem = -9.6 + 18.4 * shut;
      const sags = 2.6 * shut;
      fill(g, wallDark, `M-11.6 -8.6Q0 -10.8 11.6 -8.6V${hem - sags}Q0 ${hem + sags} -11.6 ${hem - sags}Z`);
      line(g, paper, 1.5, `M-11.6 ${hem - sags}Q0 ${hem + sags} 11.6 ${hem - sags}`);
      if (pulls > 0.02) line(g, tan.skin, 2, `M-2.6 ${hem + 0.4}v-2.6M0 ${hem + 0.6}v-3M2.6 ${hem + 0.4}v-2.6`);
    }
    fill(g, frame, "M-15.6 8.8H15.6V12H-15.6Z");
    line(g, frameDark, 0.6, "M-15.6 12H15.6");
    line(g, roof, 2.6, "M-13 -13.4Q-1 -17.4 13 -14");
  });
  /** Paper, and there is a little wind. */
  const teeth = (g: Pen, t: number) => {
    line(g, frameDark, 0.6, "M-19.6 -34.6Q0 -29 19.6 -34.6");
    [-15.6, -8.8, 8.8, 15.6].forEach((x, i) => at(g, x, -31.8 - Math.abs(x) * 0.12, 0.1 * Math.sin((t / 60) * TAU * 14 + i * 0.9), 1, () => fill(g, frame, "M-3.2 0H3.2L2.6 7Q0 10.4 -2.6 7Z")));
    at(g, 0, -31.8, 0.1 * Math.sin((t / 60) * TAU * 14 + 2), 1, () => fill(g, frame, "M-4.4 0H4.4L3.8 8.6Q0 12 -3.8 8.6Z"));
  };
  const lantern = (g: Pen) => {
    line(g, roof, 1.2, "M0 -52V-48");
    oval(g, roof, 0, -44, 5.4, 5.1);
    oval(g, glass("#f1ece4", "#ffe0a4"), 0, -44, 4.5, 4.2);
    line(g, roof, 1.2, "M-2.6 -48H2.6M-2 -39.8H2");
  };
  /** An old tree with one long bough, as if it had grown it for guests. */
  const tree = (g: Pen) => {
    const q = seeded(5);
    limb(g, [[-88, 1], [-84, -20], [-86, -44], [-78, -66], [-84, -88]], 9, 1.2, bark, q);
    limb(g, [[-85, -46], [-68, -60], [-46, -61], [-28, -64], [-11, -61]], 4.6, 1, bark, q);
    limb(g, [[-85, -40], [-98, -54], [-114, -58], [-124, -68]], 3.8, 0.8, bark, q);
    limb(g, [[-52, -61], [-44, -70], [-42, -78]], 1.8, 0.6, bark, q);
    limb(g, [[-79, -68], [-68, -78], [-64, -90]], 2.4, 0.6, bark, q);
    limb(g, [[-104, -56], [-108, -68], [-104, -78]], 1.8, 0.6, bark, q);
    limb(g, [[-114, -58], [-124, -56], [-132, -60]], 1.4, 0.5, bark, q);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => far(g));
        eve(g, [], [], [-120, 200, 18]);
        tree(g);
        at(g, HOUSE, 0, 0, 1, () => house(g));
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        behind(g, () => {
          smoke(g, -157, -53, t, 32);
          if (!burns) return;
          g.globalAlpha = momentOf(t, [8], 34, 0.7);
          fill(g, window([255, 196, 104], 0.46), "M155 -10v-9h12v9Z");
          g.globalAlpha = 1;
        });
        const shut = momentOf(t, WINKS, 1.3, 0.35);
        const breath = 0.9 + 0.06 * Math.sin((t / 60) * TAU * 20) + 0.04 * Math.sin((t / 60) * TAU * 47);
        shine(g, HOUSE, -44, 48, 1.2 * breath);
        at(g, HOUSE, 0, 0, 1, () => {
          eyeAt(g, -EYE, 0, 0);
          eyeAt(g, EYE, shut, shut);
          teeth(g, t);
          lantern(g);
        });
        const answers = momentOf(t, WINKS.map((at) => at + 2.7), 0.9, 0.16);
        const surprised = momentOf(t, WINKS.map((at) => at + 0.4), 1.6, 0.2);
        const open = blinks(t, 16);
        at(g, BAT.x, BAT.y, 0.05 * Math.sin((t / 60) * TAU * 13) + 0.1 * surprised, 1, () =>
          bat(g, { looks: [0.9 - 1.1 * answers, -0.4 * (1 - answers)], left: open, right: Math.min(1 - answers, open), smile: 0.6 + 1.2 * answers, tilt: -0.2 * surprised }));
      },
    },
  };
};
