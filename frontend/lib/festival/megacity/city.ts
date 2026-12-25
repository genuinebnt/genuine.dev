import { SCENE, backdrop } from "../backdrop";
import { glow, seeded, smooth, type Pen } from "../look";
import { twilight } from "../twilight";
import { fadeScene } from "../world";
import { giantCat } from "./cat";
import { lens } from "./lens";
import { livingBlock } from "./living";
import { terrace } from "./terrace";
import { megaTowers, type Tower } from "./towers";
import type { Town } from "./town";

/** The reader stands on a balcony of the seventieth storey or so. */
const HORIZON = 106;
export const see = lens({ x: 1112, y: HORIZON, focus: 520, high: 270 });

/** The towers that go out of the picture, the farthest first. */
const FAR: readonly Tower[] = [
  { z: 5200, skin: "windows", seed: 3, share: 0.5, steps: [{ from: -2900, to: -2700, top: 560 }] },
  { z: 4800, skin: "fins", seed: 4, share: 0.5, steps: [{ from: 330, to: 460, top: 460 }, { from: 350, to: 430, top: 620 }] },
  { z: 4400, skin: "windows", seed: 5, share: 0.5, steps: [{ from: -1500, to: -1300, top: 520 }, { from: -1460, to: -1340, top: 700 }] },
  { z: 4000, skin: "floors", seed: 6, share: 0.5, steps: [{ from: -2040, to: -1840, top: 460 }, { from: -2000, to: -1880, top: 640 }] },
  { z: 3000, skin: "fins", seed: 8, share: 0.45, steps: [{ from: -1560, to: -1360, top: 560 }, { from: -1520, to: -1400, top: 820 }] },
];
const MIDDLE: readonly Tower[] = [
  { z: 2100, skin: "windows", seed: 10, share: 0.4, deep: 130, steps: [{ from: -840, to: -690, top: 520 }, { from: -820, to: -720, top: 760 }] },
  { z: 1700, skin: "floors", seed: 11, share: 0.5, deep: 130, steps: [{ from: -470, to: -330, top: 760 }, { from: -450, to: -350, top: 1200 }] },
  { z: 1350, skin: "blocks", seed: 12, share: 0.4, deep: 160, steps: [{ from: 160, to: 310, top: 1200 }] },
];
/** Where the lift to orbit goes up, straight down the longest avenue. */
const LIFT = { x: 1105, foot: HORIZON - 1 };
const CAT = { x: 1055, foot: 163, high: 100 };
const RAIL = { z: 1540, up: 116, from: -1300, to: 160 };

/** The place whose lamp goes on before all the others. */
const FIRST = 0;

