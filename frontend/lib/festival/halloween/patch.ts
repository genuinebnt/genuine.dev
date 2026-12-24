import { ownOf } from "../../themeOptions";
import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { footOf, stretchArea, thinningOut, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import type { bats } from "./bats";
import { graves } from "./graves";
import { halloweenInks } from "./inks";
import type { pumpkins } from "./pumpkin";

/** Narrower than this nothing fits beside the title, and under `WIDE` only a tree and a pumpkin do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 124;
const PERIOD = 6;
const DEEP = { phone: 44, wide: 66 };
const HEADROOM = { phone: 74, empty: 126, lost: 154 };

/** A pumpkin patch on the last evening of October: beside the Articles page's title, and where a page is not. */
export function patch(look: Look, moving: boolean, { bat, flyer }: ReturnType<typeof bats>, { pumpkin, face }: ReturnType<typeof pumpkins>) {
  const { light, tone } = look;
  const { fallen, lamp } = halloweenInks(look);
  const pick = dayOrNight(look);
  const soil: Rgb = light ? [214, 206, 200] : [40, 39, 48];
  const bark = tone(light ? 0.62 : 0.5, light ? [84, 74, 88] : [150, 144, 170]);
  const [plank, plankDark] = [pick("#9c9098", "#5a5666"), pick("#766b75", "#403d4b")];
  const [iron, ironDark, ironLight] = [pick("#4a4854", "#3a3946"), pick("#33313c", "#26252f"), pick("#7c7a88", "#777487")];
  const [straw, strawDark, strawLight] = [pick("#d9b871", "#a48a55"), pick("#b3904c", "#77643f"), pick("#efd99c", "#c9ae76")];
  const [felt, feltDark, band] = [pick("#4d4560", "#3d3850"), pick("#383246", "#2b283b"), pick("#d2823f", "#c98043")];
  const glass = pick("#f3cf84", "#ffd586");

  /** A picket fence from `x0` to `x1` that has seen better years: 17 high, and no two pickets stand alike. */
  const fence = (g: Pen, x0: number, x1: number, y: number, seed: number) => {
    const q = seeded(seed);
    line(g, plankDark, 1.5, `M${x0} ${y - 5} L${x1} ${y - 5.6} M${x0} ${y - 12} L${x1} ${y - 11.4}`);
    for (let x = x0 + 3; x < x1 - 1; x += 7) {
      const [lean, tall] = [(q() - 0.5) * 0.2, 14.6 + q() * 3];
      if (q() < 0.1) continue;
      at(g, x, y, lean, 1, () => {
        fill(g, plank, `M-1.7 0 V${-tall + 2} L0 ${-tall} L1.7 ${-tall + 2} V0 z`);
        fill(g, plankDark, `M.7 0 V${-tall + 0.9} L1.7 ${-tall + 2} V0 z`);
      });
    }
  };
  /** A bare tree 80 high whose boughs all bend one way. */
  const bareTree = (g: Pen, seed: number, leaves = 9) => {
    const q = seeded(seed);
    const tips: [number, number][] = [];
    const bough = (x: number, y: number, a: number, long: number, thick: number, depth: number) => {
      const bend = a + (q() - 0.5) * 0.5;
      const [mx, my] = [x + Math.cos(bend) * long * 0.55, y + Math.sin(bend) * long * 0.55];
      const turn = bend + (q() - 0.36) * 0.7;
      const [ex, ey] = [mx + Math.cos(turn) * long * 0.5, my + Math.sin(turn) * long * 0.5];
      g.lineWidth = thick;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(mx, my, ex, ey);
      g.stroke();
      if (depth === 0) return void tips.push([ex, ey]);
      const forks = depth > 2 ? 3 : 2;
      for (let i = 0; i < forks; i++) bough(ex, ey, turn + (i - (forks - 1) / 2) * (0.7 + q() * 0.3), long * (0.66 + q() * 0.14), thick * 0.6, depth - 1);
    };
    g.strokeStyle = bark;
    g.lineCap = "round";
    fill(g, bark, "M-5.4 1 C-2.6 -3 -3 -14 -2.4 -26 L2 -26 C1.8 -14 2 -4 6 1 z");
    bough(-0.2, -24, -1.62, 18, 4, 4);
    for (let i = 0; i < leaves && tips.length; i++) {
      const [x, y] = tips.splice(Math.floor(q() * tips.length), 1)[0];
      g.fillStyle = tone(light ? 0.84 : 0.76, fallen[i % 4]);
      g.beginPath();
      g.ellipse(x, y + 1.6, 1.3, 2.4, (q() - 0.5) * 1.2, 0, TAU);
      g.fill();
    }
  };
  /** An owl 19 high. `blink` from 0 to 1 closes its eyes. */
  const owl = (g: Pen, blink = 0) => {
    const [coat, wing, pale] = [pick("#8d7464", "#7a6658"), pick("#6d584c", "#57483f"), pick("#ead9c4", "#c9b69f")];
    fill(g, wing, "M-1.8 -1 L-1.2 3.4 L1.2 3.4 L1.8 -1 z");
    fill(g, coat, "M-6 -9 C-6.6 -15 -5.4 -17 -6 -19.4 C-4 -18.4 -2 -18.2 0 -18.2 C2 -18.2 4 -18.4 6 -19.4 C5.4 -17 6.6 -15 6 -9 C6 -3 3.4 0 0 0 C-3.4 0 -6 -3 -6 -9 z");
    fill(g, pale, "M-3.4 -8.6 C-3.4 -3.6 -1.6 -1.4 0 -1.4 C1.6 -1.4 3.4 -3.6 3.4 -8.6 z");
    line(g, wing, 0.6, "M-2 -7 l.8 .9 l.8 -.9 M.6 -7 l.8 .9 l.8 -.9 M-.7 -4.8 l.8 .9 l.8 -.9");
    fill(g, wing, "M-6 -10.4 C-7 -6 -5.6 -2.4 -3.4 -.8 C-3.2 -4 -3.6 -8 -6 -10.4 z M6 -10.4 C7 -6 5.6 -2.4 3.4 -.8 C3.2 -4 3.6 -8 6 -10.4 z");
    fill(g, pale, "M-5.4 -13.4 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 M0 -13.4 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0");
    if (blink > 0.5) line(g, wing, 0.7, "M-4.2 -13.2 q1.5 1.1 3 0 M1.2 -13.2 q1.5 1.1 3 0");
    else fill(g, "#241c1a", "M-4.1 -13.4 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M1.3 -13.4 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0");
    if (blink <= 0.5) fill(g, "#fff", "M-3.5 -14 a.45 .45 0 1 0 .9 0 a.45 .45 0 1 0 -.9 0 M1.9 -14 a.45 .45 0 1 0 .9 0 a.45 .45 0 1 0 -.9 0");
    fill(g, pick("#d8963f", "#c98a3c"), "M-.9 -12.4 L.9 -12.4 L0 -10.2 z");
  };
  /** A cauldron on three legs over a small fire, 30 high. `t` in seconds moves the fire and what boils. */
  const cauldron = (g: Pen, t = 0) => {
    const q = (t / PERIOD) * TAU;
    if (!light) glow(g, 0, -3, 26, lamp, 0.3 + 0.04 * Math.sin(q * 5));
    line(g, pick("#8a6a50", "#6b5140"), 2.4, "M-10 -.6 L9 -3 M10 -.6 L-9 -3");
    for (const [x, h, k] of [[-4.6, 5.4, 0], [0, 7.4, 2], [4.6, 5.6, 4]]) {
      const tall = h * (1 + 0.16 * Math.sin(q * 5 + k));
      fill(g, pick("#e58a3c", "#f29a48"), `M${x - 2.6} -2 Q${x - 2.8} ${-2 - tall * 0.5} ${x + 0.4} ${-2 - tall} Q${x + 3} ${-2 - tall * 0.4} ${x + 2.4} -2 z`);
      fill(g, pick("#f8cf7c", "#ffdf98"), `M${x - 1.2} -2 Q${x - 1.2} ${-2 - tall * 0.3} ${x + 0.2} ${-2 - tall * 0.55} Q${x + 1.4} ${-2 - tall * 0.3} ${x + 1.2} -2 z`);
    }
    line(g, pick(ironDark, ironLight), 1.8, "M-9.4 -11 L-11.4 0 M9.4 -11 L11.4 0");
    fill(g, iron, "M-12 -23 C-16.6 -16 -13.6 -7 -5 -6 H5 C13.6 -7 16.6 -16 12 -23 z");
    fill(g, ironDark, "M5 -6 C13.6 -7 16.6 -16 12 -23 H7 C11.4 -16 9.6 -8.6 2 -6 z");
    line(g, ironLight, 1, "M-11.6 -19.6 C-13 -15.4 -11.8 -11.4 -8.8 -9.4");
    const brew = pick("#a3b96a", "#a7c46e");
    fill(g, brew, "M-11.6 -23.6 C-9 -26.4 9 -26.4 11.6 -23.6 z");
    g.fillStyle = brew;
    for (const [x, r, k] of [[-6, 1.9, 0], [-1, 2.6, 0.4], [5.4, 2.1, 0.7]]) {
      const p = (t / 2 + k) % 1;
      g.beginPath();
      g.arc(x, -25 - p * 1.4, r * (0.5 + 0.5 * Math.sin(p * Math.PI)), 0, TAU);
      g.fill();
    }
    fill(g, ironDark, "M-13.6 -24.4 q0 -1.4 1.6 -1.4 H-11 v2.8 H-12 q-1.6 0 -1.6 -1.4 z");
    line(g, iron, 2.2, "M-13 -23 H13");
    line(g, ironLight, 0.6, "M-12.6 -23.6 H8");
  };
  /** A broom that leans, its brush up: 46 high. */
  const broom = (g: Pen) => {
    line(g, pick("#8a6a50", "#6f5644"), 1.8, "M0 0 L0 -34");
    fill(g, straw, "M-1.4 -30 C-5.4 -34 -6.4 -42 -5 -48 L-2.6 -46.4 L-1.2 -49 L.4 -46.8 L2.4 -48.8 L3.4 -46.6 L5.6 -47.6 C6.4 -41 5 -34 1.4 -30 z");
    line(g, strawDark, 0.6, "M-.8 -33 C-3 -37 -3.6 -42 -3.2 -46 M0 -33 L0 -46.6 M.9 -33 C2.8 -37 3.6 -42 3.4 -46");
    line(g, band, 1.4, "M-2.6 -32.8 H2.6");
  };
  /** A pointed hat 22 high, its tip bent over. */
  const hat = (g: Pen) => {
    fill(g, felt, "M-7.6 -1.6 C-6.4 -8 -4.4 -14 -1.4 -18.4 C1 -21.6 5.6 -21.8 8.4 -18.2 C5.4 -18.8 3.8 -17.6 4 -14.6 C4.6 -10 6.4 -5.6 7.8 -1.6 z");
    fill(g, feltDark, "M7.8 -1.6 C6.4 -5.6 4.6 -10 4 -14.6 C3.8 -17.6 5.4 -18.8 8.4 -18.2 C5 -20 2 -18.4 1.8 -14.6 C2 -9.6 3 -5 4 -1.6 z");
    fill(g, band, "M-7 -4.4 C-3 -3 3 -3 6.8 -4.4 L7.8 -1.4 C3 .2 -3 .2 -7.8 -1.4 z");
    fill(g, felt, "M-14 -1 C-8 -3.2 -7.4 -1.8 0 -.8 C7.4 -1.8 8 -3.2 14 -1 C9 2 -9 2 -14 -1 z");
  };
  /** The one with the cut smile, 25 high. The light in it burns at `flame`. */
  const carved = (g: Pen, flame = 1, wearsHat = false) => {
    if (!light) {
      glow(g, 0, -10, 30, lamp, 0.34 * flame);
      haze(g, 0, 1.4, 26, 3.4, 0, `rgb(${lamp})`, 0.4 * flame);
    }
    pumpkin(g, 0, 0.6, 0.8, { n: 5, seed: 4, leaf: wearsHat ? 0 : 1 });
    face(g, 0, -11.4, 0.8, flame);
    if (wearsHat) at(g, 1.6, -23.4, 0.12, 0.94, () => hat(g));
  };
  /** Three pumpkins, the middle one carved. 56 wide. */
  const heap = (g: Pen, flame = 1) => {
    pumpkin(g, 20, 0.4, 0.6, { H: 14, n: 4, seed: 9, leaf: 1 });
    pumpkin(g, -20, 0.6, 0.5, { H: 16, n: 4, seed: 6 });
    carved(g, flame);
  };
  /** Maize cut and bound to dry, 44 high, with a pumpkin at its foot. */
  const sheaf = (g: Pen) => {
    const q = seeded(8);
    for (let i = 0; i < 17; i++) {
      const s = (i - 8) / 8;
      const ink = [straw, strawDark, strawLight][Math.floor(q() * 3)];
      line(g, ink, 1.7, `M${s * 13} 0 Q${s * 3} -20 ${s * 9 + (q() - 0.5) * 2} ${-38 - q() * 7}`);
      if (i % 2) line(g, ink, 1.4, `M${s * 6} -${30 + (i % 4)} q${s * 7} -3 ${s * 11 + (s < 0 ? -2 : 2)} 5`);
    }
    line(g, band, 1.8, "M-4.6 -21.6 Q0 -20 4.6 -21.6");
    pumpkin(g, 15, 0.6, 0.44, { H: 14, n: 4, seed: 7 });
  };
  /** A handcart 46 wide full of pumpkins. */
  const cart = (g: Pen) => {
    for (const [x, y, s, seed] of [[-9, -14, 0.44, 3], [7, -14, 0.5, 5], [-1, -20.6, 0.42, 9]]) pumpkin(g, x, y, s, { H: 14, n: 4, seed });
    line(g, plankDark, 1.8, "M15 -12 L31 -17 M-13 -8 L-15 0");
    fill(g, plank, "M-20 -17 H17 L14 -7 H-16.4 z");
    line(g, plankDark, 0.8, "M-19 -13.6 H16 M-17.8 -10.2 H15");
    line(g, plankDark, 1.5, "M5 -6 m-6 0 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0");
    line(g, plankDark, 0.9, "M5 -12 V0 M-1 -6 H11 M.8 -10.2 L9.2 -1.8 M9.2 -10.2 L.8 -1.8");
  };
  /** Trees without leaves far off: small faint ones at the back, and before them a few larger ones in twos and threes with gaps between. */
  const farWood = (g: Pen, x: number, w: number, y: number, tall: number, seed: number) => {
    const q = seeded(seed);
    const tree = (along: number, high: number, strength: number) => {
      const share = along / w;
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, share * 6, (1 - share) * 6)) * strength;
      g.translate(x + along, y);
      g.scale(((q() < 0.5 ? -1 : 1) * high * (0.76 + q() * 0.5)) / 80, high / 80);
      bareTree(g, Math.round(seed * 31 + along * 7), 0);
      g.restore();
    };
    for (let along = tall * 0.2; along < w; along += tall * (0.14 + q() * 0.5)) tree(along, tall * (0.34 + q() * 0.3), light ? 0.15 : 0.26);
    for (let along = tall * (0.4 + q()); along < w - tall * 0.3; along += tall * (1.1 + q() * 1.9))
      for (let i = 0; i < 1 + Math.floor(q() * 3); i++) tree(along + i * tall * (0.2 + q() * 0.24), tall * (0.62 + q() * 0.62), light ? 0.27 : 0.46);
  };
  /** Leaves and small pumpkins that lie about from `x0` to `x1`. */
  const strewn = (g: Pen, x0: number, x1: number, y: (x: number) => number, deep: number, count: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) {
      const x = x0 + q() * (x1 - x0);
      g.fillStyle = tone((light ? 0.78 : 0.7) + q() * 0.18, fallen[Math.floor(q() * 4)]);
      g.beginPath();
      g.ellipse(x, y(x) - 1 + q() * deep, 2.2 + q() * 1.2, 0.9 + q() * 0.5, (q() - 0.5) * 0.7, 0, TAU);
      g.fill();
    }
  };
  /** The full moon of that evening, 2 × `r` wide, with a few soft seas. */
  const fullMoon = (g: Pen, x: number, y: number, r: number) => {
    if (!light) glow(g, x, y, r * 1.5, [238, 226, 196], 0.24);
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fillStyle = pick("#e3e6ee", "#cfc7ae");
    g.fill();
    g.clip();
    const q = seeded(6);
    g.fillStyle = pick("rgba(150,160,184,.2)", "rgba(120,112,96,.2)");
    for (let i = 0; i < 15; i++) {
      const [a, d] = [q() * TAU, Math.sqrt(q()) * r];
      g.beginPath();
      g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.05 + q() * 0.2), r * (0.05 + q() * 0.14), q() * 3, 0, TAU);
      g.fill();
    }
    g.restore();
  };
  const far = tone(light ? 0.5 : 0.1);
  /** Bats far off, about 0, 0. `t` moves their wings. */
  const flock = (g: Pen, spread: number, count: number, seed: number, t = 0) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) {
      const [x, y, r] = [(q() - 0.5) * spread, (q() - 0.5) * spread * 0.44, 3 + q() * 3.4];
      bat(g, x + Math.sin((t / PERIOD) * TAU + i) * 5, y + Math.cos((t / PERIOD) * TAU + i * 2) * 3, r, Math.sin((t / PERIOD) * TAU * (5 + (i % 3)) + i), (q() - 0.5) * 0.5, light ? far : tone(0.42, [176, 172, 200]));
    }
  };

  // ── Beside the Articles title ──
  const beyond = graves(look, { bat }, bareTree);
  const flame = (t: number) => 0.9 + 0.07 * Math.sin((t / PERIOD) * TAU * 5) + 0.04 * Math.sin((t / PERIOD) * TAU * 8 + 1);
  /** The owl blinks twice in a while. */
  const blinks = (t: number) => (moving && (t % PERIOD < 0.16 || Math.abs((t % PERIOD) - 0.4) < 0.08) ? 1 : 0);
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const wide = w >= WIDE;
    const y = floor - 1;
    const put = (share: number) => x + w * share;
    /** The old house, which everything in the yard stands round. */
    const home = put(0.62);
    const smiles = wide ? { x: home - 78, size: 1 } : { x: put(0.34), size: 0.86 };
    return {
      area: stretchArea(room, TALLEST),
      movesIn: wide ? stretchArea(room, TALLEST) : { x: smiles.x - 26, y: floor - 60, w: w * 0.6, h: 62 },
      still: (g) => {
        const land = wholeStretch(room);
        if (wide) beyond.lies(g, room, y - 1);
        if (wide) fullMoon(g, home + 26, floor - 62, 25);
        farWood(g, x, w, y - 1, wide ? 40 : 26, 7);
        g.fillStyle = thinningOut(g, land.x, land.w, soil, 0.95, 0.08);
        g.fillRect(land.x, y - 2, land.w, 2.6);
        if (!wide) {
          at(g, put(0.74), y, 0, 0.78, () => bareTree(g, 21));
          strewn(g, put(0.1), put(0.94), () => y, 1, 12, 6);
          return;
        }
        at(g, home, y - 2, 0, 0.74, () => oldHouse(g));
        fence(g, home - 204, home - 40, y - 1, 5);
        at(g, home + 70, y, 0, 1.04, () => bareTree(g, 21));
        // It leans on the trunk.
        at(g, home + 56, y - 1, 0.25, 0.94, () => broom(g));
        at(g, home + 96, y - 1, 0, 0.92, () => sheaf(g));
        at(g, home - 178, y - 1, 0, 1, () => cart(g));
        strewn(g, home - 214, home + 130, () => y, 1, 34, 6);
      },
      move: (g, t) => {
        if (wide) {
          beyond.moves(g, room, y - 1, (t / PERIOD) * TAU);
          at(g, home - 112, floor - 88, 0, 1, () => flock(g, 78, 5, 4, t));
          at(g, home - 130, y - 17, 0, 0.92, () => owl(g, blinks(t)));
        }
        at(g, smiles.x, y - 1, 0, smiles.size, () => (wide ? heap(g, flame(t)) : carved(g, flame(t))));
      },
    };
  };

  // ── Where a page is not ──
  /** A tall old house, 118 high, that leans as it likes. Its door stands open. */
  const oldHouse = (g: Pen) => {
    const [wall, wallDark, roof, roofDark] = [pick("#8f8a9c", "#46435a"), pick("#736e82", "#343246"), pick("#5a5368", "#262436"), pick("#474155", "#1c1b2a")];
    // A chimney, the main house, and a tower beside it.
    fill(g, wallDark, "M19.4 -50 L20.6 -86 L27.6 -85.4 L28.6 -44 z M19.2 -85.4 h9.8 v-3 h-9.8 z");
    fill(g, wall, "M-14 0 L-15.4 -44 L31 -46 L30 0 z");
    fill(g, wallDark, "M22 0 L22.6 -45.6 L31 -46 L30 0 z");
    fill(g, roof, "M-19 -42.6 C-12 -50 -4 -62 5 -76 C14 -66 26 -54 36 -44.4 L33.4 -42 L-16 -40.4 z");
    line(g, roofDark, 0.9, "M-12 -46.4 C4 -48 18 -48.4 31.6 -47.6 M-6.6 -53 C6 -54.4 16 -54.4 25 -53.6 M-1.2 -61 C6 -61.8 12 -61.8 17.6 -61");
    fill(g, wall, "M-34 0 L-35.6 -66 L-12 -67.4 L-11.4 0 z");
    fill(g, wallDark, "M-18 0 L-17.4 -67 L-12 -67.4 L-11.4 0 z");
    fill(g, roof, "M-39.6 -63.6 C-33 -74 -27 -92 -21 -113 C-18.4 -96 -13.6 -78 -7.4 -65.4 L-9.4 -63.4 L-37.6 -61.6 z");
    line(g, roofDark, 0.9, "M-34.6 -69.4 C-26 -71 -18 -71.4 -10.8 -70.8 M-29.8 -80 C-25 -81 -20 -81.2 -15.2 -80.6 M-25.8 -92 C-23 -92.6 -20.6 -92.6 -18 -92.2");
    line(g, roofDark, 1, "M-21 -112 V-119 M-24 -116 H-17.6 l-1.6 -1.6 M-17.6 -116 l-1.6 1.6");
    const pane = (x: number, y: number, w: number, h: number, lit = true) => {
      const shape = `M${x} ${y} V${y - h} Q${x + w / 2} ${y - h - w * 0.6} ${x + w} ${y - h} V${y} z`;
      if (lit && !light) glow(g, x + w / 2, y - h / 2, w * 2.4, lamp, 0.24);
      fill(g, lit ? glass : roofDark, shape);
      line(g, roof, 0.9, `${shape} M${x + w / 2} ${y} V${y - h - w * 0.3} M${x} ${y - h * 0.5} H${x + w}`);
      line(g, roof, 1.4, `M${x - 1.2} ${y + 0.4} H${x + w + 1.2}`);
    };
    pane(-28, -46, 7.4, 9);
    pane(-28, -22, 7.4, 9, false);
    pane(12, -26, 7.6, 9);
    pane(-5, -26, 7.6, 9);
    fill(g, glass, "M2.6 -56.6 a3.4 3.4 0 1 0 6.8 0 a3.4 3.4 0 1 0 -6.8 0");
    line(g, roof, 0.9, "M2.6 -56.6 h6.8 M6 -60 v6.8");
    if (!light) glow(g, 6, -7, 20, lamp, 0.34);
    fill(g, glass, "M1 0 V-12 Q6 -19 11 -12 V0 z");
    line(g, roof, 1.4, "M1 0 V-12 Q6 -19 11 -12 V0");
    fill(g, roofDark, "M11 0 V-12.6 L17.4 -14.6 V2.4 z");
    fill(g, wallDark, "M-2 0 H14 V2 H-2 z M-4 2 H16 V4.4 H-4 z");
  };
  /** Whoever lives there has just left, on their broom: 26 long, flying left. */
  const flier = (g: Pen) => {
    const ink = light ? tone(0.66) : tone(0.5, [150, 146, 178]);
    line(g, ink, 1.1, "M-13 1.4 L9 -.6");
    fill(g, ink, "M8 -2.2 L16.4 -4.6 L15 -1.6 L17 .2 L14.6 1 L15.6 3 L8 .8 z M-3.6 1 C-2.4 -2.4 -1.6 -5.4 -3 -7.6 L1 -8.4 C3.4 -6 5.4 -3 8.6 -2.6 C5 -.4 2 .4 .8 .4 L-1.6 5.4 L-3.6 5 z");
    fill(g, ink, "M-4.6 -9 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 M-6.6 -10 L-3.4 -10.8 L-.8 -17 L.6 -11.6 L2.6 -11.6 L-6.4 -9.2 z");
    line(g, ink, 1.1, "M-2.6 -5.6 L-8 .6");
  };
  const nobodyHome = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.56 : part.kind === "empty" ? 0.94 : 1.14;
    const homeAt = phone ? w - 78 : Math.min(w - 250, besideNumber + 30);
    const rise = (x: number) => Math.exp(-(((x - homeAt) / (phone ? 70 : 170)) ** 2)) * (phone ? 8 : 18);
    const floor = (x: number) => ground + (phone ? 12 : 20) - rise(x) + Math.sin(x * 0.007) * (phone ? 1.4 : 3);
    const house = { x: homeAt, y: floor(homeAt) + 2 };
    const moonAt = { x: house.x + 34 * s, y: house.y - 68 * s, r: 43 * s };
    const smileAt = { x: homeAt - (phone ? 72 : 210), size: phone ? 0.92 : 1.44 };
    const pot = { x: homeAt + (phone ? 50 : 150), size: phone ? 0.7 : 1.16 };
    return {
      area,
      movesIn: { x: phone ? 0 : w * 0.3, y: area.y, w: phone ? w : w * 0.7, h: h - area.y },
      still: (g) => {
        g.save();
        clip(g);
        fullMoon(g, moonAt.x, moonAt.y, moonAt.r);
        farWood(g, phone ? -20 : w * 0.06, w * 1.1, ground + (phone ? 14 : 24), phone ? 36 : 62, 11);
        const G = g.createLinearGradient(0, ground - 18, 0, h);
        G.addColorStop(0, `rgb(${light ? [220, 213, 208] : [46, 45, 56]})`);
        G.addColorStop(1, `rgb(${light ? [196, 186, 182] : [26, 25, 33]})`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, floor(x));
        g.lineTo(w, h);
        g.fill();
        at(g, house.x, house.y, 0, s, () => oldHouse(g));
        // The way to the open door.
        const door = { x: house.x + 6 * s, y: house.y + 4 * s };
        fill(g, light ? "rgba(240,232,222,.9)" : "rgba(120,108,104,.4)", `M${door.x - 5 * s} ${door.y} C${door.x - 8 * s} ${door.y + 16 * s} ${door.x - 60 * s} ${door.y + 12 * s} ${door.x - 74 * s} ${h + 4} H${door.x - 24 * s} C${door.x - 20 * s} ${door.y + 26 * s} ${door.x + 8 * s} ${door.y + 18 * s} ${door.x + 6 * s} ${door.y} z`);
        if (!light) haze(g, door.x - 4 * s, door.y + 5 * s, 34 * s, 7 * s, 0, `rgb(${lamp})`, 0.3);
        const lower = phone ? 11 : 17;
        fence(g, phone ? w - 52 : homeAt + 60, w + 6, floor(w - 40) + lower - 3, 5);
        fence(g, homeAt - (phone ? 150 : 460), homeAt - (phone ? 96 : 290), floor(homeAt - 300) + lower - 3, 3);
        if (!phone) {
          at(g, w - 60, floor(w - 60) + 10, 0, 1.36, () => bareTree(g, 21));
          at(g, homeAt - 330, floor(homeAt - 330) + lower, 0, 1.2, () => sheaf(g));
          at(g, homeAt - 118, floor(homeAt - 118) + lower - 4, 0, 1.1, () => cart(g));
        }
        for (const [dx, size, seed] of phone
          ? [[-104, 0.4, 5], [30, 0.36, 7]]
          : [[-262, 0.66, 5], [-180, 0.5, 7], [74, 0.6, 9], [214, 0.7, 3], [-520, 0.56, 8]])
          pumpkin(g, homeAt + dx, floor(homeAt + dx) + lower + (seed % 3) * 2, size, { H: 14 + (seed % 3), n: 4, seed, leaf: 1 });
        strewn(g, 0, w, (x) => floor(x) + 4, h - ground - (phone ? 16 : 26), phone ? 40 : 150, 8);
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        const across = moving ? t / PERIOD : 0.42;
        const lower = phone ? 11 : 17;
        at(g, pot.x, floor(pot.x) + lower, 0, pot.size, () => cauldron(g, t));
        at(g, smileAt.x, floor(smileAt.x) + lower + 2, 0, smileAt.size, () => carved(g, flame(t), true));
        at(g, moonAt.x + moonAt.r * 0.7, moonAt.y - moonAt.r * 0.3, 0, phone ? 0.7 : 1.2, () => flock(g, 84, phone ? 4 : 7, 4, t));
        if (!phone && ownOf("halloween", look).bats !== "none") flyer(g, moonAt.x + moonAt.r * 1.5 + Math.sin(across * TAU) * 8, moonAt.y + 6 + Math.cos(across * TAU) * 5, 15, Math.sin(across * TAU * 6), -0.14);
        const over = { x: moonAt.x + (0.5 - across) * moonAt.r * 6.4, y: moonAt.y - moonAt.r * 0.36 + Math.sin(across * TAU) * 4 };
        g.globalAlpha = Math.min(1, Math.sin(across * Math.PI) * 4);
        at(g, over.x, over.y, 0.05, phone ? 0.7 : 1.1, () => flier(g));
        g.globalAlpha = 1;
        g.restore();
      },
    };
  };

  return { beyond, besideTitle, nobodyHome, fence, bareTree, owl, cauldron, broom, hat, carved, heap, sheaf, cart, farWood, fullMoon, oldHouse, strewn, soil };
}
