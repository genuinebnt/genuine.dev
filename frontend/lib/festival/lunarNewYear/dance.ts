import { TAU, glow, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { dragons } from "./dragon";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
import { palace } from "./palace";

/** Between two of those who carry the dragon. */
const STEP = 31;
const CARRIERS = 6;
/** How high over the ground its back is carried. */
const CARRIED = 47;

/** The dragon dance, which goes through the streets at New Year, and the gate it comes through. */
export function dance(look: Look) {
  const { light, tone } = look;
  const { red, deep, gold, lamp, jade, stone } = lunarInks(look);
  const { dragon, pearl } = dragons(look);
  const { shape } = lanterns(look);
  const { roof, brackets, GOLD } = palace(look);
  const skin = light ? "#e6b896" : "#dcb294";
  const hair = light ? "#3a3038" : "#4a4250";
  const cloth = tone(light ? 0.9 : 0.76, gold);
  const trousers = tone(light ? 0.86 : 0.66, red);
  const sash = tone(light ? 0.92 : 0.7, deep);
  const pole = tone(light ? 0.86 : 0.6, [150, 104, 66]);

  /** Somebody who walks to the left with a pole held up in both hands, their feet at 0. `step` runs through one pace, `top` is where the pole ends. */
  const carrier = (g: Pen, step: number, [tx, ty]: readonly [number, number]) => {
    const bob = Math.abs(Math.cos(step)) * 1.1;
    const stride = Math.sin(step) * 4.6;
    const raised = Math.max(0, Math.cos(step)) * 1.6;
    g.save();
    g.translate(0, -bob);
    line(g, sash, 3.1, `M1 -10 Q${1.6 + stride * 0.4} -5.6 ${1 + stride} ${-1.6 + bob - (stride > 0 ? 0 : raised)}`);
    line(g, trousers, 3.1, `M-1 -10 Q${-1.8 - stride * 0.4} -5.6 ${-1 - stride} ${-1.6 + bob}`);
    for (const [x, y] of [[1 + stride, bob], [-1 - stride, bob]]) line(g, hair, 1.8, `M${x + 0.8} ${y - 0.9} h-3`);
    line(g, pole, 1.15, `M-1.4 -9.6 L${tx} ${ty + bob}`);
    fill(g, cloth, "M-3.7 -18.4 Q0 -20 3.7 -18.4 L4.3 -9.4 Q0 -8 -4.3 -9.4 Z");
    fill(g, sash, "M-4.2 -12 h8.4 l.2 1.8 h-8.8 Z M2.6 -10.4 l3.6 3.4 l-1.8 .6 l-2.6 -3.6 Z");
    // Both hands are on the pole.
    const along = (y: number) => -1.4 + ((tx + 1.4) * (y + 9.6)) / (ty + bob + 9.6);
    line(g, tone(light ? 0.98 : 0.68, gold), 2.2, `M2.4 -17 Q-3 -15.6 ${along(-16)} -16 M-2.6 -17.2 Q-5.6 -19.6 ${along(-22)} -22.4`);
    for (const y of [-16, -22.4]) fill(g, skin, `M${along(y) - 1.2} ${y} a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0`);
    fill(g, skin, "M-3 -22 a3.4 3.6 0 1 0 6.8 0 a3.4 3.6 0 1 0 -6.8 0");
    fill(g, hair, "M-2.9 -23 C-2.4 -27 4 -27 3.9 -22 L3.2 -19.8 Q2 -21.6 2 -23.4 Z");
    line(g, trousers, 1.3, "M-3 -23.6 Q.6 -24.8 3.8 -23.2 M3.8 -23.2 l2.6 1.4 M3.8 -23.2 l2.2 -.8");
    line(g, "#3a2c2c", 0.6, "M-1.8 -21.8 h.1");
    g.restore();
  };

  /** The dance, going to the left: its middle at 0 on the ground, about 230 wide and 66 high. Who runs ahead carries the pearl. */
  const dragonDance = (g: Pen, t: number) => {
    const wave = (t / 6) * TAU;
    const pace = (i: number) => wave * 2 + i * 1.9;
    const back = (along: number) => -CARRIED + Math.sin(along * 0.052 - wave * 2) * 6.4 * Math.min(1, 0.35 + along / 60) - (along < 20 ? (20 - along) * 0.16 : 0);
    const first = -88;
    // Behind the dragon, so that it lies on their poles.
    for (let i = CARRIERS - 1; i >= 0; i--) {
      const along = 8 + i * STEP;
      at(g, first + along + 5, 0, 0, 1, () => carrier(g, pace(i), [-5, back(along) + 2]));
    }
    const ahead = first - 37;
    at(g, ahead, 0, 0, 1, () => carrier(g, pace(5), [-1, -44]));
    g.save();
    g.translate(first, 0);
    g.scale(-1, 1);
    dragon(g, (along) => [-along * 0.985, back(along)], CARRIERS * STEP + 6, 5, wave, { ofCloth: true });
    g.restore();
    at(g, ahead - 1, -48, 0, 0.74, () => {
      g.scale(-1, 1);
      pearl(g, 0, 0, 1, wave);
    });
  };

  /** A gate of honour over the street: four red posts, painted beams, three roofs. Its middle at 0, 92 wide and 84 high. */
  const gate = (g: Pen) => {
    const lacquer = tone(light ? 0.86 : 0.56, red);
    const shade = tone(light ? 0.9 : 0.36, deep);
    const beam = (x0: number, x1: number, y: number, h: number) => {
      g.fillStyle = tone(light ? 0.74 : 0.42, jade);
      g.fillRect(x0, y, x1 - x0, h);
      g.fillStyle = tone(light ? 0.9 : 0.7, gold);
      g.fillRect(x0, y, x1 - x0, 0.7);
      g.fillRect(x0, y + h - 0.7, x1 - x0, 0.7);
      for (let x = x0 + 3; x < x1 - 2; x += 6) fill(g, tone(light ? 0.86 : 0.66, gold), `M${x} ${y + h / 2} l1.7 ${-h * 0.26} l1.7 ${h * 0.26} l-1.7 ${h * 0.26} Z`);
    };
    for (const [x, tall] of [[-38, 45], [-16, 62], [16, 62], [38, 45]]) {
      fill(g, lacquer, `M${x - 1.9} ${-tall} h3.8 v${tall} h-3.8 Z`);
      fill(g, shade, `M${x + 0.7} ${-tall} h1.2 v${tall} h-1.2 Z`);
      fill(g, tone(light ? 0.56 : 0.5, stone), `M${x - 3.6} -5 q0 -2 1.6 -2 h4 q1.6 0 1.600 2 V0 h-7.2 Z`);
      line(g, tone(light ? 0.84 : 0.24, stone), 0.4, `M${x - 3.6} -3.4 h7.2`);
    }
    for (const m of [-1, 1]) {
      beam(m < 0 ? -38 : 16, m < 0 ? -16 : 38, -37, 4.4);
      beam(m < 0 ? -38 : 16, m < 0 ? -16 : 38, -44, 4);
      brackets(g, m < 0 ? -40 : 15, m < 0 ? -15 : 40, -48, 3.4);
      roof(g, m * 28, -47, 17, 9, 8, 3.600, GOLD);
    }
    beam(-16, 16, -47, 4.6);
    beam(-16, 16, -61, 4);
    // The board between its beams wishes great luck.
    fill(g, tone(light ? 0.86 : 0.5, [48, 76, 142]), "M-9.6 -56.4 h19.200 v8.600 h-19.200 Z");
    line(g, tone(light ? 0.95 : 0.86, gold), 0.9, "M-9.6 -56.4 h19.200 v8.600 h-19.200 Z");
    line(g, tone(light ? 0.98 : 0.9, light ? [246, 210, 120] : gold), 0.75, "M-7 -53.400 h5 M-4.500 -55.400 v2 Q-4.700 -50.800 -7 -49.200 M-4.500 -53.200 Q-4 -50.600 -2 -49.200 M2 -54.400 h5 M4.500 -55.600 v2.800 M2.600 -52.800 h3.800 M2.900 -51.400 h3.200 v2.200 h-3.200 Z");
    brackets(g, -18, 18, -65, 3.8);
    roof(g, 0, -64, 25, 13, 11, 4.600, GOLD);
    for (const x of [-27, 27, 0])
      at(g, x, x ? -25 : -33, 0, x ? 0.62 : 0.8, () => {
        if (!light) glow(g, 0, 0, 34, lamp, 0.34);
        line(g, shade, 0.8, "M0 -9 V-12.5");
        shape(g, 1, 0);
      });
  };
  return { dragonDance, gate };
}
