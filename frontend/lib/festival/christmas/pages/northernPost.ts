import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The yard with the office is a little way back, and smaller for it: the lane in front of it is free for the sledge. */
const YARD = { x: 14, foot: -12, size: 0.84 };
const inYard = (x: number, y: number): readonly [number, number] => [YARD.x + x * YARD.size, YARD.foot + y * YARD.size];
/** The tower with the pigeon holes, and the slide that winds down from its hatch into an open sack. */
const TOWER = { x: 108, w: 60 };
const SLIDE = { x: 85, top: -74, foot: -19, turns: 2.5, wide: 18, inner: 5, tilt: 0.24, lip: 3.4 };
/** The mail leaves on a sledge behind six dogs, once a minute, and only comes back where nobody sees it appear. */
const SLEDGE = { x: -126, loaded: 8.4, leaves: 19, gone: 45, back: 60, reach: 132 };
/** Seconds: the wind takes one letter from the top of the slide, and carries it over the sky. */
const LOST = { at: 29.4, takes: 13 };

/** Follow: the post office at the very top of the world. Every letter that is on its way comes through here, and one of them has found its own. */
export const northernPost: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, upright, pens, sky, stars, somebody, pool, elf, wool, fir, white, window, snowOn, snowfield, land, flakes, cord, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at, label, inside } = pens;
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const gold = c(ink.gold, 0.98, 0.94);
  const DARK: Rgb = pick([86, 100, 158], [10, 12, 34]);
  const EYE = "#15131b";

  const envelope = (g: Pen, x: number, y: number, s: number, turn: number, i = 0) => at(g, x, y, s, () => {
    plate(g, -4.4, -3, 8.8, 6, 0.4, c([ink.cream, mix(ink.blue, [255, 255, 255], 0.6), mix(ink.red, [255, 255, 255], 0.7)][i % 3], 1, 0.92), 0.4);
    draw(g, "M-4.4-3L0 .6L4.4-3", 0.45);
    disc(g, 0, 0.4, 1, c(ink.red, 0.96, 0.9), 0);
  }, turn);
  const sack = (g: Pen, x: number, y: number, s: number, full = true) => at(g, x, y, s, () => {
    form(g, "M-9 0C-12-7-9-15-5-18L5-18C9-15 12-7 9 0Z", c(mix(ink.wood, ink.cream, 0.5), 0.95, 0.72), 0.6);
    // The light comes from the right, so its other side is round and dark.
    form(g, "M-9 0C-12-7-9-15-5-18L-2.6-18C-6-14-7-6-5 0Z", shine([60, 44, 90], light ? 0.16 : 0.3), 0);
    draw(g, "M-6-16L6-16", 1.3, c(ink.red, 0.95, 0.86));
    if (full) [[-3, -20, -0.4], [2, -21, 0.3], [5, -18.6, 0.9]].forEach(([a, b, r], i) => envelope(g, a, b, 0.7, r, i));
  });
  const letterBox = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    pool(g, -3, 0, 13, DARK, pick(0.4, 0.5), 2);
    form(g, "M-6 0L-6-20C-6-27 6-27 6-20L6 0Z", c(ink.red, 0.95, 0.78), 0.6);
    box(g, -3.6, -19, 7.2, 1.6, c(ink.line, 0.95, 0.2));
    plate(g, -3, -14, 6, 5, 0.4, c(ink.cream, 0.98, 0.9), 0.3);
    plate(g, -7, -2.4, 14, 2.8, 0.6, c(ink.line, 0.9, 0.34), 0.4);
    snowOn(g, "M-5.4-22.4C-3-26 3-26 5.4-22.4", 2.4);
  });

  // ── The office ──
  const tower = (g: Pen) => {
    const { x, w } = TOWER;
    const m = x + w / 2;
    form(g, `M${x} 0L${x + 2} -84L${x + w - 2} -84L${x + w} 0Z`, c(ink.red, 0.9, 0.56), 0.8);
    for (let y = -78; y < -2; y += 6.4) draw(g, `M${x + 1} ${y}L${x + w - 1} ${y}`, 0.4, shine([30, 10, 16], 0.22));
    form(g, `M${x + 1} 0L${x + 2}-84L${x + 15}-84L${x + 13} 0Z`, shine([50, 24, 90], light ? 0.12 : 0.26), 0);
    for (const v of [x, x + w - 3]) box(g, v, -84, 3, 84, c(ink.cream, 0.98, 0.62));
    box(g, x + 2, -82, w - 4, 4, shine([40, 16, 60], light ? 0.2 : 0.36));
    form(g, `M${x - 9} -82L${m} -119L${x + w + 9} -82Z`, wood(0.9, ink.bark), 0.7);
    snowOn(g, `M${x - 8} -82.6L${m} -119L${x + w + 8} -82.6`, 5);
    // One hole for each corner of the world, and an owl in the topmost.
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
      const [hx, hy] = [x + 9 + i * 9, -74 + r * 9.4];
      plate(g, hx, hy, 7.4, 7.4, 0.6, c(ink.bark, 0.9, 0.24), 0.4);
      if ((i * 3 + r * 5) % 7 > 1) envelope(g, hx + 3.7, hy + 4.6, 0.66, 0, i + r);
    }
    if (!light) glow(g, m, -96, 17, ink.lamp, 0.4);
    disc(g, m, -96, 7, light ? "rgb(255,236,190)" : "rgb(255,204,122)", 0.6);
    form(g, `M${m - 3.8} -90.6C${m - 5.6} -97 ${m - 4} -100.4 ${m - 3.4} -101.6L${m - 1} -100L${m + 1} -100L${m + 3.4} -101.6C${m + 4} -100.4 ${m + 5.6} -97 ${m + 3.8} -90.6Z`, wood(0.95, ink.bark), 0.4);
    plate(g, x + 5, -44, w - 10, 10, 1, c(ink.cream, 0.98, 0.8), 0.6);
    label(g, "NORTH POLE", m, -38.8, 6.6, "rgb(120,34,42)", "800 {} ui-serif, Georgia, serif");
    window(g, x + 8, -28, 13, 14);
    window(g, x + w - 21, -28, 13, 14);
    for (const v of [x + 14.5, x + w - 14.5]) draw(g, `M${v} -28l0 14m-6.5-7l13 0`, 0.7, c(ink.cream, 0.98, 0.7));
    form(g, `M${m - 7} 0L${m - 7} -17C${m - 7} -25 ${m + 7} -25 ${m + 7} -17L${m + 7} 0Z`, c(ink.pine, 0.94, 0.62), 0.6);
    disc(g, m + 4, -9, 1, gold, 0.3);
    for (const v of [x + 14.5, x + w - 14.5]) snowOn(g, `M${v - 8} -13.4L${v + 8} -13.4`, 1.8);
    // The hatch the letters come out of.
    plate(g, x - 6, SLIDE.top - 10, 8, 12, 0.6, wood(0.94, ink.bark), 0.5);
    box(g, x - 5, SLIDE.top - 7, 4.4, 7.6, light ? c(ink.line, 0.8) : "rgb(255,204,122)");
    form(g, `M${x - 8} ${SLIDE.top - 9.6}L${x + 2} ${SLIDE.top - 14}L${x + 2} ${SLIDE.top - 9.6}Z`, white, 0.4);
  };
  const ROOF = "M-75-48L-60-67.4L108-67.4L113-48Q92-55 74-51T36-53T-4-50T-44-53T-75-48Z";
  const HANGS = [-34, 20, 74] as const;
  /** The hall beside it, open to the front, with the counters where the letters are sorted: the warmest place for a thousand miles. */
  const hall = (g: Pen) => {
    const G = g.createLinearGradient(0, -46, 0, 0);
    G.addColorStop(0, c(mix(ink.wood, ink.gold, 0.4), 0.62, 0.62));
    G.addColorStop(1, c(mix(ink.wood, ink.bark, 0.4), 0.56, 0.42));
    box(g, -62, -46, 172, 46, G);
    if (!light) for (const x of HANGS) (glow(g, x, -30, 44, [255, 190, 100], 0.55), form(g, `M${x - 3}-36L${x + 3}-36L${x + 22} 0L${x - 22} 0Z`, upright(g, -36, 0, [255, 214, 136], [[0, 0.34], [1, 0.04]]), 0));
    for (let i = 0; i < 9; i++) for (let r = 0; r < 3; r++) if (i < 6) {
      const [hx, hy] = [-56 + i * 13, -42 + r * 7.4];
      plate(g, hx, hy, 11.6, 6.4, 0.4, c(ink.bark, 0.8, 0.44), 0.35);
      for (let k = 0; k < (i * 5 + r * 3) % 4; k++) box(g, hx + 1.4 + k * 2.6, hy + 1.6, 1.8, 4.6, c([ink.cream, ink.blue, ink.red][(k + i) % 3], 0.95, 0.84));
    }
    // A map with all the ways there are, on the wall by the slide.
    plate(g, 56, -40, 26, 18, 0.6, c(mix(ink.cream, ink.dusk, 0.3), 0.98, 0.8), 0.5);
    for (const d of ["M59-35q3-3 6 0t4 4l-3 4l-5-3Z", "M71-37q5-2 8 2l-2 5l-4-1Z", "M72-29l5 1l-2 3Z"]) form(g, d, c(ink.pine, 0.6, 0.6), 0);
    draw(g, "M62-32Q69-40 76-34M62-32Q68-24 74-27", 0.5, c(ink.red, 0.95, 0.9));
    box(g, -62, -48, 172, 5, shine([40, 20, 50], light ? 0.24 : 0.4));
    for (const x of [-64, -8, 48, 104]) box(g, x, -48, 4, 48, wood(1, ink.bark));
    box(g, -68, -50, 182, 4, wood(1, ink.bark));
    form(g, "M-74-48L-60-66L108-66L114-48Z", wood(0.84, ink.bark), 0.6);
    // A stove needs a chimney.
    box(g, 57, -80, 6, 14, c(ink.brick, 0.9, 0.5));
    snowOn(g, "M56.4-80L63.6-80", 2);
    form(g, ROOF, white, 0);
    for (const x of HANGS) (draw(g, `M${x}-47L${x}-39`, 0.7), form(g, `M${x - 4}-36L${x - 1.6}-39.6L${x + 1.6}-39.6L${x + 4}-36Z`, c(ink.pine, 0.95, 0.7), 0.5), light || disc(g, x, -35.8, 1.7, "rgb(255,240,200)", 0));
    plate(g, -52, -15, 96, 3.4, 0.8, wood(1), 0.5);
    for (const x of [-50, 38]) box(g, x, -12, 3.4, 12, wood(0.9));
    [[-44, 0], [-36, 1], [-28, 2], [-6, 1], [2, 0], [28, 2]].forEach(([x, i]) => [0, 1, 2].forEach((k) => envelope(g, x + k * 0.6, -17 - k * 1.6, 0.9, 0, i + k)));
  };

  // ── The slide ──
  const slideY = (a: number) => SLIDE.top + ((SLIDE.foot - SLIDE.top) * a) / (SLIDE.turns * TAU);
  const onSlide = (a: number, r: number, up = 0) => `${(SLIDE.x + Math.cos(a) * r).toFixed(2)} ${(slideY(a) + Math.sin(a) * r * SLIDE.tilt - up).toFixed(2)}`;
  /** Every half turn is one piece, either behind the pole or before it: a floor that winds round, and a rim that holds the letters in. */
  const halves = Array.from({ length: SLIDE.turns * 2 }, (_, i) => {
    const round = Array.from({ length: 13 }, (_, k) => (i + k / 12) * Math.PI);
    const line = (r: number, up: number, angles = round) => angles.map((a) => onSlide(a, r, up)).join("L");
    const back = [...round].reverse();
    return { front: i % 2 === 0, floor: `M${line(SLIDE.wide, 0)}L${line(SLIDE.inner, 0, back)}Z`, rim: `M${line(SLIDE.wide, SLIDE.lip)}L${line(SLIDE.wide, -1, back)}Z`, edge: `M${line(SLIDE.wide, SLIDE.lip)}` };
  });
  const slideParts = (g: Pen, front: boolean, rims: boolean) => {
    for (const half of halves) if (half.front === front) {
      if (rims) (form(g, half.rim, c(front ? ink.blue : mix(ink.blue, [24, 30, 70], 0.42), 0.95, front ? 0.84 : 0.8), 0.4), draw(g, half.edge, 1, c(ink.cream, 0.98, front ? 0.86 : 0.6)));
      else form(g, half.floor, c(mix(ink.blue, front ? ink.cream : [30, 40, 90], front ? 0.34 : 0.2), 0.9, 0.72), 0.3);
    }
  };
  const pole = (g: Pen) => draw(g, `M${SLIDE.x} ${SLIDE.top - 8}L${SLIDE.x} -1`, 3.4, wood(1, ink.bark));

  // ── What brings and takes it ──
  const dog = (g: Pen, x: number, y: number, s: number, step: number, fast: number, tint: Rgb, wag: number) => at(g, x, y, s, () => {
    const fur = c(tint, 0.94, 0.8);
    const run = Math.sin(step) * 3.8 * fast;
    for (const [bx, k] of [[-5, run], [-4, -run], [4, -run], [5, run]]) draw(g, `M${bx}-5L${(bx + k * 0.5).toFixed(2)}-2.6L${(bx + k).toFixed(2)}-.2`, 1.4, fur);
    draw(g, `M-7-8C-11-11 ${(-9 + wag).toFixed(2)}-14 ${(-6 + wag).toFixed(2)}-12`, 2.3, fur);
    form(g, "M-7.4-8C-6-10.4 2-10.6 5-10.4L7.4-14.6L8.6-12.4L10-14.2L10.6-11.4L14-9.6C13.4-8.2 11-8 9.4-7.6C8.6-5 6.4-4 4-4L-5-4.4C-7-4.8-7.8-6.4-7.4-8Z", fur, 0.5);
    form(g, "M9-8.6L14-9.6C13.4-8.2 11-8 9.4-7.6ZM-3-4.2L4-4C6-4 7.6-5 8.6-6.6C4-5-1-5.4-3-4.2Z", white, 0);
    disc(g, 13.8, -9.6, 0.6, EYE, 0);
    disc(g, 10.6, -10.4, 0.45, EYE, 0);
    draw(g, "M3-10.4L5.4-4.2M-7-7.4L3-7.6", 1, c(ink.red, 0.96, 0.88));
  });
  /** The team on its lane. `fast` from 0, when it stands, to 1. `sacks` is how many are on board. */
  const team = (g: Pen, x: number, t: number, fast: number, sacks: number) => at(g, 0, -1.8, 1, () => {
    const step = t * 2 * TAU;
    pool(g, x - 8, 0, 40, DARK, pick(0.36, 0.5), 2.6);
    for (let i = 0; i < 5; i++) {
      const u = (t * 1.5 + i / 5) % 1;
      if (fast > 0.1) disc(g, x - 30 - u * 18 * fast, -1 - Math.sin(u * Math.PI) * 5 * fast, 0.7 + u * 1.5 * fast, light ? shine(ink.shade, 0.7 * (1 - u)) : `rgba(226,234,250,${0.6 * (1 - u)})`, 0);
    }
    draw(g, `M${x + 24}-5L${x + 112}-7.6`, 0.7, c(ink.red, 0.9, 0.8));
    for (let i = 0; i < 6; i++) {
      const [row, side] = [Math.floor(i / 2), (i + 1) % 2];
      const dx = x + 46 + row * 27 + side * 5;
      pool(g, dx - 1, 1.4 - side * 2.4, 12, DARK, pick(0.32, 0.44), 1.4);
      dog(g, dx, 1.6 - side * 2.4 - Math.abs(Math.sin(step + i * 1.3)) * 1.4 * fast, side ? 0.88 : 0.96, step + i * 1.3, fast, [ink.stone, ink.cloth, ink.wood][row], Math.sin((t / 60) * TAU * (80 + i * 7) + i) * 1.2 * (1 - fast * 0.6));
    }
    draw(g, `M${x - 26} 0L${x + 20} 0q5-.6 5-6`, 1.4, wood(1, ink.bark));
    for (const v of [-18, 10]) draw(g, `M${x + v} 0l0-5`, 1.1, wood(1, ink.bark));
    [[-13, 1], [-1, 1.06], [11, 0.92]].slice(0, sacks).forEach(([v, s]) => sack(g, x + v, -6.6, s));
    plate(g, x - 22, -7, 42, 3, 1, wood(1), 0.5);
    draw(g, `M${x - 21}-6L${x - 25}-13.4l-4 0`, 1.3, wood(1, ink.bark));
    somebody(g, x - 35, -0.6, 19, wool[0], { near: 1.1, far: 0.9, lean: 0.02 * fast, step: 0.12 });
  });
  /** It lives here, and it has a letter too. */
  const bear = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    const [fur, far] = light ? ["rgb(250,247,238)", "rgb(214,220,234)"] : ["rgb(196,204,224)", "rgb(122,134,172)"];
    pool(g, -4, 0, 32, DARK, pick(0.4, 0.5), 2.8);
    // The legs on the far side, the body with its high back, and the long neck in front.
    form(g, "M4-12L5.4-1.6C5.6 0 11.4 0 12-.6L12.6-12ZM-19-12L-20-2C-20 0-13.6 0-13.4-.8L-10-10Z", far, 0.6);
    form(g, "M-24-13C-25-23-19-28.6-11-28.4C-3-28.2 3-25.8 9-26.4C13-27 15-29.6 18.6-30.8C20.4-33.2 24.4-33.4 26.4-31L32.6-28C34.4-27 34.2-24.4 32.2-24L27-22.8C24.4-22 23.6-19.4 22-16.4C20.6-13.4 19.6-11 19.4-8L19.8-1.8C19.8 0 12.4 0 12.2-1L10.6-9.4C4-7.4-2-7.6-7-9.4L-8.4-2C-8.6 0-16.4 0-16.4-1.4L-17-7C-21-8-23.6-10-24-13Z", fur, 0.7);
    form(g, "M-24-13C-23.6-10-21-8-17-7L-16.8-4C-13-12-2-12 10.6-9.4C4-7.4-2-7.6-7-9.4C-12-12-20-12-24-13Z", shine([70, 80, 150], 0.18), 0);
    disc(g, 20.6, -32.2, 1.8, fur, 0.55);
    draw(g, "M-23.6-17q-2.4 .4-2.2 2.6", 1.8, fur);
    disc(g, 25.6, -28.8, 0.75, EYE, 0);
    disc(g, 33.2, -26.6, 1.3, EYE, 0);
    draw(g, "M27.6-24.6q2.4 0 4-1.2", 0.6);
    // The scarf goes all the way round.
    draw(g, "M12.6-28.6C15.4-26 17.4-22 18.4-17.6", 4.4);
    draw(g, "M12.6-28.6C15.4-26 17.4-22 18.4-17.6", 3.4, c(ink.red, 0.95, 0.84));
    draw(g, "M13.8-25.4L9-16.6", 3.2, c(ink.red, 0.95, 0.84));
    draw(g, "M8.2-17.8L11-16.2", 1, c(ink.cream, 0.95, 0.8));
    envelope(g, 32.6, -21.8, 0.9, 0.24, 1);
  });

  // ── The lights in the sky ──
  /** One ray, kept as an image: a bright hem below, green, and violet where it ends. The sky is made of hundreds of them, each only a little different from the next. */
  const ray = document.createElement("canvas");
  Object.assign(ray, { width: 4, height: 96 });
  if (!light) {
    const pen = ray.getContext("2d")!;
    const G = pen.createLinearGradient(0, 0, 0, 96);
    for (const [share, tint, k] of [[0, [132, 96, 232], 0], [0.3, [116, 104, 236], 0.22], [0.56, [72, 190, 196], 0.42], [0.8, [92, 240, 164], 0.8], [0.91, [190, 255, 206], 1], [0.96, [120, 240, 170], 0.4], [1, [80, 220, 150], 0]] as const) G.addColorStop(share, shine(tint, k));
    pen.fillStyle = G;
    pen.fillRect(0, 0, 4, 96);
  }
  const CURTAINS = [{ y: -86, sway: 9, high: 34, strong: 0.72, late: 0 }, { y: -76, sway: 8, high: 26, strong: 0.34, late: 2.6 }] as const;
  const [ROOF_M, ROOF_Y] = inYard(TOWER.x + TOWER.w / 2, -119);
  /** Half the width of the tower's wall and of its roof, and how high its eaves are. */
  const EAVES = { wall: 25, roof: 35, y: inYard(0, -79)[1] };
  const curtain = (k: number, x: number, t: number) => {
    const { y, sway, high, strong, late } = CURTAINS[k];
    const w = (rounds: number) => (t / 60) * TAU * rounds;
    const fold = 0.5 + 0.5 * Math.sin(x * 0.021 + late - w(2));
    const fine = 0.5 + 0.24 * Math.sin(x * 0.15 + late + w(5)) + 0.16 * Math.sin(x * 0.37 - w(4) + late) + 0.1 * Math.sin(x * 0.67 + w(7));
    return { foot: y + Math.sin(x * 0.0135 + late + w(1)) * sway + Math.sin(x * 0.036 + late - w(2)) * 3, high: high * (0.62 + 0.3 * fold + 0.34 * fine), strong: strong * (0.14 + 0.86 * fold ** 1.4) * (0.55 + 0.7 * fine) };
  };
  const aurora = (g: Pen, from: number, t: number) => {
    const step = 2.5;
    for (let k = CURTAINS.length - 1; k >= 0; k--) for (let x = Math.floor(from / step) * step; x < RIGHT; x += step) {
      const { foot, high, strong } = curtain(k, x, t);
      if (strong < 0.01) continue;
      // Every ray is as wide as two steps, so it lies half over the next one and none of them has an edge.
      g.globalAlpha = strong * 0.56;
      const part = (y1: number, y2: number) => y2 > y1 && g.drawImage(ray, 0, (96 * (y1 - foot + high)) / high, 4, (96 * (y2 - y1)) / high, x, y1, step * 2, y2 - y1);
      // Behind the tower they go on: a ray ends where the snow on its roof begins, and is seen again under the eaves.
      const aside = Math.abs(x + step - ROOF_M);
      if (aside > EAVES.roof) part(foot - high, foot);
      else {
        part(foot - high, Math.min(foot, ROOF_Y + 1 + aside * 0.95));
        if (aside > EAVES.wall) part(Math.max(foot - high, EAVES.y), foot);
      }
    }
    g.globalAlpha = 1;
  };
  /** What of them lies on the snow, stronger where they are stronger above it. */
  const greenLight = (g: Pen, x1: number, x2: number, t: number, k: number, ends = Infinity) => {
    const G = g.createLinearGradient(x1, 0, x2, 0);
    for (let i = 0; i <= 12; i++) {
      const x = x1 + ((x2 - x1) * i) / 12;
      const strong = [0, 1].reduce((sum, n) => sum + curtain(n, x, t).strong + curtain(n, x + 12, t).strong, 0);
      // Where the slide and the tower stand on it, there is none.
      G.addColorStop(i / 12, shine([92, 236, 168], Math.min(0.4, strong * k) * smooth((ends - x) / 30)));
    }
    return G;
  };
  const ground = (x: number) => YARD.foot + 0.6 - Math.sin(x * 0.02) * 0.7;
  const SIGNS = [["ROME", -58, 1], ["LIMA", -49, -1], ["OSLO", -40, 1]] as const;
  const signpost = (g: Pen) => at(g, -134, -8, 1, () => {
    pool(g, -4, 0, 13, DARK, pick(0.4, 0.5), 2);
    draw(g, "M0 0L0-66", 4.6);
    draw(g, "M0 0L0-66", 3.6, light ? "#fff" : "rgb(206,214,232)");
    for (let y = -4; y > -62; y -= 8) draw(g, `M-1.8 ${y + 2}L1.8 ${y - 2}`, 3, c(ink.red, 0.96, 0.8));
    disc(g, 0, -68, 3.8, gold, 0.6);
    for (const [words, y, way] of SIGNS) {
      form(g, `M${-way * 3} ${y - 4}L${way * 25} ${y - 4}L${way * 30} ${y}L${way * 25} ${y + 4}L${-way * 3} ${y + 4}Z`, c(mix(ink.wood, ink.cream, 0.5), 1, 0.74), 0.5);
      label(g, words, way * 12, y + 0.2, 5.4, light ? "rgb(84,50,34)" : "rgb(52,28,24)", "800 {} ui-serif, Georgia, serif");
      snowOn(g, `M${-way * 2.4} ${y - 4.4}L${way * 24.6} ${y - 4.4}`, 1.3);
    }
  });
  /** In front of everything a low bank, and somebody on it who watches the sledge go. */
  const bank = (g: Pen) => {
    land(g, 150, RIGHT, (x) => 1 - 7.6 * smooth((x - 150) / 50) - Math.sin(x * 0.09) * 0.8, 4, light ? "rgb(206,220,242)" : "rgb(50,62,110)");
    snowfield(g, 156, RIGHT, (x) => 2.4 - 7.6 * smooth((x - 156) / 50) - Math.sin(x * 0.09) * 0.8, 4, pick(1, 0.4));
    at(g, 199, -5.4, 1, () => {
      const fur = c(pick([206, 196, 200], [70, 78, 122]), 0.96, 1);
      pool(g, -3, 0.4, 11, DARK, pick(0.36, 0.5), 1.8);
      form(g, "M-7 0C-9-6-4-11 0-11L.4-13C-.6-15-1-21-3-23.6C1-22.4 2-18 2-15.2C2.6-18 2.6-21.4 5-24.4C5.4-20 5-17 3.6-14.6C6.4-14 7.6-11.6 6.4-9.8C5-8.4 4-8 4.2-5L5.6 0Z", fur, 0.6);
      disc(g, -7.4, -3, 2.2, light ? "#fff" : "rgb(176,188,220)", 0.4);
      disc(g, 4, -12.2, 0.65, EYE, 0);
      if (!light) draw(g, "M-7.6-4C-8-8-3-10.8 0-11", 0.8, "rgba(255,206,124,.4)");
    });
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([146, 192, 234], [16, 24, 62]), pick([252, 236, 232], [40, 64, 118]));
        stars(g, from, RIGHT, -40);
        if (light) {
          // By day the sun hardly comes over the edge of the world, with a ring of ice round it.
          const [x, y] = [196, -66];
          const G = g.createRadialGradient(x, y, 0, x, y, 46);
          for (const [share, k] of [[0, 1], [0.12, 0.86], [0.16, 0.34], [0.5, 0.1], [0.62, 0.34], [0.7, 0.12], [1, 0]] as const) G.addColorStop(share, shine([255, 246, 214], k));
          box(g, x - 46, y - 46, 92, 92, G);
        }
        // Ice, as far as anybody has gone.
        const q = seeded(17);
        for (let x = -900; x < RIGHT; ) {
          const [w, h] = [40 + q() * 60, 14 + q() * 28];
          if (x + w > from) (form(g, `M${x} -18L${x + w * 0.24} ${-18 - h * 0.8}L${x + w * 0.4} ${-18 - h * 0.6}L${x + w * 0.62} ${-18 - h}L${x + w} -18Z`, light ? "rgb(212,228,246)" : "rgb(46,64,116)", 0), form(g, `M${x + w * 0.62} ${-18 - h}L${x + w} -18L${x + w * 0.56} -18Z`, light ? "rgb(192,212,238)" : "rgb(34,48,94)", 0));
          x += w * 0.8;
        }
        land(g, from, RIGHT, (x) => -21 - Math.sin(x * 0.016) * 3, 0, light ? "rgb(226,236,248)" : "rgb(60,80,132)");
        // Igloos for the night shift, further off.
        for (const [x, s] of [[-222, 0.8], [-420, 0.74], [-640, 0.86]] as const) if (x > from - 30) at(g, x, -14, s, () => {
          pool(g, -8, 0, 40, DARK, pick(0.3, 0.4), 4);
          form(g, "M-24 0C-24-28 24-28 24 0Z", white, 0.6);
          form(g, "M-24 0C-24-28 0-25 6-20C-8-19-14-10-14 0Z", shine([70, 90, 160], light ? 0.14 : 0.24), 0);
          for (const [y, k] of [[-7, 22.6], [-13.6, 18]]) draw(g, `M${-k} ${y}Q0 ${y - 3} ${k} ${y}`, 0.5, shine(ink.shade, light ? 1 : 0.6));
          for (const v of [-15, -5, 5, 15]) draw(g, `M${v} -1l0-6m${v < 0 ? 4 : -4}-1l0-6`, 0.5, shine(ink.shade, light ? 1 : 0.6));
          form(g, "M14 0L14-9C14-15 28-15 28-9L28 0Z", white, 0.6);
          if (!light) (glow(g, 21, -5, 14, ink.lamp, 0.6), pool(g, 24, 1, 22, ink.lamp, 0.6, 3));
          form(g, "M16.6 0L16.6-7.6C16.6-12 25.4-12 25.4-7.6L25.4 0Z", light ? "rgb(150,180,214)" : "rgb(255,204,120)", 0.4);
        });
        for (const [x, h] of [[-66, 32], [-84, 44], [-104, 30], [-292, 40], [-314, 30], [-500, 44], [-524, 34], [-720, 40], [182, 34], [214, 44]] as const) if (x > from) (pool(g, x - 5, -13, h * 0.42, DARK, pick(0.3, 0.4), 2.6), fir(g, seeded(Math.abs(x)), x, -13, h, pick(0.72, 0.4)));
        snowfield(g, from, RIGHT, ground, 3, pick(1, 0.8));
        // Where the sledge has gone every day.
        for (const [y, w] of [[-1.4, 1.1], [1.4, 0.9]] as const) draw(g, `M${from} ${y}L${RIGHT} ${y}`, w, light ? "rgba(170,194,226,.75)" : "rgba(50,64,116,.7)");
        for (let i = 0; i < 26; i++) if (222 - i * 43 > from) draw(g, `M${222 - i * 43} ${-7 + ((i * 3) % 4)}q9-1.6 19 0`, 0.8, light ? "rgba(170,194,226,.7)" : "rgba(60,76,130,.6)");
        at(g, YARD.x, YARD.foot, YARD.size, () => {
          pool(g, 20, 1, 112, DARK, pick(0.42, 0.5), 6);
          pool(g, TOWER.x + 18, 1, 50, DARK, pick(0.42, 0.5), 5);
          hall(g);
          tower(g);
          // What is on has a place to fall: light from the hall and the door lies on the snow before them.
          if (!light) (pool(g, 20, 2, 96, [255, 196, 106], 0.72, 8), pool(g, TOWER.x + 32, 2, 42, [255, 196, 106], 0.62, 6));
          slideParts(g, false, true);
          slideParts(g, false, false);
          slideParts(g, true, false);
          sack(g, 118, 0.6, 0.9);
          sack(g, 180, -0.4, 1.1);
          sack(g, 195, 0.8, 0.96);
          somebody(g, 164, 0.6, 18, elf(3), { near: 0.94, far: 0.7, lean: 0.03 });
        });
        letterBox(g, -52, -8.4, 0.8);
        for (const x of [-350, -560]) if (x > from) letterBox(g, x, -7, 0.9);
        if (!light) for (const x of [-178, -390, -590]) if (x > from - 30) pool(g, x, -8, 34, ink.lamp, 0.6, 5);
        for (const x of [-178, -390, -590]) if (x > from) lampPost(g, x, -8, 34);
        if (from < -230) bear(g, -284, -2.4, 0.94);
        for (const [x, i] of [[-330, 0], [-440, 2], [-546, 3]] as const) if (x > from) somebody(g, x, -6, i === 0 ? -16 : 16, elf(i), { near: 1.1, step: 0.3 });
      },
      moves: (g, t, from) => {
        const wave = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        if (!light) {
          aurora(g, from, t);
          // Their green lies on the roof and on the ground, and goes with them.
          at(g, YARD.x, YARD.foot, YARD.size, () => inside(g, ROOF, () => box(g, -75, -68, 188, 20, greenLight(g, -75, 113, t, 0.13, 62))));
          box(g, from, YARD.foot, RIGHT - from, -YARD.foot, greenLight(g, from, RIGHT, t, 0.09));
        }
        const onYard = (content: () => void) => at(g, YARD.x, YARD.foot, YARD.size, content);
        onYard(() => {
          steam(g, 60, -81, 18, t, 10, 1.1, 0.45);
          // Letters go down the slide without end, always behind its rim, and into the sack.
          const slides = (i: number, front: boolean) => {
            const a = (((t / 60) * 5 + i / 10) % 1) * SLIDE.turns * TAU;
            if (Math.sin(a) >= 0 !== front) return;
            const r = (SLIDE.wide + SLIDE.inner) / 2 + 1;
            envelope(g, SLIDE.x + Math.cos(a) * r, slideY(a) + Math.sin(a) * r * SLIDE.tilt - 2.4, 0.84, -Math.sin(a) * 0.12 + Math.cos(a) * 0.3, i);
          };
          for (let i = 0; i < 10; i++) slides(i, false);
          pole(g);
          for (let i = 0; i < 10; i++) slides(i, true);
          slideParts(g, true, true);
          // From the last turn they drop into it.
          const drop = ((t / 60) * 50) % 1;
          if (drop < 0.5) envelope(g, SLIDE.x - SLIDE.wide - 1 - drop * 4, SLIDE.foot - 2 + drop * drop * 26, 0.84, -drop * 1.6, Math.floor(t / 6) * 2);
          const open = "M-8-14.6C-6-17 6-17 8-14.6C6-12.4-6-12.4-8-14.6Z";
          at(g, SLIDE.x - SLIDE.wide - 3, 0.6, 1.02, () => {
            form(g, "M-9 0C-12-6-10-11-8-14.6C-6-12.4 6-12.4 8-14.6C10-11 12-6 9 0Z", c(mix(ink.wood, ink.cream, 0.5), 0.95, 0.72), 0.6);
            form(g, "M-9 0C-12-6-10-11-8-14.6L-5.4-13.4C-7-9-7-5-5 0Z", shine([60, 44, 90], light ? 0.16 : 0.3), 0);
            draw(g, open, 1.3, c(ink.red, 0.95, 0.86));
          });
          // One of them throws, one of them catches and puts it on the pile.
          const beat = (t / 2) % 1;
          const [thrown, put] = [smooth(beat / 0.3) * smooth((0.62 - beat) / 0.24), smooth((beat - 0.56) / 0.16) * smooth((1 - beat) / 0.2)];
          const [reach, waits] = [0.7 + thrown * 0.66, 1.2 - put * 0.5];
          const [a, b] = [-22, 16];
          const [ax, ay] = handOf(18, 1.36);
          const [bx, by] = handOf(-18, 1.2);
          somebody(g, a, 0, 18, elf(1), { near: reach, far: reach * 0.8 });
          somebody(g, b, 0, -18, elf(2), { near: waits, far: waits * 0.86 });
          const v = (beat - 0.2) / 0.4;
          const kind = Math.floor(t / 2) % 3;
          if (v < 0) envelope(g, a + handOf(18, reach)[0] + 1, handOf(18, reach)[1], 0.9, 0, kind);
          else if (v < 1) envelope(g, a + ax + (b + bx - a - ax) * v, ay + (by - ay) * v - Math.sin(v * Math.PI) * 8, 0.9, v * TAU, kind);
          else envelope(g, b + handOf(-18, waits)[0] - 1, handOf(-18, waits)[1], 0.9, 0, kind);
          for (const [x1, x2] of [[-62, -6], [-6, 50], [50, 106]]) cord(g, [x1, -46], [x2, -46], 4, light ? null : t, { every: 6, tints: CANDLES });
        });
        // The cord comes over from the lamp, and goes past behind the signs.
        const [ex, ey] = inYard(-66, -48);
        cord(g, [-178, -40], [ex, ey], 9, light ? null : t, { tints: CANDLES });
        if (from < -400) (cord(g, [-390, -40], [-178, -40], 7, light ? null : t, { tints: CANDLES }), cord(g, [-590, -40], [-390, -40], 7, light ? null : t, { tints: CANDLES }));
        signpost(g);

        // ── The wind takes one ──
        const u = (t - LOST.at) / LOST.takes;
        const [sx, sy] = inYard(SLIDE.x + SLIDE.wide - 2, SLIDE.top - 5);
        const flies = Math.max(0, Math.min(1, u));
        const goal = Math.max(from + 34, -196);
        // Up in a loop first, then away to the left in long waves.
        const loop = smooth(flies / 0.34);
        const away = smooth((flies - 0.16) / 0.84);
        const letter: readonly [number, number] = [sx + Math.sin(loop * TAU) * 13 + (goal - sx) * away, sy - 13 * (1 - Math.cos(loop * TAU)) * 0.5 - 9 * smooth(flies * 2.4) + Math.sin(away * TAU * 1.5) * 5 * smooth(away * 4)];
        // Only the owl sees it go.
        const [ox, oy] = inYard(TOWER.x + TOWER.w / 2, -97);
        const watches = smooth(u * 9) * smooth((1.12 - u) * 5);
        const blinks = Math.sin((t / 60) * TAU * 13) > 0.97 ? 0.16 : 1;
        for (const v of [-1.5, 1.5]) {
          disc(g, ox + v, oy, 1.45 + watches * 0.25, "#fff", 0.2, (1.45 + watches * 0.25) * blinks);
          if (blinks === 1) disc(g, ox + v + watches * (letter[0] < ox - 8 ? -0.6 : 0.1), oy - watches * 0.3, 0.65, EYE, 0);
        }
        form(g, `M${ox - 0.6} ${oy + 0.9}L${ox + 0.6} ${oy + 0.9}L${ox} ${oy + 2.2}Z`, gold, 0);
        if (u > 0 && u < 1) {
          g.save();
          g.globalAlpha = smooth(u * 14) * smooth((1 - u) * 6);
          for (let i = 1; i < 4; i++) draw(g, `M${letter[0] + 6 + i * 4} ${letter[1] + 2 - i * 1.4}q5-2 10 0`, 0.6, shine(pick([130, 156, 200], [200, 226, 246]), 0.5 / i));
          envelope(g, letter[0], letter[1], 1.2, Math.sin(flies * 17) * 0.5 - loop * TAU, 0);
          g.restore();
        }

        // ── The sledge ──
        // Somebody brings the last sack. Then it leaves to the right, and the next time it is seen it comes in from the left.
        const comes = SLEDGE.back - Math.max(9, (SLEDGE.x - from + SLEDGE.reach) / 34);
        const going = (t - SLEDGE.leaves) / (SLEDGE.gone - SLEDGE.leaves);
        const coming = (t - comes) / (SLEDGE.back - comes);
        const carries = smooth((t - 1) / 5.4) * (1 - smooth((t - SLEDGE.loaded - 0.6) / 5.4));
        const [cx, cy] = [-50 + (SLEDGE.x + 24 + 50) * carries, -9 + 4 * carries];
        const loads = smooth((t - SLEDGE.loaded + 1.4) / 1.2);
        if (carries > 0.02) {
          const back = t > SLEDGE.loaded + 0.4;
          // The sack rides on the shoulder, and goes over the edge of the sledge from there.
          if (t < SLEDGE.loaded) sack(g, cx + 6 + (SLEDGE.x + 11 - cx - 6) * loads, cy - 3.4 + (-8.4 - cy + 3.4) * loads - Math.sin(loads * Math.PI) * 12, 0.66 + loads * 0.26);
          somebody(g, cx, cy, back ? 17 : -17, elf(0), { near: back ? 0.2 : 0.9 + smooth(loads * 3) * 0.7, far: back ? 0.1 : 0.5 + smooth(loads * 3), lean: back ? 0 : 0.035 * (1 - loads), step: carries < 0.98 ? wave(90) * 0.6 : 0.12 });
        }
        if (going < 1) {
          const run = Math.max(0, going);
          team(g, SLEDGE.x + 420 * run ** 1.7, t, smooth(run * 5), t < SLEDGE.loaded ? 2 : 3);
        }
        if (coming > 0) team(g, SLEDGE.x - (SLEDGE.x - from + SLEDGE.reach) * (1 - coming) ** 1.6, t, smooth((1 - coming) * 5), 2);
        bank(g);
        flakes(g, from, RIGHT, t, 4, 40);
      },
    },
  };
};
