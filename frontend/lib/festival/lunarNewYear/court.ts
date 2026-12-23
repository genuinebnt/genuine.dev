import { today } from "../../festivals";
import { SCENE, backdrop } from "../backdrop";
import { branches, type Pt } from "../branches";
import { TAU, glow, seeded, smooth, type Look, type Pen } from "../look";
import { phase } from "../moon";
import { moonOfTheYear } from "./calendar";
import { dragons, type Spine } from "./dragon";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
import { palace } from "./palace";
import { plum } from "./plum";

/** The edge of the lake the palace stands on. The count tiles stand in front of the water. */
const SHORE = 158;
const HALL = 1262;
const PAGODA = 1012;
/** Lanterns along the palace wall and the terrace: one comes for each post a reader finishes. */
export const ON_THE_WALL = 16;
/** The dragon's own measures: how long it is, half its thickness, and how far apart its bends are. */
const DRAGON = { long: 372, thick: 8.4, bend: 150 };

/** A palace by a lake on New Year's Eve: gold roofs on white stone, a pagoda, plum blossom, and a dragon in the sky after its pearl. */
export function court(look: Look) {
  const { light, tone, ground, finished } = look;
  const { aside, stamp, fadeLeft, sky, stars, mist } = backdrop(look);
  const { stone, water, bark } = lunarInks(look);
  const { limb } = branches(look);
  const { hang } = lanterns(look);
  const { cluster, petal, twig, bud } = plum(look);
  const { hall, pagoda, longWall, tower } = palace(look);
  const { dragon, pearl, cloud } = dragons(look);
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

  const buildings = (g: Pen) => {
    longWall(g, 1102, 1450, SHORE, 24);
    tower(g, 1102, SHORE);
    pagoda(g, PAGODA, SHORE - 1);
    hall(g, HALL, SHORE);
  };
  /** Behind the dragon: the sky, the moon of the new year, and the hills. */
  const far = (g: Pen) => {
    if (light) stamp(g, sky([186, 206, 226], 0.56));
    else {
      stars(g, 54);
      const grown = moonOfTheYear(today());
      g.save();
      g.translate(1128, 30);
      g.rotate(0.45);
      glow(g, 0, 0, 46, [244, 226, 200], 0.08 + 0.12 * grown);
      phase(g, 0, 0, 10, grown, tone(0.84, [248, 236, 212]), tone(0.045, [200, 200, 220]));
      g.restore();
    }
    stamp(
      g,
      aside((p) => {
        hills(p);
        fadeLeft(p, 780, 930);
      }),
    );
    for (const [x, y, size, seed] of [[936, 20, 0.62, 3], [1196, 66, 0.6, 5]]) cloud(g, x, y, size, seed, light ? 0.8 : 0.16);
  };
  /** In front of it: the palace, standing on its head in the lake as well. */
  const front = (g: Pen) => {
    stamp(
      g,
      aside((p) => {
        mist(p, SHORE - 10, 14, light ? 0.72 : 0.6);
        fadeLeft(p, 800, 960);
        buildings(p);
      }),
    );
    const mirrored = aside((p) => {
      p.translate(0, SHORE * 2 + 5);
      p.scale(1, -1);
      buildings(p);
    });
    stamp(
      g,
      aside((p) => {
        const G = p.createLinearGradient(0, SHORE, 0, SHORE + 94);
        G.addColorStop(0, tone(light ? 0.34 : 0.2, water));
        G.addColorStop(0.4, tone(light ? 0.2 : 0.12, water));
        G.addColorStop(1, ground);
        p.fillStyle = G;
        p.fillRect(760, SHORE + 1, SCENE.sheet, 104);
        p.save();
        p.beginPath();
        p.rect(700, SHORE + 3, 740, 60);
        p.clip();
        p.globalAlpha = light ? 0.3 : 0.42;
        stamp(p, mirrored);
        p.restore();
        const q = seeded(44);
        for (let i = 0; i < 190; i++) {
          const y = SHORE + 4 + q() ** 1.5 * 64;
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
    // The bank, faced with white stone.
    stamp(
      g,
      aside((p) => {
        p.fillStyle = tone(light ? 0.42 : 0.3, stone);
        p.fillRect(960, SHORE, 480, 3);
        p.strokeStyle = tone(light ? 0.72 : 0.12, stone);
        p.lineWidth = 0.4;
        p.beginPath();
        for (let x = 964; x < 1440; x += 11) {
          p.moveTo(x, SHORE);
          p.lineTo(x, SHORE + 3);
        }
        p.stroke();
        fadeLeft(p, 940, 1016);
      }),
    );
  };

  /** The plum tree: old wood that turns at every joint, in flower while it is still bare. */
  const tree = (g: Pen) => {
    const q = seeded(12);
    const r = seeded(4);
    const wood = tone(light ? 0.84 : 0.38, bark);
    const thin = tone(light ? 0.44 : 0.22, bark);
    const behind = limb(g, [[1470, -20], [1404, 8], [1366, 2], [1318, 20], [1282, 12]], 7, 1, thin, r);
    for (let i = 8; i < behind.length; i += 7) cluster(g, q, behind[i][0], behind[i][1] + (q() - 0.5) * 8, 3, 3, 7, light ? 0.55 : 0.42);
    const main: Pt[] = [[1478, 104], [1430, 74], [1404, 78], [1372, 42], [1330, 48], [1306, 22], [1272, 32]];
    const bough = limb(g, main, 15, 1.3, wood, r);
    const shoots: [Pt, Pt[]][] = [
      [main[2], [[1404, 78], [1392, 100], [1366, 104]]],
      [main[3], [[1372, 42], [1376, 16], [1360, -6]]],
      [main[4], [[1330, 48], [1318, 66], [1296, 66]]],
      [main[5], [[1306, 22], [1296, 6], [1278, -4]]],
    ];
    for (const [, points] of shoots) {
      const line = limb(g, points, 3.4, 0.7, wood, r);
      const [x, y] = points[2];
      const [px, py] = points[1];
      twig(g, x, y, Math.atan2(y - py, x - px), 26 + q() * 14, Math.round(x), { R: 3.8, w: 1, many: 1 });
      for (let i = 9; i < line.length; i += 6) cluster(g, q, line[i][0], line[i][1], 2 + Math.floor(q() * 2), 4, 5);
    }
    twig(g, 1272, 32, Math.PI - 0.1, 44, 5, { R: 4, w: 1.3 });
    for (let i = 22; i < bough.length - 2; i += 6) if (q() < 0.74) cluster(g, q, bough[i][0] + (q() - 0.5) * 6, bough[i][1] + (q() - 0.4) * 8, 2 + Math.floor(q() * 3), 4.5, 8);
    for (let i = 12; i < bough.length; i += 9) bud(g, bough[i][0], bough[i][1] - 5, 1.5);
    hooks = [[1404, 84], [1322, 52]];
  };

  /** The dragon flies on the spot, to the left: a wave runs down its body, and it rises and sinks a little. */
  const flight = (g: Pen, t: number) => {
    const wave = (t / 6) * TAU;
    const lift = Math.sin((t / 12) * TAU) * 3;
    const { long, thick, bend } = DRAGON;
    const spine: Spine = (along) => {
      const settled = Math.min(1, along / 60);
      return [-along * 0.93, Math.sin(along * (TAU / bend) - wave * 0.5 + 1.2) * (4 + 14 * settled) + Math.sin(along * (TAU / 236) + wave * 0.25 + 2) * 6 * settled + along * 0.02];
    };
    g.save();
    g.translate(910, 54 + lift);
    g.scale(-1, 1);
    pearl(g, 48, 2 - lift * 1.6, 1, wave);
    dragon(g, spine, long, thick, wave);
    g.restore();
    const drift = Math.sin((t / 24) * TAU) * 5;
    for (const [x, y, size, seed] of [[978 + drift, 84, 0.72, 7], [1150 - drift, 92, 0.6, 8]]) cloud(g, x, y, size, seed, light ? 0.92 : 0.2);
  };

  const hungFor = Math.min(ON_THE_WALL, finished);
  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    // Light from the windows on the water.
    const e = seeded(4);
    for (let i = 0; i < 44; i++) {
      const x = 1010 + e() * 420;
      const y = SHORE + 6 + e() * 30;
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
    // Under the eaves of the wall on both sides of the hall, and of the hall itself.
    for (let place = 0; place < ON_THE_WALL; place++) {
      // They come in no order a reader would notice, so the row fills evenly.
      if ((place * 7) % ON_THE_WALL >= hungFor) continue;
      const [x, y] = place < 3 ? [1128 + place * 14, SHORE - 22] : place < 11 ? [HALL - 64 + (place - 3) * 18.3, SHORE - 34] : [1364 + (place - 11) * 17, SHORE - 22];
      hang(g, x, y, 1, 0.42, Math.sin(q + place * 0.9) * 0.05, 1);
    }
    hooks.forEach(([X, Y], i) => hang(g, X, Y, [7, 4][i], [1.05, 0.8][i], Math.sin(q + i * 1.7) * 0.045, 1));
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
  return { far, flight, front, tree, near };
}
