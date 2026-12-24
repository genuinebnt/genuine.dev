import { ownOf } from "../../themeOptions";
import { SCENE } from "../backdrop";
import { TAU, seeded, type Look, type Pen } from "../look";
import { airOf } from "../twilight";
import { CELL, cell, dithered, mixed, sprite, type Art } from "./pixels";

const W = SCENE.sheet / CELL;
const LEFT = SCENE.left / CELL;
const H = SCENE.height / CELL;
/** The top of the ground in front, and of the water between its two halves. */
const GROUND = 80;
const GAP = [562, 588] as const;
/** Where the level begins: left of it is only sky, thinning out. */
const START = 452;

/** Every gem on the way to the flag: where it hangs, and the height the hero stands at under it. One for each finished post. */
const GEMS: readonly (readonly [x: number, y: number, stands: number])[] = [
  [474, 64, GROUND],
  [488, 64, GROUND],
  [506, 42, 59],
  [518, 42, 59],
  [536, 27, 44],
  [548, 27, 44],
  [560, 22, 44],
  [575, 34, 56],
  [598, 64, GROUND],
  [612, 64, GROUND],
  [629, 33, 50],
  [641, 33, 50],
  [658, 57, 72],
  [672, 51, 66],
  [684, 51, 66],
];
/** How many outlines of taken gems still hang behind the fox. */
const TRAIL = 3;
export const gemsTaken = (finished: number) => Math.min(GEMS.length, finished);

