import { TAU, glow, seeded, smooth, type Pen } from "../../look";
import { mix } from "../inks";
import { lens } from "../lens";
import { netrunner } from "../netrunner";
import type { Town } from "../town";
import { HIGH, RIGHT, type District } from "./district";

/** Cyberspace has a floor without an end, and everything on it runs towards one point. In metres. */
const see = lens({ x: 34, y: -66, focus: 210, high: 26 });
/** The room of the one who is in there: its wall, where the real world begins. */
const ROOM = 142;
/** How far into the room the other world still shows. */
const EDGE = ROOM + 62;
type Block = { x: number; z: number; w: number; h: number; tint: 0 | 1 | 2 };

/** Graph: cyberspace. What is written here is a city of light there, and the netrunner who walks through it lies in a chair at its edge. */
export function cyberspaceDistrict(town: Town): District {
  const { look, light, ink, c, box, shine, pens } = town;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { isLit } = look;
  const { TINTS, beam, chair, runner, cube } = netrunner(town);

  /** What is stored, as blocks of glass: a lane through the middle stays free, and leads to the core. */
  const blocks: Block[] = [];
  const q = seeded(12);
  for (let z = 620; z > 58; z *= 0.83)
    for (let i = -76; i <= 13; i++) {
      const x = i * 26 + (i < 0 ? -8 : 8);
      if (!i || q() < 0.36) continue;
      // What is far to the side is only drawn from far away: close by it would be nothing but a wall.
      if (see(x, 0, z)[0] > ROOM + 70 || see(x, 0, z)[0] < -920 || Math.abs(x) * 3400 > z * z * 32) continue;
      blocks.push({ x, z, w: 13 + q() * 8, h: (z > 200 ? 26 : 9) + q() ** 2 * (z > 200 ? 100 : 34), tint: q() < 0.72 ? 0 : q() < 0.7 ? 1 : 2 });
    }
  const floor = (g: Pen, from: number) => {
    const [, y] = see(0, 0, 5000);
    const G = g.createLinearGradient(0, y, 0, 0);
    G.addColorStop(0, beam(ink.cyan, light ? 0.26 : 0.34));
    G.addColorStop(1, beam(ink.cyan, 0.03));
    g.fillStyle = G;
    g.fillRect(from, y, EDGE - from, -y);
    g.strokeStyle = beam(ink.cyan, light ? 0.42 : 0.5);
    for (let i = -60; i <= 60; i++) {
      const [x1, y1] = see(i * 13, 0, 4000);
      const [x2, y2] = see(i * 13, 0, 78);
      g.lineWidth = 0.45;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    for (let z = 78; z < 2600; z *= z < 300 ? 1.09 : 1.22) {
      const at = see(0, 0, z)[1];
      g.lineWidth = Math.max(0.25, 50 / z);
      g.beginPath();
      g.moveTo(from, at);
      g.lineTo(EDGE, at);
      g.stroke();
    }
  };
  const block = (g: Pen, { x, z, w, h, tint }: Block) => {
    const colour = TINTS[tint];
    const near = smooth(1 - z / 700);
    const [x1, y1] = see(x - w / 2, h, z);
    const [x2, y2] = see(x + w / 2, 0, z);
    const [b1, t1] = see(x - w / 2, h, z + w);
    const [b2] = see(x + w / 2, h, z + w);
    const G = g.createLinearGradient(0, y1, 0, y2);
    G.addColorStop(0, beam(colour, 0.3 + near * 0.16));
    G.addColorStop(1, beam(colour, 0.07));
    // Its body keeps out what stands behind it, as glass that is lit from inside does.
    const body = light ? `rgba(${mix([250, 252, 255], colour, 0.12)},.8)` : `rgba(${mix([8, 12, 24], colour, 0.1)},.8)`;
    const side = x < 0 ? [x2, b2] : [x1, b1];
    const back = see(0, 0, z + w)[1];
    const faces: [string | CanvasGradient, [number, number][]][] = [
      [beam(colour, 0.2), [[side[0], y1], [side[1], t1], [side[1], back], [side[0], y2]]],
      [beam(colour, 0.42), y1 > see.horizon ? [[x1, y1], [b1, t1], [b2, t1], [x2, y1]] : []],
      [G, [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]],
    ];
    g.strokeStyle = beam(colour, 0.4 + near * 0.5);
    g.lineWidth = 0.25 + near * 0.5;
    for (const [paint, corners] of faces) {
      if (!corners.length) continue;
      for (const fill of [body, paint]) {
        g.fillStyle = fill;
        g.beginPath();
        for (const [px, py] of corners) g.lineTo(px, py);
        g.closePath();
        g.fill();
      }
      g.stroke();
    }
    // Its floors, some of them being read.
    const metre = see.metre(z);
    if (metre < 0.5) return;
    const r = seeded(Math.round(x * 7 + z));
    for (let up = 3; up < h - 2; up += 3.4) {
      const y = see(0, up, z)[1];
      const wide = (x2 - x1) * (0.2 + r() * 0.6);
      if (r() < 0.6 && (light || isLit(Math.round(up * 3 + x)))) box(g, x1 + (x2 - x1) * 0.12, y, wide, Math.max(0.5, 0.9 * metre), beam(light ? mix(r() < 0.8 ? colour : ink.red, [16, 36, 76], 0.4) : r() < 0.8 ? colour : ink.red, 0.5 + r() * 0.4));
    }
  };
  /** The core at the end of the lane: rings about a light, high over everything. */
  const CORE = { ...(([x, y]) => ({ x, y }))(see(0, 88, 520)), r: 13 };
  const core = (g: Pen) => {
    const { x, y, r } = CORE;
    const G = g.createLinearGradient(0, y, 0, see(0, 0, 520)[1]);
    G.addColorStop(0, beam(ink.red, 0.5));
    G.addColorStop(1, beam(ink.red, 0.1));
    form(g, `M${x - 2} ${y}L${x + 2} ${y}L${x + 7} ${see(0, 0, 520)[1]}L${x - 7} ${see(0, 0, 520)[1]}Z`, G, 0);
    glow(g, x, y, r * (light ? 2 : 3.6), ink.red, light ? 0.3 : 0.6);
    disc(g, x, y, r * 0.52, light ? `rgb(${ink.red})` : "#ffe3dc", 0);
  };
  /** What links to what, over the city: the graph itself, as stars. */
  const NODES = [[-122, -98], [-96, -78], [-72, -106], [-50, -88], [-20, -108], [-38, -72], [2, -84], [64, -104], [84, -82], [106, -110], [118, -86], [66, -74], [-160, -84], [-196, -104], [-232, -80], [-280, -98], [-330, -78], [-384, -102], [-440, -82], [-500, -100], [-560, -76], [-620, -96], [-690, -82], [-760, -102], [-830, -84]] as const;
  const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [4, 6], [6, 7], [7, 8], [8, 9], [9, 10], [8, 11], [0, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [1, 5]] as const;
  const constellation = (g: Pen, from: number) => {
    for (const [a, b] of LINKS) if (NODES[a][0] > from) draw(g, `M${NODES[a].join(" ")}L${NODES[b].join(" ")}`, 0.5, beam(ink.cyan, 0.5));
    for (const [i, [x, y]] of NODES.entries()) if (x > from) lamp(g, x, y, i % 4 ? 1.5 : 2.4, TINTS[i % 3], isLit(i * 5) ? 1 : 0.35, 8);
  };

  const room = (g: Pen) => {
    // The real world: a wall, a lamp, screens and noodles that went cold. The other one shines through it for a good part.
    const wall = c(ink.steel, 0.62, 0.14);
    const G = g.createLinearGradient(ROOM - 6, 0, EDGE - 10, 0);
    for (const [v, k] of [[0, 0], [0.4, 0.5], [0.75, 0.93], [1, 1]] as const) G.addColorStop(v, wall.replace("rgb(", "rgba(").replace(")", `,${k})`));
    g.fillStyle = G;
    g.fillRect(ROOM - 6, -HIGH, RIGHT - ROOM + 6, HIGH);
    const F = g.createLinearGradient(ROOM + 6, 0, ROOM + 34, 0);
    const plank = c(ink.line, 0.7, 0.24);
    F.addColorStop(0, plank.replace("rgb(", "rgba(").replace(")", ",0)"));
    F.addColorStop(1, plank);
    g.fillStyle = F;
    g.fillRect(ROOM + 6, -3, RIGHT - ROOM, 3);
    draw(g, "M191-100L191-58L204-50M216-96L216-56L208-48M182-80L182-54L202-46", 0.9, c(ink.line, 0.8, 0.44));
    for (const [x, y, w, h, tint] of [[176, -112, 30, 20, ink.cyan], [208, -108, 22, 15, ink.red], [172, -88, 20, 14, ink.sign], [196, -89, 32, 22, ink.violet]] as const) {
      if (!light) glow(g, x + w / 2, y + h / 2, w, tint, 0.24);
      plate(g, x, y, w, h, 1.2, c(ink.line, 0.9, 0.1), 0.6);
      const r = seeded(x);
      for (let v = 3; v < h - 2; v += 2.6) box(g, x + 2.4, y + v, (w - 6) * (0.2 + r() * 0.8), 1.1, light ? `rgb(${mix(tint, [255, 255, 255], 0.5).map(Math.round)})` : shine(tint, 0.5 + r() * 0.5));
    }
    // The cable leads from the neck down behind the chair and out of the room, and becomes light on its way.
    const line = g.createLinearGradient(112, 0, 168, 0);
    line.addColorStop(0, beam(ink.cyan, 0.95));
    line.addColorStop(1, c(ink.red, 0.9, 0.8));
    draw(g, "M195-41C207-34 206-6 186-4.4C168-3 156-13 138-13C124-13 116-10 108-9", 1.5, line);
    at(g, 177, -3, 1.55, () => chair(g, 0, 0, 1));
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      g.save();
      g.beginPath();
      g.rect(from, -HIGH, EDGE - from, HIGH);
      g.clip();
      floor(g, from);
      constellation(g, from);
      core(g);
      for (const one of blocks) block(g, one);
      g.restore();
      room(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const { x, y, r } = CORE;
      for (const [i, size] of [1, 1.5, 2.1].entries()) {
        g.strokeStyle = beam(i === 1 ? ink.sign : ink.red, 0.9 - i * 0.18);
        g.lineWidth = 1 - i * 0.2;
        const a = turn * TAU * (i % 2 ? -3 : 2) + i;
        g.beginPath();
        g.ellipse(x, y, r * size, r * size * (0.24 + i * 0.1), i * 0.5 - 0.4, a, a + TAU * 0.8);
        g.stroke();
      }
      // What is being fetched runs along the floor, some of it out and some of it back.
      g.save();
      g.beginPath();
      g.rect(from, -HIGH, ROOM - from - 4, HIGH);
      g.clip();
      for (let i = 0; i < 16; i++) {
        const u = (turn * (6 + (i % 4)) + i * 0.381) % 1;
        const z = 78 * (12 ** (i % 2 ? u : 1 - u));
        const lane = ((i * 7) % 23) - 11;
        const [px, py] = see(lane * 13, 0, z);
        const [bx, by] = see(lane * 13, 0, z * 1.13);
        const tint = i % 5 ? ink.cyan : ink.red;
        draw(g, `M${px.toFixed(1)} ${py.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`, Math.max(0.6, 130 / z), beam(tint, 0.95));
        if (!light) glow(g, px, py, Math.max(3, 640 / z), tint, 0.6);
      }
      g.restore();
      // The runner as they are in there: a figure of light, on the way to the core.
      const u = (turn * 1.4 + 0.1) % 1;
      const z = 92 + u * 210;
      const [wx, wy] = see(9 - u * 9, 0, z);
      const s = 20 * see.metre(z);
      g.globalAlpha = smooth(u * 10) * smooth((1 - u) * 5);
      if (!light) glow(g, wx, wy - s * 0.5, s, ink.cyan, 0.7);
      runner(g, wx, wy, s, Math.sin(turn * TAU * 40));
      const paper = town.afar.adrift(turn, 0.86, [-150, -60], [96, -112]);
      g.globalAlpha = paper.seen;
      town.afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
      draw(g, `M108-9Q${(108 + wx) / 2} ${wy + 5} ${wx} ${wy}`, 0.7, beam(ink.cyan, 0.7 * smooth((1 - u) * 5)));
    },
  };

  // ── On the cards ──
  const vault = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // What is kept here is locked, and opens for whoever is allowed in.
    for (const [dx, h, tint] of [[-17, 16, ink.violet], [-6, 26, ink.cyan], [8, 20, ink.cyan], [18, 11, ink.sign]] as const) {
      const G = g.createLinearGradient(0, -h, 0, 0);
      G.addColorStop(0, beam(tint, 0.55));
      G.addColorStop(1, beam(tint, 0.14));
      form(g, `M${dx - 4.6} 0L${dx - 4.6}-${h}L${dx + 4.6}-${h}L${dx + 4.6} 0Z`, G, 0);
      form(g, `M${dx - 4.6}-${h}L${dx - 2.4}-${h + 2.4}L${dx + 6.8}-${h + 2.4}L${dx + 4.6}-${h}Z`, beam(tint, 0.75), 0);
      draw(g, `M${dx - 4.6} 0L${dx - 4.6}-${h}L${dx + 4.6}-${h}L${dx + 4.6} 0Z`, 0.7, beam(tint, 0.95));
      for (let y = 4; y < h - 1; y += 4) box(g, dx - 3, -y, 2 + ((dx * y) % 4 + 4) % 4, 1, beam(tint, 0.9));
    }
    cube(g, -6, -36 - on * 1.4, 0.74 + on * 0.12, ink.red, 0.5 + since * 2);
  });
  const stair = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // The same runner at a node, reaching for the next one.
    const pts = [[-20, -10], [-4, -20], [13, -12], [20, -31], [-15, -33]];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [1, 4], [1, 3]]) draw(g, `M${pts[a].join(" ")}L${pts[b].join(" ")}`, 0.7, beam(ink.cyan, 0.75));
    draw(g, "M-20-8L-20 0M13-10L13 0", 0.5, beam(ink.cyan, 0.4));
    for (const [i, [px, py]] of pts.entries()) lamp(g, px, py, i === 1 ? 4 : 2.6, [ink.violet, ink.cyan, ink.sign, ink.red, ink.cyan][i], 1, i === 1 ? 12 : 8);
    const u = (since * 0.7) % 1;
    if (on > 0.02) for (const [a, b] of [[0, 1], [1, 3], [4, 1]]) disc(g, pts[a][0] + (pts[b][0] - pts[a][0]) * u, pts[a][1] + (pts[b][1] - pts[a][1]) * u, 1.3 * on, light ? `rgb(${ink.red})` : "#fff", 0);
    runner(g, 2.6, 0, 17, on * Math.sin(since * 6));
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      for (const [i, x] of [-22, -11, 0, 11, 22].entries()) (i < 4 && draw(g, `M${x} ${i % 2 ? -1.8 : -4.4}L${x + 11} ${i % 2 ? -4.4 : -1.8}`, 0.6, beam(ink.cyan, 0.7)), lamp(g, x, i % 2 ? -1.8 : -4.4, 1.7, TINTS[i % 3], 1, 7));
    },
    (g) => {
      const r = seeded(4);
      for (let i = 0; i < 13; i++) box(g, -25 + i * 4, -(1.6 + r() * 5), 3, 7, beam(TINTS[i % 5 ? 0 : 1], 0.85));
    },
    (g) => {
      draw(g, "M-26-1.4C-18-7-10 3 0-2.4C9-7 14 1 21-1.6", 1.3, c(ink.red, 0.9, 0.8));
      plate(g, 20, -3.4, 5.6, 3.4, 0.7, c(ink.line, 0.85, 0.3), 0.4);
      lamp(g, 22.8, -1.7, 0.7, ink.cyan, 1, 5);
    },
  ];
  return {
    beside,
    onPage: {
      things: [(g, x, on, since) => chair(g, x, on, since), vault, stair],
      edge: (g, x, i, aside) => {
        g.save();
        g.beginPath();
        g.rect(x + aside - 34, -15, 68, 15);
        g.clip();
        at(g, x + aside, 0, 1, () => lying[i % lying.length](g));
        g.restore();
      },
      bar: (g, x, big, i) => {
        if (i % 2 === 0) return cube(g, x, -7.6, big ? 0.92 : 0.8, ink.cyan, 0.5 + i);
        // A lock of light that somebody has talked into opening.
        at(g, x, 0, big ? 1 : 0.9, () => {
          const bright = light ? c(ink.violet, 0.95) : shine(ink.violet, 1);
          if (!light) glow(g, 0, -6, 13, ink.violet, 0.5);
          draw(g, "M-3.6-8L-3.6-11.6C-3.6-16 3.4-16 3.4-11.8", 1.5, bright);
          plate(g, -6, -8.4, 12, 8.4, 1.2, light ? c(ink.violet, 0.34) : shine(ink.violet, 0.34), 0);
          g.strokeStyle = bright;
          g.lineWidth = 0.9;
          g.stroke();
          disc(g, 0, -5, 1.3, bright, 0);
          draw(g, "M0-5L0-2.4", 1.1, bright);
        });
      },
      drifts: (i, size) => ({ half: 9, sway: 9, draw: (g, turn) => cube(g, 0, 0, 0.8 + size * 0.24, TINTS[i % 3], turn * TAU * 4 + i) }),
    },
  };
}
