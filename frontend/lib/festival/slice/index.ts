import { SCENE, backdrop } from "../backdrop";
import type { MakeCostume } from "../costume";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { fadeScene, worldCostume } from "../world";
import { sliceThings } from "./things";
import { sliceTools } from "./tools";

const PERIOD = 60;
const STREET = 176;
const RAIL = 160;
/** One bird sits down on the wires for each finished post. */
export const BIRDS = 16;

/** An ordinary afternoon in a small town by the sea. Each finished post is one more bird on the wires. */
export const slice: MakeCostume = (look, moving) => {
  const { light, tone, finished } = look;
  const things = sliceThings(look);
  const { ink, pens, white, dark, pane, bird, cat, vending, bicycle, fan, noodles, plane, house, tree, signalPost, person, leafy, bloom, sunflower, riceBall } = things;
  const { line, wash, form, draw, inside, disc, plate, at, lamp, label } = pens;
  const { aside, stamp, fadeLeft, stars } = backdrop(look);
  const settled = Math.min(BIRDS, finished);

  // ── The town ──
  const tower = (c: Pen, x: number, y: number, w: number, h: number, seed: number) => {
    // A summer cloud that stands taller than it is wide.
    const q = seeded(seed);
    const puffs: [number, number, number][] = [];
    for (let i = 0; i < 46; i++) {
      const v = q();
      const spread = w * (0.5 - 0.3 * v ** 0.7) * (0.75 + 0.4 * Math.sin(v * 7 + seed));
      puffs.push([x + (q() - 0.5) * 2 * spread, y - v * h, w * (0.09 + 0.08 * q()) * (1.1 - v * 0.3)]);
    }
    c.save();
    c.beginPath();
    c.rect(SCENE.left, 0, SCENE.width, y);
    c.clip();
    for (const [dx, dy, colour] of [
      [0, 0, light ? tone(0.34, ink.cloud) : tone(0.34, ink.cloud)],
      [-2.4, -2.6, light ? "#ffffff" : tone(0.52, ink.cloud)],
    ] as const) {
      c.fillStyle = colour;
      for (const [px, py, r] of puffs) {
        c.beginPath();
        c.arc(px + dx * (r / 6), py + dy * (r / 6), r * (dy ? 0.84 : 1), 0, TAU);
        c.fill();
      }
    }
    // The shade gathers under each step.
    c.fillStyle = light ? tone(0.2, ink.cloud) : tone(0.42, ink.cloud);
    for (const [px, py, r] of puffs) if (q() < 0.4) {
      c.beginPath();
      c.ellipse(px + r * 0.2, py + r * 0.5, r * 0.62, r * 0.24, 0, 0, TAU);
      c.fill();
    }
    c.restore();
  };
  const POLES = [[934, 24], [1086, 34], [1232, 28], [1392, 36]] as const;
  const pole = (c: Pen, x: number, top: number, foot: number, s = 1) => {
    plate(c, x - 1.8 * s, top, 3.6 * s, foot - top, 0.6, tone(light ? 0.5 : 0.44, ink.stone), 0.5);
    for (const [dy, w] of [[7, 13], [15, 10]]) {
      plate(c, x - w * s, top + dy * s, w * 2 * s, 1.8 * s, 0.4, tone(light ? 0.6 : 0.5, ink.stone), 0.45);
      for (const u of [-0.86, -0.4, 0.4, 0.86]) disc(c, x + u * w * s, top + dy * s - 1.2 * s, 1 * s, white, 0.35);
    }
    plate(c, x + 2.4 * s, top + 20 * s, 7 * s, 11 * s, 1.4, tone(light ? 0.4 : 0.44, ink.stone), 0.5);
  };
  /** The four wires, by which of them and how far along it. */
  const wire = (span: number, side: number, u: number): readonly [number, number] => {
    const [[x1, y1], [x2, y2]] = [POLES[span], POLES[span + 1]];
    const [a, b] = [x1 + side * 11, x2 + side * 11];
    return [a + (b - a) * u, y1 + 6 + (y2 - y1) * u + (side > 0 ? 10 : 8) * 4 * u * (1 - u) + (side > 0 ? 0 : 8)];
  };
  const PERCH: readonly (readonly [span: number, side: number, u: number])[] = [
    [1, 1, 0.3], [1, 1, 0.36], [1, 1, 0.54], [2, 1, 0.24], [1, -1, 0.44], [2, 1, 0.3], [0, 1, 0.8], [2, 1, 0.52], [1, 1, 0.6], [1, 1, 0.66], [2, -1, 0.4], [2, 1, 0.72], [0, 1, 0.72], [1, -1, 0.74], [2, -1, 0.47], [2, 1, 0.78],
  ];
  const train = (g: Pen, x: number, cars: number) => {
    for (let i = 0; i < cars; i++) at(g, x + i * 63, RAIL, 1, () => {
      const body = "M-30-3L-30-21C-30-24-28-25-26-25L26-25C28-25 30-24 30-21L30-3Z";
      form(g, body, tone(light ? 0.5 : 0.5, ink.wall), 0.65);
      inside(g, body, () => (plate(g, -31, -11, 62, 9, 0, wash(ink.teal, 0.76), 0), plate(g, -31, -12.6, 62, 1.2, 0, wash(ink.yellow, 0.9), 0)));
      draw(g, body, 0.65);
      plate(g, -27, -27, 54, 2.2, 1, tone(light ? 0.5 : 0.44, ink.stone), 0.45);
      if (!light) glow(g, 0, -17, 38, ink.lamp, 0.26);
      for (const u of [-26, -8, 2, 20]) plate(g, u, -21.6, 6.4, 7, 0.8, light ? "#e4f4fb" : `rgb(${ink.lamp})`, 0.45);
      for (const u of [-18, 11]) plate(g, u, -22, 7.4, 18.4, 0.6, light ? "#eef8fb" : "#fff0c6", 0.5);
      for (const u of [-23.4, -5, 4.6, 22.6]) disc(g, u, -16.6, 1.6, light ? tone(0.6, ink.line) : dark, 0);
      for (const u of [-22, -14, 14, 22]) disc(g, u, -1.8, 2, dark, 0.35);
      if (i === 0) label(g, "main", 0, -7.4, 4, "#fff");
      if (i === cars - 1) (lamp(g, 30, -8, 1.3, ink.yellow, 1, 14), plate(g, 27, -21.6, 3, 7, 0.4, light ? "#e4f4fb" : `rgb(${ink.lamp})`, 0.4));
    });
  };
  const CROSS = 1290;
  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, 140);
        G.addColorStop(0, tone(light ? 0.62 : 0.3, ink.sky));
        G.addColorStop(0.6, tone(light ? 0.3 : 0.4, light ? ink.sky : ink.dusk));
        G.addColorStop(1, tone(light ? 0.5 : 0.5, ink.dusk));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 240);
        if (!light) {
          stars(c, 150);
          glow(c, 1012, 40, 40, [255, 246, 220], 0.24);
          disc(c, 1012, 40, 8, tone(0.94, [255, 246, 220]), 0);
        }
        tower(c, 1180, 126, 150, 104, 3);
        tower(c, 1300, 128, 118, 66, 8);
        tower(c, 1060, 128, 96, 42, 12);
        // The sea, and a headland with a small lighthouse.
        c.fillStyle = tone(light ? 0.52 : 0.46, ink.sea);
        c.fillRect(SCENE.left, 118, SCENE.width, 60);
        for (let i = 0; i < 26; i++) draw(c, `M${900 + ((i * 97) % 420)} ${121 + ((i * 7) % 16)}l${6 + ((i * 5) % 12)} 0`, 0.7, light ? "rgba(255,255,255,.8)" : "rgba(210,220,255,.34)");
        form(c, "M880 120C910 108 950 106 984 112C1004 115 1020 118 1034 120Z", tone(light ? 0.4 : 0.36, ink.leaf), 0);
        // The hill, with houses all the way up.
        form(c, "M1230 172C1262 140 1300 116 1344 96C1380 80 1420 72 1450 70L1450 180L1230 180Z", tone(light ? 0.42 : 0.38, ink.leaf), 0.5);
        for (const [x, y, r] of [[1420, 74, 13], [1440, 76, 15], [1376, 92, 11], [1336, 106, 11], [1300, 122, 9]]) tree(c, x, y, r, x);
        house(c, 1396, 92, 24, 14, ink.roof, 3, 0.86);
        house(c, 1424, 98, 24, 15, ink.tile, 9, 0.9);
        house(c, 1352, 110, 25, 14, ink.tile, 5, 0.9);
        tree(c, 1390, 112, 11, 71);
        house(c, 1318, 128, 24, 14, ink.roof, 6, 0.94);
        house(c, 1382, 124, 30, 17, ink.roof, 7);
        house(c, 1420, 130, 28, 18, ink.roof, 21);
        for (const [x, y, r] of [[1352, 132, 10], [1414, 134, 10], [1298, 140, 9]]) tree(c, x, y, r, x + 1);
        house(c, 1346, 150, 32, 18, ink.tile, 14);
        house(c, 1398, 152, 34, 18, ink.tile, 11);
        // The bank under the line, and the line.
        form(c, "M700 156L1444 150L1444 236L700 236Z", tone(light ? 0.46 : 0.38, ink.grass), 0.5);
        const q = seeded(5);
        for (let i = 0; i < 90; i++) {
          const x = 880 + q() * 560;
          draw(c, `M${x.toFixed(0)} ${(168 + q() * 6).toFixed(0)}l${((q() - 0.5) * 2).toFixed(1)} -${(2 + q() * 3).toFixed(1)}`, 0.6, tone(light ? 0.7 : 0.54, ink.leaf));
        }
        plate(c, 700, RAIL - 1, 744, 5, 0, tone(light ? 0.4 : 0.36, ink.stone), 0);
        for (let x = 860; x < 1444; x += 7) plate(c, x, RAIL, 3, 2.4, 0.2, tone(light ? 0.7 : 0.5, ink.wood), 0);
        draw(c, `M700 ${RAIL}L1444 ${RAIL}`, 1.1);
        // The station. Everybody has been here.
        at(c, 1040, RAIL - 1, 1, () => {
          plate(c, -40, -5, 84, 6, 0.4, tone(light ? 0.36 : 0.36, ink.stone), 0.5);
          draw(c, "M-40-4L44-4", 1, wash(ink.yellow, 0.9));
          for (const dx of [-28, 0, 28]) plate(c, dx - 1.2, -30, 2.4, 25, 0.3, white, 0.45);
          plate(c, -26, -25, 26, 20, 0.3, tone(light ? 0.34 : 0.4, ink.wall), 0.45);
          plate(c, -22, -20, 7, 6, 0.4, pane, 0.4);
          plate(c, -12, -20, 7, 15, 0.4, tone(0.6, ink.wood), 0.4);
          form(c, "M-38-29L-32-36L36-36L42-29Z", wash(ink.tile, 0.62), 0.55);
          for (let u = -34; u < 40; u += 4) draw(c, `M${u} -29l1-7`, 0.25);
          plate(c, 6, -24, 27, 8.4, 0.8, white, 0.55);
          plate(c, 6, -17.4, 27, 1.8, 0, wash(ink.teal, 0.8), 0);
          label(c, "localhost", 19.5, -20.6, 4.3);
          plate(c, 8, -10, 16, 1.6, 0.4, wash(ink.teal, 0.8), 0.4);
          draw(c, "M10-8.4L10-5M22-8.4L22-5", 0.7);
          if (!light) for (const dx of [-14, 20]) lamp(c, dx, -28.4, 1.4, ink.lamp, 1, 16);
        });
        for (const [x, y, r] of [[968, 160, 14], [986, 160, 10], [1108, 160, 9]]) tree(c, x, y, r, x + 5, 0.6);
        // The street this side: a wall, a road, and the way over the line.
        form(c, `M${CROSS - 16} ${RAIL + 1}L${CROSS + 18} ${RAIL + 1}L${CROSS + 44} 236L${CROSS - 40} 236Z`, tone(light ? 0.26 : 0.3, ink.stone), 0);
        plate(c, 700, STREET + 6, 744, 60, 0, tone(light ? 0.26 : 0.3, ink.stone), 0);
        for (let x = 900; x < 1440; x += 30) plate(c, x, STREET + 15, 15, 1.4, 0, light ? "#fff" : "rgba(255,255,255,.3)", 0);
        draw(c, `M700 ${STREET + 6}L1444 ${STREET + 6}`, 0.5);
        for (const [x1, x2] of [[1118, 1240], [1346, 1444]]) {
          plate(c, x1, STREET - 9, x2 - x1, 15, 0.4, tone(light ? 0.34 : 0.36, ink.stone), 0.5);
          for (let v = 0; v < 3; v++) for (let x = x1 + (v % 2) * 6; x < x2; x += 12) draw(c, `M${x} ${STREET - 9 + v * 5}l0 5`, 0.3);
          plate(c, x1 - 1, STREET - 11, x2 - x1 + 2, 2.6, 0.6, tone(light ? 0.46 : 0.46, ink.stone), 0.45);
        }
        cat(c, 1160, STREET - 11, 0.78, ink.ginger);
        vending(c, 1364, STREET + 7, 0.86);
        // Two on the way home, and one who is late.
        person(c, 1196, STREET + 12, 1.04, ink.wall, ink.roof, light ? "#5b4438" : "#7a6460", ink.red);
        person(c, 1208, STREET + 12, 0.98, ink.wall, ink.roof, light ? "#2f3344" : "#4a5070", ink.teal);
        bicycle(c, 1412, STREET + 13, 0.8);
        draw(c, `M${1410} ${STREET - 7}L${1408} ${STREET + 3}`, 1.8, light ? tone(0.7, ink.roof) : tone(0.6, ink.roof));
        person(c, 1409, STREET - 0.4, 0.94, ink.pink, ink.roof, light ? "#7a4c34" : "#8f6a56");
        for (const [x, top] of POLES) pole(c, x, top, x === 1086 ? RAIL - 1 : STREET + 6);
        c.strokeStyle = light ? tone(0.72, ink.line) : tone(0.56, ink.line);
        c.lineWidth = 0.7;
        for (let s = 0; s < 3; s++) for (const side of [1, -1]) {
          c.beginPath();
          for (let i = 0; i <= 16; i++) c.lineTo(...wire(s, side, i / 16));
          c.stroke();
        }
        haze(c, 1180, 160, 120, 8, 0, tone(light ? 0.1 : 0.36, light ? ink.dusk : ink.lamp), 0.24);
        signalPost(c, CROSS - 26, STREET + 7, 0.94, 0);
        signalPost(c, CROSS + 30, STREET + 7, 0.94, 0);
        fadeScene(c, fadeLeft, 192);
      }),
    );
  const move = (g: Pen, t: number) => {
    const turn = t / PERIOD;
    // The train: it comes, it stops at the station, it goes on. Twice a minute.
    const v = moving ? (turn * 2) % 1 : 0.4;
    const ease = (u: number) => 1 - (1 - u) ** 3;
    const x = v < 0.25 ? 780 + ease(v / 0.25) * 232 : v < 0.5 ? 1012 : v < 0.86 ? 1012 + ((v - 0.5) / 0.36) ** 2.2 * 500 : 1600;
    const near = moving && v > 0.42 && v < 0.84;
    g.save();
    g.beginPath();
    g.rect(880, 120, 560, 46);
    g.clip();
    if (v < 0.86) {
      const away = Math.max(0, Math.min(1, (x - 860) / 110));
      g.globalAlpha = away;
      train(g, x - 4, 2);
      g.globalAlpha = 1;
    }
    g.restore();
    // Both gates of the crossing.
    const down = near ? Math.min(1, (v - 0.42) / 0.05, (0.84 - v) / 0.04) : 0;
    for (const side of [-1, 1]) {
      const px = side < 0 ? CROSS - 26 : CROSS + 30;
      if (near) for (const dx of [-3.4, 3.4]) lamp(g, px + dx * 0.94, STREET + 7 - 26.8 * 0.94, 2.1, ink.red, Math.sin(t * 7 + dx) > 0 ? 1 : 0.1, 13);
      at(g, px, STREET - 3, side < 0 ? 1 : -1, () => {
        plate(g, 0, -1, 30, 2, 0.6, wash(ink.yellow, 0.95), 0.4);
        for (let u = 4; u < 28; u += 8) plate(g, u, -1, 4, 2, 0, dark, 0);
      }, side * (1 - down) * 1.36);
    }
    PERCH.slice(0, settled).forEach(([span, side, u], i) => {
      const [bx, by] = wire(span, side, u);
      const hop = moving ? Math.max(0, Math.sin(turn * TAU * 9 + i * 2.3) - 0.93) * 40 : 0;
      bird(g, bx, by, 0.82, i, hop);
    });
    if (!light) for (let i = 0; i < 8; i++) lamp(g, 1130 + ((i * 41) % 150) + Math.sin(turn * TAU * 3 + i) * 6, 168 + Math.sin(turn * TAU * 4 + i * 2) * 5, 0.8, ink.yellow, Math.max(0, Math.sin(turn * TAU * 12 + i * 1.8)), 7);
    if (!moving) return;
    const p = (turn * 1.5 + 0.2) % 1;
    if (p < 0.5) {
      const w = p / 0.5;
      g.globalAlpha = Math.min(1, w * 8, (1 - w) * 8);
      plane(g, 1400 - w * 420, 96 - Math.sin(w * 5) * 16 - w * 20, 0.6, Math.PI + Math.cos(w * 5) * 0.2);
      g.globalAlpha = 1;
    }
  };

  return worldCostume(look, {
    period: PERIOD,
    beyond: sliceTools(look, things),
    avatarMargin: "0 10px 0 8px",
    scene: { still, movesIn: { x: 870, y: 0, w: 570, h: 192 }, move },
    fromHeader: {
      area: { x: 578, y: 0, w: 92, h: 50 },
      still: (g) => {
        // Wind chimes. Each one says something when the wind asks.
        for (const [x, y, colour, word, turn] of [[602, 8, ink.teal, "ping", 0.14], [642, 4, ink.pink, "pong", 0.08]] as const) {
          draw(g, `M${x} 0L${x} ${y}`, 0.7);
          form(g, `M${x - 9} ${y + 11}C${x - 11} ${y + 3} ${x - 5} ${y} ${x} ${y}C${x + 5} ${y} ${x + 11} ${y + 3} ${x + 9} ${y + 11}Z`, light ? `rgba(${colour},.3)` : `rgba(${colour},.36)`, 0.65);
          draw(g, `M${x - 7} ${y + 8}C${x - 7.6} ${y + 4} ${x - 5} ${y + 2.4} ${x - 3} ${y + 2}`, 1, "rgba(255,255,255,.95)");
          disc(g, x + 3, y + 6.6, 1.7, wash(colour, 0.9), 0);
          draw(g, `M${x} ${y + 3}L${x} ${y + 15}`, 0.5);
          disc(g, x, y + 13, 1.3, wash(ink.yellow, 1), 0.35);
          at(g, x, y + 15, 1, () => (plate(g, -4.2, 0, 8.4, 19, 0.4, white, 0.5), plate(g, -4.2, 15, 8.4, 4, 0.3, wash(colour, 0.6), 0), at(g, 0, 7.6, 1, () => label(g, word, 0, 0, 4.4), Math.PI / 2)), turn);
        }
      },
    },
    cards: {
      half: 21, tall: 36,
      things: [(g, x, on, since) => cat(g, x + 2, 0.4, 1.06, ink.ginger, on, since), (g, x, on, since) => vending(g, x - 2, 0.4, 0.98, on, since), (g, x, on, since) => bicycle(g, x, 0.4, 1.04, on, since), fan, noodles],
      edge: (g, box, x, i) => {
        // Grass in the joints, and daisies.
        const q = seeded(i * 19 + 4);
        const way = x > box.w / 2 ? -1 : 1;
        for (let k = 0; k < 12; k++) {
          const [dx, h] = [way * (24 + q() * 36), 3 + q() * 4.4];
          if (k % 5 === 0) {
            draw(g, `M${(x + dx).toFixed(1)} .4l0 -${h.toFixed(1)}`, 0.6, tone(0.6, ink.leaf));
            for (let p = 0; p < 6; p++) disc(g, x + dx + Math.cos((p / 6) * TAU) * 1.4, -h + Math.sin((p / 6) * TAU) * 1.4, 0.9, white, 0.25);
            disc(g, x + dx, -h, 0.9, wash(ink.yellow, 1), 0);
          } else draw(g, `M${(x + dx).toFixed(1)} .4q0-${(h * 0.6).toFixed(1)} ${((q() - 0.5) * 4).toFixed(1)} -${h.toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, q() < 0.6 ? ink.leaf : ink.grass));
        }
      },
    },
    tile: (g, box, i) => {
      // Morning glory has found the corner.
      const r = box.r;
      const d = `M0 ${r + 16}C-3 ${r + 6} 3 ${r} 0 ${r * 0.7}C2 0 ${r * 0.7} -2 ${r} 0C${r + 8} 3 ${r + 14} -3 ${r + 24} 0`;
      draw(g, d, 1.2, tone(light ? 0.7 : 0.56, ink.leaf));
      for (const [x, y, a, s] of [[-0.6, r + 11, -1.1, 5], [1, r + 3, 1.2, 4.4], [r * 0.5, 0.6, -0.4, 5], [r + 6, 1.4, 2.6, 4.6], [r + 13, -0.4, 0.2, 4.8], [r + 22, 0, 1.2, 4]]) leafy(g, x, y, s, a);
      bloom(g, r * 0.24, r * 0.3, 4.4, [ink.roof, ink.pink, ink.teal][i % 3]);
      bloom(g, r + 17, 0.4, 3.2, [ink.pink, ink.teal, ink.roof][i % 3]);
    },
    button: (g, x) => bird(g, x + 3, 0, 0.8, 1),
    bar: (g, x, big, i) => {
      if (i % 2) riceBall(g, x, 0.4, big ? 0.86 : 0.62);
      else for (const [k, dx] of [-8, 0, 9].entries()) if (big || k < 2) bird(g, x + dx, 0.2, big ? 0.9 : 0.72, k + i);
    },
    avatar: (g) => cat(g, 1, -16.4, 0.92, ink.ginger),
    rule: (g, w, q, i) => {
      // The line that runs along the coast, and the small train that is always nearly there.
      draw(g, `M4 2L${w - 4} 2`, 1.1);
      for (let x = 6; x < w - 5; x += 6) plate(g, x, 2.6, 2.8, 2, 0.2, tone(light ? 0.56 : 0.5, ink.wood), 0);
      const x = w * (0.3 + q() * 0.36);
      for (let k = 0; k < 2; k++) at(g, x + k * 31, 1.4, 0.48, () => {
        plate(g, -30, -25, 60, 22, 3, tone(light ? 0.44 : 0.5, ink.wall), 1);
        plate(g, -30, -12, 60, 8, 0, wash([ink.teal, ink.tile, ink.roof][i % 3], 0.8), 0.6);
        for (const u of [-25, -10, 5, 18]) plate(g, u, -21.4, 9, 7.4, 1, light ? "#e4f4fb" : `rgb(${ink.lamp})`, 0.7);
        for (const u of [-20, -12, 12, 20]) disc(g, u, -1.4, 2.4, dark, 0.5);
      });
      for (const u of [0.1, 0.88]) {
        const px = w * u;
        draw(g, `M${px} 2l0 -13M${px - 4} -9l8 0M${px - 3} -6.6l6 0`, 0.9);
      }
      g.strokeStyle = line;
      g.lineWidth = 0.4;
      g.beginPath();
      g.moveTo(w * 0.1, -9.4);
      g.quadraticCurveTo(w * 0.49, -1, w * 0.88, -9.4);
      if (w < 200) g.stroke();
    },
    ring: (g, R, share) => {
      // A station clock: its hand is where the reader is.
      const top = -Math.PI / 2;
      const wide = R > 24 ? 8 : 5.6;
      const band = (from: number, to: number, colour: string) => {
        g.beginPath();
        g.arc(0, 0, R + 1.6, from, to);
        g.arc(0, 0, R + 1.6 - wide, to, from, true);
        g.fillStyle = colour;
        g.fill();
      };
      band(0, TAU, white);
      if (share > 0.01) band(top, top + TAU * Math.min(0.999, share), wash(ink.teal, 0.66));
      for (const [r, lw] of [[R + 2.4, 1.6], [R + 1.6 - wide, 0.6]]) {
        g.strokeStyle = line;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      const n = R > 24 ? 60 : 24;
      for (let i = 0; i < n; i++) {
        const long = i % 5 === 0;
        at(g, 0, 0, 1, () => draw(g, `M0 ${-R - 1}l0 ${long ? wide * 0.5 : wide * 0.26}`, long ? 1.3 : 0.5, light ? line : dark), (i / n) * TAU);
      }
      at(g, 0, 0, 1, () => (draw(g, `M0 ${-R - 1}L0 ${-R - 1 + wide}`, 2, wash(ink.red, 1)), disc(g, 0, -R - 1 + wide, 1.7, wash(ink.red, 1), 0)), share * TAU);
    },
    tools: (g, R) => {
      // A bicycle wheel, its mudguard and a bell.
      g.strokeStyle = dark;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, R + 1.6, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? "#fff" : white;
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(0, 0, R + 0.4, 0, TAU);
      g.stroke();
      for (const [w, colour] of [[4.4, line], [3.2, wash(ink.teal, 0.9)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, R + 6, Math.PI * 1.06, Math.PI * 1.86);
        g.stroke();
      }
      at(g, (R + 6) * 0.88, -(R + 6) * 0.5, 1, () => (lamp(g, 0, 0, 3, ink.yellow, 1, 14), disc(g, 0, 0, 3, wash(ink.yellow, 0.95), 0.55)));
      disc(g, (R + 1.6) * -0.7, (R + 1.6) * 0.7, 1.4, white, 0.4);
    },
    footer: (g, { right, field }) => {
      // Left: the corner shop's wall. Right: a house, its washing, and the poles.
      plate(g, -4, -20, 104, 21, 0.4, tone(light ? 0.3 : 0.34, ink.stone), 0.6);
      for (let v = 0; v < 4; v++) for (let x = (v % 2) * 8; x < 100; x += 16) draw(g, `M${x} ${-20 + v * 5.4}l0 5.4M-4 ${-20 + v * 5.4}L100 ${-20 + v * 5.4}`, 0.35);
      plate(g, -4, -23, 106, 3.4, 0.6, tone(light ? 0.42 : 0.44, ink.stone), 0.55);
      cat(g, 62, -23, 1.1, ink.ginger);
      cat(g, 26, -23, 0.9, ink.stone);
      vending(g, 122, 0, 1.24);
      bicycle(g, 166, 0, 1.16);
      sunflower(g, 200, 0, 38, 4);
      sunflower(g, 211, 0, 29, 5);
      const x = right(1346);
      const tall = [right(1196), right(1432)] as const;
      for (const px of tall) pole(g, px, -96, 0, 0.92);
      g.strokeStyle = tone(0.7, ink.line);
      g.lineWidth = 0.7;
      const hang = (u: number, dy: number): readonly [number, number] => [tall[0] + (tall[1] - tall[0]) * u, -90 + dy + 15 * 4 * u * (1 - u)];
      for (const dy of [0, 8]) {
        g.beginPath();
        for (let i = 0; i <= 20; i++) g.lineTo(...hang(i / 20, dy));
        g.stroke();
      }
      for (const [i, u] of [0.2, 0.25, 0.42, 0.7, 0.75].entries()) bird(g, ...hang(u, 0), 1, i);
      // The house: a door that slides, a porch, and a roof of tiles.
      plate(g, x - 34, -27, 68, 27, 0, tone(light ? 0.36 : 0.4, ink.wall), 0.6);
      for (const dx of [-29, -15, 5, 19]) {
        plate(g, x + dx, -21, 12, 17, 0.4, light ? tone(0.24, ink.sky) : `rgba(${ink.lamp},.86)`, 0.5);
        draw(g, `M${x + dx + 6} -21l0 17M${x + dx} -13l12 0`, 0.35);
      }
      plate(g, x - 40, -4, 80, 2.4, 0.4, wash(ink.wood, 0.8), 0.5);
      for (const dx of [-37, 36]) plate(g, x + dx - 1, -27, 2.4, 27, 0.2, wash(ink.wood, 0.9), 0.4);
      form(g, `M${x - 46} -26L${x - 26} -47L${x + 26} -47L${x + 46} -26Z`, wash(ink.roof, 0.7), 0.65);
      for (let u = -42; u < 44; u += 5) draw(g, `M${x + u} -26L${(x + u * 0.58).toFixed(1)} -47`, 0.35);
      for (const v of [-31, -36, -41]) draw(g, `M${x - 46 - (v + 26) * -0.95} ${v}L${x + 46 + (v + 26) * -0.95} ${v}`, 0.3);
      plate(g, x - 28, -49, 56, 3, 1, wash(ink.roof, 0.9), 0.5);
      // Two people who have nowhere to be.
      for (const [dx, colour, hair] of [[-8, ink.pink, light ? "#6a4636" : "#83665a"], [3, ink.teal, light ? "#2f3344" : "#4a5070"]] as const) {
        form(g, `M${x + dx - 3.4} -4C${x + dx - 3.8} -11 ${x + dx + 3.8} -11 ${x + dx + 3.4} -4Z`, wash(colour, 0.76), 0.45);
        draw(g, `M${x + dx - 1.4} -3l0 3M${x + dx + 1.4} -3l0 3`, 1.4, light ? "#f0cba8" : "#c9a48a");
        disc(g, x + dx, -12.6, 2.8, light ? "#f0cba8" : "#c9a48a", 0.4);
        form(g, `M${x + dx - 3} -12.4C${x + dx - 3.4} -17 ${x + dx + 3.4} -17 ${x + dx + 3} -12.4C${x + dx + 1.4} -14 ${x + dx - 1.4} -14 ${x + dx - 3} -12.4Z`, hair, 0.35);
      }
      // Washing on a line.
      const y = -24;
      const [a, b] = [right(1226), right(1294)];
      for (const px of [a, b]) draw(g, `M${px} 0L${px} ${y - 3}`, 1.2, wash(ink.wood, 1));
      draw(g, `M${a} ${y}L${b} ${y}`, 0.7);
      form(g, `M${a + 6} ${y}l14 0l1 15l-16 0Z`, white, 0.5);
      form(g, `M${a + 26} ${y}l3 0q2 2.4 4 0l3 0l4 5l-3 2l-1.4-1.6l0 10l-9 0l0-10l-1.4 1.6l-3-2Z`, wash(ink.teal, 0.66), 0.5);
      label(g, "git", a + 31, y + 9, 3.4, "#fff");
      form(g, `M${a + 44} ${y}l3.4 0l0 7l2.6 2l-1 1.8l-5-2Z`, wash(ink.red, 0.8), 0.45);
      form(g, `M${a + 55} ${y}l7 0l0 11l-7 0Z`, wash(ink.yellow, 0.7), 0.45);
      for (const [dx, h] of [[1394, 40], [1406, 31], [1416, 44]]) sunflower(g, right(dx), 0, h, 4);
      signalPost(g, right(1168), 0, 1.16, 0);
      if (field) for (const [i, dx] of [-34, -25, -10].entries()) bird(g, field.x + field.w + dx, field.y + 0.2, 0.96, i + 1);
    },
    bars: (g, bar, i) => {
      // A tall day has a plant on its roof.
      const x = bar.x + bar.w / 2;
      form(g, `M${x - 3.6} ${bar.y - 4.4}L${x + 3.6} ${bar.y - 4.4}L${x + 2.6} ${bar.y}L${x - 2.6} ${bar.y}Z`, wash(ink.tile, 0.9), 0.4);
      for (const a of [-0.7, 0, 0.7]) leafy(g, x, bar.y - 4.4, 4.4, a);
      bloom(g, x, bar.y - 9, 2.4, [ink.pink, ink.roof, ink.yellow][i % 3]);
    },
    air: {
      count: 16, rounds: 1, rises: true,
      draw: (g, x, y, i, size, turn) => {
        const sway = x + Math.sin(turn * TAU * 4 + i) * 8;
        if (!light) return lamp(g, sway, y, 0.9 + size * 0.4, ink.yellow, 0.3 + 0.7 * Math.max(0, Math.sin(turn * TAU * 10 + i * 2)), 8);
        // A dandelion's seed.
        at(g, sway, y, 0.8 + size * 0.5, () => {
          draw(g, "M0 5L0-1", 0.5);
          for (let k = -3; k <= 3; k++) draw(g, `M0-1L${(k * 1.3).toFixed(1)} ${(-5 + Math.abs(k) * 0.7).toFixed(1)}`, 0.35);
          disc(g, 0, 5, 0.7, wash(ink.wood, 1), 0);
        }, Math.sin(turn * TAU * 3 + i) * 0.4);
      },
    },
  });
};
