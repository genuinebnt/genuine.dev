import { TAU, glow, seeded, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

/** The motorway over the roofs: its underside, how thick it is, and how far apart its pillars stand. */
const ROAD = { y: -98, deep: 9, every: 190, first: 110 };
/** How much smaller the houses are than they are drawn: a grown person is not ten high. */
const SMALL = 0.68;
/** The alley between two of them, and the point it runs to. */
const ALLEY = { left: -64, right: -8, x: -36, y: -12, end: 0.13 };

/** Wiki: the old town, which was there before the city. The motorways went over it, and it sells books by lamplight as it always has. */
export function marketDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, signs, traffic, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const PAPER: Rgb = pick([222, 92, 52], [255, 128, 74]);
  const wood = (k = 1) => c(pick([136, 88, 58], [150, 98, 70]), 0.9 * k, 0.56 * k);
  const plaster = (seed: number) => c(pick([[236, 218, 190], [220, 196, 172], [214, 210, 196], [230, 200, 176]][seed % 4], [[120, 92, 88], [104, 84, 92], [92, 88, 100], [118, 88, 80]][seed % 4]), 0.95, 0.62);
  const tiles = c(pick([84, 98, 116], [72, 92, 118]), 0.95, 0.6);
  const steel = c(ink.steel, 0.95, 0.56);
  const COVERS: readonly Rgb[] = [ink.red, ink.sign, ink.cyan, ink.cloth, ink.green, ink.violet, ink.rust];

  /** A round lantern of paper that hangs from y. */
  const lantern = (g: Pen, x: number, y: number, s: number, tint: Rgb = PAPER, sway = 0, halo = 16) => at(g, x, y, s, () => {
    const isOn = isLit(x * 3 + 1);
    draw(g, "M0 0L0 2.4", 0.5);
    if (!light && isOn) glow(g, 0, 6, halo, tint, 0.55);
    disc(g, 0, 6, 3.7, isOn && !light ? `rgb(${tint.map((v) => Math.round(v + (255 - v) * 0.36))})` : c(tint, 0.95, 0.5), 0.45, 3.5);
    draw(g, "M-1.6 2.7C-2.6 5-2.6 7-1.6 9.3M1.6 2.7C2.6 5 2.6 7 1.6 9.3", 0.3, shine([120, 30, 10], 0.5));
    box(g, -1.4, 2, 2.8, 0.9, c(ink.line, 0.9, 0.2));
    box(g, -1.4, 9.2, 2.8, 0.9, c(ink.line, 0.9, 0.2));
    draw(g, "M0 10L0 13", 0.7, c(tint, 0.95, 0.8));
  }, sway);
  /** Books upright on a board from x, `w` wide. */
  const books = (g: Pen, x: number, y: number, w: number, h: number, seed: number) => {
    const q = seeded(seed);
    for (let u = 0; u < w - 1; ) {
      const wide = h * (0.16 + q() * 0.16);
      const high = h * (0.7 + q() * 0.3);
      box(g, x + u, y - high, wide * 0.92, high, c(COVERS[Math.floor(q() * COVERS.length)], 0.8, 0.66));
      u += wide;
    }
  };
  /** An old house with a roof of tiles that turns up at its ends. `rows` storeys of 17. */
  const house = (g: Pen, x: number, w: number, rows: number, seed: number) => {
    const q = seeded(seed);
    const h = rows * 17;
    box(g, x, -h, w, h, plaster(seed));
    box(g, x + w - 3, -h, 3, h, shine([30, 16, 20], light ? 0.12 : 0.3));
    for (let r = 1; r < rows; r++) {
      const y = -r * 17;
      box(g, x - 1.4, y - 0.8, w + 2.8, 1.8, wood());
      const n = Math.max(2, Math.floor(w / 12));
      for (let i = 0; i < n; i++) {
        const wx = x + (w / n) * (i + 0.5);
        const isOn = q() < 0.6 && isLit(wx + y);
        if (isOn && !light) glow(g, wx, y - 8, 11, ink.lamp, 0.3);
        box(g, wx - 3.6, y - 12.6, 7.2, 9.4, isOn ? (light ? "#ffe0a0" : "#ffcf8c") : c(ink.line, 0.5, 0.12));
        draw(g, `M${wx - 3.6} ${y - 12.6}h7.2v9.4h-7.2zM${wx - 1.2} ${y - 12.6}v9.4M${wx + 1.2} ${y - 12.6}v9.4M${wx - 3.6} ${y - 8}h7.2`, 0.5, wood(0.9));
      }
    }
    const [a, b, y] = [x - 5, x + w + 5, -h];
    form(g, `M${a - 2} ${y - 1.4}C${a + 5} ${y - 0.4} ${a + 7} ${y - 7} ${a + 10} ${y - 10}L${b - 10} ${y - 10}C${b - 7} ${y - 7} ${b - 5} ${y - 0.4} ${b + 2} ${y - 1.4}L${b - 1} ${y + 1.6}L${a + 1} ${y + 1.6}Z`, tiles, 0.55);
    let d = "";
    for (let u = a + 11; u < b - 9; u += 3.4) d += `M${u} ${y - 9.6}L${u + (u < (a + b) / 2 ? -1.6 : 1.6)} ${y + 1}`;
    draw(g, d, 0.4, shine([10, 14, 24], light ? 0.3 : 0.4));
    box(g, a + 9, y - 11.4, b - a - 18, 1.8, wood(0.8));
  };
  /** A stall under an awning, with what it sells in front. */
  const stall = (g: Pen, x: number, w: number, tint: Rgb, goods: (g: Pen, w: number) => void) => at(g, x, 0, 1, () => {
    if (!light) glow(g, w / 2, -12, w * 0.8, ink.lamp, 0.4);
    draw(g, `M1 0L1-20M${w - 1} 0L${w - 1}-20`, 0.9, wood());
    box(g, 0, -8, w, 8, wood());
    box(g, 0, -8.6, w, 1.4, wood(1.1));
    goods(g, w);
    const n = Math.round(w / 5);
    for (let i = 0; i < n; i++) form(g, `M${(w / n) * i - 1}-22L${(w / n) * (i + 1) - 1}-22L${(w / n) * (i + 1)}-17Q${(w / n) * (i + 0.5)}-15.4 ${(w / n) * i}-17Z`, i % 2 ? c(ink.cloth, 0.95, 0.74) : c(tint, 0.9, 0.76), 0.35);
  });
  const far = (g: Pen, from: number) => {
    // The city, which begins right behind the last roof and has no end above.
    afar.sky(g, from, RIGHT, ink.red);
    afar.plane(g, from, RIGHT, { seed: 71, k: 0.24, low: 50, high: 126, wide: [9, 14] });
    afar.giants(g, from, [[-176, 34, 0.34], [150, 38, 0.36], [-330, 40, 0.34], [-520, 34, 0.3], [-700, 44, 0.34], [-840, 30, 0.3]]);
    afar.front(g, { x: -62, w: 54, top: -HIGH - 4, foot: 0, seed: 7 });
    afar.haze(g, from, RIGHT, -84, -20, 0.8, pick([206, 220, 236], [88, 40, 44]));
  };
  /** Houses wall to wall from x1 to x2, each `size` times as large as it is drawn. */
  const row = (g: Pen, x1: number, x2: number, from: number, seed: number, size = SMALL) => {
    const q = seeded(seed);
    const way = x2 < x1 ? -1 : 1;
    for (let x = x1; (x2 - x) * way > 0; ) {
      const [w, rows, own] = [(34 + q() * 24) * size, 3 + Math.floor(q() * 2.6), Math.floor(q() * 900)];
      const left = way < 0 ? x - w : x;
      if (left + w > from - 10) at(g, left, 0, size, () => house(g, 0, w / size, rows, own));
      x += (w + 0.6) * way;
    }
  };
  /** The alley: it goes in between the houses, and gets small there with everything that hangs in it. */
  const alley = (g: Pen) => {
    const { left, right, x, y, end } = ALLEY;
    const into = (px: number, py: number, k: number) => [x + (px - x) * k, y + (py - y) * k] as const;
    const quad = (paint: string | CanvasGradient, ...corners: (readonly [number, number])[]) => {
      g.fillStyle = paint;
      g.beginPath();
      for (const [px, py] of corners) g.lineTo(px, py);
      g.fill();
    };
    const deep = (i: number) => end * (1 / end) ** (i / 6);
    const [ax, ay] = into(left, 0, end);
    const [bx] = into(right, 0, end);
    // At its end is a gate, and light behind it.
    box(g, ax, -30, bx - ax, 30, light ? "rgb(255,236,198)" : "rgb(255,176,104)");
    if (!light) glow(g, x, y, 34, ink.lamp, 0.7);
    const G = g.createLinearGradient(0, ay, 0, 0);
    G.addColorStop(0, light ? "rgb(240,226,204)" : "rgb(196,112,70)");
    G.addColorStop(1, light ? "rgb(206,200,196)" : "rgb(54,38,44)");
    quad(G, into(left, 0, end), into(right, 0, end), [right, 0], [left, 0]);
    for (const side of [left, right]) {
      const S = g.createLinearGradient(into(side, 0, end)[0], 0, side, 0);
      S.addColorStop(0, light ? "rgb(250,226,186)" : "rgb(214,122,74)");
      S.addColorStop(1, plaster(side === left ? 2 : 1));
      quad(S, into(side, -46, end), into(side, -46, 1), [side, 0], into(side, 0, end));
      const inward = side === left ? 1 : -1;
      for (let i = 0; i < 6; i++) for (const [n, floor] of [-7, -18.6, -30.2, -41.8].entries()) {
        const [k1, k2] = [deep(i + 0.2), deep(i + 0.74)];
        const isOn = isLit(i * 5 + n * 3 + side);
        quad(isOn ? (light ? "#ffe0a0" : "#ffd48c") : c(ink.line, 0.5, 0.14), into(side, floor, k1), into(side, floor, k2), into(side, floor + (n ? 5.6 : 7), k2), into(side, floor + (n ? 5.6 : 7), k1));
        if (!n) quad(c(COVERS[(i + (side === left ? 0 : 3)) % 7], 0.9, 0.72), into(side, -9.4, k1), into(side, -9.4, k2), into(side + inward * 5, -7, k2), into(side + inward * 5, -7, k1));
      }
      for (const beam of [-11.8, -23.4, -35]) quad(wood(), into(side, beam, end), into(side, beam, 1), into(side, beam + 1.4, 1), into(side, beam + 1.4, end));
      // The eaves hang over it.
      quad(tiles, into(side - inward * 4, -52, end), into(side - inward * 4, -52, 1), into(side + inward * 5, -45, 1), into(side + inward * 5, -45, end));
    }
    for (const [i, k] of [0.17, 0.24, 0.34, 0.49, 0.7].entries()) {
      const [x1, y1] = into(left + 3, -43, k);
      const [x2] = into(right - 3, -43, k);
      strand(g, x1, y1, x2, y1, 9 * k, i % 2 ? 2 : 3, SMALL * k * 1.2);
      const who = into(left + 14 + ((i * 23) % 30), 0, k);
      somebody(g, who[0], who[1], (i % 2 ? 9.6 : -9.6) * k, { coat: COVERS[(i * 3) % 7], legs: ink.steel, hat: i % 3 ? undefined : "straw" }, { near: 0.4, step: 0.3 });
    }
  };
  /** A rope from one fixed end to the other, with lanterns under it. */
  const strand = (g: Pen, x1: number, y1: number, x2: number, y2: number, sag: number, count: number, s: number) => {
    draw(g, `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}`, Math.max(0.25, 0.6 * s));
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      lantern(g, x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + sag * 4 * u * (1 - u), s, (i + count) % 3 ? PAPER : ink.sign);
    }
  };
  /** What people have made of the feet of its pillars. */
  const feet: ((g: Pen, x: number) => void)[] = [
    (g, x) => {
      // Somebody has lost something, and it could be anywhere.
      box(g, x - 5, -21, 9.6, 15, c(ink.cloth, 0.98, 0.76));
      const word = (says: string, y: number, size: number, tint: string) => pens.label(g, says, x - 0.2, y, size, tint, "800 {} ui-sans-serif, system-ui, sans-serif");
      word("LOST", -18.8, 3.2, "rgb(190,44,36)");
      form(g, `M${x - 1.8} -16.6L${x - 1.8} -11.2L${x - 0.5} -12.4L${x + 0.5} -10.4L${x + 1.4} -10.8L${x + 0.4} -12.8L${x + 2} -13Z`, "rgb(28,34,51)", 0);
      word("pointer", -9.3, 1.9, "rgb(28,34,51)");
      word("last seen: NULL", -7.3, 1.15, "rgb(28,34,51)");
      for (const [dx, dy, tint] of [[-5.4, -29, ink.sign], [0.4, -28, ink.cyan]] as const) (box(g, x + dx, dy, 4.4, 5.6, c(tint, 0.94, 0.62)), box(g, x + dx + 0.7, dy + 1.4, 3, 0.4, shine([20, 24, 40], 0.5)), box(g, x + dx + 0.7, dy + 2.6, 2.2, 0.4, shine([20, 24, 40], 0.5)));
    },
    (g, x) => {
      // Papered with everything that people have to say, one bill over the other.
      for (const [i, [dx, dy]] of [[-5, -17], [-1.6, -18.4], [1.8, -16.6], [-4.4, -11.8], [-0.6, -12.6], [2.2, -11]].entries()) {
        box(g, x + dx, dy, 3.8, 5.2, c([ink.cloth, ink.sign, ink.cloth, ink.red, ink.cloth, ink.cyan][i], 0.94, 0.62));
        for (const v of [1.2, 2.3, 3.4]) box(g, x + dx + 0.6, dy + v, 2.6, 0.4, shine([20, 24, 40], 0.5));
      }
    },
    (g, x) => {
      // Somebody planted a creeper when it was built, and it is half way up. The letterbox was there first.
      const leaf = [c(ink.green, 0.78, 0.5), c(ink.green, 0.6, 0.36)];
      const q = seeded(14);
      draw(g, `M${x - 4} 0C${x - 7} -14 ${x + 4} -22 ${x - 2} -36C${x - 6} -46 ${x + 3} -52 ${x} -62M${x + 3} 0C${x + 7} -10 ${x - 1} -20 ${x + 4} -32`, 0.7, c(ink.rust, 0.7, 0.4));
      for (let i = 0; i < 44; i++) {
        const v = q() ** 1.4;
        disc(g, x + Math.sin(v * 11) * 4 * (1 - v * 0.4) + (q() - 0.5) * 7 * (1 - v * 0.6), -1 - v * 61, 0.9 + q() * 1.1, leaf[i % 2], 0, 0.8 + q() * 0.7);
      }
      for (const [dx, dy] of [[-3, -20], [2, -31], [-1, -44], [3, -9]]) disc(g, x + dx, dy, 0.8, c([240, 130, 170], 0.95, 0.8), 0);
      plate(g, x - 3.4, -14, 7, 8, 0.8, c(ink.red, 0.92, 0.7), 0.45);
      box(g, x - 2.2, -11.6, 4.6, 0.9, c(ink.line, 0.9, 0.12));
      box(g, x - 1.6, -9.4, 3.4, 1.8, c(ink.cloth, 0.95, 0.7));
    },
  ];
  const motorway = (g: Pen, from: number) => {
    const { y, deep, every, first } = ROAD;
    for (let x = first - Math.ceil((first - from) / every) * every; x < RIGHT; x += every) {
      form(g, `M${x - 7} 0L${x - 6} ${y + 16}L${x - 22} ${y + deep}L${x + 22} ${y + deep}L${x + 6} ${y + 16}L${x + 7} 0Z`, c(ink.steel, 0.62, 0.3), 0.5);
      box(g, x + 1.6, y + 14, 4.6, -y - 14, shine([10, 14, 26], light ? 0.1 : 0.3));
      feet[(((x - first) / every) % 3 + 3) % 3](g, x);
    }
    box(g, from, y, RIGHT - from, deep, c(ink.steel, 0.8, 0.36));
    box(g, from, y + deep, RIGHT - from, 1.4, shine([10, 14, 26], light ? 0.3 : 0.6));
    box(g, from, y - 2.4, RIGHT - from, 2.6, c(ink.steel, 0.95, 0.5));
    for (let x = Math.ceil(from / 28) * 28; x < RIGHT; x += 28) lamp(g, x, y + deep + 0.6, 0.9, ink.lamp, light ? 0 : 1, 14);
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      far(g, from);
      // More of it, up the slope behind.
      at(g, 0, -22, 1, () => (row(g, ALLEY.left - 6, -900, from, 5, 0.5), row(g, ALLEY.right + 6, RIGHT, from, 6, 0.5)));
      afar.haze(g, from, RIGHT, -70, -26, 0.9, pick([214, 222, 232], [70, 34, 40]));
      afar.ears(g, 196, -72, 9);
      row(g, ALLEY.left, -900, from, 23);
      row(g, ALLEY.right, RIGHT + 10, from, 12);
      alley(g);
      motorway(g, from);
      // The bookshop has its door open. What it sells may be read, and nothing more.
      signs.along(g, { x: 40, y: -17.4, says: "READ ONLY", size: 5.4, ink: ink.sign, isOn: true });
      at(g, 22, 0, SMALL, () => {
        box(g, 0, -17, 54, 17, light ? "#ffe4ac" : "#ffca80");
        if (!light) glow(g, 27, -8, 44, ink.lamp, 0.5);
        for (const y of [-9.4, -1]) (books(g, 1, y, 21, 7.4, 4 - y), books(g, 33, y, 20, 7.4, 9 - y), box(g, 0, y, 22, 0.8, wood()), box(g, 32, y, 22, 0.8, wood()));
        somebody(g, 28, -0.2, 14, { coat: ink.green, legs: ink.steel, hat: "bun" }, { near: 0.8, step: 0 });
      });
      const small = (x: number, w: number, tint: Rgb, goods: (g: Pen, w: number) => void) => at(g, x, 0, SMALL, () => stall(g, 0, w, tint, goods));
      small(66, 34, ink.red, (pen, w) => (books(pen, 2, -8.6, w - 4, 6.6, 31), books(pen, 3, -1, w - 6, 5.4, 35)));
      small(128, 36, ink.cyan, (pen, w) => {
        for (let i = 0; i < 9; i++) disc(pen, 4 + i * ((w - 8) / 8), -10.4 - (i % 2) * 1.6, 2.3, c([ink.rust, ink.sign, ink.green][i % 3], 0.95, 0.8), 0.35);
      });
      small(176, 38, ink.sign, (pen, w) => {
        for (let i = 0; i < 4; i++) lantern(pen, 6 + i * 8.6, -21, 0.72, [PAPER, ink.sign, ink.cloth, ink.red][i]);
        books(pen, 4, -8.6, w - 8, 4, 8);
      });
      for (const [x, w, tint] of [[-118, 38, ink.violet], [-152, 34, ink.sign], [-218, 40, ink.red], [-306, 36, ink.green], [-420, 40, ink.cyan], [-500, 36, ink.violet], [-590, 40, ink.red], [-690, 36, ink.sign], [-780, 40, ink.green]] as const) if (x > from) small(x, w, tint, (pen, wide) => books(pen, 2, -8.6, wide - 4, 6, x));
      for (const [x, coat, s, hat, near] of [[53, ink.violet, -10, "straw", 1], [96, ink.rust, -10, undefined, 0.9], [100, ink.cyan, 6.4, undefined, 0.2], [140, ink.sign, -10, "cap", 0.8], [188, ink.cloth, 9.6, "straw", 0.6], [157, ink.red, 10, undefined, 0.2], [-96, ink.green, -10, undefined, 0.8], [-130, ink.red, 9.6, "bun", 0.7], [-200, ink.cyan, 10, undefined, 0.3]] as const) if (x > from) somebody(g, x, 0, s, { coat, legs: ink.steel, hat }, { near, step: 0.3 });
      people.traveller(g, 61.4, 0, -10.4, { near: 0.9, far: 0.7 }, [-8, 0]);
      strand(g, ALLEY.right + 4, -37, 104, -42, 5, 4, SMALL);
      strand(g, 116, -42, RIGHT, -40, 5, 4, SMALL);
      for (let x = -86; x > from - 90; x -= 190) (strand(g, x, -42, x - 88, -38, 5, 4, SMALL), strand(g, x - 88, -38, x - 178, -42, 5, 4, SMALL));
      draw(g, `M${from} 0L${RIGHT} 0`, 0.9, c(ink.line, 0.6, 0.4));
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      // Two lanes over each other, and on each everybody keeps the same distance.
      for (let i = 0; i < 12; i++) {
        const way = i % 2 ? 1 : -1;
        const u = (((i + (i % 5) * 0.12) / 12 + turn * (way > 0 ? 2 : 3) * way) % 1 + 1) % 1;
        traffic.car(g, from + u * (RIGHT - from), ROAD.y - (way > 0 ? 2.6 : 8), (way > 0 ? 11 : 9) + (i % 3), way, COVERS[i % 7]);
      }
      // A tram that hangs from the road, because there was no room left for it on the ground.
      const tram = ((turn * 1.5 + 0.7) % 1) * (RIGHT - from + 120) + from - 100;
      g.save();
      g.beginPath();
      let clear = from;
      for (let p = ROAD.first - Math.ceil((ROAD.first - from) / ROAD.every) * ROAD.every; p < RIGHT + ROAD.every; p += ROAD.every) (g.rect(clear, -84, p - 6.6 - clear, 40), g.rect(clear + 9, -89, p - 6.6 - clear - 18, 5.2), (clear = p + 6.6));
      g.clip();
      for (let i = 0; i < 2; i++) {
        const x0 = tram + i * 37;
        for (const dx of [6, 29]) (box(g, x0 + dx - 1, -89, 2, 5, c(ink.line, 0.8, 0.4)), box(g, x0 + dx - 3, -86.4, 6, 1.4, steel));
        if (!light) glow(g, x0 + 18, -78, 26, ink.lamp, 0.3);
        plate(g, x0, -84.4, 35.6, 12.6, 3, c(ink.green, 0.8, 0.56), 0.5);
        box(g, x0 + 0.6, -76.4, 34.4, 2.2, c(ink.cloth, 0.95, 0.72));
        for (let k = 0; k < 5; k++) {
          plate(g, x0 + 2.4 + k * 6.4, -82.4, 5, 4.8, 0.6, light ? "#ffe9b8" : "#ffdca0", 0.3);
          if ((k * 3 + i) % 4) (disc(g, x0 + 4.8 + k * 6.4, -79.8, 1, c([90, 60, 50], 0.9), 0), box(g, x0 + 3.6 + k * 6.4, -79, 2.5, 1.3, c(COVERS[(k + i * 2) % 7], 0.9, 0.8)));
        }
      }
      g.restore();
      // Somebody with a load of books on a bicycle.
      const u = (turn * 1.5 + 0.62) % 1;
      const x = 250 - u * 520;
      const wheel = x * 0.4;
      at(g, x, 0, SMALL, () => {
        for (const dx of [-6, 6]) {
          disc(g, dx, -4, 3.9, "transparent", 0.8);
          draw(g, `M${dx} -4l${Math.cos(wheel) * 3.6} ${Math.sin(wheel) * 3.6}M${dx} -4l${-Math.cos(wheel) * 3.6} ${-Math.sin(wheel) * 3.6}`, 0.35);
        }
        draw(g, "M-6-4L-3-9L3.6-9L6-4M-3-9L0-4L3.6-9M-3-9L-4-11.4L-6-11.4", 0.9, c(ink.red, 0.9, 0.8));
        for (let i = 0; i < 4; i++) box(g, 3.4, -12 - i * 2.2, 7 - (i % 2), 2, c(COVERS[i], 0.85, 0.7));
        somebody(g, 1.6, -2.4, -14, { coat: ink.sign, legs: ink.steel, hat: "straw" }, { near: 0.9, lean: 0.06, step: Math.sin(wheel) * 0.4 });
      });
      // Somebody lets a lantern go, and it is seen all over the city.
      const paper = afar.adrift(turn, 0.08, [170, -14], [179, -114]);
      somebody(g, 167, 0, 9.6, { coat: ink.violet, legs: ink.steel, hat: "bun" }, { near: 2.4, far: 2.2 });
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 1);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards of Wiki: the market's own things ──
  const cart = (g: Pen, x: number, on: number) => at(g, x, 0, 1, () => {
    if (!light) glow(g, 0, -24, 30, ink.lamp, 0.24);
    for (const dx of [-12, 12]) (disc(g, dx, -4.4, 4.4, wood(1.1), 0.6), disc(g, dx, -4.4, 1.2, c(ink.sign, 0.9), 0.3));
    box(g, -20, -16, 40, 9, wood());
    draw(g, "M-20-16L20-16L20-7L-20-7ZM-19-16L-19-37M19-16L19-37", 0.7);
    books(g, -18, -16.4, 24, 11, 71);
    // One of them is open, for whoever stops to look.
    form(g, "M8-17Q11-20 13.4-17.4Q16-20 19-17L19-23Q16-26 13.4-23.4Q11-26 8-23Z", c(ink.cloth, 0.97, 0.88), 0.5);
    draw(g, "M13.4-17.4L13.4-23.4", 0.5);
    for (let i = 0; i < 6; i++) form(g, `M${-22 + i * 7.4}-41L${-14.6 + i * 7.4}-41L${-14.6 + i * 7.4}-36Q${-18.3 + i * 7.4}-33.6 ${-22 + i * 7.4}-36Z`, i % 2 ? c(ink.cloth, 0.96, 0.8) : c(ink.red, 0.9, 0.78), 0.45);
    lantern(g, 11, -36.6, 0.9, PAPER, on * 0.3);
  });
  const tea = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Two who have been at this game since before the motorway came.
    somebody(g, -14, 0, 30, { coat: ink.green, legs: ink.steel, hair: [196, 196, 200] }, { sits: true, near: 0.8 + on * 0.24 });
    somebody(g, 14, 0, -30, { coat: ink.rust, legs: ink.steel, hair: [206, 206, 210], hat: "cap" }, { sits: true, near: 0.7 });
    for (const dx of [-14, 14]) plate(g, dx - 4.6, -5, 9.2, 5, 0.8, wood(), 0.5);
    draw(g, "M0 0L0-12M-4 0L4 0", 1.5, wood());
    plate(g, -8, -13.6, 16, 2, 0.6, wood(1.1), 0.5);
    for (const [dx, tint] of [[-4.6, ink.line], [-1.4, ink.cloth], [2.4, ink.line]] as const) disc(g, dx, -14.4, 1.2, c(tint, 0.95, tint === ink.line ? 0.2 : 0.9), 0.35, 0.8);
    form(g, "M4-14C3.6-17 7.6-17 7.4-14Z", c(ink.cyan, 0.85, 0.7), 0.4);
    const u = (since * 0.5) % 1;
    draw(g, `M5.6-18Q${6.6 + Math.sin(since * 3)}-20.4 5.6-22.6`, 0.7, `rgba(${light ? "120,130,150" : "230,236,246"},${on * (1 - u) * 0.8})`);
  });
  const stand = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M-20 0L-20-40L20-40L20 0M-24-40L24-40", 1.6, wood(1.1));
    const sway = Math.sin(since * 4) * on * 0.16;
    lantern(g, -12, -39, 1.7, PAPER, sway);
    lantern(g, 1.4, -39, 1.4, ink.sign, sway * 1.2);
    lantern(g, 13, -39, 1.7, ink.red, sway * 0.9);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // An abacus: the oldest calculator of the street, and never out of order.
      plate(g, -23, -7, 46, 7, 1, wood(), 0.45);
      box(g, -21.4, -5.8, 42.8, 4.6, c(ink.cloth, 0.95, 0.7));
      for (const [row, beads] of [[-4.8, [-19, -16.6, -8, -5.6, 3, 12, 14.4, 16.8]], [-2.2, [-19, -10, -7.6, -5.2, 4, 6.4, 8.8, 18]]] as const) {
        draw(g, `M-21.4 ${row}L21.4 ${row}`, 0.4);
        for (const [i, x] of beads.entries()) disc(g, x, row, 1.2, c(i % 3 ? ink.red : ink.line, 0.9, i % 3 ? 0.8 : 0.24), 0);
      }
    },
    (g) => {
      // An umbrella of oiled paper, open, and drying.
      form(g, "M-17 0C-16-8.4 10-9.4 15 0C10-1.6 5-1.6-1-.6C-7-1.6-12-1.6-17 0Z", c(PAPER, 0.9, 0.78), 0.5);
      draw(g, "M-1-6.8L-1-.6M-1-6.8C-6-5-10-3-12-1M-1-6.8C4-5 8-3 10-1", 0.4);
      draw(g, "M15 0L23-1.4", 1.2, wood());
    },
    (g) => {
      for (const [i, x] of [-16, -8, 0, 8, 16].entries()) disc(g, x, -2.6, 2.9, c([ink.rust, ink.sign, ink.rust, ink.green, ink.rust][i], 0.95, 0.8), 0.4, 2.6);
      for (const x of [-16, 0, 16]) draw(g, `M${x}-5L${x + 1}-6.6`, 0.8, c(ink.green, 0.9, 0.7));
    },
  ];
  /** A crane, folded from a page that somebody had finished with. */
  const crane = (g: Pen, turn: number) => {
    const page = c([255, 252, 242], 0.98, 0.86);
    const flap = Math.sin(turn * TAU * 24) * 2;
    form(g, `M-1-1L-9 ${(-7 - flap).toFixed(1)}L3-2Z`, c(ink.steel, 0.3, 0.6), 0.45);
    form(g, "M-4 1L-11-2.6L-3-1.6L4-1L10-6.4L8.4-3.6L4.6 2.4L0 4.6Z", page, 0.5);
    form(g, `M-1-1L4 ${(-10 - flap).toFixed(1)}L5-.4L1 2Z`, page, 0.5);
    draw(g, "M-2 .2L3 .8M-1.4 1.6L2.4 2.2", 0.4, shine(pick([40, 44, 66], [30, 34, 56]), 0.6));
    form(g, "M10-6.4L8.4-3.6L12-4.2Z", c(ink.red, 0.92, 0.8), 0.35);
  };
  const parasol = (g: Pen) => {
    draw(g, "M0-6L0 8", 1, wood());
    form(g, "M-10-1C-7-8.4 7-8.4 10-1C7-2.4 5-2.4 3.4-1.2C1.4-2.4-1.4-2.4-3.4-1.2C-5-2.4-7-2.4-10-1Z", c(PAPER, 0.92, 0.8), 0.5);
    draw(g, "M0-6.8L-3.4-1.2M0-6.8L3.4-1.2M0-6.8L-7-2M0-6.8L7-2", 0.35);
    for (const [x, y] of [[-4.6, -3.4], [0.2, -4], [4.8, -3.2]]) disc(g, x, y, 0.9, c(ink.cloth, 0.98, 0.9), 0);
    disc(g, 0, -7, 0.9, c(ink.sign, 0.95, 0.84), 0.3);
  };
  return {
    beside,
    onPage: {
      things: [cart, tea, stand],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // Two baskets of dumplings, still steaming.
          for (const y of [-5, -10]) {
            plate(g, -8, y, 16, 4.8, 1, c(ink.sand, 0.95, 0.76), 0.5);
            draw(g, `M-7.6 ${y + 1.5}L7.6 ${y + 1.5}M-7.6 ${y + 3.3}L7.6 ${y + 3.3}`, 0.35);
          }
          for (const x of [-4.4, 0, 4.4]) disc(g, x, -10.6, 2.4, c(ink.cloth, 0.98, 0.9), 0.4, 1.8);
          draw(g, "M-2.6-13q1.6-1.4 0-3M2-13q1.6-1.4 0-3", 0.7, light ? "rgba(120,130,150,.6)" : "rgba(220,226,240,.5)");
        } else for (const [n, [dx, w]] of [[-8, 16], [-6.6, 14], [-7.4, 15], [-5, 11]].entries()) plate(g, dx, -3.4 * (n + 1), w, 3.2, 0.5, c(COVERS[(n * 2) % 7], 0.86, 0.72), 0.45);
      }),
      // A lantern on its way up. On its way down a page that somebody folded, or a parasol for one very small person.
      drifts: (i, size) => i % 3 === 0 ? {
        half: 11,
        sway: 8,
        rises: true,
        draw: (g, turn) => lantern(g, 0, -6, 1.05 + size * 0.2, i % 2 ? PAPER : ink.sign, Math.sin(turn * TAU * 4 + i) * 0.12, 8.4),
      } : {
        half: 12,
        sway: 9,
        draw: (g, turn) => at(g, 0, 0, 0.9 + size * 0.24, () => (i % 3 === 1 ? crane : parasol)(g, turn), Math.sin(turn * TAU * 4 + i) * 0.16),
      },
    },
  };
}
