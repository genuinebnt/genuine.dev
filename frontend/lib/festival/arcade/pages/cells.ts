import { farAway } from "../../far";
import { jointOf, reachOf } from "../../joints";
import { smooth, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { EVENING_LAMP } from "../../twilight";
import { CELL, arcadeInks, dithered, mixed } from "../pixels";

/** The sheet a picture is drawn on, in cells: from beyond where it thins out to its right end, and up to over its top. */
const [LEFT, END, TOP] = [-184, 116, -62];
export const END_OF_SHEET = END;
const [WIDE, HIGH] = [END - LEFT, -TOP];
/** Shapes may be written down to here, for some figures hang from their 0, 0; whatever is under the picture's ground is not seen. */
const BOTTOM = 40;
/** Where things stand: their feet are in the uppermost of the three rows of grass. */
export const FLOOR = -2;
/** What lies far away begins and ends in single cells, over this many of them. */
const THINS = 44;

export type Place = readonly [x: number, y: number];
/** One material: its three tones, and the line where it lies on another part of the same figure. */
export type Ramp = { lit: string; mid: string; dark: string; line: string };
type Inks = Readonly<Record<string, string>>;

/** Cells that are drawn on by their place, with the stretch of them that is in use. */
function grid() {
  const cells: (string | undefined)[] = new Array(WIDE * (HIGH + BOTTOM));
  let [x1, y1, x2, y2] = [END, BOTTOM, LEFT - 1, TOP - 1];
  return {
    get: (x: number, y: number) => (x < LEFT || x >= END || y < TOP || y >= BOTTOM ? undefined : cells[(y - TOP) * WIDE + x - LEFT]),
    set: (x: number, y: number, colour: string | undefined) => {
      if (x < LEFT || x >= END || y < TOP || y >= BOTTOM) return;
      cells[(y - TOP) * WIDE + x - LEFT] = colour;
      [x1, y1, x2, y2] = [Math.min(x1, x), Math.min(y1, y), Math.max(x2, x), Math.max(y2, y)];
    },
    stretch: () => [x1, y1, x2, y2] as const,
    clear: () => {
      for (let y = y1; y <= y2; y++) cells.fill(undefined, (y - TOP) * WIDE + x1 - LEFT, (y - TOP) * WIDE + x2 - LEFT + 1);
      [x1, y1, x2, y2] = [END, BOTTOM, LEFT - 1, TOP - 1];
    },
  };
}
type Grid = ReturnType<typeof grid>;
const each = (cells: Grid, tell: (x: number, y: number, colour: string) => void) => {
  const [x1, y1, x2, y2] = cells.stretch();
  for (let y = y1; y <= y2; y++)
    for (let x = x1; x <= x2; x++) {
      const colour = cells.get(x, y);
      if (colour) tell(x, y, colour);
    }
};
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The nearest point to x, y on the way from one place to the next, and how far off it is. */
function nearestOn(points: readonly Place[], x: number, y: number): readonly [dx: number, dy: number, off: number] {
  let best: readonly [number, number, number] = [0, 0, Infinity];
  for (let i = 0; i < Math.max(1, points.length - 1); i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1] ?? points[i];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    const [dx, dy] = [x - ax - (bx - ax) * k, y - ay - (by - ay) * k];
    const off = Math.hypot(dx, dy);
    if (off < best[2]) best = [dx, dy, off];
  }
  return best;
}

