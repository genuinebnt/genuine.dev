import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { type MakeCostume, type Theme } from "../costume";
import { TAU, glow, haze, seeded, type Pen } from "../look";
import { twilight } from "../twilight";
import { banks, fadeScene, worldCostume } from "../world";
import { ninjaAlive } from "./alive";
import { ninjaPages } from "./pages";
import { ninjaThings } from "./things";
import { ninjaTools } from "./tools";

const PERIOD = 60;
/** The way up through the village has one lantern for each finished post. */
export const LANTERNS = 16;

/** Two of the village sit up in the bamboo; here are their eyes, and on which side of them is the stem they hold on to. */
const BAMBOO_WATCHERS = [[965, 116, -1], [1425, 146, 1]] as const;
/** On a thick morning it lies between the rocks too, and halfway up the bamboo. */
const HIGHER_MIST = [[960, 158, 90, 0.5], [1118, 168, 60, 0.55], [1010, 132, 70, 0.32], [1200, 152, 60, 0.3], [1392, 150, 60, 0.45], [1130, 128, 50, 0.3]] as const;

/** A village high in the mist whose people are hard to spot. Each finished post lights one more lantern on the way up. */
const make: MakeCostume = (look, moving) => {
  const alive = ninjaAlive(look);
  const { light, tone, finished, hour } = look;
  const own = ownOf("ninja", look);
  const mist = { clear: 0, normal: 1, thick: 1.7 }[own.mist];
  const things = ninjaThings(look);
  const { ink, pens, white, dark, skin, figure, upsideDown, star, stuckStar, kunai, lantern, cane, pine, house, gone, target, scroll, calm, tanuki, brush } = things;
  const { line, wash, form, draw, inside, disc, plate, at, lamp, label } = pens;
  const { aside, stamp, fadeLeft, stars } = backdrop(look);
  const { wash: evening } = twilight(look, 170);
  const lit = Math.min(LANTERNS, finished);

  // ── The village ──
  const CLIFF_A = "M1050 262L1050 200C1052 176 1046 160 1054 148C1058 138 1066 132 1080 131L1154 130C1166 131 1170 140 1168 152C1172 168 1166 180 1170 200L1170 262Z";
  const CLIFF_B = "M1212 262L1212 200C1214 170 1206 146 1214 122C1216 108 1226 101 1242 100L1344 98C1360 100 1366 110 1362 128C1368 150 1360 176 1366 200L1366 262Z";
  const CLIFF_C = "M1386 262L1386 200C1388 160 1380 120 1390 84C1394 72 1404 68 1420 67L1450 66L1450 200L1450 262Z";
  /** The way up: along the first cliff, over a bridge, along the second, over another. */
  const way: readonly (readonly [number, number])[] = [
    [1060, 119], [1077, 118], [1132, 117], [1152, 117], [1172, 116], [1182, 114], [1207, 108], [1222, 90], [1240, 87], [1303, 85], [1324, 85], [1348, 85], [1366, 82], [1380, 73], [1396, 55], [1414, 53],
  ];
  /** How far over the ground a lantern hangs. */
  const POST = 13;
  const cliff = (c: Pen, d: string, k: number, seed: number, box: readonly [number, number, number]) => {
    form(c, d, tone(k, ink.cliff), 0.6);
    inside(c, d, () => {
      const q = seeded(seed);
      const [x1, x2, top] = box;
      c.fillStyle = tone(k * 1.3, ink.cliff);
      for (let i = 0; i < 16; i++) {
        const [x, y, w, h] = [x1 + q() * (x2 - x1), top + 12 + q() * 80, 5 + q() * 14, 14 + q() * 26];
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + w, y + 4 + q() * 4);
        c.lineTo(x + w * 0.7, y + h);
        c.lineTo(x - 2, y + h * 0.8);
        c.fill();
      }
      for (let i = 0; i < 12; i++) draw(c, `M${(x1 + q() * (x2 - x1)).toFixed(0)} ${(top + 14 + q() * 66).toFixed(0)}l${(3 + q() * 6).toFixed(0)} ${(8 + q() * 12).toFixed(0)}l-3 7`, 0.45);
      c.strokeStyle = tone(light ? 0.6 : 0.52, ink.moss);
      c.lineWidth = 9;
      c.stroke(new Path2D(d));
      for (let x = x1; x < x2; x += 7) form(c, `M${x} ${top - 1}q3.5 ${6 + q() * 9} 7 0Z`, tone(light ? 0.6 : 0.52, ink.moss), 0);
    });
    draw(c, d, 0.6);
  };
  /** The two bridges, from cliff to cliff. */
  const BRIDGES = [{ x1: 1164, y1: 132, x2: 1218, y2: 104, sag: 9 }, { x1: 1358, y1: 100, x2: 1394, y2: 72, sag: 6 }] as const;
  const onBridge = ({ x1, y1, x2, y2, sag }: (typeof BRIDGES)[number], u: number) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + sag * 4 * u * (1 - u)] as const;
  const bridge = (c: Pen, over: (typeof BRIDGES)[number]) => {
    const { x1, y1, x2, y2 } = over;
    const n = Math.round((x2 - x1) / 4);
    for (let i = 0; i <= n; i++) {
      const [x, y] = onBridge(over, i / n);
      if (i % 2 === 0) draw(c, `M${x.toFixed(1)} ${y.toFixed(1)}l0 -8`, 0.4);
      if (i < n) plate(c, x + 0.4, y - 0.4, 3.2, 1.6, 0.3, wash(ink.wood, 0.8), 0.35);
    }
    for (const up of [0, 8]) {
      c.strokeStyle = line;
      c.lineWidth = 0.8;
      c.beginPath();
      for (let i = 0; i <= 20; i++) {
        const [x, y] = onBridge(over, i / 20);
        c.lineTo(x, y - up);
      }
      c.stroke();
    }
    for (const [x, y] of [[x1, y1], [x2, y2]]) plate(c, x - 1.2, y - 12, 2.4, 13, 0.4, wash(ink.wood, 0.9), 0.5);
  };
  /** Where a lantern's post stands: on the bridge, where it is over one. */
  const footAt = (x: number, y: number) => {
    const over = BRIDGES.find(({ x1, x2 }) => x > x1 && x < x2);
    return over ? onBridge(over, (x - over.x1) / (over.x2 - over.x1))[1] : y + POST;
  };
  const FALL = { x: 1376, top: 74 };
  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, 200);
        G.addColorStop(0, tone(light ? 0.4 : 0.24, ink.sky));
        G.addColorStop(0.5, tone(light ? 0.18 : 0.3, light ? ink.sky : ink.dusk));
        G.addColorStop(1, tone(light ? 0.4 : 0.34, ink.dusk));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 260);
        evening(c);
        if (!light) {
          stars(c, 90);
          glow(c, 1180, 48, 66, [236, 240, 255], 0.22);
          disc(c, 1180, 48, 25, tone(0.9, [240, 240, 236]), 0);
          for (const [dx, dy, r] of [[-8, -6, 5], [7, 3, 6.4], [-3, 10, 3.6]]) disc(c, 1180 + dx, 48 + dy, r, tone(0.8, [226, 226, 230]), 0);
        }
        if (light && hour.warm) {
          // The sun goes down between the peaks, large and red in the mist.
          const y = 72 + hour.down * 46;
          c.save();
          c.globalAlpha = hour.warm;
          glow(c, 1190, y, 96, hour.rising ? [255, 214, 176] : [255, 150, 96], 0.6);
          disc(c, 1190, y, 18, hour.rising ? "#fff3dc" : "#ffa27a", 0);
          c.restore();
        }
        // Far peaks, each behind its own mist.
        for (const [d, k, my] of [
          ["M880 160L930 92L958 118L1000 56L1034 100L1060 84L1110 146L1160 104L1210 140L1270 62L1312 104L1352 40L1400 96L1444 60L1444 210L880 210Z", 0.14, 132],
          ["M880 180L920 134L960 150L1000 110L1046 150L1100 120L1160 160L1230 116L1290 150L1360 104L1444 150L1444 210L880 210Z", 0.24, 158],
        ] as const) {
          form(c, d, tone(light ? k : k * 1.1, ink.cliff), 0);
          for (let x = 920; x < 1444; x += 110) haze(c, x + (k * 400) % 60, my, 84, 11, 0, tone(light ? 0.06 : 0.22, light ? ink.dusk : ink.cliff), 0.7 * mist);
        }
        // The waterfall comes over the edge of a cliff further back, between the last two.
        const behind = "M1326 262C1330 180 1326 110 1336 84C1340 74 1350 71 1362 71L1366 74L1388 74L1392 71L1420 70L1420 262Z";
        form(c, behind, tone(light ? 0.24 : 0.3, ink.cliff), 0.5);
        inside(c, behind, () => {
          c.strokeStyle = tone(light ? 0.46 : 0.42, ink.moss);
          c.lineWidth = 6;
          c.stroke(new Path2D(behind));
        });
        form(c, `M${FALL.x - 10} ${FALL.top + 6}Q${FALL.x - 10} ${FALL.top - 2} ${FALL.x - 4} ${FALL.top - 2}H${FALL.x + 12}L${FALL.x + 15} 262L${FALL.x - 13} 262Z`, tone(light ? 0.42 : 0.5, ink.water), 0.5);
        // Stones hold the brook at the brink.
        for (const [dx, r] of [[-12, 3.4], [-7, 2.2], [9, 2.4]]) disc(c, FALL.x + dx, FALL.top - 1, r, tone(light ? 0.4 : 0.46, ink.cliff), 0.45, r * 0.7);
        pine(c, 1066, 131, 0.94);
        pine(c, 1340, 99, 1.12);
        house(c, 1104, 131, 38, 2, ink.roof, 1);
        house(c, 1270, 100, 46, 3, ink.roof, 0);
        house(c, 1430, 68, 30, 2, ink.plum, 1);
        cliff(c, CLIFF_A, light ? 0.3 : 0.36, 3, [1050, 1170, 132]);
        cliff(c, CLIFF_B, light ? 0.34 : 0.4, 6, [1212, 1366, 101]);
        cliff(c, CLIFF_C, light ? 0.38 : 0.44, 9, [1386, 1450, 68]);
        for (const over of BRIDGES) bridge(c, over);
        // Steps down the face of the cliff, to the ledge the teahouse stands on.
        const steps = [[1238, 106], [1254, 124], [1224, 148], [1264, 177]] as const;
        for (const [i, [x1, y1]] of steps.slice(1).entries()) {
          const [x0, y0] = steps[i];
          const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 4.4);
          for (let k = 0; k <= n; k++) plate(c, x0 + ((x1 - x0) * k) / n - 3, y0 + ((y1 - y0) * k) / n, 6, 1.7, 0.3, tone(light ? 0.12 : 0.6, ink.cliff), 0.4);
        }
        cliff(c, "M1252 262C1254 230 1246 204 1251 190C1254 180 1262 178 1274 178L1346 177C1356 178 1360 184 1357 194C1361 214 1355 236 1358 262Z", light ? 0.4 : 0.46, 12, [1250, 1360, 179]);
        // The teahouse. What is on its curtain is a shell.
        at(c, 1300, 178, 1, () => {
          house(c, 0, 0, 54, 1, ink.red, 1);
          for (let i = 0; i < 4; i++) {
            plate(c, -18 + i * 9, -13, 8.4, 7.6, 0.3, wash(ink.cloth, 0.86), 0.45);
            label(c, "$ sh"[i] === " " ? "_" : "$ sh"[i], -13.8 + i * 9, -9, 5, white);
          }
          plate(c, 28, -5, 16, 1.8, 0.4, wash(ink.wood, 0.9), 0.45);
          draw(c, "M31-3.4L31 0M41-3.4L41 0", 0.8);
          form(c, "M33-5L33.4-8L37-8L37.4-5Z", white, 0.4);
        });
        // By day the two who watch from the bamboo can be seen, if one looks: they hold on behind it, in its own green.
        if (own.eyes && light) for (const [x, y, stem] of BAMBOO_WATCHERS)
          at(c, x, y + 10, 0.52, () => {
            c.scale(-stem, 1);
            figure(c, 0, 0, 1, ink.pine, "cling", 0.4);
          });
        for (const [x, h, lean] of [[944, 128, 16], [958, 150, 12], [972, 118, 20], [928, 142, -6], [990, 100, 14], [1002, 122, 10]]) cane(c, x, 184, h, lean);
        for (const [x, h, lean] of [[1420, 88, -9], [1434, 106, -13]]) cane(c, x, 204, h, lean);
        // Mist round the feet of everything.
        for (const [x, y, w, a] of [[1010, 180, 110, 0.8], [1190, 182, 70, 0.9], [1120, 190, 100, 0.8], [1378, 188, 60, 0.9], [1250, 194, 130, 0.7], ...(own.mist === "thick" ? HIGHER_MIST : [])]) haze(c, x, y, w, 13 * Math.max(1, mist), 0, light ? "rgb(255,255,255)" : tone(own.mist === "thick" ? 0.46 : 0.3, ink.dusk), Math.min(1, a * mist));
        way.forEach(([x, y], i) => {
          const foot = footAt(x + 4, y);
          const top = foot - POST;
          draw(c, `M${x + 4} ${foot}L${x + 4} ${top - 4}L${x - 0.4} ${top - 4}L${x - 0.4} ${top - 2}`, 0.9);
          lantern(c, x, top, 0.74, i < lit);
        });
        // Those who live here. Count them: there are eight.
        figure(c, 1194, 126, 0.62, ink.cloth, "stand", 0.6);
        figure(c, 1283, 55, 0.6, ink.cloth, "sit", 0.8);
        draw(c, "M1181 131L1181 136", 0.7);
        upsideDown(c, 1181, 136, 0.52, ink.plum);
        figure(c, 1092, 131, 0.56, ink.pine, "stand", 0.3);
        // By night there are only two eyes beside the stem.
        if (own.eyes && !light) for (const [x, y] of BAMBOO_WATCHERS) for (const dx of [-2, 2]) disc(c, x + dx, y, 1.1, "#fff", 0, 1.3);
        figure(c, 1337, 174.4, 0.7, ink.cloth, "sit", 0.4);
        fadeScene(c, fadeLeft, 164);
      }),
    );
  const move = (g: Pen, t: number) => {
    const turn = t / PERIOD;
    const q = turn * TAU;
    // The water falls.
    g.save();
    g.beginPath();
    g.moveTo(FALL.x - 8, FALL.top + 5);
    g.lineTo(FALL.x + 11, FALL.top + 5);
    g.lineTo(FALL.x + 7, 186);
    g.lineTo(FALL.x - 12, 186);
    g.clip();
    const r = seeded(4);
    for (let i = 0; i < 26; i++) {
      const [dx, v, long] = [-10 + r() * 22, r(), 8 + r() * 18];
      const y = FALL.top + ((v + turn * 18) % 1) * 130 - 14;
      draw(g, `M${(FALL.x + dx).toFixed(1)} ${y.toFixed(1)}l0 ${long.toFixed(1)}`, 0.9, light ? "rgba(255,255,255,.85)" : "rgba(220,236,255,.5)");
    }
    g.restore();
    for (let i = 0; i < 3; i++) haze(g, FALL.x + 2 + (i - 1) * 9 + Math.sin(q * 6 + i) * 3, 178, 13, 6, 0, light ? "rgb(255,255,255)" : tone(0.5, ink.water), 0.5);
    // Somebody on a kite, over the gap between the cliffs.
    const u = moving ? turn : 0.3;
    at(g, 1165 + Math.sin(u * TAU) * 60, 34 + Math.sin(u * TAU * 2) * 8, 0.66, () => {
      form(g, "M0-16L15-3L0 14L-15-3Z", wash(ink.red, 0.72), 0.7);
      draw(g, "M0-16L0 14M-15-3L15-3", 0.6);
      draw(g, "M0 14C4 20-3 24 1 32", 0.8, wash(ink.red, 1));
      figure(g, 0, 11, 0.8, ink.cloth, "stand", Math.sin(q * 12));
    }, Math.cos(u * TAU) * 0.14);
    if (!moving || !own.runner) return;
    // And somebody who crosses the roofs in three hops, twice a minute.
    const v = (turn * 2) % 1;
    if (v < 0.07) {
      const w = v / 0.07;
      const stops: [number, number][] = [[1252, 63], [1326, 58], [1400, 48], [1446, 34]];
      const i = Math.min(2, Math.floor(w * 3));
      const k = w * 3 - i;
      const [a, b] = [stops[i], stops[i + 1]];
      figure(g, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * 16, 0.58, ink.cloth, "leap", -1.4);
    }
  };

  /** Stalks of grass, highest in their middle and gone after `half` to each side. */
  const stalks = (g: Pen, half: number, seed: number) => {
    const q = seeded(seed);
    for (let x = -half; x < half; x += 2 + q() * 2) {
      const h = 2.2 + 4.4 * (1 - (x / half) ** 2) * (0.6 + q() * 0.4);
      draw(g, `M${x.toFixed(1)} 0q0-${(h * 0.6).toFixed(1)} ${((q() - 0.5) * 4).toFixed(1)} -${h.toFixed(1)}`, 1.2, tone(light ? 0.72 : 0.86, q() < 0.6 ? ink.bamboo : ink.pine));
    }
  };
  /** What lies along an edge, by turns: what somebody nobody saw left behind. */
  const lying: ((g: Pen) => void)[] = [
    (g) => kunai(g, 0),
    (g) => (at(g, -7, 0, 1, () => stalks(g, 15, 15)), stuckStar(g, 14, 4.4)),
    (g) => {
      // A headband: its plate in front, and the two ends that are tied behind.
      form(g, "M7-4.6L20-6.4L18.4-4.4L21-3.2L8-2.4Z", wash(ink.red, 0.8), 0.5);
      form(g, "M7-3.4L21-1.8L19.2-.8L20.4 .4L7 0Z", wash(ink.red, 0.95), 0.5);
      plate(g, -14, -5.2, 22, 5.2, 1, wash(ink.red, 0.95), 0.5);
      plate(g, -10.4, -6.2, 14.8, 6.4, 0.9, tone(light ? 0.3 : 0.84, ink.line), 0.6);
      for (const dx of [-8.8, 2.8]) disc(g, dx, -3, 0.7, dark, 0);
      form(g, "M-6.2-1.4C-6-4.8-1.6-5.6 0-4.8C0-2.4-3-.8-6.2-1.4Z", dark, 0);
    },
    (g) => {
      // Stones that somebody had the time to put on each other.
      stalks(g, 12, 8);
      for (const [dx, dy, rx, ry] of [[0, -1.3, 6.4, 1.5], [-0.6, -3.7, 4.2, 1.2], [0.4, -5.6, 2.4, 0.9]]) disc(g, dx, dy, rx, tone(light ? 0.4 : 0.9, ink.cliff), 0.5, ry);
    },
  ];

  return worldCostume(look, {
    ...alive,
    period: PERIOD,
    beyond: ninjaTools(look, things),
    avatarMargin: "0 16px 0 8px",
    scene: { still, movesIn: { x: 1080, y: 0, w: 360, h: 196 }, move },
    cards: {
      half: 20, tall: 36, things: [gone, target, tanuki, scroll, calm],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
    },
    tile: (g, box, i) => {
      // Somebody left a scroll on one of them, and a star in another.
      const x = box.w - box.r - 10;
      if (i % 4) stuckStar(g, x, 6);
      else at(g, x, 0.4, 0.62, () => scroll(g, 0, 0, 0));
    },
    button: (g, x) => star(g, x + 3, -1.4, 3.8, 0.5),
    bar: (g, x, big, i) => {
      const s = big ? 1 : 0.86;
      if (i % 2) at(g, x, 0.4, s * 0.66, () => scroll(g, 0, 0, 0));
      else stuckStar(g, x, 6.4 * s);
    },
    avatar: (g) => {
      // A hood tied at the side.
      form(g, "M16-4C23-7 26-2 31-5L30-1C26 2 23-1 17 1Z", wash(ink.red, 0.9), 0.55);
      form(g, "M16-2C22 0 24 5 28 6L25 8.6C21 7 19 3 15.6 1.6Z", wash(ink.red, 0.8), 0.55);
      g.beginPath();
      g.arc(0, 0, 21, Math.PI * 0.94, Math.PI * 2.06);
      g.arc(0, 0, 17, Math.PI * 2.06, Math.PI * 0.94, true);
      g.closePath();
      g.fillStyle = wash(ink.cloth, 0.9);
      g.fill();
      g.strokeStyle = line;
      g.lineWidth = 0.65;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 21.4, Math.PI * 1.1, Math.PI * 1.98);
      g.arc(0, 2.4, 18.6, Math.PI * 1.98, Math.PI * 1.1, true);
      g.closePath();
      g.fillStyle = wash(ink.red, 0.9);
      g.fill();
      g.stroke();
      disc(g, 18, -1.6, 2.2, wash(ink.red, 1), 0.5);
    },
    rule: (g, w, q, i) => {
      // A brook, and the stones by which nobody was seen to cross it.
      const post = w * (0.56 + q() * 0.26);
      for (let x = 4; x < w - 16; x += 13 + q() * 16) draw(g, `M${x.toFixed(1)} ${(1.4 + q() * 2.4).toFixed(1)}q4-1.2 ${(8 + q() * 5).toFixed(1)} 0`, 0.7, tone(light ? 0.62 : 0.56, ink.water));
      for (let x = 10, k = 0; x < w - 8; x += 13 + q() * 13, k++) {
        const [half, y] = [2.8 + q() * 3.6, q() * 2.6 - 0.8];
        form(g, `M${x - half} ${y}C${x - half} ${y - 2.6} ${x + half} ${y - 2.8} ${x + half} ${y}C${x + half} ${y + 2} ${x - half} ${y + 2} ${x - half} ${y}Z`, tone(light ? 0.3 : 0.44, ink.cliff), 0.5);
        if (k % 3 === 1) draw(g, `M${x - half + 1} ${y - 1.3}q2-1.2 ${half} -.6`, 1.1, tone(0.6, ink.moss));
      }
      if (w > 200) at(g, post, 0, 1, () => {
        plate(g, -0.6, -4, 1.2, 5.6, 0.2, wash(ink.gold, 0.6), 0.4);
        plate(g, -6.4, -10.6, 12.8, 6.8, 0.6, white, 0.5);
        label(g, ["sudo", "ssh", "sh"][i % 3], 0, -7.2, 4.2, dark);
      });
    },
    ring: (g, R, share) => {
      // One stroke of a brush, and it goes as far round as has been read.
      const path = (u: number) => {
        const a = u * TAU - Math.PI / 2 + 0.1;
        return [Math.cos(a) * (R - 2 + Math.sin(u * 9) * 0.5), Math.sin(a) * (R - 2)] as const;
      };
      g.strokeStyle = tone(light ? 0.18 : 0.26, ink.cliff);
      g.lineWidth = 5;
      g.beginPath();
      g.arc(0, 0, R - 2, 0, TAU);
      g.stroke();
      if (share > 0.01) {
        brush(g, path, R > 24 ? 11 : 7, light ? tone(0.8, ink.cloth) : tone(0.72, ink.dusk), 0, Math.min(0.97, share));
        const [x, y] = path(Math.min(0.97, share));
        disc(g, x + 3, y + 4, 0.9, light ? tone(0.8, ink.cloth) : tone(0.72, ink.dusk), 0);
      }
      at(g, R * 0.74, R * 0.74, 1, () => (plate(g, -3.4, -3.4, 6.8, 6.8, 0.8, wash(ink.red, 0.9), 0), draw(g, "M-1.8-1.6L1.8-1.6M0-1.6L0 2M-1.8 2L1.8 2", 0.8, white)));
    },
    tools: (g, R) => {
      // The button is the hole of a throwing star.
      const p = R + 12;
      const m = R + 0.6;
      let d = "";
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU - Math.PI / 2;
        d += `${i ? "L" : "M"}${(Math.cos(a) * p).toFixed(1)} ${(Math.sin(a) * p).toFixed(1)}Q${(Math.cos(a + 0.36) * m).toFixed(1)} ${(Math.sin(a + 0.36) * m).toFixed(1)} ${(Math.cos(a + TAU / 8) * m * 1.05).toFixed(1)} ${(Math.sin(a + TAU / 8) * m * 1.05).toFixed(1)}Q${(Math.cos(a + 1.2) * m).toFixed(1)} ${(Math.sin(a + 1.2) * m).toFixed(1)} ${(Math.cos(a + TAU / 4) * p).toFixed(1)} ${(Math.sin(a + TAU / 4) * p).toFixed(1)}`;
      }
      g.save();
      g.beginPath();
      g.rect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28);
      g.arc(0, 0, R, 0, TAU, true);
      g.clip();
      form(g, `${d}Z`, tone(light ? 0.42 : 0.5, ink.cliff), 0.8);
      g.restore();
      for (let i = 0; i < 4; i++) at(g, 0, 0, 1, () => draw(g, `M0 ${-p + 2}L0 ${-R - 1}`, 0.5), (i / 4) * TAU);
    },
    footer: (g, { w, right, field }) => {
      const hill = banks([right(1386), 110, 12], [40, 90, 9]);
      const foot = (x: number) => hill(x) + 1.4;
      house(g, right(1296), foot(right(1296)), 60, 2, ink.roof, 1);
      house(g, right(1390), foot(right(1390)), 48, 3, ink.plum, 0);
      g.fillStyle = tone(light ? 0.4 : 0.38, ink.moss);
      for (const [from, to] of [[-2, 270], [right(1000), w + 4]]) {
        g.beginPath();
        g.moveTo(from, 1);
        for (let x = from; x <= to; x += 4) g.lineTo(x, Math.min(1, hill(x) + 1));
        g.lineTo(to, 1);
        g.fill();
      }
      for (const [x, h, lean] of [[10, 106, 6], [22, 88, 10], [36, 114, 8], [50, 78, 14], [64, 60, 12]]) cane(g, x, foot(x), h, lean);
      calm(g, 104, 0, 0);
      at(g, 150, foot(150), 1, () => {
        // A lantern of stone.
        plate(g, -8, -3, 16, 3.4, 0.6, tone(light ? 0.4 : 0.44, ink.cliff), 0.55);
        plate(g, -2.6, -16, 5.2, 13, 0.4, tone(light ? 0.34 : 0.4, ink.cliff), 0.55);
        plate(g, -6, -19, 12, 3, 0.6, tone(light ? 0.4 : 0.44, ink.cliff), 0.55);
        plate(g, -5, -27, 10, 8, 0.4, tone(light ? 0.34 : 0.4, ink.cliff), 0.55);
        lamp(g, 0, -23, 2.6, ink.lamp, 1, 20);
        form(g, "M-10-26C-5-28-3-31 0-34C3-31 5-28 10-26Z", tone(light ? 0.44 : 0.48, ink.cliff), 0.6);
      });
      target(g, 200, 0, 0);
      pine(g, right(1218), foot(right(1218)), 1.7);
      pine(g, right(1432), foot(right(1432)), 1.9);
      figure(g, right(1238), foot(right(1238)), 1, ink.cloth, "stand", 0.6);
      // A row of lanterns, and somebody asleep on the ridge of the roof.
      const [a, b] = [right(1226), right(1340)];
      g.strokeStyle = line;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(a, -56);
      g.quadraticCurveTo((a + b) / 2, -44, b, -62);
      g.stroke();
      for (let i = 1; i < 6; i++) {
        const u = i / 6;
        lantern(g, a + (b - a) * u, -56 * (1 - u) ** 2 - 88 * u * (1 - u) - 62 * u * u + 2.4, 0.86, true);
      }
      at(g, right(1296), foot(right(1296)) - 42, 0.7, () => {
        form(g, "M-13 0C-13-6 6-7 10-3L10 0Z", wash(ink.cloth, 0.86), 0.6);
        disc(g, -15, -3.6, 4.6, wash(ink.cloth, 0.86), 0.6);
        plate(g, -19, -5, 6, 2.4, 1.2, skin, 0.35);
        draw(g, "M-17.6-3.8l1.8 0", 0.6);
        label(g, "sleep(8h)", -8, -13, 4.6);
      });
      scroll(g, right(1168), 0.2, 0);
      if (field) at(g, field.x + field.w - 24, field.y + 0.6, 1, () => {
        for (const [dx, h] of [[-7, 13], [-2, 17], [4, 12]]) cane(g, dx, 0, h, dx * 0.4);
        star(g, 13, -2, 3.6, 0.5);
      });
    },
    bars: (g, bar) => {
      // A tall day has a small roof.
      const x = bar.x + bar.w / 2;
      const r = bar.w / 2 + 3.6;
      form(g, `M${x - r} ${bar.y + 0.8}C${x - r * 0.5} ${bar.y} ${x - r * 0.4} ${bar.y - 3} ${x - r * 0.3} ${bar.y - 5.4}L${x + r * 0.3} ${bar.y - 5.4}C${x + r * 0.4} ${bar.y - 3} ${x + r * 0.5} ${bar.y} ${x + r} ${bar.y + 0.8}L${x + r - 0.8} ${bar.y - 1.6}Q${x} ${bar.y + 3} ${x - r + 0.8} ${bar.y - 1.6}Z`, tone(light ? 0.7 : 0.6, ink.roof), 0.5);
      plate(g, x - r * 0.36, bar.y - 6.6, r * 0.72, 1.6, 0.4, tone(light ? 0.84 : 0.7, ink.roof), 0.4);
    },
    air: {
      count: 14, rounds: 1, waves: 4, rises: false,
      one: (i, size) => {
        const s = 0.7 + size * 0.4;
        const colour = tone(light ? 0.46 : 0.42, i % 3 ? ink.bamboo : ink.gold);
        return { half: 7.4 * s, sway: 8, draw: (g, turn) => at(g, 0, 0, s, () => form(g, "M-6 0C-2-2.4 3-2 7 0C3 1.4-2 1.4-6 0Z", colour, 0.3), Math.sin(turn * TAU * 5 + i * 2) * 1.2) };
      },
    },
  });
};

export const ninja: Theme = { make, pages: ninjaPages };
