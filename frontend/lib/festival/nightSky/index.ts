import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { SCENE } from "../backdrop";
import { TAU, seeded, type Pen } from "../look";
import { phase } from "../moon";
import { rimLight } from "../rim";
import { onStrip } from "../strip";
import { camp } from "./camp";
import { standing } from "./hilltop";
import { nightInks } from "./inks";
import { nightScene } from "./sky";
import { FIGURES, stars } from "./stars";
import { nightSkyStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 12;
/** How far the orbit round the avatar leans. */
const LEAN = -0.46;

/** Stars caught on every edge. Point at a card and they join up into a figure. */
export const nightSky: MakeCostume = (look, moving) => {
  const strip = onStrip(nightSkyStrip(look));
  const { light, tone, ground } = look;
  const { blue, violet, gold, lamp, moonlight, coat } = nightInks(look);
  const sky = stars(look);
  const { spark, figure, meteor, chain, drawChain, dust } = sky;
  const hill = standing(look);
  const { pines, watcher } = hill;
  const { far, near } = nightScene(look);
  const goldStar = light ? tone(0.7, gold) : `rgb(${gold})`;
  const blueStar = light ? tone(0.6, blue) : "#dfe8ff";
  const moonInk = light ? tone(0.72, blue) : tone(0.92, moonlight);

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far, movesIn: { x: 890, y: 0, w: 540, h: 160 }, move: (g, t) => near(g, t, moving) }];

  const onThread = (g: Pen, x: number, length: number, swing: number, draw: () => void) => {
    g.save();
    g.translate(x, 0);
    g.rotate(swing);
    g.strokeStyle = tone(0.42);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, length);
    g.stroke();
    draw();
    g.restore();
  };
  /** A folded paper star whose top point is at 0, y. */
  const paperStar = (g: Pen, y: number, R: number) => {
    const middle = y + R * 0.96;
    g.fillStyle = tone(0.82, gold);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? R * 0.46 : R;
      g.lineTo(Math.cos(a) * r, middle + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = light ? "rgba(255,255,255,.6)" : "rgba(40,24,0,.3)";
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 5;
      g.moveTo(0, middle);
      g.lineTo(Math.cos(a) * R, middle + Math.sin(a) * R);
    }
    g.stroke();
  };
  const paperMoon = (g: Pen, y: number) => {
    g.fillStyle = moonInk;
    g.beginPath();
    g.arc(0, y + 8, 8, -1.9, 1.9);
    g.arc(-4, y + 8, 7.4, 1.55, -1.55, true);
    g.fill();
  };
  const fromHeader: Drawing = {
    area: { x: 600, y: 0, w: 62, h: 32 },
    move: (g, t) => {
      const q = (t / 6) * TAU;
      onThread(g, 612, 5, Math.sin(q) * 0.07, () => paperStar(g, 5, 5.4));
      onThread(g, 631, 9, Math.sin(q + 1) * 0.06, () => paperMoon(g, 9));
      onThread(g, 650, 3, Math.sin(q + 2) * 0.09, () => paperStar(g, 3, 4.2));
    },
  };

  // ── The parts of the page ──
  const site = camp(look, moving, sky, hill);
  const { timerMoons, thinking, welcome, starPanel, domeSearch, campFacts, starKey, partsFigure, medalStar, besideLibrary, besideCalendar } = tools(look, { sky, hill, ground: site });
  const card = ({ box, index }: Part): Drawing => {
    const motes = (g: Pen) => dust(g, box, index + 3, box.w > 300 ? 26 : 14);
    const resting = index % 2 ? null : chain(box, index + 4, box.w > 500 ? 6 : box.w > 250 ? 5 : 4);
    const joined = chain(box, index + 5, 8);
    return {
      area: edge(box, 20, 4),
      still: (g) => {
        motes(g);
        if (resting) drawChain(g, resting);
      },
      touched: {
        area: edge(box, 24, 6),
        lasts: 0,
        draw: (g, away, since) => {
          motes(g);
          if (resting) drawChain(g, resting, 1, 1 - away);
          drawChain(g, joined, Math.min(1, since / 1.8), away);
          if (since < 1.8) return;
          for (const [x, y] of joined) {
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
        phase(g, x, y, 4.6, 0.06 + (i / (count - 1)) * 1.88, moonInk, tone(light ? 0.13 : 0.2, blue));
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

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: { x: -2, y: -20, w: box.w + 4, h: box.h + 22 },
          still: (g) => {
            // The observatory's lamp is just above the last tile.
            if (!light) rimLight(g, box, 1300 - part.sheetX, 120, 0.36, lamp);
            dust(g, box, index + 23, 12);
            if (index % 2 === 0) drawChain(g, chain(box, index + 24, 4));
          },
        };
      case "button":
        return { area: edge(box, 8, 2), still: (g) => dust(g, box, index + 50, 8) };
      case "bar":
        return { area: edge(box, 8, 2), still: (g) => dust(g, box, index + 70, box.w > 200 ? 14 : 7) };
      case "avatar":
        return ringed(part);
      case "rule":
        return moonLine(part);
      case "ring":
        return orbit(part);
      case "tools":
        return planetButton(part);
      case "strip":
        return strip(part);
      case "shelf":
        return site.besideTitle(part);
      case "lost":
      case "empty":
        return site.offTheChart(part);
      case "search":
        return domeSearch(part);
      case "lead":
        return campFacts(part);
      case "key":
        return starKey(part);
      case "panel":
        return starPanel(part);
      case "welcome":
        return welcome(part);
      case "thinking":
        return thinking(part);
      case "timer":
        return timerMoons(part);
      case "parts":
        return partsFigure(part);
      case "medal":
        return medalStar(part);
      case "heading":
        return besideLibrary(part);
      case "calendar":
        return besideCalendar(part);
      default:
        return null;
    }
  };

  // ── The footer: someone at a telescope on a low hill, and the timeline as a figure of its own ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    /** The hill's height at `x` along a page 1440 wide, or near the left edge. */
    const slope = (x: number) => -(Math.max(0, 1 - Math.abs(x - fromRight(1250)) / 170) ** 1.3) * 17 - Math.max(0, 1 - x / 90) * 5;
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
              const y = -8 - q() * 118;
              g.globalAlpha = (0.2 + q() * 0.6) * (isRight ? Math.min(1, x / 110) : 1 - x / 190);
              g.beginPath();
              g.arc(isRight ? fromRight(1040) + x : x, y, 0.3 + q() ** 3 * 0.9, 0, TAU);
              g.fill();
            }
            g.globalAlpha = 1;
          }
          figure(g, FIGURES.hunter, fromRight(1128), -92, 0.9, light ? 0.95 : 0.85);
          figure(g, FIGURES.cassiopeia, fromRight(1330), -112, 0.8, light ? 0.95 : 0.85);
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
          if (field) dust(g, field, 91, 16);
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
          if (!light && moving) {
            meteor(g, (t - 0.1) / 1.4, fromRight(1420), -112, 170, 0.36);
            meteor(g, (t - 6.6) / 1.2, fromRight(1230), -104, 110, 0.5);
          }
          const r = seeded(4);
          const q = (t / 6) * TAU;
          for (let i = 0; i < 14; i++) {
            const x = i < 10 ? fromRight(1090) + r() * 340 : r() * 120;
            const y = -20 - r() * 94;
            const k = 0.5 + 0.5 * Math.sin(q * (1 + (i % 2)) + i * 2.1);
            spark(g, x, y, 1.4 + k * 2, light ? tone(0.6, blue) : "#fff", 0.2 + k * 0.6);
          }
        },
      },
    ];
  };

  /** A few stars twinkle in the margins. */
  const air: Costume["air"] = (g, t, { w, h, left, right }) => {
    const q = (t / 6) * TAU;
    const r = seeded(9);
    for (let i = 0; i < 14; i++) {
      const margin = i % 2 ? right : left;
      const inwards = r();
      const y = (0.05 + 0.9 * r()) * h;
      if (margin < 16) continue;
      const x = 7 + inwards * Math.min(26, margin - 14);
      const k = 0.5 + 0.5 * Math.sin(q * (1 + (i % 2)) + i * 2.1);
      spark(g, i % 2 ? w - x : x, y, 1.6 + k * 2.2, i % 3 ? blueStar : light ? tone(0.6, gold) : goldStar, 0.2 + k * 0.65);
    }
  };

  return { period: PERIOD, avatarMargin: "0 15px 0 9px", scene, fromHeader, dress, footer, air };
};