/** Everything a picture of cells is made with. The light comes from above and from the left, every part has a dark line of one cell around it, and nothing is ever between two cells. */
export function cellPens(look: Look) {
  const { light } = look;
  const ink = arcadeInks(look);
  const [figureCells, partCells, board] = [grid(), grid(), grid()];
  let sun = -1;
  let isOpen = false;

  /** A material from its middle tone by day and by night. Yellow turns green in the usual `shade`, and needs one of its own. */
  const ramp = (day: string, night: string, shade = light ? "#5c3c70" : "#16163a"): Ramp => {
    const mid = light ? day : night;
    return { lit: mixed(mid, "#fff6dc", light ? 0.36 : 0.26), mid, dark: mixed(mid, shade, light ? 0.26 : 0.32), line: mixed(mid, ink.edge, light ? 0.62 : 0.66) };
  };
  const three = (lit: string, mid: string, dark: string): Ramp => ({ lit, mid, dark, line: mixed(dark, ink.edge, 0.45) });
  const ramps = {
    wood: three(ink.woodLit, ink.wood, ink.woodDark),
    stone: three(ink.stoneLit, ink.stone, ink.stoneDark),
    leaf: three(ink.leafLit, ink.leaf, ink.leafDark),
    grass: three(ink.grassLit, ink.grass, ink.grassDark),
    soil: three(ink.soilLit, ink.soil, ink.soilDark),
    gold: three(ink.goldLit, ink.gold, light ? "#c0862a" : "#b98a44"),
    rose: three(ink.roseLit, ink.rose, ink.roseDark),
    gem: three(ink.gemLit, ink.gem, ink.gemDark),
    fur: three(mixed(ink.fur, "#fff0c8", 0.28), ink.fur, ink.furDark),
    scarf: three(mixed(ink.scarf, "#ffffff", 0.3), ink.scarf, ink.scarfDark),
    white: ramp("#f3ece4", "#e4dad4"),
    iron: ramp("#7d8296", "#7a7f9c"),
    skin: ramp("#f2bd94", "#e2a684"),
    tan: ramp("#c98a5e", "#b67a58"),
    brown: ramp("#8a5a3c", "#7d5546"),
    grey: ramp("#a7a3ad", "#928fa6"),
    blue: ramp("#4f79c4", "#5a7fcc"),
    red: ramp("#d8504c", "#d95c58"),
    plum: ramp("#8a5a9c", "#8d66a8"),
  };

  const close = (ownLine?: string) => {
    each(partCells, (x, y) => {
      for (const [dx, dy] of NEXT) {
        if (partCells.get(x + dx, y + dy)) continue;
        const under = figureCells.get(x + dx, y + dy);
        if (ownLine) figureCells.set(x + dx, y + dy, under && under !== ink.edge ? ownLine : ink.edge);
      }
    });
    each(partCells, figureCells.set);
    partCells.clear();
  };
  /** What is drawn inside is one part, with one line around all of it. */
  const joined = (line: string | undefined, draw: () => void) => {
    if (isOpen) return draw();
    isOpen = true;
    draw();
    isOpen = false;
    close(line);
  };
  const pens = {
    /** Several shapes as one part of this material. */
    joined: (of: Ramp, draw: () => void) => joined(of.line, draw),
    /** Shapes without a line around them: a pattern, a shine, a cheek. */
    bare: (draw: () => void) => joined(undefined, draw),
    dot: (x: number, y: number, colour: string, w = 1, h = 1) =>
      joined(undefined, () => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) partCells.set(Math.round(x) + i, Math.round(y) + j, colour);
      }),
    /** Nothing of it is lower than `foot`. */
    ball: (cx: number, cy: number, rx: number, ry: number, of: Ramp, foot = BOTTOM) =>
      joined(of.line, () => {
        for (let y = Math.floor(cy - ry); y < Math.min(foot, cy + ry); y++)
          for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
            const [nx, ny] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
            if (nx * nx + ny * ny > 1) continue;
            const shade = -0.55 * sun * nx + 0.8 * ny;
            partCells.set(x, y, shade < -0.55 ? of.lit : shade > 0.5 ? of.dark : of.mid);
          }
      }),
    /** Its upper left corner is at x, y; `cut` takes away its corners. */
    box: (x: number, y: number, w: number, h: number, of: Ramp, cut = false) =>
      joined(of.line, () => {
        [x, y] = [Math.round(x), Math.round(y)];
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            if (cut && (i === 0 || i === w - 1) && (j === 0 || j === h - 1)) continue;
            const isDark = j === h - 1 || i === (sun < 0 ? w - 1 : 0);
            partCells.set(x + i, y + j, isDark ? of.dark : j === 0 || i === (sun < 0 ? 0 : w - 1) ? of.lit : of.mid);
          }
      }),
    /** An arm, a leg, a pole: along these places, `thick` cells wide. */
    limb: (points: readonly Place[], thick: number, of: Ramp) =>
      joined(of.line, () => {
        const way = points.map(([x, y]) => [Math.round(x) + (thick % 2) / 2, Math.round(y) + (thick % 2) / 2] as const);
        const [xs, ys] = [way.map(([x]) => x), way.map(([, y]) => y)];
        const r = thick / 2;
        for (let y = Math.floor(Math.min(...ys) - r); y < Math.max(...ys) + r; y++)
          for (let x = Math.floor(Math.min(...xs) - r); x < Math.max(...xs) + r; x++) {
            const [dx, dy, off] = nearestOn(way, x + 0.5, y + 0.5);
            if (off > r) continue;
            const shade = -0.6 * sun * dx + 0.8 * dy;
            partCells.set(x, y, shade > r * 0.42 ? of.dark : shade < -r * 0.6 && thick > 3 ? of.lit : of.mid);
          }
      }),
    /** Any shape with corners: lit along its upper edge, dark along its lower one. */
    shape: (corners: readonly Place[], of: Ramp) =>
      joined(of.line, () => {
        const isIn = (x: number, y: number) => {
          let inside = false;
          for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
            const [[ax, ay], [bx, by]] = [corners[i], corners[j]];
            if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
          }
          return inside;
        };
        const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
        for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++)
          for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) {
            if (!isIn(x + 0.5, y + 0.5)) continue;
            const isDark = !isIn(x + 0.5, y + 1.5) || !isIn(x + 0.5 - sun, y + 0.5);
            partCells.set(x, y, isDark ? of.dark : !isIn(x + 0.5, y - 0.5) || !isIn(x + 0.5 + sun, y + 0.5) ? of.lit : of.mid);
          }
      }),
    /** Cells written as letters, the upper left one at x, y. Whatever has no ink stays as it is. */
    rows: (x: number, y: number, rows: readonly string[], inks: Inks, line = ink.edge) =>
      joined(line, () => {
        rows.forEach((row, j) => [...row].forEach((letter, i) => inks[letter] && partCells.set(Math.round(x) + i, Math.round(y) + j, inks[letter])));
      }),
  };

  /** A figure whose own 0, 0 is at x, y on the board, looking the other way if it is `turned`. */
  const figure = (x: number, y: number, draw: (f: typeof pens) => void, turned = false) => {
    sun = turned ? 1 : -1;
    draw(pens);
    sun = -1;
    each(figureCells, (i, j, colour) => board.set(Math.round(x) + (turned ? -1 - i : i), Math.round(y) + j, colour));
    figureCells.clear();
  };
  const cell = (x: number, y: number, colour: string | undefined, w = 1, h = 1) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) board.set(Math.round(x) + i, Math.round(y) + j, colour);
  };
  const flush = (pen: Pen) => {
    const [x1, y1, x2, y2] = board.stretch();
    for (let y = y1; y <= y2; y++)
      for (let x = x1; x <= x2; ) {
        const colour = board.get(x, y);
        const from = x++;
        while (x <= x2 && board.get(x, y) === colour) x++;
        if (!colour) continue;
        pen.fillStyle = colour;
        pen.fillRect(from, y, x - from, 1);
      }
    board.clear();
  };

  /** Draws on a sheet with one pixel for each cell and lays it down large, so that every cell has hard edges at any size. */
  const onSheet = (g: Pen, draw: (pen: Pen) => void) => {
    const sheet = document.createElement("canvas");
    [sheet.width, sheet.height] = [WIDE, HIGH];
    const pen = sheet.getContext("2d")!;
    pen.translate(-LEFT, -TOP);
    draw(pen);
    flush(pen);
    g.imageSmoothingEnabled = false;
    g.drawImage(sheet, LEFT * CELL, TOP * CELL, WIDE * CELL, HIGH * CELL);
    g.imageSmoothingEnabled = true;
  };

  /** What lies far away, in two close tones and without lines. It begins in single cells, and goes on to the right end as the grass does. */
  const behind = (pen: Pen, draw: () => void) => {
    draw();
    each(board, (x, y) => {
      if (!dithered(x, y, smooth((x + 165) / THINS) * 1.05)) board.set(x, y, undefined);
    });
    flush(pen);
  };
  /** Land far away: `top` is how high it is at x. */
  const land = (from: number, to: number, top: (x: number) => number, colour: string, foot = FLOOR) => {
    for (let x = from; x < to; x++) for (let y = Math.round(top(x)); y < foot; y++) board.set(x, y, colour);
  };
  /** Something far away or small, written in one colour: every letter but a point is a cell of it, the lowest row stands on y. */
  const paint = (x: number, y: number, rows: readonly string[], colour: string) => {
    rows.forEach((row, j) => [...row].forEach((letter, i) => letter !== "." && cell(x + i, y - rows.length + j, colour)));
  };
  /** The grass everything stands on. It begins in single cells. */
  const turf = (from = -160, to = END) => {
    for (let x = from; x < to; x++) {
      const share = Math.min(1, (x - from) / 50, to === END ? 1 : (to - x) / 50);
      const at = Math.abs((x * 7919) % 101);
      const rows = [[-3, ink.grassLit], [-2, at % 7 === 3 ? ink.grassDark : ink.grass], [-1, at % 3 ? ink.grass : ink.grassDark]] as const;
      for (const [y, colour] of rows) if (dithered(x, y, share)) board.set(x, y, colour);
      if (share === 1 && at % 11 === 4) board.set(x, -4, ink.grassLit);
    }
  };

  /** Ground one sees into, from the grass at `top` down to the picture's end. Where it breaks off it has a dark line, and no grass grows where it is `worn`. */
  const earth = (from: number, to: number, top: (x: number) => number, worn: (x: number) => boolean = () => false) => {
    const breaksOff = (x: number) => x === from || (x === to - 1 && to < END);
    for (let x = from; x < to; x++) {
      const share = from < -150 ? Math.min(1, (x - from) / 50) : 1;
      const high = Math.round(top(x));
      for (let y = high; y < 0; y++) {
        if (!dithered(x, y, share)) continue;
        const deep = y - high;
        const speck = chance(Math.floor(x / 3), y);
        const soil = speck > 0.9 ? ink.soilLit : speck < 0.1 ? ink.soilDark : ink.soil;
        const grass = worn(x) ? (deep === 0 ? ink.soilDark : soil) : deep === 0 ? ink.grassLit : deep === 1 || (deep === 2 && chance(x, 7) > 0.35) ? ink.grass : deep === 2 || (deep === 3 && chance(x, 3) > 0.7) ? ink.grassDark : soil;
        board.set(x, y, share === 1 && breaksOff(x) ? ink.edge : grass);
      }
    }
  };
  /** The floor of a room, as high as the grass outside. */
  const boards = (from = -160, to = END) => {
    for (let x = from; x < to; x++) {
      const share = Math.min(1, (x - from) / 50);
      const isJoint = ((x % 23) + 23) % 23 === 7;
      for (const [y, colour] of [[-3, ink.woodLit], [-2, isJoint ? ink.woodDark : ink.wood], [-1, ((x % 23) + 23) % 23 === 18 ? ink.woodDark : ink.wood]] as const) if (dithered(x, y, share)) board.set(x, y, colour);
    }
  };

  /** What a lamp gives to the air around it, in cells as everything else. By day there is none. */
  const lampOf = (colour: Rgb) => {
    const lamp = lamplight(look, colour);
    return {
      burns: lamp.burns,
      glass: lamp.glass,
      /** In the light look only what `isArea`, a screen or a plate, gives a little of its colour at dusk: a round light at a lamp would be a sun. */
      halo: (pen: Pen, x: number, y: number, reach: number, alpha: number, on = 1, isArea = false) => {
        if (!lamp.burns || on <= 0 || (light && !isArea)) return;
        const far = light ? Math.min(8, reach) : reach;
        const strong = (light ? 0.5 : alpha) * on;
        for (let j = Math.max(-47, Math.ceil(y - far)); j <= Math.min(FLOOR - 1, y + far); j++)
          for (let i = Math.ceil(x - far); i <= x + far; i++) {
            const near = 1 - Math.hypot(i - x, j - y) / far;
            if (near <= 0) continue;
            const step = Math.floor(near * 3.2) + (dithered(i, j, (near * 3.2) % 1) ? 1 : 0);
            if (!step) continue;
            pen.fillStyle = `rgba(${colour.join()},${((strong * Math.min(4, step)) / 4).toFixed(3)})`;
            pen.fillRect(i, j, 1, 1);
          }
      },
      /** What falls out of a lamp with a hood at dusk in the light look, from cell `from` to `to` at its mouth down to the grass, wider and thinner on its way. */
      falls: (pen: Pen, [from, to]: readonly [number, number], y: number) => {
        if (!light || !lamp.burns) return;
        for (let j = y; j < FLOOR; j++) {
          const share = (j - y) / (FLOOR - y);
          const wider = Math.round(0.42 * (j - y));
          pen.fillStyle = `rgba(${EVENING_LAMP},${(0.42 * (1 - Math.floor(share * 5) / 5)).toFixed(2)})`;
          pen.fillRect(from - wider, j, to - from + 2 * wider, 1);
        }
      },
    };
  };

  /** Inks of what lies far away. Its windows are lit from dusk to dawn only. */
  const far = (inks: { day: Rgb; night: Rgb }) => {
    const layer = farAway(look, inks);
    return { ...layer, window: (lamp: Rgb, much?: number) => (light && !look.isLit(0) ? layer.pale : layer.window(lamp, much)) };
  };

  return { ink, ramps, ramp, figure, cell, flush, onSheet, behind, land, paint, turf, earth, boards, lampOf, far };
}
export type CellPens = ReturnType<typeof cellPens>;
/** What a figure is drawn with. */
export type Figure = Parameters<Parameters<CellPens["figure"]>[2]>[0];

