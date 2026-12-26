import type { MakeOwnPage } from "../../costume";
import { edgeLight, type EdgeLight } from "../../edgeLight";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const GROUND = -4;
/** What the tree grows from, limb after limb: where each goes, and how thick it is at both ends. */
type Spot = readonly [x: number, y: number];
const LIMBS: readonly { way: readonly Spot[]; thick: number; thin: number }[] = [
  { way: [[75, -7], [74, -22], [77, -40]], thick: 13, thin: 10 },
  { way: [[75, -30], [61, -46], [42, -49], [28, -45], [21, -40]], thick: 7, thin: 0.9 },
  { way: [[76, -36], [65, -61], [50, -78], [39, -92]], thick: 6.4, thin: 0.8 },
  { way: [[78, -36], [76, -62], [80, -86], [76, -105]], thick: 6, thin: 0.8 },
  { way: [[78, -34], [92, -58], [104, -76], [112, -94]], thick: 6.4, thin: 0.8 },
  { way: [[77, -28], [96, -45], [115, -50], [127, -46], [133, -40]], thick: 6.4, thin: 0.9 },
  { way: [[58, -69], [46, -70], [35, -74], [27, -71]], thick: 2.8, thin: 0.6 },
  { way: [[77, -70], [67, -84], [58, -101]], thick: 2.8, thin: 0.6 },
  { way: [[78, -76], [89, -90], [95, -104]], thick: 2.6, thin: 0.6 },
  { way: [[98, -67], [113, -73], [128, -70]], thick: 2.8, thin: 0.6 },
  { way: [[52, -48], [55, -52], [56, -51]], thick: 1.6, thin: 0.8 },
];
/** The places for a wish. The low ones are for whoever comes tonight. */
const TWIGS: readonly Spot[] = [[27, -71], [39, -92], [58, -101], [76, -105], [95, -104], [112, -94], [128, -70], [66, -76], [86, -80], [103, -71], [116, -50], [46, -72], [22, -40], [38, -47], [132, -40], [56, -50]];
/** Whoever comes tonight: which twig, when their wish hangs there, and what they wear. */
const GUESTS = [{ twig: 12, at: 30, who: 0, tall: 27 }, { twig: 14, at: 39.5, who: 3, tall: 28 }, { twig: 13, at: 48, who: 6, tall: 28 }] as const;
/** The last one cannot reach it alone. Its wish has just been hung up when the minute begins. */
const SMALL = { twig: 15, comes: 44.6, writes: 48.6, goes: 51.4, tries: 54.4, lifted: 56.2, hangs: 58, leaves: 77, gone: 83 };
/** Seconds: the wind comes and every paper turns round, for each of them has a light on its other side. Later they turn back, and a few fly off. */
const DAY = { star: 3.2, wind: 5, lights: 6.4, calm: 16, dims: 25, flies: 21 };
const DESK = -36;
/** The round column with the posters: they all come from behind it. */
const COLUMN = { x: -86, w: 20, h: 47 };
const STALL = 176;

