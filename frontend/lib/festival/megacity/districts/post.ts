import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import { mix } from "../../paint";
import type { Town } from "../town";
import type { District } from "./district";

/** The roof the letters leave from. */
const ROOF = { left: 62, y: -30 };

/** Follow: the post on the highest roof, over the smog. Everything new goes out from here, one letter for each who asked for it. */
export function postDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, signs, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.94, 0.5);
  const paper = c([255, 253, 246], 0.98, 0.86);
  const post = c(ink.red, 0.9, 0.72);
  const brass = c([206, 160, 74], 0.92, 0.74);

  /** A letter: `s` times 12 wide. */
  const letter = (g: Pen, s = 1) => at(g, 0, 0, s, () => {
    plate(g, -6, -4, 12, 8, 0.8, paper, 0.5);
    draw(g, "M-5.6-3.6L0 .8L5.6-3.6", 0.6);
    disc(g, 0, 0.4, 1.3, post, 0);
  });
  /** The machine that carries it, with four turning wings. */
  const carrier = (g: Pen, s: number, spin: number, tint = ink.red) => at(g, 0, 0, s, () => {
    draw(g, "M-9-7L9-7", 1.2);
    for (const side of [-1, 1]) {
      box(g, side * 9 - 0.6, -9.4, 1.2, 3, steel);
      const half = 5.6 * Math.abs(Math.cos(spin));
      draw(g, `M${(side * 9 - half).toFixed(1)}-9.6L${(side * 9 + half).toFixed(1)}-9.6`, 0.9, c(ink.line, 0.5, 0.6));
    }
    plate(g, -4.4, -9, 8.8, 4.4, 1.8, c(tint, 0.9, 0.74), 0.5);
    lamp(g, 3, -6.8, 0.8, ink.sign, 1, 5);
    draw(g, "M-3-4.6L-4-1M3-4.6L4-1", 0.5);
    at(g, 0, 2.6, 1, () => letter(g, 0.9));
  });
  /** One bank of the cloud that lies over the city. Each of its heaps has the light on its head, and its foot is in shade. */
  const bank = (g: Pen, from: number, y: number, k: number, heap: number, seed: number) => {
    const q = seeded(seed);
    const heaps: (readonly [x: number, y: number, r: number])[] = [];
    for (let x = -940; x < RIGHT + 40; x += heap * (0.55 + q() * 0.75)) {
      const r = heap * (0.6 + q() * 0.7);
      const up = q();
      if (x > from - 40) heaps.push([x, y + r * (0.3 + up * 0.5), r]);
    }
    const [head, foot] = [mix(pick([222, 230, 242], [58, 44, 74]), pick([255, 255, 255], [128, 112, 156]), k), mix(pick([206, 218, 234], [30, 20, 40]), pick([180, 198, 222], [70, 44, 74]), k)];
    const G = g.createLinearGradient(0, y - heap * 0.6, 0, y + heap * 2.4);
    G.addColorStop(0, `rgb(${head})`);
    G.addColorStop(1, `rgb(${foot})`);
    g.fillStyle = G;
    g.beginPath();
    for (const [x, at0, r] of heaps) (g.moveTo(x + r, at0), g.arc(x, at0, r, 0, TAU));
    g.rect(from - 4, y + heap * 0.7, RIGHT - from + 8, 80);
    g.fill();
    for (const [x, at0, r] of heaps) {
      const L = g.createRadialGradient(x + r * 0.2, at0 - r * 0.5, 0, x, at0, r);
      const rim = mix(head, pick([255, 255, 255], [214, 190, 214]), pick(1, 0.4));
      L.addColorStop(0, shine(rim, pick(0.9, 0.5)));
      L.addColorStop(1, shine(rim, 0));
      g.fillStyle = L;
      g.fillRect(x - r, at0 - r, r * 2, r * 2);
    }
  };
  /** Where the cloud is thin, the streets burn a long way below. */
  const HOLE = { x: -14, y: -14, w: 74, h: 13 };
  const hole = (g: Pen) => {
    const { x, y, w, h } = HOLE;
    at(g, x, y, 1, () => {
      g.scale(1, h / w);
      const G = g.createRadialGradient(0, 0, 0, 0, 0, w);
      const deep: Rgb = pick([124, 152, 190], [44, 20, 26]);
      for (const [v, k] of [[0, 0.9], [0.55, 0.7], [1, 0]]) G.addColorStop(v, shine(deep, k));
      g.fillStyle = G;
      g.fillRect(-w, -w, w * 2, w * 2);
      if (!light) glow(g, 0, 0, w * 1.1, ink.glare, 0.55);
    });
    // Streets that run together far below, each light no larger than a crumb.
    for (let v = -1; v < 1; v += 0.13) for (let i = -16; i <= 16; i++) for (const [du, dv] of [[0, 0], [0.34, 0], [0.67, 0], [0, 0.065]]) {
      const [u, deep] = [(i + du) * (5 + v * 2.4), v + dv];
      const near = 1 - Math.hypot(u / w, deep);
      if (near > 0.06) box(g, x + u, y + deep * h, 0.8 + deep * 0.2, 0.6 + deep * 0.2, shine(light ? [255, 255, 255] : (i * 7) % 9 ? [255, 190, 116] : ink.cyan, Math.min(1, near * 1.9)));
    }
  };
  /** Two that go on up out of the picture, with a ribbon of light round them at every hundredth metre. */
  const GIANTS = [[-122, 34, 0.62, "cyan"], [34, 20, 0.44, "red"], [-404, 40, 0.6, "sign"], [-640, 26, 0.5, "cyan"]] as const;
  const giants = (g: Pen, from: number) => {
    for (const [x, w, k, tint] of GIANTS) if (x + w > from) {
      afar.tower(g, x, w, -HIGH - 24, 6, k, w * 13, pick(ink.steel, [104, 100, 146]));
      for (const y of [-112, -84, -56]) {
        if (!light) glow(g, x + w / 2, y, w * 0.9, ink[tint], 0.3);
        box(g, x - 0.8, y, w + 1.6, 2.2, light ? shine(ink[tint], 0.75) : shine(mix(ink[tint], [255, 255, 255], 0.3), 0.95));
      }
    }
  };
  /** What the ribbons of light do to the cloud they stand in. */
  const washes = (g: Pen, from: number) => {
    for (const [x, w, , tint] of GIANTS) if (x + w > from) at(g, x + w / 2, -31, 1, () => {
      g.scale(1, 0.34);
      glow(g, 0, 0, w * 1.5 + 14, ink[tint], pick(0.24, 0.5));
    });
  };
  /** The way across, for whoever is afraid of flying. */
  const LINE = { x1: -88, y1: -63, x2: 34, y2: -67, sag: 11 };
  const onLine = (u: number) => [LINE.x1 + (LINE.x2 - LINE.x1) * u, LINE.y1 + (LINE.y2 - LINE.y1) * u + 4 * LINE.sag * u * (1 - u)] as const;
  /** The cat is down there somewhere. Only its tail comes up as far as the clean air. */
  const tail = (g: Pen, sway: number) => {
    const d = `M112 -38C104 -47 119 -55 ${113 + sway * 0.6} -67C${109 + sway} -76 ${99 + sway * 1.6} -76 ${100 + sway * 1.8} -68.6`;
    const through = (tint: Rgb, alpha: number) => {
      const G = g.createLinearGradient(0, -40, 0, -56);
      for (const [v, k] of [[0, 0], [0.4, 0.4], [1, 1]]) G.addColorStop(v, shine(tint, alpha * k));
      return G;
    };
    if (!light) glow(g, 110, -62, 26, ink.cyan, 0.3);
    draw(g, d, 6.6, through(ink.cyan, 0.5));
    draw(g, d, 4, through(ink.cyan, light ? 0.3 : 0.4));
    draw(g, d, 1.3, through(light ? [255, 255, 255] : [206, 250, 255], 0.75));
  };
  const clouds = (g: Pen, from: number) => {
    if (!light) {
      const q = seeded(5);
      for (let i = 0; i < (RIGHT - from) / 7; i++) box(g, from + q() * (RIGHT - from), -HIGH + q() * 60, 0.9, 0.9, `rgba(226,234,255,${0.2 + q() * 0.6})`);
    }
    afar.sky(g, from, RIGHT, [150, 96, 122], -30);
    afar.thread(g, 122, -40, 0.7, 0.7);
    // The city sticks out of its own smog, and only the tallest reach the clean air.
    afar.plane(g, from, RIGHT, { seed: 41, k: 0.26, low: 4, high: 40, wide: [6, 11], foot: -44 }, pick(ink.steel, [92, 88, 130]));
    afar.tower(g, 85, 15, -72, -40, 0.3, 3, pick(ink.steel, [92, 88, 130]));
    bank(g, from, -57, 0.1, 9, 11);
    afar.plane(g, from, RIGHT, { seed: 47, k: 0.42, low: 0, high: 56, wide: [9, 13], foot: -30 }, pick(ink.steel, [98, 94, 138]));
    bank(g, from, -43, 0.4, 13, 12);
    giants(g, from);
    const [mx, my] = onLine(0.5);
    draw(g, `M${LINE.x1} ${LINE.y1}Q${mx} ${my + LINE.sag} ${LINE.x2} ${LINE.y2}`, 0.6, c(ink.line, 0.66, 0.6));
    bank(g, from, -26, 0.7, 17, 14);
    washes(g, from);
    hole(g);
    bank(g, from, -5, 1, 13, 19);
  };
  const dish = (g: Pen, x: number, y: number, s: number, turn: number) => at(g, x, y, s, () => {
    form(g, "M-6 0L-2-11L2-11L6 0Z", steel, 0.5);
    at(g, 0, -13, 1, () => {
      form(g, "M-15-4C-14 8 14 8 15-4C8 0-8 0-15-4Z", c(ink.cloth, 0.97, 0.7), 0.6);
      draw(g, "M-8-.6L0-13L8-.6M0 2L0-13", 0.6);
      lamp(g, 0, -13.4, 1.3, ink.red, 1, 8);
    }, turn);
  });
  /** A mast that talks to the next one in light. */
  const link = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    draw(g, "M-5 0L-1.4-30L1.4-30L5 0M-4.2-7L4.2-7M-3.2-15L3.2-15M-2.2-23L2.2-23M-4.2-7L3.2-15L-2.2-23M4.2-7L-3.2-15L2.2-23", 0.8, steel);
    const ray = g.createLinearGradient(8, 0, 120, 0);
    ray.addColorStop(0, shine(ink.red, pick(0.7, 0.95)));
    ray.addColorStop(1, shine(ink.red, 0));
    draw(g, "M8-26.6L120-31", 0.8, ray);
    plate(g, -4, -29.4, 11, 5.6, 1.6, c(ink.cloth, 0.97, 0.72), 0.5);
    lamp(g, 7.6, -26.6, 1.3, ink.red, 1, 9);
    plate(g, -3, -36, 7, 5, 1.4, c(ink.cloth, 0.97, 0.72), 0.45);
    disc(g, 0.6, -33.5, 1.4, c(ink.cyan, 0.7, 0.5), 0.3);
    lamp(g, 0, -38.4, 0.9, ink.sign, 1, 7);
  });
  const roof = (g: Pen) => {
    const { left, y } = ROOF;
    // The tower goes down into the clouds, storey under storey.
    const G = g.createLinearGradient(left, 0, RIGHT, 0);
    G.addColorStop(0, c(ink.steel, 0.86, 0.36));
    G.addColorStop(1, c(ink.steel, 0.7, 0.24));
    form(g, `M${left + 6} ${y}L${RIGHT + 8} ${y}L${RIGHT + 8} 4L${left + 14} 4Z`, G, 0.6);
    for (let v = y + 5; v < 2; v += 3.8) for (let x = left + 13; x < RIGHT; x += 3.6) box(g, x, v, 2.1, 1.9, isLit(x * 3 + v) ? (light ? "#ffe2a4" : shine(ink.lamp, 0.9)) : shine(ink.line, 0.3));
    plate(g, left - 2, y - 3, RIGHT - left + 12, 4.4, 1, c(ink.cloth, 0.95, 0.6), 0.6);
    for (let x = left; x < RIGHT; x += 7) box(g, x, y - 0.4, 3.6, 1.4, c(ink.sign, 0.92, 0.76));
    // The sorting hall, with its door to the sky.
    form(g, `M136 ${y - 3}L136 ${y - 36}C136 ${y - 44} 144 ${y - 48} 154 ${y - 48}L${RIGHT + 8} ${y - 48}L${RIGHT + 8} ${y - 3}Z`, c(ink.red, 0.8, 0.5), 0.7);
    if (!light) glow(g, 152, y - 16, 40, ink.lamp, 0.4);
    plate(g, 141, y - 31, 25, 28, 1.4, light ? "#fff0cc" : "#ffd48c", 0.6);
    for (const v of [9, 16, 23]) (box(g, 142, y - 3 - v, 23, 0.8, c(ink.rust, 0.8, 0.6)), Array.from({ length: 6 }, (_, i) => box(g, 143 + i * 3.8, y - 6.6 - v, 2.6, 3.4, c([ink.cloth, ink.sign, ink.cyan, ink.cloth, ink.red, ink.cloth][(i + v) % 6], 0.95, 0.8))));
    // The counter, for whoever brings theirs along.
    somebody(g, 160.6, y - 3, -9.6, { coat: ink.red, legs: ink.steel, hat: "cap", stripe: ink.sign }, { near: 0.9, far: 0.7 });
    plate(g, 151.6, y - 8, 14, 5, 0.6, c(ink.rust, 0.86, 0.6), 0.4);
    plate(g, 150.6, y - 9, 15.4, 1.2, 0.4, brass, 0.3);
    people.traveller(g, 146.4, y - 3, 10.4, { near: 1.02, far: 0.2 }, [-8.4, 0]);
    at(g, 151.6, y - 10.6, 1, () => (plate(g, -1.7, -1.1, 3.4, 2.3, 0.2, paper, 0.3), box(g, 0.5, -0.8, 0.8, 0.8, post)), -0.2);
    signs.along(g, { x: 187, y: y - 38, says: "SMTP", size: 9.4, ink: ink.sign, isOn: true });
    for (const x of [172, 185, 198, 211]) plate(g, x, y - 25, 9, 9, 0.8, isLit(x) ? (light ? "#ffe2a4" : shine(ink.lamp, 0.9)) : c(ink.line, 0.6, 0.16), 0.5);
    dish(g, 178, y - 47, 1, -0.6);
    draw(g, `M206 ${y - 48}L206 ${y - 82}M200 ${y - 70}L212 ${y - 70}M202 ${y - 76}L210 ${y - 76}`, 0.9);
    lamp(g, 206, y - 82, 1.2, ink.red, 1, 10);
    // Sacks tied at the neck with a letter that looks out, and those who send it all on its way.
    for (const [x, s, tint] of [[129, 1, ink.sand], [121.4, 0.84, ink.cloth]] as const) at(g, x, y - 3, s, () => {
      form(g, "M-5 0C-7-5-4-8.4-1.4-9.4L-2.6-12L2.6-12L1.4-9.4C4-8.4 7-5 5 0Z", c(tint, 0.92, 0.7), 0.5);
      draw(g, "M-1.7-9.6L1.7-9.6", 1, post);
      at(g, 0.4, -4.4, 0.42, () => letter(g), -0.12);
      at(g, 1.6, -12.4, 0.4, () => letter(g), 0.5);
    });
    somebody(g, 112, y - 3, 10, { coat: ink.red, legs: ink.steel, hat: "cap", stripe: ink.sign }, { near: 1, far: 0.9, lean: 0.04 });
    somebody(g, 87, y - 3, -10, { coat: ink.cyan, legs: ink.steel, hat: "visor" }, { near: 1.9 });
    for (const x of [74, 104]) (disc(g, x, y - 3.4, 9, c(ink.steel, 0.8, 0.4), 0.5, 1.4), lamp(g, x - 7, y - 4, 0.8, ink.green, 1, 5), lamp(g, x + 7, y - 4, 0.8, ink.green, 1, 5));
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      clouds(g, from);
      for (const [x, y, s] of [[-300, -20, 0.9], [-560, -16, 1.1], [-800, -22, 0.8]] as const) if (x > from) {
        form(g, `M${x - 34} ${y}L${x + 34} ${y}L${x + 30} 4L${x - 30} 4Z`, c(ink.steel, 0.66, 0.3), 0.5);
        plate(g, x - 37, y - 2, 74, 3.4, 1, c(ink.cloth, 0.9, 0.5), 0.5);
        link(g, x - 14, y - 2, s);
        dish(g, x + 16, y - 2, s * 0.7, 0.4);
      }
      roof(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      tail(g, Math.sin(turn * TAU * 10) * 2.6);
      // The cabin takes its time, and waits at both ends.
      const way = Math.sin(turn * TAU);
      const [cx, cy] = onLine(0.5 + 0.38 * way * (1.5 - 0.5 * way * way));
      at(g, cx, cy, 1, () => {
        if (!light) glow(g, 0, 5, 12, ink.lamp, 0.4);
        draw(g, "M-1.6 0L1.6 0M0 0L0 3", 0.7);
        plate(g, -5.4, 2.8, 10.8, 6.6, 1.6, post, 0.45);
        for (const dx of [-4.2, -1.4, 1.4]) box(g, dx, 4, 2.2, 2.6, light ? "rgb(255,240,206)" : "#ffdca0");
      });
      // One after the other they leave, and get small on their way over the clouds.
      const reach = Math.min(-250, from + 10);
      for (let i = 0; i < 9; i++) {
        const u = (turn * 1.5 + i / 9) % 1;
        const rise = smooth(u * 8);
        // They fly in one line, each as far from the next as the next is, only that far away everything is closer together.
        const v = 1 - 1 / (1 + Math.max(0, (u - 0.08) / 0.92) * 2.4);
        const way = v / (1 - 1 / 3.4);
        const x = 74 + (reach - 74) * way;
        const y = ROOF.y - 9 - rise * 22 - way * 38;
        const s = (1 - way * 0.68) * 0.9;
        g.globalAlpha = smooth((1 - u) * 9);
        at(g, x, y, 1, () => carrier(g, s, t * 31 + i, [ink.red, ink.cyan, ink.sign][i % 3]));
      }
      const paper = afar.adrift(turn, 0.66, [-170, -40], [150, -112]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards ──
  const carrierHome = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // It has somebody's letter, and lets go of it over their box.
    draw(g, "M12 0L12-15", 2, c(ink.rust, 0.86, 0.6));
    form(g, "M3-15L3-22C3-26 6-27 9-27L19-27C21-27 23-25 23-22L23-15Z", post, 0.6);
    box(g, 6, -21.4, 9, 1.4, c(ink.line, 0.92, 0.14));
    const up = smooth(Math.min(1, since * 2)) * on;
    draw(g, `M21-20L21-${26 + up * 6}L${25 - (1 - up) * 3}-${26 + up * 6}`, 1.4, c(ink.sign, 0.94, 0.8));
    at(g, -12 + on * 8, -25 - Math.sin(since * 3) * on * 1.4 - on * 5, 1, () => carrier(g, 1.14, since * 30 * on, ink.cyan));
  });
  const sorter = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    form(g, "M6 0C2-6 4-17 9-18L19-18C24-17 26-6 22 0Z", c(ink.sand, 0.9, 0.62), 0.6);
    for (const [dx, turn] of [[9, -0.3], [15, 0.2], [20, 0.5]]) at(g, dx, -19, 1, () => letter(g, 0.62), turn);
    somebody(g, -10, 0, 31, { coat: ink.red, legs: ink.steel, hat: "cap", stripe: ink.sign }, { near: 1 + on * 0.5, far: 0.8 });
    const u = (since * 0.9) % 1;
    at(g, on > 0.02 ? 2 + u * 11 : 1.4, on > 0.02 ? -22 - Math.sin(u * Math.PI) * 9 : -20, 1, () => letter(g, 0.84), on * u * 2);
  });
  const mast = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M-8 0L0-32L8 0M-6-8L6-8M-4-16L4-16M-6-8L4-16M6-8L-4-16M-2.4-23L2.4-23", 1, steel);
    lamp(g, 0, -33.4, 2.1, ink.red, 1, 12);
    for (let i = 0; i < 3; i++) {
      const u = on > 0.02 ? (since * 0.8 + i / 3) % 1 : 0.3 + i * 0.24;
      const r = 5 + u * 13;
      const k = shine(ink.cyan, (on > 0.02 ? 1 - u : 0.75 - i * 0.22) * 0.95);
      for (const side of [0, Math.PI]) {
        g.strokeStyle = k;
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(0, -33.4, r, side - 0.5, side + 0.5);
        g.stroke();
      }
    }
    dish(g, 15, 0, 0.62, 0.6);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      for (const [x, turn] of [[-18, -0.12], [-3, 0.1], [14, -0.06]]) at(g, x, -3.2, 1, () => letter(g, 0.78), turn);
    },
    (g) => {
      // A roll of stamps that has come undone.
      disc(g, -20, -3.4, 3.4, c(ink.cloth, 0.95, 0.7), 0.5);
      disc(g, -20, -3.4, 1.2, c(ink.line, 0.7, 0.3), 0.3);
      for (let i = 0; i < 6; i++) plate(g, -17 + i * 6.4, -4.6, 5.6, 4.6, 0.3, c([ink.red, ink.sign, ink.cyan][i % 3], 0.88, 0.74), 0.35);
    },
    (g) => {
      for (const x of [-13, 4]) form(g, `M${x - 7} 0C${x - 8}-4 ${x - 5}-6.4 ${x}-6.4C${x + 5}-6.4 ${x + 8}-4 ${x + 7} 0Z`, c(ink.sand, 0.9, 0.62), 0.5);
      draw(g, "M-15-6.4L-11-6.4M2-6.4L6-6.4", 1.6, post);
      at(g, 18, -2.6, 1, () => letter(g, 0.62), 0.12);
    },
  ];
  const sent: ((g: Pen, turn: number) => void)[] = [
    (g, turn) => at(g, 0, 0, 1, () => {
      // 250 is what a post office says when it has understood.
      let edge = "M-7-8.4";
      for (const [dx, dy, n] of [[2, 0, 7], [0, 2.1, 8], [-2, 0, 7], [0, -2.1, 8]]) for (let k = 0; k < n; k++) edge += `q${dx / 2 - dy * 0.24} ${dy / 2 + dx * 0.24} ${dx} ${dy}`;
      form(g, `${edge}Z`, paper, 0.45);
      box(g, -5.2, -6.6, 10.4, 13.2, c(ink.cyan, 0.86, 0.7));
      form(g, "M-3.4 .8C-4.2-1.4-3.8-3-3.4-3.6L-3.6-6L-1.6-4.5C-.6-4.8 .6-4.8 1.6-4.5L3.6-6L3.4-3.6C3.8-3 4.2-1.4 3.4 .8Z", paper, 0.35);
      for (const side of [-1, 1]) disc(g, side * 1.5, -2, 0.55, "rgb(28,34,51)", 0);
      pens.label(g, "250", 0, 4, 4.4, light ? "#fff" : "rgb(18,24,44)", "800 {} ui-sans-serif, system-ui, sans-serif");
    }, Math.sin(turn * TAU * 5) * 0.3),
    (g, turn) => at(g, -2, 0, 1, () => {
      const beat = Math.sin(turn * TAU * 90);
      form(g, `M0-2C-2-${8 + beat * 5} -8-${9 + beat * 6} -11-${6 + beat * 7}C-8-3-5-1-1 .6Z`, c([132, 142, 166], 0.7, 0.5), 0.45);
      form(g, "M-12 1.4L-6-1C-2-3.6 3-3.4 5-5C6-8 10-7.8 10-4.6L12.4-3.8L10-3C9 1.4 3 3-2 2.6C-5 2.4-8 2-12 3.4Z", c([150, 160, 184], 0.94, 0.72), 0.5);
      form(g, `M2-2.4C0-${9 + beat * 6} -4-${11 + beat * 7} -8-${10 + beat * 7}C-8-5-4 0 0 .6Z`, c([176, 184, 204], 0.96, 0.8), 0.45);
      disc(g, 8, -5.4, 0.6, "rgb(28,34,51)", 0);
      at(g, 12.4, 1, 1, () => (draw(g, "M-.6-4.6L0-2.6", 0.4), letter(g, 0.62)), 0.08);
    }),
    (g, turn) => at(g, 0, 0, 1, () => {
      // Out of the tube, with somebody's news rolled up in it.
      plate(g, -9, -4, 18, 8, 3, light ? c(ink.cyan, 0.34) : shine(ink.cyan, 0.3), 0.5);
      plate(g, -5.6, -2, 11, 4, 1.6, paper, 0.35);
      box(g, -0.7, -2, 1.4, 4, post);
      for (const side of [-1, 1]) (plate(g, side * 9 - 2.2, -4.8, 4.4, 9.6, 1.6, brass, 0.5), box(g, side * 9 - 0.5, -4.6, 1, 9.2, c(ink.rust, 0.7, 0.5)));
    }, Math.sin(turn * TAU * 4) * 0.4 - 0.3),
  ];
  return {
    beside,
    onPage: {
      things: [carrierHome, sorter, mast],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) for (const [n, turn] of [0.05, -0.06, 0.04].entries()) at(g, 0, -4 - n * 3.4, 1, () => letter(g, 0.9), turn);
        else {
          // The scale. A letter weighs next to nothing, but somebody has to look.
          form(g, "M-6.6 0L-5.4-2.4L5.4-2.4L6.6 0Z", c(ink.rust, 0.86, 0.6), 0.45);
          draw(g, "M0-2.4L0-10.4", 1.5, brass);
          form(g, "M-6.6-4.6C-6.6-9.4 6.6-9.4 6.6-4.6Z", brass, 0.45);
          form(g, "M-4.6-5.2C-4-7.8 4-7.8 4.6-5.2Z", paper, 0);
          draw(g, "M0-5L2.4-6.9", 0.6, post);
          plate(g, -5.6, -11.2, 11.2, 1.2, 0.5, brass, 0.4);
          at(g, 0.4, -13.6, 0.56, () => letter(g), -0.05);
        }
      }),
      // By machine, by pigeon or through the tube, and the stamp that came off on the way.
      drifts: (i, size) => i % 4 === 0 ? { half: 15, sway: 6, draw: (g, turn) => carrier(g, 0.8 + size * 0.24, turn * 1800 + i, [ink.red, ink.cyan, ink.sign][(i / 4) % 3]) } : {
        half: 14,
        sway: 7,
        rises: i % 4 === 2 ? true : undefined,
        draw: (g, turn) => at(g, 0, 0, 0.86 + size * 0.22, () => sent[i % 4 - 1](g, turn)),
      },
    },
  };
}
