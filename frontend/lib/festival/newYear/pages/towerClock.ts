import type { MakeOwnPage } from "../../costume";
import { edgeLight } from "../../edgeLight";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

/** The great dial, seen from behind, so everything on it is the wrong way round. It is the only lamp up here. */
const DIAL = { x: 156, y: -57, r: 45 };
/** Where its light falls: across the wall and the board, down to the left. The round window lies there a second time, long and slanting. */
const PATCH = { x: -26, y: -40, rx: 104, ry: 45, lean: -0.16 };
/** The year on its board, and the pulley over the last of its numbers. */
const BOARD = { x: -78, y: -80, w: 23, h: 32 };
const LAST = BOARD.x + 3.5 * BOARD.w + 2;
const SLOT = BOARD.y + BOARD.h / 2 + 2;
const GROUND = -3;
const LOW = GROUND - 13;
/** Seconds: the new number goes up, it strikes twelve, and all the colours of the night come through the glass. Then the cloth is drawn, and a year goes by. Behind it the old number comes down and goes to all the others, and before a new one is fetched the cloth opens on an empty place. */
const DAY = { up: 1, up2: 8, twelve: 11, over: 25, draws: 28.6, down: 40.6, takes: 45.8, lifts: 46.8, crate: 48.8, drops: 49.4, shuts: 50.4, opens: 50.8, fetches: 51.6, finds: 53, turns: 53.8, there: 57, stands: 57.8, back: 58.8 };
/** The hands fly while the cloth is drawn: that is the year. */
const YEAR = { from: 29.4, to: 37.6, minutes: 710 };
/** The rack with all the numbers in it, so many of each that nobody sees when one is gone. */
const RACK = { x: -142, w: 48, h: 47 };
/** The box for those that are over. */
const CRATE = { x: -52, w: 30, h: 21 };
const WINCH = -8;
const [CARRIER, WINDER] = [25, 25];

