import { ownOf } from "../../themeOptions";
import { HOW_HEAVY } from "../amount";
import { SCENE } from "../backdrop";
import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { firs } from "../firs";
import { TAU, seeded, smooth, type Box, type Pen } from "../look";
import { onFacts } from "../onTools";
import { at } from "../pen";
import { rimLight } from "../rim";
import { withFallingBeside } from "../scatter";
import { lightSnow, snowInPicture, snowInks, snowfall } from "../snow";
import { trifleOn, withStanding, type Trifle } from "../standing";
import { onStrip } from "../strip";
import { christmasAlive } from "./alive";
import { baubles } from "./baubles";
import { bookshopBeside } from "./bookshop";
import { logCabin } from "./cabin";
import { santaCap } from "./cap";
import { clearing } from "./clearing";
import { garlands, lightString } from "./garland";
import { holly } from "./holly";
import { warmInk } from "./inks";
import { keepsakes } from "./keepsakes";
import { christmasPages } from "./pages";
import { sleighRide } from "./sleigh";
import { snowInTheAir } from "./snowfall";
import { christmasStrip } from "./strip";
import { tools } from "./tools";
import { toyRailway } from "./toyRailway";
import { train } from "./train";
import { valley } from "./valley";
import { yard } from "./yard";

const PERIOD = 12;
/** Snow, smoke and lights go round twice in one crossing of the train. */
const HALF = PERIOD / 2;

