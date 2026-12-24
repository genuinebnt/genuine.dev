import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { SCENE } from "../backdrop";
import { branches } from "../branches";
import { TAU, glow, seeded, type Pen } from "../look";
import { phase } from "../moon";
import { at } from "../pen";
import { rimLight } from "../rim";
import { driftDown, gusty, scatter, smaller, withFallingBeside, type Falling, type Place } from "../scatter";
import { trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { bats } from "./bats";
import { halloweenInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { moonrise } from "./moonrise";
import { patch as pumpkinPatch } from "./patch";
import { pumpkins } from "./pumpkin";
import { halloweenStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 6;

/** Fallen leaves on the edges, webs in the corners, and bats. Point at a card and the wind takes its leaves. */
export const halloween: MakeCostume = (look, moving) => {
  const strip = onStrip(halloweenStrip(look));
  const { light, tone } = look;
  const { fallen, moonlight, vine } = halloweenInks(look);
  const { leaf } = branches(look);
  const winged = bats(look);
  const { web, spider, spiderOnThread } = winged;
  const gourds = pumpkins(look);
  const { pumpkin } = gourds;
  const { far, passing, lightOnGround, patch, smiling } = moonrise(look);
  const stone = [150, 150, 170];

  // ── Home ──
  const scene: Costume["scene"] = [
    {
      still: far,
      movesIn: { x: 845, y: 0, w: 540, h: 245 },
      move: (g, t) => {
        passing(g, t, moving);
        lightOnGround(g, (t / PERIOD) * TAU);
      },
    },
    { still: patch, movesIn: { x: 1250, y: 120, w: 95, h: 90 }, move: (g, t) => smiling(g, (t / PERIOD) * TAU) },
  ];
  /** A large web in the page's top left corner, with dew on it and the spider at home. */
  const corner: Drawing = {
    area: { x: 0, y: 0, w: 200, h: 190 },
    still: (g) => {
      const at = web(g, seeded(5), 0, 0, 1, 168, tone(light ? 0.6 : 0.66), light ? 0.32 : 0.36);
      const q = seeded(14);
      g.fillStyle = tone(light ? 0.5 : 0.8);
      for (let i = 0; i < 34; i++) {
        const [x, y] = at(Math.floor(q() * 8), 0.2 + q() * 0.76);
        g.globalAlpha = 0.35 + q() * 0.4;
        g.beginPath();
        g.arc(x, y, 0.55 + q() * 0.7, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      g.strokeStyle = g.fillStyle = tone(light ? 0.7 : 0.72);
      spider(g, ...at(6, 0.62), 1.17);
    },
  };

  // ── The parts of the page ──
  const leafInk = (q: () => number) => tone((light ? 0.78 : 0.72) + q() * 0.2, fallen[Math.floor(q() * 4)]);
  const lying =
    (smallest: number, spread: number): Place =>
    (g, x, y, q, _, wind) => {
      const size = smallest + q() * spread;
      leaf(g, x, y - 1 - q() * 1.6, (q() - 0.5) * 0.8 + (q() < 0.5 ? Math.PI : 0) + wind * 5, size, leafInk(q));
    };
  const onCard = lying(5, 3.2);
  const onControl = lying(4, 1.6);
  const site = pumpkinPatch(look, moving, winged, gourds);
  const onTools = tools(look, { winged, gourds, ground: site, lying: onCard });

  const { onCards, trifle } = keepsakes(look, { gourds, site });
  const card = ({ box, index, isEmpty }: Part): Drawing => {
    const reach = box.w > 300 ? 56 : 48;
    const hasWeb = index % 3 === 2 && isEmpty({ x: box.w - reach, y: 0, w: reach, h: reach * 0.9 });
    const corners = (g: Pen) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      const q = seeded(index + reach);
      const at = web(g, q, box.w, 0, -1, reach, tone(light ? 0.62 : 0.7), 0.5);
      g.fillStyle = tone(light ? 0.5 : 0.9);
      g.globalAlpha = 0.6;
      for (let i = 0; i < 9; i++) {
        const [x, y] = at(Math.floor(q() * 8), 0.25 + q() * 0.7);
        g.beginPath();
        g.arc(x, y, 0.6, 0, TAU);
        g.fill();
      }
      g.restore();
    };
    return gusty(box, box.w > 500 ? 9 : box.w > 300 ? 6 : 5, index + 3, onCard, hasWeb ? corners : undefined);
  };

  /** The progress ring is the moon, which fills as they read. The number is drawn again on top of it. */
  const readingMoon = ({ box, share, element }: Part): Drawing => ({
    area: around(box, 2),
    still: (g) => {
      const R = box.w / 2;
      const q = seeded(6);
      const dark = light ? tone(0.3, stone) : tone(0.2, moonlight);
      phase(g, R, R, R, Math.max(0.12, share), light ? "#efc56a" : tone(0.92, moonlight), dark);
      g.save();
      g.beginPath();
      g.arc(R, R, R, 0, TAU);
      g.clip();
      g.globalAlpha = light ? 0.3 : 0.24;
      for (let i = 0; i < 26; i++) {
        const a = q() * TAU;
        const d = Math.sqrt(q()) * R;
        g.fillStyle = light ? tone(0.5, stone) : tone(0.42, moonlight);
        g.beginPath();
        g.arc(R + Math.cos(a) * d, R + Math.sin(a) * d, 0.7 + q() * q() * 4, 0, TAU);
        g.fill();
      }
      g.restore();
      const number = element.querySelector("b") ?? element;
      const style = getComputedStyle(number);
      g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = light || share > 0.5 ? "#1c2230" : "#fff";
      g.fillText(number.textContent?.trim() ?? "", R, R + 0.5);
    },
  });

  /** A section's line is a vine with tendrils and two small pumpkins. */
  const vineLine = ({ box, index }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const q = seeded(31 + index);
      const y = (x: number) => box.h / 2 + Math.sin(x * 0.031) * 2.6 + Math.sin(x * 0.083) * 0.9;
      g.strokeStyle = tone(0.8, vine);
      g.lineWidth = 1.1;
      g.beginPath();
      for (let x = 0; x <= box.w; x += 3) g.lineTo(x, y(x));
      g.stroke();
      for (let x = 12; x < box.w - 10; x += 17 + q() * 15) {
        const side = q() < 0.5 ? 1 : -1;
        const from = y(x);
        const what = q();
        if (what < 0.62) {
          g.lineWidth = 0.7;
          g.beginPath();
          g.moveTo(x, from);
          g.quadraticCurveTo(x + 2, from + side * 3, x + 4, from + side * 4.4);
          g.stroke();
          leaf(
            g,
            x + 4,
            from + side * 4.4,
            side * (0.5 + q() * 0.5),
            6 + q() * 2.6,
            q() < 0.7 ? tone(0.72 + q() * 0.2, vine) : tone(0.8, fallen[Math.floor(q() * 4)]),
          );
        } else if (what < 0.86) {
          g.lineWidth = 0.6;
          g.beginPath();
          g.moveTo(x, from);
          g.bezierCurveTo(x + 3, from + side * 7, x + 10, from + side * 6, x + 8.4, from + side * 3);
          g.bezierCurveTo(x + 7, from + side, x + 4.6, from + side * 3, x + 6.4, from + side * 4.4);
          g.stroke();
        }
      }
      for (const share of [0.27, 0.74]) pumpkin(g, box.w * share, y(box.w * share) + 7, 0.46, { H: 14, n: 3, seed: 11 + index });
    },
  });

  /** The reading tools' round button is a pumpkin: two ribs, a stem and a leaf. */
  const pumpkinButton = ({ box }: Part): Drawing => ({
    area: { x: -4, y: -14, w: box.w + 8, h: box.h + 18 },
    still: (g) => {
      const R = box.w / 2;
      const green = light ? [108, 124, 70] : vine;
      g.save();
      g.beginPath();
      g.arc(R, R, R, 0, TAU);
      g.clip();
      g.strokeStyle = light ? "rgba(206,122,60,.55)" : "rgba(222,140,84,.5)";
      g.lineWidth = 1.1;
      for (const width of [0.36, 0.74]) {
        g.beginPath();
        g.ellipse(R, R, R * width, R, 0, 0, TAU);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = light ? "#cf7d42" : "#c97c46";
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(R, R, R - 0.5, 0, TAU);
      g.stroke();
      g.fillStyle = tone(0.85, green);
      g.beginPath();
      g.moveTo(R - 6, 2);
      g.quadraticCurveTo(R - 2.6, -1, R - 2.6, -6);
      g.quadraticCurveTo(R - 1.6, -10, R + 4, -11);
      g.lineTo(R + 5.6, -8);
      g.quadraticCurveTo(R + 2, -7, R + 2.4, -3);
      g.quadraticCurveTo(R + 3, 0.4, R + 6.4, 2);
      g.quadraticCurveTo(R, 0.4, R - 6, 2);
      g.fill();
      leaf(g, R + 6, -1, -0.25, 13, tone(0.8, green));
    },
  });

  /**
   * The avatar has black bat wings, spread to both sides: an arm to a clawed wrist, three fingers, and skin hanging in
   * scallops between them. They beat now and then.
   */
  const wings = ({ box }: Part): Drawing => ({
    area: { x: -42, y: -16, w: box.w + 84, h: box.h + 32 },
    move: (g, t) => {
      const q = (t / PERIOD) * TAU;
      const R = box.w / 2;
      const beat = Math.max(0, Math.sin(q)) ** 3 * Math.sin(q * 6) * 0.16;
      const wrist = [1.42, -1.2] as const;
      const fingers = [
        [2.42, -0.42],
        [1.98, 0.18],
        [1.42, 0.52],
      ] as const;
      const skin = light ? "#0c0c10" : "#000";
      const rim = light ? "#0c0c10" : "#a3a7b2";
      g.save();
      g.translate(R, R);
      g.beginPath();
      g.rect(-60, -60, 120, 120);
      g.arc(0, 0, R + 0.4, 0, TAU);
      g.clip("evenodd");
      // A little light behind them, or black on the dark header would not show.
      if (!light) glow(g, 0, -4, R * 2.6, [244, 156, 82], 0.18);
      for (const m of [-1, 1]) {
        g.save();
        g.scale(m * R, R);
        g.translate(0.9, 0);
        g.rotate(-beat);
        g.translate(-0.9, 0);
        g.fillStyle = skin;
        g.beginPath();
        g.moveTo(0.7, -0.42);
        g.quadraticCurveTo(1, -0.7, ...wrist);
        g.quadraticCurveTo(2.12, -1.12, ...fingers[0]);
        g.quadraticCurveTo(2.05, -0.3, ...fingers[1]);
        g.quadraticCurveTo(1.62, 0.06, ...fingers[2]);
        g.quadraticCurveTo(1.14, 0.24, 0.8, 0.62);
        g.closePath();
        g.fill();
        g.strokeStyle = rim;
        g.lineWidth = 0.85 / R;
        g.stroke();
        g.strokeStyle = light ? "#6c6f7a" : "#5d616d";
        g.lineWidth = 0.7 / R;
        g.beginPath();
        g.moveTo(...wrist);
        g.quadraticCurveTo(1.86, -0.6, ...fingers[1]);
        g.moveTo(...wrist);
        g.quadraticCurveTo(1.52, -0.4, ...fingers[2]);
        g.moveTo(wrist[0], wrist[1] + 0.03);
        g.quadraticCurveTo(1.14, -0.4, 0.92, -0.05);
        g.stroke();
        g.strokeStyle = rim;
        g.lineWidth = 1.5 / R;
        g.beginPath();
        g.moveTo(...wrist);
        g.quadraticCurveTo(1.38, -1.3, 1.29, -1.35);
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
        return withStanding(part, () => card(part), onCards);
      case "tile":
        return {
          area: { x: -2, y: -14, w: box.w + 4, h: box.h + 16 },
          still: (g) => {
            if (!light) rimLight(g, box, 1296 - part.sheetX, 95, 0.75, [244, 156, 82]);
            trifleOn.tile(g, box, index, trifle);
          },
        };
      case "button":
        if (index % 2) return null;
        return {
          area: edge(box, 12, 4),
          still: (g) => {
            scatter(g, box, 2, index + 50, onControl);
            trifleOn.button(g, box, index, trifle);
          },
        };
      case "bar":
        return {
          area: edge(box, 12, 4),
          still: (g) => {
            scatter(g, box, box.w > 200 ? 3 : 2, index + 60, onControl);
            trifleOn.bar(g, box, index, trifle);
          },
        };
      case "avatar":
        return wings(part);
      case "rule":
        return vineLine(part);
      case "ring":
        return readingMoon(part);
      case "tools":
        return pumpkinButton(part);
      case "strip":
        return strip(part);
      case "shelf":
        return withFallingBeside(part, site.besideTitle(part), moving, smaller(falling, 5, 0.7));
      case "lost":
      case "empty":
        return site.nobodyHome(part);
      case "search":
        return onTools.fenceSearch(part);
      case "lead":
        return onTools.patchFacts(part);
      case "key":
        return onTools.leafKey(part);
      case "panel":
        return onTools.leafPanel(part);
      case "welcome":
        return onTools.welcome(part);
      case "thinking":
        return onTools.thinking(part);
      case "timer":
        return onTools.timerWeb(part);
      case "parts":
        return onTools.partsCandles(part);
      case "medal":
        return onTools.medalMoon(part);
      case "heading":
        return onTools.besideLibrary(part);
      case "calendar":
        return onTools.besideCalendar(part);
      case "day":
        return onTools.lastOfOctober(part);
      case "date":
        return onTools.pumpkinDate(part);
      default:
        return null;
    }
  };

  // ── The footer: pumpkins at both ends of the line, leaves along it, a spider let down from its middle ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    /** Where each stands, its size and half its height. */
    const standing = [
      [fromRight(1378), 0.92, 27, 4],
      [fromRight(1350), 0.64, 19, 5],
      [fromRight(1404), 0.6, 17, 6],
      [30, 0.66, 19, 7],
    ].map(([x, size, H, seed]) => (isLow ? [x, size * 0.8, H * 0.9, seed] : [x, size, H, seed]));
    return [
      {
        area: { x: 0, y: -64, w, h: 64 + Math.max(8, base) },
        still: (g) => {
          for (const [x, size, H, seed] of standing) pumpkin(g, x, 1, size, { H, n: 5, seed });
          scatter(g, { x: 0, y: 0, w: w * 0.99, h: 200, r: 0 }, 46, 93, onCard);
          for (const [x, count, seed] of [
            [fromRight(1240), 9, 5],
            [fromRight(1296), 13, 3],
            [66, 10, 8],
          ])
            scatter(g, { x: x - 40, y: 0, w: 90, h: 80, r: 0 }, count, seed, onCard);
          // A piece of the old fence with the owl on it.
          site.fence(g, fromRight(1106), fromRight(1190), 0, 9);
          at(g, fromRight(1162), -14.6, 0, 1, () => site.owl(g));
          if (field) {
            scatter(g, field, 5, 94, onControl);
            trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
          bars.forEach((bar, i) => {
            if (i % 4 === 1) leaf(g, bar.x + bar.w / 2 - 3, bar.y - 1.4, ((i % 3) - 1) * 0.4, 6.5, tone(light ? 0.8 : 0.74, fallen[i % 3]));
          });
        },
      },
      {
        area: { x: 0, y: -146, w, h: 200 },
        move: (g, t) => {
          const q = (t / PERIOD) * TAU;
          spiderOnThread(g, w * 0.486, 34 + Math.sin(q) * 8, tone(light ? 0.6 : 0.7), q);
          if (!light) {
            g.save();
            g.beginPath();
            g.rect(0, -146, w, 146.5);
            g.clip();
            for (const [x, , H] of standing) glow(g, x, -H * 0.5, H * 2.1, [255, 176, 92], 0.2 + 0.05 * Math.sin(q * 5 + x));
            g.restore();
          }
          if (!moving) return;
          const r = seeded(6);
          for (let i = 0; i < 8; i++) {
            const p = (r() + t / PERIOD) % 1;
            const x = r() * w + p * 70 + Math.sin(p * 9 + i) * 12;
            g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3) * 0.85;
            leaf(g, x, (-140 + p * 134) * (isLow ? 0.4 : 1), p * 8 + i, 6, tone(0.8, fallen[i % 3]));
          }
          g.globalAlpha = 1;
        },
      },
    ];
  };

  const falling: Falling = { count: 7, seconds: PERIOD, place: (g, x, y, _, i, p) => leaf(g, x, y, p * 9 + i, 6, tone(0.8, fallen[i % 4])) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, falling);

  return { period: PERIOD, day: "10-31", avatarMargin: "0 10px 0 20px", scene, corner, dress, footer, air };
};
