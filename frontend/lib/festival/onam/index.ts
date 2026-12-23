import type { Costume, Drawing, Footer, MakeCostume } from "../costume";
import { TAU, haze, seeded } from "../look";
import { at } from "../pen";
import { driftDown, scatter } from "../scatter";
import { backwater } from "./backwater";
import { snakeBoat } from "./boat";
import { flowers } from "./flowers";
import { onamInks } from "./inks";
import { lamps } from "./lamp";
import { palms } from "./palm";
import { pieces } from "./pieces";
import { tools } from "./tools";
import { yard } from "./yard";

/** The snake boat takes four rounds of everything else. */
const PERIOD = 48;
const HALF = 12;

/** Onam: the backwaters, a snake boat, a flower carpet that grows ring by ring, brass lamps, garlands and the gold border of festival cloth. */
export const onam: MakeCostume = (look, moving) => {
  const { light } = look;
  const { earth, lamp } = onamInks(look);
  const { far, passing, land, near } = backwater(look);
  const { petal, marigold } = flowers(look);
  const { palm } = palms(look);
  const { standing } = lamps(look);
  const { canoe } = snakeBoat(look);
  const part = pieces(look);
  const place = yard(look, moving);
  const tool = tools(look);

  const scene: Costume["scene"] = [{ still: far }, { move: (g, t) => passing(g, t, moving) }, { still: land }, { move: (g, t) => near(g, t, moving) }];
  const fromHeader: Drawing = {
    area: { x: 594, y: 0, w: 74, h: 92 },
    move: (g, t) => part.fromHeader(g, 630, (i) => Math.sin((t / 6) * TAU + i * 1.3) * 0.035),
  };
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
        return part.garlanded(each);
      case "rule":
        return part.garlandLine(each);
      case "ring":
      case "medal":
        return part.flowerRing(each);
      case "tools":
        return part.hangingLamp(each);
      case "parts":
        return part.carpets(each);
      case "lost":
      case "empty":
        return place.lost(each);
      case "shelf":
        return place.besideArticles(each);
      case "heading":
        return place.besideLibrary(each);
      case "calendar":
        return place.besideCalendar(each);
      case "day":
        return place.theDay(each);
      case "timer":
        return tool.timerGarland(each);
      case "welcome":
        return tool.welcome(each);
      case "thinking":
        return tool.thinking(each);
      case "date":
        return tool.theDate(each);
      case "panel":
        return tool.panel(each);
      case "strip":
        return tool.strip(each);
      default:
        return null;
    }
  };

  // ── The footer: its top edge is the water's bank, with palms at both ends, a boat drawn up and a lamp ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    /** How high the bank at the right end is. */
    const rise = (x: number) => 9 * Math.max(0, (x - w + 520) / 520) ** 1.4;
    return [
    {
      area: { x: 0, y: -100, w, h: 100 + Math.max(8, base) },
      still: (g) => {
        const q = seeded(3);
        const G = g.createLinearGradient(w - 520, 0, w, 0);
        G.addColorStop(0, `rgba(${earth},0)`);
        G.addColorStop(1, `rgba(${earth},${light ? 0.5 : 0.26})`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(w - 520, 0);
        for (let x = w - 520; x <= w; x += 10) g.lineTo(x, -rise(x));
        g.lineTo(w, 0);
        g.fill();
        palm(g, w - 46, -8, 66, -18, 21);
        palm(g, w - 128, -6, 52, 9, 8);
        palm(g, w - 8, -9, 44, 5, 33);
        palm(g, 34, 0, 58, 14, 5);
        palm(g, 84, 0, 38, -7, 12);
        at(g, w - 300, -4.4, 0.02, 1.1, () => canoe(g));
        if (!light) haze(g, w - 206, -4, 50, 8, 0, `rgb(${lamp})`, 0.3);
        scatter(g, { x: 0, y: 0, w: w * 0.99, h: 200, r: 0 }, 34, 93, part.lying);
        for (const [x, count, seed] of [[w - 240, 12, 2], [w - 400, 9, 4], [120, 10, 7]]) scatter(g, { x: x - 60, y: x > w / 2 ? -rise(x) : 0, w: 120, h: 80, r: 0 }, count, seed, part.lying);
        if (field) scatter(g, field, 5, 94, part.lying);
        bars.forEach((bar, i) => i % 3 === 1 && (q() < 0.4 ? marigold(g, bar.x + bar.w / 2, bar.y - 2, 2.8, "orange", 0.7) : petal(g, bar.x + bar.w / 2, bar.y - 1, ((i % 3) - 1) * 0.4, 5, 0.6, "yellow")));
      },
    },
    {
      area: { x: w - 270, y: -106, w: 128, h: 110 },
      move: (g, t) => at(g, w - 206, -5, 0, 1, () => standing(g, (t / 3) * TAU)),
    },
  ];
  };
  const kinds = ["yellow", "orange", "white", "red"] as const;
  const air: Costume["air"] = (g, t, where) => driftDown(g, t, where, 7, HALF, (pen, x, y, q, i, p) => petal(pen, x, y, p * 11 + i, 4 + q() * 1.8, Math.cos(p * 22 + i), kinds[i % 4]));
  return { period: PERIOD, day: "09-12", avatarMargin: "0 4px 0 8px", scene, fromHeader, dress, footer, air };
};
