import type { Part } from "../costume";
import { countryBehind, farBirds, farBuildings, type Rise } from "../country";
import { TAU, type Look, type Pen, type Rgb } from "../look";
import { dayOrNight, line } from "../pen";
import { autumnInks } from "./inks";
import type { wood } from "./wood";

/** The trees, how far left of the orchard: by the farm, one alone in the field, a wood, and two by the church. Then height, colour and strength. */
const TREES = [
  { off: 176, high: 34, leaf: 0, near: 0.86 },
  { off: 262, high: 27, leaf: 3, near: 0.7 },
  { off: 274, high: 36, leaf: 2, near: 0.8 },
  { off: 398, high: 24, leaf: 1, near: 0.6 },
];
const WOOD = [
  { off: 498, high: 20, leaf: 1 },
  { off: 510, high: 29, leaf: 0 },
  { off: 521, high: 24, leaf: 3 },
  { off: 531, high: 34, leaf: 2 },
  { off: 544, high: 30, leaf: 0 },
  { off: 556, high: 36, leaf: 1 },
  { off: 569, high: 26, leaf: 2 },
  { off: 578, high: 31, leaf: 3 },
  { off: 592, high: 19, leaf: 0 },
  { off: 846, high: 25, leaf: 2 },
  { off: 896, high: 21, leaf: 0 },
];
const BALES = [{ off: 92 }, { off: 119 }, { off: 338 }, { off: 356 }];
const COTTAGE = [{ off: 208 }];
const FIELDS: Rise[] = [[210, 15, 118], [470, 5, 90], [760, 8, 120], [1060, 11, 130]];
const POSTS = Array.from({ length: 13 }, (_, i) => ({ off: 640 + i * 11 }));

/** The farm the orchard belongs to: a house and a barn on a mown rise, a lane to them, a wood, and a church a long way off. */
export function farm(look: Look, { tree }: Pick<ReturnType<typeof wood>, "tree">) {
  const { light, tone } = look;
  const { lamp } = autumnInks(look);
  const pick = dayOrNight(look);
  const { cottage, church, smoke } = farBuildings(look, {
    wall: pick("#ead9c4", "#6d6058"),
    roof: pick("#b3705a", "#54403c"),
    dark: pick("#cbb59c", "#4c4340"),
    glass: pick("#8b7a70", "#ffd894"),
    lamp,
  });
  const shed = farBuildings(look, { wall: pick("#c58a70", "#5e463e"), roof: pick("#9a8478", "#443a3a"), dark: pick("#a56c56", "#432f2b"), glass: "", lamp });
  const field: Rgb = light ? [226, 206, 156] : [92, 80, 54];
  const hills: Rgb = light ? [206, 178, 150] : [104, 88, 80];

  const lies = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    const { ridge, stand, way, along } = countryBehind(look, room, y);
    const back = ridge([[60, 11, 150], [540, 22, 190], [900, 15, 150], [-300, 10, 220]]);
    const near = ridge(FIELDS);
    back.lies(g, hills, light ? 0.3 : 0.26);
    stand(g, WOOD, back.top, ({ off, high, leaf }) => tree(g, off, 0, 2, high, leaf, light ? 0.5 : 0.42));
    stand(g, [{ off: 872 }], back.top, () => {
      g.scale(0.86, 0.86);
      church(g);
    });
    near.lies(g, field, light ? 0.62 : 0.5);
    // Rows the mower left, following the rise.
    for (let i = 1; i < 5; i++) {
      let row = "";
      for (let off = 100; off <= 330; off += 10) {
        const x = along(off);
        row += `${row ? "L" : "M"}${x} ${y - (y - near.top(x)) * (1 - i * 0.19)}`;
      }
      if (along(330) > room.x + room.w - room.free + 60) line(g, tone(light ? 0.5 : 0.36, [186, 152, 92]), 0.6, row);
    }
    way(g, [[-110, 0.2, 0], [-30, 0.8, 1.4], [40, 1.4, 1.7], [104, 4, 1.3], [150, 9, 0.9], [196, 14.4, 0.5]], tone(light ? 0.62 : 0.4, light ? [214, 190, 160] : [150, 130, 110]));
    stand(g, POSTS, near.top, (_, i) => line(g, tone(light ? 0.42 : 0.4, [120, 94, 74]), 0.8, `M0 1 V-4.6${i ? " M0 -3.6 L11 -3.8 M0 -1.8 L11 -2" : ""}`));
    stand(g, TREES, near.top, ({ off, high, leaf, near: strong }) => tree(g, off, 0, 1.4, high, leaf, strong * (light ? 0.86 : 0.7)));
    stand(g, [{ off: 238 }], near.top, () => shed.barn(g));
    stand(g, COTTAGE, near.top, () => cottage(g));
    stand(g, BALES, near.top, () => {
      g.fillStyle = tone(light ? 0.76 : 0.5, [206, 168, 98]);
      g.beginPath();
      g.arc(0, -2.8, 3.3, 0, Math.PI * 2);
      g.fill();
      line(g, tone(light ? 0.8 : 0.36, [166, 126, 66]), 0.5, "M-1.7 -2.8 a1.7 1.7 0 1 1 1.7 1.7 M-3.3 -2.8 a3.3 3.3 0 1 0 6.6 0 a3.3 3.3 0 1 0 -6.6 0");
    });
  };
  /** Somebody at home has a fire, and geese are on their way south. */
  const moves = (g: Pen, room: NonNullable<Part["room"]>, y: number, turn: number) => {
    const { ridge, stand } = countryBehind(look, room, y);
    stand(g, COTTAGE, ridge(FIELDS).top, () => smoke(g, -5.6, -19, turn / TAU));
    stand(g, [{ off: 420 }], () => y - 82, () => farBirds(g, 0, 0, tone(light ? 0.5 : 0.42), [[0, 0, 0.8], [10, -4, 0.74], [20, -8.4, 0.68], [11, 4.6, 0.74], [22, 9, 0.66], [32, -12, 0.6]], turn));
  };
  return { lies, moves };
}
