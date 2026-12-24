import { ownOf } from "../../themeOptions";
import { today } from "../../festivals";
import { SCENE, backdrop } from "../backdrop";
import { branches, type Pt } from "../branches";
import { at } from "../pen";
import { TAU, glow, seeded, smooth, type Look, type Pen } from "../look";
import { phase } from "../moon";
import { twilight } from "../twilight";
import { moonOfTheYear } from "./calendar";
import { dragons, type Spine } from "./dragon";
import { lunarInks } from "./inks";
import { landscape } from "./landscape";
import { lanterns } from "./lantern";
import { palace } from "./palace";
import { plum } from "./plum";

/** The edge of the lake the palace stands on. The count tiles stand in front of the water. */
const SHORE = 158;
const HALL = 1258;
const PAGODA = 1050;
/** Lanterns along the palace wall and the terrace: one comes for each post a reader finishes. */
export const ON_THE_WALL = 16;
/** Paper lotus lights set out on the lake: they drift apart, and are smaller the further off they are. */
const LIGHTS = [[934, 165, 0.42], [986, 172, 0.6], [1006, 164, 0.38], [1088, 180, 0.8], [1112, 166, 0.44], [1316, 178, 0.8], [1342, 168, 0.5], [1396, 176, 0.7]] as const;
/** The dragon's own measures: how long it is, half its thickness, and how far apart its bends are. */
const DRAGON = { long: 374, thick: 8.4, bend: 172 };

