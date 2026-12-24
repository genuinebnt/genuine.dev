import type { Part } from "../costume";
import { countryBehind, farBuildings, type Rise } from "../country";
import { TAU, seeded, type Look, type Pen, type Rgb } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { easterInks } from "./inks";

/** Round trees in groups, how far left of the garden, how high each is, and whether it is in flower. */
const TREES = [
  { off: 196, high: 22, flowers: false },
  { off: 262, high: 26, flowers: true },
  { off: 277, high: 19, flowers: true },
  { off: 474, high: 18, flowers: false },
  { off: 486, high: 26, flowers: false },
  { off: 500, high: 22, flowers: true },
  { off: 513, high: 28, flowers: false },
  { off: 527, high: 19, flowers: false },
  { off: 764, high: 24, flowers: false },
  { off: 940, high: 20, flowers: true },
  { off: 954, high: 26, flowers: false },
];
const HILLS: Rise[] = [[-330, 17, 150], [-90, 12, 120], [90, 15, 130], [380, 24, 150], [700, 32, 130], [1010, 20, 160]];
const MILL = [{ off: 700 }];
const SHEEP = [{ off: 334, size: 1 }, { off: 346, size: 0.62 }, { off: 372, size: 0.9 }, { off: 418, size: 0.8 }];

/** The hills round the village on Easter morning: a church, sheep with a lamb, and a mill on the furthest rise. */
export function pasture(look: Look) {
  const { light, tone } = look;
  const { paints } = easterInks(look);
  const pick = dayOrNight(look);
  const { church, cottage } = farBuildings(look, { wall: pick("#f6efe4", "#676b70"), roof: pick("#c08f7c", "#4a4650"), dark: pick("#d9cbbb", "#4b4d56"), glass: pick("#9aa6ae", "#ffd894"), lamp: [255, 208, 130] });
  const [hills, field]: Rgb[] = light ? [[168, 192, 160], [186, 210, 158]] : [[92, 122, 100], [62, 92, 64]];

  const roundTree = (g: Pen, high: number, flowers: boolean, seed: number) => {
    const q = seeded(seed);
    const R = high * 0.34;
    line(g, tone(light ? 0.5 : 0.4, [124, 98, 78]), 1, `M0 1 V${-high * 0.5}`);
    for (let i = 0; i < 7; i++) {
      const [turn, far] = [q() * TAU, 0.3 + q() * 0.4];
      g.fillStyle = tone((light ? 0.34 : 0.3) + q() * 0.14, flowers ? paints.p : light ? [112, 156, 96] : [104, 146, 98]);
      g.beginPath();
      g.arc(Math.cos(turn) * far * R, -high * 0.66 + Math.sin(turn) * far * R, R * (0.56 + q() * 0.2), 0, TAU);
      g.fill();
    }
  };
  const sheep = (g: Pen) => {
    line(g, pick("#7a6f6a", "#8b8690"), 0.8, "M-2.6 0 V-3 M-1 .2 V-3 M2 0 V-3 M3.2 .2 V-3");
    g.fillStyle = pick("#ffffff", "#c6ccd6");
    g.strokeStyle = tone(0.34, light ? [120, 130, 120] : [40, 50, 60]);
    g.lineWidth = 0.4;
    g.beginPath();
    g.ellipse(0.3, -4.6, 4.6, 2.9, 0, 0, TAU);
    g.fill();
    g.stroke();
    fill(g, pick("#7a6f6a", "#6c6a76"), "M-6.4 -5.4 a1.7 1.3 .5 1 0 3 -1 a1.7 1.3 .5 1 0 -3 1");
  };
  /** A field gate between two posts, 20 wide. */
  const gate = (g: Pen) => {
    const wood = tone(light ? 0.56 : 0.42, [150, 122, 98]);
    line(g, wood, 1.5, "M-10 1 V-10.4 M10 1 V-10.4");
    line(g, wood, 0.9, "M-10 -1.6 H10 M-10 -4.4 H10 M-10 -7.2 H10 M-10 -1.6 L10 -7.2");
  };
  /** A windmill 34 high, without its sails. */
  const mill = (g: Pen) => {
    fill(g, pick("#efe4d8", "#62646c"), "M-5 .6 L-3.2 -17 H3.2 L5 .6 Z");
    fill(g, pick("#b88a78", "#4a4650"), "M-3.8 -16.8 Q0 -24 3.8 -16.8 Z M-1.2 .6 v-4.4 h2.4 v4.4 z");
  };
  const sails = (g: Pen) => {
    line(g, tone(light ? 0.6 : 0.5, [130, 110, 100]), 0.7, "M0 0 L9.6 -8 M0 0 L8 9.6 M0 0 L-9.6 8 M0 0 L-8 -9.6");
    fill(g, pick("rgba(255,255,255,.9)", "rgba(190,196,206,.5)"), "M2 -1.6 L9.6 -8 L11.2 -6 L3.4 .4 Z M1.6 2 L8 9.6 L6 11.2 L-.2 3.6 Z M-2 1.6 L-9.6 8 L-11.2 6 L-3.4 -.4 Z M-1.6 -2 L-8 -9.6 L-6 -11.2 L.2 -3.6 Z");
  };

  const lies = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    const { ridge, stand } = countryBehind(look, room, y);
    const back = ridge(HILLS);
    const near = ridge([[236, 13, 110], [500, 7, 100], [800, 15, 140], [30, 4, 60]]);
    back.lies(g, hills, light ? 0.42 : 0.4);
    stand(g, MILL, back.top, () => mill(g));
    near.lies(g, field, light ? 0.72 : 0.7);
    stand(g, TREES, near.top, ({ high, flowers }, i) => roundTree(g, high, flowers, i + 5));
    stand(g, [{ off: 232 }], (x) => near.top(x) + 1, () => church(g));
    stand(g, [{ off: 912 }], (x) => near.top(x) + 1, () => cottage(g));
    stand(g, SHEEP, (x) => near.top(x) + 2.4, ({ size }) => {
      g.scale(size, size);
      sheep(g);
    });
    stand(g, [{ off: 90 }], (x) => near.top(x) + 1, () => gate(g));
  };
  /** The mill's sails go round once in a `turn`. */
  const moves = (g: Pen, room: NonNullable<Part["room"]>, y: number, turn: number) => {
    const { ridge, stand } = countryBehind(look, room, y);
    stand(g, MILL, ridge(HILLS).top, () => at(g, 0, -18.4, turn, 1, () => sails(g)));
  };
  return { lies, moves };
}
