import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { branches } from "../branches";
import { TAU, glow, haze, seeded, type Look, type Pen } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { bats } from "./bats";
import { halloweenInks } from "./inks";
import { pumpkins } from "./pumpkin";

/** The bats far off: x, y, size and the way they lean. */
const AWAY = [
  [1010, 42, 12, -0.16],
  [966, 66, 9, -0.1],
  [1000, 98, 7.4, 0.08],
  [930, 48, 6.4, -0.12],
  [916, 88, 5, 0.14],
  [884, 70, 4, 0.05],
];
/** And those that join them when there are to be many. */
const MORE = [
  [1040, 26, 8, 0.1],
  [978, 24, 6, -0.08],
  [950, 104, 6, 0.1],
  [1216, 60, 9, 0.14],
  [1246, 104, 6.6, -0.1],
  [1190, 32, 7, 0.06],
  [900, 112, 4.4, -0.06],
];

/** A great moon behind a bare bough, bats in front of it, a cottage with its lamps lit, and three pumpkins in the grass. */
export function moonrise(look: Look) {
  const { light, tone, ground, hour, isLit } = look;
  const { aside, stamp, sky } = backdrop(look);
  const { wash: evening } = twilight(look, 170);
  const { fallen, lamp: warm } = halloweenInks(look);
  const { limb, twigs, leaf } = branches(look);
  const { bat, flyer } = bats(look);
  const { pumpkin, face } = pumpkins(look);
  const flock = { none: [], some: AWAY, many: [...AWAY, ...MORE] }[ownOf("halloween", look).bats];
  const W = SCENE.sheet;
  const mx = 1110;
  const my = 112;
  const mr = 94;
  /** Where the carved pumpkin stands. */
  const px = 1296;

  const shed = light ? EVENING_LAMP : warm;
  /** Whether the big pumpkin has its candle lit: it is among the first. */
  const isSmiling = isLit(5);

  /** One flat disc, a little lighter to one side, with soft seas. */
  const moon = (g: Pen) => {
    const f = g.createLinearGradient(mx - mr, my - mr, mx + mr * 0.7, my + mr);
    const cream = light ? [255, 255, 255] : [238, 226, 196];
    f.addColorStop(0, light ? "#fff" : tone(0.6, cream));
    f.addColorStop(1, light ? tone(0.1, [150, 170, 200]) : tone(0.44, cream));
    g.fillStyle = f;
    g.beginPath();
    g.arc(mx, my, mr, 0, TAU);
    g.fill();
    g.globalCompositeOperation = "source-atop";
    const q = seeded(4),
      sea = light ? tone(0.3, [138, 160, 194]) : tone(0.36, [214, 200, 170]),
      hi = light ? tone(0.08, cream) : tone(0.7, cream);
    for (const [x, y, a, b, t] of [
      [-38, -34, 26, 20, 0.5],
      [-14, -50, 22, 12, -0.2],
      [20, -26, 24, 17, 0.5],
      [-54, 4, 14, 21, 0.2],
      [-26, 2, 17, 12, -0.3],
      [32, 18, 14, 10, 0.3],
      [2, -6, 12, 9, 0],
    ])
      for (let k = 0; k < 4; k++)
        haze(
          g,
          mx + x + (q() - 0.5) * 14,
          my + y + (q() - 0.5) * 12,
          4 + a * (0.5 + q() * 0.5),
          4 + b * (0.5 + q() * 0.5),
          t + q(),
          sea,
          0.5,
        );

    // craters: a shaded bowl with a lit far rim, many small and a few large

    for (let k = 0; k < 90; k++) {
      const a = q() * TAU,
        d = Math.sqrt(q()) * mr * 0.97,
        R = k < 9 ? 4 + q() * 4.5 : 0.7 + q() ** 2 * 3,
        X = mx + Math.cos(a) * d,
        Y = my + Math.sin(a) * d,
        sq = 1 - 0.45 * (d / mr) ** 2;
      g.save();
      g.translate(X, Y);
      g.rotate(a);
      g.scale(sq, 1);
      g.globalAlpha = 0.26;
      g.fillStyle = sea;
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.fill();
      g.rotate(-a);
      g.globalAlpha = 0.32;
      g.lineWidth = Math.max(0.35, R * 0.14);
      g.strokeStyle = hi;
      g.beginPath();
      g.arc(0, 0, R, 0.1, 1.9);
      g.stroke();
      g.strokeStyle = sea;
      g.beginPath();
      g.arc(0, 0, R, 3.3, 5);
      g.stroke();
      g.restore();
    }
    const e = g.createRadialGradient(mx - 18, my - 18, mr * 0.6, mx, my, mr);
    e.addColorStop(0, "rgba(0,0,0,0)");
    e.addColorStop(1, light ? "rgba(60,72,100,.09)" : "rgba(4,6,10,.12)");
    g.globalAlpha = 1;
    g.fillStyle = e;
    g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    // A moon that comes up while the sky is red has some of it.
    g.fillStyle = `rgba(${light ? [255, 206, 150] : [240, 150, 100]},${(light ? 0.5 : 0.22) * hour.warm})`;
    g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  };

  /** A cottage on a far hill: two gables, a chimney, tiles, a round window and a low fence. */
  const cottage = (g: Pen) => {
    const hx = 958,
      hy = 170,
      k = tone(light ? 0.12 : 0.13),
      k2 = tone(light ? 0.2 : 0.2),
      roof = tone(light ? 0.27 : 0.27);
    /** The glass of the window at x, y, which has its own turn. */
    const glass = (x: number, y: number) => {
      const on = isLit(x);
      if (on && light) glow(g, x, y, 8, EVENING_LAMP, 0.55);
      return on ? (light ? "#ffd670" : tone(0.92, [252, 204, 126])) : tone(light ? 0.3 : 0.1, [96, 122, 150]);
    };
    const f = g.createLinearGradient(0, hy - 8, 0, hy + 70);
    f.addColorStop(0, k);
    f.addColorStop(1, ground);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(800, hy + 70);
    g.bezierCurveTo(880, hy + 40, 910, hy + 2, hx, hy);
    g.bezierCurveTo(1010, hy + 2, 1060, hy + 30, 1120, hy + 70);
    g.fill();

    g.save();
    g.translate(hx, hy);
    g.fillStyle = k2;
    g.fillRect(-19, -17, 40, 19);
    g.beginPath();
    g.moveTo(-19, -17);
    g.lineTo(-10, -31);
    g.lineTo(-1, -17);
    g.fill();
    g.fillRect(9, -36, 5.4, 12);
    g.fillStyle = roof;
    g.fillRect(8.2, -37.4, 7, 2);
    g.beginPath();
    g.moveTo(-10, -33.4);
    g.lineTo(17, -31.6);
    g.quadraticCurveTo(21, -24, 25, -15.4);
    g.lineTo(1.6, -15.6);
    g.quadraticCurveTo(-4.6, -23, -10, -31);
    g.quadraticCurveTo(-15, -23, -21.4, -14.8);
    g.lineTo(-23.4, -16.4);
    g.quadraticCurveTo(-16, -25, -10, -33.4);
    g.fill();
    g.strokeStyle = k2;
    g.lineWidth = 0.45;
    g.beginPath();
    for (let q = 1; q < 5; q++) {
      const y = -32.6 + q * 3.4;
      g.moveTo(-10 + q * 2.6, y);
      g.lineTo(17.6 + q * 1.6, y + 0.6);
      for (let x = -5 + q * 2.6; x < 17 + q * 1.5; x += 3.4) {
        g.moveTo(x + (q % 2) * 1.6, y);
        g.lineTo(x + 0.7 + (q % 2) * 1.6, y + 3.3);
      }
    }
    g.stroke();
    const pane = (x: number, y: number, w: number, h: number) => {
      g.fillStyle = glass(x + w / 2, y + h / 2);
      g.beginPath();
      g.roundRect(x, y, w, h, 0.6);
      g.fill();
      g.strokeStyle = roof;
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x + w / 2, y);
      g.lineTo(x + w / 2, y + h);
      g.moveTo(x, y + h / 2);
      g.lineTo(x + w, y + h / 2);
      g.stroke();
    };
    pane(3.4, -11.4, 5.4, 5.6);
    pane(12.4, -11.4, 5.4, 5.6);
    g.fillStyle = glass(-10, -21.4);
    g.beginPath();
    g.arc(-10, -21.4, 2, 0, TAU);
    g.fill();
    g.fillStyle = roof;
    g.beginPath();
    g.moveTo(-13.6, 2);
    g.lineTo(-13.6, -7);
    g.quadraticCurveTo(-10, -11.6, -6.4, -7);
    g.lineTo(-6.4, 2);
    g.fill();
    g.fillStyle = glass(-10, -5.6);
    g.fillRect(-11.2, -6.6, 2.4, 2);
    g.strokeStyle = roof;
    g.lineWidth = 0.8;
    g.beginPath();
    for (let x = -58; x < 64; x += 4.6)
      if (x < -23 || x > 26) {
        const y = Math.abs(x) * 0.05 + (Math.abs(x) > 40 ? (Math.abs(x) - 40) * 0.16 : 0);
        g.moveTo(x, y + 2);
        g.lineTo(x, y - 4.6);
      }
    for (const [a, b, y0, y1] of [
      [-58, -40, 5.8, 2],
      [-40, -24, 2, 1.2],
      [27, 44, 1.3, 2.6],
      [44, 63, 2.6, 6.8],
    ])
      for (const d of [-3.2, -0.6]) {
        g.moveTo(a, y0 + d);
        g.lineTo(b, y1 + d);
      }
    g.globalAlpha = 0.8;
    g.stroke();
    g.restore();
    g.globalAlpha = 1;
  };

  /** One bough reaches in from the right, over the edge of the moon, with its last leaves still on. */
  const bough = (g: Pen) => {
    const r = seeded(23),
      nearWood = tone(0.3),
      farWood = tone(light ? 0.15 : 0.17);
    twigs(
      g,
      limb(
        g,
        [
          [W + 30, -30],
          [1392, 8],
          [1320, 22],
          [1244, 16],
          [1176, 30],
        ],
        9,
        1.4,
        farWood,
        r,
      ),
      r,
      farWood,
      13,
      56,
      2,
      0.2,
      2,
    );
    twigs(
      g,
      limb(
        g,
        [
          [W + 40, 232],
          [1420, 206],
          [1398, 160],
          [1410, 96],
          [1396, 30],
        ],
        10,
        1.6,
        farWood,
        r,
      ),
      r,
      farWood,
      17,
      58,
      2.2,
      0.3,
      2,
    );
    const S = limb(
      g,
      [
        [W + 40, 150],
        [1398, 122],
        [1340, 92],
        [1284, 72],
        [1226, 70],
        [1172, 56],
        [1124, 60],
      ],
      19,
      1.6,
      nearWood,
      r,
    );
    const tips = twigs(g, S, r, nearWood, 15, 70, 3.4, 0.12, 3);
    // autumn leaves still on the twigs
    const q = seeded(61);
    tips.forEach(([x, y, a]) => {
      for (let k = 0; k < (q() < 0.5 ? 2 : 1); k++)
        leaf(
          g,
          x + (q() - 0.5) * 7,
          y + (q() - 0.5) * 6,
          a + (q() - 0.5) * 1.6,
          5 + q() * 3.6,
          tone((light ? 0.6 : 0.56) + q() * 0.2, fallen[Math.floor(q() * 4)]),
        );
    });
  };

  /** The ground at the foot of the tree. It sinks towards the cottage's hill, under the moon. */
  const earth = (x: number) =>
    191 + 60 * (Math.max(0, 1150 - x) / 230) ** 2 - 20 * Math.min(1, Math.max(0, (x - 1150) / 110)) ** 1.6 * (1 - 0.25 * Math.sin((x - 1150) / 60)) + Math.sin(x * 0.05) * 0.8;
  /** Where that ground has sunk into the page's own colour. */
  const HILL_FROM = 900;
  const grass = (g: Pen, a: number, b: number, dy: number, k: number) => {
    const q = seeded(Math.floor(a));
    for (let x = a; x < b; x += 1.7 + q() * 2.6) {
      const y = earth(x) + dy + (q() - 0.5) * 2,
        h = (3 + q() * 6) * k * 1.5,
        l = (q() - 0.45) * 5;
      g.strokeStyle = tone((light ? 0.24 : 0.26) + q() * 0.16);
      g.lineWidth = 0.55;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + l * 0.2, y - h * 0.6, x + l, y - h);
      g.stroke();
    }
  };

  const far = (g: Pen) => {
    if (light) stamp(g, sky([168, 188, 216], 0.62));
    evening(g);
    {
      const h = g.createRadialGradient(mx, my, mr * 0.96, mx, my, mr * 1.5);
      const halo = [255, 255 - 30 * hour.warm, 255 - 75 * hour.warm];
      h.addColorStop(0, light ? `rgba(${halo},.55)` : "rgba(238,226,196,.1)");
      h.addColorStop(1, light ? `rgba(${halo},0)` : "rgba(238,226,196,0)");
      g.fillStyle = h;
      g.fillRect(mx - mr * 1.5, my - mr * 1.5, mr * 3, mr * 3);
    }
    stamp(g, aside(moon));
    cottage(g);
    bough(g);
    const f = g.createLinearGradient(0, 166, 0, 262);
    f.addColorStop(0, tone(light ? 0.17 : 0.17));
    f.addColorStop(0.35, tone(light ? 0.1 : 0.1));
    f.addColorStop(1, ground);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(HILL_FROM, 264);
    for (let x = HILL_FROM; x <= W + 6; x += 3) g.lineTo(x, earth(x));
    g.lineTo(W + 6, 264);
    g.fill();
    const crest = g.createLinearGradient(1080, 0, 1220, 0);
    crest.addColorStop(0, "transparent");
    crest.addColorStop(1, tone(0.34));
    g.strokeStyle = crest;
    g.lineWidth = 0.7;
    g.beginPath();
    for (let x = 1080; x <= W + 6; x += 3) g.lineTo(x, earth(x));
    g.stroke();
    grass(g, 1186, W, 0.6, 0.9);
    grass(g, 1200, W, 7, 0.7);
    const q = seeded(88);
    for (let i = 0; i < 16; i++) {
      const x = 1206 + q() * 226;
      leaf(g, x, earth(x) + 4 + q() * 8, q() * TAU, 4.4 + q() * 2.6, tone((light ? 0.56 : 0.52) + q() * 0.2, fallen[Math.floor(q() * 3)]));
    }
  };

  /** A thin band of mist across the moon. */
  const mist = (g: Pen, x: number, y: number, w: number, h: number, a: number) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    const k = light ? "rgba(246,247,249," : "rgba(6,8,13,";
    f.addColorStop(0, k + a + ")");
    f.addColorStop(0.6, k + a * 0.5 + ")");
    f.addColorStop(1, k + "0)");
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    g.fillStyle = f;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    g.restore();
  };

  /** What passes in front of the moon. */
  const passing = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    g.save();
    g.beginPath();
    g.arc(mx, my, mr + 0.5, 0, TAU);
    g.clip();
    mist(g, 1060 + Math.sin(q) * 16, 140, 150, 7, 0.16);
    mist(g, 1160 - Math.sin(q) * 14, 92, 130, 5, 0.12);
    mist(g, 1080 + Math.cos(q) * 12, 170, 190, 14, 0.14);
    g.restore();
    for (const [i, [x, y, s, a]] of flock.entries())
      bat(
        g,
        x + Math.sin(q + i * 1.3) * 12,
        y + Math.sin(q * 2 + i) * 4,
        s,
        Math.sin(q * (14 + i) + i * 2.1 + 0.9),
        a + Math.sin(q + i) * 0.07,
        tone(light ? 0.52 : 0.5),
      );
    if (flock.length) {
      flyer(g, 1077 + Math.sin(q) * 12, 104 + Math.sin(q * 2 + 0.6) * 5, 45, Math.sin(q * 10 + 0.5), -0.12 + Math.sin(q) * 0.06);
      flyer(g, 1158 + Math.sin(q + 2) * 13, 146 + Math.sin(q * 2 + 2) * 6, 24, Math.sin(q * 13 + 2.6), 0.16 + Math.sin(q + 1) * 0.06);
      flyer(g, 1084 + Math.sin(q + 4) * 11, 160 + Math.sin(q * 2 + 4) * 5, 16, Math.sin(q * 15 + 0.2), -0.2);
    }
    if (!moving) return;
    const u = (t / 6 + 0.15) % 1;
    g.globalAlpha = Math.min(1, Math.sin(u * Math.PI) * 2);
    leaf(g, 1238 + Math.sin(u * 9) * 16 + u * 20, 84 + u * 96, u * 7, 6.4, tone(0.68, [206, 136, 64]));
    g.globalAlpha = 1;
  };

  /** How bright the light in the pumpkin burns: it never quite holds still. */
  const flame = (q: number) => 1 - 0.06 * (1 + Math.sin(q * 9)) - 0.05 * (1 + Math.sin(q * 14 + 1));
  /** The candle's light on the grass. By day's look it holds still, and is drawn with the pumpkins. */
  const pools = (g: Pen, strength: number) => {
    for (const [x, y, R, flat, alpha] of [
      [px, 164, 72, 0.9, 0.13],
      [px - 4, 184, 60, 0.17, 0.42],
    ]) {
      g.save();
      g.translate(x, y);
      g.scale(1, flat);
      const pool = g.createRadialGradient(0, 0, 2, 0, 0, R);
      pool.addColorStop(0, `rgba(${shed},${alpha * strength})`);
      pool.addColorStop(1, `rgba(${shed},0)`);
      g.fillStyle = pool;
      g.fillRect(-R, -R, R * 2, R * 2);
      g.restore();
    }
  };
  const lightOnGround = (g: Pen, q: number) => {
    if (isSmiling && !light) pools(g, flame(q));
  };
  /** How high the cottage's hill is at x: the two curves it is drawn with, searched for the point above x. */
  const cottageHill = (x: number) => {
    const curve = x < 958 ? [[800, 240], [880, 210], [910, 172], [958, 170]] : [[958, 170], [1010, 172], [1060, 200], [1120, 240]];
    const at = (u: number, axis: 0 | 1) => {
      const v = 1 - u;
      const [a, b, c, d] = curve.map((point) => point[axis]);
      return v ** 3 * a + 3 * v * v * u * b + 3 * v * u * u * c + u ** 3 * d;
    };
    let [from, to] = [0, 1];
    for (let i = 0; i < 12; i++) {
      const middle = (from + to) / 2;
      if (at(middle, 0) < x) from = middle;
      else to = middle;
    }
    return at(from, 1);
  };
  /**
   * Small pumpkins in the grass and along the cottage's hill, in the order they are carved: one for each finished post. Where each stands,
   * how far below the top of its hill, and its size. None may cover another one's face.
   */
  const SMALL = [
    [1400, 24, 0.54],
    [999, 5, 0.34],
    [1373, 16, 0.5],
    [922, 4, 0.34],
    [1214, 6, 0.48],
    [1425, 20, 0.52],
    [1026, 5, 0.36],
    [899, 7, 0.36],
    [1386, 5, 0.42],
    [1232, 3, 0.42],
    [1013, 3, 0.3],
    [1430, 5, 0.42],
    [911, 3, 0.3],
    [1362, 3, 0.42],
    [1197, 3, 0.42],
    [884, 4, 0.32],
    [1408, 3, 0.42],
    [987, 2, 0.3],
  ];
  const small = SMALL.map(([x, below, size], place) => ({ x, place, size, base: (x < 1100 ? cottageHill(x) : earth(x)) + below }));
  const smallPumpkins = (g: Pen) => {
    for (const { x, base, size, place } of [...small].sort((a, b) => a.base - b.base)) {
      const carved = place < look.finished;
      const height = 13.4 + (place % 3) * 1.6;
      const on = carved && isLit(x);
      if (on) {
        g.save();
        g.translate(x, base);
        g.scale(1, 0.3);
        const pool = g.createRadialGradient(0, 0, 0, 0, 0, 34 * size);
        pool.addColorStop(0, `rgba(${shed},${light ? 0.6 : 0.4})`);
        pool.addColorStop(1, `rgba(${shed},0)`);
        g.fillStyle = pool;
        g.fillRect(-40, -40, 80, 80);
        g.restore();
      }
      pumpkin(g, x, base, size, { H: height, n: 3, seed: 20 + place, lean: ((place % 5) - 2) * 0.03 });
      if (carved) face(g, x, base - height * size, size, 1, on, place);
    }
  };
  const patch = (g: Pen) => {
    if (isSmiling && light) pools(g, 1);
    smallPumpkins(g);
    pumpkin(g, px + 41, earth(px + 41) + 5, 0.92, { H: 16.6, seed: 5, lean: 0.05 });
    pumpkin(g, px - 37, earth(px - 37) + 8, 0.7, { H: 12.6, n: 3, seed: 9, lean: -0.05 });
    pumpkin(g, px, earth(px) + 11, 1.62, { H: 14.6, seed: 3, leaf: 0.82 });
    grass(g, px - 58, px + 68, 9.6, 0.42);
  };
  const smiling = (g: Pen, q: number) => face(g, px, earth(px) + 11 - 14.6 * 1.62, 1.62, flame(q), isSmiling);

  return { far, passing, lightOnGround, patch, smiling };
}