/** An arm or a leg from `from` to `to`, whose two halves are this long: its joint is on that `side`. */
export const bent = (from: Place, to: Place, upper: number, lower: number, side: 1 | -1): readonly [Place, Place, Place] => [from, jointOf(from, to, upper, lower, side), to];
/** The place `k` of the way from one to another. */
export const between = ([ax, ay]: Place, [bx, by]: Place, k: number): Place => [ax + (bx - ax) * k, ay + (by - ay) * k];
/** From one number to another between two seconds, without a hard start or end. */
export const goes = (t: number, from: number, to: number, a = 0, b = 1) => a + (b - a) * smooth((t - from) / (to - from));

/** How somebody stands, sits or walks: where the hip is, the two feet and the two hands, the further ones first. The shoulders are `lean` to the side of the hip. */
export type Pose = { hip: Place; feet: readonly [Place, Place]; hands: readonly [Place, Place]; lean?: number };
/** What somebody is made of: half the width and half the height of the trunk, how long half a leg and half an arm are and how thick, and what each part is made of. */
export type Build = { trunk: Place; leg: number; arm: number; legThick: number; armThick: number; coat: Ramp; sleeve: Ramp; trousers: Ramp; shoe: Ramp; hand: Ramp; shoulders: number; hips: number };
export const shoulderOf = ({ trunk: [, high], shoulders }: Build, { hip: [x, y], lean = 0 }: Pose, i: 0 | 1): Place => [x + lean + (i ? shoulders : -shoulders), y - high * 1.45];
/** Where the head begins: the middle of the neck. */
export const neckOf = ({ trunk: [, high] }: Build, { hip: [x, y], lean = 0 }: Pose): Place => [Math.round(x + lean), Math.round(y - high * 1.85)];
export function legs(f: Figure, build: Build, { hip: [x, y], feet }: Pose, sides: readonly [1 | -1, 1 | -1] = [-1, -1]) {
  feet.forEach((foot, i) => {
    const from: Place = [x + (i ? build.hips : -build.hips), y - 1];
    f.limb(bent(from, foot, build.leg, build.leg, sides[i]), build.legThick, build.trousers);
    f.box(foot[0] - Math.floor(build.legThick / 2) - 0, foot[1] - 1, build.legThick + 1, 2, build.shoe);
  });
}
export function trunk(f: Figure, build: Build, { hip: [x, y], lean = 0 }: Pose) {
  const [wide, high] = build.trunk;
  f.joined(build.coat, () => {
    f.ball(x + lean * 0.3, y - high * 0.62, wide, high * 0.95, build.coat);
    f.ball(x + lean * 0.85, y - high * 1.2, wide * 0.92, high * 0.8, build.coat);
  });
}
export function arm(f: Figure, build: Build, pose: Pose, i: 0 | 1, side: 1 | -1 = i ? -1 : 1) {
  const shoulder = shoulderOf(build, pose, i);
  // An arm does not get longer: what is a cell too far away it does not quite touch.
  const hand = reachOf(shoulder, pose.hands[i], 2 * build.arm);
  f.limb(bent(shoulder, hand, build.arm, build.arm, side), build.armThick, build.sleeve);
  f.ball(Math.round(hand[0]) + 0.5, Math.round(hand[1]) + 0.5, 1.6, 1.6, build.hand);
}

