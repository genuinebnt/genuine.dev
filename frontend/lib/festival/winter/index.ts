import { around, edge, type Area, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { SCENE } from "../backdrop";
import { TAU, seeded, type Box, type Pen } from "../look";
import { onFacts } from "../onTools";
import { at } from "../pen";
import { rimLight } from "../rim";
import { driftDown } from "../scatter";
import { onStrip } from "../strip";
import { crystals } from "./frost";
import { iceHut } from "./hut";
import { lakeIce } from "./ice";
import { winterInks } from "./inks";
import { lake } from "./lake";
import { lakeBeside } from "./lakeside";
import { shore } from "./shore";
import { winterStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 12;
/** Where ice hangs from the header over Home's scene. */
const HEADER_ICE = { x: 586, y: 0, w: 92, h: 58 };
/** The ice on a button or a bar, and on one key. */
const SMALL = { longest: 5.4, thick: 1.7 };
const TINY = { longest: 3.6, thick: 1.2 };
/** What a box with ice on it takes up. */
const iced = ({ w, h }: Box): Area => ({ x: -4, y: -6, w: w + 8, h: h + 22 });

/** A frozen lake, and frost on everything that has an edge. It melts where a reader points. */
export const winter: MakeCostume = (look, moving) => {
  const strip = onStrip(winterStrip(look));
  const { light, tone, ground } = look;
  const { ice, snow, scarf, wood, aurora } = winterInks(look);
  const frosty = crystals(look);
  const { fern, glaze, hang, drips, cornerFrost, flake } = frosty;
  const onShore = shore(look);
  const { birch, fox, reeds } = onShore;
  const { far, near } = lake(look);
  const clear = lakeIce(look);
  const { pane } = clear;
  const lakeside = lakeBeside(look);
  const hut = iceHut(look, moving, clear, onShore);
  const { timerIce, thinking, welcome, frostedPanel, frostedSearch, gust, partsFrost, medalIce, besideLibrary, besideCalendar } = tools(look, { frost: frosty, shore: onShore, hut, lakeside });

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far }, { movesIn: { x: 840, y: 0, w: 600, h: 205 }, move: (g, t) => near(g, t, moving) }];
  /** Icicles under the header: where each hangs, how long and how wide it is. */
  const gutter = hang(5, [HEADER_ICE.x + 4, HEADER_ICE.x + HEADER_ICE.w - 6], 21, (share) => Math.sin(Math.min(1, Math.max(0, share)) * Math.PI) ** 0.6);
  const longest = gutter.icicles.reduce((a, b) => (b.long > a.long ? b : a));
  const fromHeader: Drawing = {
    area: HEADER_ICE,
    still: (g) => drips(g, gutter, () => -0.5),
    // The longest one lets a drop go now and then.
    move: moving
      ? (g, t) => {
          const u = ((t / 6) % 1) * 2;
          if (u >= 1) return;
          g.globalAlpha = 1 - u * u;
          g.fillStyle = light ? tone(0.6, ice) : tone(0.8, snow);
          g.beginPath();
          g.ellipse(longest.at, longest.long + u * u * 30, 1, 1.5, 0, 0, TAU);
          g.fill();
          g.globalAlpha = 1;
        }
      : undefined,
  };

  // ── The parts of the page ──
  /** The lake lies along the foot of the facts over ⌘K's rows. */
  const frozenLead = (part: Part) =>
    onFacts(part, {
      // Lower than beside a title: its hills end under the words.
      ground: (g, x, w, floor) => {
        g.save();
        g.translate(0, floor);
        g.scale(1, 0.8);
        lakeside.acrossLake(g, x, w, 0);
        g.restore();
      },
      stands: [
        (g) => at(g, -14, 1, 0, 1.12, () => lakeside.fisher(g)),
        (g) => {
          birch(g, seeded(5), 12, 0, 45, 3.6, 0.04);
          lakeside.bank(g, 10, 2, 38, 6);
          at(g, -10, 0, 0, 1.2, () => lakeside.lantern(g));
        },
        (g) => at(g, 0, 0, 0, 1.5, () => hut.skates(g)),
      ],
    });
  const card = (part: Part): Drawing => ({
    area: iced(part.box),
    still: (g) => {
      pane(g, part);
      glaze(g, part.box, part.index + 2);
    },
  });

  /** The progress ring is ice, with ferns of frost growing out of it. */
  const iceRing = ({ box }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const x = box.w / 2;
      const y = box.h / 2;
      const R = box.w / 2;
      const q = seeded(8);
      const arc = (r: number, width: number, ink: string, from = 0, to = TAU) => {
        g.strokeStyle = ink;
        g.lineWidth = width;
        g.beginPath();
        g.arc(x, y, r, from, to);
        g.stroke();
      };
      arc(R - 3, 7, ground);
      arc(R - 2.4, 4.4, tone(light ? 0.34 : 0.3, ice));
      const shine = light ? "#fff" : tone(0.75, snow);
      arc(R - 3.4, 1, shine, 3.5, 4.9);
      arc(R - 3.4, 1, shine, 0.4, 1.1);
      arc(R - 0.2, 0.6, tone(0.7, ice));
      arc(R - 4.6, 0.6, tone(0.7, ice));
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU + q() * 0.08;
        fern(g, x + Math.cos(a) * R, y + Math.sin(a) * R, a, 1.6 + q() * (i % 5 === 0 ? 5.4 : 3), 1);
      }
    },
  });

  /** A section's line has frozen, with a flake every so often. */
  const frozenLine = ({ box, index }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const y = box.h / 2;
      const q = seeded(index + 19);
      const spans = Math.max(1, Math.round(box.w / 74));
      g.strokeStyle = tone(light ? 0.45 : 0.42, ice);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(box.w, y);
      g.stroke();
      g.lineWidth = 0.55;
      for (let x = 2; x < box.w; x += 2.6 + q() * 3) {
        const nearFlake = Math.abs((((x / box.w) * spans) % 1) - 0.5) * 2;
        const h = (1 + q() * 3.6) * (0.3 + nearFlake);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (q() - 0.5) * 2, y - h);
        g.moveTo(x, y);
        g.lineTo(x + (q() - 0.5) * 2, y + h * 0.7);
        g.stroke();
      }
      for (let i = 1; i < spans; i++) flake(g, (box.w * i) / spans, y, 5.4, 0.26 * i);
    },
  });

  /** The reading tools' round button is a snow globe. */
  const snowGlobe = ({ box }: Part): Drawing => ({
    area: { x: -2, y: -2, w: box.w + 4, h: box.h + 14 },
    still: (g) => {
      const x = box.w / 2;
      const R = box.w / 2;
      const q = seeded(2);
      g.fillStyle = tone(light ? 0.6 : 0.5, wood);
      g.beginPath();
      g.moveTo(x - R * 0.6, R * 1.82);
      g.lineTo(x + R * 0.6, R * 1.82);
      g.lineTo(x + R * 0.76, R * 2 + 7);
      g.quadraticCurveTo(x, R * 2 + 9.4, x - R * 0.76, R * 2 + 7);
      g.fill();
      g.fillStyle = tone(light ? 0.4 : 0.34, wood);
      g.beginPath();
      g.roundRect(x - R * 0.66, R * 1.84, R * 1.32, 2.8, 1.2);
      g.fill();
      g.save();
      g.beginPath();
      g.arc(x, R, R - 1.4, 0, TAU);
      g.clip();
      g.fillStyle = light ? "#fff" : tone(0.78, snow);
      g.beginPath();
      g.moveTo(x - R, R * 1.62);
      g.bezierCurveTo(x - R * 0.5, R * 1.42, x - R * 0.1, R * 1.74, x + R * 0.3, R * 1.58);
      g.quadraticCurveTo(x + R * 0.7, R * 1.46, x + R, R * 1.6);
      g.lineTo(x + R, R * 2);
      g.lineTo(x - R, R * 2);
      g.fill();
      g.fillStyle = light ? tone(0.5, ice) : tone(0.9, snow);
      for (let i = 0; i < 22; i++) {
        const a = q() * TAU;
        const d = R * (0.56 + q() * 0.36);
        g.beginPath();
        g.arc(x + Math.cos(a) * d, R + Math.sin(a) * d, 0.6 + q() * 0.7, 0, TAU);
        g.fill();
      }
      g.restore();
      g.strokeStyle = tone(light ? 0.55 : 0.6, ice);
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, R, R - 0.6, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? "#fff" : tone(0.9, snow);
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(x, R, R - 4.6, 3.5, 4.5);
      g.stroke();
    },
  });

  const earmuffs = ({ box }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const R = box.w / 2;
      const q = seeded(5);
      const band = (r: number, width: number, ink: string, from: number, to: number) => {
        g.strokeStyle = ink;
        g.lineWidth = width;
        g.beginPath();
        g.arc(R, R, r, Math.PI * from, Math.PI * to);
        g.stroke();
      };
      band(R + 2.6, 2.6, tone(0.6), 1.03, 1.97);
      band(R + 3.1, 0.8, light ? tone(0.24) : tone(0.86), 1.2, 1.6);
      for (const side of [-1, 1]) {
        const x = R + side * (R + 1.6);
        const y = R + 1.5;
        g.fillStyle = tone(0.8, scarf);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          g.beginPath();
          g.arc(x + Math.cos(a) * 3.9, y + Math.sin(a) * 6, 1.7 + q() * 0.6, 0, TAU);
          g.fill();
        }
        g.beginPath();
        g.ellipse(x, y, 4.2, 6.4, 0, 0, TAU);
        g.fill();
        g.strokeStyle = tone(light ? 0.62 : 0.94, scarf);
        g.lineWidth = 0.5;
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * TAU;
          g.beginPath();
          g.moveTo(x + Math.cos(a) * 3.1, y + Math.sin(a) * 4.8);
          g.lineTo(x + Math.cos(a) * 4.7, y + Math.sin(a) * 6.4);
          g.stroke();
        }
      }
    },
  });

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: iced(box),
          still: (g) => {
            if (!light) {
              // The northern lights catch the edge of the count tiles under them.
              rimLight(g, box, 980 - part.sheetX, 120, 0.4, aurora);
              rimLight(g, box, 1300 - part.sheetX, 130, 0.35, [126, 190, 226]);
            }
            glaze(g, box, index + 2);
            cornerFrost(g, box, index + 2);
          },
        };
      case "button":
        return { area: iced(box), still: (g) => glaze(g, box, index + 60, SMALL) };
      case "bar":
        return { area: iced(box), still: (g) => glaze(g, box, index + 80, SMALL) };
      case "avatar":
        return earmuffs(part);
      case "rule":
        return frozenLine(part);
      case "ring":
        return iceRing(part);
      case "tools":
        return snowGlobe(part);
      case "shelf":
        return lakeside.besideTitle(part);
      case "lost":
      case "empty":
        return hut.nobodyIn(part);
      case "search":
        return frostedSearch(part);
      case "lead":
        return frozenLead(part);
      case "key":
        return { area: iced(box), still: (g) => glaze(g, box, index + 80, TINY) };
      case "panel":
        return frostedPanel(part);
      case "welcome":
        return welcome(part);
      case "thinking":
        return thinking(part);
      case "timer":
        return timerIce(part);
      case "parts":
        return partsFrost(part);
      case "medal":
        return medalIce(part);
      case "heading":
        return besideLibrary(part);
      case "calendar":
        return besideCalendar(part);
      case "strip":
        return strip(part);
      default:
        return null;
    }
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    /** The snow it stands on: level, with a bank at either end. */
    const bank = (x: number) =>
      -17 * Math.max(0, 1 - Math.abs(x - fromRight(1330)) / 210) ** 1.4 - Math.max(0, 1 - x / 120) ** 1.3 * 8 - 1.4;
    const crest = (x: number) => bank(x) - Math.sin(x * 0.07) * 0.5;
    return [
      {
        area: { x: 0, y: -150, w, h: 150 + Math.max(8, base) },
        still: (g) => {
          const q = seeded(44);
          for (const [at, h, width, lean] of [
            [1384, 112, 6.4, 0.05],
            [1414, 124, 8, -0.05],
            [1352, 82, 4.2, -0.09],
          ]) {
            const x = fromRight(at);
            birch(g, q, x, bank(x) + 4, h, width, lean);
          }
          reeds(g, 31, fromRight(1190), fromRight(1256), bank, 14, 24);
          reeds(g, 33, 18, 72, bank, 11, 24);
          const G = g.createLinearGradient(0, -20, 0, 3);
          G.addColorStop(0, light ? "#fff" : tone(0.62, snow));
          G.addColorStop(1, light ? tone(0.12, ice) : tone(0.42, snow));
          g.fillStyle = G;
          g.beginPath();
          g.moveTo(-4, 1);
          for (let x = -4; x <= w + 4; x += 3) g.lineTo(x, crest(x));
          g.lineTo(w + 4, 1);
          g.fill();
          g.strokeStyle = light ? tone(0.4, ice) : tone(0.82, snow);
          g.lineWidth = 0.8;
          g.beginPath();
          for (let x = -4; x <= w + 4; x += 3) g.lineTo(x, crest(x));
          g.stroke();
          if (field) glaze(g, field, 91, SMALL);
          // A cap of frost and a few needles on every bar of the timeline.
          for (const bar of bars) {
            g.fillStyle = light ? "#fff" : tone(0.9, snow);
            g.strokeStyle = tone(light ? 0.6 : 0.7, ice);
            g.lineWidth = 0.5;
            g.beginPath();
            g.moveTo(bar.x - 0.9, bar.y + 1.6);
            g.quadraticCurveTo(bar.x - 0.6, bar.y - 1.8, bar.x + bar.w / 2, bar.y - 1.9);
            g.quadraticCurveTo(bar.x + bar.w + 0.6, bar.y - 1.8, bar.x + bar.w + 0.9, bar.y + 1.6);
            g.closePath();
            g.fill();
            g.stroke();
            for (let i = 0; i < 4; i++) {
              const x = bar.x + (i * bar.w) / 3;
              g.beginPath();
              g.moveTo(x, bar.y - 1.6);
              g.lineTo(x + (q() - 0.5) * 2, bar.y - 3.4 - q() * 2.4);
              g.stroke();
            }
          }
        },
      },
      {
        area: { x: 0, y: -124, w, h: 128 },
        move: (g, t) => {
          const x = fromRight(1306);
          fox(g, x, bank(x) + 1.5, 0.8, (t / 6) * TAU);
          if (!moving) return;
          const q = seeded(12);
          g.fillStyle = light ? tone(0.4, ice) : "#e6eefa";
          for (let i = 0; i < 22; i++) {
            const p = (q() + t / PERIOD) % 1;
            const at = (i % 3 ? fromRight(1130) + q() * 310 : q() * 130) + Math.sin(p * 7 + i) * 7;
            g.globalAlpha = Math.sin(p * Math.PI) * 0.8;
            g.beginPath();
            g.arc(at, -118 + p * 112, 0.6 + q() * 0.9, 0, TAU);
            g.fill();
          }
          g.globalAlpha = 1;
        },
      },
    ];
  };

  const air: Costume["air"] = (g, t, place) =>
    driftDown(g, t, place, 10, PERIOD, (pen, x, y, q, i, p) => flake(pen, x, y, 2.6 + q() * 2.6, p * 3 + i, 0.9));

  return { period: PERIOD, gust, avatarMargin: "0 14px", scene, fromHeader, dress, footer, air };
};
