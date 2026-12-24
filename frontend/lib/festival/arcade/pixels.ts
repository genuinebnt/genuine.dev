import { ownOf } from "../../themeOptions";
import { twoDigits } from "../../dates";
import { type Look, type Pen, type Rand } from "../look";

/** A card of an error page as wide as this has room for the bush beside its sign. */
export const ROOM_FOR_BUSH = 1000;

/** Everything here is drawn in cells: whole numbers, one colour each. A part of the page draws them two pixels wide. */
export const CELL = 2;
export const cell = (g: Pen, x: number, y: number, w: number, h: number, colour: string) => {
  g.fillStyle = colour;
  g.fillRect(x, y, w, h);
};

export type Sprite = { rows: readonly string[]; inks: Record<string, string> };
/** Draws a sprite with its lower left corner at x, y. */
export function sprite(g: Pen, { rows, inks }: Sprite, x: number, y: number, flip = false) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const colour = inks[row[i]];
      if (!colour) continue;
      let run = 1;
      while (row[i + run] === row[i]) run++;
      cell(g, flip ? x + row.length - i - run : x + i, y - rows.length + j, run, 1, colour);
      i += run - 1;
    }
  });
}

/** The 4 by 4 Bayer pattern: which cells of a patch fill first as it goes from empty to full. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dithered = (x: number, y: number, share: number) => share * 16 > BAYER[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] + 0.5;

export function arcadeInks(look: Look) {
  const { light, tone } = look;
  const c = (day: string, night: string) => (light ? day : night);
  return {
    edge: c("#4a3b52", "#0d0f1e"),
    grass: c("#7cc46a", "#4d9470"),
    grassLit: c("#a5dd84", "#72bd88"),
    grassDark: c("#56a05c", "#33705e"),
    soil: c("#c99a6c", "#6a5672"),
    soilLit: c("#deb58a", "#806a88"),
    soilDark: c("#a87a54", "#4e405c"),
    wood: c("#d09a5c", "#9a7466"),
    woodLit: c("#e9bd82", "#bd9482"),
    woodDark: c("#9c6a3e", "#6c5054"),
    stone: c("#b9bccb", "#6e7492"),
    stoneLit: c("#d9dce6", "#9298b4"),
    stoneDark: c("#8c90a6", "#4c5272"),
    leaf: c("#66b06a", "#3f8468"),
    leafLit: c("#8fcf7e", "#5fa87c"),
    leafDark: c("#438a5c", "#2a5f56"),
    bark: c("#8f6748", "#5e4a58"),
    ...{
      orange: { fur: c("#ee8a44", "#e88c50"), furDark: c("#c8652e", "#bd6438") },
      arctic_white: { fur: c("#e4ecf4", "#d3dfec"), furDark: c("#a9bccf", "#8fa5bd") },
      midnight_blue: { fur: c("#5470b4", "#6d8bd0"), furDark: c("#3a4f8c", "#4761a4") },
    }[ownOf("arcade", look).fox],
    white: c("#fff8ec", "#f0e6dc"),
    /** What is white by night and would be lost on a pale page. */
    pale: c("#eab23e", "#f0e6dc"),
    scarf: c("#2f9fa8", "#4fc4c8"),
    scarfDark: c("#1f7884", "#2f96a0"),
    dark: c("#4a2f2c", "#2c1c28"),
    gem: c("#36b7c4", "#5fdce0"),
    gemLit: c("#a4ecee", "#d2fbf8"),
    gemDark: c("#2189a0", "#2f9cb4"),
    rose: c("#e8708c", "#f08aa4"),
    roseLit: c("#f8b4c0", "#fbc4d0"),
    roseDark: c("#bd4a6c", "#c05c7e"),
    gold: c("#eab23e", "#f4cc6c"),
    goldLit: c("#fbe08c", "#fdeab0"),
    water: c("#74bfe0", "#3f6c9e"),
    waterLit: c("#c2e8f4", "#86b4dc"),
    cloud: c("#ffffff", "#4a5278"),
    cloudDark: c("#dfe8f4", "#383f62"),
    ghost: tone(light ? 0.42 : 0.5),
  };
}
/** `from` moved towards `to`, both written as #rrggbb. */
export function mixed(from: string, to: string, share: number) {
  const part = (colour: string, i: number) => parseInt(colour.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5].map((i) => Math.round(part(from, i) + (part(to, i) - part(from, i)) * share)).join()})`;
}
export type ArcadeInks = ReturnType<typeof arcadeInks>;

export function art(look: Look) {
  const ink = arcadeInks(look);
  const { light } = look;
  const fur = { o: ink.dark, f: ink.fur, F: ink.furDark, w: ink.white, s: ink.scarf, S: ink.scarfDark, e: ink.dark, b: ink.dark };
  const HEAD = [
    "....oo....oo....",
    "...ofo...ofo....",
    "...offo.offfo...",
    "...offfofffFo...",
    "..offfffffffFo..",
    "..offfefffeffo..",
    "..offfefffeffo..",
    "..owwffffffwwo..",
    "...owwwoowwwo...",
  ];
  const fox = {
    stands: { inks: fur, rows: [...HEAD, "o...ssssssss....", "fo.osSssSsSso...", "ffo.offwwffo....", "ffFoffwwwwfo....", "owwoffwwwfo.....", ".oo.obo.obo.....", "....oo..oo......"] },
    blinks: { inks: { ...fur, e: ink.furDark }, rows: [...HEAD.slice(0, 5), "..offfffffffFo..", "..offfefffeffo..", ...HEAD.slice(7), "o...ssssssss....", "fo.osSssSsSso...", "ffo.offwwffo....", "ffFoffwwwwfo....", "owwoffwwwfo.....", ".oo.obo.obo.....", "....oo..oo......"] },
    steps: { inks: fur, rows: [...HEAD, "....ssssssss....", "fo.osSssSsSso...", "ffoooffwwffo....", "offFffwwwwfoo...", ".owoffwwwffbo...", "..oobo...ooo....", "...oo..........."] },
    jumps: { inks: fur, rows: [...HEAD, "...sssssssss....", ".oossSssSsSsoo..", "offoffwwwwffbo..", "ffFoffwwwwffo...", "owwoofwwwfoobo..", ".oo.obo.oobo....", "....oo....o....."] },
  } satisfies Record<string, Sprite>;
  const gem = (lit: string, mid: string, dark: string): Sprite => ({ inks: { o: ink.edge, l: lit, m: mid, d: dark }, rows: [".ooooooo.", "ollmmmddo", "olllmdddo", "omlmmmdmo", ".omlmdmo.", "..omldo..", "...omo...", "....o...."] });
  const gems = [gem(ink.gemLit, ink.gem, ink.gemDark), gem(ink.roseLit, ink.rose, ink.roseDark)];
  /** A gem somebody has taken: its corners only. */
  const taken: Sprite = { inks: { o: ink.ghost }, rows: ["..o.o.o..", ".........", "o.......o", ".........", ".o.....o.", ".........", "...o.o..."] };
  const crate: Sprite = {
    inks: { o: ink.edge, l: ink.woodLit, m: ink.wood, d: ink.woodDark },
    rows: ["oooooooooooo", "ollllllllldo", "olmmmmmmmmdo", "olmdddddllmo", "olmdmmmlldmo", "olmdmmlldmmo", "olmdmlldmdmo", "olmdlldmmdmo", "olmlldmmmdmo", "olmlddddddmo", "oddddddddddo", "oooooooooooo"],
  };
  /** A block with a gem cut into it. */
  const gemBlock: Sprite = {
    inks: { o: ink.edge, l: ink.goldLit, m: ink.gold, d: light ? "#c0862a" : "#b98a44", g: ink.gem, h: ink.gemLit },
    rows: ["oooooooooooo", "ollllllllldo", "olmmmmmmmmdo", "olmmmhgmmmdo", "olmmhggdmmdo", "olmhgggggmdo", "olmmgggdmmdo", "olmmmgdmmmdo", "olmmmmmmmmdo", "olmmmmmmmmdo", "oddddddddddo", "oooooooooooo"],
  };
  const brick: Sprite = {
    inks: { o: ink.edge, l: ink.stoneLit, m: ink.stone, d: ink.stoneDark },
    rows: ["oooooooooooo", "ollllldllldo", "olmmmmdlmmdo", "olmmmmdlmmdo", "odddddddddoo", "ollldlllllmo", "olmmdlmmmmdo", "olmmdlmmmmdo", "odddddddddoo", "ollllldllldo", "olmmmddmmmdo", "oooooooooooo"],
  };
  const snail = (out: boolean): Sprite => ({
    inks: { o: ink.edge, r: ink.rose, R: ink.roseDark, l: ink.roseLit, b: light ? "#e8cf9a" : "#cdb48c", B: light ? "#c8a870" : "#a08a70" },
    rows: out
      ? ["...oooo...o.o", "..orrlro..b.b", ".orRRrlro.bbb", ".orRrRrro.bob", ".orrRRRrobbbb", ".oorrrrobbbb.", "BbbbbbbbbbB.."]
      : ["...oooo......", "..orrlro.....", ".orRRrlro....", ".orRrRrro....", ".orrRRRro....", ".oorrrrobo...", ".BbbbbbbB...."],
  });
  const bush: Sprite = {
    inks: { o: ink.edge, l: ink.leafLit, m: ink.leaf, d: ink.leafDark, r: ink.rose },
    rows: ["......oooo........", "....ooollmoo......", "...olllmmmmmooo...", "..ollrmmmmdmllmo..", ".olmmmmmmdmlmmmmo.", "olmmmmmmmdmmmrmmdo", "ommmdmmrmmmmdmmmdo", "ommmmddmmmmmmddddo"],
  };
  const tree: Sprite = {
    inks: { o: ink.edge, l: ink.leafLit, m: ink.leaf, d: ink.leafDark, b: ink.bark, r: ink.rose },
    rows: [
      "......ooooo......", "....oolllmmoo....", "...ollllmmmmmo...", "..olllmmmmmmmmo..", ".ollmmmmrmmmmmdo.", ".olmmmmmmmmmdmdo.", "olmmmmdmmmmmmmddo", "olmrmmmdmmrmmmddo", "olmmmmmmdmmmmdmdo", ".ommdmmmmmmmdmdo.", ".oommddmmmmddddo.", "...ooddddddddoo..", ".....ooobbooo....", ".......obbo......", ".......obbo......", ".......obbo......", "......obbbbo.....",
    ],
  };
  const pine: Sprite = {
    inks: { o: ink.edge, l: ink.leafLit, m: ink.leafDark, d: light ? "#2f6e50" : "#1f4a48", b: ink.bark },
    rows: [".....o.....", "....omo....", "....olo....", "...olmmo...", "..olmmmdo..", "...olmdo...", "..olmmmdo..", ".olmmmmmdo.", "...olmmo...", "..olmmmddo.", ".olmmmmmmdo", "ommmmmmddddo", "..oooboooo.", "....obo....", "....obo...."],
  };
  const flower = (petal: string): Sprite => ({ inks: { p: petal, y: ink.goldLit, g: ink.grassDark }, rows: [".p.", "pyp", ".p.", ".g.", "gg."] });
  const mushroom = (cap: string): Sprite => ({ inks: { c: cap, w: ink.white, s: ink.white, d: ink.woodLit }, rows: [".cwc.", "ccccc", ".ssd."] });
  /** One without a stem, for where there is little room over the turf. */
  const bloom = (petal: string): Sprite => ({ inks: { p: petal, y: ink.goldLit }, rows: [".p.", "pyp", ".p."] });
  const stone: Sprite = { inks: { l: ink.stoneLit, m: ink.stone, d: ink.stoneDark }, rows: ["..lll..", ".lmmmd.", "lmmmmdd"] };
  /** The top of a wall that has nearly sunk into the ground. */
  const bricks: Sprite = { inks: { l: ink.woodLit, m: ink.wood, d: ink.woodDark }, rows: ["llldllldllld", "mmmdmmmdmmmd", "dddddddddddd"] };
  const sign: Sprite = {
    inks: { o: ink.edge, l: ink.woodLit, m: ink.wood, d: ink.woodDark },
    rows: ["ooooooooooo..", "olllllllllmo.", "olmmmdmmmmmmo", "olmmmddmmmmmo", "omdddddddmmmo", "olmmmddmmmmmo", "ommmmdmmmmdo.", "ooooooooooo..", ".....omo.....", ".....omo.....", ".....omo....."],
  };
  const cloud: Sprite = {
    inks: { w: ink.cloud, d: ink.cloudDark },
    rows: [".........wwwww..........", ".......wwwwwwwww........", "...wwwwwwwwwwwwwwww.....", ".wwwwwwwwwwwwwwwwwwwww..", "wwwwwwwwwwwwwwwwwwwwwwww", ".dddwwwwddddwwwwwdddddd."],
  };
  const smallCloud: Sprite = { inks: { w: ink.cloud, d: ink.cloudDark }, rows: [".....wwww....", "..wwwwwwwww..", "wwwwwwwwwwwww", ".dddwwwdddd.."] };

  /** Grass along a stretch, `w` cells long, over whatever is under it. It hangs over the edge here and there. */
  const turf = (g: Pen, x: number, y: number, w: number, q: Rand, taper = false) => {
    for (let i = 0; i < w; i++) {
      const near = taper ? Math.min(1, Math.min(i, w - 1 - i) / 7) : 1;
      if (taper && !dithered(i, 1, near + 0.1)) continue;
      cell(g, x + i, y, 1, 1, ink.grassLit);
      cell(g, x + i, y + 1, 1, 1, ink.grass);
      if (q() < 0.62 * near) cell(g, x + i, y + 2, 1, 1, ink.grass);
      if ((i * 7) % 5 < 2 && near === 1) cell(g, x + i, y + 2, 1, q() < 0.4 ? 2 : 1, ink.grassDark);
      if (q() < 0.17 * near) cell(g, x + i, y - 1, 1, 1, ink.grassLit);
    }
  };
  /** Ground: turf on top of soil with stones in it, gone `h` cells down. */
  const earth = (g: Pen, x: number, y: number, w: number, h: number, q: Rand, fade?: (y: number) => number) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!fade || dithered(x + i, y + j, fade(y + j))) cell(g, x + i, y + j, 1, 1, ink.soil);
      }
    for (let k = 0; k < (w * h) / 26; k++) {
      const [i, j] = [Math.floor(q() * (w - 3)), 4 + Math.floor(q() * (h - 5))];
      if (fade && fade(y + j) < 0.94) continue;
      cell(g, x + i, y + j, 2 + Math.floor(q() * 2), 1, q() < 0.5 ? ink.soilLit : ink.soilDark);
      if (q() < 0.4) cell(g, x + i, y + j + 1, 2, 1, ink.soilDark);
    }
    turf(g, x, y, w, q);
  };
  /** A piece of ground that floats: it narrows below, and roots hang out of it. */
  const island = (g: Pen, x: number, y: number, w: number, q: Rand) => {
    const depth = Math.round(w * 0.34);
    for (let j = 0; j < depth; j++) {
      const u = j / depth;
      const inset = Math.round(u ** 1.5 * w * 0.44 + (j % 3 === 2 ? 1 : 0));
      const width = w - inset * 2 + (j % 2);
      if (width < 1) break;
      cell(g, x + inset - 1, y + j, width + 2, 1, ink.edge);
      cell(g, x + inset, y + j, width, 1, j > depth * 0.6 ? ink.soilDark : ink.soil);
      for (let k = 0; k < width / 7; k++) cell(g, x + inset + Math.floor(q() * (width - 2)), y + j, 2, 1, q() < 0.5 ? ink.soilLit : ink.soilDark);
    }
    turf(g, x - 1, y, w + 2, q);
    for (let k = 0; k < 3; k++) {
      const at = x + 3 + Math.floor(q() * (w - 6));
      const reach = Math.abs(at - x - w / 2) / (w / 2);
      const from = y + Math.round(depth * (1 - reach) ** 0.66);
      cell(g, at, from, 1, 2 + Math.floor(q() * 4), ink.leafDark);
    }
  };

  const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
  const number = (g: Pen, n: number, x: number, y: number, colour: string) =>
    twoDigits(n)
      .split("")
      .forEach((digit, k) => [...DIGITS[Number(digit)]].forEach((on, i) => on === "1" && cell(g, x + k * 4 + (i % 3), y + Math.floor(i / 3), 1, 1, colour)));

  /** The four-pointed flash of something taken. `u` goes from 0 to 1. */
  const flash = (g: Pen, x: number, y: number, u: number, colour: string) => {
    if (u <= 0 || u >= 1) return;
    const r = Math.round(1 + u * 5);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cell(g, x + dx * r, y + dy * r, 1, 1, colour);
    if (u < 0.7) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) cell(g, x + dx * Math.round(r * 0.7), y + dy * Math.round(r * 0.7), 1, 1, colour);
  };
  /** The flag at the end of a level: `wave` moves its checks. */
  const goal = (g: Pen, x: number, y: number, wave: number) => {
    cell(g, x, y - 30, 2, 30, ink.stoneLit);
    cell(g, x + 1, y - 30, 1, 30, ink.stoneDark);
    cell(g, x - 1, y - 32, 4, 2, ink.gold);
    cell(g, x - 2, y - 2, 6, 2, ink.stone);
    for (let i = 0; i < 14; i++) {
      const dy = Math.round(Math.sin(wave + i * 0.55) * 1.1 * Math.min(1, i / 4));
      cell(g, x + 2 + i, y - 30 + dy, 1, 10, ink.edge);
      for (let j = 0; j < 4; j++) cell(g, x + 2 + i, y - 29 + dy + j * 2, 1, 2, (Math.floor(i / 2) + j) % 2 ? ink.white : ink.scarf);
    }
  };

  return { ink, fox, gems, taken, crate, gemBlock, brick, snail, bush, tree, pine, flower, mushroom, bloom, stone, bricks, sign, cloud, smallCloud, turf, earth, island, number, flash, goal };
}
export type Art = ReturnType<typeof art>;