/** A snowed-in valley at the top of Home, and snow on everything that has an edge. */
const make: MakeCostume = (look, moving) => {
  const alive = christmasAlive(look);
  const own = ownOf("christmas", look);
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const warm = warmInk(look);
  const { bough, cone, fir } = firs(look);
  const { layer, snowOn, snowOnCircle, snowOnText, white } = snowfall(look);
  const { ball, bells } = baubles(look);
  const cap = santaCap(look);
  const { lostInTheSnow, foxAsleep } = clearing(look, moving);
  const berries = holly(look);
  const { berry, finishWreath } = berries;
  const { needles, ...garland } = garlands(look, berries);
  const lights = lightString(look);
  const { onCards, trifle, barCap } = keepsakes(look);
  const lines = { toy_railway: toyRailway(look), fir_garland: garland.across };
  const beside = { fir_garland: garland.down, red_ribbon: berries.ribbonDown };
  const { cabin, smoke } = logCabin(look);
  const { besideLibrary, besideCalendar, christmasDay, letterBox, sledge } = yard(look);
  const { besideTitle: bookshop, snowman } = bookshopBeside(look);
  const { welcome, thinking, christmasDate } = tools(look);
  const strip = onStrip(christmasStrip(look));
  const land = valley(look);
  const runTrain = train(look, land.track);
  const rideSleigh = sleighRide(look, own.santa === "never" ? false : own.santa === "all_day" || look.hour.isEvening);
  const flakeInk = light ? tone(0.6, snowEdge) : tone(0.85, snow);
  const angle = (t: number) => (t / HALF) * TAU;

  // ── Home ──
  const near = light ? 1 : 0.92;
  let twigs: ReturnType<typeof bough> = [];
  const boughs = (g: Pen) => {
    const right = SCENE.sheet;
    bough(g, seeded(3), right + 10, 24, 3.02, 200, 0.55, 0.9, 0);
    twigs = bough(g, seeded(4), right + 12, -10, 2.84, 236, near, 1);
    bough(g, seeded(9), right + 12, 4, 2.32, 150, near, 0.95);
    cone(g, 1382, 66, 17, 0.2);
    cone(g, 1396, 62, 15, -0.25);
  };
  const twigNear = (x: number, y: number) => {
    const distance = (tip: { x: number; y: number }) => Math.hypot(tip.x - x, tip.y - y);
    return twigs.reduce((best, tip) => (distance(tip) < distance(best) ? tip : best));
  };
  const hangBaubles = (g: Pen, q: number) => {
    const red = light ? ["#c42c3a", "#991d2b", "#f0a0a2"] : ["#c9474f", "#8e2b35", "#f2a9a6"];
    const gold = light ? ["#dba436", "#b37e1f", "#fae3a8"] : ["#d8a94f", "#97702c", "#fae6b4"];
    const hang = (at: { x: number; y: number }, wire: number, R: number, inks: string[], lag: number) => {
      const { y, wood } = twigNear(at.x, at.y);
      ball(g, wood[0], wood[1], y + wire + R, R, inks, Math.sin(q + lag) * 0.04);
    };
    hang({ x: 1228, y: 88 }, 9, 8.5, gold, 1);
    hang({ x: 1322, y: 82 }, 11, 12, red, 0);
    const middle = twigNear(1273, 108).wood;
    bells(g, middle[0], middle[1], q + 2);
  };
  const scene: Costume["scene"] = [
    { still: land.far },
    {
      movesIn: { x: 740, y: 0, w: 510, h: 165 },
      move: (g, t) => {
        if (moving) rideSleigh(g, t, angle(t), "beyond");
        runTrain(g, t);
      },
    },
    {
      still: (g) => {
        land.near(g);
        boughs(g);
        land.lightTrees(g);
      },
    },
    {
      movesIn: { x: 700, y: 0, w: 740, h: 190 },
      move: (g, t) => {
        const q = angle(t);
        if (moving) {
          rideSleigh(g, t, q, "near");
          land.chimneySmoke(g, t, q);
        }
        land.twinkle(g, q);
        hangBaubles(g, q);
      },
    },
  ];
  const corner: Drawing = {
    area: { x: 0, y: 0, w: 150, h: 112 },
    still: (g) => {
      bough(g, seeded(6), -10, 20, 0.2, 88, 0.55, 0.8, 0);
      bough(g, seeded(7), -12, -12, 0.24, 134, near, 0.85);
      bough(g, seeded(2), -12, -4, 0.98, 100, near, 0.85);
      cone(g, 30, 26, 12, 0.15);
    },
  };

  // ── The parts of the page ──
  const iceOn = ({ w }: Box) => (w > 500 ? 5 : w > 240 ? 3 : 1);
  /** A trifle on top of the snow that `snowOn` lays on a box when it is told the same, `lift` higher where that snow comes down over its foot. */
  const onSnow = (box: Box, deep: number, seed: number, lift = 0): Trifle => {
    const { topY } = layer(box, deep, seed);
    return (g, x, i, { size } = {}) => trifle(g, x, i, { size, y: topY(x) - lift });
  };
  /** What opens over a page has snow on it too, which stays where it is. */
  const snowyPanel = ({ box, index }: Part): Drawing => ({ area: edge(box, 11, 22), still: (g) => {
    snowOn(g, box, 6, index + 5, { ice: iceOn(box) });
    const lay = onSnow(box, 6, index + 5);
    lay(g, box.w - box.r - 18, 0);
    lay(g, box.w - box.r - 31, 1);
  } });
  /** On ⌘K's top edge, in the snow: a few firs, and a fox asleep under them. */
  const snowySearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 26;
    return {
      area: { x: -8, y: -64, w: box.w + 16, h: 86 },
      still: (g) => {
        const q = seeded(19);
        for (const [x, h] of [[-104, 30], [-84, 46], [-62, 34], [-6, 38], [10, 26]]) fir(g, q, right + x, 1, h, light ? 0.62 : 0.4);
        snowOn(g, box, 7, 9, { ice: iceOn(box) });
        if (box.w > 420) foxAsleep(g, right - 34, -5, 0.86, 0);
      },
    };
  };
  /** Snow along the foot of the facts over ⌘K's rows. */
  const snowyGround = (g: Pen, x: number, w: number, floor: number) => {
    const top = (X: number) => floor - 7 - Math.sin((X - x) * 0.021) * 1.8 - Math.sin((X - x) * 0.007 + 1) * 1.6;
    g.fillStyle = light ? "#ffffff" : tone(0.86, snow);
    g.beginPath();
    g.moveTo(x, floor);
    for (let X = x; X <= x + w + 3; X += 3) g.lineTo(X, top(X));
    g.lineTo(x + w, floor);
    g.fill();
  };
  /** Firs close behind something: how far from it each stands, its height and how near it is, from 0 to 1. */
  const grove = (g: Pen, trees: number[][], seed: number) => {
    const q = seeded(seed);
    for (const [from, high, near] of trees) fir(g, q, from, 0, high, (light ? 0.7 : 0.5) * near);
  };
  /** The snowman of the Articles page reads in ⌘K too. */
  const snowyLead = (part: Part) =>
    onFacts(part, {
      ground: snowyGround,
      stands: [
        (g) => {
          grove(g, [[-24, 26, 0.6], [-15, 40, 0.8], [17, 47, 0.7], [27, 31, 0.9]], 7);
          at(g, 0, 0, 0, 0.92, () => snowman(g));
        },
        (g) => {
          grove(g, [[-27, 23, 0.6], [-17, 43, 0.9], [23, 34, 0.7]], 9);
          letterBox(g, 0, 0);
        },
        (g) => {
          grove(g, [[-22, 46, 0.9], [-10, 32, 0.7]], 11);
          sledge(g, 4, 0);
        },
      ],
    });
  const snowyKey = ({ box }: Part): Drawing => ({ area: around(box, 4), still: (g) => snowCap(g, 1.4, 0.4, box.w - 2.8) });
  const snowyCard = (part: Part): Drawing => {
    const { box, index, isEmpty } = part;
    const depth = box.h > 150 ? 6 : box.h > 70 ? 4.8 : 3.8;
    const ice = iceOn(box);
    const snowOnIt: Drawing = {
      area: edge(box, 9, 22),
      still: (g) => snowOn(g, box, depth, index + 2, { ice, isEmpty }),
      touched: {
        area: edge(box, 14, 104),
        lasts: 1.6,
        draw: (g, away, since) => {
          if (away < 0.97) snowOn(g, box, depth, index + 2, { keep: 1 - away, ice: away < 0.05 ? ice : 0, isEmpty });
          slidingSnow(g, box.w, since / 1.5);
        },
      },
    };
    return withStanding(part, () => snowOnIt, { ...onCards, trifle: onSnow(box, depth, index + 2, 1.6) });
  };
  /** The snow of a card a reader points at, on its way down. `p` runs from 0 to 1. */
  const slidingSnow = (g: Pen, w: number, p: number) => {
    if (p <= 0 || p >= 1) return;
    const r = seeded(77);
    for (let i = 0; i < Math.min(150, w / 3); i++) {
      const x = 14 + r() * (w - 28);
      const late = r() * 0.4;
      const fallen = Math.max(0, (p - late) / (1 - late));
      const drop = 30 + r() * 70;
      const X = x + (r() - 0.5) * 26 * fallen;
      const R = 0.5 + r() * 1.4;
      if (fallen === 0) continue;
      g.globalAlpha = (1 - fallen) * 0.9;
      g.fillStyle = light ? tone(0.42, snowEdge) : white;
      g.beginPath();
      g.arc(X, fallen * fallen * drop - Math.sin(fallen * 3) * 3, R, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A wreath in place of a progress ring, or round the medal of a finished post, where its berries come with the end of the post. */
  const wreath = ({ box, kind, fresh }: Part): Drawing => {
    const cx = box.w / 2;
    const cy = box.h / 2;
    const R = box.w / 2 - 2.2;
    const at = (a: number, by: number) => [cx + Math.cos(a) * (R + by), cy + Math.sin(a) * (R + by)] as const;
    return {
      area: around(box, 13),
      still: (g) => {
        const q = seeded(12);
        for (let i = 0; i < 150; i++) {
          const a = (i / 150) * TAU;
          const [x, y] = at(a, (q() - 0.5) * 3.4);
          needles(g, q, x, y, a + Math.PI / 2 + (q() - 0.5) * 0.5, 5, 1);
        }
        if (kind === "ring") for (const a of [0.5, 2.3, 3.9, 5.3]) for (let i = 0; i < 3; i++) berry(g, ...at(a + i * 0.11, (i % 2) * 2.4), 1.4);
        snowOnCircle(g, cx, cy, R + 3.4, 2.6, 9);
      },
      move: own.lights ? (g, t) => lights(g, Array.from({ length: 11 }, (_, i) => at((i / 11) * TAU + 0.2, 0.6)).map(([x, y]) => ({ x, y })), angle(t)) : undefined,
      arrives: kind === "medal" ? { lasts: 1.4, plays: fresh, draw: (g, p) => finishWreath(g, cx, cy, R, p) } : undefined,
    };
  };

  /** The reading tools' round button is a glass ball: a cap, a ring and a band of small stars. */
  const glassBall = ({ box }: Part): Drawing => ({
    area: { x: 0, y: -12, w: box.w, h: box.h + 12 },
    still: (g) => {
      const x = box.w / 2;
      const y = box.h / 2;
      const R = box.w / 2 - 6;
      g.strokeStyle = tone(0.8, warm);
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(x, -7, 2.6, 0, TAU);
      g.stroke();
      g.fillStyle = tone(light ? 0.8 : 0.75, warm);
      g.beginPath();
      g.roundRect(x - 6.5, -4.4, 13, 6, 1.6);
      g.fill();
      g.strokeStyle = "rgba(60,40,10,.4)";
      g.lineWidth = 0.6;
      g.beginPath();
      for (let i = -2; i < 3; i++) {
        g.moveTo(x + i * 2.5, -3.6);
        g.lineTo(x + i * 2.5, 1);
      }
      g.stroke();
      g.strokeStyle = "rgba(255,255,255,.35)";
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(x, y, R, 3.5, 4.4);
      g.stroke();
      g.strokeStyle = light ? "rgba(255,255,255,.8)" : "rgba(255,255,255,.3)";
      g.lineWidth = 0.8;
      for (let i = 0; i < 9; i++) {
        const a = 0.5 + i * 0.27;
        star(g, x + Math.cos(a) * R, y + Math.sin(a) * R, 1.8);
      }
    },
  });
  const star = (g: Pen, x: number, y: number, R: number) => {
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      g.moveTo(x - Math.cos(a) * R, y - Math.sin(a) * R);
      g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    }
    g.stroke();
  };

  const wearCap = (g: Pen, box: Box, size: number, above = 0) => {
    g.translate(box.w / 2, box.h / 2 - above);
    g.scale(size, size);
    cap(g);
  };

  const parts: Parts = {
    card: snowyCard,
    // By night the big tree and the cabin's window warm the edge of the count tiles under them.
    tile: (part) => {
      const { box, index } = part;
      return {
        area: { x: 0, y: -10, w: box.w, h: box.h + 10 },
        still: (g) => {
          if (!light) for (const [x, R, strength] of [[1068, 70, 0.5], [1190, 60, 0.55]]) rimLight(g, box, x - part.sheetX, R, strength, warm);
          snowOn(g, box, 4.8, index + 2, { ice: 1 });
          // Every other one: the same on all of them reads as a pattern.
          trifleOn.tile(g, box, index, onSnow(box, 4.8, index + 2));
        },
      };
    },
    numeral: (part) => {
      const { box } = part;
      return light ? null : { area: around(box, 5), still: (g) => snowOnText(g, part.element, box.w, box.h) };
    },
    button: ({ box, index }) => ({
      area: edge(box, 10, 12),
      still: (g) => {
        snowOn(g, box, 2.6, index + 40);
        trifleOn.button(g, box, index, onSnow(box, 2.6, index + 40));
      },
    }),
    // The reading bar is only a line: what is read has to show under the snow.
    bar: (part) => {
      const { box, index } = part;
      return {
        area: edge(box, 10, 12),
        still: (g) => {
          const deep = box.h < 10 ? 1.8 : box.w > 200 ? 3 : 2.6;
          snowOn(g, box, deep, index + 60);
          trifleOn.bar(g, part, onSnow(box, deep, index + 60));
        },
      };
    },
    avatar: ({ box }) => ({ area: around(box, 16), still: (g) => wearCap(g, box, box.w / 34) }),
    mark: ({ box }) => ({ area: around(box, 16), still: (g) => wearCap(g, box, 0.46, box.h / 2 - 1.5) }),
    rule: (part) => {
      const line = lines[own.line](part);
      if (!own.lights) return line;
      const bulbs = garland.bulbsAcross(part);
      return { ...line, move: (g, t) => lights(g, bulbs, angle(t)) };
    },
    ring: wreath,
    medal: wreath,
    parts: beside[own.side],
    heading: besideLibrary,
    calendar: besideCalendar,
    day: christmasDay,
    tools: glassBall,
    lost: lostInTheSnow,
    empty: lostInTheSnow,
    shelf: (part) => withFallingBeside(part, bookshop(part), moving, lightSnow(look, 26 * HOW_HEAVY[own.snow])),
    search: snowySearch,
    lead: snowyLead,
    key: snowyKey,
    panel: snowyPanel,
    welcome,
    thinking,
    date: christmasDate,
    strip,
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const tall = (h: number) => (isLow ? h * 0.8 : h);
    const leftRow = [[24, 44], [52, 32], [84, 24]].map(([x, h]) => [x, tall(h)]);
    const rightRow = [[1118, 28], [1140, 42], [1164, 34], [1282, 58], [1306, 44], [1334, 64], [1364, 46], [1396, 58], [1424, 38]].map(([x, h]) => [fromRight(x), tall(h)]);
    // Between the firs on the right stands a cabin, and what was brought for it is still outside.
    const home = fromRight(1256);
    const lit = [...[[1140, 42], [1282, 58], [1334, 64], [1396, 58]].map(([x, h]) => [fromRight(x), tall(h)]), [24, tall(44)]];
    return [
      {
        area: { x: 0, y: -72, w, h: 72 + Math.max(24, ground) },
        still: (g) => {
          const q = seeded(71);
          for (const [x, h] of [...rightRow, ...leftRow]) if (x > 0) fir(g, q, x, -3, h, light ? 0.62 : 0.36);
          at(g, home, -4, 0, 1, () => cabin(g));
          at(g, home - 48, -3.4, 0, 0.66, () => sledge(g, 0, 0));
          snowOn(g, { x: 0, y: 0, w, h: 200, r: 0 }, 7, 91, { ice: 7 });
          if (field) {
            snowOn(g, field, 3.6, 92, { ice: 2 });
            onSnow(field, 3.6, 92)(g, field.x + field.w - 26, 0);
          }
          for (const bar of bars) {
            // A day with several posts is tall enough to wear a cap.
            if (bar.h >= 14) barCap(g, bar.x + bar.w / 2, bar.y - 0.4, bar.w);
            else snowCap(g, bar.x, bar.y, bar.w);
          }
        },
      },
      {
        area: { x: 0, y: -150, w, h: 150 },
        move: (g, t) => {
          if (!light) for (const [x, h] of lit) firLights(g, x, h, angle(t));
          if (!moving) return;
          at(g, home, -4, 0, 1, () => smoke(g, t / HALF, isLow ? 14 : 34));
          footerSnow(g, w, t);
        },
      },
    ];
  };
  const snowCap = (g: Pen, x: number, y: number, w: number) => {
    g.fillStyle = light ? "#fff" : tone(0.86, snow);
    g.strokeStyle = light ? tone(0.42, snowEdge) : "transparent";
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x - 1.2, y + 1.6);
    g.bezierCurveTo(x - 1.4, y - 2.8, x + w + 1.4, y - 2.8, x + w + 1.2, y + 1.6);
    g.quadraticCurveTo(x + w * 0.5, y + 0.7, x - 1.2, y + 1.6);
    g.fill();
    g.stroke();
  };
  /** The lights of a small fir whose foot is at y 0. */
  const firLights = (g: Pen, x: number, h: number, q: number) => {
    for (let i = 0; i < h / 4; i++) {
      const u = 0.18 + (i / (h / 4)) * 0.76;
      const X = x + Math.sin(i * 2.4 + x) * h * 0.22 * u ** 0.84;
      const Y = u * h * 0.93 - h;
      const lit = 0.5 + 0.5 * Math.sin(q * 2 + i * 1.9 + x);
      g.fillStyle = `rgba(${warm},${0.1 + 0.1 * lit})`;
      g.beginPath();
      g.arc(X, Y, 2.6, 0, TAU);
      g.fill();
      g.fillStyle = `rgba(${warm},${0.6 + 0.4 * lit})`;
      g.beginPath();
      g.arc(X, Y, 0.85, 0, TAU);
      g.fill();
    }
  };
  const footerSnow = (g: Pen, w: number, t: number) => {
    const r = seeded(15);
    for (let i = 0; i < (110 * HOW_HEAVY[own.snow] * w) / SCENE.sheet; i++) {
      const size = r() ** 2;
      const p = (r() + t / HALF) % 1;
      const x = r() * w + Math.sin(p * TAU + i) * 5;
      const y = -150 + r() * 150 + (p - 0.5) * 60;
      if (y > -6) continue;
      g.globalAlpha = (0.25 + size * 0.6) * Math.min(1, Math.sin(p * Math.PI) * 1.8) * smooth((y + 150) / 30);
      g.fillStyle = flakeInk;
      g.beginPath();
      g.arc(x, y, 0.5 + size, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  const air = snowInTheAir(flakeInk, look.dpr, HOW_HEAVY[own.snow]);
  const falls = snowInPicture(look, HOW_HEAVY[own.snow]);

  return { period: PERIOD, day: "12-25", avatarMargin: "0 9px 0 2px", scene, corner, parts, footer, air, falls, ...alive };
};

export const christmas: Theme = { make, pages: christmasPages };
