import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { footOf, stretchArea, thinningOut, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { farm } from "./farm";
import { autumnInks } from "./inks";
import type { litter } from "./litter";
import type { wood } from "./wood";

/** Narrower than this nothing fits beside the title, and under `WIDE` only a tree and a squirrel do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 124;
const PERIOD = 12;
const DEEP = { phone: 44, wide: 66 };
const HEADROOM = { phone: 60, empty: 116, lost: 116 };

/** An orchard at the end of the harvest: beside the Articles page's title, and where a page is not. */
export function orchard(look: Look, moving: boolean, { leafInk, maple, oak, acorn, mushroom }: ReturnType<typeof litter>, { hedgehog, tree, blade }: ReturnType<typeof wood>) {
  const { light, tone } = look;
  const { leaves, lamp } = autumnInks(look);
  const beyond = farm(look, { tree });
  const pick = dayOrNight(look);
  const turf: Rgb = light ? [222, 212, 180] : [62, 58, 42];
  const [plank, plankDark, plankLight] = [pick("#b98d62", "#8e6d52"), pick("#8a6340", "#5e4636"), pick("#d5ae83", "#ab8768")];
  const [post, postDark] = [pick("#94765a", "#7d6552"), pick("#6c5340", "#4e3f34")];
  const [stone, stoneDark] = [pick("#bcb6ac", "#75716e"), pick("#938c82", "#524f50")];
  const apple = [tone(light ? 0.88 : 0.8, [196, 58, 46]), tone(light ? 0.88 : 0.8, [214, 142, 60]), tone(light ? 0.84 : 0.74, [168, 62, 52]), tone(light ? 0.84 : 0.76, [172, 176, 84])];

  const oneApple = (g: Pen, x: number, y: number, r: number, i: number) => {
    g.fillStyle = apple[i % apple.length];
    g.beginPath();
    g.moveTo(x, y - r * 0.8);
    g.bezierCurveTo(x + r * 0.9, y - r * 1.2, x + r * 1.3, y + r * 0.4, x + r * 0.4, y + r);
    g.quadraticCurveTo(x, y + r * 0.8, x - r * 0.4, y + r);
    g.bezierCurveTo(x - r * 1.3, y + r * 0.4, x - r * 0.9, y - r * 1.2, x, y - r * 0.8);
    g.fill();
    line(g, plankDark, 0.5, `M${x} ${y - r * 0.7} q.2 -1 1 -1.5`);
    g.fillStyle = "rgba(255,244,226,.5)";
    g.beginPath();
    g.ellipse(x - r * 0.42, y - r * 0.24, r * 0.2, r * 0.32, 0.4, 0, TAU);
    g.fill();
  };
  /** A crate 26 wide and 15 high, heaped with apples. */
  const crate = (g: Pen, x: number, y: number, seed: number, isFull = true) => {
    const q = seeded(seed);
    if (isFull)
      for (const [row, count] of [[1, 3], [0, 5]] as const)
        for (let i = 0; i < count; i++) oneApple(g, x + (i - (count - 1) / 2) * 4.7 + (q() - 0.5) * 0.8, y - 14.4 - row * 3.6, 2.7, Math.floor(q() * 4));
    for (const up of [0, 5, 10]) {
      g.fillStyle = plank;
      g.fillRect(x - 13, y - up - 4.4, 26, 4);
      g.fillStyle = plankLight;
      g.fillRect(x - 13, y - up - 4.4, 26, 0.8);
    }
    g.fillStyle = plankDark;
    for (const dx of [-13, 10.4]) g.fillRect(x + dx, y - 14.6, 2.6, 14.6);
  };
  /** Three crates of apples, one on top of the others. 58 wide and 40 high. */
  const harvest = (g: Pen) => {
    crate(g, -14, 0, 3, false);
    crate(g, 14, 0, 5);
    crate(g, -11, -15, 9);
    oneApple(g, 31, -2.6, 2.7, 0);
    maple(g, 27, -15.6, 1.2, 8, tone(0.84, leaves[1]), 0.7);
    maple(g, -30, -1.8, -1.4, 9, tone(0.84, leaves[0]), 0.6);
  };
  /** Leaves in a heap `half` wide each way and `tall` high. */
  const heap = (g: Pen, half: number, tall: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < half * tall * 0.34; i++) {
      const x = (q() + q() - 1) * half;
      const top = tall * Math.cos((x / half) * (Math.PI / 2)) ** 1.4;
      const y = -1 - q() * top;
      if (q() < 0.64) maple(g, x, y, q() * TAU, 7.6 + q() * 3, leafInk(q), 0.75);
      else oak(g, x, y, q() * TAU, 7.4 + q() * 2.6, leafInk(q));
    }
  };
  /** A rake standing in such a heap, 46 high. */
  const raked = (g: Pen) => {
    line(g, plankDark, 1.7, "M10 -2 L25 -46");
    line(g, plankLight, 0.6, "M10.4 -4 L24.8 -45.6");
    heap(g, 30, 17, 12);
  };
  /** A red squirrel 29 high that holds an acorn, facing left. `twitch` moves its tail. */
  const squirrel = (g: Pen, twitch = 0) => {
    const [fur, dark, pale] = [tone(light ? 0.82 : 0.76, [186, 92, 48]), tone(light ? 0.86 : 0.56, [146, 66, 34]), pick("#fbeedd", "#e2cdb6")];
    g.save();
    g.translate(6, -2);
    g.rotate(twitch * 0.06);
    g.translate(-6, 2);
    fill(g, dark, "M4 -1 C13 -.6 18 -7 15.6 -14.6 C14.4 -19.4 19.4 -21.6 18.6 -26 C16 -31.4 6.6 -30 6.2 -21.4 C6.6 -15.4 6 -9 1 -5 z");
    fill(g, fur, "M5 -2.6 C11.6 -3 14.8 -8.4 13.2 -14.6 C12.2 -19.6 15.8 -22.4 15.4 -26 C12.4 -28.8 8 -26.6 8 -21 C8.4 -14.6 7.4 -8.4 3.4 -5 z");
    line(g, tone(light ? 0.5 : 0.8, [226, 146, 96]), 0.6, "M10 -6 C12.4 -10 11 -14.4 10.8 -18 M12.6 -24.6 C11 -23.4 10.4 -21.6 10.4 -19.6");
    g.restore();
    fill(g, dark, "M-1.6 -18.6 L.2 -24.4 L2 -17.6 z");
    fill(g, fur, "M-4.4 -.4 H6.4 C9.4 -4.4 7.6 -11.4 3 -13.8 C0 -15.6 -3.6 -14.4 -4.8 -11.2 C-5.8 -7.4 -4.2 -3.2 -4.4 -.4 z");
    fill(g, pale, "M-4.6 -11 C-6.2 -7.4 -5 -3.4 -3.8 -1.4 C-1.4 -3.6 -1.2 -8.8 -2.4 -12.4 z");
    fill(g, fur, "M-10 -15.2 C-9.6 -19 -6 -21 -2.8 -20 C.4 -19 1.8 -15.6 .2 -13 C-1.6 -10.6 -5.6 -10.8 -7.6 -12.4 C-9 -12.8 -10 -13.8 -10 -15.2 z");
    fill(g, pale, "M-9.8 -14.8 C-8.6 -15.4 -6.6 -14.6 -5.6 -12.8 C-4.8 -11.8 -4.4 -11.6 -4 -11.3 C-5.4 -11 -6.6 -11.6 -7.6 -12.4 C-9 -12.8 -9.8 -13.6 -9.8 -14.8 z");
    fill(g, fur, "M-4.6 -19 L-3.8 -24.8 L-1 -18.8 z");
    line(g, dark, 0.7, "M-3.8 -24.4 L-4 -27 M-3.6 -24.4 L-2.6 -26.6 M.2 -24 L.4 -26.4");
    line(g, dark, 0.7, "M7.6 -4.4 C7.4 -8.4 2.4 -9.4 .4 -6 C-.6 -4 0 -1.8 1.4 -.6");
    fill(g, fur, "M-6 -.2 q0 -1.8 2.4 -1.8 h6 v1.8 z");
    acorn(g, -8.6, -9.4, 0.78, 0.2);
    line(g, dark, 1.5, "M-2 -10.6 Q-4.4 -8 -7 -8.2 M-2.4 -11.6 Q-5 -10 -7.2 -10.2");
    fill(g, "#2a1c18", "M-6.9 -16.2 a.95 .95 0 1 0 1.9 0 a.95 .95 0 1 0 -1.9 0 M-10.4 -15.2 a.7 .6 0 1 0 1.4 0 a.7 .6 0 1 0 -1.4 0");
    fill(g, "#fff", "M-6.4 -16.6 a.3 .3 0 1 0 .6 0 a.3 .3 0 1 0 -.6 0");
  };
  /** A wall of field stones from `x0` to `x1`, 15 high, with leaves lying on it. */
  const wall = (g: Pen, x0: number, x1: number, y: number, seed: number) => {
    const q = seeded(seed);
    g.fillStyle = stoneDark;
    g.fillRect(x0 + 1, y - 13, x1 - x0 - 2, 13);
    for (const [row, tall] of [[0, 5], [1, 4.6], [2, 4.4]] as const) {
      const foot = y - row * 4.8;
      for (let x = x0 + (row % 2 ? 0 : -2.4); x < x1 - 1; ) {
        const wide = 6 + q() * 6;
        const from = Math.max(x0, x);
        const to = Math.min(x1, x + wide);
        x += wide;
        if (to - from < 2) continue;
        g.fillStyle = tone((light ? 0.3 : 0.38) + q() * 0.14, light ? [116, 104, 90] : [176, 168, 160]);
        g.beginPath();
        g.roundRect(from + 0.4, foot - tall + 0.3, to - from - 0.8, tall - 0.6, 1.5);
        g.fill();
      }
    }
    fill(g, stone, `M${x0 - 1} ${y - 14.2} q0 -1.8 2 -1.8 H${x1 - 1} q2 0 2 1.8 l-1 .8 H${x0} z`);
    for (let x = x0 + 5; x < x1 - 4; x += 9 + q() * 16) maple(g, x, y - 17, (q() < 0.5 ? 1 : -1) * (1.2 + q() * 0.5), 7.4 + q() * 2, leafInk(q), 0.6);
  };
  /** An apple tree 82 high with a ladder against it. */
  const appleTree = (g: Pen, seed: number) => {
    tree(g, seed, 0, 1, 82, 1, light ? 0.8 : 0.66);
    const q = seeded(seed + 3);
    for (let i = 0; i < 15; i++) {
      const [turn, far] = [q() * TAU, Math.sqrt(q()) * 0.9];
      oneApple(g, Math.cos(turn) * far * 25, -50 + Math.sin(turn) * far * 20, 2.1, i % 2 ? 0 : 2);
    }
    line(g, plankDark, 1.8, "M-29 0 L-10 -55 M-20.6 0 L-3.4 -53");
    let rungs = "";
    for (let i = 1; i < 9; i++) rungs += `M${-29 + 19 * (i / 9)} ${-55 * (i / 9)} L${-20.6 + 17.2 * (i / 9)} ${-53 * (i / 9)}`;
    line(g, plank, 1.2, rungs);
  };
  /** A storm lantern 16 high. After dark it lights what is within its `reach`. */
  const lantern = (g: Pen, reach = 40) => {
    if (!light) glow(g, 0, -6, reach, lamp, 0.42);
    // By night its own light falls on the metal.
    const metal = pick(postDark, "#a08468");
    line(g, metal, 0.9, "M-3.4 -11 C-4.4 -18 4.4 -18 3.4 -11");
    fill(g, pick("#f6e7c4", "#ffe2a0"), "M-3.4 -9.6 h6.8 l.8 7.6 h-8.4 z");
    if (!light) fill(g, "#fff6da", "M0 -8.6 C2 -6.2 2 -3.4 0 -3 C-2 -3.4 -2 -6.2 0 -8.6 z");
    line(g, metal, 0.7, "M-3.4 -9.6 L-4.2 -2 M3.4 -9.6 L4.2 -2 M-4 -5.6 H4");
    fill(g, metal, "M-4.4 -9.4 L-2 -12.4 H2 L4.4 -9.4 z M-5 -2.4 h10 v2.4 h-10 z");
  };
  /** A finger post 56 high that points three ways. */
  const fingerPost = (g: Pen) => {
    fill(g, post, "M-2 0 L-1.7 -54 L0 -57 L1.7 -54 L2 0 z");
    fill(g, postDark, "M.4 0 L.4 -56.4 L1.7 -54 L2 0 z");
    const arm = (y: number, dir: number, long: number, turn: number) =>
      at(g, 0, y, turn, 1, () => {
        g.scale(dir, 1);
        fill(g, plankLight, `M-5 -4 H${long} L${long + 5.4} 0 L${long} 4 H-5 z`);
        line(g, plankDark, 0.7, `M-5 -4 H${long} L${long + 5.4} 0 L${long} 4 H-5 z`);
        line(g, pick("rgba(90,60,36,.55)", "rgba(50,34,24,.6)"), 0.9, `M2 -.9 H${long - 5} M2 1.5 H${long - 12}`);
        fill(g, plankDark, "M-1 0 a.8 .8 0 1 0 1.6 0 a.8 .8 0 1 0 -1.6 0");
      });
    arm(-47, 1, 23, -0.06);
    arm(-37, -1, 21, 0.05);
    arm(-27, 1, 16, 0.34);
    at(g, -16, -15.6, 0, 1, () => lantern(g));
  };
  /** The harvest moon at night, risen above the far trees and half behind the crown of a near one. */
  const lowMoon = (g: Pen, x: number, y: number, r: number) => {
    if (light) return;
    glow(g, x, y, r * 2.6, [255, 190, 110], 0.26);
    g.fillStyle = "#e9b77a";
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(170,112,66,.34)";
    for (const [dx, dy, size] of [[-0.3, -0.34, 0.26], [0.22, -0.12, 0.2], [-0.1, 0.2, 0.3], [0.44, 0.3, 0.16]]) {
      g.beginPath();
      g.ellipse(x + dx * r, y + dy * r, size * r, size * r * 0.72, 0.3, 0, TAU);
      g.fill();
    }
  };
  const mushrooms = (g: Pen) => {
    mushroom(g, 0, 0.6, 1.2, leaves[2], -0.06);
    mushroom(g, 11, 0.6, 0.82, leaves[0], 0.1);
    mushroom(g, -8, 0.6, 0.62, leaves[2], -0.12);
  };
  /** Trees in their colours far off, small and faint. */
  const farWood = (g: Pen, x: number, w: number, y: number, tall: number, seed: number) => {
    const q = seeded(seed);
    for (let along = tall * 0.6; along < w - tall * 0.5; along += tall * (0.44 + q() * 0.7)) {
      const share = along / w;
      const strength = Math.min(1, share * 6, (1 - share) * 6) * (light ? 0.42 : 0.36);
      tree(g, seed * 100 + Math.round(along), x + along, y, tall * (0.7 + q() * 0.5), Math.floor(q() * 4), strength);
    }
  };
  /** Leaves that lie about from `x0` to `x1`. */
  const strewn = (g: Pen, x0: number, x1: number, y: (x: number) => number, deep: number, count: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) {
      const x = x0 + q() * (x1 - x0);
      const flat = 0.5 + q() * 0.2;
      if (q() < 0.64) maple(g, x, y(x) - 1.4 + q() * deep, q() * TAU, 7 + q() * 3, leafInk(q), flat);
      else oak(g, x, y(x) - 1.2 + q() * deep, (q() - 0.5) * 0.5, 7 + q() * 2.6, leafInk(q));
    }
  };

  // ── Beside the Articles title ──
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const wide = w >= WIDE;
    const y = floor - 1;
    const put = (share: number) => x + w * share;
    const sits = wide ? { x: put(0.645), y: y - 17, size: 0.7 } : { x: put(0.28), y: y - 1, size: 0.86 };
    return {
      area: stretchArea(room, TALLEST),
      movesIn: wide ? stretchArea(room, TALLEST) : { x: sits.x - 22, y: floor - 58, w: 44, h: 60 },
      still: (g) => {
        const land = wholeStretch(room);
        if (wide) beyond.lies(g, room, y - 1);
        if (wide) lowMoon(g, put(0.735) - 34, y - 70, 17);
        farWood(g, x, w, y - 1, wide ? 30 : 20, 7);
        g.fillStyle = thinningOut(g, land.x, land.w, turf, 0.95, 0.08);
        g.fillRect(land.x, y - 2, land.w, 2.6);
        blade(g, put(0.08), put(0.92), () => y - 1, 0.6, 5);
        if (!wide) {
          tree(g, 702, put(0.68), y, 60, 0, light ? 0.8 : 0.64);
          strewn(g, put(0.4), put(0.96), () => y, 1, 9, 6);
          return;
        }
        at(g, put(0.3), y - 1, 0, 1.08, () => appleTree(g, 701));
        at(g, put(0.39), y - 1, 0, 0.94, () => harvest(g));
        at(g, put(0.48), y - 1, 0, 0.96, () => raked(g));
        tree(g, 703, put(0.735), y, 80, 2, light ? 0.8 : 0.64);
        wall(g, put(0.62), put(0.745), y - 1, 5);
        at(g, put(0.695), y - 17, 0, 1, () => lantern(g));
        at(g, put(0.77), y - 1, 0, 0.9, () => mushrooms(g));
        strewn(g, put(0.16), put(0.86), () => y, 1, 34, 6);
      },
      move: (g, t) => {
        at(g, sits.x, sits.y, 0, sits.size, () => squirrel(g, Math.sin((t / 3) * TAU) * Math.max(0, Math.sin((t / 6) * TAU))));
        if (!wide) return;
        hedgehog(g, put(0.555), y - 1, 0.64, (t / 6) * TAU);
        beyond.moves(g, room, y - 1, (t / 12) * TAU);
      },
    };
  };

  // ── Where a page is not ──
  /** The way is under the leaves, and the finger post points everywhere at once. */
  const waysPart = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.88 : 1.44;
    const floor = (x: number) => ground + (phone ? 12 : 16) + Math.sin(x * 0.006 + 0.6) * (phone ? 2 : 5);
    const postAt = phone ? w - 108 : Math.min(w - 300, besideNumber - 10);
    const walks = { x: postAt - (phone ? 78 : 190), y: floor(postAt - 190) + (phone ? 12 : 18) };
    return {
      area,
      movesIn: { x: phone ? 0 : w * 0.36, y: area.y, w: phone ? w : w * 0.64, h: h - area.y },
      still: (g) => {
        g.save();
        clip(g);
        farWood(g, phone ? -20 : w * 0.1, w * 1.1, ground + (phone ? 13 : 20), phone ? 34 : 54, 11);
        const G = g.createLinearGradient(0, ground, 0, h);
        G.addColorStop(0, `rgb(${light ? [228, 218, 188] : [66, 60, 44]})`);
        G.addColorStop(1, `rgb(${light ? [208, 194, 158] : [42, 38, 30]})`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, floor(x));
        g.lineTo(w, h);
        g.fill();
        blade(g, 0, w, floor, 0.8, 5);
        // Two ways that part at the post.
        g.fillStyle = light ? "rgba(240,228,204,.95)" : "rgba(104,92,70,.6)";
        const foot = floor(postAt) + (phone ? 9 : 14);
        for (const way of [
          `M${postAt - 150 * s} ${h + 4} C${postAt - 90 * s} ${h - 10} ${postAt - 30 * s} ${foot + 14 * s} ${postAt - 6 * s} ${foot - 3 * s} L${postAt + 8 * s} ${foot - 3 * s} C${postAt + 4 * s} ${foot + 14 * s} ${postAt - 40 * s} ${h - 6} ${postAt - 90 * s} ${h + 4} z`,
          `M${w + 6} ${foot + 9 * s} C${postAt + 70 * s} ${foot + 7 * s} ${postAt + 30 * s} ${foot + 9 * s} ${postAt - 8 * s} ${foot + 13 * s} L${postAt - 20 * s} ${foot + 20 * s} C${postAt + 30 * s} ${foot + 17 * s} ${postAt + 80 * s} ${foot + 15 * s} ${w + 6} ${foot + 17 * s} z`,
        ])
          g.fill(new Path2D(way));
        if (!phone) {
          tree(g, 702, w - 168, floor(w - 168) + 6, 104, 2, light ? 0.8 : 0.64);
          tree(g, 705, w - 74, floor(w - 74) + 4, 128, 0, light ? 0.84 : 0.68);
        } else tree(g, 705, w - 26, floor(w - 26) + 4, 78, 0, light ? 0.84 : 0.68);
        if (!light) haze(g, postAt, foot, 40 * s, 6 * s, 0, `rgb(${lamp})`, 0.12);
        at(g, postAt, foot, 0, s, () => fingerPost(g));
        at(g, postAt - 34 * s, foot + 6 * s, -0.12, s * 0.9, () => {
          // One arm has come off and lies there, so nobody knows where it pointed.
          fill(g, plankLight, "M-12 -3.4 H8 L13 0 L8 3.4 H-12 z");
          line(g, plankDark, 0.7, "M-12 -3.4 H8 L13 0 L8 3.4 H-12 z M-8 -.8 H3 M-8 1.3 H-2");
        });
        at(g, postAt + 16 * s, foot, 0, s * 0.9, () => mushrooms(g));
        at(g, w - (phone ? 48 : 122), floor(w - 122) + (phone ? 13 : 19), 0, s * 0.8, () => heap(g, 30, 13, 12));
        strewn(g, 0, w, (x) => floor(x) + 3, h - ground - (phone ? 18 : 26), phone ? 44 : 150, 8);
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        hedgehog(g, walks.x, walks.y, s * 0.96, (t / 6) * TAU);
        // It sits on the post and looks down at whoever does not know the way.
        at(g, postAt, floor(postAt) + (phone ? 9 : 14) - 55.6 * s, 0, s * 0.8, () => squirrel(g, Math.sin((t / 3) * TAU) * Math.max(0, Math.sin((t / 6) * TAU))));
        if (moving) {
          const r = seeded(5);
          for (let i = 0; i < (phone ? 5 : 9); i++) {
            const p = (r() + t / PERIOD) % 1;
            const from = w * (phone ? 0.5 : 0.62) + r() * w * (phone ? 0.5 : 0.36);
            g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3);
            maple(g, from - p * 60 + Math.sin(p * 12 + i) * 12, area.y + 6 + p * (floor(from) - area.y), p * 8 + i, 8 + (i % 3) * 1.4, tone(0.8, leaves[i % 5]), Math.cos(p * 18 + i));
          }
          g.globalAlpha = 1;
        }
        g.restore();
      },
    };
  };

  return { beyond, besideTitle, waysPart, oneApple, crate, harvest, raked, squirrel, wall, appleTree, mushrooms, lantern, lowMoon, farWood, strewn, turf };
}
