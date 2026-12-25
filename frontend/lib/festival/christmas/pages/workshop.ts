import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The belt that carries everything through the room, and how far apart two things stand on it. */
const BELT = { from: -420, to: 168, y: -24, gap: 28 };
/** So many things go by in a minute. The belt waits a moment under the press that makes a parcel of each. */
const STEPS = 12;
/** The press stands here, over a place where a thing waits. */
const PRESS = { x: 70, y: -86 };

type Toy = "bear" | "engine" | "duck" | "doll" | "drum" | "boat" | "rocket" | "blocks";
/** What a child would look under. */
const LETTER: Record<Toy, string> = { bear: "B", engine: "T", duck: "D", doll: "P", drum: "M", boat: "S", rocket: "R", blocks: "A" };
const TOYS: readonly Toy[] = ["bear", "engine", "duck", "doll", "drum", "boat", "rocket", "blocks"];

/** Wiki: the workshop, where every toy is on a shelf under its own name, and somebody small knows where. */
export const workshop: MakeOwnPage = (look) => {
  const { light, ink, c, shine, box, pens, somebody, elf, white, snowOn, gift, star, steam, stars } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const plank = (k: number) => c(mix(ink.wood, ink.gold, 0.18), k, k * 0.78);
  const beam = c(ink.bark, 0.9, 0.62);

  const toy: Record<Toy, (g: Pen, tint: Rgb) => void> = {
    bear: (g, tint) => {
      const fur = c(mix(ink.wood, tint, 0.16), 0.92, 0.84);
      for (const s of [-1, 1]) (disc(g, s * 2.4, -11.6, 1.4, fur, 0.35), disc(g, s * 3, -1.4, 1.7, fur, 0.35), disc(g, s * 3.4, -5, 1.3, fur, 0.35, 2));
      disc(g, 0, -4, 3.4, fur, 0.4, 4);
      disc(g, 0, -9.4, 3, fur, 0.4);
      disc(g, 0, -8.6, 1.3, c(ink.cream, 0.95, 0.9), 0.2, 0.9);
      for (const s of [-1, 1]) disc(g, s * 1.2, -10, 0.4, "#1c1822", 0);
      form(g, "M0-6.4L-2.4-7.6L-2.4-5.2ZM0-6.4L2.4-7.6L2.4-5.2Z", c(tint, 0.95, 0.9), 0.25);
    },
    engine: (g, tint) => {
      plate(g, -6.4, -7, 5, 5.4, 0.4, c(tint, 0.94, 0.84), 0.4);
      plate(g, -1.6, -5.2, 7.4, 3.6, 1.4, c(mix(tint, ink.pine, 0.6), 0.94, 0.84), 0.4);
      box(g, -7.2, -8, 6.6, 1.2, c(ink.gold, 0.95, 0.88));
      form(g, "M2.6-5L2.2-8.4L5-8.4L4.6-5Z", c(ink.line, 0.9, 0.44), 0.3);
      for (const x of [-4.6, -0.6, 3.6]) disc(g, x, -1.2, 1.4, c(ink.gold, 0.95, 0.88), 0.35);
    },
    duck: (g) => {
      form(g, "M-6-3C-4.6-6.4-1-4.6.6-5.4C-.6-9 2-11 4-9.8C5.4-9 5.4-7 4.4-5.8C6-3 3.6-1.4-1-1.4C-4-1.4-5.4-1.8-6-3Z", c([248, 206, 70], 0.95, 0.9), 0.4);
      form(g, "M5-8.4L7.6-7.8L5-7Z", c([236, 130, 50], 0.95, 0.9), 0.25);
      disc(g, 3.6, -8.4, 0.45, "#1c1822", 0);
      for (const x of [-2.6, 2.4]) disc(g, x, -0.9, 1, c(ink.red, 0.95, 0.88), 0.3);
    },
    doll: (g, tint) => {
      form(g, "M-4 0L-1.4-7L1.4-7L4 0Z", c(tint, 0.94, 0.84), 0.4);
      draw(g, "M-1.2-6.4L-3.4-4M1.2-6.4L3.4-4", 1);
      disc(g, 0, -9, 2.4, c(ink.skin, 0.95, 0.9), 0.35);
      form(g, "M-2.6-8.4C-3-12.4 3-12.4 2.6-8.4C1.6-10 -1.6-10-2.6-8.4Z", c([170, 96, 44], 0.95, 0.86), 0.3);
    },
    drum: (g, tint) => {
      form(g, "M-5-7L-5-1.4Q0 .6 5-1.4L5-7Z", c(tint, 0.94, 0.84), 0.4);
      draw(g, "M-5-6L-2.6-.6L0-6L2.6-.6L5-6", 0.5, gold);
      disc(g, 0, -7, 5, c(ink.cream, 0.97, 0.9), 0.4, 1.4);
      draw(g, "M-1-7.4L4.6-11M-2-7.2L-5.4-11", 0.7, c(ink.wood, 0.95, 0.9));
    },
    boat: (g, tint) => {
      form(g, "M-6-3.4L6-3.4L4-.2L-4-.2Z", c(tint, 0.94, 0.84), 0.4);
      draw(g, "M0-3.4L0-12", 0.6);
      form(g, "M.6-11.6L5.4-4.4L.6-4.4Z", c(ink.cloth, 0.98, 0.92), 0.35);
      form(g, "M-.6-10L-4.4-4.4L-.6-4.4Z", c(ink.red, 0.94, 0.86), 0.35);
    },
    rocket: (g, tint) => {
      form(g, "M-3.4 0L-1.8-4.4L1.8-4.4L3.4 0Z", c(ink.red, 0.95, 0.86), 0.35);
      form(g, "M-2.2-1.6C-3-6-2-10.4 0-13C2-10.4 3-6 2.2-1.6Z", c(mix(tint, [255, 255, 255], 0.5), 0.96, 0.88), 0.4);
      disc(g, 0, -7.4, 1.1, c(ink.blue, 0.95, 0.9), 0.3);
    },
    blocks: (g) => {
      ["A", "B", "C"].forEach((t, i) => {
        const [x, y] = [[-5, 0], [0.4, 0], [-2.3, -5]][i];
        plate(g, x, y - 5, 5, 5, 0.4, c([ink.red, ink.blue, ink.gold][i], 0.94, 0.84), 0.35);
        label(g, t, x + 2.5, y - 2.4, 3.8, "#fff", "800 {} ui-serif, Georgia, serif");
      });
    },
  };
  const TINTS = [ink.red, ink.blue, ink.pine, ink.plum, ink.gold];

  // ── The room ──
  const room = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -122, 0, 0);
    G.addColorStop(0, c(mix(ink.wood, ink.brick, 0.3), 0.36, 0.26));
    G.addColorStop(0.7, c(mix(ink.wood, ink.gold, 0.4), 0.32, 0.44));
    G.addColorStop(1, c(mix(ink.wood, ink.gold, 0.4), 0.4, 0.36));
    box(g, from, -124, RIGHT - from, 124, G);
    for (let x = Math.ceil(from / 11) * 11; x < RIGHT; x += 11) box(g, x, -122, 0.5, 118, shine(ink.bark, light ? 0.13 : 0.3));
    box(g, from, -5, RIGHT - from, 5, plank(0.62));
    for (let x = Math.ceil(from / 26) * 26; x < RIGHT; x += 26) box(g, x, -5, 0.5, 5, shine(ink.bark, 0.4));
    // Its roof beams, with hams of holly on them.
    box(g, from, -122, RIGHT - from, 5, beam);
    for (const x of [100, -210, -318, -432, -604, -652].filter((v) => v > from)) {
      box(g, x, -122, 5, 117, beam);
      form(g, `M${x - 13}-117L${x + 18}-117L${x + 5}-101L${x}-101Z`, beam, 0);
    }
  };
  /** A round-topped window with the northern lights behind it. */
  const outside = (g: Pen, x: number) => {
    g.save();
    g.beginPath();
    g.rect(x, -92, 38, 44);
    g.clip();
    const G = g.createLinearGradient(0, -92, 0, -48);
    G.addColorStop(0, light ? "rgb(160,198,232)" : "rgb(14,22,52)");
    G.addColorStop(1, light ? "rgb(226,238,248)" : "rgb(40,64,110)");
    box(g, x, -92, 38, 44, G);
    if (!light) {
      stars(g, x, x + 38, -60);
      for (let i = 0; i < 9; i++) box(g, x + i * 5 - 3, -88 + Math.sin(i * 0.9) * 5, 5.4, 22, `rgba(${i % 2 ? "90,230,170" : "120,150,240"},.2)`);
    }
    form(g, `M${x - 2}-47L${x - 2}-58Q${x + 10}-68 ${x + 20}-60T${x + 42}-62L${x + 42}-47Z`, white, 0);
    g.restore();
    for (const v of [x - 1.4, x + 18, x + 37.4]) box(g, v, -93, 2, 46, c(ink.cream, 0.96, 0.6));
    for (const y of [-93.4, -72, -49]) box(g, x - 1.4, y, 41, 2, c(ink.cream, 0.96, 0.6));
    snowOn(g, `M${x}-49.6L${x + 37}-49.6`, 2.4);
  };
  /** A rack of shelves, every board with one kind of toy on it and its letters on a small brass plate. */
  const SHELF_TOPS = [-34, -53, -72, -91, -110];
  const rack = (g: Pen, x: number, w: number, first: number) => {
    box(g, x, -114, w, 114, c(ink.bark, 0.46, 0.5));
    if (!light) glow(g, x + w / 2, -64, w * 0.7, ink.lamp, 0.24);
    SHELF_TOPS.forEach((y, row) => {
      const kind = TOYS[(first + row) % TOYS.length];
      const n = Math.floor((w - 4) / 14.4);
      for (let i = 0; i < n; i++) if ((i * 7 + row * 5 + first) % 11 !== 3) at(g, x + 2 + ((i + 0.5) * (w - 4)) / n, y, 0.92, () => toy[kind](g, TINTS[(i + row * 2 + first) % TINTS.length]));
      plate(g, x - 1, y, w + 2, 2.8, 0.5, plank(0.9), 0.4);
      plate(g, x + w / 2 - 4.4, y - 0.3, 8.8, 3.4, 0.6, gold, 0.3);
      label(g, LETTER[kind], x + w / 2, y + 1.5, 3.2, "rgb(70,40,20)", "800 {} ui-serif, Georgia, serif");
    });
    // At the bottom are boxes, with what has no name yet.
    for (let i = 0; i < Math.floor(w / 18); i++) plate(g, x + 3 + i * 18, -20, 14, 15, 0.8, plank(0.7 - (i % 2) * 0.12), 0.45);
    for (const v of [x - 2, x + w - 1]) box(g, v, -116, 3, 116, plank(0.96));
    box(g, x - 3, -117, w + 6, 3, plank(1));
  };
  const lamp = (g: Pen, x: number, y: number) => {
    draw(g, `M${x}-118L${x} ${y - 6}`, 0.6);
    if (!light) glow(g, x, y + 4, 34, ink.lamp, 0.6);
    form(g, `M${x - 8} ${y}C${x - 7} ${y - 6} ${x + 7} ${y - 6} ${x + 8} ${y}Z`, c(ink.pine, 0.94, 0.8), 0.5);
    disc(g, x, y + 0.8, 1.9, light ? c(ink.cream) : "rgb(255,232,170)", 0.3, 1.3);
  };
  const ladder = (g: Pen, x: number, foot: number) => {
    for (const v of [0, 7]) draw(g, `M${x + v} -5L${x + v + foot} -112`, 1.3, plank(1));
    for (let u = 0.05; u < 1; u += 0.075) draw(g, `M${x + foot * u} ${-5 - 107 * u}l7 0`, 1, plank(1));
  };

  // ── The belt and what stands over it ──
  const belt = (g: Pen, from: number) => {
    const { y, to } = BELT;
    const start = Math.max(from, BELT.from);
    for (let x = to - 20; x > start; x -= 66) (box(g, x, y + 4, 3.4, -y - 9, c(ink.line, 0.7, 0.34)), box(g, x - 3, -6.6, 9.4, 1.8, c(ink.line, 0.8, 0.4)));
    plate(g, start - 4, y, to - start + 8, 6.4, 3.2, c(ink.line, 0.84, 0.34), 0.6);
  };
  const press = (g: Pen) => {
    const { x, y } = PRESS;
    for (const v of [-22, 18]) box(g, x + v, y, 4, -y - 5, c(ink.red, 0.92, 0.7));
    plate(g, x - 27, y - 18, 54, 21, 3, c(ink.red, 0.95, 0.76), 0.8);
    plate(g, x - 21, y - 14, 42, 12.6, 2, c(ink.cream, 0.96, 0.84), 0.5);
    draw(g, `M${x + 20} ${y - 18}L${x + 20} ${y - 26}L${x + 27} ${y - 26}`, 2.4, c(ink.stone, 0.9, 0.7));
  };
  /** 0 up, 1 down on what waits under it. */
  const stamp = (g: Pen, down: number, t: number) => {
    const { x, y } = PRESS;
    const low = y + 5 + down * (BELT.y - 13 - (y + 5));
    draw(g, `M${x} ${y + 2}L${x} ${low}`, 5, c(ink.stone, 0.94, 0.76));
    plate(g, x - 11, low - 4, 22, 5, 1.4, c(ink.gold, 0.95, 0.84), 0.6);
    // The dials on it: one runs, the other shows how hard it presses.
    for (const [v, a] of [[-12, (t / 60) * TAU * 6], [12, -2.2 + down * 3.4]] as const) {
      disc(g, x + v, y - 7.6, 4.4, "#fff", 0.5);
      draw(g, `M${x + v} ${y - 7.6}l${(Math.cos(a) * 3.2).toFixed(2)} ${(Math.sin(a) * 3.2).toFixed(2)}`, 0.8, c(ink.red, 1));
    }
    COLOURED.forEach((tint, i) => disc(g, x - 4.4 + i * 3, y - 7.6, 1.1, shine(tint, Math.floor(t * 2) % 4 === i ? 1 : 0.35), 0.2));
  };
  const cog = (g: Pen, x: number, y: number, r: number, turn: number, tint: Rgb) => at(g, x, y, 1, () => {
    const n = Math.round(r * 1.1);
    let d = "";
    for (let i = 0; i < n * 4; i++) {
      const a = ((i + 0.5) / (n * 4)) * TAU;
      const R = i % 4 < 2 ? r : r * 0.82;
      d += `${i ? "L" : "M"}${(Math.cos(a) * R).toFixed(2)} ${(Math.sin(a) * R).toFixed(2)}`;
    }
    form(g, `${d}Z`, c(tint, 0.9, 0.7), 0.6);
    disc(g, 0, 0, r * 0.5, c(mix(ink.wood, ink.gold, 0.4), 0.5, 0.36), 0.5);
    for (let i = 0; i < 4; i++) draw(g, `M0 0L${Math.cos((i * TAU) / 4) * r * 0.56} ${Math.sin((i * TAU) / 4) * r * 0.56}`, r * 0.13, c(tint, 0.9, 0.7));
    disc(g, 0, 0, r * 0.16, gold, 0.4);
  }, turn);

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        rack(g, 114, 104, 0);
        rack(g, -45, 87, 3);
        rack(g, -186, 96, 1);
        rack(g, -400, 100, 6);
        rack(g, -520, 84, 2);
        rack(g, -760, 110, 4);
        for (const x of [-88, -270, -592, -640]) if (x > from) outside(g, x);
        // A bench by the window, where the names are painted.
        if (from < -560) {
          plate(g, -642, -25, 90, 3.4, 0.8, plank(1), 0.5);
          for (const x of [-638, -559]) box(g, x, -22, 3, 17, plank(0.9));
          ([["boat", -624, ink.red], ["bear", -606, ink.blue], ["doll", -574, ink.pine]] as const).forEach(([k, x, tint]) => at(g, x, -25, 1, () => toy[k](g, tint)));
          [ink.red, ink.gold, ink.blue, ink.pine].forEach((tint, i) => (plate(g, -596 + i * 4.4, -28.6, 3.4, 3.6, 0.5, c(ink.cloth, 0.9, 0.7), 0.3), box(g, -595.6 + i * 4.4, -28.8, 2.6, 0.9, c(tint, 0.98, 0.94))));
        }
        belt(g, from);
        ladder(g, 126, 9);
        ladder(g, -176, 12);
        press(g);
        for (const [x, y] of [[-68, -92], [20, -96], [100, -92], [-220, -92], [-360, -94], [-480, -92]] as const) if (x > from) lamp(g, x, y);
        // The parcels at the end, as high as they can be piled.
        ([[176, -5, 18, 14, 0], [194, -5, 20, 17, 1], [180, -19, 14, 12, 2], [196, -22, 16, 11, 3], [184, -31, 11, 9, 4], [214, -5, 14, 12, 2]] as const).forEach(([x, y, w, h, i]) => gift(g, x, y, w, h, TINTS[i], i === 4 ? ink.red : ink.gold));
        // And those who work here.
        const small = 17;
        somebody(g, 132.6, -66, small, elf(1), { near: 1.7, far: 1.2, step: 0.2 });
        somebody(g, -168, -44, small, elf(2), { near: 1.8, far: 1, step: 0.24 });
        somebody(g, 104, -5, -small, elf(0), { near: 0.9, far: 1.2 });
        somebody(g, 38, -5, small, elf(3), { near: 1.3, far: 0.8 });
        somebody(g, -100, -5, small, elf(4), { near: 1, far: 1.2 });
        somebody(g, -210, -5, -small, elf(5), { near: 1.1, far: 0.9 });
        somebody(g, -252, -5, -small, elf(1), { near: 1, far: 0.7 });
        somebody(g, -330, -5, small, elf(6), { near: 0.6, far: 0.5 });
        for (const [x, i] of [[-440, 2], [-546, 3], [-648, 6]] as const) if (x > from) somebody(g, x, -5, i === 6 ? small : -small, elf(i), { near: 1, far: 0.8 });
      },
      moves: (g, t, from) => {
        // The belt goes one place on, and waits while the press comes down.
        const beat = 60 / STEPS;
        const step = Math.floor(t / beat);
        const u = (t / beat) % 1;
        const go = step + smooth(u / 0.46);
        const down = smooth((u - 0.52) / 0.12) * smooth((0.94 - u) / 0.16);
        const { y, to, gap } = BELT;
        const start = Math.max(from, BELT.from);
        for (let x = to - ((((to - start) / 5.6 - (go * gap) / 5.6) % 1) + 1) * 5.6 + 5.6; x > start; x -= 5.6) disc(g, x, y + 3.2, 1.5, c(ink.stone, 0.8, 0.5), 0.3);
        // What stands on it is counted from the place under the press.
        const before = Math.ceil((to - PRESS.x) / gap);
        for (let i = -before; i < (PRESS.x - start) / gap + 1; i++) {
          const x = PRESS.x - (i - (go - step)) * gap;
          if (x > to - 8 || x < start) continue;
          const which = (((step + i) % STEPS) + STEPS) % STEPS;
          const done = i < 0 || (i === 0 && u > 0.68);
          if (done) gift(g, x - 7.4, y, 14.8, 12.4, TINTS[(which * 3 + 1) % TINTS.length], which % 2 ? ink.gold : ink.cloth);
          else at(g, x, y, 1.12, () => toy[TOYS[(which * 3) % TOYS.length]](g, TINTS[which % TINTS.length]));
        }
        stamp(g, down, t);
        if (down > 0.7) for (let i = 0; i < 6; i++) star(g, PRESS.x + Math.cos((i * TAU) / 6) * 15, BELT.y - 8 + Math.sin((i * TAU) / 6) * 10, 1.4, gold, 0, 0);
        steam(g, PRESS.x + 27, PRESS.y - 26, 12, t, 20, 0.8, 0.5);
        // The wheels that drive it all.
        cog(g, 12, -101, 12, (t / 60) * TAU * 4, ink.gold);
        cog(g, 28.6, -108, 7, (-t / 60) * TAU * 7 + 0.2, ink.stone);
        cog(g, -5, -109, 7.4, (-t / 60) * TAU * 6.6, ink.brick);
      },
    },
  };
};
