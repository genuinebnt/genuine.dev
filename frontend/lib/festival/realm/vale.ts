import { SCENE, backdrop } from "../backdrop";
import { fadeScene } from "../world";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { phase } from "../moon";
import type { folk } from "./folk";
import { kit as brushes } from "../kit";
import type { Creatures } from "./creatures";
import type { Runes } from "./runes";
import { SPELL, spell } from "./spell";

/** The line everything stands on. */
const FLOOR = 170;

/** The wild country where the peoples live, each in their own way: elves up in the trees, halflings under the turf, dwarves among crystals, orcs in tents on the open grass. */
export function vale(look: Look, kit: Runes, people: ReturnType<typeof folk>, beasts: Creatures) {
  const { light, tone, ground } = look;
  const { ink, line, wash, paint, stroke, shape, rune, spark } = kit;
  const { aside, stamp, fadeLeft, stars, cloud } = backdrop(look);
  const pens = brushes(look, ink.line);
  const magic = spell(look, kit);
  const lamp = (g: Pen, x: number, y: number, r: number, R = 7) => {
    if (!light) glow(g, x, y, R, ink.lamp, 0.55);
    g.fillStyle = light ? "#fff3cf" : `rgb(${ink.lamp})`;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  const pane = light ? "#fff6da" : `rgb(${ink.lamp})`;

  // ── Far away ──
  /** One range: `tops` are [x, height above the floor]. Each peak has a side in shade and snow that follows it. */
  const range = (g: Pen, tops: [number, number][], face: number, snow: number) => {
    for (const [i, [x, h]] of tops.entries()) {
      const q = seeded(i * 19 + Math.round(face * 100));
      const y = FLOOR - h;
      const [wl, wr] = [h * (0.72 + q() * 0.24), h * (0.76 + q() * 0.3)];
      const ridge: [number, number][] = [[x, y], [x + 3 + q() * 3, y + h * 0.18], [x - 2 + q() * 3, y + h * 0.36], [x + 5 + q() * 4, y + h * 0.62], [x + 2, FLOOR]];
      g.fillStyle = tone(face, ink.rock);
      g.beginPath();
      g.moveTo(x - wl, FLOOR);
      g.lineTo(x - wl * 0.52, y + h * 0.5);
      g.lineTo(x - wl * 0.36, y + h * 0.4);
      g.lineTo(x, y);
      g.lineTo(x + wr * 0.4, y + h * 0.38);
      g.lineTo(x + wr * 0.52, y + h * 0.56);
      g.lineTo(x + wr, FLOOR);
      g.fill();
      g.fillStyle = tone(face * (light ? 1.42 : 0.66), ink.rock);
      g.beginPath();
      ridge.forEach((p) => g.lineTo(...p));
      g.lineTo(x + wr, FLOOR);
      g.lineTo(x + wr * 0.52, y + h * 0.56);
      g.lineTo(x + wr * 0.4, y + h * 0.38);
      g.fill();
      if (!snow) continue;
      const cap = h * snow;
      g.fillStyle = light ? "rgba(255,255,255,.92)" : tone(face * 2.5, [200, 214, 244]);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + cap * 0.92, y + cap * 0.9);
      g.lineTo(x + cap * 0.6, y + cap * 0.78);
      g.lineTo(x + cap * 0.44, y + cap * 1.2);
      g.lineTo(x + cap * 0.16, y + cap * 0.86);
      g.lineTo(x - cap * 0.1, y + cap * 1.34);
      g.lineTo(x - cap * 0.36, y + cap * 0.82);
      g.lineTo(x - cap * 0.62, y + cap * 1.02);
      g.lineTo(x - cap * 0.86, y + cap * 0.94);
      g.fill();
    }
  };

  /** Two moons: pale by day, bright by night. */
  const moons = (g: Pen) => {
    for (const [x, y, R, p, colour] of [[1066, 30, 10, 0.62, [255, 246, 226]], [1092, 46, 4.6, 0.86, ink.rose]] as const) {
      if (!light) glow(g, x, y, R * 3.4, colour, 0.22);
      g.globalAlpha = light ? 0.75 : 1;
      phase(g, x, y, R, p, light ? "#ffffff" : tone(0.86, colour), "rgba(0,0,0,0)");
      g.globalAlpha = 1;
    }
  };
  /** Ribbons of light over the peaks by night. */
  const aurora = (g: Pen) => {
    for (const [i, colour] of [ink.rune, ink.magic].entries())
      for (let k = 0; k < 54; k += 1 / 3) {
        const x = 960 + Math.round(k * 9) + i * 22;
        const y = 44 + i * 9 + Math.sin(k * 0.17 + i * 1.4) * 13 + Math.sin(k * 0.41) * 4;
        const h = 24 + Math.sin(k * 0.6 + i) * 9;
        const G = g.createLinearGradient(0, y - h, 0, y + 6);
        const a = 0.17 * Math.sin((k / 54) * Math.PI);
        G.addColorStop(0, `rgba(${colour},0)`);
        G.addColorStop(0.8, `rgba(${colour},${a})`);
        G.addColorStop(1, `rgba(${colour},0)`);
        g.fillStyle = G;
        g.fillRect(x, y - h, 3, h + 6);
      }
  };

  // ── What hangs in the sky ──
  /** An island in the air: grass on top, rock hanging under it. */
  const island = (g: Pen, x: number, y: number, w: number, seed: number, face: number) => {
    const q = seeded(seed);
    const rock: [number, number][] = [[x - w, y]];
    const n = 9;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      rock.push([x - w + u * w * 2, y + Math.sin(u * Math.PI) ** 0.8 * w * (i % 2 ? 0.94 : 0.58) * (0.75 + q() * 0.4)]);
    }
    rock.push([x + w, y]);
    g.fillStyle = tone(face, ink.rock);
    g.beginPath();
    rock.forEach((p) => g.lineTo(...p));
    g.fill();
    g.fillStyle = tone(face * (light ? 1.5 : 0.6), ink.rock);
    g.beginPath();
    g.moveTo(x + w * 0.1, y);
    rock.slice(5).forEach((p) => g.lineTo(...p));
    g.fill();
    g.fillStyle = tone(face * (light ? 1.5 : 1.7), ink.grass);
    g.beginPath();
    g.moveTo(x - w - 1.6, y + 0.6);
    g.quadraticCurveTo(x, y - w * 0.2, x + w + 1.6, y + 0.6);
    for (let i = 8; i >= 0; i--) g.lineTo(x - w + (i / 8) * w * 2, y + (i % 2 ? 1.2 : 4));
    g.fill();
  };
  const roundTree = (g: Pen, x: number, y: number, r: number, colour: Rgb, face: number) => {
    stroke(g, [[x, y], [x, y - r * 1.4]], Math.max(0.7, r * 0.2), tone(face * 1.1, ink.wood));
    g.fillStyle = tone(face, colour);
    for (const [dx, dy, s] of [[-0.6, -1.7, 0.72], [0.6, -1.75, 0.7], [0, -2.3, 0.86], [0, -1.5, 0.7]]) {
      g.beginPath();
      g.arc(x + dx * r, y + dy * r, s * r, 0, TAU);
      g.fill();
    }
    g.fillStyle = light ? "rgba(255,255,255,.26)" : "rgba(210,226,255,.1)";
    for (const [dx, dy, s] of [[-0.7, -1.95, 0.4], [-0.1, -2.6, 0.44]]) {
      g.beginPath();
      g.arc(x + dx * r, y + dy * r, s * r, 0, TAU);
      g.fill();
    }
  };
  const fallFrom = (g: Pen, x: number, y: number, w: number, h: number) => {
    const G = g.createLinearGradient(0, y, 0, y + h);
    const bright = light ? "255,255,255" : "190,220,255";
    G.addColorStop(0, `rgba(${bright},${light ? 0.95 : 0.6})`);
    G.addColorStop(1, `rgba(${bright},0)`);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x + w / 2, y);
    g.quadraticCurveTo(x + w * 0.7, y + h * 0.4, x + w * 1.1, y + h);
    g.lineTo(x - w * 1.1, y + h);
    g.quadraticCurveTo(x - w * 0.7, y + h * 0.4, x - w / 2, y);
    g.fill();
  };

  // ── The elves' trees ──
  const elfTree = (g: Pen, x: number, foot: number, h: number, seed: number, face: number) => {
    const q = seeded(seed);
    const bark = tone(face * 1.05, ink.wood);
    const w = h * 0.075;
    g.fillStyle = bark;
    g.beginPath();
    g.moveTo(x - w * 2.6, foot + 1);
    g.bezierCurveTo(x - w, foot - 5, x - w, foot - h * 0.4, x - w * 0.6, foot - h * 0.86);
    g.lineTo(x + w * 0.6, foot - h * 0.86);
    g.bezierCurveTo(x + w, foot - h * 0.4, x + w, foot - 5, x + w * 2.8, foot + 1);
    g.fill();
    stroke(g, [[x + w * 0.24, foot - 3], [x + w * 0.3, foot - h * 0.7]], w * 0.34, tone(face * (light ? 1.4 : 0.7), ink.wood));
    for (const [side, v] of [[-1, 0.62], [1, 0.7], [-1, 0.8]]) {
      g.strokeStyle = bark;
      g.lineWidth = w * 0.6;
      g.beginPath();
      g.moveTo(x, foot - h * v);
      g.quadraticCurveTo(x + side * h * 0.1, foot - h * (v + 0.08), x + side * h * 0.22, foot - h * (v + 0.14));
      g.stroke();
    }
    // The crown is five clumps, each of small leaves: dark below, the tree's own colour, then what the sky lights.
    const own = seed % 2 ? ink.silver : ink.leaf;
    const clumps: [number, number, number][] = [[-0.24, 0.84, 0.17], [0.25, 0.87, 0.16], [-0.12, 1, 0.19], [0.14, 1.02, 0.18], [0.02, 0.86, 0.17]];
    for (const [amount, up, share, count] of [[face * (light ? 1.5 : 0.66), 0, 1, 90], [face * (light ? 1.12 : 0.94), 1.6, 0.92, 120], [face * (light ? 0.76 : 1.3), 3.6, 0.7, 70], [face * (light ? 0.44 : 1.75), 5.4, 0.46, 26]] as const)
      for (const [cx, cy, r] of clumps) {
        g.fillStyle = tone(amount, own);
        for (let i = 0; i < count; i++) {
          const a = q() * TAU;
          const d = Math.sqrt(q()) * r * share * h;
          g.beginPath();
          g.ellipse(x + cx * h + Math.cos(a) * d - up * 0.3, foot - cy * h + Math.sin(a) * d * 0.66 - up, 1.1 + q() * 1.5, 0.8 + q() * 0.7, q() * 3, 0, TAU);
          g.fill();
        }
      }
    // Lights among the leaves.
    for (let i = 0; i < 5; i++) lamp(g, x + (q() - 0.5) * h * 0.62, foot - h * (0.78 + q() * 0.24), 0.8, 5);
  };
  /** A house round a trunk: white, with a leaf for a roof. */
  const elfHouse = (g: Pen, x: number, y: number, s: number) =>
    kit.at(g, x, y, s, () => {
      g.beginPath();
      g.ellipse(0, 0.6, 11, 1.9, 0, 0, TAU);
      paint(g, wash(ink.wood, 0.66), 0.5);
      g.beginPath();
      g.moveTo(-6.6, 0);
      g.quadraticCurveTo(-7.6, -6, -5.6, -10);
      g.lineTo(5.6, -10);
      g.quadraticCurveTo(7.6, -6, 6.6, 0);
      g.closePath();
      paint(g, light ? "#fdfcf6" : tone(0.5, [206, 210, 222]), 0.55);
      for (const dx of [-3.8, 0, 3.8]) {
        g.beginPath();
        g.moveTo(dx - 1.2, dx ? -2.6 : 0);
        g.lineTo(dx - 1.2, -6);
        g.quadraticCurveTo(dx - 1, -7.6, dx, -8.4);
        g.quadraticCurveTo(dx + 1, -7.6, dx + 1.2, -6);
        g.lineTo(dx + 1.2, dx ? -2.6 : 0);
        g.closePath();
        paint(g, pane, 0.4);
      }
      g.beginPath();
      g.moveTo(-10.4, -8.4);
      g.quadraticCurveTo(-5.4, -13, 0, -19.6);
      g.quadraticCurveTo(5.4, -13, 10.4, -8.4);
      g.quadraticCurveTo(5, -10.8, 0, -10.4);
      g.quadraticCurveTo(-5, -10.8, -10.4, -8.4);
      paint(g, wash(ink.leaf, light ? 0.72 : 0.66), 0.55);
      for (const dx of [-4.6, 0, 4.6]) stroke(g, [[dx * 0.2, -17], [dx, -11]], 0.35);
      for (let i = -4; i <= 4; i++) stroke(g, [[i * 2.4, 0.4], [i * 2.4, -2.2]], 0.35);
      stroke(g, [[-10.4, -2.2], [10.4, -2.2]], 0.45);
      if (!light) glow(g, 0, -4, 15, ink.lamp, 0.26);
    });
  const bridge = (g: Pen, x1: number, y1: number, x2: number, y2: number, sag: number) => {
    const at = (u: number, up = 0) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + Math.sin(u * Math.PI) * sag - up] as const;
    const run = (up: number, n = 16) => Array.from({ length: n + 1 }, (_, i) => at(i / n, up));
    stroke(g, run(0), 1.2, wash(ink.wood, 0.9));
    stroke(g, run(3.4), 0.5);
    for (let i = 1; i < 12; i++) stroke(g, [at(i / 12), at(i / 12, 3.4)], 0.35);
    for (const u of [0.25, 0.5, 0.75]) {
      const [x, y] = at(u, -1);
      stroke(g, [[x, y], [x, y + 1.8]], 0.35);
      lamp(g, x, y + 2.8, 1.1);
    }
  };

  // ── The halflings' hills ──
  const hill = (g: Pen, x: number, w: number, h: number, door: Rgb, seed: number) => {
    const y = FLOOR;
    const q = seeded(seed);
    // Chimney first, so that it stands behind the turf.
    g.beginPath();
    g.rect(x + w * 0.3, y - h - 5, 3.6, 9);
    paint(g, tone(light ? 0.36 : 0.44, ink.ember), 0.45);
    g.beginPath();
    g.moveTo(x - w, y + 1);
    g.bezierCurveTo(x - w * 0.62, y - h * 1.2, x + w * 0.62, y - h * 1.2, x + w, y + 1);
    paint(g, tone(light ? 0.5 : 0.44, ink.grass), 0);
    g.save();
    g.clip();
    g.fillStyle = light ? "rgba(48,92,72,.13)" : "rgba(4,10,20,.3)";
    g.beginPath();
    g.ellipse(x + w * 0.5, y + 4, w * 0.62, h * 0.86, 0, 0, TAU);
    g.fill();
    for (let i = 0; i < 34; i++) {
      const [a, b] = [x - w + q() * w * 2, y - q() * h];
      stroke(g, [[a - 0.7, b - 1.4], [a, b], [a + 0.7, b - 1.6]], 0.4, tone(light ? 0.72 : 0.62, ink.leaf));
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = wash([ink.rose, ink.gold, ink.magic][i % 3], 0.95);
      g.beginPath();
      g.arc(x - w * 0.8 + q() * w * 1.6, y - q() * h * 0.8, 0.75, 0, TAU);
      g.fill();
    }
    g.restore();
    // A timber front under its own small gable, let into the bank.
    const [dx, wide, high] = [x - w * 0.1, w * 0.36, h * 0.6];
    const boards = tone(light ? 0.4 : 0.44, ink.wood);
    shape(g, [[dx - wide, y + 1], [dx - wide, y - high], [dx, y - high - wide * 0.62], [dx + wide, y - high], [dx + wide, y + 1]], light ? "#fdf6e6" : tone(0.52, [206, 200, 190]), 0.55);
    for (const u of [-0.62, 0.62]) stroke(g, [[dx + wide * u, y], [dx + wide * u, y - high - wide * 0.22]], 0.9, boards);
    stroke(g, [[dx - wide, y - high], [dx + wide, y - high]], 0.9, boards);
    stroke(g, [[dx - wide * 0.62, y - high], [dx, y - high - wide * 0.56], [dx + wide * 0.62, y - high]], 0.6, boards);
    stroke(g, [[dx - wide - 2.2, y - high + 1.6], [dx, y - high - wide * 0.66], [dx + wide + 2.2, y - high + 1.6]], 1.7, tone(light ? 0.62 : 0.6, ink.leaf));
    g.beginPath();
    g.moveTo(dx - wide * 0.32, y + 1);
    g.lineTo(dx - wide * 0.32, y - high * 0.52);
    g.quadraticCurveTo(dx, y - high * 1.02, dx + wide * 0.32, y - high * 0.52);
    g.lineTo(dx + wide * 0.32, y + 1);
    g.closePath();
    paint(g, wash(door, 0.82), 0.5);
    stroke(g, [[dx, y - high * 0.76], [dx, y]], 0.35);
    g.fillStyle = `rgb(${ink.gold})`;
    g.beginPath();
    g.arc(dx + wide * 0.16, y - high * 0.32, 0.6, 0, TAU);
    g.fill();
    for (const u of [-0.8, 0.8]) {
      const [a, b] = [dx + wide * u, y - high * 0.5];
      if (!light) glow(g, a, b, 7, ink.lamp, 0.5);
      g.beginPath();
      g.roundRect(a - 1.2, b - 2, 2.4, 3.8, 0.4);
      paint(g, pane, 0.45);
    }
    const [a, b] = [x + w * 0.56, y - h * 0.3];
    if (!light) glow(g, a, b, 7, ink.lamp, 0.5);
    g.beginPath();
    g.roundRect(a - 2.4, b - 2, 4.8, 4, 0.6);
    paint(g, pane, 0.5);
    stroke(g, [[a, b - 2], [a, b + 2]], 0.4);
  };

  // ── Where the others live ──
  /** The dwarves' home: a mountain cut open by the light of its own crystals. */
  const caverns = (g: Pen) => {
    const { form, draw, disc, plate, inside } = pens;
    const face = light ? 0.3 : 0.24;
    const mountain = `M1318 ${FLOOR}C1322 150 1330 146 1332 132L1344 118L1348 96L1362 84L1368 58L1382 44L1390 22L1400 34L1408 52L1422 58L1444 84L1444 ${FLOOR}Z`;
    form(g, mountain, tone(face, ink.rock), 0);
    inside(g, mountain, () => {
      form(g, `M1390 22L1396 40L1392 56L1408 78L1416 104L1412 ${FLOOR}L1444 ${FLOOR}L1444 40Z`, tone(face * (light ? 1.3 : 0.72), ink.rock), 0);
      form(g, "M1390 22L1402 40L1408 50L1402 48L1398 58L1392 47L1387 60L1381 49L1374 56L1376 48Z", light ? "rgba(255,255,255,.94)" : tone(0.5, [200, 214, 244]), 0);
    });
    // The cave: dark at the back, lit from below by the forge and all over by crystals.
    const cave = `M1340 ${FLOOR}C1338 148 1346 128 1360 118C1376 106 1398 106 1412 116C1428 128 1436 146 1434 ${FLOOR}Z`;
    form(g, cave, light ? tone(0.62, ink.rock) : "#14121e", 0.7);
    inside(g, cave, () => {
      const warm = g.createRadialGradient(1404, FLOOR, 2, 1404, FLOOR, 54);
      warm.addColorStop(0, `rgba(${ink.ember},.85)`);
      warm.addColorStop(1, `rgba(${ink.ember},0)`);
      g.fillStyle = warm;
      g.fillRect(1330, 100, 114, 80);
      for (const [x, y, h, lean, colour] of [[1362, 119, 15, 3.4, ink.magic], [1372, 113, 21, 3.1, ink.rune], [1384, 109, 13, 2.9, ink.rose], [1398, 109, 18, 3.3, ink.rune], [1412, 117, 13, 3, ink.magic], [1346, 160, 20, 0.3, ink.rune], [1352, 164, 14, 0.7, ink.magic], [1428, 160, 17, -0.3, ink.rose]] as const) kit.crystal(g, x, y, h, h * 0.2, lean, colour, 0.75);
      // Two galleries with a rail between them, and a cart full of stones.
      draw(g, "M1344 146L1372 146M1398 134L1430 134", 1.8, tone(light ? 0.3 : 0.5, ink.wood));
      draw(g, "M1372 146C1382 146 1388 134 1398 134", 0.9, tone(light ? 0.2 : 0.6, ink.rock));
      for (const u of [1348, 1358, 1368]) draw(g, `M${u} 146L${u} ${FLOOR}`, 0.7, tone(light ? 0.3 : 0.5, ink.wood));
      for (const u of [1404, 1416, 1427]) draw(g, `M${u} 134L${u} ${FLOOR}`, 0.7, tone(light ? 0.3 : 0.5, ink.wood));
      form(g, "M1356 144.4L1354.6 139L1365.4 139L1364 144.4Z", kit.wash(ink.ember, 0.6), 0.5);
      for (const [u, colour] of [[1357, ink.rune], [1360, ink.gold], [1363, ink.magic]] as const) disc(g, u, 138.4, 1.5, kit.wash(colour, 0.95), 0.35);
      for (const u of [1357.4, 1362.6]) disc(g, u, 145, 1.1, people.metal, 0.35);
      for (const [u, v] of [[1351, 146], [1408, 134], [1423, 134]] as const) people.traveller(g, u, v, 0.94, "dwarf", u);
      people.traveller(g, 1386, FLOOR, 1.2, "dwarf", 1);
      plate(g, 1392, FLOOR - 4, 9, 2, 0.6, people.metal, 0.4);
      draw(g, `M1396.4 ${FLOOR}L1396.4 ${FLOOR - 2.4}`, 2, people.metal);
      lamp(g, 1396, FLOOR - 5, 1.2, 12);
    });
    draw(g, `M1340 ${FLOOR}C1338 148 1346 128 1360 118C1376 106 1398 106 1412 116C1428 128 1436 146 1434 ${FLOOR}`, 1.5, tone(light ? 0.42 : 0.42, ink.rock));
  };
  /** The orcs' summer camp: hides over poles, a fire, and a wolf that lives with them. */
  const camp = (g: Pen, x: number, y: number) => {
    const { form, draw, at, lamp: light1 } = pens;
    for (const [dx, s, colour] of [[-13, 0.86, ink.wood], [11, 1, ink.ember]] as const)
      at(g, x + dx, y, s, () => {
        draw(g, "M-3-22L1-17M3-22L-1-17M0-23L0-17", 0.8, kit.wash(ink.wood, 1));
        form(g, "M-11 0C-7-7-3-13 0-19C3-13 7-7 11 0Z", kit.wash(colour, 0.5), 0.55);
        form(g, "M-2.6 0L0-10L2.6 0Z", light ? tone(0.7, ink.wood) : "#17121a", 0.4);
        draw(g, "M-8-5L-6.4-3.4L-4.8-6L-3.6-4M8-5L6.4-3.4L4.8-6L3.6-4", 0.5, kit.wash(ink.gold, 0.9));
      });
    light1(g, x - 1, y - 2, 1.6, ink.ember, 1, 16);
    form(g, `M${x - 3} ${y}C${x - 3} ${y - 3} ${x - 1.4} ${y - 4} ${x - 0.6} ${y - 7}C${x + 1.4} ${y - 4} ${x + 1.8} ${y - 2} ${x + 1} ${y}Z`, `rgb(${ink.gold})`, 0);
    at(g, x + 27, y + 1, 1, () => {
      form(g, "M-6-1C-9-2-10-5-9-7C-7-5-6-5-4-6C-1-7 2-7 4-7.6L4.6-10.4L6.2-8.4L9.4-7L8-5.4L6-5C5-3 5-2 5 0L3.6 0L3-3L-3-3L-4 0L-5.6 0Z", tone(light ? 0.44 : 0.5, ink.rock), 0.45);
    });
  };
  /** A signpost where the roads meet. Somebody in this world keeps their house in good order. */
  const signpost = (g: Pen, x: number, y: number) => {
    const { form, draw } = pens;
    draw(g, `M${x} ${y}L${x} ${y - 23}`, 1.2, kit.wash(ink.wood, 1));
    for (const [i, [word, way]] of ([["/home", -1], ["/dev", 1], ["/tmp", -1]] as const).entries()) {
      const v = y - 20 + i * 5.6;
      form(g, way < 0 ? `M${x + 2} ${v - 2.4}L${x - 14} ${v - 2.4}L${x - 17} ${v}L${x - 14} ${v + 2.4}L${x + 2} ${v + 2.4}Z` : `M${x - 2} ${v - 2.4}L${x + 13} ${v - 2.4}L${x + 16} ${v}L${x + 13} ${v + 2.4}L${x - 2} ${v + 2.4}Z`, light ? "#fbf1dc" : tone(0.5, [206, 190, 160]), 0.45);
      g.fillStyle = tone(light ? 0.86 : 0.98, ink.line);
      g.font = "600 4.2px ui-monospace, monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(word, x + way * 5.6, v + 0.3);
    }
  };
  /** The lake in the middle, with the spell's light on it. */
  const lake = (g: Pen) => {
    const { form, draw } = pens;
    const shore = "M1092 172C1112 160 1150 157 1196 157C1242 157 1286 160 1304 171C1290 182 1240 188 1190 188C1140 188 1104 184 1092 172Z";
    const G = g.createLinearGradient(0, 157, 0, 188);
    G.addColorStop(0, tone(light ? 0.62 : 0.44, ink.water));
    G.addColorStop(1, tone(light ? 0.4 : 0.26, ink.water));
    form(g, shore, G, 0);
    pens.inside(g, shore, () => {
      haze(g, SPELL.x, 166, 60, 10, 0, tone(light ? 0.4 : 0.7, ink.magic), 0.3 + magic.done * 0.5);
      const q = seeded(12);
      for (let i = 0; i < 26; i++) {
        const [a, b, w] = [1100 + q() * 196, 160 + q() * 24, 3 + q() * 9];
        draw(g, `M${a.toFixed(1)} ${b.toFixed(1)}L${(a + w).toFixed(1)} ${b.toFixed(1)}`, 0.7, light ? "rgba(255,255,255,.75)" : "rgba(190,220,255,.3)");
      }
    });
  };

  const still = (g: Pen) => {
    const back = aside((c) => {
      const G = c.createLinearGradient(0, 0, 0, FLOOR);
      G.addColorStop(0, tone(light ? 0.24 : 0.12, ink.sky));
      G.addColorStop(1, tone(light ? 0.06 : 0.22, light ? ink.sky : ink.magic));
      c.fillStyle = G;
      c.fillRect(SCENE.left, 0, SCENE.width, FLOOR);
      if (light) for (const [x, y, w, a] of [[1014, 60, 50, 0.7], [1300, 26, 44, 0.7], [930, 40, 46, 0.6]]) cloud(c, x, y, w, a);
      else {
        stars(c, 90);
        aurora(c);
      }
      moons(c);
      range(c, [[960, 62], [1040, 76], [1108, 60], [1262, 66], [1318, 84]], light ? 0.12 : 0.13, 0.26);
      haze(c, 1130, 152, 300, 30, 0, light ? ground : tone(0.2, ink.magic), 0.7);
      // An island that floats, all wild: trees, and a stream that falls off its edge into the lake.
      island(c, 1322, 58, 21, 5, light ? 0.24 : 0.26);
      for (const [x, r, colour] of [[1310, 4, ink.leaf], [1318, 5.4, ink.rose], [1329, 4.4, ink.silver], [1337, 3, ink.leaf]] as const) roundTree(c, x, 56, r, colour, light ? 0.5 : 0.42);
      fallFrom(c, 1306, 59, 2.6, 46);
      island(c, 1034, 70, 9, 12, light ? 0.18 : 0.2);
      roundTree(c, 1034, 69, 3, ink.silver, light ? 0.44 : 0.36);
    });
    const whole = aside((c) => {
      stamp(c, back);
      caverns(c);
      // Open country, with the lake let into it.
      c.fillStyle = tone(light ? 0.36 : 0.3, ink.grass);
      c.beginPath();
      c.moveTo(SCENE.left, FLOOR + 2);
      c.quadraticCurveTo(960, FLOOR - 9, 1090, FLOOR - 8);
      c.quadraticCurveTo(1200, FLOOR - 16, 1310, FLOOR - 6);
      c.lineTo(1444, FLOOR - 1);
      c.lineTo(1444, 300);
      c.lineTo(SCENE.left, 300);
      c.fill();
      beasts.giant(c, 1188, 162, 1.04, 0.4, light ? 0.26 : 0.26);
      lake(c);
      for (const [x, h, seed, k] of [[868, 96, 4, 0.34], [936, 124, 3, 0.4]]) elfTree(c, x, FLOOR - 1, h, seed, light ? k : k * 0.96);
      elfHouse(c, 936, 116, 1.06);
      elfHouse(c, 868, 134, 0.8);
      bridge(c, 877, 134.4, 925, 117, 6);
      hill(c, 1046, 28, 19, ink.leaf, 3);
      const q = seeded(31);
      for (let i = 0; i < 96; i++) {
        const [a, b] = [860 + q() * 580, FLOOR + 3 + q() * 36];
        if (Math.abs(a - 1198) < 108 && b < 189) continue;
        stroke(c, [[a - 0.8, b - 1.8], [a, b], [a + 0.8, b - 2]], 0.45, tone(light ? 0.6 : 0.5, ink.leaf));
        if (i % 4 === 0) {
          c.fillStyle = wash([ink.rose, ink.gold, ink.magic, ink.rune][(i / 4) % 4], 0.95);
          c.beginPath();
          c.arc(a + 2, b - 1.4, 0.8, 0, TAU);
          c.fill();
        }
      }
      for (const [x, y, s, colour] of [[960, 172, 0.62, ink.rose], [968, 174, 0.44, ink.magic], [906, 173, 0.56, ink.gold], [1012, 178, 0.5, ink.rune], [1326, 176, 0.5, ink.magic]] as const) beasts.toadstool(c, x, y, s, colour);
      camp(c, 1324, 172);
      signpost(c, 1088, 178);
      beasts.unicorn(c, 1116, 178, 0.92, 0.9);
      beasts.merfolk(c, 1252, 172, 0.86, 0);
      // The five who cast it stand round the water, one of each people.
      for (const [x, y, s, kind, step] of [[1136, 184, 1.1, "elf", 0.4], [1164, 188, 1.12, "halfling", 0.7], [1196, 189, 1.24, "mage", 0.5], [1230, 188.6, 1.14, "dwarf", 0.8], [1284, 184, 1.12, "orc", 0.8], [1032, 178, 1, "halfling", 1.9], [890, 176, 1.06, "elf", 1.2]] as const) people.traveller(c, x, y, s, kind, step);
      magic.still(c);
      fadeScene(c, fadeLeft, 190);
    });
    stamp(g, whole);
  };

  // ── What moves ──
  /** A dragon a long way off, from the side. `beat` is where its wings are. */
  const dragon = (g: Pen, x: number, y: number, s: number, turn: number, beat: number) => {
    const flap = Math.sin(beat);
    const body = tone(light ? 0.62 : 0.5, ink.ember);
    const web = tone(light ? 0.4 : 0.36, ink.ember);
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(s, s);
    const wing = (k: number, colour: string) => {
      const [tx, ty] = [-9 * k, -17 * flap - 3];
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(5, -1);
      g.quadraticCurveTo(2 * k, ty * 0.7 - 3, tx, ty);
      g.quadraticCurveTo(tx - 1, ty * 0.6, tx - 6, ty * 0.52 + 2);
      g.quadraticCurveTo(tx - 1, ty * 0.3 + 1, tx - 3.6, ty * 0.12 + 3);
      g.quadraticCurveTo(-3, 1, -4, 1);
      g.closePath();
      g.fill();
      g.strokeStyle = body;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(5, -1);
      g.quadraticCurveTo(2 * k, ty * 0.7 - 3, tx, ty);
      g.moveTo(3, -2);
      g.quadraticCurveTo(0, ty * 0.5, tx - 6, ty * 0.52 + 2);
      g.stroke();
    };
    wing(0.4, tone(light ? 0.3 : 0.24, ink.ember));
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(21, -6.6);
    g.lineTo(17.6, -8.6);
    g.lineTo(16.2, -11);
    g.lineTo(15.6, -8.2);
    g.quadraticCurveTo(12, -7.6, 9.6, -3.6);
    g.quadraticCurveTo(4, -3.4, -4, -1.4);
    g.quadraticCurveTo(-13, 0, -20, -2.6 + flap);
    g.quadraticCurveTo(-25, -3.8 + flap, -28, -1 + flap);
    g.lineTo(-31.6, -3.6 + flap);
    g.lineTo(-30.6, 1.4 + flap);
    g.quadraticCurveTo(-24, -0.4 + flap, -19, 0.6);
    g.quadraticCurveTo(-10, 3.8, 0, 3);
    g.quadraticCurveTo(8, 3, 12, -2);
    g.quadraticCurveTo(14, -5, 16.6, -5.2);
    g.lineTo(20.6, -5);
    g.closePath();
    g.fill();
    stroke(g, [[2, 2.6], [-1, 5], [-4, 4.4]], 1, body);
    wing(1, web);
    g.restore();
  };

