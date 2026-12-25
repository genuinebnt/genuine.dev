import { seeded, type Pen, type Rgb } from "../look";
import type { Lens } from "./lens";
import type { Town } from "./town";

/** One building of the living block: how far away its front is and where its side ends, where it begins, and its roof. In metres. */
type Wing = { z: number; back: number; from: number; top: number; seed: number };
/** The lower one, whose roof is a street for the people of the other, which goes out of the picture. */
export const LOW: Wing = { z: 150, back: 296, from: 24, top: 264, seed: 21 };
const TALL: Wing = { z: 262, back: 440, from: 92, top: 420, seed: 22 };
const STOREY = 3.6;
/** How wide a home is, and how many of them there are between two pillars. */
const [BAY, BAYS] = [6, 3];
/** So many homes have somebody in before anything is read. */
const ALWAYS_IN = 0.28;
/** Every seventh storey is a street, with shops along it. */
const STREETS = { every: 7, first: 4 };
/** Nothing of a scene is seen further down. */
const FOOT = 236;
const EDGE = 1444;

/** The living block at the right of Home's scene. One more light goes on in it for every finished post. */
export function livingBlock({ look, light, ink, pick, c, box, shine, homes }: Town, see: Lens) {
  const { finished, isLit } = look;
  const { home, person } = homes;
  const concrete = c(ink.steel, 0.9, 0.3);
  const bright = c(pick(ink.cloth, ink.steel), 0.95, 0.44);
  const dark = c(ink.line, 0.62, 0.1);
  const COATS: readonly Rgb[] = [ink.cloth, ink.steel, ink.rust, ink.violet, ink.sign];

  const street = (g: Pen, x0: number, y: number, rise: number, q: () => number) => {
    box(g, x0, y, EDGE - x0, rise * 0.9, light ? "rgba(255,230,170,.95)" : "rgba(255,186,106,.36)");
    for (let x = x0 + 1; x < EDGE; x += rise * (0.62 + q() * 0.7)) {
      const [wide, tint] = [rise * (0.4 + q() * 0.4), [ink.cyan, ink.sign, ink.red, ink.lamp, ink.violet][Math.floor(q() * 5)]];
      box(g, x, y + rise * 0.12, wide, rise * 0.62, shine(tint, light ? 0.8 : 0.3 + q() * 0.5));
      if (q() < 0.6) person(g, x + wide, y + rise * 0.82, rise * 0.5, COATS[Math.floor(q() * COATS.length)]);
    }
    box(g, x0, y + rise * 0.58, EDGE - x0, 0.6, dark);
  };
  const front = (g: Pen, { z, from, top, seed }: Wing) => {
    const metre = see.metre(z);
    const [rise, wide, q] = [STOREY * metre, BAY * metre, seeded(seed)];
    const [x0, y0] = see(from, top, z);
    const first = y0 < -rise ? y0 + Math.ceil((-y0 - rise) / rise) * rise : y0 + rise * 0.22;
    box(g, x0, Math.max(0, y0), EDGE - x0, FOOT - Math.max(0, y0), concrete);
    const all: { x: number; y: number; seed: number; early: number }[] = [];
    for (let y = first, row = 0; y < FOOT; y += rise, row++) {
      if (row % STREETS.every === STREETS.first) street(g, x0, y, rise, q);
      else for (let x = x0 + metre; x < EDGE; x += wide) all.push({ x, y, seed: Math.floor(q() * 99999), early: q() });
    }
    // Who comes home first is by chance, but the same for every reader.
    const back = new Set(all.filter(({ early }) => early > ALWAYS_IN).sort((a, b) => a.early - b.early).slice(0, finished));
    for (const one of all) {
      const came = back.has(one);
      home(g, { x: one.x, y: one.y, w: wide - metre * 0.7, h: rise * 0.84, seed: one.seed, isIn: (one.early <= ALWAYS_IN || came) && isLit(one.seed), isOut: one.early < 0.1 || (came && one.seed % 3 === 0) });
    }
    // The heavy frame that the homes hang in.
    for (let x = x0 - metre * 0.5; x < EDGE; x += wide * BAYS) {
      box(g, x, Math.max(0, y0), metre * 1.2, FOOT, bright);
      box(g, x + metre * 1.2, Math.max(0, y0), metre * 0.4, FOOT, dark);
    }
  };
  /** Its long side, which runs away from us. */
  const side = (g: Pen, { z: near, back, from: x, top, seed }: Wing, bottom: number) => {
    const q = seeded(seed + 50);
    const quad = (z1: number, z2: number, up1: number, up2: number, colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      for (const [z, up] of [[z1, up1], [z2, up1], [z2, up2], [z1, up2]]) g.lineTo(...see(x, up, z));
      g.fill();
    };
    quad(near, back, top, bottom, c(ink.steel, 0.66, 0.4));
    for (let up = bottom; up < top - 1; up += STOREY) {
      quad(near, back, up + 0.5, up + STOREY - 0.6, pick("rgba(40,50,74,.28)", "rgba(3,6,12,.5)"));
      for (let z = near + 3; z < back - 6; z += 9) {
        if (q() > 0.44 || !isLit(z + up)) continue;
        const warm = [ink.lamp, ink.lamp, ink.cyan, [255, 176, 112]][Math.floor(q() * 4)];
        quad(z, z + 5.4, up + 0.7, up + STOREY - 1, shine(warm, light ? 0.95 : 0.3 + q() * 0.55));
      }
    }
    for (const share of [0.3, 0.66]) quad(near + (back - near) * share, near + (back - near) * share + 6, top, bottom, c(ink.line, 0.4, 0.12));
  };
  /** The low one's roof, as far as the tall one's foot. */
  const roof = (g: Pen) => {
    const { from, top, z, back } = LOW;
    const G = g.createLinearGradient(0, see(0, top, back)[1], 0, see(0, top, z)[1]);
    G.addColorStop(0, c(ink.steel, 0.6, 0.24));
    G.addColorStop(1, c(ink.steel, 0.4, 0.4));
    g.fillStyle = G;
    g.beginPath();
    for (const [x, at] of [[from, z], [from, back], [400, back], [400, z]]) g.lineTo(...see(x, top, at));
    g.fill();
  };
  /** Its edge, over whatever stands behind it. */
  const parapet = (g: Pen) => {
    const [x, y] = see(LOW.from, LOW.top, LOW.z);
    box(g, x - 0.8, y - 2.4, EDGE - x, 3.4, bright);
    box(g, x - 0.8, y + 1, EDGE - x, 1.1, dark);
  };
  return {
    draw: (g: Pen, onRoof: (g: Pen) => void) => {
      side(g, TALL, LOW.top);
      front(g, TALL);
      side(g, LOW, 150);
      roof(g);
      onRoof(g);
      front(g, LOW);
      parapet(g);
    },
  };
}
