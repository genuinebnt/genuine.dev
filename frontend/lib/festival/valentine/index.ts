import { CLEAR_CORNER, PLAIN_NUMBERS, around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { ownOf } from "../../themeOptions";
import { HOW_MANY } from "../amount";
import { SCENE } from "../backdrop";
import { TAU, seeded, type Pen, type Rgb } from "../look";
import { at } from "../pen";
import { rimLight } from "../rim";
import { driftDown, gather, onBar, scatter, smaller, withFallingBeside, type Falling, type Place } from "../scatter";
import { trifleAt, trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { valentineAlive } from "./alive";
import { birds } from "./birds";
import { valentineInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { lights } from "./lights";
import { valentinePages } from "./pages";
import { park } from "./park";
import { roses } from "./roses";
import { valentineStrip } from "./strip";
import { tools } from "./tools";
import { water } from "./water";

const PERIOD = 12;

/** The room a cut rose takes on a card's end at its full size, and how far it keeps from words over it. */
const ROSE = { wide: 66, tall: 13, air: 6 };

/** Swans, roses, and petals on everything. Point at a card and a letter looks out from behind it. */
const make: MakeCostume = (look, moving) => {
  const alive = valentineAlive(look);
  const strip = onStrip(valentineStrip(look));
  const own = ownOf("valentine", look);
  const { light, tone, ground } = look;
  const { petals, leaf, wax, paper, lamp } = valentineInks(look);
  const flowers = roses(look);
  const { heart, rose, leaflet, bud, petal } = flowers;
  const perched = birds(look);
  const { bird } = perched;
  const { lantern } = lights(look);
  const { far, near } = water(look);

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far }, { movesIn: { x: 890, y: 0, w: 550, h: 220 }, move: (g, t) => near(g, t, moving) }];

  // ── The parts of the page ──
  /** No two alike: small and large ones, flat or tipped up on others. */
  const lying: Place = (g, x, y, q) => {
    const [size, face, isTurned] = [5 + q() ** 1.6 * 5, 0.5 + q() * 0.4, q() < 0.5];
    const tilt = (q() - 0.5) * 1.1;
    at(g, x, y - size * (0.2 * face + 0.26 * Math.abs(Math.sin(tilt))), 0, 1, () => {
      if (isTurned) g.scale(-1, 1);
      petal(g, 0, 0, tilt, size, face, Math.floor(q() * 3));
    });
  };
  /** A cut rose laid over an edge, its stem to the left, or to the right when `dir` is -1. */
  const cutRose = (g: Pen, x: number, s: number, dir: number) => {
    g.save();
    g.translate(x, 0);
    g.scale(s * dir, s);
    g.strokeStyle = tone(light ? 0.7 : 0.56, leaf);
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-34, -1.4);
    g.quadraticCurveTo(-18, -5, 0, -4);
    g.stroke();
    leaflet(g, -20, -3.4, -2.5, 9);
    leaflet(g, -13, -4, 0.5, 8);
    leaflet(g, -27, -2.4, -0.6, 7);
    rose(g, 2, -5, 7.4, 0.4);
    g.restore();
  };
  const garden = park(look, moving, flowers, perched);
  const { thinking, welcome, petalPanel, gardenSearch, gardenFacts, petalKey, partsThread, medalRose, besideLibrary, besideCalendar, valentinesDay, valentineDate } = tools(look, { flowers, perched, garden, lying, cutRose });
  const { onCards, trifle } = keepsakes(look, { flowers, perched, garden });
  /** A sealed letter standing behind the edge, `up` of it in sight. */
  const letter = (g: Pen, x: number, up: number) => {
    g.save();
    g.beginPath();
    g.rect(x - 30, -40, 70, 40);
    g.clip();
    g.translate(x, -24 * up);
    g.rotate(-0.05);
    g.fillStyle = light ? "#fffaf5" : tone(0.88, paper);
    g.strokeStyle = tone(0.4, [150, 110, 110]);
    g.lineWidth = 0.7;
    g.beginPath();
    g.roundRect(-23, 0, 46, 34, 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-22.6, 0.8);
    g.lineTo(0, 16.6);
    g.lineTo(22.6, 0.8);
    g.stroke();
    heart(g, 0, 14.6, 4.6);
    g.fillStyle = tone(0.9, wax);
    g.fill();
    g.restore();
  };
  /** A cut rose lies on some cards that have nothing standing `at` a place on them, and is no taller than the room between two cards. */
  const card = ({ box, index, roomOver, isClearOver }: Part, at: number | null): Drawing => {
    const isAtLeft = index % 4 === 2;
    const room = roomOver();
    const size = Math.min(1, room / ROSE.tall);
    const high = Math.min(room, ROSE.tall * size + ROSE.air);
    const hasRose = at === null && index % 4 > 1 && isClearOver({ x: isAtLeft ? 0 : box.w - ROSE.wide, y: -high, w: ROSE.wide, h: high });
    const count = box.w > 500 ? 9 : box.w > 300 ? 7 : 5;
    // Down to where the light of the jar ends.
    const area = edge(box, 32, 18);
    const letterAt = box.w * 0.6;
    // The letter stays in where it would come up behind what stands there.
    const isLetterClear = at === null || Math.abs(at - letterAt) > 52;
    const still = (g: Pen) => {
      gather(g, box, at, count, index, lying);
      if (hasRose) cutRose(g, isAtLeft ? 24 : box.w - 22, size, isAtLeft ? -1 : 1);
    };
    return {
      area,
      still,
      touched: {
        area,
        lasts: 0,
        draw: (g, away) => {
          if (own.letter && away > 0 && isLetterClear) letter(g, letterAt, away);
          still(g);
        },
      },
    };
  };

  /** The progress ring is a wreath of roses, with the reader's share still showing inside it. */
  const roseRing = ({ box }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const x = box.w / 2;
      const y = box.h / 2;
      const R = box.w / 2 - 1;
      const q = seeded(4);
      const at = (a: number, r: number): [number, number] => [x + Math.cos(a) * r, y + Math.sin(a) * r];
      g.strokeStyle = ground;
      g.lineWidth = 8;
      g.beginPath();
      g.arc(x, y, R - 2.4, 0, TAU);
      g.stroke();
      g.strokeStyle = tone(light ? 0.6 : 0.5, leaf);
      g.lineWidth = 1.3;
      for (const o of [0, 2.4]) {
        g.beginPath();
        for (let i = 0; i <= 80; i++) {
          const a = (i / 80) * TAU;
          g.lineTo(...at(a, R - 1 + Math.sin(a * 7 + o) * 1.5));
        }
        g.stroke();
      }
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU + q() * 0.1;
        leaflet(g, ...at(a, R - 1), a + Math.PI / 2 + (i % 2 ? 0.75 : -0.75), 5.4 + q() * 2);
      }
      for (const [a, size] of [
        [-2.1, 4.6],
        [-1.62, 5.8],
        [-1.1, 4.4],
        [0.5, 4],
        [2.3, 4.8],
        [2.72, 3.6],
      ])
        rose(g, ...at(a, R - 0.6), size, a);
      for (const a of [0, 1.3, 3.6]) bud(g, ...at(a, R - 0.4), 1.8, a + 1.2);
    },
  });

  /** A section's line is sewn: running stitches, and a heart outlined every so often. */
  const stitches = ({ box }: Part): Drawing => ({
    area: around(box, 8),
    still: (g) => {
      const y = box.h / 2;
      const hearts = Math.max(1, Math.round(box.w / 170));
      const span = box.w / hearts;
      g.strokeStyle = tone(light ? 0.62 : 0.6, petals.b);
      g.lineWidth = 1.3;
      for (let x = 0; x < box.w - 3; x += 9) {
        if (Math.abs(((x / span) % 1) - 0.5) * span < 11) continue;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 5, y);
        g.stroke();
      }
      g.save();
      g.setLineDash([2.2, 1.5]);
      g.lineWidth = 1.1;
      for (let i = 0; i < hearts; i++) {
        heart(g, span * (i + 0.5), y, 5);
        g.stroke();
      }
      g.restore();
    },
  });

  /** The reading tools' round button is a wax seal. */
  const seal = ({ box }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      const q = seeded(3);
      const DRIPS = 22;
      const rim = Array.from({ length: DRIPS }, (_, i): [number, number] => {
        const a = (i / DRIPS) * TAU;
        return [R + Math.cos(a) * (R + 3 + q() * 3.4), R + Math.sin(a) * (R + 3 + q() * 3.4)];
      });
      const halfway = (i: number): [number, number] => {
        const [a, b] = [rim[i % DRIPS], rim[(i + 1) % DRIPS]];
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      };
      g.beginPath();
      g.moveTo(...halfway(0));
      for (let i = 1; i <= DRIPS; i++) g.quadraticCurveTo(...rim[i % DRIPS], ...halfway(i));
      g.moveTo(R * 2 - 3, R);
      g.arc(R, R, R - 3, 0, TAU, true);
      g.fillStyle = tone(light ? 0.88 : 0.76, wax);
      g.fill("evenodd");
      g.strokeStyle = tone(light ? 0.62 : 0.95, wax);
      g.lineWidth = 1;
      g.beginPath();
      g.arc(R, R, R + 0.6, 3.3, 4.9);
      g.stroke();
      g.strokeStyle = g.fillStyle = tone(light ? 1 : 0.5, petals.d);
      g.beginPath();
      g.arc(R, R, R - 2.6, 0, TAU);
      g.stroke();
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        g.beginPath();
        g.arc(R + Math.cos(a) * (R + 0.2), R + Math.sin(a) * (R + 0.2), 0.75, 0, TAU);
        g.fill();
      }
    },
  });

  /** A paper lace edge round the avatar. */
  const lace = ({ box }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      const SCALLOPS = 16;
      const dot = (a: number, d: number, r: number) => {
        g.beginPath();
        g.arc(R + Math.cos(a) * d, R + Math.sin(a) * d, r, 0, TAU);
        g.fill();
      };
      g.save();
      g.beginPath();
      g.rect(-20, -20, box.w + 40, box.h + 40);
      g.arc(R, R, R + 0.3, 0, TAU);
      g.clip("evenodd");
      g.fillStyle = light ? "#fff" : tone(0.86, paper);
      g.strokeStyle = tone(light ? 0.7 : 0.5, petals.b);
      g.lineWidth = 0.6;
      g.beginPath();
      for (let i = 0; i < SCALLOPS; i++) {
        const a = (i / SCALLOPS) * TAU;
        const x = R + Math.cos(a) * (R + 3.4);
        const y = R + Math.sin(a) * (R + 3.4);
        g.moveTo(x + 3.6, y);
        g.arc(x, y, 3.6, 0, TAU);
      }
      g.stroke();
      g.fill();
      dot(0, 0, R + 3.4);
      g.fillStyle = light ? tone(0.7, petals.b) : tone(0.62, petals.d);
      for (let i = 0; i < SCALLOPS; i++) {
        dot((i / SCALLOPS) * TAU, R + 4.2, 1.1);
        dot(((i + 0.5) / SCALLOPS) * TAU, R + 2, 0.6);
      }
      g.restore();
    },
  });

  const parts: Parts = {
    card: (part) => withStanding(part, (at) => card(part, at), onCards),
    tile: (part) => {
      const { box, index } = part;
      return {
        area: { x: -4, y: -12, w: box.w + 8, h: box.h + 16 },
        still: (g) => {
          if (!light) rimLight(g, box, 1190 - part.sheetX, 110, 0.35, lamp);
          scatter(g, box, 5, index + 27, lying, { clearOf: trifleAt.tile(box, index) });
          trifleOn.tile(g, box, index, trifle);
        },
      };
    },
    button: ({ box, index }) => ({
      area: edge(box, 12, 4),
      still: (g) => {
        scatter(g, box, 1 + (index % 2), index + 40, lying, { clearOf: trifleAt.button(box, index) });
        trifleOn.button(g, box, index, trifle);
      },
    }),
    bar: (part) => onBar(part, [1, 3], lying, trifle),
    avatar: lace,
    rule: stitches,
    ring: roseRing,
    tools: seal,
    strip,
    shelf: (part) => withFallingBeside(part, garden.besideTitle(part), moving, falls),
    lost: garden.undelivered,
    empty: garden.undelivered,
    search: gardenSearch,
    lead: gardenFacts,
    key: petalKey,
    panel: petalPanel,
    welcome,
    thinking,
    date: valentineDate,
    parts: partsThread,
    medal: medalRose,
    heading: besideLibrary,
    calendar: besideCalendar,
    day: valentinesDay,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const low = isLow ? 0.78 : 1;
    /** The tops of the two clipped hedges, highest at the page's edges. */
    const rightTop = (x: number) =>
      -44 * low * Math.min(1, Math.max(0, (x - fromRight(1120)) / 60)) ** 0.6 * (0.86 + 0.14 * Math.sin((x - fromRight(0)) * 0.045));
    const leftTop = (x: number) => -30 * low * Math.min(1, Math.max(0, (108 - x) / 50)) ** 0.6 * (0.88 + 0.12 * Math.sin(x * 0.05));
    const hedge = (g: Pen, from: number, to: number, h: number, top: (x: number) => number, seed: number) => {
      const q = seeded(seed);
      g.save();
      g.beginPath();
      g.rect(0, -90, w, 91);
      g.clip();
      for (let i = 0; i < ((to - from) * h) / 11; i++) {
        const x = from + q() * (to - from);
        const y = -1 - q() ** 0.85 * (-top(x) - 2);
        leaflet(g, x, y, q() * TAU, 5 + q() * 3.4, 0.62 + q() * 0.5);
      }
      for (let i = 0; i < (to - from) / 8.5; i++) {
        const x = from + 8 + q() * (to - from - 12);
        const y = -5 - q() * Math.max(0, -top(x) - 7);
        if (i % 4 === 3) bud(g, x, y, 2.4, -1.4 + (q() - 0.5));
        else rose(g, x, y, 3.6 + q() * 3, q() * TAU);
      }
      g.restore();
    };
    return [
      {
        area: { x: 0, y: -60, w, h: 60 + Math.max(8, base) },
        still: (g) => {
          hedge(g, fromRight(1120), w + 6, 44, rightTop, 15);
          hedge(g, -8, 108, 30, leftTop, 23);
          scatter(g, { x: 0, y: 0, w: w - 340, h: 0, r: 0 }, 16, 96, lying, { pile: 0.2, run: 240 });
          at(g, fromRight(1086), 0, 0, 0.84, () => garden.letterBox(g));
          if (field) {
            scatter(g, field, 5, 97, lying, { clearOf: field.w - 26 });
            trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
          // Some of the timeline's bars are stems with a rose on top.
          bars.forEach((bar, i) => {
            const x = bar.x + bar.w / 2;
            if (bar.h < 9) return bud(g, x, bar.y + 0.6, 1.4, -1.57);
            if (i % 2) return bud(g, x, bar.y + 0.8, 2, -1.57);
            leaflet(g, bar.x + bar.w, bar.y + 4, -0.5, 5.4);
            leaflet(g, bar.x, bar.y + 5, Math.PI + 0.5, 5);
            rose(g, x, bar.y - 0.6, 4.2, i);
          });
        },
      },
      {
        area: { x: fromRight(1100), y: -132, w: 340, h: 134 },
        move: (g, t) => {
          const q = (t / 6) * TAU;
          for (const [at, size, facing, ink, turn] of [
            [1286, 1.15, 1, light ? [96, 128, 168] : [142, 172, 210], 0],
            [1318, 1.08, -1, light ? [190, 118, 96] : [214, 150, 124], 1.7],
          ] as [number, number, number, Rgb, number][])
            bird(g, fromRight(at), rightTop(fromRight(at)) - 0.4, size, facing, ink, q + turn);
          if (!moving) return;
          if (light) {
            const r = seeded(8);
            for (let i = 0; i < 4; i++) {
              const p = (r() + t / PERIOD) % 1;
              g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3);
              petal(g, fromRight(1400) - r() * 240 + Math.sin(p * 11 + i) * 9, (-110 + p * 90) * (isLow ? 0.52 : 1), p * 7 + i, 6, Math.cos(p * 17 + i));
            }
          } else {
            const s = seeded(6);
            for (let i = 0; i < 5; i++) {
              const p = (s() + t / PERIOD) % 1;
              g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 2.4);
              lantern(g, fromRight(1140) + s() * 270 + Math.sin(p * 5 + i) * 8, isLow ? -38 - p * 14 : -60 - p * 66, 0.5 + s() * 0.3);
            }
          }
          g.globalAlpha = 1;
        },
      },
    ];
  };

  const falling: Falling = { count: 8 * HOW_MANY[own.petals], seconds: PERIOD, half: 6, place: (g, x, y, q, i, p) => petal(g, x, y, p * 7 + i, 6 + q() * 2, Math.cos(p * 19 + i), i) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, falling);
  const falls = smaller(falling, 6, 0.65);

  return { period: PERIOD, day: "02-14", avatarMargin: "0 9px", scene, corner: CLEAR_CORNER, parts, footer, air, falls, ...alive };
};

export const valentine: Theme = { make, pages: valentinePages };