/** A face in cells, looking a little to the right: 14 wide, its chin in the lowest row. */
const FACE = [
  "....ssssss....",
  "..lssssssssss.",
  ".llssssssssss.",
  ".lsssssssssss.",
  ".sssseissseis.",
  ".sssseessseess",
  ".sssseessseess",
  ".dspssssssspp.",
  ".ddsssssssss..",
  "..dssssmmmss..",
  "...dsssssss...",
  ".....ssss.....",
];
/** The same face from the front, for the moment in which somebody turns round. */
const FRONT = ["....ssssss....", "..lssssssssss.", ".llssssssssss.", ".lsssssssssss.", ".sseissseisss.", ".sseesnseesss.", ".sseesnseesss.", ".dsssssssssps.", ".ddsssssssssd.", "..dssmmmsssd..", "...dsssssss...", ".....ssss....."];
const SHUT = [".sssssssssssss", ".ssssssssssss.", ".ssseeesseeess"];
/** A person's head with its chin at x, y. `hair` is written over the face and may begin `over` rows above it; `open` is how far the eyes are. */
export function head(f: Figure, x: number, y: number, skin: Ramp, { hair, inks, over = 0, open = 1, isFront = false, mouth, line }: { hair: readonly string[]; inks: Inks; over?: number; open?: number; isFront?: boolean; mouth: string; line: string }) {
  const face = isFront ? FRONT : open > 0.5 ? FACE : FACE.map((row, j) => SHUT[j - 4] ?? row);
  f.rows(x - 7, y - 11, face, { s: skin.mid, l: skin.lit, d: skin.dark, p: skin.dark, e: "#2a1c28", i: "#fff6ea", m: mouth, n: skin.dark });
  f.rows(x - 7, y - 11 - over, hair, inks, line);
}

