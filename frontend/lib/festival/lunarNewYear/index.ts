import type { Costume, Drawing, Footer, MakeCostume } from "../costume";
import { SCENE } from "../backdrop";
import { TAU } from "../look";
import { driftDown, scatter, smaller, withFallingBeside, type Falling } from "../scatter";
import { court } from "./court";
import { courtyard } from "./courtyard";
import { lanterns } from "./lantern";
import { pieces } from "./pieces";
import { plum } from "./plum";
import { tools } from "./tools";

/** The clouds round the dragon take the longest. */
const PERIOD = 24;
const HALF = 12;

/** Chinese New Year: a dragon over a palace with gold roofs, lanterns, plum blossom, red cord, a little gilt, and the year's animal cut from paper. */
export const lunarNewYear: MakeCostume = (look, moving) => {
  const { far, flight, front, tree, near } = court(look);
  const { petal, twig } = plum(look);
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

  const dress: Costume["dress"] = (each) => {
    switch (each.kind) {
      case "card":
        return part.card(each);
      case "tile":
        return part.tile(each);
      case "button":
        return part.lyingOn(8, 2, 50)(each);
      case "bar":
        return part.lyingOn(8, 3, 61)(each);
      case "avatar":
        return part.mandarin(each);
      case "rule":
        return part.cordLine(each);
      case "ring":
      case "medal":
        return part.windowRing(each);
      case "tools":
        return part.lanternButton(each);
      case "parts":
        return part.lanternCord(each);
      case "lost":
      case "empty":
        return place.lost(each);
      case "shelf":
        // No petal starts over the dragon: up there it would hang alone in an empty sky.
        return withFallingBeside({ ...each, room: each.room && { ...each.room, tall: Math.min(each.room.tall, 62) } }, place.besideArticles(each), moving, smaller(petals, 7, 0.75));
      case "heading":
        return place.besideLibrary(each);
      case "calendar":
        return place.besideCalendar(each);
      case "day":
        return place.theDay(each);
      case "timer":
        return tool.timerCord(each);
      case "welcome":
        return tool.welcome(each);
      case "thinking":
        return tool.thinking(each);
      case "date":
        return tool.theDate(each);
      case "panel":
        return tool.panel(each);
      case "search":
        return tool.search(each);
      case "lead":
        return tool.lead(each);
      case "key":
        return tool.key(each);
      case "strip":
        return tool.strip(each);
      default:
        return null;
    }
  };

  // ── The footer: a plum bough from the right with two lanterns in it, and petals along the edge ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    return [
      {
        area: { x: 0, y: -96, w, h: 96 + Math.max(8, base) },
        still: (g) => {
          twig(g, w + 8, -46, Math.PI - 0.02, 300, 17, { R: 5, w: 4, many: 1.6 });
          twig(g, w - 70, -50, Math.PI + 0.5, 90, 23, { R: 4.6, w: 2 });
          twig(g, w + 6, -78, Math.PI - 0.14, 170, 29, { R: 4.8, w: 2.6, many: 1.4 });
          twig(g, -8, -34, 0.12, 110, 31, { R: 4.6, w: 2.4, many: 1.2 });
          scatter(g, { x: 0, y: 0, w: w * 0.99, h: 200, r: 0 }, 34, 93, part.lying);
          for (const [x, count, seed] of [[fromRight(1200), 9, 2], [fromRight(1330), 14, 4], [70, 10, 7]]) scatter(g, { x: x - 60, y: 0, w: 120, h: 80, r: 0 }, count, seed, part.lying);
          if (field) scatter(g, field, 4, 94, part.lying);
          bars.forEach((bar, i) => i % 3 === 1 && petal(g, bar.x + bar.w / 2, bar.y - 1, ((i % 3) - 1) * 0.4, 5, 0.6));
        },
      },
      {
        area: { x: w - 260, y: -84, w: 260, h: 84 },
        move: (g, t) => {
          const q = (t / 6) * TAU;
          hang(g, w - 150, -46, 5, 0.9, Math.sin(q) * 0.05, 1);
          hang(g, w - 214, -44, 5, 0.66, Math.sin(q + 1.6) * 0.05, 1);
        },
      },
    ];
  };

  const petals: Falling = { count: 7, seconds: HALF, place: (g, x, y, q, i, p) => petal(g, x, y, p * 11 + i, 4 + q() * 1.8, Math.cos(p * 22 + i)) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, petals);
  return { period: PERIOD, avatarMargin: "0 4px 0 12px", scene, dress, footer, air };
};
