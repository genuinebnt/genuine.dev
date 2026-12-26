import type { MakeOwnPage } from "../../costume";
import { TAU, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { quietQuay } from "./quietQuay";

const LIGHT = { x: 46, y: -59 };
const SEAL = -13;
/** So often in a minute the light and the seal take a breath, one after the other. */
const BREATHS = 10;

/** Status: as long as the light on the quay breathes, one can sleep. */
export const harbourLight: MakeOwnPage = (look) => {
  const { light } = look;
  const { quay, litter, pick, lamp } = quietQuay(look);
  const { burns, shed } = lamplight(look, lamp);
  const [red, white] = [pick("#d2646c", "#b05a62"), pick("#fffdf8", "#cfcdcc")];
  const iron = pick("#5f6a80", "#4a5265");

  const tower = (g: Pen) => {
    const half = (y: number) => 12.6 + y * 0.084;
    for (let i = 0; i < 5; i++) {
      const [low, high] = [-i * 10, -(i + 1) * 10];
      fill(g, i % 2 ? white : red, `M${-half(low)} ${low} L${-half(high)} ${high} H${half(high)} L${half(low)} ${low} Z`);
    }
    fill(g, pick("rgba(60,50,90,.13)", "rgba(10,12,28,.3)"), "M4 0 L3 -50 H8.4 L12.6 0 Z");
    if (light) line(g, "rgba(84,98,130,.5)", 0.5, "M-12.6 0 L-8.4 -50 M12.6 0 L8.4 -50");
    fill(g, iron, "M-4 .6 V-9 a4 4 0 0 1 8 0 V.6 Z M-2 -34 a2 2.6 0 1 0 4 0 a2 2.6 0 1 0 -4 0");
    fill(g, iron, "M-12 -50 H12 V-52.6 H-12 Z M-9.4 -66.4 C-6 -73 -3 -74.6 0 -75.4 C3 -74.6 6 -73 9.4 -66.4 Z M-1.6 -77 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0");
    line(g, iron, 0.8, "M-11.4 -57 H-7 M7 -57 H11.4 M-11.4 -57 V-52 M11.4 -57 V-52");
  };
  /** The glass on top. `on` is how bright the lamp in it is, from 0 to 1. */
  const glass = (g: Pen, on: number) => {
    const [dim, full] = !burns ? [[214, 223, 234], [250, 250, 244]] : light ? [[232, 226, 210], [250, 200, 104]] : [[150, 122, 92], [255, 232, 176]];
    fill(g, `rgb(${dim.map((v, i) => Math.round(v + (full[i] - v) * on))})`, "M-6.8 -52.6 V-66.4 H6.8 V-52.6 Z");
    line(g, iron, 1, "M-6.8 -52.6 V-66.4 M6.8 -52.6 V-66.4 M-2.3 -52.6 V-66.4 M2.3 -52.6 V-66.4");
  };
  /** A seal that sleeps on its belly, its head to the left, 66 long. `breath` goes from 0 to 1. */
  const seal = (g: Pen, breath: number) => {
    const [coat, belly, dark, fin] = [pick("#8b9bb5", "#6c7b96"), pick("#d5dce8", "#a2aec3"), pick("#38445e", "#262f45"), pick("#7485a2", "#59677f")];
    fill(g, fin, "M27 -6 C32 -10 38 -15 43 -14 C44 -10 41 -6 37 -4.4 C41 -4 43 -1.6 42 .6 C36 1.4 30 0 26 -1 Z");
    at(g, 0, 0, 0, 1, () => {
      g.scale(1, 1 + breath * 0.06);
      fill(g, coat, "M-22 .4 C-20 -10 -12 -21 3 -22.4 C17 -23 27 -11 33 -4 C33 -1 30 .4 26 .4 Z");
      fill(g, belly, "M-20 .4 C-12 -5 6 -7 24 -2.6 C27 -1.6 27.6 .4 25 .4 Z");
    });
    at(g, -20, -breath * 0.9, 0, 1, () => {
      fill(g, coat, "M-14 -9 C-14.6 -17 -8 -22.6 0 -22 C9 -21.6 14 -15 13 -7.4 C12.4 -2 7 .6 0 .6 C-8 .6 -13.6 -2.6 -14 -9 Z");
      fill(g, belly, "M-15.4 -5.6 C-15.4 -9.4 -10.6 -10.8 -6.6 -9.4 C-2.8 -10.6 1.6 -8.4 1.2 -4.6 C.8 -1 -3.4 .4 -7 .4 C-11.4 .4 -15.4 -1.6 -15.4 -5.6 Z");
      fill(g, dark, "M-9.4 -10.2 Q-6.8 -11.6 -4.2 -10.2 Q-4.8 -7.4 -6.8 -7.4 Q-8.8 -7.4 -9.4 -10.2 Z");
      line(g, dark, 0.8, "M-6.8 -7.4 V-5.6 M-10 -4.8 Q-8.4 -3.4 -6.8 -5.2 Q-5.2 -3.4 -3.6 -4.8");
      line(g, dark, 1.2, "M-12.4 -13.6 q1.8 1.8 3.6 .1 M-3.4 -13.8 q2.2 2.2 4.6 .1");
      line(g, pick("rgba(56,68,94,.6)", "rgba(226,232,244,.4)"), 0.5, "M-1.6 -6.4 L6 -7.6 M-1.6 -5 L6 -4.4 M-13 -6 L-18.6 -7.4 M-13 -4.8 L-18.4 -4");
    });
    fill(g, fin, "M-6 -6 C-1 -6.6 2 -3 1.4 .8 C-4 1.8 -12 1.6 -15 .6 C-14 -2.4 -10 -5.2 -6 -6 Z");
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[116, 1], [148, 0.9]], { end: 2 });
        litter(g, 88, 44, 6);
        at(g, LIGHT.x, 0, 0, 1, () => tower(g));
      },
      moves: (g, t) => {
        const breath = (late: number) => 0.5 + 0.5 * Math.cos((t / 60) * TAU * BREATHS - late);
        const on = breath(0);
        shed(g, LIGHT.x, LIGHT.y, 26 + 8 * on, 0.24 + 0.4 * on, on);
        at(g, LIGHT.x, 0, 0, 1, () => glass(g, on));
        at(g, SEAL, 0, 0, 1, () => seal(g, breath(1)));
      },
    },
  };
};