/** One screen of a run-and-jump game of our own: a fox, gems to pick up on the way, and a flag at the end. */
export function level(look: Look, drawn: Art) {
  const { light, tone, hour, isLit } = look;
  const own = ownOf("arcade", look);
  const { ink, fox, gems, taken, crate, gemBlock, brick, snail, bush, tree, pine, flower, cloud, smallCloud, turf, earth, island, number, flash, goal } = drawn;
  const done = gemsTaken(look.finished);

  /** A sheet with one pixel for each cell. */
  const cells = (draw: (g: Pen) => void, fade?: (x: number, y: number) => number) => {
    const sheet = document.createElement("canvas");
    sheet.width = W - LEFT;
    sheet.height = H;
    const g = sheet.getContext("2d", { willReadFrequently: true })!;
    g.translate(-LEFT, 0);
    draw(g);
    if (fade) {
      // It ends in single cells, never in a gradient.
      const picture = g.getImageData(0, 0, sheet.width, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < sheet.width; x++) if (!dithered(x, y, fade(x + LEFT, y))) picture.data[(y * sheet.width + x) * 4 + 3] = 0;
      g.putImageData(picture, 0, 0);
    }
    return sheet;
  };
  const lay = (g: Pen, sheet: HTMLCanvasElement) => {
    g.imageSmoothingEnabled = false;
    g.drawImage(sheet, SCENE.left, 0, SCENE.width, SCENE.height);
    g.imageSmoothingEnabled = true;
  };
  const inCells = (g: Pen, draw: () => void) => {
    g.save();
    g.scale(CELL, CELL);
    draw();
    g.restore();
  };

  const skyInk = light ? [150, 196, 236] : [82, 84, 156];
  const { top, middle, low, strength } = airOf(look);
  const sky = (g: Pen) => {
    // Six bands, each breaking up into the next at its lower edge.
    const steps = light ? [0.62, 0.52, 0.42, 0.33, 0.24, 0.16] : [0.2, 0.26, 0.33, 0.4, 0.47, 0.52];
    for (let y = 0; y < GROUND + 26; y++)
      for (let x = LEFT; x < W; x++) {
        const u = (y / 82) * (steps.length - 1);
        const i = Math.min(steps.length - 1, Math.floor(u) + (dithered(x, y, ((u % 1) - 0.62) * 2.8) ? 1 : 0));
        cell(g, x, y, 1, 1, tone(steps[i], skyInk));
        if (!hour.warm) continue;
        g.globalAlpha = hour.warm * strength * (0.5 + i * 0.1);
        cell(g, x, y, 1, 1, `rgb(${i < 2 ? top : i < 4 ? middle : low})`);
        g.globalAlpha = 1;
      }
  };
  /** What the low sun colours: the clouds from below, and the light on the water. */
  const byHour = (ink: string, dusk: string, dawn: string) => (hour.warm ? mixed(ink, hour.rising ? dawn : dusk, hour.warm * 0.8) : ink);
  const lowLit = light ? { w: byHour(ink.cloud, "#ffe9da", "#fff1ec"), d: byHour(ink.cloudDark, "#f7b7a0", "#f8d2c8") } : { w: byHour(ink.cloud, "#7a5672", "#5e6c92"), d: byHour(ink.cloudDark, "#a8646c", "#7f8aa8") };
  const cloudAt: typeof sprite = (...one) => own.clouds && sprite(...one);
  const [bigCloud, littleCloud] = [cloud, smallCloud].map((one) => ({ ...one, inks: lowLit }));
  const ripple = byHour(ink.waterLit, light ? "#ffd9b0" : "#e0a08c", light ? "#ffe6d4" : "#b4c6dc");
  /** The sun of such a game: a round one with bars through it, wider apart towards its foot. It goes down behind the hills as the lamps come on. */
  const sun = (g: Pen) => {
    const [x, y, R] = [605, Math.round(42 + hour.down * 18), 10];
    for (let dy = -R; dy <= R; dy++) {
      if (dy > 0 && (dy === 1 || dy === 4 || dy === 5 || dy === 8 || dy === 9)) continue;
      const half = Math.round(Math.sqrt(R * R - dy * dy + 4));
      cell(g, x - half, y + dy, half * 2, 1, hour.rising ? (dy < -3 ? "#fff6d2" : dy < 3 ? "#ffe6a8" : "#ffd09a") : dy < -3 ? "#ffe79a" : dy < 3 ? "#ffc06a" : "#ff9468");
    }
  };
  /** They come out over the grass while the sky is red, and are gone again by night. */
  const fireflies = (g: Pen) => {
    if (!hour.warm || hour.rising) return;
    const q = seeded(77);
    for (let i = 0; i < 18; i++) {
      const [x, y] = [(i % 3 ? 498 : 594) + Math.floor(q() * (i % 3 ? 62 : 28)), 62 + Math.floor(q() * 14)];
      if (!isLit(i * 3 + 1)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cell(g, x + dx, y + dy, 1, 1, light ? "#ffd45c" : "#8a7a52");
      cell(g, x, y, 1, 1, light ? "#fffbe0" : "#fff0a8");
    }
  };
  const hills = (g: Pen, base: number, height: number, stretch: number, shift: number, body: string, lit: string, dark: string) => {
    for (let x = LEFT; x < W; x++) {
      const round = (v: number) => Math.abs(Math.sin(v)) ** 0.72;
      const top = Math.round(base - height * Math.max(round(x / stretch + shift), 0.72 * round(x / (stretch * 0.62) + shift * 2.1)));
      cell(g, x, top, 1, 60, body);
      cell(g, x, top, 1, 1, lit);
      const slope = Math.sin(((x / stretch + shift) % Math.PI) * 1) * Math.cos((x / stretch + shift) % Math.PI);
      for (let y = top + 1; y < base + 16; y++) if (dithered(x, y, 0.16 + (y - top) / 60 - slope * 0.5)) cell(g, x, y, 1, 1, dark);
    }
  };

  const far = (c: Pen) => {
    lay(
      c,
      cells(
        (g) => {
          sky(g);
          const q = seeded(8);
          if (light) {
            if (hour.warm) sun(g);
            cloudAt(g, bigCloud, 486, 20);
            cloudAt(g, littleCloud, 576, 13);
            cloudAt(g, bigCloud, 604, 28);
            cloudAt(g, littleCloud, 690, 40);
          } else {
            for (let i = 0; i < 70; i++) cell(g, 440 + Math.floor(q() * 280), Math.floor(q() * 52), 1, 1, tone(0.5 + q() * 0.4, [214, 222, 255]));
            // A round moon with a few seas.
            for (let y = -9; y <= 9; y++)
              for (let x = -9; x <= 9; x++) {
                if (x * x + y * y > 84) continue;
                const sea = (x + 3) ** 2 + (y + 2) ** 2 < 8 || (x - 4) ** 2 + (y - 3) ** 2 < 6 || (x - 2) ** 2 + (y + 6) ** 2 < 3;
                cell(g, 604 + x, 17 + y, 1, 1, sea || (x + y > 7 && dithered(x, y, 0.5)) ? "#c9c2dc" : "#f1ebf4");
              }
            cloudAt(g, bigCloud, 482, 26);
            cloudAt(g, littleCloud, 612, 25);
            cloudAt(g, littleCloud, 676, 14);
          }
          hills(g, 78, 30, 26, 0.7, tone(light ? 0.4 : 0.46, light ? [122, 176, 206] : [76, 84, 150]), tone(light ? 0.3 : 0.58, light ? [122, 176, 206] : [96, 104, 176]), tone(light ? 0.5 : 0.4, light ? [122, 176, 206] : [70, 78, 142]));
          hills(g, 84, 22, 17, 2.1, tone(light ? 0.52 : 0.46, light ? [118, 190, 138] : [58, 104, 128]), tone(light ? 0.4 : 0.6, light ? [118, 190, 138] : [72, 128, 146]), tone(light ? 0.66 : 0.38, light ? [104, 178, 128] : [52, 94, 120]));
          for (const x of [492, 537, 600, 612, 650]) sprite(g, { ...pine, inks: Object.fromEntries(Object.entries(pine.inks).map(([k, v]) => [k, k === "o" ? "" : v])) }, x, GROUND + 1);
        },
        (x, y) => {
          if (y > GROUND + (x < GAP[0] || x >= GAP[1] ? 1 : 6)) return 0;
          // Left of the level there is no ground for the hills to stand on: there they thin out downwards too.
          const isBare = Math.min(1, Math.max(0, (START + 8 - x) / 14));
          return Math.min(1, (x - 424) / 60) * (1 - isBare * Math.min(1, Math.max(0, (y - GROUND + 18) / 16)));
        },
      ),
    );
    lay(
      c,
      cells(
        (g) => {
          const q = seeded(30);
          // Water in the gap.
          for (let y = GROUND + 4; y < GROUND + 28; y++) for (let x = GAP[0]; x < GAP[1]; x++) if (dithered(x, y, 1.4 - (y - GROUND) / 22)) cell(g, x, y, 1, 1, ink.water);
          sprite(g, bush, 603, GROUND);
          // The ground goes into single cells further down, all of it at the same depth.
          const depth = (y: number) => 1.25 - (y - GROUND) / 20;
          earth(g, START + 6, GROUND, GAP[0] - START - 6, 26, q, depth);
          for (let x = 0; x < 6; x++) for (let y = 1 + (5 - x) ** 2 * 0.6; y < 26; y++) if (dithered(START + x, GROUND + Math.floor(y), depth(GROUND + y) - (5 - x) * 0.12)) cell(g, START + x, GROUND + Math.floor(y), 1, 1, ink.soil);
          turf(g, START + 1, GROUND, 8, q);
          earth(g, GAP[1], GROUND, 650 - GAP[1], 26, q, depth);
          for (const x of [GAP[0] - 1, GAP[1]]) cell(g, x, GROUND + 3, 1, 14, ink.soilDark);
          // Steps up to the flag.
          earth(g, 650, 72, 14, 34, q, depth);
          earth(g, 664, 66, W - 664, 40, q, depth);
          cell(g, 650, 75, 1, 6, ink.soilDark);
          cell(g, 664, 69, 1, 4, ink.soilDark);
          sprite(g, tree, 703, 66);
          island(g, 498, 59, 30, q);
          island(g, 530, 44, 35, q);
          island(g, 620, 50, 30, q);
          for (const x of [569, 581]) sprite(g, x === 569 ? gemBlock : brick, x, 68);
          for (const [x, y, k] of [[496, GROUND, 0], [523, 59, 1], [540, 44, 2], [593, GROUND, 1], [642, GROUND, 0], [648, 50, 2], [668, 66, 1]]) sprite(g, flower([ink.rose, ink.white, ink.gold][k]), x, y);
          sprite(g, crate, 626, GROUND);
          sprite(g, crate, 638, GROUND);
          // Only the last few leave their outline behind the fox, and none is left once the flag is reached.
          if (done < GEMS.length) for (const [x, y] of GEMS.slice(Math.max(0, done - TRAIL), done)) sprite(g, taken, x - 4, y + 4);
          fireflies(g);
        },
      ),
    );
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    g.save();
    inCells(g, () => {
      // Gems still to come rise and fall by one cell, one after the other.
      GEMS.forEach(([x, y], i) => {
        if (i >= done) sprite(g, gems[i % 5 === 4 ? 1 : 0], x - 4, y + 4 + (moving && Math.sin((t / 3) * TAU - i * 0.7) > 0.3 ? -1 : 0));
      });
      goal(g, 692, 66, moving ? (t / 2) * TAU : 0.8);
      // The fox stands where the last gem was. Now and then it jumps for joy, or blinks.
      const [fx, , fy] = done ? GEMS[done - 1] : [463, 0, GROUND];
      const hop = moving ? (t % 6) - 1.4 : -1;
      const up = hop > 0 && hop < 0.62 ? Math.round(Math.sin((hop / 0.62) * Math.PI) * 9) : 0;
      const blink = moving && (t % 3) < 0.13;
      sprite(g, up ? fox.jumps : blink ? fox.blinks : fox.stands, fx - 8, fy - up);
      // Over its ears at the top of the jump, which is 9 high.
      flash(g, fx, fy - 32, (hop - 0.24) / 0.5, ink.goldLit);
      // A snail goes home along the ground and back.
      const walk = moving ? ((t / 12) % 1) * 2 : 0.5;
      const back = walk > 1;
      const at = Math.round((back ? 2 - walk : walk) * 34);
      sprite(g, snail(moving ? Math.floor(t * 2) % 7 !== 0 : true), 500 + at, GROUND, back);
      // Light on the water.
      for (let i = 0; i < 4; i++) {
        const shift = moving ? Math.floor(t * 2 + i * 2) % 6 : i;
        cell(g, GAP[0] + 2 + ((i * 7 + shift) % 20), GROUND + 5 + i * 3, 3, 1, ripple);
      }
      for (let x = GAP[0]; x < GAP[1]; x++) if ((x + Math.floor(moving ? t * 3 : 0)) % 6 < 3) cell(g, x, GROUND + 3, 1, 1, ripple);
      // What the reader has, in the corner every such game keeps it in.
      if (!own.counter) return;
      sprite(g, gems[0], 689, 13);
      cell(g, 701, 9, 1, 1, light ? ink.dark : ink.white);
      cell(g, 703, 9, 1, 1, light ? ink.dark : ink.white);
      cell(g, 702, 10, 1, 1, light ? ink.dark : ink.white);
      cell(g, 701, 11, 1, 1, light ? ink.dark : ink.white);
      cell(g, 703, 11, 1, 1, light ? ink.dark : ink.white);
      number(g, look.finished, 706, 8, light ? ink.dark : ink.white);
    });
    g.restore();
  };
  return { far, near };
}
