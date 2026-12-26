import type { MakeOwnPage } from "../../costume";
import { TAU, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { mix } from "../../paint";
import { blinks, eyes, momentOf } from "../../small";
import { quietSnow, type Fir } from "./quietSnow";

const SQUIRREL = 22;
/** The two firs that carry the string. */
const [ONE, OTHER] = [-62, 102];
const WOOD: readonly Fir[] = [[ONE, 90, 1.05], [OTHER, 92, 1.05]];
/** The string hangs from the one to the other, and its loose end, with the last lamp, comes down to the squirrel. */
const FROM = [ONE + 1, -78] as const;
const TO = [OTHER - 1, -80] as const;
const SAG = -45;
const COLOURS: readonly Rgb[] = [[214, 66, 66], [232, 170, 62], [84, 140, 206], [84, 160, 108]];
const LAMPS = Array.from({ length: 7 }, (_, i) => {
  const u = (i + 1) / 8;
  const [a, b, c] = [(1 - u) ** 2, 2 * u * (1 - u), u ** 2];
  return { x: a * FROM[0] + b * ((ONE + OTHER) / 2) + c * TO[0], y: a * FROM[1] + b * SAG + c * TO[1], colour: COLOURS[i % COLOURS.length] };
});
/** Where the squirrel holds the last lamp, and how it leans. */
const HELD = { x: 41, y: -13.6, turn: Math.PI - 0.2, colour: COLOURS[LAMPS.length % COLOURS.length] };
/** How often the light runs along in a minute, how many lamps long the way is with its pause, and the lamp it is at first: the one over the squirrel. */
const [RUNS, WAY, FIRST] = [10, 10.4, 3];

/** Graph: small lamps joined by one string, along which the light runs, down to the last one in a squirrel's paws. */
export const stringOfLights: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { drift, trees } = quietSnow(look);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const cord = ink(0.8, 0.7, light ? [44, 84, 66] : [92, 134, 112]);
  const fur = ink(0.84, 0.7, [176, 92, 56]);
  const deep = ink(0.9, 0.62, [138, 68, 42]);
  const pale = ink(0.94, 0.8, [250, 232, 208]);
  const dark = light ? "#2c3040" : "#20242f";

  /** A lamp hanging from the string, `on` from 0 to 1. */
  const lamp = (g: Pen, { x, y, colour }: { x: number; y: number; colour: Rgb }, on: number) => {
    lamplight(look, colour).shed(g, x, y + 5, 17, 0.7 * on, on);
    fill(g, `rgb(${mix(mix(colour, light ? [250, 251, 252] : [11, 13, 18], light ? 0.46 : 0.5), light ? colour : mix(colour, [255, 240, 210], 0.5), on).map(Math.round).join()})`, `M${x} ${y + 9.6}C${x - 3.6} ${y + 7} ${x - 3} ${y + 3} ${x - 1.4} ${y + 2}H${x + 1.4}C${x + 3} ${y + 3} ${x + 3.6} ${y + 7} ${x} ${y + 9.6}Z`);
    fill(g, cord, `M${x - 1.5} ${y - 0.6}h3v3h-3Z`);
  };
  /** 47 high, and its tail as high as itself. What it does with it, and its eyes, are drawn as time goes by. */
  const squirrel = (g: Pen) => {
    line(g, deep, 3.2, "M0 -.8H9.6");
    fill(g, fur, "M-8 0C-13 -10 -8 -22 1 -26C9 -24 12 -14 10 0Z");
    fill(g, pale, "M3 -24C10 -20 11.6 -9 8.6 -1.6C3 -3 1 -14 3 -24Z");
    line(g, deep, 0.8, "M-3.6 -1C-4.6 -7 -1 -11 3.4 -9.4");
    fill(g, fur, "M-6.4 -38L-7.4 -49L.6 -42.6ZM5 -43L11 -49.6L11.4 -39Z");
    fill(g, deep, "M-7.6 -46L-8.4 -52.4L-3.6 -46.6ZM7.8 -46.6L12.4 -53L11.6 -45Z");
    fill(g, fur, "M-8 -34C-8 -41 -2 -44.4 4 -44C10.6 -43.6 15 -39.4 15 -33.6C15 -27.6 9.4 -24.6 3 -24.6C-3.6 -24.6 -8 -28 -8 -34Z");
    fill(g, pale, "M15 -32.6C14.6 -27.4 9.4 -24.6 4 -24.7C.6 -25 0 -28.4 3 -30.4C5.6 -32 7 -31.6 8.4 -30.4C10 -32.6 13 -34 15 -32.6Z");
    fill(g, dark, "M7 -32.6a1.7 1.3 0 1 0 3.4 0a1.7 1.3 0 1 0 -3.4 0");
    line(g, dark, 0.6, "M8.7 -31.4V-29.8Q7.4 -28.4 5.8 -29.2M8.7 -29.8Q10 -28.4 11.6 -29.2");
    fill(g, "#ffffff", "M8 -29.2h1.5v1.8h-1.5Z");
    fill(g, "rgba(224,110,100,.36)", "M-1.6 -30a2 1.6 0 1 0 4 0a2 1.6 0 1 0 -4 0");
  };
  const tail = (g: Pen, flicks: number) => at(g, -7, -3, -0.12 * flicks, 1, () => {
    fill(g, deep, "M2 3C-13 4 -20 -9 -18 -23C-17 -34 -24 -36 -25 -30C-31 -40 -20 -50 -10 -45C1 -39 -2 -26 -4 -17C-5 -10 -2 -5 3 -4Z");
    fill(g, fur, "M0 1C-9 0 -14 -10 -12.4 -22C-11.6 -31 -13 -38 -19 -39C-15 -43.4 -8 -43 -5.4 -37C-2.6 -30 -8.4 -20 -7 -12C-6 -6 -3 -2 0 1Z");
  });
  const lastLamp = (g: Pen, on: number) => {
    line(g, cord, 1.1, `M${TO[0]} ${TO[1]}C94 -46 104 -8 78 -2C60 1.6 46 -1 ${HELD.x} ${HELD.y}`);
    at(g, HELD.x, HELD.y, HELD.turn, 1.24, () => lamp(g, { x: 0, y: 0, colour: HELD.colour }, on));
    line(g, fur, 4, `M${SQUIRREL + 5} -19Q${SQUIRREL + 11} -13.4 38 -15.4`);
    fill(g, deep, "M35.8 -15.6a2.3 2.1 0 1 0 4.6 0a2.3 2.1 0 1 0 -4.6 0");
  };

  return {
    beside: {
      view: (g) => {
        trees(g, WOOD);
        line(g, cord, 1.1, `M${FROM.join(" ")}Q${(ONE + OTHER) / 2} ${SAG} ${TO.join(" ")}`);
        for (const [x, w, h] of [[-34, 26, 6], [50, 24, 4.4], [118, 26, 6]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        const runs = ((((t / 60) * RUNS) % 1) * WAY + FIRST + 1.3) % WAY - 1.3;
        const on = (i: number) => 0.5 + 0.5 * Math.cos(Math.min(1, Math.abs(runs - i) / 1.3) * (TAU / 2));
        LAMPS.forEach((one, i) => lamp(g, one, on(i)));
        at(g, SQUIRREL, 0, 0, 1, () => {
          tail(g, momentOf(t, [15, 35, 55], 0.3, 0.4));
          squirrel(g);
          eyes(g, [[1.4, -36], [11.2, -36]], 1.7, blinks(t, 6), dark);
        });
        lastLamp(g, on(LAMPS.length));
      },
    },
  };
};
