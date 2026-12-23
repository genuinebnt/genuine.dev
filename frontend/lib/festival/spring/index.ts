import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { SCENE } from "../backdrop";
import { cherry } from "../cherry";
import { TAU, glow, seeded, type Pen } from "../look";
import { rimLight } from "../rim";
import { driftDown, gusty, scatter, type Place } from "../scatter";
import { onStrip } from "../strip";
import { bay } from "./bay";
import { garden } from "./garden";
import { springInks } from "./inks";
import { springStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 12;

/** Cherry blossom: petals settle on every edge, and lift again when a reader points at one. */
export const spring: MakeCostume = (look, moving) => {
  const strip = onStrip(springStrip(look));
  const { light, tone } = look;
  const { vermilion, lamp } = springInks(look);
  const flowers = cherry(look);
  const { blossom, bud, petal, twig, pinks, bark } = flowers;
  const { far, near } = bay(look);

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far, move: (g, t) => near(g, t, moving) }];

  /** A glass wind bell with a painted blossom, and a strip of paper under it that turns in the wind. */
  const windBell = (g: Pen, x: number, swing: number, turn: number) => {
    const string = tone(light ? 0.6 : 0.7);
    const glass = light ? [96, 150, 190] : [170, 210, 236];
    g.save();
    g.translate(x, 0);
    g.rotate(swing * 0.4);
    g.strokeStyle = string;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 9);
    g.stroke();
    g.translate(0, 9);
    g.beginPath();
    g.moveTo(-6.4, 12);
    g.bezierCurveTo(-11.4, 7, -9.6, 0, 0, 0);
    g.bezierCurveTo(9.6, 0, 11.4, 7, 6.4, 12);
    g.closePath();
    g.fillStyle = `rgba(${glass},.2)`;
    g.fill();
    g.strokeStyle = `rgba(${glass},.95)`;
    g.lineWidth = 0.8;
    g.stroke();
    g.beginPath();
    g.ellipse(0, 12, 6.4, 1.1, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = `rgba(255,255,255,${light ? 0.95 : 0.6})`;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(-0.6, 6.6, 6.3, Math.PI * 1.04, Math.PI * 1.36);
    g.stroke();
    blossom(g, 2.6, 6.6, 3, 0.3);
    petal(g, -3, 9, 0.4, 2.6);
    g.fillStyle = tone(0.9, vermilion);
    g.beginPath();
    g.arc(0, 0.2, 1.2, 0, TAU);
    g.fill();
    g.rotate(swing * 1.4);
    g.strokeStyle = g.fillStyle = string;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, 2);
    g.lineTo(0, 21);
    g.stroke();
    g.beginPath();
    g.arc(0, 13.6, 1.3, 0, TAU);
    g.fill();
    const facing = Math.cos(turn);
    g.translate(0, 21);
    g.scale(Math.max(0.25, Math.abs(facing)), 1);
    const [front, back] = light ? ["#fbeef1", "#f3d7de"] : [tone(0.86, [250, 226, 232]), tone(0.72, [240, 200, 212])];
    g.fillStyle = facing > 0 ? front : back;
    g.strokeStyle = tone(light ? 0.5 : 0.3, pinks.d);
    g.lineWidth = 0.5;
    g.beginPath();
    g.rect(-3.4, 0, 6.8, 19);
    g.fill();
    g.stroke();
    blossom(g, 0, 13.4, 2.4);
    g.strokeStyle = tone(0.75, vermilion);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, 3);
    g.lineTo(0, 8);
    g.stroke();
    g.restore();
  };
  const fromHeader: Drawing = {
    area: { x: 606, y: 0, w: 44, h: 54 },
    move: (g, t) => {
      const q = (t / 6) * TAU;
      windBell(g, 628, Math.sin(q) * 0.09 + Math.sin(q * 2.5) * 0.03, Math.sin(q * 0.5) * 1.6);
    },
  };

  // ── The parts of the page ──
  const lying: Place = (g, x, y, q, i, wind) => {
    const size = 4.2 + q() * 2.2;
    const turn = 0.5 + q() * 0.5;
    petal(g, x, y - size * 0.24 * turn - q() * 1.6, (q() - 0.5) * 0.7 + wind * 6, size, wind ? Math.cos(wind * 8 + i) : turn);
  };
  const grounds = garden(look, moving, flowers);
  const { timerBranch, thinking, welcome, petalPanel, gardenSearch, gardenFacts, petalKey, partsTwig, medalFlower, besideLibrary, besideCalendar } = tools(look, { flowers, grounds, lying });
  const card = ({ box, index, isEmpty }: Part): Drawing => {
    const reach = box.w > 300 ? 54 : 42;
    const hasSprig = index % 3 === 2 && isEmpty({ x: box.w - reach * 1.6, y: 0, w: reach * 1.6, h: reach * 0.9 });
    const sprig = (g: Pen) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      twig(g, box.w + 3, reach * 0.3, Math.PI - 0.02, reach * 1.5, index + 54, { R: 4.6, w: 2, bend: -0.012 });
      twig(g, box.w - reach * 0.16, -3, Math.PI * 0.62, reach * 0.8, index + 57, { R: 4, w: 1.4 });
      g.restore();
    };
    return gusty(box, box.w > 500 ? 13 : box.w > 300 ? 9 : 7, index + 3, lying, hasSprig ? sprig : undefined);
  };

  /** The progress ring is a branch bent round, partly in flower. */
  const branchRing = ({ box }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const q = seeded(9);
      const R = box.w / 2 - 2.6;
      const at = (a: number, out = 0): [number, number] => [box.w / 2 + Math.cos(a) * (R + out), box.h / 2 + Math.sin(a) * (R + out)];
      for (const [strength, width, out] of [
        [light ? 0.62 : 0.42, 5.4, 0],
        [light ? 0.44 : 0.6, 1, -1.1],
        [light ? 0.8 : 0.34, 0.8, 1.2],
      ]) {
        g.strokeStyle = tone(strength, bark);
        g.lineWidth = width;
        g.beginPath();
        for (let i = 0; i <= 80; i++) g.lineTo(...at((i / 80) * TAU, out + Math.sin(i * 0.63 + out) * 0.55));
        g.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2 + 0.13;
        if (![4, 5, 7, 8].includes(i)) bud(g, ...at(a, 2.6), 2.5, a);
      }
      for (const [a, out, size] of [
        [1.9, 1.5, 5.2],
        [2.35, 2.5, 4.4],
        [1.5, 3, 4.2],
        [0.75, 2, 4.8],
        [0.4, 2.6, 3.8],
        [2.75, 2.8, 3.4],
      ])
        blossom(g, ...at(a, out), size, q() * 6, 0.94);
    },
  });

  /** A section's line is a thin branch in flower. */
  const flowerLine = ({ box, index }: Part): Drawing => ({
    area: around(box, 12),
    still: (g) => {
      const q = seeded(31 + index);
      const y = (x: number) => box.h / 2 + Math.sin(x * 0.027) * 2.2 + Math.sin(x * 0.09) * 0.7;
      g.strokeStyle = tone(light ? 0.6 : 0.46, bark);
      for (let x = 0; x < box.w - 3; x += 3) {
        g.lineWidth = 1.9 - (1.3 * x) / box.w;
        g.beginPath();
        g.moveTo(x, y(x));
        g.lineTo(x + 3, y(x + 3));
        g.stroke();
      }
      for (let x = 14; x < box.w - 6; x += 15 + q() * 22) {
        const side = q() < 0.5 ? -1 : 1;
        const length = 4 + q() * 4;
        const ex = x + 4 + q() * 3;
        const ey = y(x) + side * length;
        g.strokeStyle = tone(light ? 0.6 : 0.46, bark);
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x, y(x));
        g.quadraticCurveTo(x + 3, y(x) + side * length * 0.4, ex, ey);
        g.stroke();
        const many = q();
        if (many < 0.3) {
          bud(g, ex, ey, 2.5, side * 1.1);
          continue;
        }
        blossom(g, ex, ey, 3.9 + q() * 1.1, q() * 6, 0.9);
        if (many > 0.6) blossom(g, ex + 5.4, ey - side * 2, 3.4, q() * 6, 0.9);
        if (many > 0.82) blossom(g, ex - 4.6, ey + side * 0.6, 3.2, q() * 6, 0.86);
      }
    },
  });

  /** The reading tools' round button is a paper lantern: ribs, two caps and a tassel. */
  const lanternButton = ({ box }: Part): Drawing => ({
    area: { x: -20, y: -18, w: box.w + 40, h: box.h + 38 },
    still: (g) => {
      const R = box.w / 2;
      if (!light) {
        g.save();
        g.beginPath();
        g.rect(-20, -18, box.w + 40, box.h + 38);
        g.arc(R, R, R, 0, TAU);
        g.clip("evenodd");
        glow(g, R, R, R * 1.6, lamp, 0.4);
        g.restore();
      }
      g.save();
      g.beginPath();
      g.arc(R, R, R, 0, TAU);
      g.clip();
      g.strokeStyle = tone(0.62, vermilion);
      g.lineWidth = 0.9;
      for (let i = -3; i <= 3; i++) {
        g.globalAlpha = Math.abs(i) < 2 ? 0.3 : 0.8;
        g.beginPath();
        g.ellipse(R, R + i * R * 0.27, R * 1.02, R * 0.12, 0, 0, Math.PI);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = tone(0.9, vermilion);
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(R, R, R - 0.6, 0, TAU);
      g.stroke();
      g.strokeStyle = tone(0.6);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(R, -4);
      g.lineTo(R, -10);
      g.arc(R, -12, 2, Math.PI / 2, Math.PI * 2.4);
      g.stroke();
      g.fillStyle = light ? "#33303a" : "#3a3740";
      g.beginPath();
      g.roundRect(R - 10, -4, 20, 5.4, 1.5);
      g.roundRect(R - 10, R * 2 - 1.4, 20, 5.4, 1.5);
      g.fill();
      g.fillStyle = tone(0.9, vermilion);
      g.beginPath();
      g.roundRect(R - 2, R * 2 + 4, 4, 2.6, 0.8);
      g.fill();
      g.strokeStyle = tone(0.8, vermilion);
      g.lineWidth = 0.7;
      g.beginPath();
      for (let i = -2; i <= 2; i++) {
        g.moveTo(R + i * 0.7, R * 2 + 6);
        g.lineTo(R + i * 1.1, R * 2 + 13);
      }
      g.stroke();
    },
  });

  /** The avatar sits in the heart of a blossom. */
  const flowerHead = ({ box }: Part): Drawing => ({
    area: around(box, 12),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.beginPath();
      g.rect(-20, -20, box.w + 40, box.h + 40);
      g.arc(R, R, R + 0.4, 0, TAU);
      g.clip("evenodd");
      for (let i = 0; i < 5; i++) {
        g.save();
        g.translate(R, R);
        g.rotate((i / 5) * TAU);
        const G = g.createRadialGradient(0, -R, 1, 0, -R * 1.05, R * 0.8);
        G.addColorStop(0, tone(light ? 1 : 0.85, pinks.b));
        G.addColorStop(1, tone(light ? 1 : 0.88, pinks.a));
        g.fillStyle = G;
        g.strokeStyle = tone(light ? 0.6 : 0.8, light ? pinks.d : pinks.b);
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(0, -R * 0.5);
        g.bezierCurveTo(-R * 0.94, -R * 0.72, -R * 0.76, -R * 1.46, -R * 0.18, -R * 1.48);
        g.lineTo(0, -R * 1.35);
        g.lineTo(R * 0.18, -R * 1.48);
        g.bezierCurveTo(R * 0.76, -R * 1.46, R * 0.94, -R * 0.72, 0, -R * 0.5);
        g.fill();
        g.stroke();
        g.lineWidth = 0.45;
        g.beginPath();
        for (const m of [-1, 0, 1]) {
          g.moveTo(m * R * 0.15, -R * 1.04);
          g.lineTo(m * R * 0.22, -R * 1.2);
        }
        g.stroke();
        g.restore();
      }
      g.restore();
    },
  });

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: { x: -4, y: -8, w: box.w + 8, h: box.h + 12 },
          still: (g) => {
            if (!light) {
              // The lanterns in the bough light the tiles under them.
              rimLight(g, box, 1240 - part.sheetX, 100, 0.6, lamp);
              rimLight(g, box, 1376 - part.sheetX, 70, 0.34, [255, 200, 140]);
            }
            scatter(g, box, 6, index + 23, lying);
          },
        };
      case "button":
        return { area: edge(box, 8, 4), still: (g) => scatter(g, box, 3, index + 50, lying) };
      case "bar":
        return { area: edge(box, 8, 4), still: (g) => scatter(g, box, box.w > 200 ? 5 : 3, index + 61, lying) };
      case "avatar":
        return flowerHead(part);
      case "rule":
        return flowerLine(part);
      case "ring":
        return branchRing(part);
      case "tools":
        return lanternButton(part);
      case "strip":
        return strip(part);
      case "shelf":
        return grounds.besideTitle(part);
      case "lost":
      case "empty":
        return grounds.adrift(part);
      case "search":
        return gardenSearch(part);
      case "lead":
        return gardenFacts(part);
      case "key":
        return petalKey(part);
      case "panel":
        return petalPanel(part);
      case "welcome":
        return welcome(part);
      case "thinking":
        return thinking(part);
      case "timer":
        return timerBranch(part);
      case "parts":
        return partsTwig(part);
      case "medal":
        return medalFlower(part);
      case "heading":
        return besideLibrary(part);
      case "calendar":
        return besideCalendar(part);
      default:
        return null;
    }
  };

  // ── The footer: a long flowering branch from the right, and petals gathering under it ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const line = { x: 0, y: 0, w: w * 0.99, h: 200, r: 0 };
    return [
      {
        area: { x: 0, y: -90, w, h: 90 + Math.max(8, base) },
        still: (g) => {
          twig(g, w + 8, -26, Math.PI + 0.02, 330, 17, { R: 5.4, w: 3.2, den: 2, bend: -0.003 });
          twig(g, w - 60, -32, Math.PI + 0.42, 110, 23, { R: 4.8, w: 1.8, den: 1.5 });
          twig(g, w + 6, -62, Math.PI - 0.12, 190, 29, { R: 5, w: 2.2, den: 1.5, bend: 0.006 });
          twig(g, -8, -30, 0.1, 130, 31, { R: 4.8, w: 2.2, den: 1.4, bend: 0.006 });
          scatter(g, line, 60, 93, lying);
          for (const [x, count, seed] of [
            [fromRight(1180), 16, 2],
            [fromRight(1270), 24, 4],
            [fromRight(1360), 28, 9],
            [70, 18, 7],
          ])
            scatter(g, { x: x - 60, y: 0, w: 120, h: 80, r: 0 }, count, seed, lying);
          if (field) scatter(g, field, 7, 94, lying);
          bars.forEach((bar, i) => {
            if (i % 2) petal(g, bar.x + bar.w / 2, bar.y - 1, ((i % 3) - 1) * 0.4, 5.4, 0.7);
            if (i % 3 === 0) petal(g, bar.x + bar.w + 5, base - 1.2, 0.1 * ((i % 5) - 2), 4.4, 0.6);
          });
        },
      },
      {
        area: { x: 0, y: -154, w, h: 156 },
        move: moving
          ? (g, t) => {
              const r = seeded(12);
              for (let i = 0; i < 26; i++) {
                const p = (r() + t / PERIOD) % 1;
                const x = w - r() * w * 0.72 - p * 150 + 40;
                const y = -150 + r() * 40 + p * (108 + r() * 30);
                const size = 3.6 + r() * 2.4;
                if (y > -2) continue;
                g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3) * 0.95;
                petal(g, x + Math.sin(p * 14 + i) * 8, y, p * 10 + i, size, Math.cos(p * 24 + i));
              }
              g.globalAlpha = 1;
            }
          : undefined,
      },
    ];
  };

  const air: Costume["air"] = (g, t, place) =>
    driftDown(g, t, place, 12, PERIOD, (pen, x, y, q, i, p) => petal(pen, x, y, p * 11 + i, 4 + q() * 2.4, Math.cos(p * 26 + i)));

  return { period: PERIOD, avatarMargin: "0 4px 0 10px", scene, fromHeader, dress, footer, air };
};
