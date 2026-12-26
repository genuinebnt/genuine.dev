import { ownOf } from "../../themeOptions";
import { CLEAR_CORNER, NO_DAY, NOTHING_FALLS, PLAIN_NUMBERS, around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { SCENE } from "../backdrop";
import { TAU, seeded, type Pen } from "../look";
import { phase } from "../moon";
import { at } from "../pen";
import { rimLight } from "../rim";
import { trifleAt, trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { nightSkyAlive } from "./alive";
import { camp } from "./camp";
import { standing } from "./hilltop";
import { nightInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { nightSkyPages } from "./pages";
import { nightScene } from "./sky";
import { FIGURES, stars } from "./stars";
import { nightSkyStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 12;
/** How far the orbit round the avatar leans. */
const LEAN = -0.46;
/** How much room a constellation needs over a card. With less it is drawn flat. */
const FIGURE_TALL = 28;
/** How high one may reach over a number's tile, which is close under the header. */
const UNDER_HEADER = 16;
/** How far the light of a lamp or a fire reaches down over the front of what it stands on. */
const LAMPLIGHT = 28;

/** Stars caught on every edge, and a small constellation over some. Point at a card and its line is drawn again, from star to star. */
const make: MakeCostume = (look, moving) => {
  const alive = nightSkyAlive(look);
  const strip = onStrip(nightSkyStrip(look));
  const { light, tone, ground } = look;
  const { blue, violet, gold, lamp, moonlight, coat } = nightInks(look);
  const sky = stars(look);
  const { spark, figure, meteor, overEdge, drawJoined, dust } = sky;
  const hill = standing(look);
  const { pines, watcher } = hill;
  const { far, near } = nightScene(look);
  const goldStar = light ? tone(0.7, gold) : `rgb(${gold})`;
  const blueStar = light ? tone(0.6, blue) : "#dfe8ff";
  const moonInk = light ? tone(0.72, blue) : tone(0.92, moonlight);

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far, movesIn: { x: 890, y: 0, w: 540, h: 160 }, move: (g, t) => near(g, t, moving) }];

  // ── The parts of the page ──
  const site = camp(look, moving, sky, hill);
  const { thinking, welcome, starPanel, domeSearch, campFacts, starKey, partsFigure, medalStar, besideLibrary, besideCalendar } = tools(look, { sky, hill, ground: site });
  const { onCards, trifle } = keepsakes(look, { sky, site });
  /** A constellation is over every card, beside what stands `at` a place on it, so that it has something to look at. */
  const card = ({ box, index, roomOver, isClearOver }: Part, at: number | null): Drawing => {
    const roomFor = (from: number, long: number) => (roomOver() < FIGURE_TALL || !isClearOver({ x: from, y: -FIGURE_TALL, w: long, h: FIGURE_TALL }) ? 9 : FIGURE_TALL - 2);
    const joined = overEdge(box, index, at, roomFor);
    const motes = (g: Pen) => dust(g, box, index + 3, box.w > 300 ? 11 : 6, at);
    return {
      area: edge(box, FIGURE_TALL + 4, LAMPLIGHT),
      still: (g) => {
        motes(g);
        drawJoined(g, joined);
      },
      touched: {
        area: edge(box, FIGURE_TALL + 4, LAMPLIGHT),
        lasts: 0,
        draw: (g, away, since) => {
          motes(g);
          drawJoined(g, joined, Math.max(1 - away, Math.min(1, since / 1.8)));
          if (since < 1.8) return;
          for (const [x, y] of joined.stars) {
            const k = 0.5 + 0.5 * Math.sin(since * 5 + x);
            spark(g, x, y, 3 + k * 2.4, light ? tone(0.7, gold) : "#fff", k * 0.7 * away);
          }
        },
      },
    };
  };

  /** The progress ring is an orbit: planets on two tracks, and a tick for every step. */
  const orbit = ({ box }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      g.strokeStyle = ground;
      g.lineWidth = 8;
      g.beginPath();
      g.arc(0, 0, R - 3, 0, TAU);
      g.stroke();
      g.strokeStyle = tone(0.5, blue);
      g.lineWidth = 0.8;
      for (const r of [R - 0.6, R - 6]) {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU;
        const end = R - 6 + (i % 6 ? 1.8 : 3.6);
        g.lineWidth = i % 6 ? 0.5 : 0.9;
        g.beginPath();
        g.moveTo(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6));
        g.lineTo(Math.cos(a) * end, Math.sin(a) * end);
        g.stroke();
      }
      for (const { a, size, ink, hasRing } of [
        { a: -0.72, size: 4, ink: gold, hasRing: true },
        { a: 2.5, size: 3.1, ink: blue, hasRing: false },
        { a: 1.2, size: 2.2, ink: [206, 112, 86], hasRing: false },
      ]) {
        const x = Math.cos(a) * (R - 0.6);
        const y = Math.sin(a) * (R - 0.6);
        g.fillStyle = ground;
        g.beginPath();
        g.arc(x, y, size + 1.6, 0, TAU);
        g.fill();
        g.fillStyle = tone(0.84, ink);
        g.beginPath();
        g.arc(x, y, size, 0, TAU);
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = light ? "rgba(30,40,80,.18)" : "rgba(6,8,20,.36)";
        g.beginPath();
        g.arc(x + size * 0.5, y + size * 0.4, size, 0, TAU);
        g.fill();
        g.restore();
        if (!hasRing) continue;
        g.strokeStyle = tone(0.8, ink);
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(x, y, size * 2.1, size * 0.62, -0.42, -0.2, Math.PI + 0.2);
        g.stroke();
      }
      g.restore();
    },
  });

  /** A section's line carries the phases of the moon. */
  const moonLine = ({ box }: Part): Drawing => ({
    area: around(box, 8),
    still: (g) => {
      const y = box.h / 2;
      // Always an odd number, so the full moon stands in the middle.
      const count = Math.max(5, Math.min(13, Math.round(box.w / 60))) | 1;
      const [lit, shade] = light ? [tone(0.13, blue), moonInk] : [moonInk, tone(0.2, blue)];
      const step = box.w / count;
      const lineInk = tone(0.4, blue);
      for (let i = 0; i <= count; i++) {
        const from = Math.max(0, (i - 0.5) * step + (i ? 8 : 0));
        const to = Math.min(box.w, (i + 0.5) * step - (i < count ? 8 : 0));
        if (to <= from) continue;
        g.strokeStyle = lineInk;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(from, y);
        g.lineTo(to, y);
        g.stroke();
        if (i && i < count) spark(g, (from + to) / 2, y, 2.6, tone(0.7, blue));
      }
      for (let i = 0; i < count; i++) {
        const x = step * (i + 0.5);
        phase(g, x, y, 4.6, 0.06 + (i / (count - 1)) * 1.88, lit, shade);
        g.strokeStyle = light ? tone(0.72, blue) : tone(0.6, moonlight);
        g.lineWidth = 0.6;
        g.beginPath();
        g.arc(x, y, 4.6, 0, TAU);
        g.stroke();
      }
    },
  });

  /** The reading tools' round button is a planet with a ring. */
  const planetButton = ({ box }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      g.strokeStyle = tone(light ? 0.6 : 0.62, violet);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, R - 0.8, 0, TAU);
      g.stroke();
      g.save();
      g.beginPath();
      g.arc(0, 0, R - 1.8, 0, TAU);
      g.clip();
      g.globalAlpha = light ? 0.16 : 0.2;
      g.fillStyle = tone(1, violet);
      for (const [y, h] of [
        [-0.62, 0.16],
        [-0.36, 0.07],
        [0.44, 0.2],
        [0.74, 0.08],
      ]) {
        g.beginPath();
        g.ellipse(0, R * y, R * 1.3, R * h, -0.24, 0, TAU);
        g.fill();
      }
      g.restore();
      g.strokeStyle = tone(0.84, gold);
      for (const [rx, ry, width, alpha] of [
        [R * 1.52, R * 0.42, 2.6, 0.95],
        [R * 1.32, R * 0.33, 1, 0.7],
      ]) {
        g.globalAlpha = alpha;
        g.lineWidth = width;
        // The far half of the ring passes behind the planet.
        g.save();
        g.beginPath();
        g.rect(-R * 2, -R * 2, R * 4, R * 4);
        g.arc(0, 0, R + 1, 0, TAU);
        g.clip("evenodd");
        g.beginPath();
        g.ellipse(0, R * 0.36, rx, ry, -0.3, Math.PI, TAU);
        g.stroke();
        g.restore();
        g.beginPath();
        g.ellipse(0, R * 0.36, rx, ry, -0.3, -0.05, Math.PI + 0.05);
        g.stroke();
      }
      g.restore();
    },
  });

  /** The avatar has a ring round it and a small moon going along it. */
  const ringed = ({ box }: Part): Drawing => {
    const R = box.w / 2;
    const ring = [R * 1.62, R * 0.6] as const;
    return {
      area: { x: -14, y: -14, w: box.w + 28, h: box.h + 28 },
      still: (g) => {
        g.save();
        g.translate(R, R);
        g.strokeStyle = tone(light ? 0.6 : 0.66, blue);
        g.lineWidth = 1;
        g.save();
        g.beginPath();
        g.rect(-R * 2, -R * 2, R * 4, R * 4);
        g.arc(0, 0, R + 1.2, 0, TAU);
        g.clip("evenodd");
        g.beginPath();
        g.ellipse(0, 0, ...ring, LEAN, Math.PI, TAU);
        g.stroke();
        g.restore();
        for (const [from, to] of [
          [2.36, Math.PI],
          [0, 0.78],
        ]) {
          g.beginPath();
          g.ellipse(0, 0, ...ring, LEAN, from, to);
          g.stroke();
        }
        for (const [x, y, size] of [
          [-R - 4, -R * 0.7, 3],
          [R * 0.2, -R - 3.6, 2.4],
          [R + 6, R * 0.6, 3.2],
        ])
          spark(g, x, y, size, light ? tone(0.8, gold) : goldStar);
        g.restore();
      },
      move: (g, t) => {
        const a = (t / PERIOD) * TAU * 2;
        const ex = ring[0] * Math.cos(a);
        const ey = ring[1] * Math.sin(a);
        const x = ex * Math.cos(LEAN) - ey * Math.sin(LEAN);
        const y = ex * Math.sin(LEAN) + ey * Math.cos(LEAN);
        const out = Math.hypot(x, y);
        const isBehind = Math.sin(a) < 0 && out < R + 2;
        // In front of the avatar it would cross the letters.
        if (isBehind || out < R - 1) return;
        g.fillStyle = light ? tone(0.7, blue) : tone(0.95, moonlight);
        g.beginPath();
        g.arc(R + x, R + y, 2.7, 0, TAU);
        g.fill();
      },
    };
  };

  const parts: Parts = {
    card: (part) => withStanding(part, (at) => card(part, at), onCards),
    tile: (part) => {
      const { box, index } = part;
      return {
        area: { x: -2, y: -FIGURE_TALL, w: box.w + 4, h: box.h + FIGURE_TALL + 2 },
        still: (g) => {
          // The observatory's lamp is just above the last tile.
          if (!light) rimLight(g, box, 1300 - part.sheetX, 120, 0.36, lamp);
          dust(g, box, index + 23, 6, trifleAt.tile(box, index));
          if (index % 2) drawJoined(g, overEdge(box, index >> 1, null, () => UNDER_HEADER));
          trifleOn.tile(g, box, index, trifle);
        },
      };
    },
    button: ({ box, index }) => ({
      area: edge(box, 18, 9),
      still: (g) => {
        dust(g, box, index + 50, 4, trifleAt.button(box, index));
        trifleOn.button(g, box, index, trifle);
      },
    }),
    bar: (part) => {
      const { box, index } = part;
      return {
        area: edge(box, 18, 9),
        still: (g) => {
          dust(g, box, index + 70, box.w > 200 ? 6 : 3, trifleAt.bar(part));
          trifleOn.bar(g, part, trifle);
        },
      };
    },
    avatar: ringed,
    rule: moonLine,
    ring: orbit,
    tools: planetButton,
    strip,
    shelf: site.besideTitle,
    lost: site.offTheChart,
    empty: site.offTheChart,
    search: domeSearch,
    lead: campFacts,
    key: starKey,
    panel: starPanel,
    welcome,
    thinking,
    parts: partsFigure,
    medal: medalStar,
    heading: besideLibrary,
    calendar: besideCalendar,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
    day: NO_DAY.stars,
    date: NO_DAY.stars,
  };

  // ── The footer: someone at a telescope on a low hill, and the timeline as a figure of its own ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    /** The hill's height at `x` along a page 1440 wide, or near the left edge. */
    const slope = (x: number) => -(Math.max(0, 1 - Math.abs(x - fromRight(1250)) / 170) ** 1.3) * 17 - Math.max(0, 1 - x / 90) * 5;
    /** How high the sky is. */
    const low = isLow ? 0.46 : 1;
    const hillInk = light ? [96, 112, 150] : [130, 150, 200];
    return [
      {
        area: { x: 0, y: -130, w, h: 130 + Math.max(8, base) },
        still: (g) => {
          if (!light) {
            const q = seeded(8);
            g.fillStyle = "#e8eeff";
            for (let i = 0; i < 170; i++) {
              const isRight = i < 130;
              const x = isRight ? q() * 400 : q() * 180;
              const y = (-8 - q() * 118) * low;
              g.globalAlpha = (0.2 + q() * 0.6) * (isRight ? Math.min(1, x / 110) : 1 - x / 190);
              g.beginPath();
              g.arc(isRight ? fromRight(1040) + x : x, y, 0.3 + q() ** 3 * 0.9, 0, TAU);
              g.fill();
            }
            g.globalAlpha = 1;
          }
          if (!isLow) {
            figure(g, FIGURES.hunter, fromRight(1128), -92, 0.9, light ? 0.95 : 0.85);
            figure(g, FIGURES.cassiopeia, fromRight(1330), -112, 0.8, light ? 0.95 : 0.85);
          }
          g.save();
          g.beginPath();
          g.rect(0, -90, w, 90.6);
          g.clip();
          pines(g, 18, fromRight(1346), fromRight(1446), () => -1, 18, 46, light ? 0.44 : 0.26);
          pines(g, 19, -4, 84, () => -1, 12, 38, light ? 0.44 : 0.26);
          g.restore();
          g.fillStyle = tone(light ? 0.32 : 0.2, hillInk);
          g.beginPath();
          g.moveTo(-4, 1);
          for (let x = -4; x <= w + 4; x += 3) g.lineTo(x, slope(x));
          g.lineTo(w + 4, 1);
          g.fill();
          watcher(g, fromRight(1258), slope(fromRight(1258)) + 1, 1.25, coat);
          at(g, fromRight(1178), slope(fromRight(1178)) + 1, 0, 0.66, () => site.tent(g));
          if (field) {
            dust(g, field, 91, 7);
            trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
          const tops = bars.map((bar) => [bar.x + bar.w / 2, bar.y - 3.4] as const).sort((a, b) => a[0] - b[0]);
          g.strokeStyle = tone(light ? 0.42 : 0.46, blue);
          g.lineWidth = 0.6;
          g.setLineDash([2, 2.4]);
          g.beginPath();
          for (const top of tops) g.lineTo(...top);
          g.stroke();
          g.setLineDash([]);
          tops.forEach(([x, y], i) => {
            g.fillStyle = ground;
            g.beginPath();
            g.arc(x, y, 2.6, 0, TAU);
            g.fill();
            spark(g, x, y, i % 3 ? 3.4 : 4.8, i % 3 ? (light ? tone(0.78, blue) : "#e8eeff") : light ? tone(0.78, gold) : goldStar);
          });
        },
      },
      {
        area: { x: 0, y: -122, w, h: 124 },
        move: (g, t) => {
          if (light) return;
          if (moving && !isLow) {
            meteor(g, (t - 0.1) / 1.4, fromRight(1420), -112, 170, 0.36);
            meteor(g, (t - 6.6) / 1.2, fromRight(1230), -104, 110, 0.5);
            if (ownOf("night_sky", look).shooting === "often") for (const [at, x] of [[2.4, 1330], [4.5, 1200], [8.8, 1400], [10.4, 1290]]) meteor(g, (t - at) / 1.2, fromRight(x), -108, 130, 0.42);
          }
          const r = seeded(4);
          const q = (t / 6) * TAU;
          for (let i = 0; i < 14; i++) {
            const x = i < 10 ? fromRight(1090) + r() * 340 : r() * 120;
            const y = (-20 - r() * 94) * low;
            const k = 0.5 + 0.5 * Math.sin(q * (1 + (i % 2)) + i * 2.1);
            spark(g, x, y, 1.4 + k * 2, "#fff", 0.2 + k * 0.6);
          }
        },
      },
    ];
  };

  /** At night a few stars twinkle in the margins. */
  const air: Costume["air"] = (g, t, { w, h, left, right }) => {
    if (light) return;
    const q = (t / 6) * TAU;
    const r = seeded(9);
    for (let i = 0; i < 14; i++) {
      const margin = i % 2 ? right : left;
      const inwards = r();
      const y = (0.05 + 0.9 * r()) * h;
      if (margin < 16) continue;
      const x = 7 + inwards * Math.min(26, margin - 14);
      const k = 0.5 + 0.5 * Math.sin(q * (1 + (i % 2)) + i * 2.1);
      spark(g, i % 2 ? w - x : x, y, 1.6 + k * 2.2, i % 3 ? blueStar : goldStar, 0.2 + k * 0.65);
    }
  };

  return { period: PERIOD, day: NO_DAY.stars, avatarMargin: "0 15px 0 9px", scene, corner: CLEAR_CORNER, parts, footer, air, falls: NOTHING_FALLS, ...alive };
};

export const nightSky: Theme = { make, pages: nightSkyPages };
