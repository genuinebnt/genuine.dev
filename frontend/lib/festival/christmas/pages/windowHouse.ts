import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { mix } from "../../paint";
import { PICTURE_LOOP } from "../../stage";
import { blinks, eyes } from "../../small";
import { quietSnow, type Fir } from "./quietSnow";

/** Where the house stands: in the middle on a phone, and whole in a page's large card. */
const HOUSE = 52;
/** So all of it is in the strip of a phone. */
const SIZE = 0.93;
const WOOD: readonly Fir[] = [[HOUSE + 116, 44, 0.5], [HOUSE - 96, 46, 0.5], [HOUSE - 72, 62, 0.85], [HOUSE - 46, 40, 1], [HOUSE + 66, 80, 0.85], [HOUSE + 92, 54, 1], [HOUSE - 116, 34, 0.9]];
/** The four windows under the cat's: the top of each, the first one in the door. */
const TOPS = [-15.6, -31.2, -44.6, -58] as const;
const PANE = { w: 13, h: 10 };
/** Seconds from one window to the next, and for how long the light goes over. */
const [STAYS, TAKES] = [10, 1.6];
/** How often in a minute the cat's tail goes to and fro. */
const SWINGS = 11;

/** Series: one part after the other, and somebody waits at the top. */
export const windowHouse: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { white, drift, trees, roofSnow, warm } = quietSnow(look);
  const { shed } = lamplight(look, warm);
  const wall = tone(light ? 0.5 : 0.34, [96, 122, 152]);
  const seam = tone(light ? 0.68 : 0.46, [84, 108, 138]);
  const trim = light ? "#fff8ee" : tone(0.66, [214, 204, 190]);
  const [dim, lit]: readonly [Rgb, Rgb] = light ? [[206, 216, 228], [240, 182, 76]] : [[46, 50, 66], warm];
  const coat = light ? "#343848" : "#12141c";

  /** By night a number is pale until there is light behind it. */
  const number = (g: Pen, n: number, x: number, y: number, on: number) => {
    g.fillStyle = light ? "#5a4030" : `rgb(${mix([150, 160, 186], [42, 36, 48], smooth((on - 0.3) / 0.3)).map(Math.round).join()})`;
    g.font = "800 8.4px ui-rounded, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), x, y);
  };
  /** One pane, `on` from 0 to 1, with its number. */
  const pane = (g: Pen, top: number, n: number, on: number) => {
    shed(g, 0, top + 5, 32, 0.26 * on, on);
    g.fillStyle = `rgb(${mix(dim, lit, on).map(Math.round).join()})`;
    g.fillRect(-PANE.w / 2, top, PANE.w, PANE.h);
    number(g, n, 0, top + PANE.h / 2 + 0.5, on);
    line(g, trim, 1.1, `M${-PANE.w / 2} ${top} h${PANE.w} v${PANE.h} h${-PANE.w} Z`);
  };
  const house = (g: Pen) => {
    fill(g, tone(light ? 0.6 : 0.44, [156, 84, 68]), "M9.4 -96 h6.8 v16 h-6.8 z");
    fill(g, white, "M8.2 -95.6 q4.6 -4.4 9.2 0 z");
    fill(g, wall, "M-23 1 V-62 L-17.6 -80 L0 -91 L17.6 -80 L23 -62 V1 Z");
    line(g, seam, 0.4, "M-23 -18.6 H23 M-23 -34 H23 M-23 -47.4 H23");
    fill(g, tone(light ? 0.82 : 0.56, [178, 58, 60]), "M-9 1 V-18 H9 V1 Z");
    line(g, light ? "#d9a441" : "#e6bd6a", 1, "M6.4 -4.4 v1.6");
    roofSnow(g, "M-28 -59.6 C-26.4 -68 -24.4 -77 -20.4 -83 C-12 -89 -6 -96 0 -96 C6 -96 12 -89 20.4 -83 C24.4 -77 26.4 -68 28 -59.6 C25.4 -57.6 21.8 -58.6 21 -62 L16 -78.4 L0 -88 L-16 -78.4 L-21 -62 C-21.8 -58.6 -25.4 -57.6 -28 -59.6 Z", "M-28 -59.6 C-26.4 -68 -24.4 -77 -20.4 -83 C-12 -89 -6 -96 0 -96 C6 -96 12 -89 20.4 -83 C24.4 -77 26.4 -68 28 -59.6");
  };
  /** The cat at the fifth window, its tail out over the sill: `swings` is where that is, from -1 to 1. */
  const cat = (g: Pen, on: number, open: number, swings: number) => {
    const window = "M-14 -62 V-74.6 Q0 -88.6 14 -74.6 V-62";
    shed(g, 0, -71, 40, 0.1 + 0.14 * on, on);
    fill(g, `rgb(${mix(dim, lit, light ? on : 0.62 + 0.38 * on).map(Math.round).join()})`, `${window} Z`);
    number(g, 5, -8.2, -68.2, 1);
    at(g, 4.2, -4.4, 0, 0.93, () => {
      fill(g, coat, "M-7 -62 C-7.4 -66 -4.6 -68 0 -68 C4.6 -68 7.4 -66 7 -62 Z M-6.8 -71 L-6.6 -79.6 L-2.4 -76.6 Q0 -77.2 2.4 -76.6 L6.6 -79.6 L6.8 -71 C6.8 -67.2 3.8 -65.2 0 -65.2 C-3.8 -65.2 -6.8 -67.2 -6.8 -71 Z");
      eyes(g, [[-2.9, -71.8], [2.9, -71.8]], 1.35, open, coat, light ? "#e9efc0" : "#e4f0a8");
      fill(g, "#e79a94", "M-.9 -69.3 h1.8 l-.9 1.1 Z");
      line(g, light ? "rgba(255,255,255,.7)" : "rgba(220,226,240,.6)", 0.3, "M-3 -68.4 l-4.4 -.5 M-3 -67.7 l-4 .8 M3 -68.4 l4.4 -.5 M3 -67.7 l4 .8");
    });
    line(g, trim, 1.2, window);
    line(g, trim, 2, "M-15.6 -61.4 H15.6");
    line(g, coat, 2.4, `M10.4 -63C15.6 -62.4 ${15.4 + swings} -56.6 ${13.6 + swings * 3.4} -51.6C${12.4 + swings * 4.4} -48 ${13.6 + swings * 6.4} -45.4 ${16 + swings * 6.4} -46.6`);
  };

  return {
    beside: {
      view: (g) => {
        trees(g, WOOD);
        if (!light) haze(g, HOUSE, 1, 46, 5, 0, `rgb(${warm})`, 0.26);
        at(g, HOUSE, 0, 0, SIZE, () => house(g));
        for (const [dx, w, h] of [[-24, 24, 6], [22, 20, 5]] as const) drift(g, HOUSE + dx, w, h);
      },
      moves: (g, t) => {
        /** The light is at one window after the other, and a little of it stays where it has been. */
        const at0 = (n: number) => smooth((t - n * STAYS + TAKES) / TAKES);
        const ends = 1 - smooth((t - PICTURE_LOOP + TAKES * 2) / (TAKES * 2));
        const on = (n: number) => (n === 0 ? 1 - at0(1) * 0.8 * ends : at0(n) * (1 - at0(n + 1) * 0.8) * ends);
        at(g, HOUSE, 0, 0, SIZE, () => {
          TOPS.forEach((top, n) => pane(g, top, n + 1, on(n)));
          cat(g, at0(4) * ends, blinks(t), Math.sin((t / PICTURE_LOOP) * TAU * SWINGS));
        });
      },
    },
  };
};