/** The megacity from high up: streets to the horizon, towers that go out of the picture, and one of its living blocks close by. */
export function megaCity(town: Town, { hasCat, cars }: { hasCat: boolean; /** How many cars fly, 1 being as usual. */ cars: number }) {
  const many = (count: number) => Math.round(count * cars);
  const { look, light, tone, ink, pick, shine, c, traffic, signs } = town;
  const { fadeLeft, stars, sky, stamp } = backdrop(look);
  const { wash } = twilight(look, 130);
  const { tower, wall, face, veil, strength } = megaTowers(town, see);
  const block = livingBlock(town, see);
  const roof = terrace(town, see);
  const cat = giantCat(town);

  /** The low city: block after block to the horizon, with light in the streets between them. */
  const blocks = (g: Pen) => {
    const pitch = 120;
    const G = g.createLinearGradient(0, HORIZON - 2, 0, 230);
    G.addColorStop(0, tone(pick(0.5, 0.62), ink.smog));
    G.addColorStop(1, tone(pick(0.5, 0.16), pick(ink.smog, ink.steel)));
    g.fillStyle = G;
    g.fillRect(SCENE.left, HORIZON - 1, SCENE.width, 200);
    let z = 10500;
    for (let row = 0; z > 1180; row++, z /= 1.05) {
      const q = seeded(row + 40);
      const metre = see.metre(z);
      const step = Math.max(pitch, 7 / metre);
      const reach = 420 / metre;
      for (let i = Math.floor(-reach / step); i * step < reach * 0.8; i++) {
        const x = i * step;
        if (Math.abs(((x + 46) / (pitch * 3)) % 1) < 0.08) continue;
        const high = (14 + q() ** 3 * 150) * (z > 5000 ? 1.5 : 1);
        const wide = step * (0.5 + q() * 0.34);
        const [l, y] = see(x, high, z);
        const [r, foot] = see(x + wide, 0, z);
        if (r < SCENE.left || l > 1240) continue;
        face(g, wall(z, light ? 1.36 : 0.8), [[l, y], [r, y], see(x + wide, high, z * 1.03), see(x, high, z * 1.03)]);
        g.fillStyle = wall(z, light ? 0.95 : 0.55);
        g.fillRect(l, y, r - l, foot - y);
        const lamps = Math.floor((r - l) * (foot - y) * 0.1);
        for (let k = 0; k < lamps; k++) {
          const [u, v, t] = [q(), q(), q()];
          if (!look.isLit(x + k)) continue;
          g.fillStyle = shine(t < 0.7 ? ink.lamp : t < 0.85 ? ink.cyan : ink.glare, (light ? 0.9 : 0.3 + t * 0.5) * strength(z));
          g.fillRect(l + 0.6 + u * (r - l - 1.6), y + 0.6 + v * (foot - y - 1), 1, 1);
        }
      }
    }
  };
  /** What is written on the towers. */
  // It is on them before anybody lights a lamp at home.
  const isLit = (place: number) => light || look.isLit(place) || look.isLit(FIRST);
  const words = (g: Pen) => {
    signs.upright(g, { x: 928, y: 34, says: "CACHE", size: 9, ink: ink.cyan, isOn: isLit(3) });
    // The one word that should never have a letter missing.
    signs.upright(g, { x: 996, y: 18, says: "UPTIME", size: 13, ink: ink.sign, isOn: isLit(1), dead: 4 });
    signs.screen(g, 1177, 24, 38, 40, ink.glare, isLit(2));
    signs.bowl(g, 1195, 48, 21);
    signs.along(g, { x: 1196, y: 56, says: "HOT RELOAD", size: 5.6, ink: light ? ink.red : ink.sign, isOn: isLit(2) }, false);
  };
  /** The longest avenue, with its cars: it leads the eye to where the lift goes up. */
  const avenue = (g: Pen) => {
    const wide = 9;
    const [near, far] = [1150, 12000];
    const G = g.createLinearGradient(0, HORIZON, 0, 200);
    G.addColorStop(0, light ? "rgba(255,255,255,.95)" : shine(ink.glare, 0.95));
    G.addColorStop(1, light ? "rgba(255,255,255,.7)" : shine(ink.glare, 0.5));
    face(g, G, [see(-wide - 20, 0, near), see(-20 - wide, 0, far), see(-20 + wide, 0, far), see(-20 + wide, 0, near)]);
  };
  /** The lift to orbit: one line from the desert behind the city straight up, out of the picture. */
  const lift = (g: Pen) => {
    const { x, foot } = LIFT;
    const G = g.createLinearGradient(0, 0, 0, foot);
    G.addColorStop(0, light ? c(ink.steel, 0.5) : "rgba(214,232,255,.34)");
    G.addColorStop(1, light ? c(ink.steel, 0.8) : "rgba(255,226,196,.9)");
    g.fillStyle = G;
    g.fillRect(x - 0.45, 0, 0.9, foot);
    face(g, G, [[x - 5, foot + 1], [x - 0.8, foot - 13], [x + 0.8, foot - 13], [x + 5, foot + 1]]);
    if (!light) glow(g, x, foot, 34, ink.lamp, 0.5);
    // Its station down there is as large as a quarter of the city, and from here a crumb.
    const far = light ? c(ink.steel, 0.74) : tone(0.62, ink.smog);
    g.fillStyle = far;
    for (const [dx, wide, high] of [[-13, 26, 2], [-9.4, 4.4, 4.2], [5.8, 3, 5.4], [-16.6, 3, 2.8], [10.6, 5.4, 3]] as const) g.fillRect(x + dx, foot + 1.4 - high, wide, high);
    g.beginPath();
    g.ellipse(x - 2, foot - 0.4, 5.4, 3.4, 0, Math.PI, 0);
    g.fill();
    for (let dx = -12; dx < 13; dx += 2.4) {
      g.fillStyle = light ? "rgba(255,255,255,.8)" : shine(ink.lamp, 0.95);
      g.fillRect(x + dx, foot, 0.9, 0.7);
    }
  };
  const hills = (g: Pen) => {
    const q = seeded(9);
    g.fillStyle = tone(pick(0.62, 0.5), pick([206, 186, 190], [96, 58, 84]));
    g.beginPath();
    g.moveTo(SCENE.left, HORIZON);
    for (let x = SCENE.left; x <= 1300; x += 12) g.lineTo(x, HORIZON - 3 - 7 * Math.abs(Math.sin(x * 0.013)) - q() * 2.4 - 6 * smooth((x - 1120) / 120));
    g.lineTo(1300, HORIZON);
    g.fill();
  };

  const still = (g: Pen) => {
    if (light) stamp(g, sky([150, 188, 220], 0.62));
    else stars(g, 46);
    wash(g);
    // The city's own light on the air over it.
    const G = g.createLinearGradient(0, 0, 0, HORIZON + 6);
    G.addColorStop(0, shine(ink.smog, 0));
    G.addColorStop(0.6, shine(ink.smog, light ? 0.24 : 0.2));
    G.addColorStop(1, light ? shine(ink.smog, 0.7) : shine(ink.glare, 0.46));
    g.fillStyle = G;
    g.fillRect(SCENE.left, 0, SCENE.width, HORIZON + 6);
    hills(g);
    lift(g);
    blocks(g);
    avenue(g);
    veil(g, 112, 30, light ? 0.5 : 0.2);
    for (const one of FAR) tower(g, one);
    veil(g, 140, 46, light ? 0.4 : 0.16);
    for (const one of MIDDLE) tower(g, one);
    words(g);
    traffic.rail(g, see, RAIL);
    block.draw(g, roof);
    signs.upright(g, { x: 1287, y: 6, says: "LOCALHOST", size: 9.4, ink: ink.red, isOn: isLit(4) });
    fadeScene(g, fadeLeft);
  };

  /** Everything on `move` is over the still city, so each goes only where nothing nearer stands. */
  const move = (g: Pen, t: number, period: number) => {
    const turn = t / period;
    for (const [start, way] of [[0.1, 1], [0.46, -1], [0.78, 1]] as const) {
      const u = (((start + turn * way) % 1) + 1) % 1;
      const y = LIFT.foot - 12 - u * (LIFT.foot + 6);
      if (!light) glow(g, LIFT.x, y, 6, ink.sign, 0.7);
      g.fillStyle = `rgb(${light ? ink.red : [255, 246, 214]})`;
      g.fillRect(LIFT.x - 1.1, y - 1.5, 2.2, 3);
    }
    if (hasCat) cat(g, CAT.x, CAT.foot, CAT.high, turn);
    g.save();
    g.beginPath();
    g.rect(840, 0, 328, 200);
    g.clip();
    for (const start of [0, 0.5]) {
      const [x, y] = see(RAIL.from + ((turn * 2 + start) % 1) * (RAIL.to - RAIL.from + 120), RAIL.up, RAIL.z);
      g.globalAlpha = smooth((x - 860) / 120);
      traffic.train(g, x, y, see.metre(RAIL.z) * 1.15, 7);
    }
    g.restore();
    traffic.away(g, see, { x: -24, up: 372, from: 6000, to: 210, count: many(14), seed: 4 }, turn, 1);
    traffic.away(g, see, { x: 26, up: 206, from: 6000, to: 330, count: many(12), seed: 6 }, turn, 1);
    g.save();
    g.beginPath();
    g.rect(820, 0, 400, 118);
    g.clip();
    traffic.across(g, see, { z: 620, up: 352, from: -330, to: 64, count: many(5), seed: 9 }, turn, 1);
    traffic.across(g, see, { z: 480, up: 318, from: 54, to: -260, count: many(4), seed: 11 }, turn, 1);
    g.restore();
  };
  return { still, move };
}
