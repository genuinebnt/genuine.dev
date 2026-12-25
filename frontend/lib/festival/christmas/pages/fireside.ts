import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

const FLOOR = -9;
const HEARTH = { x: 78, w: 116, shelf: -68 };
/** The strings with the cards on them, from wall to wall. */
const STRINGS: readonly (readonly [x1: number, x2: number, y: number, slack: number])[] = [[-160, 70, -106, 7], [-160, 70, -79, 6], [-440, -264, -106, 6], [-440, -264, -80, 6], [-740, -542, -106, 6]];
/** Seconds: the newest card is brought to the string, and hangs. */
const BRINGS = { from: 5, hangs: 17, gone: 56 };

/** Guestbook: the evening by the fire, with a card on the string from everyone who has written. */
export const fireside: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, stars, somebody, wool, white, snowOn, bauble, star, fir, gift } = festive(look);
  const { form, draw, disc, plate, at } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);

  const room = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -124, 0, FLOOR);
    G.addColorStop(0, c(pick([176, 206, 194], [50, 66, 78]), 0.86, 0.6));
    G.addColorStop(1, c(pick([198, 218, 202], [88, 80, 84]), 0.86, 0.66));
    box(g, from, -124, RIGHT - from, 124, G);
    // A paper with small sprigs, and panels below the rail.
    for (let x = Math.ceil(from / 15) * 15, i = 0; x < RIGHT; x += 15, i++) for (let y = -116 + (i % 2) * 7; y < -44; y += 14) draw(g, `M${x} ${y + 3}l0-5m-2 1l2 2l2-2`, 0.55, shine(ink.cream, light ? 0.7 : 0.12));
    box(g, from, -40, RIGHT - from, 40 + FLOOR, c(ink.cream, 0.9, 0.34));
    box(g, from, -41.4, RIGHT - from, 2, c(ink.cream, 1, 0.5));
    for (let x = Math.ceil(from / 34) * 34; x < RIGHT; x += 34) plate(g, x + 4, -36, 26, 22, 0.8, c(ink.cream, 0.82, 0.28), 0.4);
    box(g, from, FLOOR, RIGHT - from, -FLOOR, wood(0.84));
    for (let x = Math.ceil(from / 30) * 30; x < RIGHT; x += 30) box(g, x, FLOOR, 0.6, -FLOOR, shine(ink.bark, 0.4));
  };
  const outside = (g: Pen, x: number) => {
    g.save();
    g.beginPath();
    g.rect(x, -104, 48, 58);
    g.clip();
    const G = g.createLinearGradient(0, -104, 0, -46);
    G.addColorStop(0, light ? "rgb(166,202,234)" : "rgb(18,28,66)");
    G.addColorStop(1, light ? "rgb(236,242,250)" : "rgb(58,78,136)");
    box(g, x, -104, 48, 58, G);
    if (!light) stars(g, x, x + 48, -70);
    fir(g, seeded(4), x + 12, -48, 30, pick(0.6, 0.4));
    fir(g, seeded(9), x + 36, -46, 22, pick(0.6, 0.4));
    form(g, `M${x}-46L${x}-52Q${x + 14}-58 ${x + 28}-52T${x + 48}-53L${x + 48}-46Z`, white, 0);
    g.restore();
    for (const v of [x - 2, x + 22.6, x + 47]) box(g, v, -106, 2.8, 62, c(ink.cream, 1, 0.6));
    for (const y of [-106, -76, -47]) box(g, x - 2, y, 52, 2.8, c(ink.cream, 1, 0.6));
    snowOn(g, `M${x + 1}-48Q${x + 12}-51 ${x + 22}-48.6M${x + 26}-48Q${x + 36}-50.6 ${x + 46}-48`, 2.6);
    // Curtains, tied back.
    for (const s of [-1, 1]) {
      const m = x + 24 + s * 34;
      form(g, `M${m - s * 22}-110L${m + s * 9}-110L${m + s * 7}-28L${m - s * 3}-28C${m - s * 3}-44 ${m + s * 4}-58 ${m + s * 1}-64C${m - s * 8}-78 ${m - s * 20}-90 ${m - s * 22}-110Z`, c(ink.red, 0.88, 0.6), 0.6);
      draw(g, `M${m - s * 1}-64L${m + s * 8}-66`, 1.6, gold);
    }
    draw(g, `M${x - 24}-111L${x + 72}-111`, 2, gold);
  };
  const hearth = (g: Pen) => {
    const { x, w, shelf } = HEARTH;
    const m = x + w / 2;
    box(g, x + 10, -124, w - 20, 124 + shelf, c(ink.brick, 0.62, 0.44));
    for (let r = 0; r < 8; r++) for (let i = 0; i < 8; i++) draw(g, `M${x + 11 + i * 13 + (r % 2) * 6} ${shelf - 7 - r * 7}l10 0`, 0.5, shine(ink.cream, light ? 0.5 : 0.18));
    plate(g, x, shelf, w, FLOOR - shelf, 1, c(ink.cream, 1, 0.66), 0.8);
    for (const v of [x + 4, x + w - 20]) plate(g, v, shelf + 8, 16, FLOOR - shelf - 12, 1, c(ink.cream, 0.88, 0.5), 0.5);
    plate(g, x - 7, shelf - 5, w + 14, 6, 1, c(ink.cream, 1, 0.8), 0.7);
    plate(g, x - 6, FLOOR - 1, w + 12, 4, 1, c(ink.stone, 0.9, 0.56), 0.5);
    form(g, `M${x + 24} ${FLOOR}L${x + 24}-38C${x + 24}-56 ${x + w - 24}-56 ${x + w - 24}-38L${x + w - 24} ${FLOOR}Z`, c(ink.line, 0.9, 0.2), 0.7);
    // A wreath over it, as wide as a cartwheel, with a bow.
    const [cx, cy] = [m, -105.4];
    const q = seeded(5);
    for (let i = 0; i < 190; i++) {
      const [a, r] = [q() * TAU, 9.6 + q() * 4];
      const b = a + 1.1 + q() * 0.8;
      draw(g, `M${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}l${(Math.cos(b) * 4).toFixed(1)} ${(Math.sin(b) * 4).toFixed(1)}`, 0.9, c(mix(ink.pine, i % 3 ? ink.pine : [20, 50, 44], 0.7), 0.95, 0.86));
    }
    for (let i = 0; i < 10; i++) disc(g, cx + Math.cos((i / 10) * TAU + 0.3) * 11.6, cy + Math.sin((i / 10) * TAU + 0.3) * 11.6, 1.2, c(ink.red, 0.96, 0.9), 0.3);
    form(g, `M${cx} ${cy - 11}C${cx - 9} ${cy - 17} ${cx - 10} ${cy - 7} ${cx} ${cy - 11}C${cx + 10} ${cy - 7} ${cx + 9} ${cy - 17} ${cx} ${cy - 11}ZM${cx} ${cy - 11}L${cx - 4} ${cy - 4}L${cx} ${cy - 6}ZM${cx} ${cy - 11}L${cx + 4} ${cy - 4}L${cx} ${cy - 6}Z`, c(ink.red, 0.96, 0.88), 0.45);
    // On the shelf: fir, candles and the clock.
    for (let i = 0; i < 130; i++) {
      const v = x - 5 + q() * (w + 10);
      draw(g, `M${v} ${shelf - 5}l${(q() - 0.5) * 7} ${-1 + q() * 6}`, 0.9, c(mix(ink.pine, [20, 50, 44], q() * 0.6), 0.95, 0.88));
    }
    for (const [v, h] of [[x + 2, 14], [x + 10, 10], [x + w - 5, 15], [x + w - 13, 11]]) box(g, v, shelf - 5 - h, 3.6, h, c(ink.cream, 1, 0.92));
    for (let i = 0; i < 7; i++) star(g, x + 12 + i * 15.4, shelf + 2 + Math.sin(i) * 0.7, 1.9, gold, i, 0.2);
  };
  const stocking = (g: Pen, x: number, i: number, turn: number) => at(g, x, HEARTH.shelf + 2, 0.94, () => {
    draw(g, "M0 0L0 3", 0.6);
    const tint = [ink.red, ink.pine, ink.blue, ink.plum][i % 4];
    form(g, "M-4.6 3L4.4 3L4.4 15C4.6 17.6 9.4 18.6 10.8 21C12 24 9 26 6 25.6C1 25-4 23.4-4.6 19Z", c(tint, 0.95, 0.8), 0.55);
    form(g, "M8 18.6C11 19.4 12.4 22 10.6 24.4C9 26 7.4 25.8 6 25.6C7.6 23 8 21 8 18.6Z", c(ink.cloth, 0.98, 0.9), 0.35);
    plate(g, -5.6, 1.6, 11, 5, 1.6, c(ink.cloth, 0.98, 0.92), 0.45);
    if (i % 2) (draw(g, "M-1 1L-2-5C-2-8 2-8 2-5", 1.6, "#fff"), draw(g, "M-1.4-1.4l1.6-.8M-1.8-4l1.6-.8", 0.8, c(ink.red, 0.96)));
    else disc(g, 1, 0.4, 2.2, c(ink.gold, 0.96, 0.9), 0.4);
  }, turn);
  const armchair = (g: Pen, x: number, s: number, tint: Rgb) => at(g, x, FLOOR + 3, s, () => {
    form(g, "M-19-8C-23-34-22-46-14-48C-8-49-6-44-6-36L-5-18L14-18L16-8Z", c(tint, 0.94, 0.7), 0.8);
    for (const [a, b] of [[-15, -40], [-13, -30], [-9.6, -38]]) disc(g, a, b, 0.8, c(tint, 0.6, 0.4), 0);
    for (const v of [-17, 12]) box(g, v, -8, 3, 8, wood(1));
  });
  const armrest = (g: Pen, x: number, s: number, tint: Rgb) => at(g, x, FLOOR + 3, s, () => form(g, "M-8-6L-8-15C-8-20 14-20 16-15L16-6Z", c(tint, 1, 0.8), 0.8));

  // ── The cards ──
  type Motif = "tree" | "star" | "bird" | "candle" | "snow" | "heart" | "house";
  const MOTIFS: readonly Motif[] = ["tree", "star", "bird", "candle", "snow", "heart", "house"];
  const motif: Record<Motif, (g: Pen) => void> = {
    tree: (g) => (form(g, "M0-6L-4.4 4L4.4 4Z", c(ink.pine, 0.95, 0.9), 0.3), box(g, -0.7, 4, 1.4, 1.8, wood(1))),
    star: (g) => star(g, 0, 0, 5, gold, 0, 0.3),
    bird: (g) => (form(g, "M-5 1C-4-4 3-5 4.4-1C5 2 1 4-2 3.6C-4 3-5 2-5 1Z", wood(0.9), 0.3), form(g, "M1-3C4.4-2.6 4.6 1 2.6 2.6C.6 2.4 0-1.6 1-3Z", c(ink.red, 0.96, 0.92), 0), disc(g, 2.4, -2.4, 0.4, "#1c1822", 0)),
    candle: (g) => (box(g, -1.4, -1, 2.8, 6, c(ink.red, 0.96, 0.9)), form(g, "M0-6C1.8-3.4 1.2-1.8 0-1.8C-1.2-1.8-1.8-3.4 0-6Z", "rgb(255,176,72)", 0)),
    snow: (g) => draw(g, "M0-5.4L0 5.4M-4.7-2.7L4.7 2.7M4.7-2.7L-4.7 2.7M-1.6-4l1.6 1.4L1.6-4M-1.6 4l1.6-1.4L1.6 4", 0.8, c(ink.blue, 0.96, 0.92)),
    heart: (g) => form(g, "M0 5C-6.6 0-4.6-5-1.8-4.4C-.6-4 0-3 0-2.4C0-3 .6-4 1.8-4.4C4.6-5 6.6 0 0 5Z", c(ink.red, 0.96, 0.9), 0.35),
    house: (g) => (form(g, "M-4 4.6L-4-1L0-5L4-1L4 4.6Z", c(ink.brick, 0.95, 0.88), 0.3), box(g, -1.4, 0, 2.8, 2.6, "rgb(255,214,130)"), draw(g, "M-5-.4L0-5.4L5-.4", 1.1, "#fff")),
  };
  const card = (g: Pen, i: number) => {
    const tall = i % 3 !== 1;
    const [w, h] = tall ? [14, 18] : [18, 13.4];
    const paper: Rgb = [ink.cream, mix(ink.blue, [255, 255, 255], 0.66), mix(ink.red, [255, 255, 255], 0.76), mix(ink.pine, [255, 255, 255], 0.7), mix(ink.gold, [255, 255, 255], 0.66)][(i * 3) % 5];
    g.save();
    form(g, `M${w / 2 - 1} 1.6L${w / 2 + 3} 3.4L${w / 2 + 3} ${h + 1}L${w / 2 - 1} ${h}Z`, c(paper, 0.8, 0.6), 0.4);
    plate(g, -w / 2, 0, w, h, 0.7, c(paper, 1, 0.9), 0.5);
    at(g, 0, h / 2, tall ? 1.08 : 0.9, () => motif[MOTIFS[(i * 5) % 7]](g));
    box(g, -1, -2.4, 2, 5, wood(1, ink.cream));
    g.restore();
  };
  const onString = ([x1, x2, y, slack]: (typeof STRINGS)[number], u: number) => [x1 + (x2 - x1) * u, y + slack * 4 * u * (1 - u)] as const;

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        if (from < -500) outside(g, -512);
        if (from < -180) outside(g, -234);
        hearth(g);
        for (const [x1, x2, y, slack] of STRINGS) if (x2 > from) draw(g, `M${x1} ${y}Q${(x1 + x2) / 2} ${y + slack * 2} ${x2} ${y}`, 0.8, c(ink.red, 0.9, 0.7));
        // The carpet, and what waits on it.
        form(g, `M-150 ${FLOOR + 1.6}L62 ${FLOOR + 1.6}L76-1L-164-1Z`, c(ink.red, 0.8, 0.5), 0.5);
        for (let v = -150; v < 66; v += 12) form(g, `M${v} ${FLOOR + 5}l5-2l5 2l-5 2Z`, shine(ink.gold, light ? 0.9 : 0.6), 0);
        // A small tree by the chair, with a table for cocoa.
        fir(g, seeded(11), 214, FLOOR + 2, 68, pick(0.86, 0.6), false);
        for (const [x, y, tint] of [[206, -32, ink.red], [221, -38, ink.gold], [210, -50, ink.blue], [218, -58, ink.red], [199, -22, ink.gold]] as const) bauble(g, x, y, 2.4, tint, 1);
        star(g, 214, -78, 4.6, gold);
        gift(g, 196, FLOOR + 3, 15, 11, ink.blue, ink.gold);
        gift(g, 208, FLOOR + 4, 12, 15, ink.red, ink.cloth);
        armchair(g, -36, 1, ink.pine);
        somebody(g, -40, FLOOR + 1, 36, { ...wool[1], coat: ink.cream, scarf: undefined, legs: ink.blue }, { sits: true, near: 0.9, far: 0.9, lean: -0.02 });
        at(g, -21, -33, 0.62, () => card(g, 4), -0.1);
        armrest(g, -36, 1, ink.pine);
        // The table with everything it takes to answer them all.
        if (from < -260) {
          plate(g, -448, -36, 128, 4, 1, wood(1), 0.6);
          for (const x of [-440, -332]) box(g, x, -32, 4, 26, wood(0.86));
          [0, 1, 2, 3].forEach((i) => plate(g, -400 + i * 1.4, -38 - i * 1.6, 20, 1.8, 0.4, c([ink.cream, ink.blue, ink.red, ink.cream][i], 0.95, 0.86), 0.35));
          plate(g, -352, -43, 7, 7, 1, c(ink.blue, 0.95, 0.7), 0.5);
          draw(g, "M-349-43L-340-60q6-6 5 2q-2 6-8 7", 1, c(ink.cloth, 0.97, 0.9));
          somebody(g, -428, FLOOR + 1, 36, wool[2], { near: 0.9, far: 0.8, lean: 0.02 });
          somebody(g, -304, FLOOR + 1, -23, { ...wool[0], hat: undefined }, { near: 1.5, far: 1.2 });
        }
        if (from < -560) {
          armchair(g, -610, 1, ink.red);
          somebody(g, -614, FLOOR + 1, 36, { ...wool[5], hat: undefined }, { sits: true, near: 0.9, far: 0.8 });
          armrest(g, -610, 1, ink.red);
          plate(g, -720, -88, 64, 80, 1, wood(0.9), 0.7);
          for (const y of [-72, -52, -32]) (box(g, -716, y, 56, 2, wood(1)), Array.from({ length: 10 }, (_, i) => box(g, -714 + i * 5.4, y - 13 - (i % 3), 4.4, 13 + (i % 3), c([ink.red, ink.blue, ink.pine, ink.gold, ink.plum][(i * 3 + Math.abs(y)) % 5], 0.86, 0.62))));
        }
      },
      moves: (g, t, from) => {
        const { x, w, shelf } = HEARTH;
        const m = x + w / 2;
        // The fire, and the room that flickers with it.
        const breath = Math.sin((t / 60) * TAU * 44) * 0.5 + Math.sin((t / 60) * TAU * 71) * 0.5;
        if (!light) glow(g, m, -30, 150 + breath * 7, [255, 140, 60], 0.36);
        g.save();
        g.beginPath();
        g.moveTo(x + 25, FLOOR);
        g.lineTo(x + 25, -38);
        g.bezierCurveTo(x + 25, -55, x + w - 25, -55, x + w - 25, -38);
        g.lineTo(x + w - 25, FLOOR);
        g.clip();
        glow(g, m, FLOOR - 6, 46, [255, 120, 40], 0.85);
        for (let i = 0; i < 11; i++) {
          const beat = Math.sin((t / 60) * TAU * (40 + i * 5) + i * 2.3);
          const [fx, fh] = [m - 25 + i * 5, 14 + 12 * Math.sin(((i + 1) / 12) * Math.PI) + beat * 4];
          form(g, `M${fx - 5} ${FLOOR - 3}C${fx - 6} ${FLOOR - 3 - fh * 0.5} ${fx + beat} ${FLOOR - 3 - fh * 0.7} ${fx + beat * 1.6} ${FLOOR - 3 - fh}C${fx + 4} ${FLOOR - 3 - fh * 0.7} ${fx + 6} ${FLOOR - 3 - fh * 0.4} ${fx + 5} ${FLOOR - 3}Z`, `rgba(255,${[120, 176, 214][i % 3]},${[40, 60, 110][i % 3]},.86)`, 0);
        }
        for (const [a, b, r] of [[-20, -3, 0.06], [-4, -3, -0.05], [-13, -8, 0.02]]) at(g, m + a, FLOOR + b, 1, () => (plate(g, 0, -3, 32, 6, 3, wood(1, ink.bark), 0.6), disc(g, 32, 0, 3, wood(0.8, ink.cream), 0.4)), r);
        for (let i = 0; i < 7; i++) {
          const u = ((t / 60) * (12 + i * 2) + i * 0.37) % 1;
          disc(g, m - 16 + i * 5 + Math.sin(u * 8 + i) * 3, FLOOR - 14 - u * 32, 0.6, `rgba(255,${190 - u * 60},90,${1 - u})`, 0);
        }
        g.restore();
        [94, 113, 131, 150, 168].forEach((v, i) => stocking(g, v, i, Math.sin((t / 60) * TAU * 7 + i * 1.3) * 0.03));
        for (const [v, h] of [[x + 3.8, 14], [x + 11.8, 10], [x + w - 3.2, 15], [x + w - 11.2, 11]]) {
          const y = shelf - 5 - h;
          if (!light) glow(g, v, y - 3, 16, ink.lamp, 0.7);
          form(g, `M${v + Math.sin((t / 6) * 5 * TAU + v) * 0.3} ${y - 6}C${v + 1.9} ${y - 3} ${v + 1.2} ${y} ${v} ${y}C${v - 1.2} ${y} ${v - 1.9} ${y - 3} ${v} ${y - 6}Z`, "rgb(255,190,84)", 0);
        }
        // The clock goes, and nobody looks at it.
        const cy = shelf - 14;
        plate(g, m - 9, shelf - 7, 18, 3, 0.8, wood(1), 0.4);
        disc(g, m, cy, 8.6, wood(1), 0.6);
        disc(g, m, cy, 6.8, "#fffaf0", 0.4);
        for (const [turn, long] of [[t / 60, 5.4], [0.93, 3.6]]) draw(g, `M${m} ${cy}l${(Math.sin(turn * TAU) * long).toFixed(2)} ${(-Math.cos(turn * TAU) * long).toFixed(2)}`, 0.9, "rgb(60,44,40)");
        // Cards from everybody, that stir in the warm air.
        const brought = smooth((t - BRINGS.from) / (BRINGS.hangs - BRINGS.from));
        const stays = t > BRINGS.from && t < BRINGS.gone;
        STRINGS.forEach((s, k) => {
          const n = Math.floor((s[1] - s[0]) / 21);
          for (let i = 0; i < n; i++) {
            const [cx, y] = onString(s, (i + 0.6) / n);
            if (cx < from + 10) continue;
            const newest = k === 1 && i === n - 3;
            if (newest) continue;
            at(g, cx, y, 1, () => card(g, i + k * 4), Math.sin((t / 60) * TAU * (6 + (i % 4)) + i * 1.9 + k) * 0.055);
          }
        });
        // One is brought now. It goes up, is pegged, and one more is read.
        const s = STRINGS[1];
        const n = Math.floor((s[1] - s[0]) / 21);
        const [hx, hy] = onString(s, (n - 2.4) / n);
        const walk = -96 + smooth((t - 1) / 7) * (hx - 13 + 96);
        const back = smooth((t - 22) / 12);
        const px = walk + back * (-96 - (hx - 13));
        somebody(g, px, FLOOR + 5, back > 0.02 && back < 1 ? -38 : 38, { ...wool[0], hat: undefined }, { near: 0.8 + brought * 0.95 * (1 - back), far: 0.4 + brought * 0.9 * (1 - back), step: (t > 1 && t < 8) || (back > 0.02 && back < 0.98) ? Math.sin((t / 6) * 5 * TAU) * 0.6 : 0.2 });
        if (stays) {
          const up = t > BRINGS.hangs ? 1 : brought;
          const [ax, ay] = [px + 11, FLOOR - 24];
          const turn = up < 1 ? 0.3 * (1 - up) : Math.sin((t / 60) * TAU * 10) * 0.05 * (1 + 3 * Math.exp((BRINGS.hangs - t) * 0.5));
          g.save();
          g.globalAlpha = 1 - smooth((t - BRINGS.gone + 2) / 2);
          at(g, ax + (hx - ax) * up, ay + (hy - ay) * up, 1, () => card(g, 4), turn);
          g.restore();
        }
        // And the dog, that has the best place of all.
        const chest = 1 + Math.sin((t / 60) * TAU * 14) * 0.03;
        at(g, 34, FLOOR + 6, 1, () => {
          g.scale(1, chest);
          const coat = c(mix(ink.wood, ink.gold, 0.3), 0.96, 0.8);
          draw(g, "M-20-2C-27-1-28-6-24-8", 2.6, coat);
          form(g, "M-20 0C-22-10-12-13-2-12C7-11 9-6 9 0Z", coat, 0.6);
          form(g, "M5-2C4-9 9-12 14-10.4C17-9.4 19-7 23-5.6C25-4.6 24.4-1 21.6-.4L9 0C6.6 0 5.2-.6 5-2Z", coat, 0.6);
          form(g, "M8-10.4C4.4-9 4-3.4 7-2C10-3.4 11.4-8.4 8-10.4Z", c(ink.bark, 0.95, 0.74), 0.45);
          draw(g, "M13.4-6.6q1.4 1 2.6 0", 0.6);
          disc(g, 23.6, -4.4, 1.1, "#1c1822", 0);
        });
        if (from < -500) COLOURED.forEach((tint, i) => bauble(g, -700 + i * 14, -88, 3, tint, 3, Math.sin((t / 60) * TAU * 8 + i) * 0.05));
      },
    },
  };
};
