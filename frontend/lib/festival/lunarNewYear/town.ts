import { today } from "../../festivals";
import { SCENE, backdrop } from "../backdrop";
import { branches, type Pt } from "../branches";
import { TAU, glow, seeded, smooth, type Look, type Pen, type Rand } from "../look";
import { phase } from "../moon";
import { moonOfTheYear } from "./calendar";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
import { plum } from "./plum";

/** Where the canal's quay is, and where the count tiles stand in front of the water. */
const QUAY = 152;
/** The houses along the canal: left edge, width, height to the eaves, how many steps their gables have, and whether they stand a row back. */
const HOUSES: [x: number, w: number, h: number, back?: boolean][] = [
  [1006, 40, 30, true], [1078, 46, 34, true], [1176, 50, 40, true], [1262, 44, 38, true], [1352, 56, 46, true],
  [972, 48, 24], [1120, 58, 31], [1188, 46, 26], [1240, 62, 35], [1308, 44, 28], [1356, 74, 38],
];
/** Lanterns under the eaves are always lit; the ones on the cords over the canal come one for each post a reader finishes. */
export const ON_CORDS = 16;
const CORDS: [Pt, Pt, number, number][] = [
  [[984, 99], [1124, 90], 9, 5],
  [[1124, 90], [1262, 84], 10, 6],
  [[1262, 84], [1410, 80], 9, 5],
];

