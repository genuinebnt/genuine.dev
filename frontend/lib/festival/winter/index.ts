import { CLEAR_CORNER, NO_DAY, PLAIN_NUMBERS, around, type Area, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { ownOf } from "../../themeOptions";
import { HOW_HEAVY } from "../amount";
import { SCENE } from "../backdrop";
import { TAU, seeded, type Box, type Pen } from "../look";
import { onFacts } from "../onTools";
import { at } from "../pen";
import { rimLight } from "../rim";
import { driftDown, withFallingBeside, type Falling } from "../scatter";
import { lightSnow, snowInPicture } from "../snow";
import { restingEnd, trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { winterAlive } from "./alive";
import { crystals } from "./frost";
import { frozenLine } from "./frozenLine";
import { iceHut } from "./hut";
import { lakeIce } from "./ice";
import { winterInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { lake } from "./lake";
import { lakeBeside } from "./lakeside";
import { winterPages } from "./pages";
import { shore } from "./shore";
import { winterStrip } from "./strip";
import { tools } from "./tools";
import { trail } from "./trail";

const PERIOD = 12;
/** The ice on a button or a bar, and on one key. */
const SMALL = { longest: 5.4, thick: 1.7 };
const TINY = { longest: 3.6, thick: 1.2 };
/** What a box takes up with ice on it, and something small on the ice. */
const iced = ({ w, h }: Box): Area => ({ x: -4, y: -14, w: w + 8, h: h + 30 });

/** Badges have a frame round their words, and a crack that touches it looks like dirt. */
const BADGE_FRAME = 9;
/** Where the ice of a card may crack. Not in a table: a crack looks like one of its lines there. */
const clearIce =
  ({ element, isBare }: Part): Part["isBare"] =>
  ({ x, y, w, h }) =>
    !element.matches("table, :has(table)") && isBare({ x: x - BADGE_FRAME, y: y - BADGE_FRAME, w: w + BADGE_FRAME * 2, h: h + BADGE_FRAME * 2 });

/** A frozen lake, and frost on everything that has an edge. It melts where a reader points. */
const make: MakeCostume = (look, moving) => {
  const alive = winterAlive(look);
  const strip = onStrip(winterStrip(look));
  const own = ownOf("winter", look);
  const { light, tone, ground } = look;
  const { ice, snow, scarf, wood, aurora } = winterInks(look);
  const frosty = crystals(look);
  const { fern, glaze, icyRim, icicles, fringe, cornerFrost, flake } = frosty;
  const onShore = shore(look);
  const { birch, fox, reeds } = onShore;
  const { far, near } = lake(look);
  const clear = lakeIce(look);
  const { pane } = clear;
  const lakeside = lakeBeside(look);
  const hut = iceHut(look, moving, clear, onShore);
  const { onCards, trifle } = keepsakes(look, hut.skates);
  const lines = { footprints: trail(look).alongLine, frost: frozenLine(look, flake) };
  const { thinking, welcome, frostedPanel, frostedSearch, besideTheParts, medalIce, besideLibrary, besideCalendar } = tools(look, { frost: frosty, shore: onShore, hut, lakeside });

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far }, { movesIn: { x: 840, y: 0, w: 600, h: 205 }, move: (g, t) => near(g, t, moving) }];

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
  const front = (g: Pen, part: Part) => {
    if (own.cards === "clear_ice") pane(g, { ...part, isBare: clearIce(part) });
    else cornerFrost(g, part.box, part.index + 2);
  };
  /** Icicles hang from the lower edge of every second block of what is read, short enough for the room between two cards and now at one end, now at the other, and from the rim of those between. */
  const block = (part: Part, at: number | null): Drawing => {
    const { box, index, isEmpty } = part;
    return {
      area: iced(box),
      still: (g) => {
        front(g, part);
        icyRim(g, box, index + 2);
        const end = restingEnd(box, index);
        if (index % 2) {
          if (at === null) fringe(g, box, end, index, isEmpty);
          return;
        }
        if (end < box.w / 2) {
          g.translate(box.w, 0);
          g.scale(-1, 1);
        }
        icicles(g, box, index + 2, 7);
      },
    };
  };
  const card = (part: Part): Drawing => ({
    area: iced(part.box),
    still: (g) => {
      front(g, part);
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

  const parts: Parts = {
    card: (part) => withStanding(part, (at) => (part.isBlock ? block(part, at) : card(part)), onCards),
    tile: (part) => {
      const { box, index } = part;
      return {
        area: iced(box),
        still: (g) => {
          if (!light && own.aurora) {
            // The northern lights catch the edge of the count tiles under them.
            rimLight(g, box, 980 - part.sheetX, 120, 0.4, aurora);
            rimLight(g, box, 1300 - part.sheetX, 130, 0.35, [126, 190, 226]);
          }
          glaze(g, box, index + 2);
          cornerFrost(g, box, index + 2);
          trifleOn.tile(g, box, index, trifle);
        },
      };
    },
    button: ({ box, index }) => ({
      area: iced(box),
      still: (g) => {
        glaze(g, box, index + 60, SMALL);
        trifleOn.button(g, box, index, trifle);
      },
    }),
    bar: (part) => {
      const { box, index } = part;
      return {
        area: iced(box),
        still: (g) => {
          glaze(g, box, index + 80, SMALL);
          trifleOn.bar(g, part, trifle);
        },
      };
    },
    avatar: earmuffs,
    rule: lines[own.line],
    ring: iceRing,
    tools: snowGlobe,
    shelf: (part) => withFallingBeside(part, lakeside.besideTitle(part), moving, lightSnow(look, 26 * HOW_HEAVY[own.snow])),
    lost: hut.nobodyIn,
    empty: hut.nobodyIn,
    search: frostedSearch,
    lead: frozenLead,
    key: ({ box, index }) => ({ area: iced(box), still: (g) => glaze(g, box, index + 80, TINY) }),
    panel: frostedPanel,
    welcome,
    thinking,
    parts: besideTheParts,
    medal: medalIce,
    heading: besideLibrary,
    calendar: besideCalendar,
    strip,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
    day: NO_DAY.season,
    date: NO_DAY.season,
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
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
            birch(g, q, x, bank(x) + 4, isLow ? h * 0.33 : h, isLow ? width * 0.5 : width, lean);
          }
          reeds(g, 31, fromRight(1190), fromRight(1256), bank, 14, 24);
          reeds(g, 33, 18, 72, bank, 11, 24);
          at(g, fromRight(1150), 0, 0, 0.86, () => {
            hut.hut(g);
            // Somebody's skates, on a nail under the window.
            at(g, -10.4, -5.4, 0, 0.56, () => hut.skates(g));
          });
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
          if (field) {
            glaze(g, field, 91, SMALL);
            trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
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
            g.arc(at, (-118 + p * 112) * (isLow ? 0.46 : 1), 0.6 + q() * 0.9, 0, TAU);
            g.fill();
          }
          g.globalAlpha = 1;
        },
      },
    ];
  };

  const flakes: Falling = { count: 10 * HOW_HEAVY[own.snow], seconds: PERIOD, half: 5.6, place: (g, x, y, q, i, p) => flake(g, x, y, 2.6 + q() * 2.6, p * 3 + i) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, flakes);
  const falls = snowInPicture(look, HOW_HEAVY[own.snow]);

  return { period: PERIOD, day: NO_DAY.season, avatarMargin: "0 14px", scene, corner: CLEAR_CORNER, parts, footer, air, falls, ...alive };
};

export const winter: Theme = { make, pages: winterPages };
