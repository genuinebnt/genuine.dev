import { SCENE } from "../backdrop";
import { around, edge, type Air, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { firs, pineInk } from "../firs";
import { TAU, glow, seeded, smooth, type Box, type Pen, type Rand } from "../look";
import { rimLight } from "../rim";
import { snowInks, snowfall } from "../snow";
import { baubles } from "./baubles";
import { santaCap } from "./cap";
import { warmInk } from "./inks";
import { sleighRide } from "./sleigh";
import { train } from "./train";
import { valley } from "./valley";

const PERIOD = 12;
/** Snow, smoke and lights go round twice in one crossing of the train. */
const HALF = PERIOD / 2;
const BULBS = [
  [252, 206, 120],
  [252, 206, 120],
  [236, 120, 104],
  [140, 196, 236],
];
type Bulb = { x: number; y: number; i: number };

/** A snowed-in valley at the top of Home, and snow on everything that has an edge. */
export const christmas: MakeCostume = (look, moving) => {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const pine = pineInk(look);
  const warm = warmInk(look);
  const { bough, cone, fir } = firs(look);
  const { snowOn, snowOnCircle, snowOnText, white } = snowfall(look);
  const { ball, bells } = baubles(look);
  const cap = santaCap(look);
  const land = valley(look);
  const runTrain = train(look, land.track);
  const rideSleigh = sleighRide(look);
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
      move: (g, t) => {
        if (moving) rideSleigh(g, t, angle(t), "beyond");
        runTrain(g, t);
      },
    },
    {
      still: (g) => {
        land.near(g);
        boughs(g);
      },
    },
    {
      move: (g, t) => {
        const q = angle(t);
        if (moving) {
          rideSleigh(g, t, q, "near");
          land.chimneySmoke(g, t, q);
        }
        land.treeLights(g, q);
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
  const needles = (g: Pen, q: Rand, x: number, y: number, a: number, length: number, strength: number) => {
    for (const side of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const b = a + side * (0.45 + q() * 0.55);
        const l = length * (0.65 + q() * 0.6);
        g.strokeStyle = tone([0.42, 0.58, 0.76][Math.floor(q() * 3)] * strength, pine);
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
        g.stroke();
      }
  };
  const berry = (g: Pen, x: number, y: number, R = 1.5) => {
    g.fillStyle = light ? "#b8323c" : tone(0.8, [226, 86, 86]);
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.75)";
    g.beginPath();
    g.arc(x - R * 0.3, y - R * 0.35, R * 0.28, 0, TAU);
    g.fill();
  };
  const twinkle = (g: Pen, bulbs: Bulb[], q: number) => {
    for (const { x, y, i } of bulbs) {
      const lit = 0.55 + 0.45 * Math.sin(q * 2 + i * 1.7);
      const ink = BULBS[i % BULBS.length];
      if (!light) glow(g, x, y, 5.5, ink, 0.42 * lit);
      g.fillStyle = light ? `rgb(${ink.map((v) => Math.floor(v * 0.84))})` : `rgba(${ink},${0.7 + 0.3 * lit})`;
      g.beginPath();
      g.arc(x, y, 1.35, 0, TAU);
      g.fill();
      g.fillStyle = `rgba(255,255,255,${0.75 * lit})`;
      g.beginPath();
      g.arc(x - 0.3, y - 0.4, 0.5, 0, TAU);
      g.fill();
    }
  };

  const snowyCard = ({ box, index }: Part): Drawing => {
    const depth = box.h > 150 ? 6 : box.h > 70 ? 4.8 : 3.8;
    const ice = box.w > 500 ? 5 : box.w > 240 ? 3 : 1;
    return {
      area: edge(box, 9, 22),
      still: (g) => snowOn(g, box, depth, index + 2, { ice }),
      touched: {
        area: edge(box, 14, 104),
        lasts: 1.6,
        draw: (g, away, since) => {
          if (away < 0.97) snowOn(g, box, depth, index + 2, { keep: 1 - away, ice: away < 0.05 ? ice : 0 });
          slidingSnow(g, box.w, since / 1.5);
        },
      },
    };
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

  /** A garland in place of a section's line. */
  const garland = ({ box, index }: Part): Drawing => {
    const q = seeded(21 + index);
    const swags = Math.max(1, Math.round(box.w / 170));
    const hang = (x: number) => box.h / 2 + Math.sin((x / box.w) * Math.PI * swags) ** 2 * 3.2;
    const bulbs: Bulb[] = [];
    for (let x = 16; x < box.w - 8; x += 27) bulbs.push({ x, y: hang(x) + 0.6, i: Math.floor(x) });
    return {
      area: around(box, 9),
      still: (g) => {
        for (let x = 0; x < box.w; x += 1.5) needles(g, q, x, hang(x), (q() < 0.5 ? 0 : Math.PI) + (q() - 0.5) * 0.4, 4.6, 0.95);
        for (let x = 30; x < box.w - 8; x += 108) {
          berry(g, x, hang(x) + 0.4);
          berry(g, x + 2.8, hang(x) + 1.4, 1.3);
          berry(g, x + 1.2, hang(x) - 1.8, 1.3);
        }
      },
      move: (g, t) => twinkle(g, bulbs, angle(t)),
    };
  };

  /** A wreath in place of the progress ring. */
  const wreath = ({ box }: Part): Drawing => {
    const cx = box.w / 2;
    const cy = box.h / 2;
    const R = box.w / 2 - 2.2;
    const at = (a: number, by: number) => [cx + Math.cos(a) * (R + by), cy + Math.sin(a) * (R + by)] as const;
    const bulbs = Array.from({ length: 11 }, (_, i) => {
      const [x, y] = at((i / 11) * TAU + 0.2, 0.6);
      return { x, y, i };
    });
    return {
      area: around(box, 10),
      still: (g) => {
        const q = seeded(12);
        for (let i = 0; i < 150; i++) {
          const a = (i / 150) * TAU;
          const [x, y] = at(a, (q() - 0.5) * 3.4);
          needles(g, q, x, y, a + Math.PI / 2 + (q() - 0.5) * 0.5, 5, 1);
        }
        for (const a of [0.5, 2.3, 3.9, 5.3]) for (let i = 0; i < 3; i++) berry(g, ...at(a + i * 0.11, (i % 2) * 2.4), 1.4);
        snowOnCircle(g, cx, cy, R + 3.4, 2.6, 9);
      },
      move: (g, t) => twinkle(g, bulbs, angle(t)),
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

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return snowyCard(part);
      case "tile":
        // By night the big tree and the cabin's window warm the edge of the count tiles under them.
        return {
          area: { x: 0, y: -9, w: box.w, h: box.h + 9 },
          still: (g) => {
            if (!light) for (const [x, R, strength] of [[1068, 70, 0.5], [1190, 60, 0.55]]) rimLight(g, box, x - part.sheetX, R, strength, warm);
            snowOn(g, box, 4.8, index + 2, { ice: 1 });
          },
        };
      case "numeral":
        return light ? null : { area: around(box, 5), still: (g) => snowOnText(g, part.element, box.w, box.h) };
      case "button":
        return { area: edge(box, 6, 12), still: (g) => snowOn(g, box, 2.6, index + 40) };
      case "bar":
        // The reading bar is only a line: what is read has to show under the snow.
        return { area: edge(box, 6, 12), still: (g) => snowOn(g, box, box.h < 10 ? 1.8 : box.w > 200 ? 3 : 2.6, index + 60) };
      case "avatar":
        return { area: around(box, 16), still: (g) => wearCap(g, box, box.w / 34) };
      case "mark":
        return { area: around(box, 14), still: (g) => wearCap(g, box, 0.46, 3) };
      case "rule":
        return garland(part);
      case "ring":
        return wreath(part);
      case "tools":
        return glassBall(part);
    }
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const leftRow = [[24, 44], [52, 32], [84, 24]];
    const rightRow = [[1176, 30], [1204, 44], [1226, 34], [1262, 56], [1292, 40], [1330, 64], [1362, 46], [1396, 58], [1424, 38]].map(([x, h]) => [fromRight(x), h]);
    const lit = [...[[1204, 44], [1262, 56], [1330, 64], [1396, 58]].map(([x, h]) => [fromRight(x), h]), [24, 44]];
    return [
      {
        area: { x: 0, y: -72, w, h: 72 + Math.max(24, ground) },
        still: (g) => {
          const q = seeded(71);
          for (const [x, h] of [...rightRow, ...leftRow]) if (x > 0) fir(g, q, x, 1, h, light ? 0.62 : 0.36);
          snowOn(g, { x: 0, y: 0, w, h: 200, r: 0 }, 7, 91, { ice: 7 });
          if (field) snowOn(g, field, 3.6, 92, { ice: 2 });
          for (const bar of bars) snowCap(g, bar.x, bar.y, bar.w);
        },
      },
      {
        area: { x: 0, y: -150, w, h: 150 },
        move: (g, t) => {
          if (!light) for (const [x, h] of lit) firLights(g, x, h, angle(t));
          if (moving) footerSnow(g, w, t);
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
    for (let i = 0; i < (110 * w) / SCENE.sheet; i++) {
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

  // ── The air ──
  /** Snow far off over Home's valley: many, small, slow and faint. Drawn three strengths at a time, since there are hundreds. */
  const farSnow = (g: Pen, t: number, { w, h, clear }: Air) => {
    const r = seeded(47);
    const count = Math.min(1400, (w * h) / 950);
    const strengths = [0.26, 0.42, 0.6].map((alpha) => ({ alpha, path: new Path2D() }));
    for (let i = 0; i < count; i++) {
      const x = r() * w;
      const y0 = r() * h;
      const R = 0.4 + r() * 0.42;
      const p = (r() + t / PERIOD) % 1;
      const X = x + Math.sin(p * TAU + i) * 4;
      const y = y0 + (p - 0.5) * 84;
      if (clear(X, y) !== "scene") continue;
      const { path } = strengths[Math.min(2, Math.floor(Math.abs(Math.sin(p * Math.PI)) * 3.6))];
      path.moveTo(X + R, y);
      path.arc(X, y, R, 0, TAU);
    }
    g.fillStyle = flakeInk;
    for (const { alpha, path } of strengths) {
      g.globalAlpha = alpha;
      g.fill(path);
    }
  };
  /** A few close by: large, soft at the edge and quicker, swaying as they come down. */
  const nearSnow = (g: Pen, t: number, { w, h, clear }: Air) => {
    const r = seeded(59);
    const reach = Math.min(1, w / 1100);
    for (let i = 0; i < 56; i++) {
      const x = r() * w;
      const y0 = r() * h;
      const R = 1.3 + r() ** 1.8 * 1.7;
      const p = (r() + t / HALF) % 1;
      const X = x + Math.sin(p * TAU + i) * 13 * reach;
      const y = y0 + (p - 0.5) * (190 + R * 34) * reach;
      if (clear(X, y) !== "scene") continue;
      const shown = Math.min(1, Math.sin(p * Math.PI) * 1.6);
      g.fillStyle = flakeInk;
      for (const [size, alpha] of [[1.45, 0.2], [1, 0.62]]) {
        g.globalAlpha = alpha * shown;
        g.beginPath();
        g.arc(X, y, R * size, 0, TAU);
        g.fill();
      }
    }
  };
  /** Fine snow, a few of them real flakes; most of it falls in front of the valley, a little down the margins. */
  const air: Costume["air"] = (g, t, place) => {
    farSnow(g, t, place);
    const { w, h, clear } = place;
    const r = seeded(31);
    for (let i = 0; i < 430; i++) {
      const x = r() * w;
      const y0 = r() * h;
      const size = r() ** 2.2;
      const p = (r() + t / HALF) % 1;
      const y = y0 + (p - 0.5) * (70 + size * 120);
      const X = x + Math.sin(p * TAU + i) * 6;
      const big = r() < 0.05;
      const where = clear(X, y);
      if (!where || (where === "margin" && i > 200)) continue;
      const alpha = (0.25 + size * 0.6) * Math.min(1, Math.sin(p * Math.PI) * 1.8);
      g.globalAlpha = big ? Math.min(0.75, alpha + 0.2) : alpha;
      if (big) {
        g.strokeStyle = flakeInk;
        g.lineWidth = 0.45;
        flake(g, X, y, 2.6 + size * 2, p * 2);
      } else {
        g.fillStyle = flakeInk;
        g.beginPath();
        g.arc(X, y, 0.45 + size * 0.95, 0, TAU);
        g.fill();
      }
    }
    nearSnow(g, t, place);
    g.globalAlpha = 1;
  };
  const flake = (g: Pen, x: number, y: number, R: number, turn: number) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = turn + (i * TAU) / 6;
      const X = Math.cos(a);
      const Y = Math.sin(a);
      g.moveTo(x, y);
      g.lineTo(x + X * R, y + Y * R);
      for (const side of [-1, 1])
        for (const along of [0.5, 0.75]) {
          const b = a + side * 0.9;
          g.moveTo(x + X * R * along, y + Y * R * along);
          g.lineTo(x + X * R * along + Math.cos(b) * R * 0.26, y + Y * R * along + Math.sin(b) * R * 0.26);
        }
    }
    g.stroke();
  };

  return { period: PERIOD, avatarMargin: "0 9px 0 2px", scene, corner, dress, footer, air };
};