/** A canal town in the south of China on New Year's Eve: white walls with stepped gables, a round-arched bridge, and a plum tree in flower. */
export function town(look: Look) {
  const { light, tone, ground, finished } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars, mist } = backdrop(look);
  const { wall, tile, stone, water, lamp, bark, red, gold } = lunarInks(look);
  const { limb } = branches(look);
  const { hang } = lanterns(look);
  const { cluster, petal, twig, bud } = plum(look);
  const lit = light ? tone(0.5, [176, 150, 128]) : "rgb(255,206,132)";
  const roofInk = tone(light ? 0.86 : 0.4, tile);
  const roofEdge = tone(light ? 0.46 : 0.62, tile);
  let hooks: Pt[] = [];

  /** Hills as an ink painter washes them in: darkest along the top, gone in the mist below. */
  const hills = (g: Pen) => {
    const ridge = (points: number[][], strength: number, foot: number) => {
      const top = Math.min(...points.map(([, y]) => y));
      const G = g.createLinearGradient(0, top, 0, foot);
      const ink = light ? [92, 120, 146] : [128, 152, 190];
      G.addColorStop(0, tone(strength, ink));
      G.addColorStop(1, ground);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(points[0][0], foot);
      points.forEach(([x, y], i) => {
        if (!i) return g.lineTo(x, y);
        const [px, py] = points[i - 1];
        g.bezierCurveTo(px + (x - px) * 0.45, py, x - (x - px) * 0.45, y, x, y);
      });
      g.lineTo(points[points.length - 1][0], foot);
      g.fill();
    };
    ridge([[770, 150], [820, 112], [852, 120], [890, 66], [926, 96], [962, 78], [1010, 122], [1062, 92], [1110, 74], [1160, 118], [1220, 96], [1290, 70], [1360, 110], [1450, 84]], light ? 0.17 : 0.13, 156);
    mist(g, 112, 16, light ? 0.6 : 0.5);
    ridge([[770, 156], [812, 138], [850, 104], [882, 116], [918, 98], [960, 130], [1010, 118], [1060, 134], [1120, 112], [1190, 130], [1450, 120]], light ? 0.28 : 0.2, 160);
    // Fine strokes down the slopes, as with a dry brush.
    const q = seeded(18);
    g.lineWidth = 0.45;
    for (let i = 0; i < 70; i++) {
      const x = 830 + q() * 130;
      const y = 106 + Math.abs(x - 890) * 0.24 + q() * 18;
      g.globalAlpha = 0.12 + q() * 0.2;
      g.strokeStyle = tone(light ? 0.5 : 0.4, light ? [92, 120, 146] : [150, 174, 210]);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (x - 880) * 0.09, y + 5 + q() * 10);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  /** A sloping tiled roof from x0 to x1: rows of tiles, a ridge that lifts at both ends, eaves with round tile ends. */
  const roof = (g: Pen, x0: number, x1: number, eaves: number, high: number, strength: number) => {
    const over = 3;
    g.globalAlpha = strength;
    g.fillStyle = roofInk;
    g.beginPath();
    g.moveTo(x0 - over, eaves);
    g.quadraticCurveTo(x0 + 2, eaves - high * 0.4, x0 + 4, eaves - high);
    g.lineTo(x1 - 4, eaves - high);
    g.quadraticCurveTo(x1 - 2, eaves - high * 0.4, x1 + over, eaves);
    g.closePath();
    g.fill();
    g.strokeStyle = roofEdge;
    g.lineWidth = 0.4;
    g.beginPath();
    for (let x = x0 + 1; x < x1; x += 2.6) {
      const lean = ((x - (x0 + x1) / 2) / (x1 - x0)) * 4;
      g.moveTo(x - lean * 0.6, eaves - high + 0.6);
      g.lineTo(x + lean * 0.4, eaves - 0.4);
    }
    g.stroke();
    g.fillStyle = roofEdge;
    for (let x = x0 - over + 1; x < x1 + over; x += 2.6) {
      g.beginPath();
      g.arc(x, eaves + 0.1, 0.7, 0, TAU);
      g.fill();
    }
    g.strokeStyle = roofInk;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x0 + 0.6, eaves - high - 2.4);
    g.quadraticCurveTo(x0 + 5, eaves - high - 0.6, (x0 + x1) / 2, eaves - high - 0.5);
    g.quadraticCurveTo(x1 - 5, eaves - high - 0.6, x1 - 0.6, eaves - high - 2.4);
    g.stroke();
    g.globalAlpha = 1;
  };
  /** The wall at a house's side, stepped like a horse's head, each step with its own small roof. */
  const gable = (g: Pen, x: number, foot: number, eaves: number, high: number, side: number, strength: number) => {
    const steps = 3;
    g.globalAlpha = strength;
    for (let i = 0; i < steps; i++) {
      const top = eaves - high - 4 + (i * (high + 5)) / steps;
      const from = x + side * (i * 5.4 - 2.6);
      const left = Math.min(from, from + side * 5.6);
      g.fillStyle = tone(light ? 0.62 - i * 0.04 : 0.3, wall);
      g.fillRect(left, top, 5.6, foot - top);
      g.fillStyle = roofInk;
      g.beginPath();
      g.moveTo(left - 1.4, top + 0.6);
      g.quadraticCurveTo(left + 2.8, top - 1.6, left + 7, top - (side > 0 ? 1.6 : -0.2));
      g.lineTo(left + 6.4, top + 1.2);
      g.lineTo(left - 1, top + 1.6);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  const house = (g: Pen, q: Rand, x: number, w: number, h: number, back = false) => {
    const foot = QUAY - (back ? 5 : 0);
    const eaves = foot - h;
    const strength = back ? (light ? 0.62 : 0.7) : 1;
    const high = back ? 9 : 10;
    const G = g.createLinearGradient(0, eaves, 0, foot);
    G.addColorStop(0, tone((light ? 0.5 : 0.28) * strength, wall));
    G.addColorStop(1, tone((light ? 0.78 : 0.2) * strength, wall));
    g.fillStyle = G;
    g.fillRect(x, eaves - 1, w, h + 1);
    if (light) {
      g.strokeStyle = tone(0.3 * strength, tile);
      g.lineWidth = 0.4;
      g.strokeRect(x + 0.2, eaves, w - 0.4, h);
    }
    roof(g, x, x + w, eaves, high, strength);
    gable(g, x, foot, eaves, high, 1, strength);
    if (w > 50) gable(g, x + w, foot, eaves, high, -1, strength);
    // Damp has drawn on the whitewash.
    g.strokeStyle = tone(light ? 0.36 : 0.14, tile);
    g.lineWidth = 0.4;
    g.globalAlpha = 0.5;
    for (let i = 0; i < 7; i++) {
      const a = x + 4 + q() * (w - 8);
      g.beginPath();
      g.moveTo(a, foot - q() * 6);
      g.lineTo(a + q() - 0.5, foot - 2 - q() * 9);
      g.stroke();
    }
    g.globalAlpha = 1;
    if (back) {
      for (let a = x + 20; a < x + w - 8; a += 11) {
        g.fillStyle = q() < 0.6 ? lit : tone(light ? 0.4 : 0.1, tile);
        g.globalAlpha = light ? 0.6 : 0.62;
        g.fillRect(a, eaves + 5, 4, 5);
        g.globalAlpha = 1;
      }
      return;
    }
    // A door with couplets of red paper beside it, and lattice windows.
    const door = x + w * (w > 50 ? 0.5 : 0.62);
    const dark = tone(light ? 0.74 : 0.12, light ? [92, 66, 56] : [120, 110, 120]);
    g.fillStyle = dark;
    g.fillRect(door - 4, foot - 14, 8, 14);
    g.fillStyle = lit;
    g.globalAlpha = light ? 0.34 : 0.9;
    g.fillRect(door - 3, foot - 12.6, 2.6, 12.6);
    g.fillRect(door + 0.4, foot - 12.6, 2.6, 12.6);
    g.globalAlpha = 1;
    g.fillStyle = tone(light ? 0.86 : 0.7, red);
    g.fillRect(door - 6.4, foot - 13, 1.7, 9.6);
    g.fillRect(door + 4.7, foot - 13, 1.7, 9.6);
    g.fillRect(door - 4, foot - 16.4, 8, 1.7);
    g.fillStyle = tone(0.86, gold);
    for (let i = 0; i < 4; i++) {
      g.fillRect(door - 5.9, foot - 12 + i * 2.2, 0.7, 0.9);
      g.fillRect(door + 5.2, foot - 12 + i * 2.2, 0.7, 0.9);
    }
    const lattice = (a: number, b: number, W: number, H: number) => {
      if (!light) glow(g, a + W / 2, b + H / 2, 13, lamp, 0.2);
      g.fillStyle = lit;
      g.fillRect(a, b, W, H);
      g.strokeStyle = dark;
      g.lineWidth = 0.5;
      g.strokeRect(a, b, W, H);
      g.lineWidth = 0.35;
      g.beginPath();
      for (let i = 1; i < 4; i++) {
        g.moveTo(a + (W * i) / 4, b);
        g.lineTo(a + (W * i) / 4, b + H);
      }
      g.moveTo(a, b + H * 0.36);
      g.lineTo(a + W, b + H * 0.36);
      g.moveTo(a, b + H * 0.68);
      g.lineTo(a + W, b + H * 0.68);
      g.stroke();
    };
    const sill = foot - Math.min(12, h * 0.42) - 2;
    lattice(door - 17, sill, 6.6, 6.6);
    if (w > 50) lattice(door + 10.6, sill, 6.6, 6.6);
    if (h > 30) {
      lattice(door - 9, eaves + 4, 7, 6);
      lattice(door + 2, eaves + 4, 7, 6);
    }
    // Two small lanterns under the eaves.
    for (const side of [-1, 1]) hang(g, door + side * 13.8, eaves + 1, 1.2, 0.27, 0, 1);
  };

  /** A single round arch of cut stone, its foot in the water on both banks. */
  const bridge = (g: Pen, x: number, foot: number) => {
    const half = 46;
    const high = 26;
    const deck = (u: number) => foot - 5 - high * Math.cos((u * Math.PI) / 2) ** 1.25;
    const face = tone(light ? 0.5 : 0.27, stone);
    const seam = tone(light ? 0.78 : 0.13, stone);
    g.fillStyle = face;
    g.beginPath();
    g.moveTo(x - half, foot + 1);
    for (let u = -1; u <= 1.001; u += 0.05) g.lineTo(x + u * half, deck(u));
    g.lineTo(x + half, foot + 1);
    g.arc(x, foot + 1, 17, 0, Math.PI, true);
    g.closePath();
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = seam;
    g.lineWidth = 0.4;
    g.globalAlpha = 0.6;
    g.beginPath();
    for (let y = foot - 1; y > foot - 30; y -= 4) {
      g.moveTo(x - half, y);
      g.lineTo(x + half, y);
      for (let a = x - half + ((foot - y) % 8); a < x + half; a += 9) {
        g.moveTo(a, y);
        g.lineTo(a, y - 4);
      }
    }
    g.stroke();
    g.restore();
    g.globalAlpha = 1;
    g.strokeStyle = tone(light ? 0.7 : 0.44, stone);
    g.lineWidth = 1.7;
    g.beginPath();
    g.arc(x, foot + 1, 18, Math.PI, TAU);
    g.stroke();
    g.strokeStyle = face;
    g.lineWidth = 0.4;
    g.beginPath();
    for (let i = 1; i < 14; i++) {
      const a = Math.PI + (i / 14) * Math.PI;
      g.moveTo(x + Math.cos(a) * 17, foot + 1 + Math.sin(a) * 17);
      g.lineTo(x + Math.cos(a) * 19, foot + 1 + Math.sin(a) * 19);
    }
    g.stroke();
    // The parapet: posts with small round heads.
    g.strokeStyle = g.fillStyle = tone(light ? 0.62 : 0.46, stone);
    g.lineWidth = 0.9;
    g.beginPath();
    for (let u = -1; u <= 1.001; u += 0.05) g.lineTo(x + u * half, deck(u) - 4.4);
    g.stroke();
    g.lineWidth = 0.5;
    g.beginPath();
    for (let u = -1; u <= 1.001; u += 0.05) g.lineTo(x + u * half, deck(u));
    g.stroke();
    for (let i = -5; i <= 5; i++) {
      const u = i / 5;
      const y = deck(u);
      g.fillRect(x + u * half - 0.6, y - 6, 1.2, 6);
      g.beginPath();
      g.arc(x + u * half, y - 6.4, 1, 0, TAU);
      g.fill();
    }
  };

  const buildings = (g: Pen) => {
    const q = seeded(7);
    HOUSES.forEach(([x, w, h, back]) => house(g, q, x, w, h, back));
  };
  const far = (g: Pen) => {
    if (light) {
      stamp(g, sky([186, 206, 226], 0.56));
      cloud(g, 1070, 30, 44, 0.8);
      cloud(g, 906, 46, 30, 0.6);
    } else {
      stars(g, 54);
      const grown = moonOfTheYear(today());
      g.save();
      g.translate(958, 40);
      g.rotate(0.45);
      glow(g, 0, 0, 52, [244, 226, 200], 0.08 + 0.12 * grown);
      phase(g, 0, 0, 12, grown, tone(0.84, [248, 236, 212]), tone(0.045, [200, 200, 220]));
      g.restore();
    }
    stamp(
      g,
      aside((p) => {
        hills(p);
        fadeLeft(p, 780, 930);
      }),
    );
    stamp(
      g,
      aside((p) => {
        mist(p, 140, 14, light ? 0.72 : 0.6);
        buildings(p);
        fadeLeft(p, 900, 1000);
      }),
    );
    // The canal, with the town standing on its head in it.
    const mirrored = aside((p) => {
      p.translate(0, QUAY * 2 + 6);
      p.scale(1, -1);
      buildings(p);
      bridge(p, BRIDGE, QUAY + 2);
    });
    stamp(
      g,
      aside((p) => {
        const G = p.createLinearGradient(0, QUAY, 0, QUAY + 100);
        G.addColorStop(0, tone(light ? 0.34 : 0.2, water));
        G.addColorStop(0.4, tone(light ? 0.2 : 0.12, water));
        G.addColorStop(1, ground);
        p.fillStyle = G;
        p.fillRect(760, QUAY, SCENE.sheet, 110);
        p.save();
        p.beginPath();
        p.rect(700, QUAY + 3, 740, 60);
        p.clip();
        p.globalAlpha = light ? 0.3 : 0.42;
        stamp(p, mirrored);
        p.restore();
        const q = seeded(44);
        for (let i = 0; i < 190; i++) {
          const y = QUAY + 4 + q() ** 1.5 * 64;
          const long = 8 + q() * 44;
          const x = 790 + q() * 650;
          p.globalAlpha = 0.3 + q() * 0.4;
          p.strokeStyle = q() < 0.45 ? (light ? "#fff" : tone(0.36, [180, 200, 236])) : tone(light ? 0.36 : 0.1, water);
          p.lineWidth = 0.5 + q() * 0.5;
          p.beginPath();
          p.moveTo(x, y);
          p.lineTo(x + long, y);
          p.stroke();
        }
        p.globalAlpha = 1;
        fadeLeft(p, 800, 960);
      }),
    );
    // The quay: a course of stone, with steps down to the water.
    stamp(
      g,
      aside((p) => {
        p.fillStyle = tone(light ? 0.42 : 0.24, stone);
        p.fillRect(960, QUAY - 1, 480, 4);
        p.strokeStyle = tone(light ? 0.72 : 0.12, stone);
        p.lineWidth = 0.4;
        p.beginPath();
        for (let x = 964; x < 1440; x += 11) {
          p.moveTo(x, QUAY - 1);
          p.lineTo(x, QUAY + 3);
        }
        p.stroke();
        for (const x of [1178, 1300])
          for (let i = 0; i < 3; i++) {
            p.fillStyle = tone(light ? 0.5 - i * 0.06 : 0.32 - i * 0.05, stone);
            p.fillRect(x - i * 2, QUAY + 1 + i * 2, 12 + i * 4, 2);
          }
        fadeLeft(p, 930, 1010);
      }),
    );
    bridge(g, BRIDGE, QUAY + 2);
  };
  const BRIDGE = 1088;

  /** The plum tree: old wood that turns at every joint, in flower while it is still bare. */
  const tree = (g: Pen) => {
    const q = seeded(12);
    const r = seeded(4);
    const wood = tone(light ? 0.84 : 0.38, bark);
    const thin = tone(light ? 0.44 : 0.22, bark);
    const behind = limb(g, [[1470, -20], [1404, 8], [1366, 2], [1318, 20], [1282, 12]], 7, 1, thin, r);
    for (let i = 8; i < behind.length; i += 7) cluster(g, q, behind[i][0], behind[i][1] + (q() - 0.5) * 8, 3, 3, 7, light ? 0.55 : 0.42);
    const main: Pt[] = [[1478, 104], [1430, 74], [1404, 78], [1372, 42], [1330, 48], [1300, 24], [1256, 34], [1224, 18], [1190, 26]];
    const bough = limb(g, main, 15, 1.3, wood, r);
    const shoots: [Pt, Pt[]][] = [
      [main[2], [[1404, 78], [1392, 100], [1366, 104]]],
      [main[3], [[1372, 42], [1376, 16], [1360, -6]]],
      [main[4], [[1330, 48], [1318, 66], [1296, 66]]],
      [main[5], [[1300, 24], [1292, 6], [1274, -4]]],
      [main[6], [[1256, 34], [1244, 52], [1224, 54]]],
      [main[7], [[1224, 18], [1214, 4], [1196, -2]]],
    ];
    for (const [, points] of shoots) {
      const line = limb(g, points, 3.4, 0.7, wood, r);
      const [x, y] = points[2];
      const [px, py] = points[1];
      twig(g, x, y, Math.atan2(y - py, x - px), 26 + q() * 14, Math.round(x), { R: 3.8, w: 1, many: 1 });
      for (let i = 9; i < line.length; i += 6) cluster(g, q, line[i][0], line[i][1], 2 + Math.floor(q() * 2), 4, 5);
    }
    twig(g, 1190, 26, Math.PI - 0.1, 44, 5, { R: 4, w: 1.3 });
    for (let i = 22; i < bough.length - 2; i += 6) if (q() < 0.74) cluster(g, q, bough[i][0] + (q() - 0.5) * 6, bough[i][1] + (q() - 0.4) * 8, 2 + Math.floor(q() * 3), 4.5, 8);
    for (let i = 12; i < bough.length; i += 9) bud(g, bough[i][0], bough[i][1] - 5, 1.5);
    hooks = [[1366, 104], [1296, 66], [1224, 54]];
  };

  /** A lantern on a cord, once the reader has finished that many posts. */
  const hungFor = Math.min(ON_CORDS, finished);
  const cords = (g: Pen, t: number) => {
    const q = (t / 6) * TAU;
    let next = 0;
    // The cords are tied to bamboo poles that stand behind the roofs.
    g.strokeStyle = tone(light ? 0.6 : 0.34, bark);
    g.lineWidth = 0.9;
    g.beginPath();
    for (const [x, y] of [CORDS[0][0], CORDS[0][1], CORDS[1][1], CORDS[2][1]]) {
      g.moveTo(x, y - 3);
      g.lineTo(x, y + 14);
    }
    g.stroke();
    for (const [[x0, y0], [x1, y1], sag, count] of CORDS) {
      const at = (u: number): Pt => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 4 * sag * u * (1 - u)];
      g.strokeStyle = tone(light ? 0.6 : 0.36, tile);
      g.lineWidth = 0.5;
      g.beginPath();
      for (let i = 0; i <= 24; i++) g.lineTo(...at(i / 24));
      g.stroke();
      for (let i = 0; i < count; i++) {
        const [x, y] = at((i + 0.5) / count);
        const place = next++;
        // They come in no order a reader would notice, so the town fills evenly.
        if ((place * 7) % ON_CORDS >= hungFor) continue;
        hang(g, x, y, 1.4, 0.44, Math.sin(q + place * 0.9) * 0.05, 1);
      }
    }
  };
  /** A boat with a woven awning and one small lantern, rowed slowly along the canal. */
  const boat = (g: Pen, x: number, y: number, rock: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(rock);
    const hull = tone(light ? 0.86 : 0.42, light ? [70, 58, 56] : [176, 150, 140]);
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(-25, -4.4);
    g.quadraticCurveTo(-16, 0.4, 0, 0.6);
    g.quadraticCurveTo(16, 0.4, 25, -4.8);
    g.quadraticCurveTo(18, 3.6, 0, 3.8);
    g.quadraticCurveTo(-18, 3.6, -25, -4.4);
    g.fill();
    g.strokeStyle = tone(light ? 0.4 : 0.5, bark);
    g.lineWidth = 0.4;
    g.stroke();
    for (const [a, w] of [[-9, 11], [2, 12]]) {
      g.fillStyle = tone(light ? 0.7 : 0.36, tile);
      g.beginPath();
      g.moveTo(a, 0.6);
      g.bezierCurveTo(a, -11, a + w, -11, a + w, 0.6);
      g.fill();
      g.strokeStyle = tone(light ? 0.36 : 0.44, tile);
      g.lineWidth = 0.35;
      for (let i = 1; i < 5; i++) {
        g.beginPath();
        g.moveTo(a + (w * i) / 5, 0.6);
        g.lineTo(a + (w * i) / 5, -8 * Math.sin((i / 5) * Math.PI) ** 0.6);
        g.stroke();
      }
    }
    // The boatman, in a wide straw hat, with his oar astern.
    g.strokeStyle = tone(light ? 0.6 : 0.46, bark);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(19, -8);
    g.lineTo(31, 3.4);
    g.stroke();
    g.fillStyle = tone(light ? 0.8 : 0.4, [70, 96, 132]);
    g.beginPath();
    g.moveTo(15.4, -0.8);
    g.quadraticCurveTo(15.6, -9.6, 18, -10);
    g.quadraticCurveTo(20.8, -9.4, 20.8, -0.8);
    g.fill();
    g.fillStyle = tone(light ? 0.6 : 0.62, [206, 172, 112]);
    g.beginPath();
    g.moveTo(13.4, -11.2);
    g.quadraticCurveTo(18, -16.6, 22.8, -11.2);
    g.quadraticCurveTo(18, -9.8, 13.4, -11.2);
    g.fill();
    g.restore();
    hang(g, x - 13, y - 9, 1, 0.3, rock * 2, 1);
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    // Light from the windows on the water.
    const e = seeded(4);
    for (let i = 0; i < 44; i++) {
      const x = 990 + e() * 440;
      const y = QUAY + 6 + e() * 34;
      const a = 0.5 + 0.5 * Math.sin(q * 2 + i * 2.1);
      g.globalAlpha = a * (light ? 0.8 : 0.5);
      g.strokeStyle = light ? "#fff" : i % 3 === 0 ? tone(0.6, [180, 200, 236]) : i % 3 === 1 ? "rgb(255,176,104)" : "rgb(226,92,66)";
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x - 3 - a * 4, y);
      g.lineTo(x + 3 + a * 4, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    const u = moving ? (t / 48 + 0.34) % 1 : 0.34;
    const x = 1500 - u * 640;
    g.globalAlpha = smooth((x - 850) / 90);
    boat(g, x, 178 + Math.sin(q) * 0.5, Math.sin(q + 1) * 0.012);
    g.globalAlpha = 1;
    cords(g, t);
    hooks.forEach(([X, Y], i) => hang(g, X, Y, [5, 8, 5][i], [1.05, 1.3, 0.86][i], Math.sin(q + i * 1.7) * 0.045, 1));
    if (!moving) return;
    const p = seeded(15);
    for (let i = 0; i < 16; i++) {
      const a = (p() + t / 12) % 1;
      const X = 1440 - p() * 300 - a * (180 + p() * 200);
      const Y = 24 + p() * 70 + a * (90 + p() * 60) + Math.sin(a * 12 + i) * 6;
      const size = 2.8 + p() * 1.8;
      g.globalAlpha = Math.min(1, Math.sin(a * Math.PI) * 2.4) * smooth((X - 760) / 90);
      petal(g, X, Y, a * 9 + i, size, Math.cos(a * 20 + i));
    }
    g.globalAlpha = 1;
  };
  return { far, tree, near };
}
