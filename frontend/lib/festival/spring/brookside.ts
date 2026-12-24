import type { Part } from "../costume";
import { countryBehind, farBirds, farBuildings } from "../country";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { dayOrNight, fill, line } from "../pen";
import type { cherry } from "../cherry";
import { springInks } from "./inks";

/** Cherry trees along the brook in groups, how far left of the garden, and how wide the crown of each is. */
const CHERRIES = [
  { off: 66, crown: 11 },
  { off: 84, crown: 8.4 },
  { off: 236, crown: 8 },
  { off: 250, crown: 11.4 },
  { off: 268, crown: 9.4 },
  { off: 283, crown: 7 },
  { off: 426, crown: 6.8 },
  { off: 618, crown: 7.6 },
  { off: 632, crown: 10 },
  { off: 684, crown: 9 },
  { off: 700, crown: 6.6 },
  { off: 930, crown: 8.8 },
];
/** Pines between them, darker and taller. */
const PINES = [{ off: 122, high: 25 }, { off: 132, high: 19 }, { off: 520, high: 22 }, { off: 532, high: 28 }, { off: 666, high: 24 }, { off: 1010, high: 20 }];

/** The valley the garden's brook comes from: it winds past cherries in flower and a farmhouse with a thatched roof, and a pagoda stands far up it. */
export function brookside(look: Look, { pinks, bark }: Pick<ReturnType<typeof cherry>, "pinks" | "bark">) {
  const { light, tone } = look;
  const { vermilion, lamp } = springInks(look);
  const pick = dayOrNight(look);
  const { windows } = farBuildings(look, { wall: "", roof: "", dark: "", glass: pick("#8f8378", "#ffd592"), lamp });
  const [hills, meadow]: Rgb[] = light ? [[162, 176, 186], [190, 206, 168]] : [[92, 108, 134], [70, 90, 74]];

  const farCherry = (g: Pen, crown: number, seed: number) => {
    const q = seeded(seed);
    const strong = g.globalAlpha;
    line(g, tone(light ? 0.5 : 0.42, bark), 1, `M0 1 V${-crown * 1.1} M0 ${-crown * 0.6} L${crown * 0.5} ${-crown * 1.2} M0 ${-crown * 0.7} L${-crown * 0.5} ${-crown * 1.3}`);
    for (let i = 0; i < crown * 11; i++) {
      const [turn, far] = [q() * TAU, Math.sqrt(q())];
      g.globalAlpha = strong * (0.6 + q() * 0.4);
      g.fillStyle = tone((light ? 0.56 : 0.4) + q() * 0.28, q() < 0.55 ? pinks.a : pinks.b);
      g.beginPath();
      g.arc(Math.cos(turn) * far * crown * 1.16, -crown * 1.5 + Math.sin(turn) * far * crown * 0.72, 0.8 + q() * 0.9, 0, TAU);
      g.fill();
    }
    g.globalAlpha = strong;
  };
  const pine = (g: Pen, high: number) => {
    line(g, tone(light ? 0.5 : 0.36, bark), 0.9, `M0 1 V${-high * 0.8}`);
    const needles = tone(light ? 0.44 : 0.36, light ? [92, 124, 104] : [104, 138, 122]);
    for (const [up, half] of [[0.4, 0.3], [0.62, 0.24], [0.84, 0.16]]) fill(g, needles, `M${-high * half} ${-high * up} Q0 ${-high * (up + 0.3)} ${high * half} ${-high * up} Q0 ${-high * (up - 0.05)} ${-high * half} ${-high * up} Z`);
  };
  /** A farmhouse under thatch, 28 wide and 20 high. */
  const thatched = (g: Pen) => {
    fill(g, pick("#eee3d2", "#5c564e"), "M-11 0 V-7 H11 V0 Z");
    line(g, pick("#a58d74", "#3e3833"), 0.7, "M-11 0 V-7 M-4 0 V-7 M4 0 V-7 M11 0 V-7");
    fill(g, pick("#b9a684", "#4e483e"), "M-14.6 -6 Q-9 -10 -7 -18.6 H7 Q9 -10 14.6 -6 Q0 -7.6 -14.6 -6 Z");
    fill(g, pick("#93815f", "#3a352e"), "M-8 -17.8 h16 v-2 h-16 z");
    windows(g, [[-2.6, -5], [0.8, -5]], 1.8);
  };
  /** A pagoda of three roofs, 40 high to its finial. */
  const pagoda = (g: Pen) => {
    const [wood, tiles] = [tone(light ? 0.62 : 0.46, vermilion), pick("#8d959e", "#3f4654")];
    for (const [y, half] of [[0, 6.4], [-10, 5.2], [-19.4, 4.2]]) {
      g.fillStyle = wood;
      g.fillRect(-half, y - 7, half * 2, 7);
      if (!light) glow(g, 0, y - 3.4, 8, lamp, 0.36);
      g.fillStyle = pick("#f3e4d6", "#ffd592");
      g.fillRect(-1.2, y - 5, 2.4, 3.8);
      fill(g, tiles, `M${-half - 5} ${y - 6.2} Q${-half} ${y - 7.6} ${-half * 0.6} ${y - 10.4} H${half * 0.6} Q${half} ${y - 7.6} ${half + 5} ${y - 6.2} Q0 ${y - 7.6} ${-half - 5} ${y - 6.2} Z`);
    }
    line(g, tiles, 0.9, "M0 -29 V-39 M-1.6 -33 h3.2 M-1.2 -35.4 h2.4");
  };

  const lies = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    const { ridge, stand, way } = countryBehind(look, room, y);
    const far = ridge([[340, 32, 130], [560, 21, 110], [830, 38, 150], [60, 14, 120], [-260, 12, 200]]);
    const near = ridge([[140, 9.4, 96], [300, 9, 70], [650, 13, 110], [960, 8, 110]]);
    far.lies(g, hills, light ? 0.24 : 0.22);
    stand(g, [{ off: 648 }], near.top, () => pagoda(g));
    near.lies(g, meadow, light ? 0.6 : 0.6);
    const water = pick("#c3d8e6", "#34496a");
    way(g, [[-130, 0.2, 0], [-40, 0.8, 1.6], [30, 1, 1.8], [96, 1.8, 1.5], [160, 2.6, 1.2], [214, 3.8, 0.8], [262, 5.2, 0]], water);
    stand(g, PINES, near.top, ({ high }) => pine(g, high));
    stand(g, [{ off: 158 }], (x) => near.top(x) + 1, () => thatched(g));
    stand(g, CHERRIES, (x) => near.top(x) + 1, ({ crown }, i) => farCherry(g, crown, i + 11));
  };
  const moves = (g: Pen, room: NonNullable<Part["room"]>, y: number, turn: number) =>
    countryBehind(look, room, y).stand(g, [{ off: 372 }], () => y - 66, () => farBirds(g, 0, 0, tone(light ? 0.46 : 0.42), [[0, 0, 0.72], [13, 5, 0.62], [21, -3, 0.56]], turn));
  return { lies, moves };
}
