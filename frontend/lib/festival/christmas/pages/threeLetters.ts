import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, glow, haze, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { streetLamp } from "../../streetLamp";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { quietSnow, type Fir } from "./quietSnow";

const FIRS: readonly Fir[] = [[-120, 60, 0.45], [140, 66, 0.5], [-170, 42, 0.8], [-142, 72, 0.9], [-104, 38, 1], [164, 46, 1], [118, 34, 0.8]];
/** The lamp stands behind the baker, and lights the hand and the face. */
const LAMP = 104;
/** How wide the bars of a letter are. */
const BAR = 10.4;
/** The letters lean on each other: where each has its foot, how far it leans, and the line down the middle of its bars. */
const LETTERS = [
  { x: -42.4, turn: 0.03, way: "M-17 -5.2L0 -46L17 -5.2M-11.4 -17H11.4" },
  { x: -1, turn: -0.13, way: "M-10 -5.2V-46H0.6A9.8 9.8 0 0 1 0.6 -26.4H-10M0.6 -26.4H2A10.6 10.6 0 0 1 2 -5.2H-10" },
  { x: 44, turn: -0.12, way: "M11.4 -38.8A16.2 20.4 0 1 0 11.4 -12.4" },
] as const;
/** The last sweets on the C: the baker sets one after the other, along the bow to its upper end, and takes so many seconds over each. */
const LAST = [-83, -69, -55].map((degrees) => (degrees / 180) * Math.PI);
const EACH = 18;
const FIRST = [58, 74, 90, 106, 122, 138, 154, 170, 186, 202, 218, 234, 249, 263].map((degrees) => (degrees / 180) * Math.PI);
const onBow = (angle: number) => [16.2 * Math.cos(angle) + 1.6, -25.6 + 20.4 * Math.sin(angle)] as const;
/** Where the baker stands, how high the two tins of biscuits are, and how long each half of an arm is. */
const [BAKER, TINS, ARM] = [69, 18.6, 9.4];
/** How often in a minute the hand presses the bag. */
const PRESSES = 18;

