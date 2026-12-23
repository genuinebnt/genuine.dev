import type { Costume, Drawing, Footer, MakeCostume } from "../costume";
import { TAU, haze, seeded } from "../look";
import { at } from "../pen";
import { driftDown } from "../scatter";
import { ghat } from "./ghat";
import { POWDERS, holiInks } from "./inks";
import { pieces } from "./pieces";
import { powder } from "./powder";
import { tools } from "./tools";
import { yard } from "./yard";

const PERIOD = 48;
const HALF = 12;

/** Holi: an old white town that takes on colour as posts are finished, soft powder wherever snow would lie, palash in flower, and the bonfire of the night before. */
export const holi: MakeCostume = (look, moving) => {
  const { light, tone } = look;
  const { lamp } = holiInks(look);
  const { far, front, near, kiosk, face } = ghat(look);
  const { puff, drift, plate, pot, bowl, full, thrown } = powder(look);
  const part = pieces(look);
  const place = yard(look, moving);
  const tool = tools(look);

  const scene: Costume["scene"] = [{ still: far }, { move: (g, t) => near(g, t, moving) }, { still: front }];
  const fromHeader: Drawing = {
    area: { x: 600, y: 0, w: 60, h: 92 },
    move: (g, t) => part.fromHeader(g, 630, Math.sin((t / 6) * TAU) * 0.04),
  };
  const dress: Costume["dress"] = (each) => {
    switch (each.kind) {
      case "card":
        return part.card(each);
      case "tile":
        return part.tile(each);
      case "button":
        return part.lyingOn(50)(each);
      case "bar":
        return part.lyingOn(61)(each);
      case "avatar":
        return part.smudged(each);
      case "rule":
        return part.powderLine(each);
      case "ring":
      case "medal":
        return part.powderRing(each);
      case "tools":
        return part.plateButton(each);
      case "parts":
        return part.bowls(each);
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
        return tool.timerPowder(each);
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

  // ── The footer: rooftops at the right, and colour lying all along the edge ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => [
    {
      area: { x: 0, y: -96, w, h: 96 + Math.max(8, base) },
      still: (g) => {
        const roofs = document.createElement("canvas");
        [roofs.width, roofs.height] = [g.canvas.width, g.canvas.height];
        const p = roofs.getContext("2d")!;
        const m = g.getTransform();
        p.setTransform(m);
        p.lineCap = p.lineJoin = "round";
        const q = seeded(6);
        for (const [x, wide, high] of [[w - 330, 74, 15], [w - 262, 60, 27], [w - 208, 88, 20], [w - 126, 58, 36], [w - 72, 80, 24]]) {
          p.fillStyle = face(0.9 + q() * 0.16);
          p.fillRect(x, -high, wide, high);
          p.beginPath();
          for (let a = x + 1; a < x + wide - 3; a += 5) p.roundRect(a, -high - 3.6, 3.6, 4, [2, 2, 0, 0]);
          p.fill();
          p.strokeStyle = tone(light ? 0.4 : 0.44, light ? [120, 106, 112] : [196, 194, 212]);
          p.lineWidth = 0.5;
          p.strokeRect(x, -high, wide, high + 2);
          for (let a = x + 9; a < x + wide - 6; a += 11) {
            p.fillStyle = light ? tone(0.5, [98, 82, 92]) : q() < 0.6 ? "rgb(255,204,132)" : tone(0.08);
            p.beginPath();
            p.roundRect(a, -high + 5, 4.6, 7.4, [2.3, 2.3, 0, 0]);
            p.fill();
          }
        }
        for (const [x, y, s] of [[w - 292, -15, 0.9], [w - 232, -27, 0.7], [w - 164, -20, 1.24], [w - 97, -36, 0.8], [w - 30, -24, 1.1]]) kiosk(p, x, y - 3, s, 1.05);
        for (const [i, [x, y, R]] of [[w - 290, -10, 24], [w - 236, -22, 24], [w - 170, -22, 32], [w - 104, -28, 28], [w - 40, -20, 30], [w - 150, -46, 16], [w - 200, -8, 20]].entries()) thrown(p, x, y, R, POWDERS[i], i + 2, light ? 0.9 : 0.8);
        g.drawImage(roofs, -m.e / m.a, -m.f / m.d, roofs.width / m.a, roofs.height / m.d);
        if (!light) haze(g, w - 170, -12, 190, 24, 0, `rgb(${lamp})`, 0.1);
        for (const [x0, x1, h, seed, n] of [[0, 190, 4, 3, 4], [w * 0.2, w * 0.33, 2, 5, 3], [w * 0.42, w * 0.5, 1.6, 7, 2], [w * 0.58, w - 380, 2.4, 11, 4], [w - 400, w, 4.4, 13, 6]]) drift(g, x0, x1, 0, h, seed, n);
        plate(g, w - 400, 0.6, 62, ["rose", "yellow", "teal", "orange", "violet"]);
        at(g, w - 454, 0.6, 0, 0.8, () => pot(g, "teal", 3));
        at(g, 52, 0.6, 0, 0.86, () => pot(g, "rose", 5));
        at(g, 84, 0.6, 0, 1.3, () => bowl(g, "yellow", 5));
        if (field) at(g, field.x, 0, 0, 1, () => part.settled(g, field, 94, 0.8));
        bars.forEach((bar, i) => {
          if (i % 2) return;
          haze(g, bar.x + bar.w / 2, bar.y - 1, 4.4, 2.2, 0, full[POWDERS[i % 5]], 0.9);
        });
      },
    },
  ];
  /** Soft colour comes down the margins as snow would. */
  const air: Costume["air"] = (g, t, where) => driftDown(g, t, where, 7, HALF, (pen, x, y, q, i) => puff(pen, x, y, 9 + q() * 6, POWDERS[i % 5], 0.62, i + 2));
  return { period: PERIOD, gust: tool.gust, avatarMargin: "0 4px 0 8px", scene, fromHeader, fillsStrip: true, dress, footer, air };
};
