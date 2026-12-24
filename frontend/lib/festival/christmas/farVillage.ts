import type { Part } from "../costume";
import { countryBehind, farBuildings, type Rise } from "../country";
import type { firs } from "../firs";
import { haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { at, dayOrNight, line } from "../pen";
import { snowInks } from "../snow";
import { warmInk } from "./inks";

/** The village, how far left of the bookshop each house stands, how large, and which way its gable looks. */
const HOUSES = [
  { off: 148, size: 0.86, turned: 1 },
  { off: 176, size: 1, turned: -1 },
  { off: 246, size: 0.92, turned: 1 },
  { off: 272, size: 0.74, turned: -1 },
  { off: 776, size: 0.9, turned: 1 },
];
const FIELDS: Rise[] = [[210, 10, 120], [470, 5, 80], [776, 12, 100], [1020, 7, 90]];
/** Firs, how high each is: two by the first houses, a wood on the hill, a few round the last house. */
const FIRS = [
  { off: 122, high: 30 },
  { off: 194, high: 24 },
  { off: 292, high: 28 },
  { off: 300, high: 20 },
  { off: 446, high: 18 },
  { off: 458, high: 27 },
  { off: 468, high: 22 },
  { off: 479, high: 34 },
  { off: 491, high: 26 },
  { off: 503, high: 38 },
  { off: 516, high: 30 },
  { off: 527, high: 22 },
  { off: 541, high: 27 },
  { off: 552, high: 17 },
  { off: 748, high: 30 },
  { off: 800, high: 22 },
  { off: 1000, high: 26 },
  { off: 1012, high: 18 },
];

/** The village the bookshop belongs to, in the snow below a wood: a few roofs and a church, somebody at home in each, and one house far out. */
export function farVillage(look: Look, { fir }: Pick<ReturnType<typeof firs>, "fir">) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const pick = dayOrNight(look);
  const { cottage, church, smoke } = farBuildings(look, {
    wall: pick("#c9b3a4", "#4b4a58"),
    roof: light ? "#f4f8fd" : tone(0.72, snow),
    edge: light ? tone(0.56, snowEdge) : undefined,
    dark: pick("#a98f80", "#393846"),
    glass: pick("#e9b866", "#ffd894"),
    lamp: warmInk(look),
  });
  const [hills, field]: Rgb[] = light ? [[176, 194, 220], [255, 255, 255]] : [[88, 108, 146], [104, 124, 162]];

  const lies = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    const { ridge, stand } = countryBehind(look, room, y);
    const back = ridge([[60, 14, 130], [500, 26, 150], [860, 16, 150], [-290, 14, 190]]);
    const near = ridge(FIELDS);
    back.lies(g, hills, light ? 0.3 : 0.26);
    const q = seeded(4);
    const wooded = ({ off }: { off: number }) => off > 440 && off < 560;
    stand(g, FIRS.filter(wooded), (x) => back.top(x) + 2, ({ high }) => fir(g, q, 0, 0, high, light ? 0.36 : 0.28, false));
    near.lies(g, field, light ? 0.96 : 0.34);
    let edge = "";
    for (let off = 40; off < 330; off += 6) edge += `${edge ? "L" : "M"}${room.x - off} ${near.top(room.x - off)}`;
    if (room.free - room.w > 400) line(g, light ? tone(0.3, snowEdge) : tone(0.3, snow), 0.5, edge);
    stand(g, FIRS.filter((one) => !wooded(one)), (x) => near.top(x) + 1, ({ high }) => fir(g, q, 0, 0, high, light ? 0.56 : 0.4, false));
    if (!light) stand(g, [{ off: 212 }], near.top, () => haze(g, 0, 0, 90, 3, 0, "rgb(255,208,130)", 0.2));
    stand(g, [{ off: 214 }], (x) => near.top(x) + 1, () => church(g));
    stand(g, HOUSES, (x) => near.top(x) + 1, ({ size, turned }) => {
      g.scale(size, size);
      g.scale(turned, 1);
      cottage(g);
    });
  };
  /** Every other house has a fire. `turn` is from 0 to 1 for one round of its smoke. */
  const moves = (g: Pen, room: NonNullable<Part["room"]>, y: number, turn: number) => {
    const { ridge, stand } = countryBehind(look, room, y);
    stand(g, HOUSES, (x) => ridge(FIELDS).top(x) + 1, ({ size, turned }, i) => {
      if (i % 2) return;
      at(g, 0, 0, 0, size, () => {
        // Turned round, so that the wind is the one at the bookshop's chimney.
        g.scale(-1, 1);
        smoke(g, 5.6 * turned, -19, turn);
      });
    });
  };
  return { lies, moves };
}