const move = (g: Pen, t: number, period: number, moving: boolean) => {
    const q = (t / period) * TAU;
    // The giant's chest goes up and down behind the lake, and the old tree shifts its weight.
    beasts.treefolk(g, 988, FLOOR + 3, 1.24, Math.sin(q * 3));
    // Light goes up from the five to the ring.
    for (const [i, x] of [1136, 1164, 1199, 1230, 1284].entries()) {
      const [tx, ty] = [SPELL.x + (x - SPELL.x) * 0.5, SPELL.y + SPELL.ry * 0.94];
      const from = i === 0 || i === 4 ? 172 : i === 2 ? 173 : 180;
      // Sparks, not lines: a drawn line would make a carousel of it.
      for (let k = 0; k < 9; k++) {
        const u = ((t / period) * 6 + k / 9 + i * 0.07) % 1;
        const wide = Math.sin(k * 2.4 + i) * 5 * Math.sin(Math.PI * u);
        spark(g, x + (tx - x) * u + wide, from + (ty - from) * u, k % 3 ? 1 : 1.7, (i + k) % 2 ? ink.gold : ink.rune, Math.sin(Math.PI * u) * 0.9);
      }
    }
    magic.move(g, q / 2);
    if (magic.done === 1) beasts.phoenix(g, SPELL.x, SPELL.y - 4 + Math.sin(q * 4) * 1.6, 0.86, moving ? q * 24 : 0.6);
    // Smoke from the halflings' chimney and the orcs' fire.
    for (const [cx, cy, at] of [[1056, 147, 0], [1323.6, 164, 0.4]])
      for (let i = 0; i < 4; i++) {
        const u = ((t / period) * 6 + at + i / 4) % 1;
        g.fillStyle = `rgba(${light ? "150,160,180" : "190,200,224"},${0.3 * Math.sin(Math.PI * u)})`;
        g.beginPath();
        g.arc(cx + Math.sin(u * 5 + i) * 1.6 + u * 3, cy - 3 - u * 17, 1.2 + u * 2.6, 0, TAU);
        g.fill();
      }
    if (!moving) return;
    // A dragon crosses in one half of the time, a griffin with its rider in the other.
    const u = (t / period) % 1;
    const over = (from: number, to: number) => (u - from) / (to - from);
    if (u < 0.44) {
      const v = over(0, 0.44);
      g.globalAlpha = Math.min(1, Math.min(v, 1 - v) * 10);
      dragon(g, 960 + v * 430, 34 - Math.sin(v * Math.PI) * 14, 0.66, -Math.cos(v * Math.PI) * 0.1, t * 2.1);
    } else if (u > 0.5 && u < 0.94) {
      const v = over(0.5, 0.94);
      g.globalAlpha = Math.min(1, Math.min(v, 1 - v) * 10);
      beasts.flyer(g, 930 + v * 480, 60 - Math.sin(v * Math.PI) * 34, 0.62, t * 3, -Math.cos(v * Math.PI) * 0.12);
    }
    g.globalAlpha = 1;
  };

  return { still, move, elfTree, elfHouse, bridge, hill, island, roundTree, dragon, lamp };
}
