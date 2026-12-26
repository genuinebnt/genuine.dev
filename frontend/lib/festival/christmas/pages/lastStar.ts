import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, glow, haze, smooth, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { mix } from "../../paint";
import type { Place } from "../../people";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { RED, trims } from "../trims";
import { FEW, quietSnow, type Fir } from "./quietSnow";

const [TREE, LADDER] = [12, 36];
const WOOD: readonly Fir[] = [[TREE, 68, 1.3]];
/** The balls on the tree, from the first that shines to the last. */
const BALLS = [[-9, -10], [10, -14], [-1, -23], [-7, -34], [5, -41]] as const;
const COLOURS: readonly Rgb[] = [RED, [226, 178, 84], [92, 140, 200]];
/** Seconds from one to the next, from when on they all go out again, and how far on all this is at second 0 of a page: three shine already. */
const [EVERY, OUT, BEGINS] = [10, 55, 27];
/** Where the ladder ends, and where the star is held: just over the tip, which it touches when it sinks. */
const [STEP, STAR] = [-38, [TREE + 0.4, -73.4]] as const;
/** How long each half of an arm is. */
const ARM = 9.3;

/** Changelog: a small fir on which one more thing shines every little while, and a gnome with the star that is still missing. */
export const lastStar: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { edge, drift, trees, warm } = quietSnow(look);
  const { shed } = lamplight(look, warm);
  const { starOn } = trims(look);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const dark = light ? "#2c3040" : "#20242f";
  const coat = ink(0.82, 0.62, [78, 122, 168]);
  const skin = ink(0.94, 0.84, [240, 196, 166]);

  const ladder = (g: Pen) => {
    line(g, ink(0.5, 0.36, [118, 84, 58]), 2, `M4 ${STEP}L15 .6`);
    line(g, ink(0.8, 0.62, [158, 112, 74]), 1.7, "M-13.5 -7H-1.5M-11.5 -15H.5M-9.5 -23H2.5M-7.8 -30.4H4.2");
    line(g, ink(0.86, 0.68, [142, 98, 66]), 2.2, `M-15.4 .6L-5.8 ${STEP}M-3.4 .6L6.2 ${STEP}`);
    line(g, ink(0.9, 0.72, [142, 98, 66]), 2.8, `M-9 ${STEP}H9`);
  };
  /** 47 high with its hat. The arm with the star, and the eyes, are drawn as time goes by. */
  const gnome = (g: Pen) => {
    line(g, dark, 4.4, "M-6 -2.2H-3M3 -2.2H6");
    fill(g, coat, "M-10.4 -3C-11.6 -12 -8 -21 0 -22C8 -21 12 -12 10.8 -3Q0 -1 -10.4 -3Z");
    line(g, coat, 5, "M6.6 -17Q12.4 -13 9 -8");
    fill(g, skin, "M6.4 -7a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0");
    fill(g, skin, "M-8.4 -27a8.4 8 0 1 0 16.8 0a8.4 8 0 1 0 -16.8 0");
    const beard = "M-8.6 -26.4C-10 -18 -7 -11 -1 -8C6 -11 9.6 -18 8.6 -26.4C5 -22.4 2 -23.4 -.6 -23.4C-3 -23.4 -6 -22.4 -8.6 -26.4Z";
    fill(g, light ? "#ffffff" : "#d8dae0", beard);
    line(g, edge, 0.5, beard);
    fill(g, ink(0.96, 0.86, [232, 160, 130]), "M-4 -24.4a2.8 2.5 0 1 0 5.6 0a2.8 2.5 0 1 0 -5.6 0");
    line(g, dark, 0.7, "M-3.4 -20.2Q-1.2 -18.6 1 -20.2");
    fill(g, ink(0.86, 0.72, RED), "M-9.4 -30C-8 -38 -4 -45 3 -47.6C8 -49.4 12.6 -46 12 -42.4C9.4 -44.6 7 -43 7.4 -40C8 -36.6 9.2 -33 9.4 -30Q0 -33.6 -9.4 -30Z");
    line(g, ink(0.96, 0.5, [160, 44, 50]), 1.4, "M-9.4 -30.2Q0 -33.8 9.4 -30.2");
  };

  return {
    beside: {
      view: (g) => {
        trees(g, WOOD, FEW);
        if (!light) {
          haze(g, TREE + 14, 1, 66, 5, 0, `rgb(${warm})`, 0.3);
          glow(g, TREE + 8, -44, 50, warm, 0.24);
        }
        at(g, LADDER, 0, 0, 1, () => {
          ladder(g);
          at(g, 0, STEP - 1, 0, 1, () => gnome(g));
        });
        for (const [x, w, h] of [[TREE - 18, 26, 6], [TREE + 14, 18, 4], [LADDER + 18, 24, 5]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        const since = (t + BEGINS) % PICTURE_LOOP;
        BALLS.forEach(([x, y], i) => {
          const colour = COLOURS[i % COLOURS.length];
          const shines = smooth((since - 4 - i * EVERY) / 1.6) * (1 - smooth((since - OUT) / 3));
          if (!light) glow(g, TREE + x, y, 10, mix(colour, warm, 0.4), 0.6 * shines);
          g.fillStyle = `rgb(${mix(mix(colour, light ? [236, 240, 244] : [30, 36, 44], light ? 0.42 : 0.55), light ? colour : mix(colour, [255, 236, 200], 0.3), shines).map(Math.round).join()})`;
          g.beginPath();
          g.arc(TREE + x, y, 2.9, 0, TAU);
          g.fill();
          fill(g, `rgba(255,255,255,${0.3 + 0.5 * shines})`, `M${TREE + x - 1.8} ${y - 1}a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0`);
        });
        const [sx, sy] = STAR;
        // It holds the star a little higher, a little lower: is it straight?
        const lifts = 1.4 * Math.sin((t / 60) * TAU * 6);
        shed(g, sx, sy - lifts, 18, 0.4);
        at(g, sx, sy - lifts, 0.06 * lifts, 1, () => starOn(g, 0, 0, 7));
        const [shoulder, hand]: Place[] = [[LADDER - 7.6, STEP - 18], [sx + 7, sy + 2.6 - lifts]];
        line(g, ink(0.9, 0.56, [70, 112, 156]), 5, `M${shoulder}L${elbow(shoulder, hand, ARM, [-1, 0.6])}L${hand}`);
        fill(g, skin, `M${hand[0] - 2.6} ${hand[1]}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0`);
        at(g, LADDER, STEP - 1, 0, 1, () => eyes(g, [[-6.3, -28.7], [0.7, -28.9]], 1.35, blinks(t), dark));
      },
    },
  };
};