/** A number from 0 to 1 that belongs to a cell: whether there is something in it, where the pattern of `dithered` would look like one. */
export const chance = (x: number, y: number) => {
  const mixedUp = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return mixedUp - Math.floor(mixedUp);
};
/** Trees of a far garden or wood, written for `paint`. */
export const FAR_TREES = {
  round: ["....xxxxx....", "..xxxxxxxxx..", ".xxxxxxxxxxx.", "xxxxxxxxxxxxx", "xxxxxxxxxxxxx", "xxxxxxxxxxxxx", ".xxxxxxxxxxx.", "..xxxxxxxxx..", "....xxxxx....", "......x......", "......x......", "......x......", ".....xxx....."],
  bush: ["....xxxx.......", "..xxxxxxxxxx...", ".xxxxxxxxxxxxx.", "xxxxxxxxxxxxxxx", "xxxxxxxxxxxxxxx"],
  tall: ["...x...", "..xxx..", "..xxx..", ".xxxxx.", ".xxxxx.", ".xxxxx.", "xxxxxxx", "xxxxxxx", "xxxxxxx", ".xxxxx.", "...x...", "...x..."],
} as const;

/** Turning round: 1 before, 0 when one sees somebody from the front, and -1 when they look the other way. */
export const turning = (t: number, from: number, long = 0.8) => 1 - 2 * smooth((t - from) / long);
