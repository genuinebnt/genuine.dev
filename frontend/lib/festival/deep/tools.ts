import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, places, traveller } from "../strip";
import { THIN, gathers, isCorner, type WorldTools } from "../worldTools";
import type { City } from "./city";
import type { Life } from "./life";

/** Seconds a fish takes once round the assistant's star. */
const ROUND = 2.8;
/** Seconds in which everything beside the Articles title is back where it was. */
const PERIOD = 60;
/** The submarine's way, from out in the open to over the diver, and how much of it there already is at the start. */
const SAILS = { from: -380, to: 190, begun: 0.21 };
/** Over how much water it comes out of the blue, and goes back into it. */
const INTO_THE_BLUE = 34;

/** Underwater city on the pages beyond Home and on the site's own tools: a stretch of its sea bed. */
export function deepTools(look: Look, sea: Life, { spire, dome, house, tree, tube }: City): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pens, coral, kelp, fish, submarine, clam, octopus, hermit, diver, starfish, bubble, pebbles } = sea;
  const { line, wash, form, draw, disc, plate, at, label } = pens;
  const colours: readonly Rgb[] = [ink.coral, ink.pink, ink.violet, ink.brass, ink.glow];

  /** A board on two posts, its foot at x, 0. */
  const board = (g: Pen, words: string, x: number, high: number, size: number, turn = 0) => {
    const half = words.length * size * 0.31 + size * 0.6;
    for (const dx of [-half * 0.6, half * 0.6]) draw(g, `M${x + dx} 0L${x + dx} ${-high}`, 1.2, wash(ink.sand, 1));
    at(g, x, -high, 1, () => {
      plate(g, -half, -size * 0.9, half * 2, size * 1.8, 1, tone(light ? 0.4 : 0.36, ink.sand), 0.55);
      draw(g, `M${-half + 1} ${-size * 0.28}L${half * 0.4} ${-size * 0.2}`, 0.3);
      label(g, words, 0, 0, size, light ? tone(0.96, ink.line) : `rgb(${ink.line})`);
      for (const side of [-1, 1]) disc(g, side * (half - 1.3), -size * 0.5, 0.4, line, 0);
    }, turn);
  };
  /** The bed: sand that rises and falls a little along `y`, thinning out at both ends. */
  const bed = (g: Pen, x: number, w: number, y: number, k = 1) => {
    const top = (u: number) => y - 1.4 - (Math.sin(u * 0.05) + Math.sin(u * 0.021 + 1)) * 0.8 * k;
    g.fillStyle = thinningOut(g, x, w, light ? [222, 204, 170] : [70, 82, 122], 1, 0.14);
    g.beginPath();
    g.moveTo(x, y + 1.2);
    for (let u = 0; u <= w; u += 5) g.lineTo(x + u, top(u));
    g.lineTo(x + w, y + 1.2);
    g.fill();
    const q = seeded(8);
    for (let i = 0; i < w / 22; i++) {
      g.fillStyle = tone(light ? 0.4 : 0.44, i % 3 ? ink.rock : ink.sand);
      g.beginPath();
      g.ellipse(x + w * (0.12 + q() * 0.76), y - 1.6, 0.8 + q() * 1.2, 0.7, 0, 0, TAU);
      g.fill();
    }
  };
  /** Domes and shell towers far off in the blue. */
  const far = (g: Pen, x: number, w: number, y: number, high: number, seed: number, rise: (u: number) => number = () => 1) => {
    const q = seeded(seed);
    const face = (k: number) => tone(k, ink.abyss);
    for (let from = x + 14, i = 0; from < x + w - 14; from += 22 + q() * 34, i++) {
      const u = (from - x) / w;
      const near = smooth(u * 5) * smooth((1 - u) * 5);
      const h = high * (0.5 + q() * 0.6) * near * rise(u);
      if (h < 4) continue;
      g.fillStyle = face(light ? 0.1 : 0.22);
      g.beginPath();
      if (i % 3 === 1) g.ellipse(from, y, h * 0.7, h * 0.62, 0, Math.PI, TAU);
      else {
        const wide = 3 + h * 0.1;
        for (let k = 0; k < 4; k++) {
          const [a, b] = [wide * (1 - k * 0.22), wide * (1 - (k + 1) * 0.22)];
          g.moveTo(from - a, y - (h * k) / 4);
          g.quadraticCurveTo(from - a * 1.3, y - (h * (k + 0.5)) / 4, from - b, y - (h * (k + 1)) / 4);
          g.lineTo(from + b, y - (h * (k + 1)) / 4);
          g.quadraticCurveTo(from + a * 1.3, y - (h * (k + 0.5)) / 4, from + a, y - (h * k) / 4);
        }
      }
      g.fill();
      if (!light && h > 10) for (let k = 0; k < 3; k++) {
        g.fillStyle = `rgba(${ink.lamp},.4)`;
        g.fillRect(from - 1.4 + q() * 2, y - h * (0.2 + k * 0.2), 0.9, 1.3);
      }
    }
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    far(g, x, w, y, high * 1.2, 4);
    const q = seeded(29);
    for (let i = 0; i < w / 46; i++) {
      const u = 0.12 + q() * 0.76;
      kelp(g, x + w * u, y, high * (0.4 + q() * 0.7), (q() - 0.5) * 8, light ? 0.24 : 0.26);
    }
    bed(g, x, w, y);
  };

  /** The bed goes on, and little else: open water is what makes it deep. */
  const onward: WorldTools["onward"] = (g, x, w, high) => {
    far(g, x, w, 0, high * 1.7, 27, gathers(0.31, 0.11, 0.24));
    for (const [from, h, sway] of [[-212, 22, 4], [-52, 30, -5], [22, 24, 4], [150, 34, 6], [196, 18, -3]] as const) kelp(g, from, 0, h, sway, light ? 0.24 : 0.26);
    bed(g, x, w, 0);
  };
  /** The next town along, and the tube that goes there. */
  const nextTown = (g: Pen) => {
    tube(g, "M22-4C70-15 140-15 190-9C240-4 300-6 350-6");
    for (const x of [70, 150, 230]) draw(g, `M${x} 0L${x} -8`, 1.4, wash(ink.rock, 0.8));
    at(g, 0, 0, 1, () => dome(g, 0, -3, 19, (c) => (house(c, -5, 7, 10, ink.brass), tree(c, 6, 2.4, ink.kelp))));
  };

  /** How high it sails at `x`: low out in the open, and well over the spires of the town. */
  const depthAt = (x: number) => -53 - 26 * smooth((x + 272) / 150);
  /** The city's bus on its round. It climbs with its nose up, and what its screw stirs up stays behind. */
  const sailing = (g: Pen, t: number, from: number) => {
    const west = Math.max(SAILS.from, from + 36);
    const x = west + ((t / PERIOD + SAILS.begun) % 1) * (SAILS.to - west);
    g.save();
    g.globalAlpha = smooth((x - west) / INTO_THE_BLUE) * smooth((SAILS.to - x) / INTO_THE_BLUE);
    at(g, x, depthAt(x), 1.2, () => {
      for (let i = 0; i < 4; i++) {
        const u = (t / 4 + 0.2 + i / 4) % 1;
        bubble(g, -25 - u * 20, -7 - u * 15, 1 + u * 1.2, Math.sin(u * Math.PI));
      }
      submarine(g, 0, 0, 1, 0, 0.9 + (t / PERIOD) * TAU * 50);
    }, Math.atan2(depthAt(x + 4) - depthAt(x - 4), 8));
    g.restore();
  };
  /** A few fish between the lamp and the shell, to and fro, each turning when it gets there. */
  const shoal = (g: Pen, t: number) => {
    const turn = (t / PERIOD) * TAU;
    for (const [i, [dx, dy]] of [[0, 0], [13, -5], [15, 6], [27, 1], [38, -4]].entries()) {
      const own = turn * 2 - i * 0.05;
      at(g, 52 + Math.sin(own) * 82 + dx, -61 + dy + Math.sin(turn * 5 + i) * 2, 1, () => {
        g.scale(Math.max(-1, Math.min(1, Math.cos(own) * 40)), 1);
        fish(g, 0, 0, 0.8, i % 2 ? ink.brass : ink.coral, Math.sin(turn * 60 + i));
      });
    }
  };
  /** Far out, where there is room for them: from where, how high, how large and at which moment of its beat. */
  const JELLIES = [[-420, -86, 0.7, ink.pink, 0.4], [-704, -58, 0.5, ink.violet, -0.4], [-742, -80, 0.34, ink.glow, 0.8]] as const;

  // ── What stands on it ──
  const town = (g: Pen) => {
    spire(g, 30, 0, 52, 8, ink.pink, 5);
    spire(g, -31, 0, 38, 7, ink.violet, 9);
    dome(g, 0, -4, 26, (c) => {
      house(c, -9, 9, 13, ink.coral);
      house(c, 3, 7, 9, ink.brass);
      tree(c, 13, 3, ink.kelp);
      tree(c, -17, 2.2, ink.kelp);
    });
    form(g, "M-22 0L-20-4L20-4L22 0Z", tone(light ? 0.3 : 0.4, ink.rock), 0.5);
  };
  /** Every sea has its port. */
  const harbour = (g: Pen) => {
    board(g, "port 443", -18, 17, 5.4, -0.04);
    draw(g, "M34 0L34-19", 1.6, wash(ink.brass, 0.9));
    form(g, "M30.6-19L37.4-19L36.4-25L31.6-25Z", light ? "#fff3cf" : `rgb(${ink.lamp})`, 0.55);
    form(g, "M30-25L38-25L34-28.4Z", wash(ink.brass, 0.8), 0.5);
    if (!light) glow(g, 34, -22, 16, ink.lamp, 0.5);
  };
  const reef = (g: Pen, seed: number) => {
    for (const [i, [x, h]] of [[-13, 19], [0, 26], [12, 16], [20, 10]].entries()) coral(g, x, 0, h, i + seed, colours[(i + seed) % 5]);
    pebbles(g, 2, 0, 44, seed);
  };
  const pearl = (g: Pen) => {
    clam(g, -10, 0, 1.24, light ? 0.3 : 0.5);
    board(g, "perl", 14, 11, 4.6, -0.05);
  };

  // ── Where the lamp finds nothing ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 38, wide: 74 },
    headroom: { phone: 50, empty: 84, lost: 118 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.12;
      const wide = w * 1.2 - from;
      const y = (top + h) / 2 + (phone ? 0 : 2);
      const floor = (x: number) => y - (Math.sin(x * 0.012 + 2) * 4 + Math.sin(x * 0.031) * 1.6) * s;
      far(g, from, wide, y, 48 * s, 11);
      const G = g.createLinearGradient(from, 0, from + w * 0.24, 0);
      const sand: Rgb = light ? [226, 210, 180] : [44, 54, 92];
      G.addColorStop(0, `rgba(${sand},0)`);
      G.addColorStop(1, `rgb(${sand})`);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(from, h);
      for (let x = from; x <= w + 4; x += 5) g.lineTo(x, floor(x));
      g.lineTo(w + 4, h);
      g.fill();
      const q = seeded(41);
      for (let i = 0; i < w / 30; i++) {
        const x = from + w * (0.16 + q() * 0.8);
        const dy = 5 + q() * (h - y - 8);
        g.fillStyle = tone(light ? 0.34 : 0.4, i % 2 ? ink.sand : ink.rock);
        g.beginPath();
        g.ellipse(x, floor(x) + dy, 1 + q() * 2, 0.7 + q() * 0.6, 0, 0, TAU);
        g.fill();
      }
      const mid = phone ? w - 82 : Math.min(w - 250, besideNumber + 20);
      const stand = (dx: number, size: number, thing: () => void) => at(g, mid + dx * s, floor(mid + dx * s) + 1, size * s, thing);
      // The boat of the city looks for a page, and its lamp finds a chest with nothing in it.
      at(g, mid - 86 * s, y - 30 * s, s, () => {
        const beam = g.createLinearGradient(14, 0, 96, 26);
        beam.addColorStop(0, `rgba(${ink.lamp},${light ? 0.6 : 0.42})`);
        beam.addColorStop(1, `rgba(${ink.lamp},0)`);
        form(g, "M14-9L112 22L74 34L14-5Z", beam, 0);
        submarine(g, 0, 0, 1.06, light ? 0 : 0.2, 0.9);
        for (const [x, dy, r] of [[-27, -14, 1.6], [-31, -21, 2.2], [-28, -30, 1.4]]) bubble(g, x, dy, r);
      });
      stand(0, 1.1, () => {
        const wood = tone(light ? 0.5 : 0.5, ink.sand);
        form(g, "M-13-9C-15-20-8-24 0-24C8-24 15-20 13-9L10-11C10-18 6-20.4 0-20.4C-6-20.4-10-18-10-11Z", wood, 0.6);
        form(g, "M-10-10.6C-10-18-6-20.4 0-20.4C6-20.4 10-18 10-10.6Z", light ? tone(0.72, ink.abyss) : "#0a1220", 0.4);
        plate(g, -13, -10, 26, 10, 1.2, wood, 0.65);
        draw(g, "M-13-6.6L13-6.6M-7-10L-7 0M7-10L7 0", 0.5);
        for (const x of [-10, 0, 10]) disc(g, x, -8.4, 0.7, wash(ink.brass, 1), 0.3);
        label(g, "[ ]", 0, -3.4, 4.6, light ? tone(0.96, ink.line) : `rgb(${ink.line})`);
      });
      stand(40, 1, () => board(g, `${number} fathoms`, 0, 15, 4.6, 0.05));
      if (phone) return;
      stand(-38, 1, () => reef(g, 1));
      stand(-128, 1, () => (kelp(g, -10, 0, 54, 8, 0.5), kelp(g, 2, 0, 38, 6, 0.44), kelp(g, 12, 0, 60, 9, 0.5)));
      stand(84, 1.1, () => hermit(g, 0, 0, 1, 0, 0));
      if (mid + 130 * s < w) stand(118, 1, () => reef(g, 3));
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    far(g, -half, WELCOME, 0, 22, 6);
    bed(g, -half, WELCOME, 0);
    octopus(g, -58, -1, 0.92, 0, 0);
    for (const [x, h, i] of [[-94, 13, 0], [-84, 18, 2], [-104, 9, 1], [96, 14, 3], [104, 10, 0]]) coral(g, x, -1, h, i, colours[i]);
    diver(g, 58, -1, 0.84, 0, 0);
    clam(g, 80, -1, 0.8, 0.4);
    kelp(g, -44, -1, 16, 3, 0.5);
    kelp(g, 44, -1, 19, -3, 0.5);
  };
  /** A fish swims round the assistant's star, and its bubbles stay behind. */
  const working = (g: Pen, t: number) => {
    const a = (t / ROUND) * TAU;
    if (!light) glow(g, 0, 0, 12, ink.glow, 0.34);
    for (let i = 1; i <= 7; i++) {
      const back = a - i * 0.42 - 0.2;
      bubble(g, Math.cos(back) * 11.4, Math.sin(back) * 11.4 - i * 0.2, 1.7 - i * 0.17, 1 - i / 9);
    }
    at(g, 0, 0, 1.1, () => assistantStar(g, look));
    at(g, Math.cos(a) * 11.4, Math.sin(a) * 11.4, 1, () => fish(g, 0, 0, 0.86, ink.coral, Math.sin(t * 14) * 1.6), a + Math.PI / 2);
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    places(12, w, 34, (x, q, i) => {
      const up = passed(x, tip - 24, 40);
      if (!up || x > w - 58) return;
      if (i % 11 === 6) return at(g, x, 0.4, up, () => hermit(g, 0, 0, 0.6, 0, 0));
      if (q() < 0.34) return kelp(g, x, 0, (6 + q() * 6) * up, (q() - 0.5) * 5, 0.66);
      coral(g, x, 0.4, 5 + q() * 6, Math.floor(q() * 4), colours[Math.floor(q() * 5)], up);
    });
    // At the end a clam opens over its pearl.
    const there = smooth((p - 0.985) / 0.015);
    if (there) at(g, w - 18, 0.6, there * 0.84, () => clam(g, 0, 0, 1, there));
    const x = traveller(w, p, 56, 20);
    submarine(g, x - 8, 0, 0.44, light ? 0 : 0.4, p * 160);
    for (const [dx, dy, r] of [[-20, -5, 1], [-26, -7.6, 1.3], [-33, -9.4, 0.9]]) if (x + dx > 4) bubble(g, x + dx, dy, r);
  };

  // ── What reading earns ──
  /** A diver's line with floats on it: each lights up when its part is read. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const reached = Math.max(0, ...rows.filter(({ read }) => read).map(({ y }) => y));
    const sway = (y: number) => x + Math.sin(y * 0.03) * (phone ? 1 : 2);
    const rope = (from: number, to: number, w: number, colour: string) => {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      for (let y = from; y <= to; y += 3) g.lineTo(sway(y), y);
      g.lineTo(sway(to), to);
      g.stroke();
    };
    rope(reached, foot, 0.8, tone(light ? 0.36 : 0.36, ink.rock));
    if (reached) {
      rope(-6, reached, phone ? 1.8 : 2.2, line);
      rope(-6, reached, phone ? 1.1 : 1.4, wash(ink.brass, 0.8));
      for (let y = -4; y < reached; y += 4) draw(g, `M${(sway(y) - 0.8).toFixed(1)} ${y + 1}l1.6-1.4`, 0.4);
    }
    // The weight at its end.
    at(g, sway(foot), foot, phone ? 0.7 : 0.9, () => {
      draw(g, "M0-4L0 6M-3-1.4L3-1.4M-5.4 2C-5 7 5 7 5.4 2", 1.5, tone(light ? 0.5 : 0.54, ink.rock));
    });
    for (const [i, { y, read }] of rows.entries()) {
      const R = phone ? 3.6 : 4.8;
      const at1 = sway(y);
      disc(g, at1, y, R + 1.6, ground, 0);
      if (!read) {
        bubble(g, at1, y, R * 0.86, 0.9);
        continue;
      }
      const colour = [ink.glow, ink.coral, ink.violet][i % 3];
      if (!light) glow(g, at1, y, R * 2.6, colour, 0.44);
      disc(g, at1, y, R, tone(light ? 0.4 : 0.6, colour), 0.6);
      at(g, at1, y, R / 5, () => draw(g, "M-5 0C-2 2.6 2 2.6 5 0M0-5C-3-2-3 2 0 5M0-5C3-2 3 2 0 5", 0.6, wash(ink.brass, 1)));
      disc(g, at1 - R * 0.4, y - R * 0.44, R * 0.2, "rgba(255,255,255,.9)", 0);
      if (!phone) coral(g, at1 - 7, y + 5, 7, i, colours[(i + 1) % 5]);
    }
  };
  /** A reef that grows round the medal from its foot, and a star of the sea at the top. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    if (!light) glow(g, 0, 0, R + 22, ink.glow, 0.3 * p);
    for (const [w, colour] of [[5, line], [4, wash(ink.brass, 0.66)]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, R + 2.6, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 10; i++) disc(g, Math.cos((i / 10) * TAU) * (R + 2.6), Math.sin((i / 10) * TAU) * (R + 2.6), 0.8, tone(light ? 0.95 : 0.4, ink.brass), 0);
    const each = 6;
    for (const side of [-1, 1]) for (let i = 0; i < each; i++) {
      const up = smooth(p * (each + 3) - i - 1);
      if (!up) continue;
      const a = side * (Math.PI - 0.56 - i * 0.36);
      // Low where the words begin.
      const high = (13 - i * 1.3) * (1 - 0.7 * Math.max(0, Math.sin(a)) ** 2);
      at(g, 0, 0, 1, () => coral(g, 0, -R - 4.4, high, i + (side < 0 ? 1 : 0), colours[(i * 2 + (side < 0 ? 1 : 0)) % 5], up), a);
    }
    if (p > 0.6) {
      const come = smooth((p - 0.6) / 0.3);
      starfish(g, 0, -R - 4.6, 5.4 * come, ink.coral, 0.2);
      at(g, 0, R + 8.6, come, () => {
        plate(g, -15, -5, 30, 10, 2, tone(light ? 0.4 : 0.36, ink.sand), 0.55);
        label(g, "merged", 0, 0, 6.4, light ? tone(0.96, ink.line) : `rgb(${ink.line})`);
      });
    }
  };

  return {
    land,
    onward,
    shelf: {
      // The town's own port: a boat out in open water, and a diver who has found something at the end of it.
      stands: [
        [-120, town, 1.2],
        [-22, harbour, 1.24],
        [48, (g) => reef(g, 0), 0.9],
        [104, (g) => diver(g, 0, 0, 1, 0, 0), 1.6],
        [146, (g) => clam(g, 0, 0, 1, light ? 0.3 : 0.5), 1.6],
      ],
      farther: [[-500, nextTown], [-640, (g) => (coral(g, 0, 0, 15, 1, ink.violet), pebbles(g, 0, 0, 30, 9))]],
      few: [[26, (g) => diver(g, 0, 0, 1, 0, 0), 1.2]],
      moves: (g, put, t, from) => {
        const turn = (t / PERIOD) * TAU;
        if (isCorner(from)) {
          // The diver breathes, and the octopus waves now and then.
          for (let i = 0; i < 3; i++) {
            const u = (t / 5 + (i + 0.5) / 3) % 1;
            bubble(g, 25 + Math.sin(u * 7 + i) * 1.6, -34 - u * 18, 0.8 + u, Math.sin(u * Math.PI));
          }
          return put(-18, (pen) => octopus(pen, 0, 0, 1, smooth(Math.sin(turn * 5) * 2), turn * 6), 1.3);
        }
        for (const [i, [x, y, size, colour, beat]] of JELLIES.entries()) if (x > from + THIN) sea.jelly(g, x, y + Math.sin(turn * 5 + i * 2) * 3, size, colour, Math.sin(turn * 15 + beat));
        shoal(g, t);
        sailing(g, t, from);
      },
    },
    library: {
      // Everything here is kept in a shell.
      stands: [[-92, (g) => reef(g, 1), 1.3], [-30, (g) => octopus(g, 0, 0, 1, light ? 0 : 0.3, 0), 1.9], [38, pearl, 1.6], [104, (g) => (hermit(g, 0, 0, 1, 0, 0), starfish(g, 20, -2, 3, ink.coral)), 1.5]],
      farther: [[-300, (g) => reef(g, 2), 0.8], [-560, (g) => (spire(g, 0, 0, 44, 7, ink.violet, 9), spire(g, 13, 0, 28, 5, ink.pink, 5))]],
    },
    calendar: {
      // Jellyfish come up with every tide, and somebody writes it down.
      stands: [[-86, (g) => (spire(g, 0, 0, 56, 9, ink.violet, 9), spire(g, 17, 0, 36, 7, ink.pink, 5)), 1.4], [-18, (g) => board(g, "epoch 0", 0, 17, 5.4, -0.04), 1.5], [32, (g) => diver(g, 0, 0, 1, 0, 0), 1.6], [92, (g) => reef(g, 3), 1.1]],
      moves: (g, put, t, from) => {
        if (isCorner(from)) return;
        for (const [i, [x, y, size]] of [[66, -62, 1.3], [98, -80, 1], [122, -56, 0.8]].entries()) {
          const beat = Math.sin((t / 3) * TAU + i * 2);
          put(x, () => sea.jelly(g, 0, y + beat * 2, size, [ink.pink, ink.violet, ink.glow][i], beat));
        }
      },
    },
    facts: [
      (g) => at(g, 0, 0, 0.74, () => town(g)),
      (g) => (octopus(g, -4, 0, 1.6, light ? 0 : 0.3, 0), coral(g, 25, 0, 14, 0, ink.coral)),
      pearl,
    ],
    perch: (g) => {
      octopus(g, -26, 0.4, 1.9, light ? 0.2 : 0.5, 0);
      for (const [x, h, i] of [[8, 22, 0], [17, 14, 3], [-116, 12, 2]]) coral(g, x, 0.6, h, i, colours[i]);
      at(g, -86, 0.4, 1.16, () => board(g, "/dev/shell", 0, 17, 5.2, -0.03));
      hermit(g, -106, 0.4, 1, 0, 0);
      pebbles(g, -50, 0.4, 60, 3);
    },
    panel: (g, { w, r }) => {
      for (const [i, [x, h]] of [[r + 10, 8], [r + 19, 11], [r + 28, 6], [w - r - 12, 9], [w - r - 22, 6]].entries()) coral(g, x, 0.6, h, i, colours[i]);
      pebbles(g, r + 40, 0.6, 40, 2);
      starfish(g, w - r - 36, -1, 3.8, ink.brass, 0.4);
    },
    key: (g, w, index) => {
      const x = index % 2 ? w - 6 : 6;
      if (index % 3 === 0) starfish(g, x, -0.6, 3, ink.coral, index);
      else for (const [dx, r] of [[0, 1.5], [3.4, 1]]) bubble(g, x + (index % 2 ? -dx : dx), -r - 0.2, r);
    },
    lost,
    welcome,
    working,
    strip,
    parts,
    medal,
  };
}
