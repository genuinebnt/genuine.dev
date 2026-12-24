import type { Drawing, Part } from "../costume";
import type { cherry } from "../cherry";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { footOf, stretchArea, thinningOut, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { songbird } from "../songbird";
import { brookside } from "./brookside";
import { springInks } from "./inks";

type Room = NonNullable<Part["room"]>;
/** Narrower than this nothing fits beside the title, and under `WIDE` only a tree and a stone lantern do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 100;
/** Seconds between two looks round of a bird, seconds the boat takes to rock once, and seconds a petal takes down the brook. */
const LOOKS = 6;
const ROCKS = 6;
const FLOWS = 12;
const DEEP = { phone: 50, wide: 78 };
const HEADROOM = { phone: 56, empty: 116, lost: 116 };

/** A garden by the water while the cherries flower: beside the Articles page's title, and where a page is not. */
export function garden(look: Look, moving: boolean, { petal, blossom, pinks, bark }: ReturnType<typeof cherry>) {
  const { light, tone } = look;
  const { vermilion, lamp } = springInks(look);
  const pick = dayOrNight(look);
  const bird = songbird(look);
  const beyond = brookside(look, { pinks, bark });
  const olive: Rgb = light ? [122, 142, 72] : [164, 182, 112];
  const [red, redDark, redLight] = [tone(light ? 0.92 : 0.78, vermilion), tone(light ? 1 : 0.5, light ? [160, 50, 36] : vermilion), tone(light ? 0.8 : 0.92, light ? [236, 126, 98] : [240, 128, 98])];
  const [stone, stoneDark, stoneEdge] = [pick("#c3c6c4", "#7f858c"), pick("#a2a7a6", "#5f666e"), pick("#7f8685", "#a3abb3")];
  const [wood, woodDark] = [pick("#b08a68", "#8a6c58"), pick("#805f47", "#5a463c")];
  const moss: Rgb = light ? [196, 208, 176] : [62, 78, 66];
  const water: Rgb = light ? [186, 208, 224] : [44, 62, 86];

  /** A stone lantern 46 high. After dark its fire is lit. */
  const stoneLantern = (g: Pen) => {
    if (!light) glow(g, 0, -27, 34, lamp, 0.26);
    fill(g, stone, "M-9 0 L-7.4 -3.4 H7.4 L9 0 z M-5.4 -3.4 L-3.4 -6 V-17 L-5 -19 H5 L3.4 -17 V-6 L5.4 -3.4 z");
    fill(g, stoneDark, "M1.2 -6 V-17 H3.4 V-6 L5.4 -3.4 H2 z M3 -3.4 H7.4 L9 0 H4 z");
    fill(g, stone, "M-9 -21 L-6.4 -19 H6.4 L9 -21 L8.4 -22.4 H-8.4 z M-6 -22.4 H6 V-32 H-6 z");
    fill(g, pick("#7b8078", "#ffd592"), "M-3.6 -23.8 H3.6 V-30.6 H-3.6 z");
    line(g, stoneDark, 0.9, "M0 -23.8 V-30.6 M-3.6 -27.2 H3.6");
    fill(g, stone, "M-13.4 -31.4 Q-14.4 -33.6 -12.6 -34 Q-5.6 -35.2 -3 -40.4 H3 Q5.6 -35.2 12.6 -34 Q14.4 -33.6 13.4 -31.4 Q0 -33.6 -13.4 -31.4 z");
    fill(g, stoneDark, "M3 -40.4 Q5.6 -35.2 12.6 -34 Q14.4 -33.6 13.4 -31.4 Q9 -32.2 5 -32.5 Q3.4 -36 1 -40.4 z");
    fill(g, stone, "M-2.6 -40.4 Q-3.4 -42.6 -1.6 -43.6 L0 -46.4 L1.6 -43.6 Q3.4 -42.6 2.6 -40.4 z");
    line(g, stoneEdge, 0.5, "M-13.4 -31.4 Q0 -33.6 13.4 -31.4 M-12.6 -34 Q-5.6 -35.2 -3 -40.4 H3 Q5.6 -35.2 12.6 -34 M-9 -21 H9 M-9 0 H9");
    // Moss on the shaded side of the roof and round the foot.
    fill(g, tone(light ? 0.6 : 0.5, [128, 150, 84]), "M-12.4 -34 Q-8.4 -34.8 -6 -36.8 Q-6.4 -34.6 -9.4 -33.6 z M-9 0 Q-8 -2 -5.4 -1.6 Q-3.4 -.4 -2 0 z M4 0 Q5.6 -1.6 8 -1.2 L9 0 z");
  };
  /** A red paper parasol over a bench with a red cloth, tea and three dumplings on it. 60 wide and 58 high. */
  const teaBench = (g: Pen) => {
    line(g, woodDark, 1.6, "M9 0 V-50");
    // The parasol: ribs run from its top to a rim that hangs a little between them.
    const RIBS = 8;
    const rim = (i: number) => -21 + (60 * i) / RIBS;
    const edgeOf = (i: number) => -35 - Math.sin((i / RIBS) * Math.PI) * 1.6;
    for (let i = 0; i < RIBS; i++) {
      g.fillStyle = i % 2 ? red : redLight;
      g.beginPath();
      g.moveTo(9, -54);
      g.quadraticCurveTo(9 + (rim(i) - 9) * 0.7, -49, rim(i), edgeOf(i));
      g.quadraticCurveTo((rim(i) + rim(i + 1)) / 2, edgeOf(i) - 1.8, rim(i + 1), edgeOf(i + 1));
      g.quadraticCurveTo(9 + (rim(i + 1) - 9) * 0.7, -49, 9, -54);
      g.fill();
    }
    g.strokeStyle = redDark;
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = 0; i <= RIBS; i++) {
      g.moveTo(9, -54);
      g.quadraticCurveTo(9 + (rim(i) - 9) * 0.7, -49, rim(i), edgeOf(i));
    }
    g.stroke();
    // A white ring painted round it, and its cap.
    g.strokeStyle = pick("rgba(255,246,238,.85)", "rgba(255,232,214,.7)");
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-8.4, -42.4);
    g.quadraticCurveTo(9, -47.4, 26.4, -42.4);
    g.stroke();
    fill(g, woodDark, "M7.4 -53.4 L8.2 -57 h1.6 L10.6 -53.4 z");
    // The bench.
    line(g, woodDark, 2, "M-22 0 V-9 M20 0 V-9");
    fill(g, red, "M-27 -12.4 h52 v2.2 l.8 6.4 q-3 .8 -5.6 0 l-.6 -5 h-41.2 l-.6 5 q-2.8 .8 -5.6 0 l.8 -6.4 z");
    line(g, redDark, 0.6, "M-27 -10.2 H25 M-21.6 -8.8 H19.6");
    // A bowl of tea, and dumplings on a stick: pink, white and green.
    fill(g, pick("#5c6f63", "#7d9284"), "M-19 -17.6 h7.6 q-.2 4 -2.2 5 h-3.2 q-2 -1 -2.2 -5 z");
    line(g, pick("#8fae6a", "#a9c486"), 0.9, "M-18.4 -17.5 h6.4");
    fill(g, pick("#f7f3ee", "#cfc8c2"), "M-7.6 -13.8 h14 l-1.6 1.4 h-10.8 z");
    line(g, woodDark, 0.7, "M-7 -15.6 H7.4");
    for (const [x, ink] of [[-4, pick("#eda0b6", "#e9a3b7")], [-0.4, pick("#fffaf4", "#f3ece6")], [3.2, pick("#a7c27e", "#a9c486")]] as const) {
      g.fillStyle = ink;
      g.strokeStyle = tone(0.4, [150, 110, 110]);
      g.lineWidth = 0.35;
      g.beginPath();
      g.arc(x, -15.7, 1.9, 0, TAU);
      g.fill();
      g.stroke();
    }
  };
  /** An arched bridge over a brook, 84 across, its ends on 0. */
  const bridge = (g: Pen) => {
    const arch = (x: number, up = 0) => -15 * Math.cos((x / 42) * (Math.PI / 2)) ** 0.9 - up;
    const curve = (up: number, from = -42, to = 42) => {
      g.beginPath();
      for (let x = from; x <= to; x += 2) g.lineTo(x, arch(x, up));
    };
    // Its legs stand in the water.
    line(g, redDark, 1.8, `M-15 2 V${arch(-15)} M15 2 V${arch(15)}`);
    g.lineCap = "butt";
    for (const [up, ink, width] of [[1, redDark, 4.2], [3.4, red, 1.6], [8.6, red, 1.1], [13.6, redLight, 1.7]] as const) {
      g.strokeStyle = ink;
      g.lineWidth = width;
      curve(up);
      g.stroke();
    }
    g.strokeStyle = red;
    for (let x = -36; x <= 36; x += 6) {
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(x, arch(x, 3));
      g.lineTo(x, arch(x, 13));
      g.stroke();
    }
    for (const x of [-42, -21, 0, 21, 42]) {
      const y = arch(x);
      fill(g, red, `M${x - 1.5} ${y + 1} V${y - 15.6} h3 V${y + 1} z`);
      fill(g, pick("#3f3a44", "#6d6a78"), `M${x - 1.8} ${y - 15} h3.6 v-1.4 q.4 -1.8 -1.8 -3.4 q-2.2 1.6 -1.8 3.4 z`);
    }
  };
  /** One rounded cloud of blossom: darker flowers behind and below, light ones in front. */
  const cloud = (g: Pen, x: number, y: number, a: number, b: number, q: () => number) => {
    const n = Math.round(a * b * 0.42);
    for (let i = 0; i < n; i++) {
      const [turn, far] = [q() * TAU, Math.sqrt(q())];
      const [dx, dy] = [Math.cos(turn) * far * a, Math.sin(turn) * far * b];
      const lit = (i / n) * 0.7 + (0.5 - dy / b / 2) * 0.3;
      g.fillStyle = tone((light ? 0.86 : 0.62) + q() * 0.14, lit < 0.3 ? pinks.d : lit < 0.56 ? pinks.b : pinks.a);
      g.globalAlpha = lit < 0.3 ? 0.55 : 0.92;
      g.beginPath();
      g.arc(x + dx, y + dy, 0.9 + q() * 1.2, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < n / 13; i++) {
      const [turn, far] = [q() * TAU, Math.sqrt(q()) * 0.94];
      blossom(g, x + Math.cos(turn) * far * a, y + Math.sin(turn) * far * b, 1.9 + q() * 0.9, q() * 6, 0.8 + q() * 0.2);
    }
  };
  /** An old cherry tree 72 high in full flower, leaning to the right when `lean` is 1. */
  const cherryTree = (g: Pen, seed: number, lean = 1) => {
    const q = seeded(seed);
    const trunk = tone(light ? 0.82 : 0.56, bark);
    g.save();
    g.scale(lean, 1);
    cloud(g, 14, -48, 17, 10, q);
    cloud(g, -14, -42, 15, 9, q);
    fill(g, trunk, "M-6.4 0 Q-2.8 -2 -3 -9 Q-3.6 -17 -8 -23 L-17 -33 L-15.6 -34 L-6 -26.4 Q-3.2 -30 -3.6 -41 L-1.8 -41.4 Q-.8 -32 .8 -27 Q5 -33 14 -39.4 L15 -38.4 Q7.4 -31 4.4 -23 Q2.4 -16 3.6 -8.4 Q4.2 -2.6 8.4 0 Q4 -1.2 1.6 0 Q-1.6 -1.4 -6.4 0 z");
    line(g, tone(light ? 0.34 : 0.8, light ? [240, 226, 220] : [30, 26, 34]), 0.6, "M-.6 -6 h2.6 M-.8 -11 h2.2 M-1.4 -16.4 h2 M-2.6 -21 h2.2 M.4 -13.6 h1.6");
    cloud(g, -17, -36, 11, 7, q);
    cloud(g, 20, -40, 12, 7.6, q);
    cloud(g, 2, -56, 19, 12, q);
    cloud(g, -4, -45, 9, 6, q);
    g.restore();
  };
  /** A low bamboo fence tied with cord, from `x0` to `x1`. */
  const fence = (g: Pen, x0: number, x1: number, y: number) => {
    const [cane, joint] = [tone(light ? 0.72 : 0.5, [176, 164, 104]), tone(light ? 0.85 : 0.7, light ? [116, 104, 58] : [206, 196, 150])];
    line(g, cane, 1.3, `M${x0} ${y - 5} H${x1} M${x0} ${y - 11} H${x1}`);
    for (let x = x0 + 3; x < x1; x += 7) {
      line(g, cane, 1.7, `M${x} ${y} V${y - 15}`);
      line(g, joint, 0.5, `M${x - 0.8} ${y - 8} h1.6 M${x - 0.8} ${y - 14.6} h1.6`);
      line(g, pick("#4b4038", "#2c2824"), 0.7, `M${x - 1} ${y - 11.8} l2 1.6 M${x + 1} ${y - 11.8} l-2 1.6`);
    }
  };
  const rock = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, 0, s, () => {
      fill(g, stone, "M-9 0 Q-9 -4 -5 -6 Q-1 -8.4 3 -6.4 Q8.6 -4.4 9 0 z");
      fill(g, stoneDark, "M2 -6.6 Q8.6 -4.4 9 0 H1 Q4.4 -2.6 2 -6.6 z");
      fill(g, tone(light ? 0.6 : 0.5, [128, 150, 84]), "M-6 -5.4 Q-1 -8.4 3 -6.4 Q0 -5.6 -1.6 -4.4 Q-4 -5.6 -6 -5.4 z");
    });
  const fallenPetals = (g: Pen, x0: number, x1: number, y: number, deep: number, count: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) petal(g, x0 + q() * (x1 - x0), y - 1 + q() * deep, (q() - 0.5) * 0.6, 3 + q() * 1.8, light ? 0.5 : -0.5, light ? 1 : 0.76);
  };
  /** Cherry trees in flower on the far side, soft and without detail. */
  const farTrees = (g: Pen, x: number, w: number, y: number, tall: number, seed: number) => {
    const q = seeded(seed);
    g.save();
    for (let along = x + tall; along < x + w - tall; along += tall * (0.5 + q() * 0.9)) {
      const share = (along - x) / w;
      const R = tall * (0.3 + q() * 0.24);
      g.globalAlpha = Math.min(1, share * 5, (1 - share) * 5) * (light ? 0.7 : 0.5);
      g.fillStyle = tone(light ? 0.34 : 0.3, bark);
      g.fillRect(along - 0.5, y - R, 1, R);
      for (let i = 0; i < R * 7; i++) {
        const [turn, far] = [q() * TAU, Math.sqrt(q())];
        g.fillStyle = tone((light ? 0.5 : 0.34) + q() * 0.3, q() < 0.6 ? pinks.a : pinks.b);
        g.beginPath();
        g.arc(along + Math.cos(turn) * far * R * 1.3, y - R * 1.1 + Math.sin(turn) * far * R * 0.76, 0.8 + q() * 1.2, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  };
  /** The light on the brook's water, and petals that come down with it from under the bridge. Both are back after one `turn`. */
  const flowing = (g: Pen, x: number, y: number, half: number, turn: number) => {
    const glints = [[-0.56, 4.6, 0.3], [0.1, 5.4, 0.34], [-0.2, 2.6, 0.46], [-0.76, 0.6, 0.3], [0.42, 0.8, 0.3]];
    line(g, pick("rgba(255,255,255,.95)", "rgba(180,204,232,.62)"), 0.8, glints.map(([from, up, long], i) => `M${x + half * (from + Math.sin(turn * 2 + i * 1.9) * 0.07)} ${y - up} h${half * long}`).join(" "));
    for (const [i, side] of [-0.46, 0.2, 0.6].entries()) {
      const down = (turn / TAU + i * 0.37) % 1;
      g.globalAlpha = Math.min(1, down * 6, (1 - down) * 6);
      petal(g, x + half * side * (0.7 + 0.3 * down) + Math.sin(turn * 3 + i) * 1.6, y - 6 + down * 6.4, 0.3 + Math.sin(turn + i) * 0.5, 2.6 + down, light ? 0.5 : -0.5);
    }
    g.globalAlpha = 1;
  };
  /** A brook under the bridge at `x`, `half` wide each way, its near edge on `y`: it lies between two banks and comes towards the reader. */
  const brook = (g: Pen, x: number, y: number, half: number) => {
    fill(g, `rgb(${water})`, `M${x - half * 0.7} ${y - 7} H${x + half * 0.7} C${x + half * 0.76} ${y - 4} ${x + half} ${y - 2.4} ${x + half} ${y + 1.4} H${x - half} C${x - half} ${y - 2.4} ${x - half * 0.76} ${y - 4} ${x - half * 0.7} ${y - 7} Z`);
    for (const m of [-1, 1]) {
      fill(g, `rgb(${moss})`, `M${x + m * half * 1.5} ${y + 1.4} C${x + m * half * 1.36} ${y - 4} ${x + m * half * 1.1} ${y - 7.6} ${x + m * half * 0.66} ${y - 7.4} C${x + m * half * 0.74} ${y - 4} ${x + m * half * 0.98} ${y - 2.6} ${x + m * half} ${y + 1.4} Z`);
      rock(g, x + m * half * 0.96, y + 1, 0.56);
    }
  };

  // ── Beside the Articles title ──
  /** How far along the stone lantern stands, which a bird sits on. */
  const LANTERN = 0.49;
  const BRIDGE = 0.632;
  const large = (g: Pen, room: Room, y: number) => {
    const { x, w } = room;
    const land = wholeStretch(room);
    const put = (share: number) => x + w * share;
    beyond.lies(g, room, y - 1.4);
    farTrees(g, x, w, y - 1, 30, 7);
    g.fillStyle = thinningOut(g, land.x, land.w, moss, light ? 0.95 : 0.9, 0.08);
    g.fillRect(land.x, y - 2.4, land.w, 2.8);
    // Tea under the tree, by the bridge.
    const over = put(BRIDGE);
    fence(g, put(0.717), put(0.817), y - 1.6);
    brook(g, over, y - 1, 38);
    at(g, put(0.282), y - 1.6, 0, 1.24, () => cherryTree(g, 4));
    at(g, put(0.377), y - 1.6, 0, 1.04, () => teaBench(g));
    at(g, over, y - 5, 0, 1, () => bridge(g));
    if (!light) haze(g, put(LANTERN), y - 1, 30, 4, 0, `rgb(${lamp})`, 0.3);
    at(g, put(LANTERN), y - 1.6, 0, 1.06, () => stoneLantern(g));
    rock(g, put(LANTERN) + 14, y - 1.2, 0.7);
    fallenPetals(g, put(0.18), put(0.46), y - 1.6, 1, 16, 6);
    fallenPetals(g, put(0.7), put(0.84), y - 1.6, 1, 11, 9);
  };
  const small = (g: Pen, { x, w }: Room, y: number) => {
    farTrees(g, x, w, y - 1, 20, 3);
    g.fillStyle = thinningOut(g, x, w, moss, light ? 0.95 : 0.9, 0.12);
    g.fillRect(x, y - 2.2, w, 2.6);
    at(g, x + w * 0.27, y - 1.4, 0, 0.72, () => stoneLantern(g));
    at(g, x + w * 0.68, y - 1.4, 0, 0.66, () => cherryTree(g, 4));
    fallenPetals(g, x + w * 0.3, x + w * 0.94, y - 1.4, 1, 8, 6);
  };
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const wide = w >= WIDE;
    const perch = wide ? { x: x + w * LANTERN - 1, y: floor - 51.4, size: 0.72 } : { x: x + w * 0.27 - 1, y: floor - 35.2, size: 0.58 };
    return {
      area: stretchArea(room, TALLEST),
      movesIn: wide ? stretchArea(room, TALLEST) : { x: perch.x - 20, y: perch.y - 18, w: 40, h: 22 },
      still: (g) => (wide ? large : small)(g, room, floor - 0.5),
      move: (g, t) => {
        bird(g, perch.x, perch.y, perch.size, -1, olive, (t / LOOKS) * TAU, true);
        if (!wide) return;
        beyond.moves(g, room, floor - 1.9, (t / FLOWS) * TAU);
        flowing(g, x + w * BRIDGE, floor - 1.5, 38, (t / FLOWS) * TAU);
      },
    };
  };

  // ── Where a page is not ──
  /** A flat river boat 84 long, the water's face at 0. A small lantern hangs at its bow and petals have fallen into it. */
  const boat = (g: Pen) => {
    fill(g, woodDark, "M-40 -8.4 Q-20 -5.4 0 -5.4 Q22 -5.4 42 -10.4 L40 -7 Q24 -2.6 0 -2.6 Q-22 -2.6 -39 -5.6 z");
    line(g, wood, 1.2, "M-20 -5 V-7 M-4 -4.6 V-6.4 M12 -4.8 V-6.8");
    for (const [x, turn] of [[-28, 0.2], [-23, -0.3], [-13, 0.1], [-9, 0.4], [3, -0.2], [7, 0.3], [18, -0.1], [22, 0.2]]) petal(g, x, -6 - (Math.abs(x) > 20 ? 0.8 : 0), turn, 4, 0.6);
    fill(g, wood, "M-41.6 -9.4 Q-21 -4.6 0 -4.6 Q22 -4.6 43.6 -11.6 Q42 -4.6 34 .8 Q0 3 -33 .8 Q-40 -3.4 -41.6 -9.4 z");
    line(g, woodDark, 0.7, "M-39.6 -5.4 Q-20 -1.4 0 -1.4 Q22 -1.4 41 -7 M-41.6 -9.4 Q-21 -4.6 0 -4.6 Q22 -4.6 43.6 -11.6");
    line(g, pick("#c8a988", "#a98a74"), 0.7, "M-40 -8.2 Q-20 -3.8 0 -3.8 Q22 -3.8 42 -10.2");
    line(g, woodDark, 1.2, "M36 -9.4 Q35 -22 28.6 -23");
    at(g, 28.6, -17, 0, 0.72, () => {
      if (!light) glow(g, 0, 0, 30, lamp, 0.34);
      line(g, woodDark, 0.8, "M0 -8.4 V-6");
      fill(g, pick("#fff3e2", "#ffdca0"), "M-3.6 -5.4 Q-6.6 0 -3.6 5.4 H3.6 Q6.6 0 3.6 -5.4 z");
      line(g, pick("rgba(150,110,80,.6)", "rgba(150,84,40,.6)"), 0.5, "M-4.8 -2.8 Q0 -1.8 4.8 -2.8 M-5.2 0 Q0 1 5.2 0 M-4.8 2.8 Q0 3.8 4.8 2.8");
      fill(g, pick("#4a444e", "#6a6470"), "M-3.8 -6.8 h7.6 v1.6 h-7.6 z M-3.8 5.2 h7.6 v1.6 h-7.6 z");
    });
  };
  /** The boat has come loose and drifts among the fallen petals; its rope hangs from the landing. */
  const adrift = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.86 : 1.3;
    const shore = ground + (phone ? 9 : 14);
    const landing = phone ? w - 74 : w - 190;
    const boatAt = { x: phone ? w - 170 : Math.min(landing - 210, besideNumber - 70), y: shore + (phone ? 17 : 26) };
    const deck = shore - (phone ? 1 : 2);
    /** Petals lie on the water in long rafts, and drift with it. */
    const rafts = (g: Pen, t: number) => {
      const q = seeded(18);
      const n = phone ? 90 : 260;
      for (let i = 0; i < n; i++) {
        const lane = i % 5;
        const y = shore + 6 + ((h - shore - 9) * (lane + 0.5)) / 5 + (q() - 0.5) * (phone ? 4 : 8);
        // Two in three lie close together, which is how the water gathers them.
        const middle = w * (0.2 + 0.17 * ((i * 3) % 5)) + lane * 23;
        const x = (i % 3 ? middle + (q() + q() - 1) * (phone ? 44 : 100) : w * q()) + Math.sin(t * TAU + lane) * 5;
        petal(g, x, y, (q() - 0.5) * 0.5, (phone ? 2.8 : 3.6) + q() * 1.8 + lane * 0.3, 0.42);
      }
    };
    return {
      area,
      movesIn: { x: 0, y: deck - 32 * s, w, h: h - deck + 32 * s },
      still: (g) => {
        g.save();
        clip(g);
        farTrees(g, phone ? -30 : w * 0.12, w * 1.2, shore + 1, phone ? 28 : 46, 11);
        const G = g.createLinearGradient(0, shore, 0, h);
        G.addColorStop(0, `rgba(${water},${light ? 0.55 : 0.75})`);
        G.addColorStop(1, `rgba(${light ? [160, 190, 214] : [30, 44, 66]},.85)`);
        g.fillStyle = G;
        g.fillRect(0, shore, w, h - shore);
        // The far bank, and the trees' colour in the water under it.
        g.fillStyle = thinningOut(g, -w * 0.1, w * 1.2, moss, light ? 0.95 : 0.9, 0.24);
        g.fillRect(0, shore - 2, w, 3.4);
        const q = seeded(3);
        for (let i = 0; i < w / 9; i++) {
          g.fillStyle = tone(light ? 0.4 : 0.3, i % 3 ? pinks.a : pinks.b);
          g.globalAlpha = 0.5;
          g.fillRect(w * 0.2 + q() * w * 0.8, shore + 3 + q() * (phone ? 9 : 16), 8 + q() * 22, 0.9);
        }
        g.globalAlpha = 1;
        g.strokeStyle = pick("rgba(255,255,255,.8)", "rgba(160,190,224,.32)");
        g.lineWidth = 0.8;
        g.beginPath();
        for (let i = 0; i < w / 16; i++) {
          const [x, y] = [q() * w, shore + 6 + q() * (h - shore - 8)];
          g.moveTo(x, y);
          g.lineTo(x + 6 + q() * 20, y);
        }
        g.stroke();
        // This side: a bank with a tree and a stone lantern, and a landing on posts.
        const bank = (x: number) => shore - 3 - Math.sin(Math.min(1, (x - landing) / (w - landing)) * 1.5) * (phone ? 7 : 12);
        g.fillStyle = `rgb(${moss})`;
        g.beginPath();
        g.moveTo(landing - 26 * s, h);
        g.bezierCurveTo(landing + 2 * s, h - 6, landing + 8 * s, shore + 14 * s, landing + 16 * s, shore + 8 * s);
        g.quadraticCurveTo(landing + 19 * s, shore + 2, landing + 24 * s, bank(landing + 24 * s));
        for (let x = landing + 24 * s; x <= w + 4; x += 4) g.lineTo(x, bank(x));
        g.lineTo(w + 4, h);
        g.fill();
        rock(g, landing + 34 * s, shore + 13 * s, s * 0.8);
        rock(g, landing + 50 * s, shore + 20 * s, s * 1.1);
        const treeAt = phone ? w - 22 : w - 66;
        at(g, treeAt, bank(treeAt) + 2, 0, s * 1.12, () => cherryTree(g, 11, -1));
        const lanternAt = landing + (phone ? 27 : 42) * s;
        if (!light) haze(g, lanternAt, bank(lanternAt) + 2, 36 * s, 6 * s, 0, `rgb(${lamp})`, 0.3);
        at(g, lanternAt, bank(lanternAt) + 2, 0, s * 0.92, () => stoneLantern(g));
        for (const x of [-30, -8, 14]) line(g, woodDark, 2 * s, `M${landing + x * s} ${deck + 13 * s} V${deck}`);
        fill(g, wood, `M${landing - 36 * s} ${deck - 2.6 * s} H${landing + 26 * s} v${3.4 * s} H${landing - 36 * s} z`);
        line(g, woodDark, 0.7, `M${landing - 36 * s} ${deck + 0.8 * s} H${landing + 26 * s} M${landing - 20 * s} ${deck - 2.6 * s} v${3.4 * s} M${landing - 3 * s} ${deck - 2.6 * s} v${3.4 * s}`);
        // The mooring post, and the rope that no longer holds anything.
        fill(g, woodDark, `M${landing - 33 * s} ${deck - 2 * s} v${-12 * s} h${4 * s} v${12 * s} z`);
        line(g, pick("#c4ab84", "#b09a7a"), 1.3 * s, `M${landing - 33.4 * s} ${deck - 9 * s} h${4.8 * s} M${landing - 33.4 * s} ${deck - 7.2 * s} h${4.8 * s} M${landing - 33 * s} ${deck - 8 * s} q${-5 * s} ${3 * s} ${-4.4 * s} ${12 * s} q${-1 * s} ${6 * s} ${-9 * s} ${6.4 * s}`);
        fallenPetals(g, landing + 20 * s, w, bank(w) + 6, h - bank(w) - 8, phone ? 10 : 26, 8);
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        g.save();
        g.beginPath();
        g.rect(0, 0, landing - 28 * s, h);
        g.clip();
        const drift = moving ? t / ROCKS : 0.1;
        rafts(g, drift / 2);
        const sway = Math.sin(drift * TAU);
        g.fillStyle = light ? "rgba(70,96,124,.2)" : "rgba(6,10,20,.42)";
        g.beginPath();
        g.ellipse(boatAt.x + sway * 3, boatAt.y + 3 * s, 40 * s, 3 * s, 0, 0, TAU);
        g.fill();
        at(g, boatAt.x + sway * 3, boatAt.y + sway * 0.7, sway * 0.012, s, () => boat(g));
        g.restore();
        bird(g, landing - 31 * s, deck - 14 * s, 0.8 * s, -1, olive, (t / LOOKS) * TAU, true);
        g.restore();
      },
    };
  };

  return { beyond, besideTitle, adrift, stoneLantern, teaBench, bridge, brook, flowing, cherryTree, fence, rock, fallenPetals, farTrees, olive, moss };
}
