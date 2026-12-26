import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, places, traveller } from "../strip";
import { WIDE_PLACE } from "../vista";
import { THIN, gathers, isCorner, type WorldTools } from "../worldTools";
import type { SkyThings } from "./things";

/** Seconds the small taxi takes once round the assistant's star. */
const ROUND = 2.6;
/** Seconds in which everything beside the Articles title is back where it was. */
const PERIOD = 60;
/** Where the island at the far end of the cable floats, from the middle of the quay. */
const ISLAND = -520;
/** And a smaller one on the way there. */
const HALFWAY = -232;
/** The cable: from the far island over the near one to the nearest of the quay's towers. */
const CABLE = [[ISLAND + 26, -50], [HALFWAY, -62], [-40, -64]] as const;
/** Where the airship is, as far out as anything gets. */
const AIRSHIP = -726;
/** How much of a place the quay takes, from its middle to each end. */
const QUAY = 0.41;
/** How high over the clouds the quay hangs. */
const ALOFT = 15;

/** Sky city on the pages beyond Home and on the site's own tools: a quay of it, with its gardens and its wind. */
export function skyTools(look: Look, things: SkyThings): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pens, white, shade, glass, bush, tree, vines, gardener, turbine, mast, vanes, terrarium, balloon, needle, greenhouse, terrace, strip } = things;
  const { line, wash, form, draw, disc, plate, at, lamp, label } = pens;

  /** Words on a dark plate with a light in them, their middle at x, y. */
  const sign = (g: Pen, words: string, x: number, y: number, size: number) => {
    const half = words.length * size * 0.31 + size * 0.5;
    plate(g, x - half, y - size * 0.8, half * 2, size * 1.6, size * 0.36, light ? tone(0.82, ink.line) : tone(0.16, ink.sky), 0.5);
    label(g, words, x, y, size, light ? "#f2fbff" : `rgb(${ink.teal})`);
  };
  /** A bank of cloud along `y` that thins out at both ends. */
  const bank = (g: Pen, x: number, w: number, y: number, high: number, seed: number, k: number) => {
    const q = seeded(seed);
    const G = g.createLinearGradient(0, y - high, 0, y);
    G.addColorStop(0, tone(k, ink.sky));
    G.addColorStop(1, tone(0, ink.sky));
    g.fillStyle = G;
    g.beginPath();
    for (let from = x + 6; from < x + w - 6; from += 9 + q() * 13) {
      const u = (from - x) / w;
      const r = high * (0.4 + q() * 0.5) * smooth(u * 4) * smooth((1 - u) * 4) * (0.62 + 0.5 * Math.sin((from + seed * 9) * 0.021));
      if (r > 2) {
        g.moveTo(from + r * 1.2, y);
        g.ellipse(from, y, r * 1.2, r, 0, Math.PI, TAU);
      }
    }
    g.fill();
  };
  /** Towers far away, over the clouds. */
  const far = (g: Pen, x: number, w: number, y: number, high: number, seed: number, broad = 0, rise: (u: number) => number = () => 1) => {
    const q = seeded(seed);
    g.fillStyle = tone(light ? 0.13 : 0.2, ink.shell);
    for (let from = x + 20; from < x + w - 20; from += (26 + q() * 40) / (broad ? rise((from - x) / w) * 1.6 : 1)) {
      const u = (from - x) / w;
      const h = high * (0.6 + q() * 0.7) * rise(u) * smooth(u * 5) * smooth((1 - u) * 5);
      const wide = 2.4 + q() * 2.6;
      g.beginPath();
      // Some are halls under one round roof.
      if (q() < broad) {
        g.ellipse(from, y, 13 + wide * 3, h * 0.5, 0, Math.PI, TAU);
        g.fill();
        continue;
      }
      g.moveTo(from - wide, y);
      g.quadraticCurveTo(from - wide * 0.4, y - h * 0.6, from, y - h);
      g.quadraticCurveTo(from + wide * 0.4, y - h * 0.6, from + wide, y);
      g.fill();
    }
  };
  /** The quay: a white rim with a line of light in it, which thins out at both ends. */
  const quay = (g: Pen, x: number, w: number, y: number) => {
    g.fillStyle = thinningOut(g, x, w, ink.shell, light ? 0.75 : 0.7, 0.12);
    g.fillRect(x, y - 1.8, w, 3);
    g.fillStyle = thinningOut(g, x, w, light ? [255, 255, 255] : [196, 212, 240], light ? 1 : 0.5, 0.12);
    g.fillRect(x, y - 1.3, w, 2);
    g.fillStyle = thinningOut(g, x, w, ink.teal, 1, 0.16);
    g.fillRect(x, y - 0.4, w, 0.7);
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    far(g, x, w, y, high * 1.2, 5);
    bank(g, x, w, y, high * 0.62, 12, light ? 0.26 : 0.3);
    quay(g, x, w, y);
    const q = seeded(17);
    for (let i = 0; i < w / 34; i++) bush(g, x + w * (0.1 + q() * 0.8), y - 1.4, 1.1 + q() * 1.3, q() < 0.8 ? ink.leaf : ink.coral);
  };

  /** The quay where it hangs in the air: it ends at both sides. */
  const deck: WorldTools["land"] = (g, x, w, y, high) => {
    const [from, wide] = [x + w * (0.5 - QUAY), w * QUAY * 2];
    far(g, x, w, y, high * 1.2, 5);
    bank(g, x, w, y, high * 0.62, 12, light ? 0.26 : 0.3);
    plate(g, from, y - 1.8, wide, 3.2, 1.6, white, 0.5);
    draw(g, `M${from + 3} ${y}L${from + wide - 3} ${y}`, 0.7, `rgb(${ink.teal})`);
    const q = seeded(17);
    for (let i = 0; i < w / 34; i++) bush(g, from + 6 + q() * (wide - 12), y - 1.4, 1.1 + q() * 1.3, q() < 0.8 ? ink.leaf : ink.coral);
  };

  /** Beyond the quay is open sky: far towers over the clouds, and a cable that goes out to an island. */
  const onward: WorldTools["onward"] = (g, x, whole, high) => {
    const w = whole - WIDE_PLACE + 130;
    far(g, x, w, 0, high * 1.3, 31, 0.86, gathers(0.66, 0.16, 0.3));
    bank(g, x, w, 1, high * 0.8, 44, light ? 0.24 : 0.28);
    bank(g, x, w, 1, high * 0.5, 52, light ? 0.3 : 0.34);
    deck(g, x + whole - WIDE_PLACE, WIDE_PLACE, 0, high);
  };
  /** The keel of the quay, and the clouds it hangs over. */
  const under = (g: Pen, x: number, w: number) => {
    bank(g, x, w, 0, 15, 71, light ? 0.3 : 0.4);
    const [from, to] = [x + Math.max(0, w - WIDE_PLACE), x + w];
    const [a, b] = [from + (to - from) * (0.52 - QUAY), to - (to - from) * (0.52 - QUAY)];
    form(g, `M${a} ${-ALOFT}C${a + 20}-7 ${(a + b) / 2 - 40}-5 ${(a + b) / 2}-3C${(a + b) / 2 + 40}-5 ${b - 20}-7 ${b} ${-ALOFT}Z`, shade, 0.5);
    draw(g, `M${a + 34}-9.4C${(a + b) / 2 - 30}-7 ${(a + b) / 2 + 30}-7 ${b - 34}-9.4`, 0.9, `rgba(${ink.teal},.9)`);
    bank(g, from, to - from, 1, 8, 83, light ? 0.34 : 0.46);
  };
  /** The cable from one of its ends to the next, and how far along it something is. */
  const cableAt = (leg: 0 | 1, v: number) => {
    const [[x0, y0], [x1, y1]] = [CABLE[leg], CABLE[leg + 1]];
    return [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v + Math.sin(v * Math.PI) * 6] as const;
  };
  const cable = (g: Pen, leg: 0 | 1) => {
    for (const lower of [0, 2.4]) draw(g, Array.from({ length: 21 }, (_, i) => cableAt(leg, i / 20)).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${(y + lower).toFixed(1)}`).join(""), 0.6, tone(light ? 0.6 : 0.62, ink.line));
  };
  const cabin = (g: Pen) => {
    draw(g, "M-3 0L3 0M0 0L0 6", 1);
    plate(g, -7, 6, 14, 10, 2.6, white, 0.6);
    plate(g, -5.4, 7.8, 10.8, 4, 1, glass, 0.4);
    draw(g, "M0 7.8L0 11.8", 0.4);
    draw(g, "M-6.4 13.6L6.4 13.6", 1.2, wash(ink.coral, 0.9));
    if (!light) glow(g, 0, 10, 14, ink.lamp, 0.4);
  };
  const island = (g: Pen) => {
    at(g, 0, -34, 0.9, () => {
      needle(g, -12, 0, 44, 5, 5);
      needle(g, 6, 0, 30, 4, 4);
      terrace(g, 0, 0, 34, 7);
    });
    draw(g, "M26-34L26-51", 1.2);
  };
  const halfway = (g: Pen) => {
    at(g, 0, -40, 0.6, () => {
      needle(g, -13, 0, 30, 4, 4);
      greenhouse(g, 12, 0, 9);
      terrace(g, 0, 0, 34, 11);
    });
    draw(g, "M0-40L0-62M-3-62L3-62", 1.2);
  };

  // ── What stands on the quay ──
  /** What the load balancer's beam lies on. */
  const post = (g: Pen) => {
    form(g, "M-6 0C-5-2.4 5-2.4 6 0Z", shade, 0.5);
    form(g, "M-1.2-1.4L-.7-24L.7-24L1.2-1.4Z", white, 0.55);
    sign(g, "load balancer", 0, -5.4, 3.4);
  };
  /** The beam with its boxes, which is never quite level. */
  const scales = (g: Pen, turn: number) =>
    at(g, 0, -25, 1, () => {
      draw(g, "M-19 0L19 0", 2.2, line);
      draw(g, "M-19 0L19 0", 1.2, white);
      for (const side of [-1, 1]) {
        draw(g, `M${side * 18} 0L${side * 18 - 5} 7M${side * 18} 0L${side * 18 + 5} 7`, 0.5);
        plate(g, side * 18 - 7, 7, 14, 1.8, 0.9, white, 0.5);
        for (const [dx, k] of side < 0 ? ([[-3, 0], [3, 1]] as const) : ([[0, 2]] as const)) {
          plate(g, side * 18 + dx - 2.7, 1.8, 5.4, 5.2, 0.8, wash([ink.teal, ink.coral, ink.gold][k], 0.66), 0.45);
        }
      }
      disc(g, 0, 0, 2, wash(ink.coral, 0.8), 0.5);
    }, turn);
  const garden = (g: Pen) => {
    greenhouse(g, 0, 0, 24);
    tree(g, 31, 0, 4.4, ink.coral);
    bush(g, -30, 0, 3);
  };
  const towers = (g: Pen) => {
    needle(g, -13, 0, 62, 7, 7);
    needle(g, 12, 0, 46, 6, 5);
    needle(g, 0, 0, 84, 9, 9);
    for (const [x, r] of [[-22, 3.4], [22, 4], [28, 2.6]]) tree(g, x, 0, r, x === 22 ? ink.coral : ink.leaf);
    sign(g, "0 ms cold start", 0, -4.6, 3.2);
  };

  // ── A quay whose rail ends in the air ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 50, empty: 90, lost: 124 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const y = (top + h) / 2 - (phone ? 2 : 6);
      const from = phone ? 0 : w * 0.12;
      far(g, from, w * 1.2 - from, y, 40 * s, 9);
      bank(g, from, w * 1.2 - from, y + 4 * s, 26 * s, 21, light ? 0.2 : 0.36);
      const edgeAt = phone ? w - 128 : Math.min(w - 360, besideNumber - 60);
      // The quay with what waits on it, up to where the city stops.
      const comes = (colour: Rgb, alpha: number) => {
        const G = g.createLinearGradient(from, 0, from + 90 * s, 0);
        G.addColorStop(0, `rgba(${colour},0)`);
        G.addColorStop(1, `rgba(${colour},${alpha})`);
        return G;
      };
      for (const [grow, colour] of [[0.8, comes(ink.line, light ? 0.72 : 0.64)], [0, comes(light ? [255, 255, 255] : [150, 166, 196], 1)]] as const) {
        g.fillStyle = colour;
        g.beginPath();
        g.roundRect(from - 20, y - grow, edgeAt - from + 20 + grow, 6 * s + grow * 2, 3 * s);
        g.fill();
      }
      g.fillStyle = comes(ink.teal, 1);
      g.fillRect(from, y + 2.6 * s, edgeAt - from - 4 * s, 0.9 * s);
      at(g, edgeAt, y, s, () => {
        vines(g, -26, 6, 9, 44, 8);
        for (const [x, r] of [[-54, 3.4], [-46, 2.2], [-6, 2]]) bush(g, x, 0, r, x === -46 ? ink.coral : ink.leaf);
        draw(g, "M-10 0L-10-22", 1.1);
        sign(g, "mind the null", -10, -24, 4.4);
        if (!phone) {
          needle(g, -104, 0, 58, 7, 7);
          tree(g, -86, 0, 4.6);
          gardener(g, -70, 0, 1, 0, 0);
        }
        else gardener(g, -40, 0, 0.9, 0, 0);
        // Where a part of the city should have been there is only its outline, and its name on a balloon.
        g.setLineDash([3, 2.6]);
        draw(g, "M22 0L92 0C94 0 94 5 92 5L22 5C20 5 20 0 22 0ZM28 6C38 14 50 16 57 26C64 16 76 14 86 6", 0.8, wash(ink.teal, light ? 0.8 : 0.9));
        draw(g, "M44 0C46-14 45-26 48-36C51-26 50-14 52 0M60 0C60-14 76-14 76 0", 0.7, wash(ink.teal, light ? 0.6 : 0.7));
        g.setLineDash([]);
      });
      if (!phone) at(g, edgeAt + 118 * s, y - 6 * s, s, () => {
        draw(g, "M0 9L0-6", 0.6);
        balloon(g, 0, -4, 1, 0, 0);
        sign(g, `${number}-west-1`, 0, 13, 4.4);
      });
      else at(g, edgeAt + 47 * s, y + 11 * s, s, () => sign(g, `${number}-west-1`, 0, 0, 4.4));
      bank(g, from + w * 0.1, w * 1.1 - from, h + 2, 26 * s, 33, light ? 0.24 : 0.4);
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    bank(g, -half, WELCOME, 0, 13, 7, light ? 0.24 : 0.28);
    quay(g, -half, WELCOME, 0);
    needle(g, -92, -1, 26, 4, 4);
    at(g, -72, -1, 0.7, () => greenhouse(g, 0, 0, 16));
    gardener(g, -48, -1, 0.72, 0, 0);
    at(g, 52, -1, 0.8, () => turbine(g, 0, 0, 1, 0, 0));
    tree(g, 66, -1, 3, ink.coral);
    at(g, 86, -1, 0.66, () => terrarium(g, 0, 0, 1, 0, 0));
    tree(g, 100, -1, 2.2);
  };
  /** A small taxi goes round the assistant's star, behind it and in front of it. */
  const working = (g: Pen, t: number) => {
    const a = (t / ROUND) * TAU;
    const half = (from: number) => {
      for (const [w, colour] of [[2.2, line], [1.4, white], [0.5, `rgb(${ink.teal})`]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(0, 0, 13, 5, 0, from, from + Math.PI);
        g.stroke();
      }
    };
    const taxi = () => at(g, Math.cos(a) * 13, Math.sin(a) * 5, 0.8 + Math.sin(a) * 0.2, () => {
      const way = Math.sin(a) > 0 ? -1 : 1;
      if (!light) glow(g, 0, 0, 7, ink.teal, 0.6);
      at(g, 0, 0, way, () => {
        form(g, "M-4.4 0C-4.4-2.2-2-2.8 0-2.8C2.6-2.8 4.6-1.6 4.8 0C4 1.6-4 1.6-4.4 0Z", white, 0.55);
        form(g, "M.4-2.6C2.4-2.4 3.8-1.6 4.2-.4L.4-.4Z", glass, 0.3);
      });
    });
    g.save();
    g.rotate(-0.3);
    half(Math.PI);
    if (Math.sin(a) <= 0) taxi();
    at(g, 0, 0, 0.86, () => {
      g.rotate(0.3);
      assistantStar(g, look);
    });
    half(0);
    if (Math.sin(a) > 0) taxi();
    g.restore();
  };

  // ── Along the top of the page ──
  const alongStrip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    places(9, w, 24, (x, q, i) => {
      const up = passed(x, tip - 20, 40);
      if (!up || x > w - 58) return;
      if (i % 9 === 4) return at(g, x, 0, up, () => {
        draw(g, "M0 0L0-8", 0.8, white);
        at(g, 0, -8, 0.36, () => {
          for (let k = 0; k < 3; k++) at(g, 0, 0, 1, () => form(g, "M-.8 0C-2-4-1-9 .4-12C1.4-8 1.4-4 .8 0Z", white, 0.9), (k * TAU) / 3 + i);
        });
      });
      const size = (1.1 + q() * 1.5) * up;
      if (q() < 0.4) tree(g, x, 0, size * 1.2, q() < 0.7 ? ink.leaf : ink.coral);
      else bush(g, x, 0, size, q() < 0.8 ? ink.leaf : ink.coral);
    });
    const there = smooth((p - 0.985) / 0.015);
    if (there) at(g, w - 24, 0, there, () => {
      draw(g, "M0 0L0-4", 0.8);
      sign(g, "200 OK", 0, -7, 5);
    });
    at(g, traveller(w, p, 62, 18), -0.6, 0.6, () => {
      plate(g, -25, -11, 50, 11, 5.4, white, 0.8);
      plate(g, -19, -8.6, 38, 4.6, 2, glass, 0.45);
      for (const dx of [-9.4, 0, 9.4]) draw(g, `M${dx} -8.6l0 4.6`, 0.8, white);
      draw(g, "M-21-2L21-2", 1.2, wash(ink.coral, 0.9));
      lamp(g, 24, -5, 1.2, ink.lamp, 1, 12);
    });
  };

  // ── What reading earns ──
  /** A vine that has grown as far down as the last part that is read, with a flower at each. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const reached = Math.max(0, ...rows.filter(({ read }) => read).map(({ y }) => y));
    const lean = phone ? 1.4 : 2.4;
    const at1 = (y: number) => x + Math.sin(y * 0.11) * lean;
    const down = (from: number, to: number, w: number, colour: string) => {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      for (let y = from; y <= to; y += 2) g.lineTo(at1(y), y);
      g.stroke();
    };
    const green = tone(light ? 0.66 : 0.56, ink.leaf);
    down(reached, foot, 0.8, tone(light ? 0.34 : 0.32, ink.shell));
    if (reached) {
      down(-6, reached, phone ? 1 : 1.3, green);
      for (let y = 2, i = 0; y < reached - 4; y += phone ? 12 : 9, i++) {
        if (rows.some((row) => Math.abs(row.y - y) < 8)) continue;
        const side = i % 2 ? 1 : -1;
        at(g, at1(y), y, phone ? 0.7 : 1, () => {
          g.scale(side, 1);
          form(g, "M0 0C1-3.4 4-4.6 6.6-4C6-1.2 3 .8 0 0Z", wash(ink.leaf, i % 3 ? 0.72 : 0.56), 0.35);
        });
      }
    }
    for (const [i, { y, read }] of rows.entries()) {
      const s = phone ? 0.74 : 1;
      at(g, at1(y), y, s, () => {
        disc(g, 0, 0, 6, ground, 0);
        if (!read) {
          // A bud that is still closed.
          disc(g, 0, 0, 2.8, tone(light ? 0.24 : 0.28, ink.leaf), 0.6, 3.6);
          return;
        }
        const colour = [ink.coral, ink.gold, ink.teal][i % 3];
        if (!light) glow(g, 0, 0, 12, colour, 0.4);
        for (let k = 0; k < 6; k++) at(g, 0, 0, 1, () => disc(g, 0, -3.2, 1.7, wash(colour, 0.66), 0.4, 2.6), (k * TAU) / 6 + i);
        disc(g, 0, 0, 1.6, light ? "#fff6d8" : `rgb(${ink.lamp})`, 0.4);
      });
    }
  };
  /** Two boughs that grow round the medal and meet at the top. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    if (!light) glow(g, 0, 0, R + 22, ink.teal, 0.3 * p);
    for (const [w, colour] of [[4.8, line], [3.8, white], [0.9, `rgb(${ink.teal})`]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, R + 2.4, 0, TAU);
      g.stroke();
    }
    const each = 13;
    for (const side of [-1, 1]) for (let i = 0; i < each; i++) {
      const up = smooth(p * (each + 3) - i - 1);
      if (!up) continue;
      const a = side * (Math.PI - 0.46 - (i / each) * 2.5);
      at(g, 0, 0, 1, () => at(g, 0, -R - 3.6, up * 0.56, () => {
        g.scale(-side, 1);
        form(g, "M0 1C1-5 5-8.4 9.6-8.6C9.4-3.4 6 1.6 0 3Z", wash(ink.leaf, 0.7), 0.5);
        form(g, "M0 2C-3-1-3.4-5-1.6-8.4C1-6 1.6-2 0 2Z", wash(ink.leaf, 0.54), 0.45);
        if (i % 4 === 1) disc(g, 3.4, -7.6, 1.9, wash(ink.coral, 0.9), 0.4);
      }), a);
    }
    if (p > 0.6) at(g, 0, R + 9, smooth((p - 0.6) / 0.3), () => sign(g, "LGTM", 0, 0, 6));
  };

  return {
    land,
    onward,
    aloft: { by: ALOFT, under, land: deck },
    shelf: {
      // One quay: the towers, the garden that feeds them and what keeps them level.
      stands: [
        [124, (g) => (mast(g, 0, 0, 1), mast(g, 19, 0, 0.7)), 1.8],
        [-26, towers, 1.06],
        [-100, garden, 1.1],
        [58, post, 1.1],
      ],
      farther: [[HALFWAY, (g) => at(g, -HALFWAY, 0, 1, () => cable(g, 1))], [ISLAND, (g) => at(g, -ISLAND, 0, 1, () => cable(g, 0))], [ISLAND, island], [HALFWAY, halfway]],
      few: [[-22, (g) => greenhouse(g, 0, 0, 17), 1.1]],
      moves: (g, put, t, from) => {
        const turn = (t / PERIOD) * TAU;
        if (isCorner(from)) {
          // The gardener waters what grows beside the glass and has a rest, while a balloon goes up and down over it.
          put(-28 + Math.sin(turn * 2) * 2, (pen) => balloon(pen, 0, -92 + Math.sin(turn * 8) * 5, 1, 0, 0), 0.36);
          return put(12, (pen) => gardener(pen, 0, 0, 1, smooth(Math.sin(turn * 3) * 2), t), 1.1);
        }
        put(124, (pen) => (vanes(pen, 0, 0, 1, turn * 5), vanes(pen, 19, 0, 0.7, turn * 6)), 1.8);
        put(58, (pen) => scales(pen, -0.02 - 0.04 * Math.cos(turn * 5)), 1.1);
        // Whatever the wind holds up, further out than the quay.
        for (const [i, [x, y, size]] of ([[-372, -108, 0.62], [-650, -120, 0.36]] as const).entries())
          if (x > from + THIN) put(x + Math.sin(turn * 2 + i) * 4, (pen) => balloon(pen, 0, y + Math.sin(turn * 8 + i * 2) * 4, 1, 0, 0), size);
        if (AIRSHIP > from + THIN) put(AIRSHIP + Math.sin(turn) * 12, (pen) => things.airship(pen, 0, -150, 1), 0.34);
        const reaches = [ISLAND, HALFWAY].findIndex((end) => from < end - THIN);
        if (reaches >= 0) {
          // To the last island there is room for, and back.
          const along = (0.5 - 0.46 * Math.cos((t / 60) * TAU)) * (2 - reaches) + reaches;
          const [x, y] = along < 1 ? cableAt(0, along) : cableAt(1, along - 1);
          put(x, () => at(g, 0, y + 1, 1, () => cabin(g)));
        }
        // A ferry from the towers to beyond the wind wheels.
        const u = (t / 30 + 0.4) % 1;
        g.globalAlpha = Math.min(1, u * 8, (1 - u) * 8);
        put(8 + u * 184, () => at(g, 0, -96 + Math.sin(u * TAU * 3) * 2, 0.44, () => {
          form(g, "M-14-4C-14-7-9-8-5-8.4C-3-13 5-14 9-9C13-8.4 15-7 15-4.4C15-1.4 9-.6 0-.6C-9-.6-14-1.4-14-4Z", white, 1);
          form(g, "M-3.4-8.2C-1.6-12 5-12.6 7.8-8.8C4-8-1-7.8-3.4-8.2Z", glass, 0.7);
          lamp(g, 15, -4.4, 1.4, ink.lamp, 1, 12);
        }));
        g.globalAlpha = 1;
      },
    },
    library: {
      // Where seeds are kept: one glass for each, and somebody who waters them.
      stands: [[-82, (g) => greenhouse(g, 0, 0, 27), 1.5], [-26, (g) => gardener(g, 0, 0, 1, 0, 0), 1.15], [14, (g) => terrarium(g, 0, 0, 1, 0, 0), 1.4], [72, (g) => (tree(g, 0, -1.4, 13), bush(g, 16, 0, 4, ink.coral)), 1.8]],
    },
    calendar: {
      // The first balloon of the morning, and the wind it waits for.
      stands: [[-70, (g) => (needle(g, 0, 0, 74, 8, 8), tree(g, 15, 0, 4.4, ink.coral)), 1.1], [18, (g) => balloon(g, 0, 0, 1, 0, 0), 2.1], [58, (g) => gardener(g, 0, 0, 1, 0, 0), 1.6], [104, (g) => (turbine(g, 0, 0, 1, 0, 0), turbine(g, -17, 0, 0.7, 0, 0.4)), 1.8]],
    },
    facts: [
      (g) => (terrarium(g, 0, 0, 1.7, 0, 0), bush(g, 24, 0, 3, ink.coral)),
      (g) => (turbine(g, 6, 0, 1.4, 0, 0), tree(g, -14, 0, 5.4), bush(g, -23, 0, 2.6, ink.coral)),
      (g) => (at(g, 0, 0, 0.58, () => towers(g))),
    ],
    perch: (g) => {
      at(g, -8, 0, 1.24, () => balloon(g, 0, 0, 1.3, 0, 0));
      gardener(g, -58, 0, 1.5, 0, 0);
      at(g, -106, 0, 0.94, () => greenhouse(g, 0, 0, 22));
      for (const [x, r] of [[8, 3], [15, 4], [-80, 2.6]]) bush(g, x, 0.4, r, x === 15 ? ink.coral : ink.leaf);
    },
    panel: (g, { w, r }) => {
      strip(g, r + 46, 72);
      strip(g, w - r - 30, 46);
      for (const [x, k] of [[r + 22, 2.2], [r + 29, 3], [r + 37, 2], [w - r - 24, 2.4], [w - r - 17, 1.7]]) bush(g, x, -1, k, k === 2 || k === 1.7 ? ink.coral : ink.leaf);
    },
    key: (g, w, index) => {
      const x = index % 2 ? w - 8 : 8;
      at(g, x, 0.4, index % 2 ? -1 : 1, () => {
        form(g, "M0 0C.6-3 3-4.8 6-4.8C5.8-1.8 3.4.4 0 0Z", wash(ink.leaf, 0.7), 0.4);
        form(g, "M0 0C-2.6-.6-4-2.4-4.2-4.6C-1.6-4.4 0-2.6 0 0Z", wash(index % 3 ? ink.leaf : ink.coral, 0.6), 0.4);
      });
    },
    lost,
    welcome,
    working,
    strip: alongStrip,
    parts,
    medal,
  };
}
