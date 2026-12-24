import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, smooth, type Pen, type Rgb } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { fadeScene } from "../world";
import type { OvergrownCity } from "./city";
import { POUR, type OvergrownGarden } from "./garden";
import type { OvergrownPlants } from "./plants";

/** How many things grow in the garden: one more for each finished post. */
export const PLANTINGS = 16;
/** Seconds from one watering to the next. */
const WATERING = 20;

/** Home: a street under water at its far end, the tower behind it, and the garden the robot keeps on the asphalt. */
export function overgrownStreet(plants: OvergrownPlants, garden: OvergrownGarden, city: OvergrownCity) {
  const { look, ink, pens, c, dark, lit, stem, tuft, flower, umbel, ivy, trail, tree, seedling, farBird, fireflies } = plants;
  const { robot, cabbage, carrot, beans, sunflower, pumpkin, bed, slat, pot, greenhouse } = garden;
  const { light, tone, finished, hour, isLit } = look;
  const { robot: hasRobot } = ownOf("overgrown", look);
  const { form, draw, inside, disc, plate, at, fall } = pens;
  const { aside, stamp, fadeLeft, sky, stars } = backdrop(look);
  const { wash: evening, gleam } = twilight(look, 122);
  const sun: Rgb = hour.rising ? [255, 216, 168] : [255, 146, 86];

  /** The street runs away from us to here. */
  const [VX, VY] = [1168, 104];
  /** Pixels for one metre on ground that is drawn at y. We look from the first floor of a house. */
  const metre = (y: number) => (y - VY) / 2.7;
  /** Where something stands that is so many metres to the right of the street's middle. */
  const beside = (metres: number, y: number) => VX + metres * metre(y);

  // ── Far away ──
  const TOWER = "M-19 0L-19-52L-16-52L-16-78L-14-79L-14-88L-9-89L-8-95L-3-94L-2-90L3-91L4-84L8-83L9-76L13-75L13-66L16-65L16-40L20-40L20 0Z";
  /** It is still the tallest thing here, and leans a little. Its upper floors have lost their glass and a corner. */
  const tower = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      g.scale(1.16, 1);
      const [k, night] = [0.32, 0.34];
      const [floor, iron] = [c(ink.far, k * 1.7, night * 1.5), c(ink.far, k * 1.8, night * 1.6)];
      form(g, TOWER, c(ink.far, k, night), 0);
      inside(g, TOWER, () => {
        plate(g, 5, -100, 19, 100, 0, c(ink.far, k * 1.32, night * 0.8), 0);
        const q = seeded(12);
        for (let v = 2; v < 96; v += 2.6) {
          stem(g, floor, 0.3, -20, -v, 22, -v);
          for (let u = -18.4; u < 20; u += 2.3) if (q() >= 0.2 + v / 160) plate(g, u, -v - 2, 1.6, 1.5, 0, c(q() < 0.5 ? ink.sky : ink.water, k * (u > 5 ? 1.5 : 1), night * (u > 5 ? 0.9 : 1.35)), 0);
        }
      });
      // Its floors stick out where the corner is gone.
      for (const [fx, fy, l] of [[3, -91, 3], [8, -83, 4], [13, -74.6, 3.6], [16, -64.6, 2.6]]) {
        stem(g, floor, 0.8, fx - 2, fy, fx + l, fy + 0.2);
        stem(g, iron, 0.3, fx + l, fy, fx + l + 1.6, fy + 1.6);
      }
      const tints = [c(ink.deep, 0.34, 0.24), c(ink.deep, 0.42, 0.28), c(ink.leaf, 0.4, 0.28), c(ink.fresh, 0.44, 0.32)] as const;
      ivy(g, -18, 0, 13, 80, 16, 1.5, 21, { k: 0.34, rise: (u) => (u < 0.16 ? 0.66 : 1.05 - u * 0.75), tints });
      ivy(g, 8, 0, 12, 40, 11, 1.5, 23, { k: 0.34, rise: (u) => 0.4 + u * 0.6, tints });
      const q = seeded(8);
      for (const [tx, ty, l] of [[-19, -52, 14], [-17.6, -52, 9], [18, -40, 12], [19.4, -40, 17], [14.6, -65, 11], [10.8, -75, 8], [6, -83, 9]]) trail(g, tx, ty, l, 1.4, q, 0.4);
      for (const [tx, ty, h, seed] of [[-11.5, -88, 9, 3], [-17.4, -52, 7, 4], [17.6, -40, 8, 9]]) tree(g, tx, ty, h, seed, { k: 0.4, size: 1.3, many: 5, levels: 3, tints });
      for (const [tx, ty, h] of [[11, -75, 5], [6, -83.4, 4], [14.6, -65, 4.6], [-4, -94, 3.4], [-15, -78.6, 4]]) tuft(g, tx, ty + 0.5, h, 9, q, 0.42, 3);
    }, 0.052);
  const mist = (g: Pen, x: number, y: number, w: number, h: number, alpha: number) => haze(g, x, y, w, h, 0, light ? tone(0.32, ink.haze) : tone(0.28, ink.water), alpha);
  const farAway = (g: Pen) => {
    if (light && hour.warm) {
      // The sun goes down at the end of the street, half behind the tower.
      const y = 60 + hour.lamps * 32;
      g.save();
      g.globalAlpha = hour.warm;
      glow(g, 1134, y, 100, sun, 0.7);
      disc(g, 1134, y, 15, hour.rising ? "#fff2d8" : "#ff9f70", 0);
      g.restore();
    }
    if (!light) {
      glow(g, 1140, 34, 130, [150, 190, 240], 0.28);
      disc(g, 1141, 34, 14, tone(0.88, ink.moon), 0);
      for (const [dx, dy, r] of [[-5, -4, 2.6], [-7, 4, 1.8], [-1, 7, 2.2]]) disc(g, 1141 + dx, 34 + dy, r, tone(0.76, ink.moon), 0);
    }
    form(g, "M880 110L880 88L896 88L896 80L914 80L914 90L930 90L930 74L944 71L950 74L950 92L984 92L984 78L996 78L996 92L1016 92L1016 82L1030 80L1030 90L1052 90L1052 74L1060 72L1066 76L1066 92L1092 92L1092 84L1106 84L1106 96L1130 96L1130 110ZM1204 110L1204 94L1216 94L1216 80L1226 78L1230 81L1230 92L1294 92L1294 80L1312 80L1312 92L1336 92L1336 76L1350 73L1358 76L1358 90L1382 90L1382 82L1400 82L1400 92L1444 92L1444 110Z", c(ink.far, 0.19, 0.2), 0);
    mist(g, 1000, 98, 130, 12, 0.7);
    mist(g, 1330, 96, 120, 12, 0.7);
    tower(g, 1156, VY + 2);
    mist(g, 1160, 103, 90, 13, 0.85);
    const tints = [c(ink.deep, 0.36, 0.26), c(ink.deep, 0.44, 0.3), c(ink.leaf, 0.42, 0.3), c(ink.fresh, 0.44, 0.34)] as const;
    for (const [x, h, seed] of [[1068, 28, 41], [1088, 20, 6], [1104, 25, 17], [1130, 14, 9], [1188, 13, 31], [1204, 20, 22], [1220, 27, 45]]) tree(g, x, VY + 4, h, seed, { k: 0.42, size: 1.5, many: 7, levels: 3, tints });
  };

  // ── The houses on both sides ──
  type Wall = { from: number; to: number; foot: number; cols: number; storey: number; k: number; seed: number; lamps: readonly string[] };
  /** What is left of a house, seen from its end. The lowest floor is a shop, and its doors are as high as doors are there. */
  const house = (g: Pen, d: string, { from, to, foot, cols, storey, k, seed, lamps }: Wall) => {
    const night = k * 0.66;
    form(g, d, c(ink.plaster, k, night), 0.45);
    inside(g, d, () => {
      const q = seeded(seed);
      const wide = (to - from) / cols;
      const hole = c(ink.far, k * 1.5, night * 0.42);
      const frame = c(ink.cream, k * 1.3, night * 1.4);
      // Render has come off, and shows the brick.
      for (let i = 0; i < 7; i++) {
        const [bx, by] = [from + q() * (to - from), foot - q() * storey * 3];
        for (let r = 0; r < 4; r++) for (let n = 0; n < 4 - (r % 2); n++) if (q() < 0.8) plate(g, bx + n * 3.4 + (r % 2) * 1.7, by + r * 1.9, 3, 1.5, 0, c(ink.brick, k * 0.9, night * 1.1), 0);
      }
      for (let f = 0; f < 3; f++) {
        const y = foot - f * storey;
        plate(g, from - 2, y - storey - 0.8, to - from + 4, 1.6, 0, c(ink.plaster, k * 0.8, night * 1.3), 0.3);
        for (let i = 0; i < cols; i++) {
          const [w, h] = f ? [wide * 0.42, storey * 0.52] : [wide * 0.7, storey * 0.72];
          const [wx, wy] = [from + (i + 0.5) * wide - w / 2, f ? y - storey * 0.8 : y - h];
          plate(g, wx, wy, w, h, 0, hole, 0.4);
          // In the evening the robot goes round and leaves a lamp on here and there, so that no house looks empty.
          if (lamps.includes(`${f}:${i}`) && isLit(from + f * 7 + i * 3)) {
            plate(g, wx, wy, w, h, 0, light ? "#ffd283" : tone(0.34, ink.lamp), 0.4);
            if (light) glow(g, wx + w / 2, wy + h * 0.6, h * 0.95, EVENING_LAMP, 0.6);
            else haze(g, wx + w / 2, wy + h * 0.6, w * 0.7, h * 0.7, 0, tone(0.7, ink.lamp), 0.6);
          }
          plate(g, wx, wy, w * 0.1, h, 0, c(ink.plaster, k * 1.45, night * 1.4), 0);
          if (f) {
            plate(g, wx - 1, wy + h, w + 2, 1.3, 0, c(ink.plaster, k * 0.7, night * 1.5), 0.3);
            if (q() < 0.62) (stem(g, frame, 0.6, wx + w / 2, wy, wx + w / 2, wy + h), stem(g, frame, 0.6, wx, wy + h * 0.36, wx + w, wy + h * 0.36));
          } else if (i % 3 === 1) {
            plate(g, wx + w * 0.1, y - storey * 0.68, w * 0.42, storey * 0.68, 0, c(ink.sage, k * 1.3, night * 1.1), 0.4);
            plate(g, wx + w * 0.17, y - storey * 0.6, w * 0.28, storey * 0.24, 0, hole, 0.3);
          } else (stem(g, frame, 0.55, wx + w / 2, wy, wx + w / 2, wy + h), stem(g, frame, 0.55, wx, wy + h * 0.3, wx + w, wy + h * 0.3));
          if (q() < 0.55) for (const u of [0.1, 0.3, 0.52, 0.7]) if (q() < 0.7) trail(g, wx + w * u, wy + h, 4 + q() * 13, 2.6, q, k * 1.3);
        }
      }
    });
    draw(g, d, 0.5);
  };
  const LEFT = "M900 129L900 78L914 77L918 83L940 82L946 75L966 76L972 87L990 89L994 100L1010 102L1015 110L1030 112L1034 129Z";
  const [CORNER, BASE] = [1296, 130];
  const RIGHT = `M${CORNER} ${BASE}L${CORNER} 58L1318 57L1321 63L1336 62L1340 74L1354 76L1358 89L1376 91L1382 104L1402 106L1408 118L1428 122L1434 130Z`;
  /** The row's front along the street, in shade. */
  const FRONT = `M${CORNER} ${BASE}L${CORNER} 58L1287 62L1281 61L1272 69L1260 72L1256 80L1242 84L1237 90L1228 92L1226 116Z`;
  const houses = (g: Pen) => {
    tree(g, 1006, 118, 60, 27, { k: 0.5, size: 2.5, many: 8 });
    house(g, LEFT, { from: 900, to: 1034, foot: 129, cols: 6, storey: 25, k: 0.38, seed: 5, lamps: ["0:3", "1:0"] });
    ivy(g, 988, 129, 44, 40, 18, 2.7, 61, { k: 0.54, rise: (u) => 0.95 - u * 0.5 });
    ivy(g, 940, 129, 34, 48, 11, 2.7, 64, { k: 0.52, rise: (u) => 0.4 + 0.5 * Math.sin(u * 3) });

    form(g, FRONT, c(ink.stone, 0.5, 0.24), 0.45);
    for (const share of [0.94, 0.79, 0.67, 0.57]) for (let f = 0; f < 2; f++) {
      const [x, foot, w] = [VX + (CORNER - VX) * share, VY + (BASE - VY) * share, 10 * share * share];
      // Everything that is level runs to the same point at the end of the street.
      const farther = (y: number) => y + ((VY - y) * w) / (x - VX);
      const [low, top] = (f ? [0.28, 0.8] : [0, 0.68]).map((v) => foot - 30 * share * (f + v));
      form(g, `M${x} ${top}L${x - w} ${farther(top)}L${x - w} ${farther(low)}L${x} ${low}Z`, c(ink.far, 0.72, 0.1), 0.35);
    }
    draw(g, `M${CORNER} ${BASE - 30}L1227 102.4`, 0.5, c(ink.stone, 0.76, 0.34));
    tree(g, 1312, 64, 26, 51, { k: 0.54, size: 2, many: 7, levels: 3 });
    house(g, RIGHT, { from: CORNER, to: 1440, foot: BASE, cols: 5, storey: 30, k: 0.42, seed: 9, lamps: ["0:0", "1:1"] });
    ivy(g, 1230, 122, 62, 62, 24, 2.7, 71, { k: 0.58, rise: (u) => 0.3 + u * 0.66 });
    ivy(g, 1330, BASE, 74, 56, 28, 2.8, 73, { k: 0.58, rise: (u) => 1 - u * 0.66 });
    const q = seeded(14);
    for (const [x, y, l] of [[1299, 58, 20], [1303, 58, 31], [1308, 58, 16], [1323, 63, 18], [1329, 62, 11], [1343, 76, 14], [1350, 76, 20], [1364, 90, 11]]) trail(g, x, y, l, 2.7, q, 0.58);
    for (const [x, y] of [[1302, 58], [1330, 62], [1348, 76], [1366, 90], [1392, 105]]) tuft(g, x, y + 1, 7, 10, q, 0.58, 5);
    for (const [x, y, h, seed] of [[952, 131, 15, 4], [1032, 131, 18, 13], [1286, 134, 18, 34]]) tree(g, x, y, h, seed, { k: 0.56, size: 2.2, many: 7, levels: 3, spread: 0.8 });
    for (let i = 0; i < 40; i++) tuft(g, 900 + q() * 136, 130 + q() * 4, 4 + q() * 4, 6, q, 0.54);
  };

  // ── The street ──
  const WATER = "M1118 107.6C1136 106 1146 107 1158 106.4C1172 105.8 1182 106.6 1186 108.4C1191 110 1185 112 1192 114C1200 116.4 1204 119 1197 122C1192 124 1199 126 1203 129C1207 133 1194 134 1189 136C1185 138 1192 141 1186 144.6C1180 148 1166 146 1160 149C1154 152 1148 154 1136 153.6C1122 153 1118 157 1102 156C1090 155.4 1084 152 1074 151C1060 149 1052 146 1056 142C1060 139 1068 139.6 1065 136.6C1061 132 1068 129 1078 126.6C1084 125 1080 121.6 1089 119C1096 117 1100 116 1100 113C1100 110 1108 108.6 1118 107.6Z";
  /** The sunken part of the street, where the rain has stayed. What is behind it stands in it upside down. */
  const water = (g: Pen) => {
    g.save();
    g.beginPath();
    g.rect(1040, 126, 200, 50);
    g.clip();
    draw(g, WATER, 5, c(ink.stone, 0.54, 0.2));
    g.restore();
    draw(g, WATER, 1.2, c(ink.moss, 0.5, 0.26));
    inside(g, WATER, () => {
      g.fillStyle = fall(g, 105, 158, light ? tone(0.36, ink.haze) : tone(0.36, ink.water), light ? tone(0.46, ink.sky) : tone(0.2, ink.sky));
      g.fillRect(1040, 100, 200, 70);
      g.save();
      g.globalAlpha = 0.66;
      g.translate(0, 213);
      g.scale(1, -1);
      farAway(g);
      g.restore();
      g.fillStyle = light ? "rgba(226,238,238,.3)" : "rgba(12,24,36,.25)";
      g.fillRect(1040, 100, 200, 70);
      // By night the sky that stands in it has the evening's colour already.
      g.globalAlpha = light ? 1 : 0.2;
      gleam(g, 1040, 105, 200, 54);
      // The road goes on under it.
      g.globalAlpha = 0.3;
      for (const side of [-7, -7.5]) stem(g, c(ink.stone, 0.9, 0.4), 0.7, beside(side, 120), 120, beside(side, 160), 160);
      for (const [a, b] of [[128, 131.6], [135, 140], [145.5, 152]]) dash(g, a, b, 1);
      g.globalAlpha = 1;
      haze(g, 1066, 126, 34, 16, -0.5, c(ink.leaf, 0.5, 0.26), 0.6);
      haze(g, 1202, 122, 16, 20, 0.2, c(ink.stone, 0.54, 0.2), 0.5);
    });
  };
  /** One stroke of the line in the middle of the road, from y `a` to `b`. */
  const dash = (g: Pen, a: number, b: number, k = 0.7) => form(g, `M${beside(-1.1, a)} ${a}L${beside(-0.86, a)} ${a}L${beside(-0.86, b)} ${b}L${beside(-1.1, b)} ${b}Z`, c(ink.cream, k, k * 0.5), 0);
  const CRACKS: readonly (readonly number[])[] = [
    [1010, 184, 1034, 178, 1048, 180, 1066, 172, 1088, 174, 1104, 166], [1066, 172, 1070, 164, 1062, 159], [1034, 178, 1030, 170],
    [1096, 186, 1118, 179, 1140, 181, 1158, 173, 1180, 175, 1196, 167, 1212, 168], [1158, 173, 1156, 165, 1164, 160], [1118, 179, 1112, 171],
    [1212, 168, 1220, 156, 1214, 148, 1224, 139], [1220, 156, 1238, 151],
  ];
  const road = (g: Pen) => {
    g.fillStyle = fall(g, 104, 190, c(ink.moss, 0.26, 0.2), c(ink.moss, 0.5, 0.26));
    g.fillRect(SCENE.left, 104, SCENE.width, 140);
    form(g, `M${beside(-7, 105)} 105L${beside(7, 105)} 105L${beside(7, 240)} 240L${beside(-7, 240)} 240Z`, fall(g, 104, 190, c(ink.stone, 0.24, 0.2), c(ink.stone, 0.46, 0.24)), 0);
    for (const side of [-7, 7]) form(g, `M${beside(side, 114)} 114L${beside(side, 240)} 240L${beside(side * 1.06, 240)} 238L${beside(side * 1.06, 114)} 113.6Z`, c(ink.stone, 0.3, 0.32), 0.35);
    const q = seeded(33);
    for (const crack of CRACKS) {
      const way: number[] = [crack[0], crack[1]];
      for (let i = 2; i < crack.length; i += 2) for (let n = 1; n <= 4; n++) for (const axis of [0, 1]) {
        const [a, b] = [crack[i - 2 + axis], crack[i + axis]];
        way.push(a + ((b - a) * n) / 4 + (n < 4 ? (q() - 0.5) * 2.4 : 0));
      }
      g.setLineDash([5, 3, 9, 4]);
      stem(g, c(ink.moss, 0.56, 0.3), 1.3, ...way);
      g.setLineDash([]);
      stem(g, c(ink.line, 0.5, 0.1), 0.45, ...way);
      for (let i = 2; i < crack.length; i += 2) if (q() < 0.7) tuft(g, crack[i] + q() * 3, crack[i + 1] + 1, 2.4 + metre(crack[i + 1]) * 0.2, 8, q, 0.7);
    }
    for (const [a, b] of [[161, 169], [176, 188]]) dash(g, a, b);
    for (let i = 0; i < 130; i++) {
      const y = 108 + q() * 76;
      const x = q() < 0.45 ? beside(-7.6, y) - q() * 130 : beside(7.8, y) + q() * 170;
      if (x > 900 && x < SCENE.sheet) tuft(g, x, y, 1.4 + metre(y) * (0.14 + q() * 0.18), 6, q, 0.36 + metre(y) * 0.013);
    }
  };

  // ── The garden ──
  const planted = Math.min(PLANTINGS, finished);
  /** What each post adds, in this order, so the rows fill up from all sides. */
  const COLUMN = { cabbages: [0, 3, 6, 11], carrots: [1, 5, 9, 13], beans: [2, 7, 12], sunflowers: [4, 10], pots: 8, meadow: 14, pumpkin: 15 } as const;
  const grown = (step: number) => step < planted;
  const plot = (g: Pen) => {
    const q = seeded(27);
    greenhouse(g, 1358, 160, 0.78);
    for (const [i, [x, h, turn]] of ([[1352, 38, -0.5], [1345, 30, -0.6]] as const).entries()) {
      if (grown(COLUMN.sunflowers[i])) sunflower(g, x, 162 + i, h, turn);
      else seedling(g, x, 162 + i, 5);
    }
    if (grown(COLUMN.pots)) (pot(g, 1381, 164, 0.86, q, "trailing"), pot(g, 1390, 164.6, 0.7, q, "aloe"));
    if (grown(COLUMN.pumpkin)) pumpkin(g, 1420, 168, 0.8);
    beans(g, 1306, 170, 20, 44, 11, COLUMN.beans.filter(grown).length / COLUMN.beans.length);
    bed(g, 1231, 183, 96, 6, 4);
    for (const [i, step] of COLUMN.cabbages.entries()) {
      const [x, y] = [1241 + i * 13.4, 177 + (i % 2) * 0.6];
      if (grown(step)) cabbage(g, x, y, 0.88, i === 2 ? ink.plum : ink.sage);
      else seedling(g, x, y - 1, 4);
    }
    for (const [i, step] of COLUMN.carrots.entries()) {
      const [x, y] = [1295 + i * 7.6, 176.6 + (i % 2)];
      if (grown(step)) carrot(g, x, y, 11, q);
      else seedling(g, x, y - 0.6, 3.4);
    }
    slat(g, 1312, 184, "root", 17, 8, 6, 5.4, -0.05);
    for (const [x, y, h, kind] of [[1398, 181, 11, "daisy"], [1403, 182, 8, "poppy"], [1348, 182, 8, "buttercup"]] as const) flower(g, x, y, h, kind, q);
    if (grown(COLUMN.meadow)) for (const [x, y, h, kind] of [[1408, 183, 12, "bell"], [1414, 180, 10, "poppy"], [1421, 184, 11, "daisy"], [1428, 181, 9, "buttercup"], [1434, 184, 12, "bell"]] as const) flower(g, x, y, h, kind, q);
    tuft(g, 1405, 184, 8, 12, q);
    tuft(g, 1352, 184, 6, 9, q);
  };

  const [ROBOT_X, ROBOT_Y] = [1194, 181];
  const still = (g: Pen) => {
    if (light) {
      stamp(g, sky(ink.sky, 0.42));
      evening(g);
      haze(g, 1180, 108, 260, 46, 0, tone(0.42, ink.haze), 0.8);
    }
    stamp(g, aside((s) => {
      if (!light) {
        const [high, middle, low]: Rgb[] = [[70, 110, 160], [80, 126, 160], [110, 156, 166]];
        s.fillStyle = fall(s, 0, 130, tone(0.2, high), tone(0.32, middle), tone(0.46, low));
        s.fillRect(SCENE.left, 0, SCENE.width, 130);
        evening(s);
        stars(s, 60);
      }
      farAway(s);
      road(s);
      houses(s);
      mist(s, 1140, 118, 100, 7, 0.4);
      water(s);
      const q = seeded(77);
      for (const [x, y, h] of [[1061, 141, 14], [1067, 150, 18], [1074, 153, 15], [1057, 146, 16], [1192, 134, 10], [1197, 124, 8], [1163, 149, 9]]) tuft(s, x, y, h, 11, q, 0.7, h * 0.34);
      // Bulrushes, where it is shallow.
      for (const [x, y, h] of [[1064, 149, 20], [1070, 152, 23], [1059, 145, 17]]) {
        stem(s, c(ink.deep, 0.8), 0.6, x, y, x + 1, y - h * 0.6, x + 2, y - h);
        plate(s, x + 0.9, y - h - 1, 2, 5.4, 1, c(ink.soil, 0.8), 0.35);
      }
      city.trafficLight(s, 1040, 168, 1, "404 St");
      umbel(s, 1019, 172, 26, q, 0.74);
      umbel(s, 1009, 176, 20, q, 0.7);
      for (const [x, y, h, kind] of [[1026, 176, 10, "poppy"], [1000, 180, 9, "daisy"], [1054, 176, 9, "daisy"], [990, 176, 11, "bell"]] as const) flower(s, x, y, h, kind, q);
      plot(s);
      if (hasRobot) haze(s, ROBOT_X, ROBOT_Y, 20, 2.6, 0, light ? tone(0.6, ink.stone) : dark, 0.5);
      lit(s, 1222, 166, 64, 0.42);
      lit(s, 1390, 170, 60, 0.42, 0.4, 1358);
      fadeScene(s, fadeLeft);
    }));
  };

  const RIPPLES = (() => {
    const q = seeded(4);
    return Array.from({ length: 16 }, () => {
      const y = 111 + q() ** 0.8 * 38;
      return [1094 + (q() - 0.4) * (y - 96), y, (4 + q() * 13) * (0.4 + (y - 106) / 50)] as const;
    });
  })();
  /** How far the robot has bent over its bed, from 0 to 1. It looks up for a while after each watering. */
  const bent = (t: number) => {
    const u = ((t / WATERING) % 1 + 1) % 1;
    return u < 0.6 ? 1 : u < 0.67 ? 1 - smooth((u - 0.6) / 0.07) : smooth((u - 0.92) / 0.08);
  };
  const move = (g: Pen, t: number, period: number) => {
    const turn = t / period;
    const a = turn * TAU;
    for (const [i, [x, y, l]] of RIPPLES.entries()) {
      const wave = Math.sin(a * (4 + (i % 3)) + i * 2);
      stem(g, light ? `rgba(255,255,255,${0.5 + 0.3 * wave})` : `rgba(196,220,236,${0.2 + 0.14 * wave})`, 0.55, x + wave * 2, y, x + l / 2 + wave * 2, y + 0.4, x + l + wave * 2, y);
    }
    // Three birds that live in the tower go round it.
    for (const [i, [r, y, s]] of [[46, 34, 0.6], [54, 41, 0.5], [40, 26, 0.42]].entries()) {
      const b = a + i * 0.5 + 0.6;
      // Behind it they are out of sight.
      if (Math.sin(b) < 0 && Math.abs(Math.cos(b)) * r < 26) continue;
      farBird(g, 1160 + Math.cos(b) * r, y + Math.sin(b) * 9, s, 0.4 + Math.sin(a * 60 + i * 2) * 0.6 * (Math.sin(a * 3 + i) > 0 ? 1 : 0));
    }
    const lean = bent(t);
    robot(g, ROBOT_X, ROBOT_Y, 1, { tip: POUR * lean - 0.03 * (1 - lean), falls: lean > 0.94 ? 18 : 0, flow: t * 16 });
    fireflies(g, [[1031, 150, 1], [1092, 143, 0.8], [1018, 128, 0.7], [1166, 158, 0.9], [1262, 140, 0.8], [1288, 112, 0.9], [1336, 150, 0.7], [1111, 126, 0.6], [1216, 118, 0.6], [1424, 120, 0.8], [1378, 176, 0.9]], turn);
  };

  return { still, move };
}
