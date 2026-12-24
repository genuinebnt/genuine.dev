import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, places, traveller } from "../strip";
import { gathers, isCorner, type WorldTools } from "../worldTools";
import type { NinjaThings } from "./things";

/** Seconds a throwing star takes once round the assistant's star. */
const ROUND = 1.7;
/** Seconds in which everything beside the Articles title is back where it was. */
const PERIOD = 60;
/** The leaves the bamboo loses in that time: from where, and at which second. */
const LEAVES = [[-164, 3], [-170, 21], [-158, 44]] as const;
/** Seconds one of them is in the air. */
const FALL = 11;

/** Ninja village on the pages beyond Home and on the site's own tools: a path along the mountain, and who may be on it. */
export function ninjaTools(look: Look, things: NinjaThings): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pens, white, dark, figure, star, lantern, cane, pine, house, puff, target, scroll, calm, tanuki, brush } = things;
  const { line, wash, form, draw, disc, plate, at, lamp, label } = pens;
  const brushInk = light ? tone(0.8, ink.cloth) : tone(0.72, ink.dusk);
  const inkOn = light ? line : dark;

  /** Peaks far away, their feet in the mist. */
  const peaks = (g: Pen, x: number, w: number, y: number, high: number, seed: number, k: number, rise: (u: number) => number = () => 1) => {
    const q = seeded(seed);
    const G = g.createLinearGradient(0, y - high, 0, y);
    G.addColorStop(0, tone(k, ink.cliff));
    G.addColorStop(1, tone(k * 0.16, ink.cliff));
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(x, y);
    for (let from = x + 4; from < x + w - 14; ) {
      // A high one is a broad one.
      const wide = (26 + q() * 34) * (0.5 + rise((from + 20 - x) / w));
      const u = (from + wide / 2 - x) / w;
      const h = high * (0.4 + q() * 0.6) * Math.min(1, rise(u)) * smooth(u * 4) * smooth((1 - u) * 4);
      g.lineTo(from, y - h * 0.22);
      g.lineTo(from + wide * (0.36 + q() * 0.2), y - h);
      g.lineTo(from + wide * 0.7, y - h * 0.56);
      from += wide;
    }
    g.lineTo(x + w, y);
    g.fill();
  };
  const mountain = (g: Pen, x: number, w: number, y: number, high: number, seed: number, rise?: (u: number) => number) => {
    peaks(g, x, w, y, high * 1.3, seed, light ? 0.18 : 0.26, rise);
    peaks(g, x, w, y, high * 0.8, seed + 8, light ? 0.26 : 0.34, rise);
    g.fillStyle = thinningOut(g, x, w, ink.moss, light ? 0.7 : 0.62, 0.12);
    g.fillRect(x, y - 1.6, w, 2.6);
    const q = seeded(seed + 2);
    for (let i = 0; i < w / 12; i++) {
      const at1 = x + w * (0.1 + q() * 0.8);
      draw(g, `M${at1.toFixed(1)} ${y - 1}q0-3 ${((q() - 0.5) * 4).toFixed(1)} -${(3 + q() * 5).toFixed(1)}`, 0.8, tone(light ? 0.5 : 0.46, q() < 0.6 ? ink.bamboo : ink.pine));
    }
  };

  const land: WorldTools["land"] = (g, x, w, y, high) => mountain(g, x, w, y, high, 7);
  const onward: WorldTools["onward"] = (g, x, w, high) => {
    // After the high ones only long low hills, half in the mist: a row of small peaks reads as a border.
    for (const [from, to, tall, k] of [[0.34, 0.78, 15, 0.2], [0.5, 0.96, 10, 0.26]] as const) {
      const G = g.createLinearGradient(0, -tall, 0, 0);
      G.addColorStop(0, tone(light ? k : k * 1.3, ink.cliff));
      G.addColorStop(1, tone(0, ink.cliff));
      const [a, b] = [x + w * from, x + w * to];
      form(g, `M${a} 0C${a + (b - a) * 0.3} 0 ${a + (b - a) * 0.34} ${-tall} ${a + (b - a) * 0.52} ${-tall}C${a + (b - a) * 0.7} ${-tall} ${a + (b - a) * 0.8} 0 ${b} 0Z`, G, 0);
    }
    mountain(g, x, w, 0, high * 1.9, 33, (u) => 1.8 * gathers(0.26, 0.11, 0)(u));
  };

  // ── What stands on the path ──
  const grove = (g: Pen, leans = 1) => {
    for (const [x, h, lean] of [[-11, 58, 7], [-2, 74, 10], [7, 50, 9], [14, 64, 5]]) cane(g, x, 0.6, h, lean * leans, 0.56);
  };
  /** A leaf of bamboo on its way down: `u` goes from 0 to 1, and what little wind there is takes it away from the house. */
  const leaf = (g: Pen, x: number, u: number, turned: number) => {
    if (u <= 0 || u >= 1) return;
    const sway = Math.sin(u * 13 + turned);
    g.save();
    g.globalAlpha *= smooth(u * 8) * smooth((1 - u) * 8);
    at(g, x - u * 34 + sway * 5, -56 + u * 55, 1, () => form(g, "M-4 0Q0-2.2 4.4 0Q0 1.4-4 0Z", tone(light ? 0.7 : 0.62, ink.bamboo), 0.3), sway * 0.7);
    g.restore();
  };
  /** A lantern of stone. */
  const stoneLantern = (g: Pen) => {
    const [soft, hard] = [tone(light ? 0.34 : 0.4, ink.cliff), tone(light ? 0.42 : 0.46, ink.cliff)];
    plate(g, -8, -3, 16, 3.4, 0.6, hard, 0.55);
    plate(g, -2.6, -16, 5.2, 13, 0.4, soft, 0.55);
    plate(g, -6, -19, 12, 3, 0.6, hard, 0.55);
    plate(g, -5, -27, 10, 8, 0.4, soft, 0.55);
    lamp(g, 0, -23, 2.6, ink.lamp, 1, 20);
    form(g, "M-10-26C-5-28-3-31 0-34C3-31 5-28 10-26Z", hard, 0.6);
  };
  /** Where one path becomes two. */
  const fork = (g: Pen) => {
    plate(g, -1.4, -33, 2.8, 33, 0.5, wash(ink.wood, 0.8), 0.55);
    const arm = (y: number, words: string, turn: number) => at(g, 0, y, 1, () => {
      form(g, "M-15-4L12-4L17 0L12 4L-15 4Z", light ? tone(0.36, ink.wood) : tone(0.4, ink.wood), 0.55);
      if (turn > 1) at(g, 0, 0, 1, () => label(g, words, 0, 0, 4.4, light ? line : white), -Math.PI);
      else label(g, words, -1, 0, 4.4, light ? line : white);
    }, turn);
    arm(-27, "fork()", -0.06);
    arm(-17.6, "child", Math.PI + 0.07);
  };
  const home = (g: Pen) => {
    house(g, 0, 0, 40, 2, ink.roof, 1);
    for (let i = 0; i < 4; i++) {
      plate(g, -15 + i * 7.6, -12.6, 7, 6.4, 0.3, wash(ink.cloth, 0.86), 0.4);
      label(g, ["$", "_", "s", "h"][i], -11.5 + i * 7.6, -9.2, 4.6, white);
    }
    draw(g, "M31 0L31-20L27-20L27-17", 0.9);
    lantern(g, 27, -16, 0.8, true);
  };
  /** A few houses on the far hills, pale with the distance. `practice` is where the others train: one on the roof, and a straw target. */
  const hamlet = (g: Pen, practice = false) => {
    const rise = (u: number) => -13 * Math.exp(-((u / 74) ** 2));
    g.fillStyle = thinningOut(g, -170, 340, ink.moss, light ? 0.3 : 0.34, 0.3);
    g.beginPath();
    g.moveTo(-170, 0);
    for (let u = -170; u <= 170; u += 5) g.lineTo(u, rise(u));
    g.lineTo(170, 0);
    g.fill();
    g.save();
    g.globalAlpha = 0.68;
    for (const [u, s] of [[-40, 0.72], [0, 1]] as const) at(g, u, rise(u) + 1.4, s, () => house(g, 0, 0, 34, 1, ink.roof, 1));
    if (practice) {
      at(g, 1, rise(0) - 24, 0.46, () => figure(g, 0, 0, 1, ink.cloth, "stand", 0.6));
      at(g, 38, rise(38) + 1, 0.44, () => target(g, 0, 0, 0));
    }
    g.restore();
  };
  const flock = (g: Pen) => {
    for (const [x, y, s] of [[0, -88, 1], [15, -94, 0.8], [27, -87, 0.8], [-150, -72, 0.6], [-162, -76, 0.5]]) at(g, x, y, s, () => draw(g, "M-6-2.4Q-3-3.4 0 0Q3-3.4 6-2.4", 1, tone(light ? 0.5 : 0.56, ink.cliff)));
  };
  /** The one you were looking for has left this in their place. */
  const log = (g: Pen, number = "404") => {
    plate(g, -5, -20, 10, 20, 1.4, wash(ink.wood, 0.7), 0.65);
    disc(g, 0, -20, 5, wash(ink.wood, 0.36), 0.6, 1.8);
    disc(g, 0, -20, 2.4, "rgba(0,0,0,0)", 0.4, 0.9);
    draw(g, "M-3-16L-3-8M3-14L3-4M-2-6L-2-2", 0.4);
    draw(g, "M5-12C9-13 9-16 12-17", 1.1, wash(ink.wood, 0.9));
    plate(g, -4.6, -14, 9.2, 6.8, 0.4, white, 0.4);
    label(g, number, 0, -10.6, 4, inkOn);
  };
  /** Nothing but eyes, between the leaves. */
  const eyes = (g: Pen, x: number, y: number) => {
    disc(g, x, y, 6, dark, 0, 4);
    for (const dx of [-2, 2]) disc(g, x + dx, y, 1.1, "#fff", 0, 1.3);
  };

  // ── Tracks that end at a log ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 38, wide: 74 },
    headroom: { phone: 48, empty: 88, lost: 118 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.12;
      const wide = w * 1.2 - from;
      const y = (top + h) / 2 + (phone ? 0 : 2);
      const rise = (x: number) => y - (Math.sin(x * 0.009 + 1) * 5 + Math.sin(x * 0.027) * 1.4) * s;
      peaks(g, from, wide, y, 56 * s, 5, light ? 0.16 : 0.24);
      peaks(g, from, wide, y, 34 * s, 19, light ? 0.24 : 0.32);
      const moss: Rgb = light ? [196, 212, 196] : [50, 74, 82];
      const G = g.createLinearGradient(from, 0, from + w * 0.24, 0);
      G.addColorStop(0, `rgba(${moss},0)`);
      G.addColorStop(1, `rgb(${moss})`);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(from, h);
      for (let x = from; x <= w + 4; x += 5) g.lineTo(x, rise(x));
      g.lineTo(w + 4, h);
      g.fill();
      const q = seeded(12);
      for (let i = 0; i < w / 16; i++) {
        const x = from + w * (0.14 + q() * 0.8);
        draw(g, `M${x.toFixed(1)} ${(rise(x) + 1).toFixed(1)}q0-3 ${((q() - 0.5) * 5).toFixed(1)} -${(3 + q() * 6 * s).toFixed(1)}`, 0.8, tone(light ? 0.5 : 0.46, q() < 0.6 ? ink.bamboo : ink.pine));
      }
      const mid = phone ? w - 74 : Math.min(w - 236, besideNumber + 26);
      // The tracks come from far off, and stop.
      for (let i = 0; i < (phone ? 9 : 17); i++) {
        const x = mid - (24 + i * 13) * s;
        const foot = rise(x) + (6 + (i % 2) * 4) * s;
        g.fillStyle = `rgba(${light ? [70, 96, 80] : [168, 186, 206]},${0.6 * (1 - i / 18)})`;
        g.beginPath();
        g.ellipse(x, foot, 2.6 * s, 1.1 * s, -0.08, 0, TAU);
        g.ellipse(x + 3.4 * s, foot - 0.2, 1 * s, 0.9 * s, 0, 0, TAU);
        g.fill();
      }
      const stand = (dx: number, size: number, thing: () => void) => at(g, mid + dx * s, rise(mid + dx * s) + 1.4, size * s, thing);
      if (!phone) stand(-84, 1.2, () => pine(g, 0, 0, 1));
      stand(phone ? -40 : -44, 1, () => fork(g));
      // Whoever was here has not gone far.
      stand(24, 1.06, () => (cane(g, -20, 0.6, 46, 4, 0.5), grove(g), eyes(g, 3, -40)));
      if (!light) glow(g, mid + 58 * s, rise(mid) - 20 * s, 60 * s, ink.lamp, 0.26);
      stand(58, 1, () => stoneLantern(g));
      stand(0, 1.24, () => {
        log(g, number);
        puff(g, -13, -5, 6, 0.9);
        puff(g, 12, -4, 4.6, 0.8);
        puff(g, 7, -25, 4, 0.7);
      });
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    peaks(g, -half, WELCOME, 0, 21, 3, light ? 0.18 : 0.26);
    g.fillStyle = thinningOut(g, -half, WELCOME, ink.moss, light ? 0.7 : 0.62);
    g.fillRect(-half, -1.4, WELCOME, 2.4);
    at(g, -90, -1, 0.58, () => house(g, 0, 0, 40, 1, ink.roof, 1));
    figure(g, -56, -1, 0.86, ink.cloth, "sit", 0.6);
    at(g, 50, -1, 0.6, () => stoneLantern(g));
    at(g, 74, -1, 0.62, () => tanuki(g, 0, 0, 0));
    at(g, 100, -1, 0.5, () => pine(g, 0, 0, 1));
  };
  /** A throwing star circles the assistant's own, and leaves a stroke of ink behind it. */
  const working = (g: Pen, t: number) => {
    const a = (t / ROUND) * TAU;
    const path = (u: number) => {
      const b = a - u * 3.4;
      return [Math.cos(b) * 11, Math.sin(b) * 11] as const;
    };
    brush(g, path, 2.8, brushInk);
    at(g, 0, 0, 1.14, () => assistantStar(g, look));
    star(g, Math.cos(a) * 11, Math.sin(a) * 11, 4.2, -t * 11);
  };

  // ── The focus timer: a fuse that burns down ──
  const timer: WorldTools["timer"] = (g, R, share, small) => {
    const top = -Math.PI / 2;
    const end = top + TAU * share;
    const r = small ? R : R + 1;
    const ring = (w: number, colour: string, from: number, to: number) => {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, from, to);
      g.stroke();
    };
    // Where it has burnt there is only ash.
    if (!small) g.setLineDash([2.4, 3]);
    ring(small ? 1 : 1.2, tone(light ? 0.36 : 0.4, ink.cliff), 0, TAU);
    g.setLineDash([]);
    const full = top + TAU;
    if (share >= 0.999) {
      if (!small) for (const [dx, y, size] of [[-6, -R, 5], [6, -R - 1, 5.6], [0, -R - 5, 4.6]]) puff(g, dx, y, size, 0.95);
      return;
    }
    ring(small ? 2.8 : 4.4, line, end, full);
    ring(small ? 1.9 : 3.3, wash(ink.gold, 0.72), end, full);
    if (!small) {
      for (let i = Math.ceil(110 * share); i < 110; i++) at(g, 0, 0, 1, () => draw(g, `M-1.1 ${-r + 1.5}L1.1 ${-r - 1.5}`, 0.45), (i / 110) * TAU);
      // What it leads to is at the top.
      at(g, 0, -r, 1, () => {
        disc(g, 0, -1.4, 5.2, wash(ink.cloth, 0.9), 0.6);
        plate(g, -1.8, -8.4, 3.6, 2.6, 0.6, wash(ink.red, 0.9), 0.45);
        disc(g, -1.8, -3, 1.1, "rgba(255,255,255,.6)", 0);
      });
    }
    if (share > 0) at(g, Math.cos(end) * r, Math.sin(end) * r, small ? 0.5 : 1, () => {
      if (!light) glow(g, 0, 0, 13, ink.lamp, 0.9);
      for (let i = 0; i < 8; i++) at(g, 0, 0, 1, () => draw(g, `M0-2L0 ${i % 2 ? -4.4 : -6.4}`, 0.9, wash(i % 2 ? ink.red : ink.gold, 1)), (i / 8) * TAU + 0.2);
      disc(g, 0, 0, 2, light ? "#fff3cf" : "#fff8e4", 0.4);
    });
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    places(7, w, 30, (x, q, i) => {
      const up = passed(x, tip - 20, 40);
      if (!up || x > w - 54) return;
      if (i % 7 === 3) return at(g, x, 0.4, 0.32 * up, () => stoneLantern(g));
      if (i % 5 === 1) return star(g, x, -1.4, 3 * up, 0.5 + i);
      for (let k = 0; k < 5; k++) {
        const [dx, high] = [(k - 2) * 2.6 + q() * 2, (4 + q() * 6) * up];
        draw(g, `M${(x + dx).toFixed(1)} .4q0-${(high * 0.6).toFixed(1)} ${((q() - 0.5) * 4).toFixed(1)} -${high.toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, q() < 0.6 ? ink.bamboo : ink.pine));
      }
    });
    // At the end there is only a log, and a little smoke.
    const gone = smooth((p - 0.985) / 0.015);
    const x = traveller(w, p, 18);
    if (gone) at(g, w - 20, 0.4, 0.6, () => {
      g.globalAlpha = gone;
      log(g);
      g.globalAlpha = 1;
    });
    if (gone < 1) {
      g.globalAlpha = 1 - gone;
      const step = Math.sin(p * 260);
      at(g, x - 6, -Math.abs(step) * 1.1, 0.52, () => figure(g, 0, 0, 1, ink.cloth, "stand", -1.6 + step * 0.4), 0.16);
      g.globalAlpha = 1;
    }
    if (gone) for (const [dx, y, r] of [[-31, -4, 3.4], [-10, -3, 2.8], [-24, -8, 2.4]]) puff(g, w + dx, y, r, 0.9 * gone);
  };

  // ── What reading earns ──
  /** A stem of bamboo that grows as far as the reading has come, with a lantern lit at each part that is read. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const reached = Math.max(0, ...rows.filter(({ read }) => read).map(({ y }) => y));
    g.fillStyle = tone(light ? 0.34 : 0.34, ink.cliff);
    g.fillRect(x - 0.4, reached, 0.8, foot - reached);
    if (reached) {
      const s = phone ? 0.7 : 1;
      const joints = Math.max(2, Math.round((reached + 8) / 26));
      const each = (reached + 8) / joints;
      for (let i = 0; i < joints; i++) {
        const y = -8 + i * each;
        plate(g, x - 1.5 * s, y, 3 * s, each - 0.6, 1, wash(ink.bamboo, 0.66), 0.45);
        plate(g, x - 2.1 * s, y + each - 1.4, 4.2 * s, 1.5, 0.7, wash(ink.bamboo, 0.86), 0.4);
        const side = i % 2 ? 1 : -1;
        for (const [dx, dy] of [[9, 3], [6, 6]]) form(g, `M${x + side * 1.5 * s} ${y + each - 1}q${side * dx * 0.5 * s} -1 ${side * dx * s} ${dy}q${side * -dx * 0.6 * s} -.4 ${side * -dx * s} ${-dy}Z`, wash(ink.bamboo, 0.76), 0.3);
      }
    }
    for (const { y, read } of rows) {
      disc(g, x, y, phone ? 5 : 7, ground, 0, phone ? 6.4 : 8.4);
      lantern(g, x, y - (phone ? 3.8 : 5.4), phone ? 0.7 : 1, read);
    }
  };
  /** One stroke of the brush round the medal, two stars that hit it, and the seal under it. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    if (!light) glow(g, 0, 0, R + 22, ink.lamp, 0.26 * p);
    const path = (u: number) => {
      const a = u * TAU - Math.PI / 2 + 0.3;
      const r = R + 3.4 + Math.sin(u * 8) * 0.6;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    };
    const drawn = Math.min(1, p * 1.5);
    if (drawn > 0.02) brush(g, path, 9, brushInk, 0, 0.98 * drawn);
    const hits = smooth((p - 0.55) / 0.3);
    if (!hits) return;
    for (const [a, r] of [[-2.3, 7], [-0.62, 5.6]]) {
      const from = (1 - hits) * 40;
      star(g, Math.cos(a) * (R + 7 + from), Math.sin(a) * (R + 7 + from), r, a + (1 - hits) * 6);
    }
    at(g, 0, R + 9, hits, () => {
      plate(g, -17, -5.4, 34, 10.8, 1, wash(ink.red, 0.92), 0.5);
      label(g, "no panic!", 0, 0, 5.6, "#fff6ea");
    }, -0.05);
  };

  return {
    land,
    onward,
    shelf: {
      // One yard: the house against the bamboo, the old pine over its roof, and somebody very quiet under it.
      stands: [
        [-158, grove, 1.2],
        [-86, home, 1.7],
        [92, (g) => pine(g, 0, 0, 1), 2],
        [6, stoneLantern, 0.8],
      ],
      // Where the others practise, down in the valley and well out of the way of anyone who thinks.
      farther: [[-404, (g) => hamlet(g, true), 0.72], [-690, hamlet, 0.46], [-566, flock, 1]],
      few: [[-24, grove, 0.7], [18, (g) => calm(g, 0, 0, 0), 1.3]],
      moves: (g, put, t, from) => {
        if (isCorner(from)) return;
        // Whoever sits still for long enough leaves the ground, twice in every round.
        const u = (t / PERIOD * 2) % 1;
        put(58, (pen) => calm(pen, 0, smooth((u - 0.3) / 0.12) * (1 - smooth((u - 0.76) / 0.12)), t), 1.05);
        for (const [i, [x, begins]] of LEAVES.entries()) leaf(g, x, (t - begins) / FALL, i);
      },
    },
    library: {
      // What is written down stays here, and the one who keeps it never hurries.
      stands: [[-94, (g) => pine(g, 0, 0, 1), 2], [-42, (g) => tanuki(g, 0, 0, 0), 1.15], [4, (g) => scroll(g, 0, 1, 0), 1.15], [52, stoneLantern, 1.15], [118, grove, 0.9]],
      farther: [[-340, hamlet, 0.66], [-600, hamlet, 0.48]],
    },
    calendar: {
      // Practice, the same hour every day, where one path becomes two.
      stands: [[-112, grove, 1.2], [-58, fork, 1.4], [10, (g) => figure(g, 0, 0, 1, ink.cloth, "stand", 0.4), 1.8], [68, (g) => target(g, 0, 0, 0), 1.7], [116, stoneLantern, 1.1]],
      farther: [[-296, hamlet, 0.46], [-540, hamlet, 0.66]],
    },
    facts: [
      (g) => (at(g, 6, 0, 1, () => house(g, 0, 0, 34, 2, ink.roof, 1)), at(g, -24, 0, 0.62, () => pine(g, 0, 0, 1))),
      (g) => (tanuki(g, -4, 0, 0), at(g, 22, 0, 0.8, () => stoneLantern(g))),
      (g) => calm(g, 0, 0, 0),
    ],
    perch: (g) => {
      at(g, -24, 0.4, 1.5, () => figure(g, 0, 0, 1, ink.cloth, "sit", 0.8));
      at(g, -66, 0.4, 1.1, () => scroll(g, 0, 0.4, 0));
      at(g, -104, 0.4, 1.3, () => pine(g, 0, 0, 1));
      for (const [x, h, lean] of [[6, 30, 4], [12, 42, 5], [18, 26, 4]]) cane(g, x, 0.6, h, lean, 0.56);
      star(g, -43, -1.6, 4, 0.5);
    },
    panel: (g, { w, r }) => {
      for (const [x, h, lean] of [[r + 8, 11, 2], [r + 14, 14, 3], [r + 20, 9, 3]]) cane(g, x, 0.6, h, lean, 0.56);
      star(g, r + 38, -1.4, 3.6, 0.5);
      const q = seeded(3);
      for (let i = 0; i < 14; i++) draw(g, `M${(w - r - 6 - q() * 44).toFixed(1)} .4q0-3 ${((q() - 0.5) * 4).toFixed(1)} -${(3 + q() * 6).toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, q() < 0.6 ? ink.bamboo : ink.pine));
    },
    key: (g, w, index) => {
      const x = index % 2 ? w - 5 : 5;
      if (index % 3 === 1) star(g, x, -0.8, 2.8, 0.5 + index);
      else for (const a of [-0.5, 0.5]) at(g, x, 0.6, 0.8, () => form(g, "M0 0C-2-2.4-2-5 0-8C2-5 2-2.4 0 0Z", wash(ink.bamboo, 0.76), 0.4), a);
    },
    lost,
    welcome,
    working,
    timer,
    strip,
    parts,
    medal,
  };
}