/** A palace by a lake on New Year's Eve: gold roofs on white stone, a pagoda, plum blossom, and a dragon in the sky after its pearl. */
export function court(look: Look) {
  const { light, tone, ground, finished, hour, isLit } = look;
  const { aside, stamp, fadeLeft, sky, stars } = backdrop(look);
  const { wash: evening, gleam } = twilight(look, SHORE);
  const { stone, water, bark } = lunarInks(look);
  const { limb } = branches(look);
  const { hang } = lanterns(look);
  const { cluster, petal, twig, bud } = plum(look);
  const { hall, pagoda } = palace(look);
  const { mountain, crag, town, pine, farPlum, mist, boat, lotus } = landscape(look);
  const { dragon, pearl, cloud } = dragons(look);
  const flies = ownOf("lunar_new_year", look).dragon;

  /** The halls that climb the mountain, the greatest at the water. */
  const buildings = (g: Pen) => {
    at(g, PAGODA, SHORE - 1, 0, 0.84, () => pagoda(g, 0, 0));
    at(g, HALL, SHORE, 0, 0.88, () => hall(g, 0, 0));
  };
  /** Behind the dragon: the sky, the moon of the new year, and the hills. */
  const far = (g: Pen) => {
    if (light) stamp(g, sky([186, 206, 226], 0.56));
    evening(g);
    if (!light) {
      stars(g, 54);
      const grown = moonOfTheYear(today());
      g.save();
      g.translate(1086, 24);
      g.rotate(0.45);
      glow(g, 0, 0, 46, [244, 226, 200], 0.08 + 0.12 * grown);
      // Its dark side is only seen against a black sky.
      phase(g, 0, 0, 10, grown, tone(0.84, [248, 236, 212]), hour.warm ? "transparent" : tone(0.045, [200, 200, 220]));
      g.restore();
    }
    stamp(
      g,
      aside((p) => {
        // The town over the lake, and mountains one behind the other.
        for (const [x, half, high, seed, strength] of [[900, 60, 66, 4, 0.2], [1002, 78, 84, 9, 0.3], [1118, 70, 104, 3, 0.4], [1420, 96, 128, 6, 0.4]]) mountain(p, { x, foot: SHORE, half, high, seed, strength });
        mist(p, 1010, 136, 280, 22, 0.8);
        town(p, { x: 770, w: 420, foot: SHORE, high: 38, seed: 21, tower: null, open: [936, 992] });
        mountain(p, { x: 1216, foot: SHORE + 4, half: 92, high: 132, seed: 5, strength: 0.86 });
        fadeLeft(p, 780, 940);
      }),
    );
    for (const [x, y, size, seed] of [[936, 20, 0.62, 3], [1196, 66, 0.6, 5]]) cloud(g, x, y, size, seed, light ? 0.8 : 0.16);
  };
  /** In front of it: the palace, standing on its head in the lake as well. */
  const front = (g: Pen) => {
    stamp(
      g,
      aside((p) => {
        mountain(p, { x: 1330, foot: SHORE + 4, half: 104, high: 150, seed: 12, strength: 0.94 });
        // The upper hall stands on a shelf of rock over the mist.
        mist(p, 1318, 108, 84, 12, 0.9);
        at(p, 1318, 88, 0, 1, () => crag(p, 56, 32, 7));
        mist(p, 1360, 112, 44, 14, 0.9);
        at(p, 1318, 88, 0, 0.47, () => hall(p, 0, 0));
        at(p, 1262, 92, 0, 0.6, () => pine(p));
        at(p, 1374, 92, 0, 0.66, () => (p.scale(-1, 1), pine(p)));
        mist(p, 1250, 124, 200, 20, 0.86);
        at(p, 1146, SHORE - 2, 0, 1.24, () => pine(p));
        at(p, 1098, SHORE - 1, 0, 0.9, () => farPlum(p, 6));
        at(p, 1392, SHORE - 2, 0, 1.3, () => (p.scale(-1, 1), pine(p)));
        buildings(p);
      }),
    );
    const mirrored = aside((p) => {
      p.translate(0, SHORE * 2 + 5);
      p.scale(1, -1);
      buildings(p);
      p.scale(1, -1);
      p.translate(0, -SHORE * 2 - 5);
      // It is gone before the count tiles begin, so that only water shows between them.
      const G = p.createLinearGradient(0, SHORE + 4, 0, SHORE + 25);
      G.addColorStop(0, "rgba(0,0,0,0)");
      G.addColorStop(1, "#000");
      p.globalCompositeOperation = "destination-out";
      p.fillStyle = G;
      p.fillRect(SCENE.left, SHORE + 3, SCENE.width, SCENE.height);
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
        gleam(p, SCENE.left, SHORE + 1, SCENE.width, 54);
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
    for (const [x, y, size] of [[872, 170, 0.62], [1158, 176, 0.9]]) at(g, x, y, 0, size, () => boat(g, size));
    for (const [x, y, size] of LIGHTS) lotus(g, x, y, size);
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
  const tree = (g: Pen) =>
    at(g, 1440, 0, 0, 0.74, () => {
      g.translate(-1440, 0);
      const q = seeded(12);
      const r = seeded(4);
      const wood = tone(light ? 0.84 : 0.38, bark);
      const thin = tone(light ? 0.44 : 0.22, bark);
      const behind = limb(g, [[1470, -20], [1404, 8], [1366, 2], [1318, 20], [1282, 12]], 7, 1, thin, r);
      for (let i = 8; i < behind.length; i += 7) cluster(g, q, behind[i][0], behind[i][1] + (q() - 0.5) * 8, 3, 3, 7, light ? 0.55 : 0.42);
      const main: Pt[] = [[1478, 104], [1430, 74], [1404, 78], [1372, 42], [1330, 48], [1306, 22], [1272, 32]];
      const bough = limb(g, main, 15, 1.3, wood, r);
      const shoots: [Pt, Pt[]][] = [
        [main[2], [[1404, 78], [1400, 98], [1386, 112]]],
        [main[3], [[1372, 42], [1376, 16], [1360, -6]]],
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
    });

  /** The dragon flies on the spot, to the left: a wave runs down its body, and it rises and sinks a little. */
  const flight = (g: Pen, t: number) => {
    const wave = (t / 6) * TAU;
    const lift = Math.sin((t / 12) * TAU) * 3;
    const { long, thick, bend } = DRAGON;
    const spine: Spine = (along) => {
      const settled = Math.min(1, along / 60);
      return [-along * 0.93, Math.sin(along * (TAU / bend) - wave * 0.5 + 1.2) * (4 + 19 * settled) + Math.sin(along * (TAU / 236) + wave * 0.25 + 2) * 6 * settled + along * 0.02 - 30 * smooth((along - 250) / 124)];
    };
    if (flies) {
      g.save();
      g.translate(906, 50 + lift);
      g.scale(-1, 1);
      pearl(g, 48, 2 - lift * 1.6, 1, wave);
      dragon(g, spine, long, thick, wave);
      g.restore();
    }
    const drift = Math.sin((t / 24) * TAU) * 5;
    for (const [x, y, size, seed] of [[934 + drift, 97, 0.66, 7], [1162 - drift, 99, 0.6, 8]]) cloud(g, x, y, size, seed, light ? 0.92 : 0.2);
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
      const cool = light ? "#fff" : tone(0.6, [180, 200, 236]);
      g.strokeStyle = i % 3 === 0 || !isLit(i) ? cool : i % 3 === 1 ? "rgb(255,176,104)" : light ? "rgb(240,130,96)" : "rgb(226,92,66)";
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
      const [x, y, size] = place < 9 ? [HALL - 60 + place * 15, SHORE - 30, 0.42] : [1286 + (place - 9) * 10.6, 71.4, 0.28];
      hang(g, x, y, 1, size, Math.sin(q + place * 0.9) * 0.05);
    }
    hang(g, 1413, 61, 6, 0.9, Math.sin(q) * 0.045);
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
