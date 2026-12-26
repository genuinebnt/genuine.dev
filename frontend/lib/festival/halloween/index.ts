import { PLAIN_NUMBERS, around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { ownOf } from "../../themeOptions";
import { SCENE } from "../backdrop";
import { branches } from "../branches";
import { TAU, glow, seeded, type Pen } from "../look";
import { phase } from "../moon";
import { at, fill, line } from "../pen";
import { rimLight } from "../rim";
import { driftDown, gusty, onBar, scatter, smaller, withFallingBeside, type Falling, type Place } from "../scatter";
import { trifleAt, trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { halloweenAlive } from "./alive";
import { bats } from "./bats";
import { halloweenInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { moonrise } from "./moonrise";
import { halloweenPages } from "./pages";
import { patch as pumpkinPatch } from "./patch";
import { pumpkins } from "./pumpkin";
import { railings } from "./railings";
import { halloweenStrip } from "./strip";
import { tools } from "./tools";
import { vineLine } from "./vine";

const PERIOD = 6;

/** Fallen leaves on the edges, webs in the corners, and bats. Point at a card and the wind takes its leaves. */
const make: MakeCostume = (look, moving) => {
  const alive = halloweenAlive(look);
  const strip = onStrip(halloweenStrip(look));
  const { light, tone } = look;
  const { fallen, moonlight, vine } = halloweenInks(look);
  const { leaf } = branches(look);
  const winged = bats(look);
  const { web, spider, spiderOnThread } = winged;
  const gourds = pumpkins(look);
  const { pumpkin } = gourds;
  const own = ownOf("halloween", look);
  const lines = { iron_railings: railings(look, { ...winged, ...gourds }), pumpkin_vine: vineLine(look, gourds) };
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
  /** A dry ivy leaf round x, y, its tip `l` from its middle. */
  const ivy = (g: Pen, x: number, y: number, a: number, l: number, ink: string) =>
    at(g, x, y, a, l, () => {
      line(g, ink, 0.16, "M0 .3 Q.06 .7 .26 1");
      fill(g, ink, "M0 -1 C.16 -.7 .3 -.5 .42 -.42 C.62 -.44 .84 -.5 1 -.58 C.94 -.3 .78 -.02 .64 .1 C.72 .26 .74 .46 .7 .64 C.46 .62 .16 .5 0 .3 C-.16 .5 -.46 .62 -.7 .64 C-.74 .46 -.72 .26 -.64 .1 C-.78 -.02 -.94 -.3 -1 -.58 C-.84 -.5 -.62 -.44 -.42 -.42 C-.3 -.5 -.16 -.7 0 -1 Z");
      line(g, light ? "rgba(255,246,232,.6)" : "rgba(20,10,6,.45)", 0.09, "M0 .3 V-.7 M0 .3 L.74 -.38 M0 .3 L-.74 -.38");
    });
  const lying =
    (smallest: number, spread: number): Place =>
    (g, x, y, q, _, wind) => {
      const [size, turn, ink] = [smallest + q() * spread, q() * TAU, leafInk(q)];
      if (wind) return ivy(g, x, y - 3, turn + wind * 6, size, ink);
      // Seen from the side, so it is flatter, and it never lies quite level.
      at(g, x, y - size * 0.44, (q() - 0.5) * 0.7, 1, () => {
        g.scale(1, 0.56 + q() * 0.14);
        ivy(g, 0, 0, turn, size, ink);
      });
    };
  const onCard = lying(5, 1.8);
  const onControl = lying(4, 1);
  const site = pumpkinPatch(look, moving, winged, gourds);
  const onTools = tools(look, { winged, gourds, ground: site, lying: onCard });

  const { onCards, trifle } = keepsakes(look, { gourds, site });
  const card = ({ box, index, isEmpty }: Part, at: number | null): Drawing => {
    const reach = box.w > 300 ? 56 : 48;
    const hasWeb = own.webs && index % 3 === 2 && isEmpty({ x: box.w - reach, y: 0, w: reach, h: reach * 0.9 });
    const corners = (g: Pen) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      const q = seeded(index + reach);
      const onThread = web(g, q, box.w, 0, -1, reach, tone(light ? 0.62 : 0.7), 0.5);
      g.fillStyle = tone(light ? 0.5 : 0.9);
      g.globalAlpha = 0.6;
      for (let i = 0; i < 9; i++) {
        const [x, y] = onThread(Math.floor(q() * 8), 0.25 + q() * 0.7);
        g.beginPath();
        g.arc(x, y, 0.6, 0, TAU);
        g.fill();
      }
      g.restore();
    };
    return gusty(box, at, box.w > 500 ? 9 : box.w > 300 ? 6 : 5, index, onCard, hasWeb ? corners : undefined);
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

  const parts: Parts = {
    card: (part) => withStanding(part, (at) => card(part, at), onCards),
    tile: (part) => {
      const { box, index } = part;
      return {
        area: { x: -2, y: -14, w: box.w + 4, h: box.h + 16 },
        still: (g) => {
          if (!light) rimLight(g, box, 1296 - part.sheetX, 95, 0.75, [244, 156, 82]);
          scatter(g, box, index % 2 ? 6 : 4, index + 23, onCard, { clearOf: trifleAt.tile(box, index) });
          trifleOn.tile(g, box, index, trifle);
        },
      };
    },
    button: ({ box, index }) => {
      if (index % 2) return null;
      return {
        area: edge(box, 12, 4),
        still: (g) => {
          scatter(g, box, 2, index + 50, onControl, { clearOf: trifleAt.button(box, index) });
          trifleOn.button(g, box, index, trifle);
        },
      };
    },
    bar: (part) => onBar(part, [2, 3], onControl, trifle),
    avatar: wings,
    rule: lines[own.line],
    ring: readingMoon,
    tools: pumpkinButton,
    strip,
    shelf: (part) => withFallingBeside(part, site.besideTitle(part), moving, falls),
    lost: site.nobodyHome,
    empty: site.nobodyHome,
    search: onTools.fenceSearch,
    lead: onTools.patchFacts,
    key: onTools.leafKey,
    panel: onTools.leafPanel,
    welcome: onTools.welcome,
    thinking: onTools.thinking,
    parts: onTools.partsCandles,
    medal: onTools.medalMoon,
    heading: onTools.besideLibrary,
    calendar: onTools.besideCalendar,
    day: onTools.lastOfOctober,
    date: onTools.pumpkinDate,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
  };

  // ── The footer: pumpkins at both ends of the line, leaves along it, a spider let down from its middle ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    /** Where each stands, its size and half its height. */
    const standing = [
      [fromRight(1378), 0.74, 23, 4],
      [fromRight(1352), 0.56, 17, 5],
      [fromRight(1401), 0.52, 15, 6],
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
            scatter(g, field, 5, 94, onControl, { clearOf: field.w - 26 });
            trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
          bars.forEach((bar, i) => {
            if (i % 4 === 1) ivy(g, bar.x + bar.w / 2, bar.y - 2, i * 2, 4, tone(light ? 0.8 : 0.74, fallen[i % 3]));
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
            ivy(g, x, (-140 + p * 134) * (isLow ? 0.4 : 1), p * 8 + i, 4.4, tone(0.8, fallen[i % 3]));
          }
          g.globalAlpha = 1;
        },
      },
    ];
  };

  const falling: Falling = { count: 7, seconds: PERIOD, half: 5.2, place: (g, x, y, _, i, p) => ivy(g, x, y, p * 9 + i, 4.4, tone(0.8, fallen[i % 4])) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, falling);
  const falls = smaller(falling, 5, 0.7);

  return { period: PERIOD, day: "10-31", avatarMargin: "0 10px 0 20px", scene, corner, parts, footer, air, falls, ...alive };
};

export const halloween: Theme = { make, pages: halloweenPages };