/** Guestbook: a tree on the square and a pencil on a string. Everybody hangs up what they wish the others, and at midnight one can see it. */
export const wishes: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, pool, guests, PAPER, strewn, star, steam, words } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.56 * k);
  const DUSK: Rgb = pick([152, 156, 204], [62, 62, 122]);
  const DARK: Rgb = pick([86, 92, 158], [12, 10, 40]);
  const FOIL: Rgb = [255, 206, 92];
  const small = { coat: ink.gold, legs: ink.black, hair: [206, 160, 92] as Rgb, hat: "bobble", hatInk: ink.rose, scarf: ink.blue } as const;
  const carries = { coat: ink.plum, legs: ink.black, hair: [40, 34, 40] as Rgb, scarf: ink.cream } as const;
  const inks = [ink.rose, ink.blue, ink.mint, ink.gold] as const;
  const inkOf = (i: number) => inks[(i * 3 + 1) % 4];
  const inLight = edgeLight();
  /** Whoever stands under the tree has its light on the side that looks to it. */
  const underTree = (x: number, k: number, tint: Rgb = [255, 214, 160]): EdgeLight => ({ lamp: tint, dark: DARK, side: x < 76 ? 1 : -1, wide: 0.9, edge: 0.95 * k, shade: 0.34, wash: 0.2 * k });

  // ── The tree ──
  /** A limb that gets thinner on its way through all its places. */
  const limb = (g: Pen, { way, thick, thin }: (typeof LIMBS)[number], colour: string, width = 0) => {
    const on: [number, number, number][] = [];
    const n = way.length - 1;
    for (let i = 0; i <= n * 7; i++) {
      const [k, v] = [Math.min(n - 1, Math.floor(i / 7)), i / 7 - Math.min(n - 1, Math.floor(i / 7))];
      const [a, b, p, q] = [way[Math.max(0, k - 1)], way[k], way[k + 1], way[Math.min(n, k + 2)]];
      const through = (j: 0 | 1) => 0.5 * (2 * b[j] + (p[j] - a[j]) * v + (2 * a[j] - 5 * b[j] + 4 * p[j] - q[j]) * v * v + (3 * b[j] - a[j] - 3 * p[j] + q[j]) * v ** 3);
      on.push([through(0), through(1), (thick + (thin - thick) * (i / (n * 7)) ** 0.8) / 2]);
    }
    const [one, other]: [string[], string[]] = [[], []];
    on.forEach(([x, y, r], i) => {
      const [[ax, ay], [bx, by]] = [on[Math.max(0, i - 1)], on[Math.min(on.length - 1, i + 1)]];
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / long) * r, ((bx - ax) / long) * r];
      one.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`);
      other.unshift(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
    });
    form(g, `M${[...one, ...other].join("L")}Z`, colour, width);
  };
  const tree = (g: Pen, bark: string, furrow: string) => {
    // First the many thin ones, so that the crown is full of air.
    const q = seeded(31);
    let twigs = "";
    for (const { way } of LIMBS.slice(1)) for (let i = 1; i < way.length; i++) for (let k = 0; k < 4; k++) {
      const [[ax, ay], [bx, by], u] = [way[i - 1], way[i], 0.2 + q() * 0.8];
      const [x, y] = [ax + (bx - ax) * u, ay + (by - ay) * u];
      const a = Math.atan2(by - ay, bx - ax) + (k % 2 ? 1 : -1) * (0.4 + q() * 0.6);
      const long = 7 + q() * 9;
      const [ex, ey] = [x + Math.cos(a) * long, y + Math.sin(a) * long - 1];
      twigs += `M${x.toFixed(1)} ${y.toFixed(1)}Q${(x + Math.cos(a) * long * 0.5).toFixed(1)} ${(y + Math.sin(a) * long * 0.5 + 1).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
      for (const s of [-0.5, 0.5]) twigs += `M${((x + ex) / 2).toFixed(1)} ${((y + ey) / 2 + 0.4).toFixed(1)}l${(Math.cos(a + s) * long * 0.42).toFixed(1)} ${(Math.sin(a + s) * long * 0.42).toFixed(1)}`;
    }
    draw(g, twigs, 0.6, bark);
    // Its roots go into the ground on all sides, and where they do there is no edge.
    const roots = "M68-19C68-10 65-6.4 56-3.4C60-2.2 64-3 67.6-4.4C68-2.6 70-1.4 72.4-1.2C73.4-2.4 74-3.4 74.8-4.6C75.8-2.8 78-1.4 81-1.4C81.4-2.6 81.6-3.6 81.8-4.8C85-3 89-2.4 95-3.2C86.6-5.6 82-9 80-19Z";
    draw(g, roots, 0.9);
    for (const one of LIMBS) limb(g, one, bark, 0.9);
    for (const one of LIMBS) limb(g, one, bark);
    form(g, roots, bark, 0);
    // Bark: long furrows that part and meet again, and a knot.
    draw(g, "M70-5C71-14 68-20 70-28M73-4C74-12 72-22 75-34M77-4C76-14 78-18 77-26M80-6C78-14 80-22 80-32M71-18l1.6-4M78-16l-1.4-5M66-46L58-48M70-52L66-61M90-55L95-62M86-42L95-45", 0.7, furrow);
    disc(g, 74.6, -26, 1.5, furrow, 0, 2.3);
  };
  /** The tree is painted twice, once as the night leaves it and once in the light of its papers, where every twig has the colour of what hangs beside it. */
  const [CROWN, FINE] = [{ x: 0, y: -124, w: 156, h: 125 }, 3];
  const sheet = () => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: CROWN.w * FINE, height: CROWN.h * FINE });
    const pen = canvas.getContext("2d")!;
    pen.lineCap = pen.lineJoin = "round";
    pen.scale(FINE, FINE);
    pen.translate(-CROWN.x, -CROWN.y);
    return { canvas, pen };
  };
  const { canvas: darkTree, pen: darkPen } = sheet();
  tree(darkPen, c(mix(ink.wood, ink.plum, 0.4), 0.8, 0.5), shine(pick([70, 40, 60], [18, 12, 40]), 0.55));
  const { canvas: litTree, pen } = sheet();
  {
    tree(pen, light ? "rgb(214,166,96)" : "rgb(150,112,120)", light ? "rgba(120,70,40,.5)" : "rgba(60,30,60,.7)");
    pen.globalCompositeOperation = "source-atop";
    TWIGS.forEach(([x, y], i) => glow(pen, x, y + 8, 26, light ? FOIL : mix(inkOf(i), [255, 255, 255], 0.2).map(Math.round), 0.85));
    glow(pen, 76, -8, 34, [255, 220, 170], light ? 0.4 : 0.55);
  }

  /** One wish on its string. `spin` is how far the wind has turned it: its front has the words, and its back the light. */
  const wish = (g: Pen, x: number, y: number, i: number, { swing = 0, spin = 0, lit = 0, s = 1 }) => at(g, x, y, s, () => {
    const paper = inkOf(i);
    const face = Math.cos(spin);
    draw(g, "M0-5.4L0 0", 0.5, c(ink.cream, 0.9, 0.7));
    if (!light && lit > 0) glow(g, 0, 5.4, 19, mix(paper, [255, 255, 255], 0.12).map(Math.round), 0.8 * lit);
    const wide = 3.9 * Math.max(0.12, Math.abs(face));
    const d = `M${-wide} 0L${wide} 0L${wide} 10.8L0 9L${-wide} 10.8Z`;
    if (face >= 0) {
      form(g, d, light ? c(mix(paper, [255, 255, 255], 0.1), 0.96) : `rgb(${mix(mix(paper, ink.night, 0.42), mix(paper, [255, 255, 255], 0.5), lit * 0.8).map(Math.round)})`, 0.4);
      if (wide > 2.2) for (const v of [2.6, 4.6, 6.6]) draw(g, `M${-wide * 0.6} ${v}L${wide * (v > 6 ? 0.1 : 0.6)} ${v}`, 0.55, shine(light ? [255, 255, 255] : [30, 22, 60], light ? 0.85 : 0.55));
      return;
    }
    if (light) {
      // Gold foil: it flashes in the sun when it turns.
      const G = g.createLinearGradient(-wide, 0, wide, 10);
      for (const [share, tint] of [[0, "rgb(226,160,44)"], [0.42, "rgb(255,222,120)"], [0.56, "rgb(255,250,220)"], [1, "rgb(232,170,52)"]] as const) G.addColorStop(share, tint);
      form(g, d, G, 0.4);
    } else form(g, d, `rgb(${mix(paper, [255, 255, 255], 0.2 + 0.26 * lit).map(Math.round)})`, 0.3);
    star(g, 0, 4.6, 2.2 * (wide / 3.9) ** 0.5, light ? "#fff" : shine([255, 255, 255], 0.9), 0, 0);
  }, swing);

  // ── The park round it, all of it far away and in one colour ──
  const bare = (g: Pen, x: number, h: number, seed: number, k: number) => {
    const q = seeded(seed);
    const colour = c(DUSK, 0.42 * k, 0.5 * k);
    const grow = (gx: number, gy: number, a: number, long: number, width: number, left: number) => {
      const [ex, ey] = [gx + Math.cos(a) * long, gy + Math.sin(a) * long];
      draw(g, `M${gx.toFixed(1)} ${gy.toFixed(1)}Q${(gx + Math.cos(a + 0.16) * long * 0.5).toFixed(1)} ${(gy + Math.sin(a + 0.16) * long * 0.5).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, width, colour);
      if (left) for (const s of [-1, 0.1, 1]) grow(ex, ey, a + s * (0.36 + q() * 0.3), long * (0.62 + q() * 0.14), width * 0.6, left - 1);
    };
    grow(x, -13, -Math.PI / 2 + (q() - 0.5) * 0.1, h * 0.36, h * 0.05, 3);
  };
  const town = (g: Pen, from: number) => {
    const q = seeded(17);
    for (let x = FARTHEST, i = 0; x < RIGHT + 20; i++) {
      const [w, h, steep, chimney] = [15 + q() * 13, 24 + q() * 13, 5 + q() * 6, q()];
      if (x + w > from) {
        form(g, `M${x} -10L${x} ${-h}L${x + w / 2} ${-h - steep}L${x + w} ${-h}L${x + w} -10Z`, c(DUSK, 0.24, 0.3), 0);
        if (chimney < 0.4) box(g, x + w * 0.7, -h - steep, 2.2, steep, c(DUSK, 0.24, 0.3));
        for (let k = 0; k < 4; k++) if ((i * 5 + k * 7) % 12 < 2) box(g, x + 3 + (k % 2) * (w - 8), -h + 3 + Math.floor(k / 2) * 8, 2.2, 3.2, light ? shine([255, 255, 255], 0.5) : shine(ink.lamp, 0.6));
      }
      x += w;
    }
  };
  /** One church for all of them: its great window is lit, and quieter than the tree. */
  const church = (g: Pen, x: number) => at(g, x, 0, 1, () => {
    const stone = (k: number) => c(DUSK, 0.46 * k, 0.5 * k);
    form(g, "M14-10L14-44L34-62L54-44L54-10Z", stone(0.84), 0);
    form(g, "M11-43L34-64.4L57-43L54-43L34-61L14-43Z", stone(1.24), 0);
    form(g, "M-6-10L-6-74L14-74L14-10Z", stone(1), 0);
    form(g, "M-8-73L4-112L16-73Z", stone(1.2), 0);
    box(g, 9.6, -73, 4.4, 63, shine(DARK, light ? 0.1 : 0.3));
    draw(g, "M4-112L4-119M1.6-116.4L6.4-116.4", 0.9, stone(1.2));
    disc(g, 4, -64, 4.6, light ? "rgba(255,255,255,.7)" : shine([190, 190, 240], 0.5), 0);
    draw(g, "M4-64L4-67.4M4-64L5-61.6", 0.7, shine(DARK, 0.9));
    const tall = (v: number, y: number, h: number, on: number) => form(g, `M${v - 2} ${y}L${v - 2} ${y - h}Q${v} ${y - h - 4} ${v + 2} ${y - h}L${v + 2} ${y}Z`, light ? "rgba(255,255,255,.6)" : shine(on ? ink.lamp : DARK, on ? 0.66 : 0.5), 0);
    tall(4, -46, 7, 0);
    for (const v of [22, 46]) tall(v, -18, 12, 1);
    if (!light) glow(g, 34, -42, 15, [236, 170, 190], 0.3);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      form(g, `M34-42L${34 + Math.cos(a) * 6} ${-42 + Math.sin(a) * 6}A6 6 0 0 1 ${34 + Math.cos(a + 0.62) * 6} ${-42 + Math.sin(a + 0.62) * 6}Z`, shine(mix(inks[i % 4], [255, 255, 255], 0.2), light ? 0.5 : 0.72), 0);
    }
  });
  const square = (g: Pen, from: number) => {
    town(g, from);
    church(g, -146);
    for (const [x, h, seed] of [[-206, 78, 5], [-62, 70, 3], [-8, 86, 8], [152, 78, 12], [206, 92, 6], [-262, 92, 9], [-318, 70, 4], [-470, 84, 2], [-540, 70, 14], [-700, 90, 15], [-760, 74, 16]] as const) if (x + h / 2 > from) bare(g, x, h, seed, 1);
    // A lawn far back, and a square of small stones before it, laid in arcs.
    const G = g.createLinearGradient(0, -16, 0, 4);
    G.addColorStop(0, c(mix(ink.stone, DUSK, 0.6), 0.5, 0.3));
    G.addColorStop(1, c(mix(ink.stone, DUSK, 0.3), 0.8, 0.46));
    box(g, from, -13, RIGHT - from, 19, G);
    box(g, from, -13.6, RIGHT - from, 1.4, c(DUSK, 0.5, 0.44));
    for (let y = -9.4, step = 9; y < 4; y += 3.2, step += 2.6) for (let x = FARTHEST; x < RIGHT; x += step) if (x > from - step) draw(g, `M${x} ${y}q${step * 0.5}-2 ${step} 0`, 0.4, shine(DARK, light ? 0.24 : 0.5));
    strewn(g, Math.max(from, -500), 200, () => GROUND, 10, 12);
  };
  const column = (g: Pen) => {
    const { x, w, h } = COLUMN;
    pool(g, x - 6, GROUND + 1, 24, DARK, pick(0.4, 0.6), 3.4);
    const G = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    for (const [share, k] of [[0, 0.5], [0.7, 0.94], [1, 0.8]] as const) G.addColorStop(share, c(mix(ink.mint, ink.slate, 0.5), k, k * 0.5));
    plate(g, x - w / 2 - 1.4, GROUND - 4, w + 2.8, 5, 0.6, G, 0.5);
    plate(g, x - w / 2, GROUND - h, w, h - 3, 0.6, G, 0.6);
    form(g, `M${x - w / 2 - 3} ${GROUND - h + 1}C${x - 9} ${GROUND - h - 6} ${x - 3} ${GROUND - h - 6} ${x} ${GROUND - h - 11}C${x + 3} ${GROUND - h - 6} ${x + 9} ${GROUND - h - 6} ${x + w / 2 + 3} ${GROUND - h + 1}Z`, c(mix(ink.mint, ink.slate, 0.5), 0.96, 0.5), 0.6);
    plate(g, x - 7, GROUND - h + 5, 14, 18, 0.4, c(ink.rose, 0.86, 0.5), 0.35);
    words(g, "20", x, GROUND - h + 10.4, 7.6, c(ink.cream, 1, 0.8), 900);
    words(g, "27", x, GROUND - h + 18, 7.6, c(ink.cream, 1, 0.8), 900);
    plate(g, x - 8.4, GROUND - h + 25.4, 9, 12, 0.3, c(ink.cream, 0.9, 0.5), 0.35);
    plate(g, x + 1.6, GROUND - h + 24.6, 7.6, 10, 0.3, c(ink.gold, 0.86, 0.5), 0.35);
    disc(g, x - 4, GROUND - h + 30, 2.2, c(ink.blue, 0.9, 0.6), 0);
    draw(g, `M${x - 6.6} ${GROUND - h + 34.6}l5.4 0M${x + 3} ${GROUND - h + 27.4}l4.6 0m-4.6 2l3.6 0`, 0.6, shine(DARK, 0.7));
  };
  const desk = (g: Pen) => {
    const x = DESK;
    pool(g, x - 4, GROUND + 1, 26, DARK, pick(0.4, 0.5), 3);
    if (!light) (pool(g, x + 1, GROUND + 1, 30, ink.lamp, 0.36, 3.4), glow(g, x + 1, -40, 24, ink.lamp, 0.34));
    draw(g, `M${x - 11} ${GROUND}L${x - 11}-58M${x + 13} ${GROUND}L${x + 13}-58`, 2.6);
    draw(g, `M${x - 11} ${GROUND}L${x - 11}-58M${x + 13} ${GROUND}L${x + 13}-58`, 1.8, wood(0.9));
    form(g, `M${x - 17}-56L${x + 1}-67L${x + 19}-56Z`, c(ink.rose, 0.92, 0.52), 0.55);
    draw(g, `M${x - 11}-57.4L${x + 1}-64.6L${x + 13}-57.4`, 0.6, shine(ink.cream, light ? 0.6 : 0.3));
    plate(g, x - 13, -53, 28, 8.4, 0.8, c(ink.cream, 0.98, 0.7), 0.45);
    words(g, "WISHES", x + 1, -48.6, 5.6, light ? "rgb(150,54,80)" : "rgb(96,34,66)");
    draw(g, `M${x + 1}-44.6l0 2`, 0.6);
    disc(g, x + 1, -41, 1.8, light ? c(ink.cream, 0.9) : "rgb(255,232,182)", 0.4);
    plate(g, x - 14, GROUND - 16, 30, 3, 0.5, wood(1.1), 0.5);
    for (let i = 0; i < 4; i++) plate(g, x - 3 + i * 4.4, GROUND - 19.8, 4, 3.8, 0.2, c(inks[i], 0.98, 0.72), 0.3);
    // The pencil has its string, or somebody would put it in their pocket.
    draw(g, `M${x + 13} ${GROUND - 14.4}C${x + 11} ${GROUND - 4} ${x - 1} ${GROUND - 4} ${x - 4.4} ${GROUND - 16.4}`, 0.5, c(ink.cream, 0.85, 0.66));
    draw(g, `M${x - 9.4} ${GROUND - 16.6}l5 0`, 1.1, c(ink.gold, 0.98, 0.8));
  };
  const stall = (g: Pen) => {
    const x = STALL;
    pool(g, x - 6, GROUND + 1, 30, DARK, pick(0.4, 0.5), 3);
    if (!light) glow(g, x - 1, -26, 24, ink.lamp, 0.3);
    draw(g, `M${x - 15} ${GROUND}L${x - 15}-37M${x + 17} ${GROUND}L${x + 17}-37`, 1.4, wood(1));
    plate(g, x - 16, GROUND - 13, 34, 13.6, 0.6, wood(0.96), 0.5);
    plate(g, x - 17, GROUND - 15, 36, 2.6, 0.5, wood(1.16), 0.4);
    words(g, "TEA", x + 1, GROUND - 6, 6.4, c(ink.cream, 1, 0.8));
    plate(g, x - 18, -41, 38, 4, 0.6, c(ink.mint, 0.95, 0.52), 0.5);
    for (let i = 0; i < 6; i++) form(g, `M${x - 18 + i * 6.33}-37l6.33 0l0 4q-3.2 3.4-6.33 0Z`, c(i % 2 ? ink.cream : ink.mint, 0.96, i % 2 ? 0.6 : 0.52), 0.35);
    // The pot is the largest of the town.
    form(g, `M${x - 12} ${GROUND - 15}C${x - 14} ${GROUND - 23} ${x - 2} ${GROUND - 23} ${x - 4} ${GROUND - 15}ZM${x - 4.4} ${GROUND - 18}L${x - 1} ${GROUND - 21.6}L${x - 0.4} ${GROUND - 20.6}L${x - 4} ${GROUND - 16}Z`, c([196, 116, 80], 0.98, 0.7), 0.45);
    draw(g, `M${x - 9.6} ${GROUND - 21.4}l3.4 0M${x - 8} ${GROUND - 23}l0 1`, 1, c([196, 116, 80], 0.98, 0.7));
  };
  const bench = (g: Pen) => {
    pool(g, 98, GROUND + 1, 24, DARK, pick(0.4, 0.5), 2.6);
    plate(g, 87, GROUND - 9, 32, 2.6, 0.8, wood(1.1), 0.45);
    for (const v of [90, 103, 116]) draw(g, `M${v} ${GROUND - 6.4}l0 6.4`, 1.5, wood(0.9));
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, ink.night, mix(ink.plum, ink.blue, 0.4), -14, pick(1, 1.3));
        stars(g, from, RIGHT, -66);
        square(g, from);
        pool(g, 64, GROUND + 1, 60, DARK, pick(0.36, 0.5), 5);
        desk(g);
        stall(g);
        // Further away the park is only lamps, a bench, and somebody with a dog.
        for (const x of [-238, -396, -566, -742]) if (x > from) {
          draw(g, `M${x} ${GROUND - 4}l0-26`, 1.2, c(ink.iron, 0.6, 0.5));
          if (!light) (glow(g, x, -36, 17, ink.lamp, 0.34), pool(g, x, GROUND - 4, 24, ink.lamp, 0.26, 3));
          disc(g, x, -36, 2.8, light ? c(ink.cream, 0.8) : "rgb(232,206,158)", 0.4);
        }
      },
      moves: (g, t, from) => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        /** One gust that turns all the papers, and a second one that takes along what is ready to go. */
        const wind = Math.max(smooth((t - DAY.wind) / 2) * (1 - smooth((t - DAY.calm) / 7)), smooth((t - DAY.flies + 1) / 1) * (1 - smooth((t - DAY.flies - 5) / 3)));
        /** So far the tree leans from it: the higher up, the further. */
        const leans = wind * (0.022 + 0.016 * beat(38));
        /** The light comes with the gust, from left to right, and goes slowly; a little of it stays in every paper. */
        const lights = (x: number) => 0.26 + 0.74 * smooth((t - DAY.lights - (x - 20) * 0.026) / 1.1) * (1 - smooth((t - DAY.dims - (x - 20) * 0.03) / 5));
        const bright = lights(76);

        // ── What hangs there already, and what is new tonight ──
        g.save();
        g.transform(1, 0, -leans, 1, leans * GROUND, 0);
        g.drawImage(darkTree, CROWN.x, CROWN.y, CROWN.w, CROWN.h);
        g.globalAlpha = light ? smooth((bright - 0.26) / 0.74) * 0.8 : bright;
        g.drawImage(litTree, CROWN.x, CROWN.y, CROWN.w, CROWN.h);
        g.restore();
        bench(g);
        const swing = (i: number) => beat(9, i * 1.7) * 0.06 - wind * (0.34 + 0.2 * beat(38, i * 0.5));
        const spin = (x: number, i: number) => {
          const late = (x - 20) * 0.026;
          return TAU * 1.5 * smooth((t - DAY.wind - late) / 2.4) + (TAU / 2) * smooth((t - DAY.dims - late) / 2.6) + wind * 0.5 * beat(26, i * 1.3);
        };
        const hung = new Map<number, number>([...GUESTS.map(({ twig, at: when }) => [twig, when + 0.5] as const), [SMALL.twig, SMALL.hangs + 0.7]]);
        TWIGS.forEach(([still, y], i) => {
          const x = still + (GROUND - y) * leans;
          const when = hung.get(i);
          const lit = lights(x);
          const off = when === undefined ? 0 : (t - DAY.flies - (i % 4) * 0.7) / 5;
          if (when !== undefined && t < when && off >= 1) return;
          if (when !== undefined && t >= when) return wish(g, x, y + 5, i, { swing: swing(i), lit });
          // Those of tonight are what the wind takes along in the end: up, and over the roofs.
          const u = Math.max(0, off);
          const [px, py] = [x + 96 * u ** 1.5 + Math.sin(u * 9) * 5 * u, y + 5 - 96 * u ** 1.2];
          if (!light) pool(g, x, GROUND + 0.4 + (i % 3), 13, inkOf(i), 0.42 * lit * (1 - u), 2.4);
          else if (lit > 0.4 && Math.cos(spin(x, i)) < 0) pool(g, x - 8 + swing(i) * 30, GROUND + (i % 4), 5, FOIL, 0.95 * lit, 1.3);
          wish(g, px, py, i, { swing: swing(i) - u * 2, spin: spin(x, i) + u * 14, lit: Math.max(lit * (1 - smooth(u * 1.2)), u > 0 ? 0.8 * (1 - u) : 0), s: 1 - u * 0.5 });
        });
        if (!light) (pool(g, 76, GROUND + 1, 96, [255, 214, 178], 0.4 * bright, 7), glow(g, 76, -60, 84, [250, 206, 190], 0.1 * bright));
        else if (bright > 0.4) for (let i = 0; i < 7; i++) {
          const flash = Math.max(0, beat(24 + (i % 3) * 4, i * 2.2)) ** 6 * wind;
          const [x, y] = TWIGS[(i * 5) % 12];
          if (flash > 0.1) star(g, x + 2, y + 9, 4 * flash, "#fff", 0, 0);
        }

        // Just before the wind comes a star falls: that is what the wishes are for.
        const falls = (t - DAY.star) / 1.2;
        if (!light && falls > 0 && falls < 1) {
          const [sx, sy] = [-84 + 86 * falls, -95 + 21 * falls + 6 * falls * falls];
          const [long, shows] = [34 * smooth(falls * 3), smooth(falls * 5) * smooth((1 - falls) * 3)];
          const a = Math.atan2(21 + 12 * falls, 86);
          at(g, sx, sy, 1, () => {
            const G = g.createLinearGradient(0, 0, -long, 0);
            G.addColorStop(0, `rgba(236,242,255,${0.9 * shows})`);
            G.addColorStop(1, "rgba(200,216,255,0)");
            form(g, `M0-1.1L${-long} 0L0 1.1Z`, G, 0);
            glow(g, 0, 0, 9, [214, 226, 255], 0.5 * shows);
            disc(g, 0, 0, 1.3, `rgba(255,255,255,${shows})`, 0);
          }, a);
        }

        /** Whoever goes from the column to the desk, from there to the tree, and then home. */
        const walker = (g: Pen, x: number, tall: number, k: number, content: (g: Pen) => void) => (light ? content(g) : inLight(g, [x - 20, GROUND - tall * 2, 40, tall * 2 + 6], content, underTree(x, k)));
        // ── Those who are on the bench, and those who make the tea ──
        for (const [x, i, way] of [[96, 2, 1], [111, 5, -1]] as const) {
          const awe = smooth((t - DAY.lights - 1) / 1) * (1 - smooth((t - 15) / 2));
          const pose = { sits: true, near: 0.9 + 0.7 * awe * (way > 0 ? 1 : 0.2) + 0.05 * beat(12, i), far: 0.8 } as const;
          walker(g, x, 26, lights(x), (p) => somebody(p, x, GROUND - 1.4, way * 25, guests[i], pose));
          const [hx, hy] = handOf(way * 25, 0.8, { sits: true });
          plate(g, x + hx - 1.5, GROUND - 4 + hy, 3, 3.4, 0.5, c(ink.cream, 0.98, 0.8), 0.35);
          steam(g, x + hx, GROUND - 4 + hy, 8, t, 12, 0.4, pick(0.6, 0.4));
        }
        steam(g, STALL + 0.6, GROUND - 22, 14, t, 13, 0.6, pick(0.7, 0.46));
        somebody(g, STALL + 11, GROUND + 0.6, -26, { coat: ink.brick, legs: ink.black, hair: [40, 34, 40], hat: "cap", hatInk: ink.mint, apron: ink.cream }, { near: 1 + 0.1 * beat(14), far: 0.7 });
        plate(g, STALL - 16, GROUND - 13, 34, 13.6, 0.6, wood(0.96), 0.5);
        plate(g, STALL - 17, GROUND - 15, 36, 2.6, 0.5, wood(1.16), 0.4);
        words(g, "TEA", STALL + 1, GROUND - 6, 6.4, c(ink.cream, 1, 0.8));

        // Not even their shoes are seen under its foot.
        const foot = COLUMN.x + COLUMN.w / 2 + 1.4;
        const behind = `M${COLUMN.x} -80L${RIGHT + 40} -80L${RIGHT + 40} 8L${foot} 8L${foot} ${GROUND}L${COLUMN.x} ${GROUND}Z`;

        // ── One after another comes, writes and hangs up ──
        for (const { twig, at: when, who, tall } of GUESTS) {
          const [tx, ty] = TWIGS[twig];
          const [a, w, z] = [when - 9.4, when - 7.2, when - 5];
          const way = tx < 76 ? 1 : -1;
          const [desk0, goal] = [DESK - 15, tx - way * 5.6];
          const leaves = when + 2.2;
          if (t < a || t > leaves + 9.4) continue;
          const x = t < z ? COLUMN.x + (desk0 - COLUMN.x) * smooth((t - a) / (w - a)) : t < leaves ? desk0 + (goal - desk0) * smooth((t - z) / (when - 0.7 - z)) : goal + (260 - goal) * smooth((t - leaves) / 9);
          const writes = t > w && t < z;
          const still = writes || (t > when - 0.8 && t < leaves);
          const up = smooth((t - when + 0.9) / 0.8) * (1 - smooth((t - when - 0.8) / 0.7));
          const face = t > when - 1 && t < leaves ? way : 1;
          const near = writes ? 0.96 + 0.06 * beat(300) : (t < when + 0.5 && t > z - 0.8 ? 1.06 : 0.66) + 0.74 * up;
          const y = GROUND + 1.6 - up * 1.6;
          const pose = { near, far: writes ? 0.9 : 0.3 + up * 0.5, step: still ? 0.12 : Math.abs(beat(66, who)) * 0.8, lean: writes ? 0.02 : 0 };
          const lit = lights(x);
          inside(g, behind, () => walker(g, x, tall, lit, (p) => somebody(p, x, y, face * tall, guests[who], pose)));
          // The paper is in the hand until its string is over the twig.
          if (t > z - 0.8 && t < when + 0.5) {
            const [hx, hy] = handOf(face * tall, near, pose);
            const k = smooth((t - when) / 0.5);
            wish(g, x + hx + (tx - x - hx) * k, y + hy - 7 + (ty + 5 - y - hy + 7) * k, twig, { swing: beat(40) * 0.05, lit: 0.26 });
            disc(g, x + hx, y + hy, 1.1, c(ink.skin, 0.9, 0.8), 0.3);
          }
        }

        // ── The small one needs somebody with shoulders ──
        const s = t < 30 ? t + 60 : t;
        if (s > SMALL.comes && s < SMALL.gone) {
          const [tx, ty] = TWIGS[SMALL.twig];
          const comes = smooth((s - SMALL.comes) / (SMALL.writes - SMALL.comes));
          const goes = smooth((s - SMALL.goes) / (SMALL.tries - SMALL.goes));
          const leaves = smooth((s - SMALL.leaves) / (SMALL.gone - SMALL.leaves));
          const writes = s > SMALL.writes && s < SMALL.goes;
          const stands = goes >= 1 && leaves <= 0;
          const x = COLUMN.x + (DESK - 13 - COLUMN.x) * comes + (tx - 5 - DESK + 13) * goes + 214 * leaves;
          const up = smooth((s - SMALL.lifted) / 1);
          const tries = stands && up <= 0 ? Math.max(0, beat(72)) * 5 : 0;
          const hangs = smooth((s - SMALL.hangs + 0.6) / 0.6) * (1 - smooth((s - SMALL.hangs - 1.4) / 0.8));
          const awe = smooth((s - 60 - DAY.lights) / 0.8) * (1 - smooth((s - 60 - 14.6) / 1.4));
          const step = writes || stands ? 0.12 : Math.abs(beat(66)) * 0.8;
          const lit = lights(x);
          const big = x - 12 * (1 - up);
          const [sx, sy] = [x + 0.4, GROUND + 1.6 - tries - 21.4 * up];
          const near = writes ? 1.3 : tries > 0 ? 1.86 : 0.8 + 1.02 * Math.max(hangs, awe) + awe * 0.1 * beat(56);
          const pose = { near, far: 0.4 + awe * 1.3 - awe * 0.1 * beat(56), sits: up > 0.6, up: up > 0.02, step } as const;
          inside(g, behind, () => walker(g, x, 30, lit, (p) => {
            somebody(p, big, GROUND + 1.6, 29, carries, { near: up > 0.02 ? 1.5 : 0.4, far: up > 0.02 ? 1.4 : 0.8, step });
            somebody(p, sx, sy, 17, small, pose);
          }));
          if (s > SMALL.goes - 0.8 && s < SMALL.hangs + 0.7) {
            const [hx, hy] = handOf(17, near, pose);
            const k = smooth((s - SMALL.hangs - 0.1) / 0.6);
            wish(g, sx + hx + (tx - sx - hx) * k, sy + hy - 6 + (ty + 5 - sy - hy + 6) * k, SMALL.twig, { swing: beat(40) * 0.05, lit: 0.26, s: 0.86 + 0.14 * k });
            disc(g, sx + hx, sy + hy, 0.8, c(ink.skin, 0.9, 0.8), 0.25);
          }
        }
        if (light) column(g);
        else inLight(g, [COLUMN.x - 34, -66, 56, 72], column, underTree(COLUMN.x, 0.3 + 0.5 * bright));

        // Small paper that the wind has found on the ground.
        if (wind > 0.02) for (let i = 0; i < 18; i++) {
          const u = ((t - DAY.wind) / 7 + ((i * 7) % 18) / 18) % 1;
          const x = -190 + u * 430;
          g.globalAlpha = wind;
          if (x > from) disc(g, x, GROUND - 3 - Math.abs(Math.sin(u * 7 + i)) * 10 - ((i * 5) % 34) * u, 1.2, c(PAPER[i % 6], 0.98, 0.8), 0, 0.3 + 0.8 * Math.abs(Math.sin(t * 5 + i)), i + t);
          g.globalAlpha = 1;
        }
        if (from < -330) {
          const x = -330 + beat(2) * 60;
          const way = beat(2, TAU / 4) > 0 ? 1 : -1;
          somebody(g, x, GROUND, way * 25, guests[7], { near: 0.6, far: 0.2, step: Math.abs(beat(48)) * 0.6 });
          const [hx, hy] = handOf(way * 25, 0.6);
          draw(g, `M${x + hx} ${GROUND + hy}Q${x + way * 14} ${GROUND - 8} ${x + way * 17} ${GROUND - 6}`, 0.5);
          at(g, x + way * 21, GROUND + 0.6, way * 0.62, () => form(g, "M-9 0L-8.6-8C-8-10 2-10 4-10L6-15L11-13.6L11-11.4L7-9.6L6-6L6 0L4 0L3.4-4.4L-5.4-4.4L-6.6 0ZM-8.4-8L-13-12L-8.6-10Z", c(ink.brick, 0.9, 0.6), 0.6));
        }
      },
    },
  };
};
