import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { eggs } from "../eggs";
import type { Ink } from "../inks";
import { quietMeadow } from "./quietMeadow";

const FOUNTAIN = 58;
/** The two arches of the crown, and how far they reach to each side. Only the one in front has eggs. */
const ARCHES = [50, 25] as const;
const EGGS = 24;
const [FEET, TOP] = [-21, -86];
const COLOURS: readonly Ink[] = ["p", "y", "b"];
/** One egg has come off and lies on the rim. Twice a minute the sparrow gives it a push: where it lies, seconds it is pushed at, and for how long it rolls. */
const [REST, PUSHES, ROLLS] = [[-39, 41], [2.4, 32.4], 3.4] as const;
/** So long after a push it is there, and turns round. */
const TURNS = 13.2;
/** The houses round the square: x, how wide, how high up to the roof, how high the roof. */
const HOUSES = [[-262, 44, 30, 22], [-208, 40, 26, 24], [-100, 44, 32, 22], [134, 64, 44, 30]] as const;
const SHUTTER = [-84, -27] as const;

/** Changelog: the village fountain has got its crown for Easter, green garlands with hundreds of eggs. The first guest is having a bath. */
export const fountainCrown: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, shine, ink, pick, dark, leaf, leafDark, lamp } = quietMeadow(look);
  const { egg } = eggs(look);
  const { pale, near, window, behind } = farAway(look, { day: [150, 118, 96], night: [184, 160, 146] });
  const [stone, stoneLight, stoneDark] = [pick("#cfc9c4", "#77757f"), pick("#e4dfda", "#93919b"), pick("#aca5a1", "#595762")];
  const [water, foam] = [ink(0.62, 0.62, [96, 160, 200]), pick("#7ab6da", "#8fbfd6")];
  const [back, wing, belly] = [ink(0.88, 0.76, [156, 108, 78]), ink(0.9, 0.64, [118, 80, 60]), pick("#f0e2d2", "#d4c6ba")];
  const windows = burns ? window([255, 196, 110], 0.5) : near;

  const square = (g: Pen) => {
    for (const [x, w, h, roof] of HOUSES) {
      fill(g, pale, `M${x} 1V${-h}H${x + w}V1Z`);
      fill(g, near, `M${x - 3} ${-h}L${x + w / 2} ${-h - roof}L${x + w + 3} ${-h}Z`);
      // The timber of the walls.
      line(g, near, 1.4, `M${x + 0.7} 0V${-h}M${x + w - 0.7} 0V${-h}M${x} ${-h / 2}H${x + w}M${x + w * 0.36} 0V${-h}M${x + w * 0.66} 0V${-h}M${x + 1} ${-h / 2}L${x + w * 0.36} ${-h}M${x + w - 1} ${-h / 2}L${x + w * 0.66} ${-h}`);
    }
    for (const [x, y] of [[-240, -22], [160, -36], [-190, -18]]) fill(g, windows, `M${x} ${y}h7v7.4h-7Z`);
  };
  /** Somebody opens the shutters, looks at the square for a while, and closes them again. */
  const shutter = (g: Pen, t: number) => {
    const opens = momentOf(t, [6], 38, 1.2);
    const [x, y] = SHUTTER;
    fill(g, windows, `M${x} ${y}h10v10h-10Z`);
    for (const side of [0, 1]) {
      const wide = 5 * (1 - 1.8 * opens);
      fill(g, near, side ? `M${x + 10} ${y}h${-wide}v10h${wide}Z` : `M${x} ${y}h${wide}v10h${-wide}Z`);
    }
  };
  const cobbles = (g: Pen) => {
    const across = g.createLinearGradient(-420, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.6], [0.85, 0.8], [1, 0.3]] as const) across.addColorStop(share, `rgba(${light ? "196,186,180" : "84,80,92"},${much})`);
    fill(g, across, `M-420 1Q-200 -1.4 0 -1.8T${RIGHT} -1V1Z`);
  };
  /** Where an arch is, `share` of the way from its left foot to its right one. */
  const onArch = (half: number, share: number) => {
    const a = Math.PI * (1 - share);
    return [Math.cos(a) * half, FEET + (TOP - FEET) * Math.max(0, Math.sin(a)) ** 0.86] as const;
  };
  /** Box and fir, bound close; `near` is how large everything on it is. */
  const garland = (g: Pen, half: number, count: number, near: number) => {
    const q = seeded(half);
    const way = Array.from({ length: 41 }, (_, i) => onArch(half, i / 40).join(" ")).join("L");
    line(g, leafDark, 6.6 * near, `M${way}`);
    for (let i = 0; i < 84; i++) {
      const [share, side] = [(i + 0.5) / 84, i % 2 ? 1 : -1];
      const [[x, y], [nx, ny]] = [onArch(half, share), onArch(half, share + 0.01)];
      const along = Math.atan2(ny - y, nx - x);
      const out = side * (2 + q() * 1.2) * near;
      oval(g, i % 3 ? leaf : leafDark, x - Math.sin(along) * out, y + Math.cos(along) * out, 2.7 * near, 1.5 * near, along + side * 0.45);
    }
    for (let i = 0; i < count; i++) {
      const [x, y] = onArch(half, (i + 0.5) / count);
      oval(g, ink(0.96, 0.84, paints[COLOURS[i % COLOURS.length]]), x, y + 0.6, 2.8, 3.7, (q() - 0.5) * 0.7);
    }
  };
  const basin = (g: Pen) => {
    fill(g, stoneDark, "M-5 -20V-42H5V-20Z");
    fill(g, stone, "M-5 -20V-42H1.6V-20Z");
    // Out of the middle grows a lamp, a ball of milky glass.
    line(g, stoneDark, 2.2, "M0 -42V-60");
    oval(g, lit("#f4efe2", "#ffe2a4"), 0, -66, 6.6);
    fill(g, stoneDark, "M-4 -58H4L3 -61.4H-3ZM-2.6 -72H2.6L0 -76Z");
    fill(g, stone, "M-17 -43Q-13 -35 -4 -34H4Q13 -35 17 -43Z");
    oval(g, water, 0, -43, 15.4, 1.9);
    oval(g, water, 0, -19.4, 51, 4);
  };
  const front = (g: Pen) => {
    fill(g, stone, "M-52 1L-54 -17Q0 -12.6 54 -17L52 1Z");
    fill(g, stoneDark, "M28 1L29 -15.2L54 -17L52 1Z");
    line(g, stoneDark, 0.8, "M-28 1L-29 -15");
    fill(g, stoneLight, "M-57 -20Q0 -14.6 57 -20V-16Q0 -10.6 -57 -16Z");
  };
  /** Four jets out of the upper bowl; what runs in them is where the lighter strokes go. */
  const jets = (g: Pen, t: number) => {
    for (const side of [-1, 1]) for (const [from, to] of [[15, 29], [9, 14]]) {
      const way = `M${side * from} -42Q${side * (to + 1)} -40 ${side * to} -19`;
      line(g, water, 2, way);
      g.save();
      g.setLineDash([3, 4]);
      g.lineDashOffset = -t * 21;
      line(g, foam, 1.2, way);
      g.restore();
      const wave = (t * 1.4 + from * 0.1) % 1;
      g.globalAlpha = 1 - wave;
      g.strokeStyle = foam;
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(side * to, -18.8, 2 + 6 * wave, 0.7 + 1.1 * wave, 0, 0, TAU);
      g.stroke();
      g.globalAlpha = 1;
    }
  };
  /** How high the rim of the basin is at x: round, and seen a little from above. */
  const rimAt = (x: number) => -20 + 2.7 * (1 - (x / 57) ** 2);
  /** A sparrow, its feet at 0, 0, looking to the right (or to the left, with `way` -1). `bows` is how far it bends down, `wild` how much it flutters. */
  const sparrow = (g: Pen, way: number, bows: number, wild: number, beats: number, open: number) => {
    line(g, dark, 0.7, "M-1 0V-3M1.6 0V-3");
    g.scale(0.62 * way, 0.62);
    at(g, 0, -5, 0.5 * bows, 1, () => {
      fill(g, wing, "M-7 -4L-18 -7L-17 -2.4L-8 0Z");
      fill(g, back, "M-10 1C-12 -8 -6 -14 1 -14C8 -14 11 -8 10 1Q0 5 -10 1Z");
      fill(g, belly, "M-1 2.6C-1.4 -6 2 -10 6 -10C10.4 -8 11 -3 10 1Q5 3.4 -1 2.6Z");
      at(g, 4.4, -13.6, 0.2 * bows, 1, () => {
        oval(g, belly, 0, 0, 6.8, 6.4);
        fill(g, back, "M-6.8 0C-7 -8 6 -9 6.8 -1.4C3 -3.4 -1 -3 -2.6 -.6C-3.6 1 -5 2.4 -6 2.6Z");
        fill(g, pick("#6b5a58", "#a08c84"), "M5.6 -1.8L12 .4L5.6 2.4Z");
        eyes(g, [[2.8, -1]], 1.5, open, dark);
      });
      at(g, -2, -7, -0.2 - wild * (0.9 + 0.7 * beats), 1, () => {
        fill(g, wing, "M2 -3C-4 -5 -11 -3 -14 2C-9 4 -2 4.4 2 2Z");
        line(g, belly, 0.8, "M-10 .6Q-5 -1.4 0 -.8");
      });
    });
  };
  const bow = (g: Pen, flutter: number) => {
    const colour = ink(0.96, 0.84, paints.p);
    for (const side of [-1, 1]) line(g, colour, 2.2, `M0 0Q${side * 5 + flutter} 6 ${side * 7 + 2.6 * flutter} 13`);
    fill(g, colour, "M0 0C-4 -7 -12 -6 -11 0C-10 5 -4 4 0 0C4 -7 12 -6 11 0C10 5 4 4 0 0Z");
    oval(g, colour, 0, 0, 2.4);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => square(g));
        cobbles(g);
        shine(g, FOUNTAIN, -66, 30, 1.1);
        if (!light) haze(g, FOUNTAIN, 0, 80, 4, 0, `rgb(${lamp})`, 0.3);
        at(g, FOUNTAIN, 0, 0, 1, () => {
          basin(g);
          garland(g, ARCHES[1], 0, 0.8);
        });
      },
      moves: (g, seconds) => {
        behind(g, () => shutter(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        // In the second half of the minute everything comes back from the other side.
        const isBack = seconds >= 30;
        const t = seconds - PUSHES[isBack ? 1 : 0];
        const [from, to] = isBack ? [REST[1], REST[0]] : REST;
        const rolled = t < 0 ? 0 : 1 - (1 - Math.min(1, t / ROLLS)) ** 2.4;
        const lies = from + (to - from) * rolled;
        const way = Math.sign(to - from);
        /** Beside the egg it waits; one push, a look after it, and then off it hops, to wait for it over there. */
        const [here, there] = [from - way * 11, to + way * 11];
        const hops = smooth((t - 7) / 6);
        const stands = here + (there - here) * hops;
        const pushes = momentOf(t, [-0.35], 0.35, 0.22);
        const jumps = hops > 0 && hops < 1 ? Math.abs(Math.sin(hops * Math.PI * 7)) * 3.4 : 0;
        // To look the other way it hops, and turns in the air.
        const turns = Math.max(0, Math.min(1, (t - TURNS) / 0.3));
        const faces = way * (turns < 0.5 ? 1 - (4 / 3) * turns : 1 / 3 - (4 / 3) * turns);
        const bursts = momentOf(t, [0.35, 3.2], 0.7, 0.12);
        at(g, FOUNTAIN, 0, 0, 1, () => {
          jets(g, seconds);
          front(g);
          garland(g, ARCHES[0], EGGS, 1);
          at(g, 0, TOP - 1, 0, 1, () => bow(g, often(21)));
          at(g, lies, rimAt(lies) - 2.6, (lies - REST[0]) / 3.4 + 1.5, 1, () => egg(g, 0, 4.6, 9.4, 0, 8));
          at(g, stands + 2 * way * pushes, rimAt(stands) + 0.6 - jumps - 5 * Math.sin(turns * Math.PI) - 2.4 * bursts, 0, 1, () => sparrow(g, faces, pushes, Math.max(bursts, jumps > 0.4 || (turns > 0 && turns < 1) ? 0.7 : 0), often(420), blinks(seconds, 8)));
        });
      },
    },
  };
};
