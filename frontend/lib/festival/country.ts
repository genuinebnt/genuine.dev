import type { Part } from "./costume";
import { glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "./look";
import { wholeStretch } from "./onTools";
import { at, dayOrNight, fill, line } from "./pen";

/** One rise of a ridge: how far left of the scene its top is, how high, and how far it reaches to each side. */
export type Rise = [off: number, high: number, wide: number];
/** Something in the country: how far left of the scene it stands. */
export type Stands = { off: number };

/** How far the country thins out into the page at its two ends. */
const ENDS = 90;
/** Something that would stand nearer than this to the title is left out. */
const CLEAR = 34;
/** How often a far bird beats its wings while it drifts ahead and back. */
const WINGBEATS = 9;
const PUFFS = 5;

/**
 * The country a scene beside a title stands in. It has the row's whole width, which the scene itself does not: it begins where the scene
 * ends on the left, and is measured from there, so a wider page shows more of the same country and moves nothing in it.
 */
export function countryBehind(look: Look, room: NonNullable<Part["room"]>, y: number) {
  const { light } = look;
  const { x: from, w } = wholeStretch(room);
  const along = (off: number) => room.x - off;
  /** How much of something shows there: it thins out towards the title, and behind the scene towards the row's other end. */
  const shows = (x: number) => smooth((x - from) / ENDS) * smooth((from + w - x) / ENDS);

  const ridge = (rises: Rise[]) => {
    const top = (x: number) => y - rises.reduce((sum, [off, high, wide]) => sum + high * Math.exp(-(((x - along(off)) / wide) ** 2)), 0);
    /** Fills it down to the card. */
    const lies = (g: Pen, ink: Rgb, alpha: number) => {
      const G = g.createLinearGradient(from, 0, from + w, 0);
      for (let i = 0; i <= 4; i++) {
        G.addColorStop((ENDS * i) / 4 / w, `rgba(${ink},${alpha * smooth(i / 4)})`);
        G.addColorStop(1 - (ENDS * i) / 4 / w, `rgba(${ink},${alpha * smooth(i / 4)})`);
      }
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(from, y + 0.6);
      for (let x = from; x <= from + w; x += 4) g.lineTo(x, top(x));
      g.lineTo(from + w, y + 0.6);
      g.fill();
    };
    return { top, lies };
  };
  /** Draws each thing whose place is on the page with its foot at 0, 0. */
  const stand = <T extends Stands>(g: Pen, things: readonly T[], top: (x: number) => number, draw: (thing: T, i: number) => void) => {
    things.forEach((thing, i) => {
      const x = along(thing.off);
      if (x < from + CLEAR) return;
      g.save();
      g.globalAlpha = shows(x);
      g.translate(x, top(x));
      draw(thing, i);
      g.restore();
    });
  };
  /** A way through it, wide where it is near: `points` are how far left, and how high over the ground. */
  const way = (g: Pen, points: [off: number, up: number, half: number][], ink: string) => {
    const shown = points.filter(([off]) => along(off) > from + CLEAR);
    if (shown.length < 3) return;
    const side = (dir: number) => shown.map(([off, up, half]) => [along(off), y - up + dir * half]);
    const curve = (P: number[][]) => P.slice(1).map(([x, h], i) => `Q${P[i][0]} ${P[i][1]} ${(P[i][0] + x) / 2} ${(P[i][1] + h) / 2}`).join(" ") + ` L${P[P.length - 1].join(" ")}`;
    const [near, far] = [side(1), side(-1).reverse()];
    fill(g, ink, `M${near[0].join(" ")} ${curve(near)} L${far[0].join(" ")} ${curve(far)} Z`);
  };
  return { light, along, shows, ridge, stand, way };
}

/** `edge` goes round a roof that is as light as the sky behind it. */
export type HouseInks = { wall: string; roof: string; dark: string; glass: string; lamp: Rgb; edge?: string };

/** Buildings far off, a few strokes each, their feet at 0, 0. After dark somebody is at home. */
export function farBuildings(look: Look, { wall, roof, dark, glass, lamp, edge }: HouseInks) {
  const { light } = look;
  const pick = dayOrNight(look);
  const roofed = (g: Pen, path: string) => {
    fill(g, roof, path);
    if (edge) line(g, edge, 0.6, path);
  };
  const windows = (g: Pen, places: [x: number, y: number][], size = 1.9) => {
    for (const [x, y] of places) {
      if (!light) glow(g, x + size / 2, y + size / 2, 7, lamp, 0.34);
      g.fillStyle = glass;
      g.fillRect(x, y, size, size * 1.15);
    }
  };
  /** A cottage 22 wide and 19 high, its gable at the right. */
  const cottage = (g: Pen) => {
    fill(g, dark, "M-7 -13 h2.8 v-6 h-2.8 z");
    fill(g, wall, "M-11 0 V-8.4 H4 L8 -14.4 L12 -8.4 V0 Z");
    fill(g, dark, "M4 0 V-8.4 L8 -14.4 L12 -8.4 V0 Z");
    roofed(g, "M-12.4 -7.8 L-8.6 -15 H8 L4 -7.8 Z M8 -15.4 L13.2 -7.6 L11.8 -7.2 L8 -12.8 L4.4 -7.6 L3.4 -8 Z");
    windows(g, [[-8, -5.6], [-3, -5.6], [7, -6.4]]);
  };
  /** A long barn 26 wide and 16 high with its doors shut. */
  const barn = (g: Pen) => {
    fill(g, wall, "M-13 0 V-7.4 H13 V0 Z");
    roofed(g, "M-14.4 -6.8 L-10.6 -14.6 H10.6 L14.4 -6.8 Z");
    fill(g, dark, "M-3.4 0 V-5.6 H3.4 V0 Z");
    line(g, wall, 0.5, "M0 0 V-5.6 M-3.4 -5.6 L0 0 L3.4 -5.6");
  };
  /** A village church, 30 high to the top of its spire. */
  const church = (g: Pen) => {
    fill(g, wall, "M-3 0 V-9 H15 V0 Z M-9 0 V-17 H-1.6 V0 Z");
    roofed(g, "M-3 -8.6 L0 -14.4 H12.6 L16.2 -8.6 Z M-10 -16.6 L-5.3 -29 L-.6 -16.6 Z");
    fill(g, dark, "M-6.8 0 V-4 q1.5 -2 3 0 V0 Z");
    line(g, dark, 0.6, "M-5.3 -29 V-32.6 M-6.6 -31.4 h2.6");
    windows(g, [[1.4, -6.4], [5.8, -6.4], [10.2, -6.4], [-6.3, -13]], 1.7);
  };
  /** Smoke that goes up from a chimney and is blown to the left. `turn` is from 0 to 1 for one round. */
  const smoke = (g: Pen, x: number, y: number, turn: number) => {
    const q = seeded(3);
    for (let i = 0; i < PUFFS; i++) {
      const old = (i + turn * PUFFS) % PUFFS;
      haze(g, x - old * old * 0.9, y - 2 - old * 3.6, 1.2 + old * 1.1 + q() * 0.6, 1 + old * 0.6, -0.4, pick("rgb(150,152,164)", "rgb(170,178,200)"), Math.min(1, 0.4 + old) * (0.42 - old * 0.084));
    }
  };
  return { cottage, barn, church, smoke, windows };
}

/** Birds far off, a stroke each: `flock` is where every one flies, from the first. In one `turn` they drift ahead and fall back again. */
export const farBirds = (g: Pen, x: number, y: number, ink: string, flock: [x: number, y: number, size: number][], turn: number) => {
  for (const [i, [dx, dy, size]] of flock.entries()) {
    const wings = Math.sin(turn * WINGBEATS + i * 1.7) * 1.3;
    at(g, x + dx + Math.sin(turn + i * 0.16) * 13, y + dy + Math.sin(turn * 2 + i * 0.5) * 1.4, 0, size, () => line(g, ink, 0.8, `M-4.6 ${-1.6 + wings} Q-2 ${-2.8 + wings * 0.4} 0 0 Q2.2 ${-2.6 + wings * 0.4} 4.8 ${-1 + wings}`));
  }
};
