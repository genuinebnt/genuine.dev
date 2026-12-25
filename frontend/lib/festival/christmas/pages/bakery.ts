import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** How high the counter is. */
const TOP = -22;
/** Where the long one stands. */
const LONG = { x: -190, w: 292 };
/** The oven: its mouth, and when in the minute the tray goes in and comes out again. */
const OVEN = { x: 158, y: -46, w: 52 };
const BAKES = { in: 12, out: 34 };
/** The word that is laid out on the counter, letter by letter, once a minute. */
const WORD = "MERRY";

/** Glossary: the bakery that bakes only letters. Whatever word is missing is in the oven. */
export const bakery: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, somebody, wool, window, snowOn, steam, star, cord } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const RAW: Rgb = pick([240, 216, 172], [206, 180, 144]);
  const DONE: Rgb = pick([206, 138, 74], [178, 118, 72]);
  const icing = light ? "#fffdf8" : "rgb(240,232,232)";
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const letter = (g: Pen, t: string, x: number, y: number, size: number, dough: Rgb, iced: number, turn = 0) => at(g, x, y, 1, () => {
    const font = "900 {} ui-rounded, system-ui, sans-serif";
    // A biscuit is the letter once more, thicker, underneath itself.
    g.save();
    g.font = font.replace("{}", `${size}px`);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = size * 0.3;
    g.strokeStyle = c(mix(dough, ink.bark, 0.4), 0.95, 0.84);
    g.strokeText(t, 0, 0.5);
    g.lineWidth = size * 0.2;
    g.strokeStyle = c(dough, 1, 0.96);
    g.strokeText(t, 0, 0);
    g.restore();
    label(g, t, 0, 0, size, c(dough, 1, 0.96), font);
    if (iced > 0) {
      g.save();
      g.globalAlpha = iced;
      g.font = font.replace("{}", `${size}px`);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = size * 0.055;
      g.strokeStyle = icing;
      g.strokeText(t, 0, 0);
      g.restore();
    }
  }, turn);

  // ── The shop ──
  const wall = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, 0);
    G.addColorStop(0, c(mix(ink.cream, ink.pine, 0.3), 0.8, 0.26));
    G.addColorStop(1, c(mix(ink.cream, ink.gold, 0.3), 0.8, 0.4));
    box(g, from, -124, RIGHT - from, 124, G);
    // Tiles up to the height of a hand, white and one in six blue.
    const q = seeded(12);
    for (let y = -62; y < -6; y += 9.4) for (let x = Math.ceil(from / 9.4) * 9.4; x < RIGHT; x += 9.4) {
      const blue = q() < 0.16;
      plate(g, x + 0.4, y + 0.4, 8.6, 8.6, 0.5, c(blue ? ink.blue : ink.cloth, blue ? 0.4 : 0.86, blue ? 0.34 : 0.3), 0);
    }
    box(g, from, -65, RIGHT - from, 2.4, wood(0.94));
    box(g, from, -5, RIGHT - from, 5, c(ink.stone, 0.7, 0.34));
    for (let x = Math.ceil(from / 20) * 20; x < RIGHT; x += 20) box(g, x, -5, 0.5, 5, shine(ink.line, 0.3));
  };
  /** The cutters, one for each letter, on two rails. */
  const cutters = (g: Pen, from: number) => {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const [row, y] of [[0, -101], [1, -82.6]] as const) {
      for (const x0 of [-196, -560]) {
        if (x0 + 212 < from) continue;
        box(g, x0 - 5, y - 2, 214, 2, wood(0.96));
        [...A.slice(row * 13, row * 13 + 13)].forEach((t, i) => {
          const x = x0 + 5 + i * 16.4;
          draw(g, `M${x} ${y}L${x} ${y + 3}`, 0.5);
          g.save();
          g.font = "800 13px ui-rounded, system-ui, sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.lineJoin = "round";
          g.lineWidth = 3;
          g.strokeStyle = c(ink.line, 0.7, 0.3);
          g.strokeText(t, x, y + 10);
          g.lineWidth = 1.7;
          g.strokeStyle = c([210, 214, 226], 1, 0.84);
          g.strokeText(t, x, y + 10);
          g.fillStyle = c(mix(ink.cream, ink.pine, 0.3), 0.7, 0.3);
          g.fillText(t, x, y + 10);
          g.restore();
        });
      }
    }
  };
  const counter = (g: Pen, x: number, w: number, tint: Rgb) => {
    plate(g, x + 2, TOP, w - 4, -TOP - 4, 1, c(tint, 0.94, 0.6), 0.6);
    for (let v = x + 9; v < x + w - 20; v += 28.4) plate(g, v, TOP + 6, 22, 9, 1, c(tint, 0.76, 0.44), 0.5);
    plate(g, x, TOP - 3.4, w, 4.4, 1.2, wood(1, mix(ink.wood, ink.cream, 0.4)), 0.6);
    for (let v = x + 5; v < x + w - 8; v += 9.4) draw(g, `M${v} ${TOP + 1}q4.7 4 9.4 0`, 1.3, c(tint === ink.red ? ink.pine : ink.red, 0.95, 0.84));
  };
  const oven = (g: Pen) => {
    const { x, y, w } = OVEN;
    // A brick dome with a chimney, older than the house.
    box(g, x + 14, -124, 24, 50, c(ink.brick, 0.8, 0.52));
    form(g, `M${x - 14} -5L${x - 14} -52C${x - 14} -92 ${x + w + 14} -92 ${x + w + 14} -52L${x + w + 14} -5Z`, c(ink.brick, 0.9, 0.62), 0.8);
    g.save();
    g.beginPath();
    g.rect(x - 13, -84, w + 26, 78);
    g.clip();
    for (let r = 0; r < 13; r++) for (let i = 0; i < 9; i++) {
      const [bx, by] = [x - 20 + i * 11 + (r % 2) * 5.5, -83 + r * 6];
      if (Math.hypot((bx + 5 - x - w / 2) / 40, Math.min(0, by + 52) / 30) < 1) draw(g, `M${bx} ${by}l10 0`, 0.5, shine(ink.cream, light ? 0.5 : 0.2));
    }
    g.restore();
    form(g, `M${x - 4} ${y + 18}L${x - 4} ${y - 8}C${x - 4} ${y - 28} ${x + w + 4} ${y - 28} ${x + w + 4} ${y - 8}L${x + w + 4} ${y + 18}Z`, c(ink.stone, 0.92, 0.6), 0.7);
    plate(g, x - 8, y + 16, w + 16, 4, 1, c(ink.stone, 1, 0.76), 0.5);
    // Logs below it.
    form(g, `M${x + 6} -5L${x + 6} -18C${x + 6} -26 ${x + w - 6} -26 ${x + w - 6} -18L${x + w - 6} -5Z`, c(ink.line, 0.8, 0.2), 0.6);
    for (const [a, b] of [[14, -8], [22, -8], [30, -8], [38, -8], [18, -14], [26, -14], [34, -14]]) (disc(g, x + a, b, 3.7, wood(0.95), 0.4), disc(g, x + a, b, 1.7, wood(0.7, ink.cream), 0.3));
  };
  const rack = (g: Pen, x: number, seed: number) => {
    const q = seeded(seed);
    for (const v of [x, x + 44]) draw(g, `M${v}-6L${v}-60`, 1.6, c(ink.stone, 0.9, 0.66));
    for (let i = 0; i < 5; i++) {
      const y = -13 - i * 10.4;
      draw(g, `M${x} ${y}L${x + 44} ${y}`, 1.2, c(ink.stone, 0.9, 0.66));
      for (let k = 0; k < 5; k++) if (q() < 0.88) letter(g, "ABCDEGHKLMNPRSTUWXYZ"[Math.floor(q() * 20)], x + 5 + k * 8.6, y - 4, 6.4, DONE, q() < 0.6 ? 1 : 0);
    }
    for (const v of [x + 2, x + 42]) disc(g, v, -6, 1.4, c(ink.line, 0.9, 0.4), 0.3);
  };
  const sack = (g: Pen, x: number, words: string) => at(g, x, -5, 1, () => {
    form(g, "M-11 0C-13-8-11-18-8-21L8-21C11-18 13-8 11 0Z", c(ink.cream, 0.94, 0.62), 0.6);
    form(g, "M-8-21C-10-25 10-25 8-21Z", icing, 0.4);
    label(g, words, 0, -10, 5, "rgb(96,66,44)", "800 {} ui-serif, Georgia, serif");
  });
  const lamp = (g: Pen, x: number) => {
    draw(g, `M${x}-124L${x}-78`, 0.7);
    if (!light) glow(g, x, -70, 36, ink.lamp, 0.5);
    form(g, `M${x - 9}-70C${x - 8}-79 ${x + 8}-79 ${x + 9}-70Z`, c(ink.red, 0.94, 0.8), 0.5);
    disc(g, x, -69.4, 2.2, light ? c(ink.cream) : "rgb(255,234,176)", 0.3, 1.4);
  };

  const baker = { ...wool[4], coat: [240, 238, 234] as Rgb, legs: ink.blue, hat: "chef" as const, scarf: ink.red, skirt: undefined, apron: ink.cloth };
  const helper = (i: number) => ({ ...wool[i], hat: "chef" as const, scarf: undefined, skirt: undefined, apron: ink.cream });
  /** The front of the shop is another story: a window to the street, with those who wait outside. */
  const shopWindow = (g: Pen, x: number) => {
    window(g, x, -112, 74, 46, 0.1, [150, 180, 230]);
    snowOn(g, `M${x + 1}-68Q${x + 24}-74 ${x + 42}-69T${x + 73}-70`, 4);
    for (const [v, i, s] of [[14, 3, 16], [32, 0, 26], [54, 1, 25]] as const) {
      g.save();
      g.beginPath();
      g.rect(x, -112, 74, 45);
      g.clip();
      somebody(g, x + v, -62, s, wool[i], { near: 1.2 });
      g.restore();
    }
    for (const v of [x - 1.6, x + 36, x + 73.4]) box(g, v, -114, 2.4, 50, wood(1, ink.cream));
    for (const y of [-114, -66]) box(g, x - 1.6, y, 77.4, 2.6, wood(1, ink.cream));
  };

  return {
    beside: {
      view: (g, from) => {
        wall(g, from);
        cutters(g, from);
        if (from < -260) shopWindow(g, -304);
        if (from < -640) shopWindow(g, -700);
        oven(g);
        rack(g, -254, 4);
        if (from < -400) (rack(g, -452, 9), rack(g, -396, 21));
        for (const x of [34, 118, -226, -372, -520]) if (x > from) lamp(g, x);
        if (from < -300) counter(g, -346, 78, ink.red);
        if (from < -480) counter(g, -640, 176, ink.pine);
        sack(g, 218, "SUGAR");
        sack(g, -206, "FLOUR");
        if (from < -300) (somebody(g, -326, -4, 34, wool[4], { near: 1, far: 0.6 }), letter(g, "O", -302, TOP - 10, 11, DONE, 1), letter(g, "K", -289, TOP - 10, 11, DONE, 1));
        if (from < -480) "SUGAR".split("").forEach((t, i) => letter(g, t, -616 + i * 15, TOP - 9, 12, DONE, 1));
      },
      moves: (g, t, from) => {
        const { x, y, w } = OVEN;
        // The fire behind the arch.
        g.save();
        g.beginPath();
        g.moveTo(x, y + 16);
        g.lineTo(x, y - 7);
        g.bezierCurveTo(x, y - 23, x + w, y - 23, x + w, y - 7);
        g.lineTo(x + w, y + 16);
        g.clip();
        box(g, x, y - 26, w, 44, "rgb(58,20,16)");
        glow(g, x + w / 2, y + 14, 38, [255, 130, 40], 0.9);
        for (let i = 0; i < 9; i++) {
          const beat = Math.sin((t / 60) * TAU * (44 + i * 6) + i * 1.9);
          const [fx, fh] = [x + 5 + i * 5.4, 10 + (i % 3) * 5 + beat * 3.4];
          form(g, `M${fx - 4} ${y + 16}C${fx - 5} ${y + 16 - fh * 0.5} ${fx + beat} ${y + 16 - fh * 0.7} ${fx + beat * 1.4} ${y + 16 - fh}C${fx + 3} ${y + 16 - fh * 0.7} ${fx + 5} ${y + 16 - fh * 0.4} ${fx + 4} ${y + 16}Z`, `rgba(255,${i % 2 ? 190 : 122},${i % 2 ? 80 : 40},.9)`, 0);
        }
        // What is baking gets browner.
        const baked = smooth((t - BAKES.in) / (BAKES.out - BAKES.in));
        const tray = (tx: number, ty: number, k: number, iced = 0) => {
          plate(g, tx - 18, ty, 36, 2, 0.8, c(ink.line, 0.9, 0.5), 0.4);
          [..."XMAS"].forEach((l, i) => letter(g, l, tx - 13 + i * 8.8, ty - 4.4, 7, mix(RAW, DONE, k), iced));
        };
        const inside = t >= BAKES.in && t < BAKES.out;
        if (inside) tray(x + w / 2, y + 12, baked);
        g.restore();
        if (!light) glow(g, x + w / 2, y + 6, 70 + Math.sin((t / 60) * TAU * 50) * 3, [255, 140, 60], 0.36);
        // The baker walks between the oven and the counter with the peel.
        const goIn = smooth((t - 6) / 5) * (1 - smooth((t - BAKES.in - 0.6) / 4));
        const goOut = smooth((t - BAKES.out + 5) / 4.4) * (1 - smooth((t - BAKES.out - 1) / 6));
        const near = Math.max(goIn, goOut);
        const bx = 118 + near * 14;
        const carries = (t < BAKES.in && t > 2) || (t >= BAKES.out && t < BAKES.out + 10);
        const reach = bx + 26 + near * 26;
        draw(g, `M${bx + 5} ${y + 17}L${reach - 14} ${y + 13.4}`, 2, wood(0.98));
        plate(g, reach - 18, y + 12.6, 38, 2, 1, wood(0.98), 0.45);
        if (carries && !inside) tray(reach + 2, y + 10.6, t < BAKES.in ? 0 : 1);
        somebody(g, bx, -4, 37, baker, { near: 1.1, far: 0.7, lean: 0.01 + near * 0.02, step: 0.2 + near * 0.2 });
        // The rolling pin goes over the dough.
        const roll = Math.sin((t / 60) * TAU * 14);
        const rx = -149 + roll * 17;
        somebody(g, rx - 14, -6, 37, helper(0), { near: 0.75, far: 0.7, lean: 0.03 });
        const now = Math.min(WORD.length - 1, Math.max(0, Math.floor((t - 8) / 7)));
        const [px, py] = [18 + now * 16 + Math.sin((t / 6) * 5 * TAU) * 3.4, TOP - 9 + Math.cos((t / 6) * 5 * TAU) * 3];
        const busy = smooth((t - 6) / 2) * (1 - smooth((t - 43) / 2));
        somebody(g, (px - 25) * busy + -40 * (1 - busy), -6, 37, helper(1), { near: 0.5 + busy * 0.65, far: 0.6 });
        counter(g, LONG.x, LONG.w, ink.pine);
        // A jar of sugar pearls for the letters, and one for whoever asks.
        for (const [jx, tint] of [[-74, ink.red], [-64, ink.gold]] as const) {
          plate(g, jx, TOP - 15, 8, 11.6, 1.4, "rgba(235,242,250,.6)", 0.5);
          for (let i = 0; i < 14; i++) disc(g, jx + 1.6 + (i % 4) * 1.6, TOP - 5 - Math.floor(i / 4) * 1.8, 0.8, c(tint, 0.96, 0.9), 0);
          box(g, jx, TOP - 16.4, 8, 2, c(ink.line, 0.86, 0.5));
        }
        // A small one who has been told not to.
        somebody(g, 96, -4, -20, wool[3], { near: 1.6, far: 1.2, step: 0.1 });
        plate(g, -182, TOP - 6, 66, 3.4, 1.6, c(RAW, 0.98, 0.94), 0.5);
        plate(g, rx - 8, TOP - 12.4, 16, 6.4, 3, wood(0.96), 0.5);
        draw(g, `M${rx} ${TOP - 9.2}l0 .1`, 2.6, wood(0.7));
        // Letter after letter gets its icing, and the word is there.
        [...WORD].forEach((l, i) => {
          const u = smooth((t - 8 - i * 7) / 5) * (1 - smooth((t - 57) / 2));
          letter(g, l, 18 + i * 16, TOP - 10, 13, DONE, u, Math.sin(i * 2.2) * 0.06);
          if (u > 0.98) star(g, 18 + i * 16, TOP - 21 - Math.sin((t / 60) * TAU * 12 + i) * 0.8, 1.6, c(ink.gold, 0.98, 0.94), 0, 0);
        });
        if (busy > 0.5) form(g, `M${px} ${py}L${px - 9} ${py - 9}C${px - 13} ${py - 16} ${px - 4} ${py - 18} ${px - 3} ${py - 11}Z`, icing, 0.5);
        steam(g, OVEN.x + w / 2, y - 26, 20, t, 12, 1.2, 0.3);
        if (from < -330) steam(g, -424, -66, 18, t, 10, 1, 0.3);
        cord(g, [-204, -120], [-20, -120], 6, t);
        cord(g, [-20, -120], [170, -120], 6, t);
      },
    },
  };
};