/** Changelog: up in the clock tower one number of the year is changed. Only one, but everybody down there is waiting for it. */
export const towerClock: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, somebody, pool, words } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.66 * k);
  const brass = (k = 1) => c(ink.gold, 0.95 * k, 0.8 * k);
  const DARK: Rgb = pick([88, 92, 160], [12, 10, 42]);
  const LAMP: Rgb = pick([255, 250, 230], [255, 224, 158]);
  const GLASS: readonly Rgb[] = [ink.rose, ink.blue, ink.mint, ink.gold];
  const works = { coat: ink.blue, legs: ink.iron, hat: "cap", hatInk: ink.iron, apron: ink.cream } as const;
  const helps = { coat: ink.rose, legs: ink.black, hair: [150, 70, 44] as Rgb, hat: "bun", scarf: ink.gold } as const;
  const oldest = { coat: ink.mint, legs: ink.iron, hair: [206, 208, 216] as Rgb, hat: "cap", hatInk: ink.plum } as const;
  const inLight = edgeLight();

  // ── The room under the bells ──
  const wall = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -126, 0, GROUND);
    G.addColorStop(0, c(pick(mix(ink.stone, ink.blue, 0.3), [62, 60, 122]), 0.72, 0.6));
    G.addColorStop(1, c(pick(mix(ink.stone, ink.plum, 0.24), [92, 78, 132]), 0.66, 0.66));
    box(g, from, -126, RIGHT - from, 126 + GROUND, G);
    const q = seeded(9);
    // Large stones: only some of them are to be seen, as on every old wall.
    for (let y = -122, row = 0; y < GROUND; y += 9.4, row++) for (let x = FARTHEST + (row % 2) * 11; x < RIGHT; x += 22) {
      const [k, long] = [q(), 18 + q() * 3];
      if (x < from - 22 || k > 0.46) continue;
      plate(g, x, y, long, 8, 1, shine(k < 0.2 ? DARK : [220, 210, 240], pick(0.13, k < 0.2 ? 0.3 : 0.07)), 0);
      draw(g, `M${x + 0.6} ${y + 0.4}l${long - 1.4} 0`, 0.5, shine([255, 246, 226], pick(0.5, 0.1)));
    }
    box(g, from, GROUND, RIGHT - from, 8, wood(0.86));
    for (let x = FARTHEST; x < RIGHT; x += 26) if (x > from) box(g, x, GROUND, 0.6, 5, shine(DARK, 0.5));
    box(g, from, GROUND, RIGHT - from, 0.7, shine([255, 236, 200], pick(0.5, 0.3)));
  };
  const beams = (g: Pen, from: number) => {
    for (const x of [-190, -350, -510, -670, -830]) if (x > from) {
      box(g, x, -126, 9, 126 + GROUND, wood(0.8));
      box(g, x + 7.4, -126, 1.6, 126 + GROUND, shine([255, 226, 170], pick(0.4, 0.24)));
      form(g, `M${x + 9} -84L${x + 40} -118L${x + 46} -118L${x + 9} -76Z`, wood(0.72), 0.5);
    }
    box(g, from, -120, RIGHT - from, 6, wood(0.8));
    box(g, from, -114.6, RIGHT - from, 1.4, shine(DARK, 0.5));
  };

  // ── The dial ──
  const HOURS = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  const round = (r: number) => `M${DIAL.x - r} ${DIAL.y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
  const iron = light ? "rgb(66,70,96)" : "rgb(48,38,66)";
  const [HUB, INNER, GLASSED] = [0.13, 0.52, 0.94];
  /** The panes between the spokes, in a circle of size 1: the inner ones and the outer ones have other colours, and with every stroke each takes that of its neighbour. */
  const panes = (g: Pen, strike: number, alpha: number) => {
    for (let i = 0; i < 12; i++) for (const [ring, r1, r2] of [[0, HUB, INNER], [1, INNER, GLASSED]] as const) {
      const [a, b] = [(i / 12) * TAU, ((i + 1) / 12) * TAU];
      g.beginPath();
      g.arc(0, 0, r2, a, b);
      g.arc(0, 0, r1, b, a, true);
      g.closePath();
      g.fillStyle = shine(GLASS[(i + strike + ring * 2) % 4], alpha);
      g.fill();
    }
  };
  const lattice = (g: Pen, width: number, colour: string) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    for (const r of [HUB, INNER, GLASSED]) (g.beginPath(), g.arc(0, 0, r, 0, TAU), g.stroke());
    for (let i = 0; i < 12; i++) {
      const [cos, sin] = [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)];
      g.beginPath();
      g.moveTo(cos * HUB, sin * HUB);
      g.lineTo(cos * GLASSED, sin * GLASSED);
      g.stroke();
    }
  };
  const dial = (g: Pen) => {
    const { x, y, r } = DIAL;
    pool(g, x - 4, GROUND + 1, 60, DARK, pick(0.3, 0.6), 4);
    if (!light) glow(g, x, y, 92, [255, 214, 150], 0.4);
    disc(g, x, y, r + 5, c(ink.iron, 0.94, 0.5), 0.6);
    disc(g, x, y, r + 2.6, c(ink.iron, 0.8, 0.36), 0.4);
    const G = g.createRadialGradient(x + 6, y - 8, 4, x, y, r);
    G.addColorStop(0, light ? "rgb(255,253,246)" : "rgb(255,248,224)");
    G.addColorStop(1, light ? "rgb(222,232,244)" : "rgb(250,210,140)");
    disc(g, x, y, r, G, 0.5);
    // The town outside comes through the glass as a shadow.
    inside(g, round(r), () => {
      const q = seeded(3);
      for (let v = x - r; v < x + r; ) {
        const [w, h] = [6 + q() * 8, 8 + q() * 14];
        form(g, `M${v} ${y + r}L${v} ${y + r - h}L${v + w / 2} ${y + r - h - (q() < 0.4 ? 7 : 2)}L${v + w} ${y + r - h}L${v + w} ${y + r}Z`, shine(pick([120, 130, 180], [120, 70, 90]), pick(0.24, 0.34)), 0);
        v += w;
      }
    });
  };
  const figures = (g: Pen) => {
    const { x, y, r } = DIAL;
    at(g, x, y, 1, () => {
      g.scale(-1, 1);
      at(g, 0, 0, r, () => lattice(g, 0.017, iron));
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const inner = r - (i % 5 ? 3 : 5);
        draw(g, `M${(Math.sin(a) * (r - 0.6)).toFixed(2)} ${(-Math.cos(a) * (r - 0.6)).toFixed(2)}L${(Math.sin(a) * inner).toFixed(2)} ${(-Math.cos(a) * inner).toFixed(2)}`, i % 5 ? 0.5 : 1.1, iron);
      }
      HOURS.forEach((name, i) => {
        const a = (i / 12) * TAU;
        at(g, Math.sin(a) * (r - 12), -Math.cos(a) * (r - 12), 1, () => pens.label(g, name, 0, 0, 9, iron, "700 {} ui-serif, Georgia, serif"), a);
      });
    });
  };

  // ── Its light ──
  /** Sheets that are painted once: the dark that lies on everything the dial does not reach, and the light in it, plain and as a church window. */
  const FINE = 2;
  const AREA = { x: -330, y: -126, w: 560, h: 132 };
  const sheet = (paint: (g: Pen) => void) => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: AREA.w * FINE, height: AREA.h * FINE });
    const pen = canvas.getContext("2d")!;
    pen.scale(FINE, FINE);
    pen.translate(-AREA.x, -AREA.y);
    paint(pen);
    return canvas;
  };
  const put = (g: Pen, canvas: HTMLCanvasElement) => g.drawImage(canvas, AREA.x, AREA.y, AREA.w, AREA.h);
  /** Inside, one unit is the size of the light on the wall. */
  const onPatch = (g: Pen, size: number, content: () => void) => {
    g.save();
    g.translate(PATCH.x, PATCH.y);
    g.transform(1, PATCH.lean, 0, 1, 0, 0);
    g.scale(PATCH.rx * size, PATCH.ry * size);
    content();
    g.restore();
  };
  /** The way from the glass to there, through the dust of a hundred years. */
  const BEAM = `M${DIAL.x - 12} ${DIAL.y - DIAL.r}L${PATCH.x + 6} ${PATCH.y - PATCH.ry - 1}L${PATCH.x - 40} ${PATCH.y + PATCH.ry + 6}L${DIAL.x - 22} ${DIAL.y + DIAL.r - 5}Z`;
  const softEdge = (g: Pen) => {
    g.globalCompositeOperation = "destination-in";
    onPatch(g, 1.02, () => {
      const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [share, k] of [[0, 1], [0.86, 0.94], [1, 0]] as const) G.addColorStop(share, `rgba(0,0,0,${k})`);
      g.fillStyle = G;
      g.fillRect(-6, -6, 12, 12);
    });
    // The further to the left, the weaker.
    const far = g.createLinearGradient(PATCH.x - PATCH.rx, 0, PATCH.x + PATCH.rx, 0);
    far.addColorStop(0, "rgba(0,0,0,.34)");
    far.addColorStop(0.7, "rgba(0,0,0,1)");
    box(g, AREA.x, AREA.y, AREA.w, AREA.h, far);
  };
  const dust = (g: Pen, tint: Rgb, k: number) => {
    const G = g.createLinearGradient(DIAL.x - 20, 0, PATCH.x - 40, 0);
    for (const [share, a] of [[0, k], [0.4, k * 0.5], [1, 0]] as const) G.addColorStop(share, shine(tint, a));
    form(g, BEAM, G, 0);
  };
  const lit = sheet((g) => {
    onPatch(g, 1, () => {
      g.fillStyle = shine(LAMP, pick(0.62, 0.3));
      g.fillRect(-1.2, -1.2, 2.4, 2.4);
      // The bars of the window are soft by the time they get here.
      g.globalCompositeOperation = "destination-out";
      for (const width of [0.09, 0.06, 0.035]) lattice(g, width, "rgba(0,0,0,.26)");
      g.globalCompositeOperation = "source-over";
    });
    softEdge(g);
  });
  const way = sheet((g) => dust(g, LAMP, pick(0.5, 0.26)));
  /** One for each stroke of four: then the colours are where they began. */
  const church = [0, 1, 2, 3].map((strike) => ({
    wall: sheet((g) => {
      onPatch(g, 1, () => {
        panes(g, strike, pick(0.5, 0.56));
        g.globalCompositeOperation = "destination-out";
        for (const width of [0.09, 0.06, 0.035]) lattice(g, width, "rgba(0,0,0,.3)");
      });
      softEdge(g);
    }),
    beam: sheet((g) => dust(g, GLASS[strike], pick(0.3, 0.3))),
  }));
  /** By night most of the room is only guessed. */
  const gloom = sheet((g) => {
    box(g, AREA.x, AREA.y, AREA.w, AREA.h, shine(pick([120, 124, 190], [14, 12, 46]), pick(0.16, 0.56)));
    g.globalCompositeOperation = "destination-out";
    onPatch(g, 1.12, () => {
      const G = g.createRadialGradient(0, 0, 0.3, 0, 0, 1);
      G.addColorStop(0, "rgba(0,0,0,.94)");
      G.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = G;
      g.fillRect(-1, -1, 2, 2);
    });
    glow(g, DIAL.x, DIAL.y, 104, [0, 0, 0], 1);
    disc(g, DIAL.x, DIAL.y, DIAL.r + 5, "rgb(0,0,0)", 0);
  });

  // ── What stands about ──
  const cog = (g: Pen, x: number, y: number, r: number, n: number, turn: number, colour: string) => at(g, x, y, 1, () => {
    let d = "";
    for (let i = 0; i < n; i++) for (const [k, out] of [[0, r - 2], [0.18, r + 1.4], [0.5, r + 1.4], [0.68, r - 2]] as const) {
      const a = ((i + k) / n) * TAU;
      d += `${d ? "L" : "M"}${(Math.cos(a) * out).toFixed(2)} ${(Math.sin(a) * out).toFixed(2)}`;
    }
    const hole = r * 0.66;
    form(g, `${d}ZM${hole} 0A${hole} ${hole} 0 1 0 ${-hole} 0A${hole} ${hole} 0 1 0 ${hole} 0Z`, colour, 0.5);
    for (let i = 0; i < 5; i++) draw(g, `M0 0L${(Math.cos((i / 5) * TAU) * hole).toFixed(2)} ${(Math.sin((i / 5) * TAU) * hole).toFixed(2)}`, 1.9, colour);
    disc(g, 0, 0, r * 0.2, colour, 0.5);
  }, turn);
  /** `k` is how much of its colour is to be seen: only the new one has all of it. */
  const number = (g: Pen, x: number, y: number, what: string, tint: Rgb, k = 1, shines = 0) => {
    if (!light && shines) glow(g, x, y, 28, mix(tint, ink.lamp, 0.5).map(Math.round), 0.7 * shines);
    plate(g, x - 9.4, y - 13, 18.8, 26, 1.6, c(tint, 0.6 + 0.36 * k, 0.3 + 0.56 * k), 0.6);
    draw(g, `M${x + 8.6} ${y - 11.6}l0 23`, 0.7, shine([255, 244, 214], pick(0.6, 0.6) * k));
    plate(g, x - 7.6, y - 11.2, 15.2, 22.4, 1, "rgba(0,0,0,0)", 0.5);
    words(g, what, x, y + 0.6, 21, light ? "#fffaf0" : `rgb(${mix([170, 160, 190], [255, 250, 236], k).map(Math.round)})`, 900);
    for (const v of [-7, 7]) disc(g, x + v, y - 10.8, 0.6, brass(0.6 + 0.4 * k), 0.2);
  };
  /** The three that stay where they are. */
  const quiet = (g: Pen) => ["2", "0", "2"].forEach((what, i) => number(g, BOARD.x + (i + 0.5) * BOARD.w + 2, SLOT, what, [ink.rose, ink.blue, ink.mint][i], pick(0.92, 0.58)));
  /** `up` is how far they look out over the edge: they do not like to be shut in. */
  const crate = (g: Pen, x: number, old: readonly string[], up = 1, open = 1, last?: () => void) => {
    const { w, h } = CRATE;
    pool(g, x - 8, GROUND + 1, 28, DARK, pick(0.4, 0.6), 3);
    // Its lid leans behind it when it is open.
    if (open > 0) at(g, x - w / 2, GROUND - h, 1, () => plate(g, 0, -1.4, w + 1, 2.4, 0.4, wood(1), 0.5), -1.9 * open);
    if (up > 0) for (const [i, what] of old.entries()) at(g, x - 8 + i * 8, GROUND - 11.4 - up * (13.4 - (i % 2) * 2.4), 0.72, () => number(g, 0, 0, what, [ink.slate, ink.plum, ink.brick][i], 0.4), (i - 1) * 0.16 * up);
    last?.();
    plate(g, x - w / 2, GROUND - h, w, h + 0.4, 0.6, wood(0.9), 0.5);
    for (const v of [-15, -5.6]) draw(g, `M${x - w / 2} ${GROUND + v}l${w} 0`, 0.4);
    words(g, "OLD YEARS", x, GROUND - 10.2, 4.7, c(ink.cream, 1, 0.8));
    if (open <= 0) plate(g, x - w / 2 - 0.6, GROUND - h - 2, w + 1.2, 2.6, 0.4, wood(1), 0.5);
  };
  const rack = (g: Pen) => {
    const { x, w, h } = RACK;
    pool(g, x + w / 2 - 14, GROUND + 1, 42, DARK, pick(0.4, 0.6), 3);
    plate(g, x, GROUND - h, w, h, 1, wood(0.6), 0.6);
    for (const [row, y] of [GROUND - h / 2 - 1, GROUND - 2].entries()) for (let i = 0; i < 3; i++) for (const back of [1, 0]) {
      at(g, x + 8.6 + i * 15.2 + back * 1.4, y - 10 - back, 0.72, () => number(g, 0, 0, String((5 + row * 3 + i) % 10), [ink.rose, ink.blue, ink.gold, ink.mint, ink.plum, ink.gold][row * 3 + i], pick(0.7, 0.3)));
    }
    for (const y of [GROUND - h / 2 - 1, GROUND - 2]) plate(g, x, y, w, 2.4, 0.3, wood(0.9), 0.4);
    box(g, x + w - 1.2, GROUND - h + 1, 1.2, h - 2, shine([255, 222, 160], pick(0.5, 0.5)));
    plate(g, x - 2, GROUND - h - 2.4, w + 4, 3, 0.5, wood(1), 0.4);
  };
  const bell = (g: Pen, x: number, y: number, s: number, turn: number) => at(g, x, y, s, () => {
    box(g, -12, -3, 24, 4, wood(0.9));
    disc(g, turn * -14, 25, 2.2, c(ink.iron, 0.95, 0.6), 0.4);
    form(g, "M-4 1C-7 4-7.6 12-8.4 17C-8.8 20-11 22-12 23.6L12 23.6C11 22 8.8 20 8.4 17C7.6 12 7 4 4 1Z", brass(0.72), 0.6);
    form(g, "M4 1C7 4 7.6 12 8.4 17C8.8 20 11 22 12 23.6L8 23.6C6.4 20 5.6 8 2.4 1Z", shine([255, 238, 190], pick(0.6, 0.5)), 0);
    draw(g, "M-8.6 16.6L8.6 16.6M-10.6 21L10.6 21", 0.6, shine([70, 36, 40], 0.5));
  }, turn);
  const owl = (g: Pen, x: number, y: number, shut: boolean, startled: number) => at(g, x, y, 1, () => {
    const coat = c([150, 118, 106], 0.95, 0.64);
    form(g, `M-5 0C${-7 - startled * 1.6}-6-5-13 0-13.4C5-13 ${7 + startled * 1.6}-6 5 0Z`, coat, 0.5);
    form(g, "M-4.6-11L-4.4-15.4L-1.4-13ZM4.6-11L4.4-15.4L1.4-13Z", coat, 0.4);
    for (const v of [-2.2, 2.2]) {
      disc(g, v, -9.6, 2.1 + startled * 0.3, c(ink.cream, 0.98, 0.9), 0.4);
      if (shut) draw(g, `M${v - 1.3}-9.6l2.6 0`, 0.7, "rgb(50,40,50)");
      else disc(g, v, -9.6, 1, "rgb(40,32,44)", 0);
    }
    form(g, "M-.8-8.4L.8-8.4L0-6.4Z", c(ink.gold, 0.98, 0.9), 0.2);
    for (const [a, b] of [[-1.6, -5], [1.6, -5], [0, -3]]) draw(g, `M${a} ${b}q.8 1 1.6 0`, 0.4);
  });

  /** How many minutes it still is to twelve, when the minute of the reader is `t` seconds old. */
  const minutesTo = (t: number) => {
    if (t < DAY.twelve) return 1.5 * (1 - t / DAY.twelve);
    const past = -((Math.min(t, YEAR.from) - DAY.twelve) / (YEAR.from - DAY.twelve)) * 3.4;
    if (t < YEAR.from) return past;
    const end = 5 - 720;
    const u = (t - YEAR.from) / (YEAR.to - YEAR.from);
    if (u < 1) return past + (end - past) * (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2);
    return end - 3.5 * ((t - YEAR.to) / (60 - YEAR.to));
  };

  return {
    beside: {
      view: (g, from) => {
        wall(g, from);
        beams(g, from);
        // The board. Three of its numbers stay.
        const { x, y, w, h } = BOARD;
        form(g, `M${x - 12} ${y}L${x - 6} ${y - 4}L${x - 6} ${y + h + 9}L${x + w * 4 + 6} ${y + h + 9}L${x + w * 4} ${y + h + 14}L${x - 12} ${y + h + 14}Z`, shine(DARK, pick(0.22, 0.4)), 0);
        plate(g, x - 6, y - 5, w * 4 + 16, h + 14, 1.6, wood(0.96), 0.6);
        box(g, x - 2, y - 1, w * 4 + 8, h + 6, light ? "rgb(104,104,146)" : "rgb(36,32,70)");
        quiet(g);
        draw(g, `M${x + 6} ${y - 5}L${x + 6} -115M${x + w * 4 - 2} ${y - 5}L${x + w * 4 - 2} -115`, 0.9, c(ink.iron, 0.9, 0.8));
        // Further back stand the works of older clocks, and nobody winds them.
        for (const [xx, r, n] of [[-252, 26, 22], [-404, 32, 26], [-560, 24, 20], [-720, 30, 24]] as const) if (xx + r > from) {
          cog(g, xx, -56, r, n, 0.2, c(ink.gold, 0.5, 0.26));
          cog(g, xx + r + 8, -56 + r * 0.7, r * 0.46, Math.round(n / 2), 0.1, c(ink.brick, 0.5, 0.26));
        }
        for (const [xx, old] of [[-300, ["1", "4", "7"]], [-470, ["3", "6", "0"]], [-630, ["8", "8", "1"]]] as const) if (xx > from) crate(g, xx, old);
        // Where the pendulum goes down through the floor.
        box(g, 78, GROUND, 26, 5, light ? "rgb(96,84,124)" : "rgb(16,14,36)");
        put(g, gloom);
        if (from < AREA.x) box(g, from, AREA.y, AREA.x - from, AREA.h, shine(pick([120, 124, 190], [14, 12, 46]), pick(0.16, 0.56)));
        // The shaft that turns the hands goes in behind the glass.
        draw(g, `M91.6 -45L${DIAL.x - DIAL.r + 4} -47`, 2.4);
        draw(g, `M91.6 -45L${DIAL.x - DIAL.r + 4} -47`, 1.5, brass(0.7));
        dial(g);
      },
      moves: (g, t, from) => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const struck = smooth((t - DAY.twelve) / 0.5) * (1 - smooth((t - DAY.over) / 3));
        const strikes = (t - DAY.twelve) / 1.1;
        const ringing = smooth(strikes * 3) * (1 - smooth((strikes - 12) / 2));

        // ── The light, and what twelve makes of it ──
        g.save();
        g.globalAlpha = 1 - struck * 0.86;
        put(g, lit);
        put(g, way);
        if (struck > 0) {
          const now = Math.max(0, strikes);
          const [step, into] = [Math.floor(now), smooth((now % 1) * 3)];
          for (const [which, k] of [[step + 3, 1 - into], [step, into]] as const) {
            const one = church[which % 4];
            g.globalAlpha = struck * k;
            put(g, one.wall);
            put(g, one.beam);
            at(g, DIAL.x, DIAL.y, DIAL.r, () => {
              g.scale(-1, 1);
              panes(g, which % 4, pick(0.5, 0.62));
            });
          }
          // On the three numbers it is only half as strong: the year has to be read above all now.
          g.globalAlpha = 0.5 * struck;
          quiet(g);
        }
        g.restore();
        // Out there it crackles. Up here one only sees it on the glass.
        if (struck > 0.02) inside(g, round(DIAL.r - 3), () => {
          for (let i = 0; i < 7; i++) {
            const u = (t - DAY.twelve - 0.6 - i * 2.1) / 2;
            if (u <= 0 || u >= 1) continue;
            const q = seeded(i + 60);
            const [rx, ry] = [DIAL.x + (q() - 0.5) * 52, DIAL.y - 26 + q() * 26];
            glow(g, rx, ry, 20, [255, 252, 236], 0.8 * (1 - u) * smooth(u * 9));
            for (let k = 0; k < 26; k++) {
              const [a, far, late] = [q() * TAU, (4 + q() * 12) * (1 - (1 - u) ** 2), q()];
              const spark = Math.max(0, Math.sin((u * 3 + late) * TAU)) * (1 - u);
              if (spark > 0.1) disc(g, rx + Math.cos(a) * far, ry + Math.sin(a) * far + u * u * 4, 0.9 * spark, light ? shine(GLASS[i % 4], 0.95) : "rgba(255,255,246,.96)", 0);
            }
          }
        });
        figures(g);

        // ── The works: they go on once a second ──
        const second = Math.floor(t) + smooth(((t % 1) - 0.7) / 0.3);
        const turn = (second / 60) * TAU;
        cog(g, 74, -70, 16, 16, turn * 3, brass(0.8));
        cog(g, 91.6, -45, 12, 12, -turn * 4 + 0.13, c(ink.brick, 0.92, 0.6));
        at(g, 91.6, -45, 1, () => {
          draw(g, "M0 0L0 40", 1.4, brass(0.9));
          disc(g, 0, 35, 5.4, brass(0.9), 0.5);
          disc(g, 1.6, 33.4, 1.5, "rgba(255,255,255,.7)", 0);
        }, beat(30) * 0.17);
        at(g, DIAL.x, DIAL.y, 1, () => {
          g.scale(-1, 1);
          const hand = (long: number, width: number, a: number, k: number) => at(g, 0, 0, 1, () => form(g, `M${-width} 5L${-width * 0.7} ${-long * 0.7}L0 ${-long}L${width * 0.7} ${-long * 0.7}L${width} 5Z`, shine(pick([54, 52, 76], [44, 32, 58]), k), 0), a);
          // While the year goes by, the long hand is only a shadow of itself.
          const fast = smooth(Math.abs(minutesTo(t + 0.04) - minutesTo(t - 0.04)) / 3);
          for (let i = 0; i < 5; i++) if (i === 0 || fast > 0.05) hand(39, 1.8, (-minutesTo(t - i * 0.022) / 60) * TAU, i === 0 ? 1 - fast * 0.6 : fast * (0.34 - i * 0.06));
          hand(26, 2.6, (-minutesTo(t) / 720) * TAU, 1);
          disc(g, 0, 0, 3.4, brass(), 0.5);
        });

        // ── One number less, one number more ──
        const rises = smooth((t - DAY.up) / (DAY.up2 - DAY.up));
        const sinks = smooth((t - DAY.down) / 5);
        const isNew = t < DAY.draws + 3.4;
        draw(g, `M${LAST - 6} -110L${LAST + 6} -110`, 1.4, c(ink.iron, 0.94, 0.8));
        disc(g, LAST, -109, 4, wood(1), 0.5);
        const y7 = LOW + (SLOT - LOW) * rises;
        const y6 = SLOT + (LOW - SLOT) * sinks;
        const hook = isNew ? y7 : t < DAY.lifts ? y6 : LOW;
        const taut = c(ink.cream, 0.7, 0.62);
        draw(g, `M${LAST} -109L${LAST} ${hook - 13}`, 0.8, taut);
        draw(g, `M${LAST - 3.6} -108L${WINCH + 1} ${GROUND - 13}`, 0.7, taut);
        const glows = Math.max(0.24 * rises * (1 - smooth((t - DAY.draws) / 2)), struck);
        // The winch, and the one who turns it.
        const cranks = (t > DAY.down && t < DAY.down + 5) || (t > DAY.up && t < DAY.up2);
        const crank = cranks ? t * TAU * 0.9 : TAU * 0.9;
        const [wx, wy] = [WINCH + 1, GROUND - 13];
        const [gx, gy] = [wx - 1 + Math.cos(crank) * 3.6, wy + Math.sin(crank) * 3.6];
        pool(g, WINCH - 14, GROUND + 1, 24, DARK, pick(0.4, 0.6), 2.6);
        plate(g, WINCH - 3, GROUND - 14, 9, 14, 0.8, c(ink.iron, 0.9, 0.6), 0.5);
        disc(g, wx, wy, 3, wood(1), 0.5);
        const awe = struck * smooth((t - DAY.twelve - 0.4) / 0.6);
        /** They all stand in the light of the dial, whatever colour it has. */
        const byDial = (tint: Rgb, side: 1 | -1 = 1) => ({ lamp: mix(LAMP, tint, struck * 0.5), dark: DARK, side, wide: 0.9, edge: pick(0.55, 0.95), shade: pick(0.12, 0.4), wash: 0.2 });
        rack(g);

        // From the winch to the board, to the box, to the rack and back again.
        const [home, under, byCrate, byRack] = [WINCH - 11, LAST - 13, CRATE.x + 14, RACK.x + RACK.w + 8];
        const steps = [[0, home], [DAY.takes, home], [DAY.lifts, under], [DAY.lifts + 0.6, under], [DAY.crate, byCrate], [DAY.fetches, byCrate], [DAY.finds, byRack], [DAY.turns + 0.4, byRack], [DAY.there, under], [DAY.stands, under], [DAY.back, home], [60, home]] as const;
        const next = Math.max(1, steps.findIndex(([when]) => when > t));
        const [[t1, from1], [t2, to2]] = [steps[next - 1], steps[next]];
        const share = (t - t1) / (t2 - t1);
        const hx = from1 + (to2 - from1) * (share * 0.6 + smooth(share) * 0.4);
        const side = 1 - 2 * smooth((t - DAY.lifts - 0.3) / 0.4) + 2 * smooth((t - DAY.turns) / 0.4);
        const [over, falls] = [smooth((t - DAY.crate + 0.2) / 0.5) * (1 - smooth((t - DAY.shuts) / 0.5)), smooth((t - DAY.drops) / 0.7)];
        const [holds6, holds7] = [t > DAY.lifts && t < DAY.shuts, t > DAY.finds];
        const shuts = smooth((t - DAY.shuts) / 0.4) * (1 - smooth((t - DAY.fetches) / 0.3));
        const finds = smooth((t - DAY.finds + 0.5) / 0.4) * (1 - smooth((t - DAY.turns) / 0.4));
        const near = cranks ? 1.02 + Math.sin(crank) * -0.2 : 1.02 + awe * (0.7 + 0.12 * beat(56)) + over * (0.62 - 0.5 * falls) - shuts * 0.2 + finds * 0.4;
        const [reach, handY] = handOf(WINDER, 1.04);
        const carried = [hx + side * (reach + 5.4), GROUND + handY + 2 - over * 18] as const;

        // The box is shut nearly always: they only look out when somebody comes to them.
        const open = smooth((t - DAY.crate + 1.2) / 0.3) * (1 - smooth((t - DAY.shuts) / 0.6));
        const six = () => holds6 && t > DAY.drops && at(g, CRATE.x + (1 - falls) * (carried[0] - CRATE.x), carried[1] + (GROUND - 9 - carried[1]) * falls, 0.9 - 0.18 * falls, () => number(g, 0, 0, "6", ink.gold, pick(0.8, 0.6)));
        crate(g, CRATE.x, ["9", "5", "8"], open * (1 + 0.16 * Math.sin(open * Math.PI)), open, six);
        if (isNew) number(g, LAST, y7, "7", ink.gold, 1, glows);
        else if (t < DAY.lifts) number(g, LAST, y6, "6", ink.gold, pick(0.8, 0.6));
        else if (holds6 && t < DAY.drops) {
          const held = smooth((t - DAY.lifts) / 0.4);
          at(g, LAST + (carried[0] - LAST) * held, LOW + (carried[1] - LOW) * held, 1 - 0.1 * held, () => number(g, 0, 0, "6", ink.gold, pick(0.8, 0.6)));
        } else if (holds7) {
          // It comes out of the rack, where the next one is already behind it, and is set down under the pulley.
          const [taken, down] = [smooth((t - DAY.finds) / 0.6), smooth((t - DAY.there) / 0.7)];
          const slot = [RACK.x + 39, GROUND - RACK.h / 2 - 11] as const;
          const [fx, fy] = [slot[0] + (carried[0] - slot[0]) * taken, slot[1] + (carried[1] - slot[1]) * taken];
          at(g, fx + (LAST - fx) * down, fy + (LOW - fy) * down, 0.72 + 0.18 * taken + 0.1 * down, () => number(g, 0, 0, "7", ink.gold, 1));
        }
        pool(g, hx - 12, GROUND + 1, 24, DARK, pick(0.4, 0.6), 2.6);
        inLight(g, [hx - 24, -52, 48, 54], (p) => somebody(p, hx, GROUND, (side < 0 ? -1 : 1) * WINDER, works, { near, far: 0.86 + awe * 0.9 + over * (0.5 - 0.4 * falls), lean: cranks ? 0.02 + Math.sin(crank) * 0.01 : shuts * 0.04, step: from1 === to2 ? 0.12 : Math.abs(beat(66)) * 0.8 }), byDial(ink.blue));
        draw(g, `M${wx} ${wy}L${gx} ${gy}`, 1.4, brass());

        // Whoever steadies it from the other side, and has a look at the time in between.
        const steadies = Math.max(1 - smooth((t - DAY.up - 0.4) / 0.6), smooth((t - DAY.down - 4) / 0.6) * (1 - smooth((t - DAY.lifts) / 0.5)), smooth((t - DAY.there - 0.2) / 0.5));
        const px = LAST + 13 + 12 * smooth((t - 2.6) / 2) * (1 - smooth((t - 40) / 2));
        const looksUp = t > DAY.up && t < DAY.twelve ? 1 : 0;
        const waits = t > 50 && t < 55.6;
        const pose = { near: 0.5 + steadies * 0.54 + (1 - steadies) * looksUp * 0.9 + awe * (1.2 + 0.1 * beat(60)) + (waits ? 0.9 : 0), far: 0.3 + steadies * 0.56 + awe * 1.3, step: (t > 2.6 && t < 4.6) || (t > 40 && t < 42) ? Math.abs(beat(64)) * 0.6 : 0.12 } as const;
        pool(g, px - 12, GROUND + 1, 24, DARK, pick(0.4, 0.6), 2.6);
        inLight(g, [px - 20, -48, 40, 50], (p) => somebody(p, px, GROUND, (waits ? 1 : -1) * CARRIER, helps, pose), byDial(ink.rose));

        // ── The cloth ──
        const cloth = smooth((t - DAY.draws) / 2.6) * (1 - smooth((t - DAY.opens) / 2.2));
        const { x, y, w, h } = BOARD;
        draw(g, `M${x - 9} ${y - 6}L${x + w * 4 + 13} ${y - 6}`, 1.6, brass(0.8));
        const wide = 8 + (w * 4 + 6) * cloth;
        const folds = 9;
        let d = `M${x - 6} ${y - 5}L${x - 6 + wide} ${y - 5}`;
        for (let i = folds; i >= 0; i--) d += `L${(x - 6 + (wide * i) / folds).toFixed(1)} ${y + h + 7 + (i % 2) * 1.6}`;
        form(g, `${d}Z`, c(ink.plum, 0.95, 0.56), 0.5);
        for (let i = 1; i < folds; i++) {
          const v = x - 6 + (wide * i) / folds;
          draw(g, `M${v} ${y - 4}L${v} ${y + h + 6}`, 0.7, shine(DARK, 0.5));
          draw(g, `M${v - 1.2} ${y - 4}L${v - 1.2} ${y + h + 6}`, 0.6, shine(LAMP, pick(0.4, 0.2)));
        }
        if (cloth > 0.9) words(g, "BACK NEXT YEAR", x + w * 2 + 2, y + h / 2 + 1, 9.4, c(ink.cream, 0.98, 0.86));

        for (const [bx, by, s, late] of [[-128, -112, 1.1, 0], [-166, -113, 0.84, 0.7], [-326, -112, 1, 0.3], [-486, -112, 0.9, 0.9]] as const) if (bx > from) bell(g, bx, by, s, ringing * Math.sin((strikes + late * 0.2) * TAU) * 0.4);
        if (ringing > 0.02) for (let i = 0; i < 2; i++) {
          const u = (strikes + i / 2) % 1;
          g.globalAlpha = ringing * (1 - u) * 0.7;
          for (const side of [-1, 1]) draw(g, `M${-128 + side * (17 + u * 12)} ${-102 - u * 5}q${side * 4} 8 0 16`, 0.9, brass(0.8));
          g.globalAlpha = 1;
        }
        // It lives here, and hears this once a year.
        const startled = smooth(strikes * 4) * (1 - smooth((t - 20) / 3));
        owl(g, BOARD.x + BOARD.w * 4 + 7, BOARD.y - 6.6, startled < 0.1 && (t < 9 || t > 27) && beat(5) > -0.7, startled);

        // ── The oldest of them has a chair by the dial and a watch of their own, because one never knows ──
        const nods = smooth((t - DAY.twelve - 0.6) / 0.5) * (1 - smooth((t - 17) / 1));
        plate(g, 197, GROUND - 9, 15, 2, 0.5, wood(0.9), 0.4);
        draw(g, `M199 ${GROUND - 7}l0 7M210 ${GROUND - 7}l0 7M211 ${GROUND - 9}l1.4-14`, 1.4, wood(0.9));
        inLight(g, [184, -40, 40, 40], (p) => somebody(p, 207, GROUND - 1, -25, oldest, { sits: true, near: 1.05, far: 0.3 + nods * 1.4, lean: 0.012 * Math.max(0, beat(110)) * nods }), byDial(ink.mint, -1));
        const [vx, vy] = handOf(-25, 1.05, { sits: true });
        disc(g, 207 + vx - 1, GROUND - 1 + vy, 2.5, brass(), 0.4);
        disc(g, 207 + vx - 1, GROUND - 1 + vy, 1.6, "rgb(255,250,236)", 0);
      },
    },
  };
};
