import { CLEAR_CORNER, NO_DAY, PLAIN_NUMBERS, type Costume, type Drawing, type Footer, type MakeCostume, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { ownOf } from "../../themeOptions";
import { HOW_MANY } from "../amount";
import { SCENE } from "../backdrop";
import { TAU } from "../look";
import { at } from "../pen";
import { driftDown, scatter, smaller, withFallingBeside, type Falling } from "../scatter";
import { lunarNewYearAlive } from "./alive";
import { court } from "./court";
import { courtyard } from "./courtyard";
import { lanterns } from "./lantern";
import { lunarNewYearPages } from "./pages";
import { pieces } from "./pieces";
import { plum } from "./plum";
import { tools } from "./tools";

/** The clouds round the dragon take the longest. */
const PERIOD = 24;
const HALF = 12;

/** Chinese New Year: a dragon over a palace with gold roofs, lanterns, plum blossom, red cord, a little gilt, and the year's animal cut from paper. */
const make: MakeCostume = (look, moving) => {
  const alive = lunarNewYearAlive(look);
  const { far, flight, front, tree, near } = court(look);
  const { petal, twig, flower } = plum(look);
  const { hang } = lanterns(look);
  const part = pieces(look);
  const place = courtyard(look, moving);
  const tool = tools(look);

  const scene: Costume["scene"] = [
    { still: far },
    { move: flight },
    {
      still: (g) => {
        front(g);
        tree(g);
      },
    },
    { move: (g, t) => near(g, t, moving) },
  ];

  const parts: Parts = {
    card: part.card,
    tile: part.tile,
    button: part.button,
    bar: part.bar,
    avatar: part.mandarin,
    rule: part.cordLine,
    ring: part.windowRing,
    medal: part.windowRing,
    tools: part.lanternButton,
    parts: part.lanternCord,
    lost: place.lost,
    empty: place.lost,
    // No petal starts over the dragon: up there it would hang alone in an empty sky.
    shelf: (each) => withFallingBeside({ ...each, room: each.room && { ...each.room, tall: Math.min(each.room.tall, 62) } }, place.besideArticles(each), moving, falls),
    heading: place.besideLibrary,
    calendar: place.besideCalendar,
    day: place.theDay,
    welcome: tool.welcome,
    thinking: tool.thinking,
    date: tool.theDate,
    panel: tool.panel,
    search: tool.search,
    lead: tool.lead,
    key: tool.key,
    strip: tool.strip,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
  };

  // ── The footer: a plum bough from the right with two lanterns in it, tea laid out under a lantern, and petals along the edge ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    return [
      {
        area: { x: 0, y: -96, w, h: 96 + Math.max(8, base) },
        still: (g) => {
          if (isLow) {
            twig(g, w + 8, -36, Math.PI - 0.2, 150, 17, { R: 3.8, w: 2.4, many: 1.2 });
            twig(g, -8, -26, 0.1, 58, 31, { R: 3.8, w: 1.8, many: 0.85 });
          } else {
            twig(g, w + 8, -46, Math.PI - 0.02, 300, 17, { R: 5, w: 4, many: 1.6 });
            twig(g, w - 70, -50, Math.PI + 0.5, 90, 23, { R: 4.6, w: 2 });
            twig(g, w + 6, -78, Math.PI - 0.14, 170, 29, { R: 4.8, w: 2.6, many: 1.4 });
            twig(g, -8, -34, 0.12, 110, 31, { R: 4.4, w: 2.2, many: 0.85 });
          }
          at(g, fromRight(1118), 0, 0, 0.84, () => place.standing(g));
          at(g, fromRight(1152), 0, 0, 0.84, () => place.teaTable(g));
          scatter(g, { x: 0, y: 0, w: w * 0.99, h: 200, r: 0 }, 34, 93, part.lying);
          for (const [x, count, seed] of [[fromRight(1200), 9, 2], [fromRight(1330), 14, 4], [70, 10, 7]]) scatter(g, { x: x - 60, y: 0, w: 120, h: 80, r: 0 }, count, seed, part.lying);
          if (field) {
            scatter(g, field, 4, 94, part.lying, { clearOf: field.w - 26 });
            part.trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
          // The days with the most to read are in flower.
          const tallest = Math.max(...bars.map((bar) => bar.h));
          bars.forEach((bar, i) => {
            const x = bar.x + bar.w / 2;
            if (bar.h > tallest * 0.6) flower(g, x, bar.y - 2, 3.6, i, 0.9);
            else if (i % 3 === 1) petal(g, x, bar.y - 1, 0, 5, 0.6);
          });
        },
      },
      {
        area: { x: w - 260, y: -84, w: 260, h: 84 },
        move: (g, t) => {
          const q = (t / 6) * TAU;
          // Each hangs from the bough over it: how far from the right, how high the bough is there, the cord, the size.
          const hung = isLow ? [[58, -27, 3, 0.52], [96, -25, 3, 0.38]] : [[150, -62, 8, 0.9], [214, -59, 7, 0.66]];
          hung.forEach(([x, y, cord, size], i) => hang(g, w - x, y, cord, size, Math.sin(q + i * 1.6) * 0.05));
        },
      },
    ];
  };

  const petals: Falling = { count: 7 * HOW_MANY[ownOf("lunar_new_year", look).petals], seconds: HALF, half: 4.4, place: (g, x, y, q, i, p) => petal(g, x, y, p * 11 + i, 4 + q() * 1.8, Math.cos(p * 22 + i)) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, petals);
  const falls = smaller(petals, 7, 0.75);
  return { period: PERIOD, day: NO_DAY.moon, avatarMargin: "0 4px 0 12px", scene, corner: CLEAR_CORNER, parts, footer, air, falls, ...alive };
};

export const lunarNewYear: Theme = { make, pages: lunarNewYearPages };
