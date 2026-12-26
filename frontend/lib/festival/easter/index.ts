import { fitIn } from "../adrift";
import { CLEAR_CORNER, NOTHING_FALLS, PLAIN_NUMBERS, around, edge, standingRoom, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { ownOf } from "../../themeOptions";
import { SCENE } from "../backdrop";
import { easterSunday, today } from "../../festivals";
import { TAU, seeded, type Box, type Pen } from "../look";
import { at } from "../pen";
import { rimLight } from "../rim";
import { besideOf } from "../scatter";
import { restingEnd, trifleAt, trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { easterAlive } from "./alive";
import { animals } from "./animals";
import { eggs } from "./eggs";
import { hills } from "./hills";
import { easterInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { meadow } from "./meadow";
import { nest } from "./nest";
import { orchard } from "./orchard";
import { easterPages } from "./pages";
import { easterStrip } from "./strip";
import { tools, type Growth } from "./tools";
import { DAY_MS } from "../../dates";

const PERIOD = 12;
/** Half the stretch at a card's end where the eggs and canes stand. */
const HUNT = 42;
/** How far the grass goes on past what stands in it. */
const BEYOND = 34;
/** Half as wide as the smallest things that stand in it. */
const FOOT = 9;
/** With less than this over a card, the grass there is short. */
const ROOMY = 22;

/** The next Easter Sunday there is, as `2027-03-28`. */
const comingSunday = () => {
  const [now, year] = [today(), new Date().getFullYear()];
  const sunday = easterSunday(year) < now ? easterSunday(year + 1) : easterSunday(year);
  return new Date(sunday * DAY_MS).toISOString().slice(0, 10);
};

/** Grass along every edge, with daisies and painted eggs in it. Point at a card and a chick looks over. */
const make: MakeCostume = (look, moving) => {
  const alive = easterAlive(look);
  const strip = onStrip(easterStrip(look));
  const { light, tone } = look;
  const { paints, eggPaints, grass, canes: caneInks } = easterInks(look);
  const shells = eggs(look);
  const { egg, cane } = shells;
  const grown = meadow(look);
  const { blades, daisy } = grown;
  const living = animals(look);
  const { rabbit, chick, fly, firefly } = living;
  const twigs = nest(look);
  const { far, near } = hills(look);

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far, movesIn: { x: 900, y: 0, w: 540, h: 210 }, move: (g, t) => near(g, t, moving) }];

  // ── The parts of the page ──
  /** A strip of meadow along the top of a box, thick at one end: grass, daisies, sometimes eggs or two candy canes pushed into the ground. */
  const grow = (g: Pen, box: Box, seed: number, growth: Growth = {}) => {
    const q = seeded(seed * 29 + 11);
    const { length = Math.min(box.w * 0.42, 150), h = 7, eggs: count = 1, eggHeight = 12, canes = 0, clearOf = null } = growth;
    const fromRight = growth.fromRight ?? q() < 0.5;
    const along = (u: number) => (fromRight ? box.x + box.w - box.r * 0.7 - 3 - u : box.x + box.r * 0.7 + 3 + u);
    const y = box.y + 0.6;
    // The turf they grow out of, thin as a line at its ends: without it the last blades are a row of dots.
    g.fillStyle = tone(light ? 0.5 : 0.4, grass);
    g.beginPath();
    g.moveTo(along(-2), y);
    g.quadraticCurveTo(along(length * 0.3), y - 2.6, along(length + 6), y);
    g.fill();
    for (let u = 0; u < length; u += 1.5) {
      // Shorter and shorter towards both of its ends. The footer's begins at the window's edge, where nothing ends.
      const tall = (1 - u / length) ** 0.8 * (box.r ? Math.min(1, 0.3 + u / 16) : 1);
      const x = along(u);
      // Low before what stands in it, so that a ladybird is not lost behind the blades.
      const isBefore = clearOf !== null && Math.abs(x - clearOf) < FOOT;
      const l = 1.4 + h * tall * (0.6 + q() * 0.6) * (isBefore ? 0.35 : 1);
      const lean = (q() - 0.5) * l * 0.7;
      g.strokeStyle = tone((light ? 0.5 : 0.4) + q() * 0.34, grass);
      g.lineWidth = 0.65 + q() * 0.4;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + lean * 0.15, y - l * 0.6, x + lean, y - l);
      g.stroke();
    }
    for (let k = 0; k < Math.ceil(length / 42); k++) daisy(g, besideOf(clearOf, along(6 + q() * length * 0.8), box.x + box.r, box.x + box.w - box.r), y, h * (0.6 + q() * 0.55), 2.5 + q() * 0.7, q);
    if (canes) {
      const w = 3.1;
      cane(g, along(21), y - canes - w * 1.45 + 1.4, canes, w, -0.12, 1, caneInks[0]);
      cane(g, along(30), y - canes - w * 1.45 + 1.4, canes, w, 0.16, -1, caneInks[1]);
    }
    for (let k = 0; k < count; k++) {
      const size = eggHeight * (k ? 0.82 : 1);
      const x = along(12 + k * (size + 3) + (canes ? 26 : 0) + q() * 4);
      egg(g, x, y, size, (q() - 0.5) * 0.36, seed + k * 3);
      blades(g, x, y + 0.4, 5, size * 0.36, q);
    }
  };

  const garden = orchard(look, moving, { shells, grown, living });
  const { thinking, welcome, grassPanel, huntSearch, huntFacts, grassKey, partsEggs, medalNest, besideLibrary, besideCalendar, easterDay, easterDate } = tools(look, { shells, grown, living, twigs, garden, grow });

  const { onCards, trifle } = keepsakes(look, { shells, grown, living, garden });
  /** The end of a card where the egg hunt is. */
  const hunt = ({ box, index, ...part }: Part): Growth => {
    const isLarge = box.w > 500;
    // Where words stand right over both ends of a card, as over the first part of a series, there is only short grass.
    const stands = standingRoom({ box, index, ...part }, index % 2 ? box.w - HUNT : HUNT, HUNT, 22);
    return {
      fromRight: (stands ?? restingEnd(box, index)) > box.w / 2,
      length: Math.min(box.w * 0.42, 110 + ((index * 2) % 5) * 20),
      h: stands === null ? 4 : isLarge ? 9 : 7,
      // Under a card that is close, an egg or a cane stays below it, but never shrinks to nothing.
      eggHeight: Math.max(6, Math.min(isLarge ? 16 : 12.5, part.roomOver() - 2)),
      eggs: stands === null || box.h < 60 || index % 3 === 2 ? 0 : box.w > 300 ? 2 : 1,
      canes: stands !== null && isLarge && index % 2 === 0 ? Math.max(5, Math.min(15, part.roomOver() - 6)) : 0,
    };
  };
  /** Grass along a card, thick where something stands `at` a place on it. */
  const card = (part: Part, at: number | null): Drawing => {
    const { box, index } = part;
    const growth = at === null ? hunt(part) : { fromRight: at > box.w / 2, length: Math.max(Math.min(box.w * 0.42, 150), Math.min(at, box.w - at) + BEYOND), h: part.roomOver() < ROOMY ? 4 : box.w > 500 ? 9 : 7, eggs: 0, clearOf: at };
    const still = (g: Pen) => grow(g, box, index + 3, growth);
    return {
      area: edge(box, 24, 4),
      still,
      touched: {
        area: edge(box, 24, 4),
        lasts: 0,
        draw: (g, away, since) => {
          g.save();
          g.beginPath();
          g.rect(0, -24, box.w, 24.6);
          g.clip();
          // It comes up in the middle, where no egg stands, and blinks now and then.
          chick(g, box.w * 0.55 + Math.sin(since * 3) * 0.6, 8 - 14 * away, 1.02, since % 1.7 < 0.12);
          g.restore();
          still(g);
        },
      },
    };
  };

  /** The progress ring is a nest, with eggs in it. */
  const nestRing = ({ box }: Part): Drawing => ({ area: around(box, 9), still: (g) => at(g, box.w / 2, box.h / 2, 0, 1, () => twigs(g, box.w / 2 - 3)) });

  /** A section's line is grass with flowers, and an egg here and there. */
  const grassLine = ({ box, index }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const q = seeded(41 + index);
      const y = box.h / 2 + 2.6;
      g.strokeStyle = tone(light ? 0.5 : 0.42, grass);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(box.w, y);
      g.stroke();
      for (let x = 0; x < box.w; x += 1.7) {
        const l = (2.6 + q() * 4.6) * (0.45 + 0.55 * Math.sin(x * 0.05 + index) ** 2);
        const lean = (q() - 0.5) * l * 0.8;
        g.strokeStyle = tone((light ? 0.5 : 0.4) + q() * 0.34, grass);
        g.lineWidth = 0.75;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + lean * 0.2, y - l * 0.6, x + lean, y - l);
        g.stroke();
      }
      for (let x = 20, k = 0; x < box.w - 12; x += 30 + q() * 26, k++) {
        if (k % 3 === 1) {
          egg(g, x, y + 0.8, 10 + q() * 2, (q() - 0.5) * 0.5, k + index * 2);
          blades(g, x, y + 0.8, 5, 4, q);
        } else daisy(g, x, y, 5 + q() * 4, k % 3 ? 2.7 : 3.4, q, k % 3 ? 0 : 1 + Math.floor(q() * 4));
      }
    },
  });

  /** The reading tools' round button is a painted egg, standing in a tuft of grass. */
  const eggButton = ({ box }: Part): Drawing => ({
    area: { x: -8, y: -8, w: box.w + 16, h: box.h + 14 },
    still: (g) => {
      const R = box.w / 2;
      const bend = (i: number, of: number) => Math.sin((i / of) * Math.PI) * 2.4;
      g.save();
      g.beginPath();
      g.arc(R, R, R, 0, TAU);
      g.clip();
      for (const [top, h, ink] of [
        [-R * 0.86, 3.4, eggPaints.p],
        [-R * 0.58, 1.6, eggPaints.y],
        [R * 0.44, 1.6, eggPaints.y],
        [R * 0.6, R * 0.6, eggPaints.b],
      ] as const) {
        g.fillStyle = tone(light ? 0.9 : 0.74, ink);
        g.beginPath();
        for (let i = 0; i <= 24; i++) g.lineTo((i / 24) * R * 2, R + top + bend(i, 24));
        for (let i = 24; i >= 0; i--) g.lineTo((i / 24) * R * 2, R + top + h + bend(i, 24));
        g.fill();
      }
      g.strokeStyle = light ? "#fffaf0" : tone(0.9, eggPaints.c);
      g.lineWidth = 1.3;
      g.beginPath();
      for (let i = 0; i <= 16; i++) g.lineTo((i / 16) * R * 2, R + R * 0.74 + (i % 2 ? -2.2 : 2.2) + bend(i, 16));
      g.stroke();
      g.restore();
      g.strokeStyle = tone(0.8, eggPaints.p);
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(R, R, R - 0.6, 0, TAU);
      g.stroke();
      const q = seeded(5);
      for (let i = 0; i < 40; i++) {
        const u = (q() - 0.5) * 2;
        const x = R + u * R * 0.8;
        const l = 4 + q() * 6;
        const lean = (q() - 0.5) * 4;
        g.strokeStyle = tone((light ? 0.5 : 0.42) + q() * 0.3, grass);
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(x, R * 2 + 2.4 - u * u * 4);
        g.quadraticCurveTo(x, R * 2 - 2, x + lean, R * 2 + 2 - l - u * u * 3);
        g.stroke();
      }
      daisy(g, R * 0.4, R * 2, 7, 3.4, q);
      daisy(g, R * 1.66, R * 2 - 1, 5, 2.8, q);
    },
  });

  /** The avatar has a rabbit's ears, one of them folded over. They twitch now and then. */
  const ears = ({ box }: Part): Drawing => ({
    area: { x: -22, y: -14, w: box.w + 44, h: box.h + 14 },
    move: (g, t) => {
      const R = box.w / 2;
      const fur = light ? tone(0.6, [150, 116, 92]) : tone(0.6, [196, 160, 132]);
      const inner = light ? "#f0c3c4" : tone(0.72, [236, 176, 180]);
      const twitch = Math.max(0, Math.sin((t / 6) * TAU)) ** 6 * Math.sin(t * 14) * 0.1;
      const L = R * 2.16;
      const K = R * 1.66;
      const w = R * 0.38;
      const shape = (ink: string, isOutlined: boolean, draw: () => void) => {
        g.fillStyle = ink;
        g.beginPath();
        draw();
        g.fill();
        if (isOutlined) g.stroke();
      };
      g.save();
      g.beginPath();
      g.rect(-22, -14, box.w + 44, box.h + 14);
      g.arc(R, R, R + 0.4, 0, TAU);
      g.clip("evenodd");
      g.translate(R, R);
      g.strokeStyle = light ? tone(0.82, [110, 80, 64]) : tone(0.86, [214, 182, 154]);
      g.lineWidth = 0.8;
      g.save();
      g.scale(-1, 1);
      g.rotate(0.86 - twitch * 0.5);
      shape(fur, true, () => {
        g.moveTo(-w * 0.75, -R * 0.7);
        g.bezierCurveTo(-w * 1.35, -R * 1.4, -w * 1.1, -L * 0.92, 0, -L);
        g.bezierCurveTo(w * 1.1, -L * 0.92, w * 1.35, -R * 1.4, w * 0.75, -R * 0.7);
      });
      shape(inner, false, () => {
        g.moveTo(0, -R * 0.8);
        g.bezierCurveTo(-w * 0.8, -R * 1.4, -w * 0.6, -L * 0.86, 0, -L * 0.93);
        g.bezierCurveTo(w * 0.6, -L * 0.86, w * 0.8, -R * 1.4, 0, -R * 0.8);
      });
      g.restore();
      g.rotate(0.86 + twitch);
      shape(fur, true, () => {
        g.moveTo(-w * 0.75, -R * 0.7);
        g.bezierCurveTo(-w * 1.3, -R * 1.2, -w * 1.1, -K, -w * 0.3, -K);
        g.bezierCurveTo(w * 0.6, -K - 1, w * 1.25, -R * 1.3, w * 0.75, -R * 0.7);
      });
      shape(inner, false, () => {
        g.moveTo(0, -R * 0.8);
        g.bezierCurveTo(-w * 0.8, -R * 1.2, -w * 0.7, -K * 0.92, -w * 0.2, -K * 0.94);
        g.bezierCurveTo(w * 0.5, -K * 0.94, w * 0.8, -R * 1.3, 0, -R * 0.8);
      });
      // The tip hangs down in front.
      shape(fur, true, () => {
        g.moveTo(-w * 1.02, -K * 0.84);
        g.bezierCurveTo(-w * 0.9, -K * 1.1, w * 0.7, -K * 1.12, w * 1.12, -K * 0.9);
        g.bezierCurveTo(w * 1.9, -K * 0.72, w * 2.3, -K * 0.5, w * 2.1, -K * 0.38);
        g.bezierCurveTo(w * 1.4, -K * 0.4, -w * 0.3, -K * 0.66, -w * 1.02, -K * 0.84);
      });
      g.restore();
    },
  });

  const parts: Parts = {
    card: (part) => {
      const { index } = part;
      return index % 4 === 3 ? card(part, null) : withStanding(part, (at) => card(part, at), onCards);
    },
    tile: (part) => {
      const { box, index } = part;
      return {
        area: { x: -2, y: -14, w: box.w + 4, h: box.h + 16 },
        still: (g) => {
          if (!light) rimLight(g, box, 1330 - part.sheetX, 80, 0.3, [214, 230, 150]);
          grow(g, box, index + 80, { length: box.w * (index % 2 ? 0.6 : 0.5), h: 6, eggs: index % 2, eggHeight: 10, fromRight: index % 4 !== 1, clearOf: trifleAt.tile(box, index) });
          trifleOn.tile(g, box, index, trifle);
        },
      };
    },
    button: ({ box, index }) => index % 2 ? null : { area: edge(box, 8, 3), still: (g) => grow(g, box, index + 50, { length: 34, h: 5, eggs: 0 }) },
    bar: (part) => {
      const { box, index } = part;
      return {
        area: edge(box, 12, 3),
        still: (g) => {
          grow(g, box, index + 61, { length: box.w > 200 ? 52 : 26, h: 5, eggs: 0, clearOf: trifleAt.bar(part) });
          trifleOn.bar(g, part, trifle);
        },
      };
    },
    avatar: (part) => (ownOf("easter", look).ears ? ears(part) : null),
    rule: grassLine,
    ring: nestRing,
    tools: eggButton,
    strip,
    shelf: garden.besideTitle,
    lost: garden.downTheHole,
    empty: garden.downTheHole,
    search: huntSearch,
    lead: huntFacts,
    key: grassKey,
    panel: grassPanel,
    welcome,
    thinking,
    date: easterDate,
    parts: partsEggs,
    medal: medalNest,
    heading: besideLibrary,
    calendar: besideCalendar,
    day: easterDay,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
  };

  // ── The footer: a meadow, with the rabbit near its end ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    return [
      {
        area: { x: 0, y: -54, w, h: 54 + Math.max(8, base + 4) },
        still: (g) => {
          const q = seeded(71);
          grow(g, { x: 0, y: 0, w, h: 200, r: 0 }, 3, { fromRight: true, length: w * 0.9, h: 9, eggs: 0 });
          for (const [x, h, design, lean] of [
            [fromRight(1300), 20, 0, 0.1],
            [fromRight(1324), 26, 8, -0.06],
            [fromRight(1348), 19, 2, 0.2],
            [fromRight(1402), 22, 1, -0.14],
            [fromRight(1040), 14, 3, 0.18],
            [w * 0.44, 13, 5, -0.15],
            [52, 20, 4, 0.12],
            [74, 15, 6, -0.2],
          ]) {
            egg(g, x, 0.8, h, lean, design);
            blades(g, x, 1, Math.floor(h * 0.5), h * 0.34, q);
          }
          for (const [x, length, lean, side, ink] of [
            [fromRight(1368), 30, -0.14, 1, caneInks[0]],
            [fromRight(1377), 27, 0.2, -1, caneInks[1]],
            [28, 24, 0.12, 1, caneInks[2]],
          ] as const) {
            const thick = length * 0.15;
            cane(g, x, 1 - length - thick * 1.45, length, thick, lean, side, ink);
            blades(g, x, 1, 8, 8, q);
          }
          for (const x of [fromRight(1286), fromRight(1388), fromRight(1422), 98, fromRight(1012)])
            daisy(g, x, 0, 17 + q() * 8, 4, q, 1 + Math.floor(q() * 4));
          for (let i = 0; i < 22; i++) daisy(g, 120 + q() * (w - 280), 0, 6 + q() * 6, 2.7 + q() * 0.6, q);
          if (field) grow(g, field, 94, { length: 110, eggs: 2 });
          // Grass grows along the timeline's own ground too.
          const from = Math.min(...bars.map((bar) => bar.x));
          const to = Math.max(...bars.map((bar) => bar.x + bar.w));
          const e = seeded(8);
          for (let x = from; x < to; x += 2) {
            const l = (2 + e() * 4) * (0.4 + 0.6 * Math.sin(x * 0.021) ** 2);
            const lean = (e() - 0.5) * l * 0.8;
            g.strokeStyle = tone((light ? 0.48 : 0.36) + e() * 0.3, grass);
            g.lineWidth = 0.75;
            g.beginPath();
            g.moveTo(x, base + 0.6);
            g.quadraticCurveTo(x + lean * 0.2, base - l * 0.6, x + lean, base + 0.6 - l);
            g.stroke();
          }
          for (let x = from + 44; x < to - 24; x += 60 + e() * 70) daisy(g, x, base, 5 + e() * 3, 2.4, e);
        },
      },
      {
        area: { x: 0, y: -116, w, h: 120 },
        move: (g, t) => {
          const q = (t / 6) * TAU;
          const x = fromRight(1240);
          rabbit(g, x, 1, isLow ? 1 : 1.2, t);
          const e = seeded(3);
          blades(g, x - 4, 1.4, 20, 7, e);
          if (!moving) return;
          if (light)
            fly(
              g,
              fromRight(1120) + Math.sin(q * 0.5) * 34,
              (-52 + Math.sin(q) * 12) * (isLow ? 0.8 : 1),
              0.95,
              0.3 + 0.7 * Math.abs(Math.sin(q * 8)),
              paints.b,
              Math.sin(q) * 0.5,
            );
          else
            for (let i = 0; i < 18; i++) {
              const at = e() * w + Math.sin(q * 0.5 + i) * 12;
              firefly(g, at, (-14 - e() * 90 + Math.sin(q + i) * 6) * (isLow ? 0.5 : 1), Math.max(0, Math.sin(q * (1 + (i % 2)) + i * 1.9)));
            }
        },
      },
    ];
  };

  /** Butterflies in the margins by day, fireflies by night. */
  const air: Costume["air"] = (g, t, { h, margins }) => {
    const q = (t / 6) * TAU;
    const r = seeded(9);
    const count = light ? 4 : 16;
    for (let i = 0; i < count; i++) {
      const margin = margins[i % 2];
      const down = r();
      if (!margin) continue;
      const fits = fitIn(margin, 7, 12);
      const x = fits.x + Math.sin(q * 0.5 + i * 2.4) * fits.sway;
      if (light)
        fly(
          g,
          x,
          h * (0.2 + i * 0.19 + down * 0.08) + Math.sin(q + i) * 26,
          0.9,
          0.3 + 0.7 * Math.abs(Math.sin(q * 8 + i)),
          [paints.p, paints.b, paints.y, paints.l][i],
          Math.sin(q + i) * 0.5,
        );
      else firefly(g, x, down * h + Math.sin(q + i) * 12, Math.max(0, Math.sin(q * (1 + (i % 2)) + i * 1.9)));
    }
  };

  return { period: PERIOD, day: comingSunday(), avatarMargin: "0 12px 0 20px", scene, corner: CLEAR_CORNER, parts, footer, air, falls: NOTHING_FALLS, ...alive };
};

export const easter: Theme = { make, pages: easterPages };