/** Glossary: three letters of gingerbread, and a baker who is not quite done with the last one. */
export const threeLetters: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { white, edge, drift, trees, warm } = quietSnow(look);
  const lamp = streetLamp(look, warm);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const dough = ink(0.84, 0.72, [190, 122, 72]);
  const crust = ink(0.9, 0.62, [142, 88, 52]);
  const icing = light ? "#fffaf2" : "#efe6d8";
  const red = ink(0.86, 0.8, [198, 58, 62]);
  const skin = ink(0.94, 0.86, [240, 196, 166]);
  const dark = light ? "#2c3040" : "#20242f";

  const sweet = (g: Pen, x: number, y: number, r: number, i: number) => {
    if (r <= 0) return;
    g.fillStyle = i % 3 === 1 ? red : icing;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  const letter = (g: Pen, { x, turn, way }: (typeof LETTERS)[number]) => at(g, x, 0.6, turn, 1, () => {
    at(g, 2, 0.4, 0, 1, () => line(g, crust, BAR, way));
    line(g, dough, BAR, way);
    // The icing runs along inside the edge of every bar.
    line(g, icing, BAR - 2.6, way);
    line(g, dough, BAR - 4.6, way);
  });
  const onC = (g: Pen, draw: () => void) => at(g, LETTERS[2].x, 0.6, LETTERS[2].turn, 1, draw);

  /** Where the bag is: over the sweet that is just being set. */
  const spotAt = (t: number) => {
    const step = Math.min(LAST.length - 1, t / EACH);
    const i = Math.floor(step);
    const angle = LAST[i] + ((LAST[i + 1] ?? LAST[i]) - LAST[i]) * smooth((step - i - 0.82) / 0.18);
    const [x, y] = onBow(angle + (LAST[0] - angle) * smooth((t - 57) / 2.6));
    const { x: foot, turn } = LETTERS[2];
    return [foot + x * Math.cos(turn) - y * Math.sin(turn), 0.6 + x * Math.sin(turn) + y * Math.cos(turn)] as const;
  };

  const [sleeve, sleeveNear] = [ink(0.9, 0.52, [62, 98, 142]), ink(0.82, 0.7, [96, 142, 188])];
  /** A baker with a round face, 48 high, in an apron. The hand nearer to us is on the hip; the other arm, with the bag, comes from behind. */
  const baker = (g: Pen) => {
    line(g, dark, 5, "M-3.4 -1.4H-5.6M5 -1.4H2.8");
    fill(g, ink(0.7, 0.5, [70, 78, 104]), "M-6 -2.4L-6.4 -12H8.4L7.6 -2.4H2.2L1.6 -8L0.4 -2.4Z");
    fill(g, ink(0.82, 0.66, [78, 122, 168]), "M-9 -9C-11 -20 -7 -28.6 1 -29C9.4 -29 12.4 -20 11 -9Q1 -6.6 -9 -9Z");
    fill(g, icing, "M-9.4 -8C-10.6 -15 -9.6 -20 -7.8 -23.4Q-2 -21.4 2.4 -23.6C5 -18 5 -13 4 -6.8Q-3 -5.6 -9.4 -8Z");
    line(g, edge, 0.5, "M-9.4 -8C-10.6 -15 -9.6 -20 -7.8 -23.4Q-2 -21.4 2.4 -23.6C5 -18 5 -13 4 -6.8Q-3 -5.6 -9.4 -8ZM2.4 -23.6L4.4 -27.4");
    fill(g, skin, "M-7.6 -35.4a8.2 8.2 0 1 0 16.4 0a8.2 8.2 0 1 0 -16.4 0");
    fill(g, skin, "M-7 -36.4Q-10.4 -35.8 -9.8 -34.2Q-8.8 -33 -6.8 -33.6Z");
    fill(g, light ? "rgba(224,110,100,.3)" : "rgba(224,110,100,.36)", "M-2 -33a1.7 1.4 0 1 0 3.4 0a1.7 1.4 0 1 0 -3.4 0");
    line(g, ink(0.86, 0.78, [186, 82, 72]), 0.9, "M-6.2 -31.8Q-4.6 -29.8 -2.6 -30.8");
    fill(g, ink(0.8, 0.6, [120, 84, 58]), "M8.4 -38.6Q9.6 -34 6.8 -30.6Q5 -33 5 -38.6Z");
    line(g, red, 3.8, "M-5.6 -27.4Q1 -24.6 7.6 -27.2");
    fill(g, white, "M-7.4 -39.6L-7 -43.4C-12.6 -45 -9.6 -51.4 -5 -50C-3.4 -54.6 4.6 -54.6 6 -50.2C11.4 -51.4 13 -44.6 8.4 -43L8.6 -39.6Q0.6 -41.6 -7.4 -39.6Z");
    line(g, edge, 0.5, "M-7.4 -39.6L-7 -43.4C-12.6 -45 -9.6 -51.4 -5 -50C-3.4 -54.6 4.6 -54.6 6 -50.2C11.4 -51.4 13 -44.6 8.4 -43L8.6 -39.6Q0.6 -41.6 -7.4 -39.6ZM-7 -43.4Q0.6 -45 8.4 -43");
    fill(g, skin, "M3.2 -11.8a2.8 2.6 0 1 0 5.6 0a2.8 2.6 0 1 0 -5.6 0");
    line(g, sleeve, 6.4, "M7.4 -23.8L14 -17.4L8.4 -12.6");
    line(g, sleeveNear, 5, "M7.4 -23.8L14 -17.4L8.4 -12.6");
  };
  /** Two large tins of biscuits, one on the other: that way the baker gets up to the last ones. */
  const tins = (g: Pen) => {
    for (const [i, [y, wide]] of ([[0.6, 14.6], [-9, 13]] as const).entries()) {
      at(g, BAKER + 1, y, 0, 1, () => {
        fill(g, i ? red : ink(0.84, 0.6, [92, 140, 122]), `M${-wide} -1.4Q${-wide} 0 ${1.4 - wide} 0H${wide - 1.4}Q${wide} 0 ${wide} -1.4V-7H${-wide}Z`);
        // The lid goes over the edge, and on the side are snowflakes, or what the baker takes for them.
        fill(g, i ? ink(0.9, 0.66, [172, 46, 52]) : ink(0.88, 0.52, [66, 112, 96]), `M${-wide - 0.8} -6.6V-8.4Q${-wide - 0.8} -9.6 ${0.6 - wide} -9.6H${wide - 0.6}Q${wide + 0.8} -9.6 ${wide + 0.8} -8.4V-6.6Z`);
        for (const x of [-0.72, -0.24, 0.24, 0.72]) line(g, icing, 0.7, `M${x * wide} -5.2v3.4M${x * wide - 1.5} -4.35l3 1.7M${x * wide - 1.5} -2.65l3 -1.7`);
      });
    }
  };
  const works = (g: Pen, t: number) => {
    const [x, y] = spotAt(t);
    const back = 0.5 - 0.5 * Math.cos((t / PICTURE_LOOP) * TAU * PRESSES);
    const [tx, ty] = [x + 2.2 * back, y - 1.2 * back];
    // The nearer the next sweet is, the further back the baker leans.
    const leans = 0.03 * (x - 45.2);
    const [aside, up] = [Math.sin(leans), Math.cos(leans)];
    const [shoulder, hand]: Place[] = [[BAKER - 4 * up + 24 * aside, -TINS - 24 * up - 4 * aside], [tx + 5.2, ty - 6.5]];
    line(g, sleeve, 5.4, `M${shoulder}L${elbow(shoulder, hand, ARM, [0.4, 1])}L${hand}`);
    at(g, BAKER, -TINS, leans, 1, () => {
      baker(g);
      eyes(g, [[-5.6, -36.6], [-1, -36.6]], 1, blinks(t), dark);
    });
    at(g, tx, ty - 0.8, -0.9, 1, () => {
      fill(g, ink(0.7, 0.6, [150, 160, 184]), "M0 0L4 -1.8V1.8Z");
      fill(g, white, "M3.4 -1.9L13 -5.4Q18 0 13 5.4L3.4 1.9Z");
      line(g, edge, 0.5, "M3.4 -1.9L13 -5.4Q18 0 13 5.4L3.4 1.9Z");
    });
    fill(g, skin, `M${hand[0] - 2.8} ${hand[1]}a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0`);
  };

  return {
    beside: {
      view: (g) => {
        trees(g, FIRS);
        if (!light) haze(g, LAMP - 14, 1, 66, 5, 0, `rgb(${warm})`, 0.4);
        at(g, LAMP, 0, 0, 1, () => lamp(g));
        drift(g, LAMP, 12, 3);
        tins(g);
        for (const own of LETTERS) letter(g, own);
        onC(g, () => FIRST.forEach((angle, i) => sweet(g, ...onBow(angle), 1.3, i)));
        if (!light) glow(g, LAMP - 20, -45, 49, warm, 0.24);
        for (const [x, w, h] of [[-58, 22, 5], [-20, 18, 4], [20, 20, 4.4], [58, 20, 4], [BAKER + 10, 18, 4]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        const melts = 1 - smooth((t - 56) / 3);
        onC(g, () => LAST.forEach((angle, i) => sweet(g, ...onBow(angle), 1.3 * smooth((t - i * EACH - 1) / 9) * melts, i + FIRST.length)));
        works(g, t);
        // Now and then a crumb comes off.
        const falls = (t + 9) % 20;
        if (falls < 1.1) fill(g, crust, `M${34 + falls * 1.4} ${-8 + 7.6 * falls ** 2}l1.6 .4l-.6 1.4l-1.4-.4Z`);
      },
    },
  };
};
