import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, places, traveller } from "../strip";
import { THIN, isCorner, type WorldTools } from "../worldTools";
import type { SliceThings } from "./things";

/** Seconds the fan behind the assistant's star takes for one turn. */
const ROUND = 1.5;
/** How far from the end of the long street its first post stands. */
const OVER = 480;
/** The one on the bicycle beside the Articles title: where they are when the page opens, how far they ride along the lane before they turn back, and how large they are. */
const RIDE = { at: -392, turns: -238, size: 0.47 };
/** How far up the picture their lane is: it lies further off than the road in front. */
const LANE = 4;
/** Seconds of one round of what moves there, how long it takes to turn a bicycle round, and how much of a stretch goes into setting off and into slowing down. */
const [ROUNDS_IN, TURNING, EASE] = [60, 0.8, 0.06];

/** Where the bicycle is on a lane that begins at `from`: `way` goes from 1, to the right, to -1. They ride to its end and back for whoever is on foot, more often where it is short. */
function alongTheLane(t: number, from: number) {
  const start = from + THIN / 2;
  const long = RIDE.turns - start;
  const stretch = ROUNDS_IN / Math.max(1, Math.round(450 / long)) / 2;
  const riding = stretch - TURNING;
  // Set off so that at 0 they are where they are drawn when nothing moves.
  const sinceStart = (t + riding * (((RIDE.at - start) / long) * (1 - EASE) + EASE / 2)) % (stretch * 2);
  const isBack = sinceStart >= stretch;
  const u = Math.min(1, (sinceStart % stretch) / riding);
  const gone = u < EASE ? u ** 2 / (2 * EASE * (1 - EASE)) : u > 1 - EASE ? 1 - (1 - u) ** 2 / (2 * EASE * (1 - EASE)) : (u - EASE / 2) / (1 - EASE);
  const turned = 1 - 2 * smooth(((sinceStart % stretch) - riding) / TURNING);
  const [x, way] = isBack ? [start + long * (1 - gone), -turned] : [start + long * gone, turned];
  return { x, way, rolled: ((x - RIDE.at) * Math.sign(way)) / RIDE.size };
}

/** Slice of life on the pages beyond Home and on the site's own tools: one street of the town, and nobody in a hurry. */
export function sliceTools(look: Look, things: SliceThings): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pens, white, dark, pane, bird, cat, vending, bicycle, rider, noodles, oldHouse, tree, signalPost, person, leafy, bloom, sunflower, riceBall } = things;
  const { line, wash, form, draw, disc, plate, at, lamp, label } = pens;
  const hair = light ? "#4a4a5c" : "#2a2d44";

  /** The hills behind the town, with roofs on them, and a summer cloud over it all. */
  const hills = (g: Pen, x: number, w: number, y: number, high: number, seed: number) => {
    const q = seeded(seed);
    const slope = (u: number) => (0.5 + 0.3 * Math.sin(u * 7 + seed) + 0.2 * Math.sin(u * 15 + seed * 2)) * smooth(u * 4) * smooth((1 - u) * 4);
    g.fillStyle = tone(light ? 0.16 : 0.34, ink.cloud);
    g.beginPath();
    // It stands taller than it is wide, and every step up is narrower.
    for (let step = 0; step < 6; step++) {
      const v = step / 5;
      const half = high * (0.95 - 0.62 * v);
      const sway = x + w * 0.62 + Math.sin(step * 2.1 + seed) * high * 0.14;
      for (let i = 0; i < 7; i++) {
        const r = high * (0.2 - 0.07 * v) * (0.8 + q() * 0.5);
        const cx = sway + (i / 3 - 1) * half;
        const cy = y - high * (0.42 + v * 0.82) + Math.abs(i / 3 - 1) * high * 0.13;
        g.moveTo(cx + r, cy);
        g.arc(cx, cy, r, 0, TAU);
      }
    }
    g.fill();
    const G = g.createLinearGradient(0, y - high, 0, y);
    G.addColorStop(0, tone(light ? 0.24 : 0.26, ink.leaf));
    G.addColorStop(1, tone(light ? 0.12 : 0.14, ink.leaf));
    for (let k = 0; k < w / 30; k++) {
      const u = 0.14 + q() * 0.72;
      const [hx, hy, wide] = [x + w * u, y - high * 0.8 * slope(u), 7 + q() * 6];
      if (hy > y - 5) continue;
      g.fillStyle = tone(light ? 0.2 : 0.3, k % 3 ? ink.roof : ink.tile);
      g.beginPath();
      g.moveTo(hx - 1, hy - 3);
      g.lineTo(hx + wide / 2, hy - 7);
      g.lineTo(hx + wide + 1, hy - 3);
      g.lineTo(hx + wide, hy + 4);
      g.lineTo(hx, hy + 4);
      g.fill();
      if (!light) {
        g.fillStyle = `rgba(${ink.lamp},.5)`;
        g.fillRect(hx + wide * 0.4, hy - 2, 1.6, 1.6);
      }
    }
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i <= 60; i++) g.lineTo(x + (w * i) / 60, y - high * 0.8 * slope(i / 60) + 1);
    g.lineTo(x + w, y);
    g.fill();
  };
  const daisy = (g: Pen, x: number, y: number, h: number) => {
    draw(g, `M${x.toFixed(1)} ${y}l0-${h.toFixed(1)}`, 0.6, tone(0.6, ink.leaf));
    for (let p = 0; p < 6; p++) disc(g, x + Math.cos((p / 6) * TAU) * 1.4, y - h + Math.sin((p / 6) * TAU) * 1.4, 0.9, white, 0.25);
    disc(g, x, y - h, 0.9, wash(ink.yellow, 1), 0);
  };
  const blade = (g: Pen, x: number, y: number, h: number, lean: number, k: number) => draw(g, `M${x.toFixed(1)} ${y}q0-${(h * 0.6).toFixed(1)} ${lean.toFixed(1)} -${h.toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, k < 0.6 ? ink.leaf : ink.grass));
  /** The pavement, with what grows in its joints. */
  const pavement = (g: Pen, x: number, w: number, y: number) => {
    g.fillStyle = thinningOut(g, x, w, ink.stone, light ? 0.75 : 0.7, 0.12);
    g.fillRect(x, y - 1.4, w, 2.4);
    const q = seeded(6);
    for (let i = 0; i < w / 13; i++) {
      const at1 = x + w * (0.1 + q() * 0.8);
      const h = 3 + q() * 4;
      if (i % 8 === 3) daisy(g, at1, y - 1, h);
      else blade(g, at1, y - 1, h, (q() - 0.5) * 4, q());
    }
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    hills(g, x, w, y, high, 3);
    pavement(g, x, w, y);
  };

  /** The street goes on out of town: roofs on the hills, and the wires along the road. */
  const onward: WorldTools["onward"] = (g, x, w, high) => {
    hills(g, x, w, 0, high * 0.9, 8);
    pavement(g, x, w, 0);
    // The road runs away from the town: every post is a little further off than the one before.
    const posts: { post: number; k: number }[] = [];
    for (let post = x + w - OVER, k = 1; post > x + 90 && k > 0.4; post -= 132 * k, k *= 0.84) posts.push({ post, k });
    // One post alone would hold up nothing.
    if (posts.length < 2) return;
    for (const [i, { post, k }] of posts.entries()) {
      at(g, post, 0, k, () => draw(g, "M0 0L0-48M-7-44L7-44M-6-38L6-38", 1.3, tone((light ? 0.46 : 0.48) * k, ink.line)));
      const next = posts[i + 1];
      if (next) for (const [dx, y] of [[-7, -44], [7, -44], [-6, -38]]) draw(g, `M${post + dx * k} ${y * k}Q${(post + next.post) / 2 + dx * k} ${y * next.k + 7 * k} ${next.post + dx * next.k} ${y * next.k}`, 0.5, tone((light ? 0.4 : 0.44) * k, ink.line));
    }
  };

  // ── What stands in the street ──
  const home = (g: Pen) => {
    oldHouse(g, 0);
    // Washing that will be dry by four.
    draw(g, "M50 0L50-23M78 0L78-23M50-22C58-19 70-19 78-22", 0.8, wash(ink.wood, 1));
  };
  /** The two shirts on that line. The wind takes one a little after the other. */
  const shirts = (g: Pen, t: number) => {
    for (const [i, [x, colour]] of ([[58, ink.red], [70, ink.yellow]] as const).entries()) at(g, x, -20, 1, () => {
      const wind = Math.sin((t / 5) * TAU - i * 0.7) * 0.16 + Math.sin((t / 12) * TAU) * 0.1;
      g.transform(1, 0, wind, 1, 0, 0);
      form(g, "M-3 0L3 0L5 3L3 4L3 10L-3 10L-3 4L-5 3Z", wash(colour, 0.7), 0.45);
    });
  };
  /** Everybody who waits here is promised a bus. */
  const busStop = (g: Pen) => {
    for (const x of [-22, 16]) plate(g, x, -30, 2, 30, 0.3, wash(ink.wood, 0.8), 0.45);
    plate(g, -20, -26, 36, 19, 0, light ? tone(0.18, ink.wood) : tone(0.26, ink.wood), 0.4);
    form(g, "M-28-29L-22-37L18-37L24-29Z", wash(ink.tile, 0.72), 0.6);
    for (let x = -22; x < 20; x += 4) draw(g, `M${x} -36.6L${x - 2 + (x + 2) * 0.1} -29.4`, 0.3);
    plate(g, -15, -23, 14, 8.6, 0.4, white, 0.4);
    label(g, "todo!()", -8, -18.6, 3);
    plate(g, -18, -8, 32, 2, 0.4, wash(ink.wood, 0.95), 0.45);
    draw(g, "M-14-6L-14 0M10-6L10 0", 1.2, wash(ink.wood, 1));
    if (!light) lamp(g, -2, -27, 1.1, ink.lamp, 1, 24);
    // The pole with the timetable.
    draw(g, "M34 0L34-24", 1.3, tone(light ? 0.6 : 0.56, ink.stone));
    disc(g, 34, -29, 7.6, white, 0.6);
    disc(g, 34, -29, 6.4, wash(ink.teal, 0.8), 0);
    label(g, "await", 34, -29, 3.7, "#fff");
    plate(g, 29.6, -20, 8.8, 9, 0.5, white, 0.45);
    for (const y of [-17.6, -15.6, -13.6]) draw(g, `M31 ${y}l6 0`, 0.4);
  };
  /** Who waits there. `out` from 0 to 1 is how far they lean out to see whether it comes: their feet stay where they are. */
  const passenger = (g: Pen, out = 0) =>
    at(g, 8, 0, 1, () => {
      g.transform(1, 0, out * -0.2, 1, 0, 0);
      person(g, 0, 0, 1.06, ink.pink, ink.roof, hair, ink.teal);
    });
  const waiting = (g: Pen) => (busStop(g), passenger(g));
  /** Every twelve seconds they have a look. */
  const lookingOut = (t: number) => smooth(((t % 12) - 4) / 1.1) * smooth((8 - (t % 12)) / 1.1);
  const bigTree = (g: Pen) => {
    form(g, "M-4 0C-2.6-14-3-24-4-34L4-34C3-24 3-14 5 0Z", wash(ink.wood, 0.8), 0.6);
    tree(g, 0, -28, 38, 5);
  };
  const flowers = (g: Pen) => {
    sunflower(g, -10, 0.4, 24, -3);
    sunflower(g, 0, 0.4, 32, 2);
    sunflower(g, 10, 0.4, 20, 3);
  };

  // ── The last stop ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 38, wide: 74 },
    headroom: { phone: 52, empty: 88, lost: 118 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.12;
      const wide = w * 1.2 - from;
      const y = (top + h) / 2 + (phone ? 1 : 2);
      hills(g, from, wide, y + 1, 58 * s, 8);
      const meadow: Rgb = light ? [208, 224, 186] : [46, 66, 74];
      const comes = (colour: Rgb, alpha = 1) => {
        const G = g.createLinearGradient(from, 0, from + w * 0.24, 0);
        G.addColorStop(0, `rgba(${colour},0)`);
        G.addColorStop(1, `rgba(${colour},${alpha})`);
        return G;
      };
      g.fillStyle = comes(meadow);
      g.fillRect(from, y, w - from + 4, h - y);
      const q = seeded(21);
      for (let i = 0; i < w / 11; i++) {
        const [x, dy] = [from + w * (0.14 + q() * 0.8), q() < 0.6 ? 1 : 6 + q() * (h - y - 6)];
        if (i % 9 === 4) daisy(g, x, y + dy, 4 + q() * 3 * s);
        else blade(g, x, y + dy, 3 + q() * 5 * s, (q() - 0.5) * 5, q());
      }
      const mid = phone ? w - 86 : Math.min(w - 250, besideNumber + 10);
      const end = mid + 64 * s;
      // The rails come from the left, and here they stop.
      const rail = y + 9 * s;
      const sleepers = comes(ink.wood, light ? 0.6 : 0.5);
      for (let x = from; x < end; x += 7 * s) {
        g.fillStyle = sleepers;
        g.fillRect(x, rail, 3.6 * s, 2.6 * s);
      }
      g.fillStyle = comes(ink.line, light ? 0.8 : 0.7);
      g.fillRect(from, rail - 1.2 * s, end - from + 4 * s, 1.3 * s);
      at(g, end, rail - 1, s, () => {
        for (const x of [-4, 4]) draw(g, `M${x} 0L${x * 0.6} -11`, 1.4, wash(ink.wood, 1));
        plate(g, -5, -13, 10, 5, 0.6, wash(ink.red, 0.86), 0.5);
        for (const x of [-3, 1]) plate(g, x, -13, 2, 5, 0, white, 0);
        lamp(g, 0, -15, 1.4, ink.red, 1, 12);
      });
      // A platform of two metres, and the board every station has: where one is, where one was, and what comes next.
      at(g, mid, y + 4 * s, s, () => {
        plate(g, -58, -6, 100, 8, 0.6, tone(light ? 0.36 : 0.42, ink.stone), 0.55);
        plate(g, -58, -6, 100, 1.8, 0.4, wash(ink.yellow, 0.7), 0.35);
        for (const x of [-15, 19]) draw(g, `M${x} -6L${x} -27`, 1.4, wash(ink.roof, 1));
        // By night the board is what the two of them wait by.
        if (!light) glow(g, 2, -24, 62, ink.lamp, 0.34);
        plate(g, -21, -34, 46, 19, 1, light ? white : `rgba(${ink.lamp},.96)`, 0.6);
        plate(g, -21, -23, 46, 3, 0, wash(ink.teal, 0.8), 0);
        form(g, "M-1-23L5-23L2-20Z", wash(ink.red, 0.95), 0);
        const words = light ? line : dark;
        label(g, number, 2, -28.4, 6.6, words);
        label(g, "home", -13, -17.6, 3.2, words);
        label(g, "null", 17.6, -17.6, 3.2, words);
        if (phone) return cat(g, -38, -6, 0.8, ink.ginger);
        person(g, -34, -6, 1.06, ink.teal, ink.roof, hair, ink.red);
        cat(g, -47, -6, 0.66, ink.ginger);
      });
      if (phone) return;
      at(g, end + 34 * s, y + 3, s, () => flowers(g));
      at(g, mid - 98 * s, y + 2, s, () => {
        draw(g, "M0 0L0-12", 2, wash(ink.wood, 0.9));
        tree(g, 0, -4, 26, 9);
      });
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    hills(g, -half, WELCOME, 0, 18, 5);
    pavement(g, -half, WELCOME, 0);
    at(g, -86, -1, 0.56, () => oldHouse(g, 0));
    cat(g, -50, -1, 0.72, ink.ginger);
    at(g, 52, -1, 0.72, () => bicycle(g, 0, 0, 1, 0, 0));
    at(g, 80, -1, 0.62, () => vending(g, 0, 0, 1, 0, 0));
    sunflower(g, 97, -1, 18, 1);
  };
  /** The fan turns behind the assistant's star. */
  const working = (g: Pen, t: number) => {
    disc(g, 0, 0, 13, light ? "rgba(255,255,255,.8)" : "rgba(200,210,240,.1)", 0.8);
    for (let i = 0; i < 3; i++) at(g, 0, 0, 1, () => form(g, "M0-2C-6-4-7-9-2.4-11.4C3-11 4-5 0-2Z", wash(ink.teal, 0.5), 0.35), (i / 3) * TAU + (t / ROUND) * TAU);
    for (let i = 0; i < 12; i++) at(g, 0, 0, 1, () => draw(g, "M0-9L0-12.6", 0.35), (i / 12) * TAU);
    disc(g, 0, 0, 7.4, ground, 0.5);
    at(g, 0, 0, 1.1, () => assistantStar(g, look));
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    places(5, w, 13, (x, q, i) => {
      const up = passed(x, tip - 22, 36);
      if (!up || x > w - 50) return;
      if (i % 17 === 8) return sunflower(g, x, 0.4, 12 * up, 1);
      if (i % 6 === 2) return daisy(g, x, 0.4, (3 + q() * 4) * up);
      if (i % 11 === 5) return bird(g, x, 0.2, 0.7 * up, i);
      for (let k = 0; k < 3; k++) blade(g, x + k * 2.4, 0.4, (3 + q() * 5) * up, (q() - 0.5) * 4, q());
    });
    cat(g, w - 14, 0.4, 0.5 * smooth((p - 0.96) / 0.04), ink.ginger);
    at(g, traveller(w, p, 46, 20) - 8, 0.2, 0.44, () => bicycle(g, 0, 0, 1, 1, p * 120));
  };

  // ── What reading earns ──
  /** The line's map: the stations that are behind the reader, and the train on its way to the next one. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const last = rows.findLastIndex(({ read }) => read);
    const reached = last < 0 ? 0 : rows[last].y;
    const wide = phone ? 2.4 : 3.4;
    plate(g, x - wide / 2, -6, wide, foot + 6, wide / 2, tone(light ? 0.22 : 0.3, ink.stone), 0.4);
    if (reached) plate(g, x - wide / 2, -6, wide, reached + 6, wide / 2, wash(ink.teal, 0.86), 0.4);
    for (const { y, read } of rows) {
      const R = phone ? 3.4 : 4.6;
      disc(g, x, y, R + 1.2, ground, 0);
      disc(g, x, y, R, read ? wash(ink.teal, 0.86) : tone(light ? 0.22 : 0.3, ink.stone), 0.5);
      disc(g, x, y, R * 0.56, white, 0.4);
    }
    const next = rows[last + 1];
    if (last < 0 || !next) return;
    at(g, x, reached + (next.y - reached) * 0.5, phone ? 0.62 : 0.86, () => {
      if (!light) glow(g, 0, 8, 12, ink.lamp, 0.5);
      plate(g, -4.6, -11, 9.2, 22, 2.6, tone(light ? 0.5 : 0.56, ink.wall), 0.65);
      plate(g, -4.6, -3, 9.2, 6, 0, wash(ink.teal, 0.8), 0.4);
      plate(g, -3, 5.4, 6, 3, 1, pane, 0.4);
      plate(g, -3, -8.6, 6, 3, 1, pane, 0.4);
      for (const side of [-1, 1]) lamp(g, side * 2.6, 10, 0.8, ink.yellow, 1, 5);
    });
  };
  /** What a teacher draws on work that is well done: one red line that goes round and comes back as a flower. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    const petals = 9;
    const steps = 220;
    const drawn = Math.round(steps * Math.min(1, p * 1.25));
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const [w, colour] of [[4.4, ground], [2.5, wash(ink.red, 0.92)]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i <= drawn; i++) {
        const u = i / steps;
        const a = -Math.PI / 2 + u * TAU * 1.96;
        // The first time round is a ring, the second its petals.
        const out = smooth((u - 0.48) / 0.05);
        const r = R + 2 + out * (2 + 3.4 * Math.abs(Math.sin(((u - 0.51) * 1.96 * petals * Math.PI))));
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.stroke();
    }
    const tag = smooth((p - 0.7) / 0.25);
    if (tag) at(g, 1, R + 11, tag, () => {
      plate(g, -17, -5.2, 34, 10.4, 5.2, white, 0.5);
      disc(g, -11.4, 0, 2.2, wash(ink.leaf, 0.95), 0);
      label(g, "all green", 3, 0, 4.4, light ? line : dark);
    }, -0.06);
  };

  return {
    land,
    onward,
    shelf: {
      // One corner of the street: the last bus stop, and the house behind it.
      stands: [
        [-202, flowers, 1],
        [-142, home, 1.12],
        [-28, (g) => vending(g, 0, 0, 1, 0, 0), 1.06],
        [56, busStop, 1.36],
        [142, (g) => bicycle(g, 0, 0, 1, 0, 0), 0.96],
      ],
      // On the way home from the sea, a good way off. The other one has a bicycle.
      farther: [[-446, (g) => person(g, 0, -LANE / 0.7, 1.06, ink.red, ink.roof, hair), 0.7]],
      few: [[-4, busStop, 1]],
      moves: (g, put, t, from) => {
        if (isCorner(from)) return put(-4, (pen) => passenger(pen, lookingOut(t)));
        put(-142, (pen) => shirts(pen, t), 1.12);
        put(56, (pen) => passenger(pen, lookingOut(t)), 1.36);
        if (RIDE.at > from + THIN) {
          const { x, way, rolled } = alongTheLane(t, from);
          put(x, (pen) => {
            // Nobody is flat, not even while turning.
            pen.scale(Math.abs(way) < 0.24 ? Math.sign(way || 1) * 0.24 : way, 1);
            rider(pen, 0, -LANE / RIDE.size, 1, ink.yellow, ink.tile, hair, rolled);
          }, RIDE.size);
        }
        // Now and then a gull goes by, a long way up.
        const u = ((t / 30) % 1) * 1.6;
        if (u > 1) return;
        g.globalAlpha = Math.min(1, u * 8, (1 - u) * 8);
        put(-190 + u * 380, () => {
          const flap = Math.sin(t * 5) * 2.4;
          at(g, 0, -92 + Math.sin(u * 9) * 5, 1, () => draw(g, `M-8 ${(-flap).toFixed(1)}Q-4-4 0 0Q4-4 8 ${(-flap).toFixed(1)}`, 1.1, tone(0.66, ink.line)));
        });
        g.globalAlpha = 1;
      },
    },
    library: {
      // The cool side of the street, where one can read until five.
      stands: [[-76, bigTree, 1], [-24, (g) => cat(g, 0, 0, 1, ink.ginger), 0.8], [22, (g) => person(g, 0, 0, 1.06, ink.teal, ink.roof, hair, ink.red), 1.6], [68, (g) => vending(g, 0, 0, 1, 0, 0), 1.2], [118, flowers, 0.8]],
    },
    calendar: {
      // The crossing at the end of the street: the 17:04 is on time.
      stands: [[-82, (g) => signalPost(g, 0, 0, 1, 1), 1.7], [-34, (g) => (person(g, 0, 0, 1.06, ink.pink, ink.roof, hair, ink.teal), person(g, 9, 0, 0.94, ink.teal, ink.tile, hair)), 1.6], [62, busStop, 1.3], [128, flowers, 0.9]],
    },
    facts: [
      (g) => (cat(g, 0, 0, 1.5, ink.ginger), sunflower(g, 27, 0, 34, 1)),
      waiting,
      (g) => noodles(g, -4, 0, 0),
    ],
    perch: (g) => {
      cat(g, -20, 0.4, 1.7, ink.ginger);
      at(g, -78, 0, 1.3, () => noodles(g, 0, 0, 0));
      riceBall(g, -108, 0.4, 1.3);
      for (const [x, h, lean] of [[8, 44, 2], [17, 30, 3]]) sunflower(g, x, 0.6, h, lean);
    },
    panel: (g, { w, r }) => {
      draw(g, `M${r + 4} .4C${r + 18} -3 ${r + 30} 3 ${r + 46} 0S${r + 66} 2 ${r + 74} .4`, 1.1, tone(light ? 0.7 : 0.56, ink.leaf));
      for (const [dx, turn, size] of [[10, -0.4, 4.6], [22, 0.5, 5], [36, -0.2, 4.4], [52, 0.4, 4.8], [66, -0.5, 4]]) leafy(g, r + dx, 0.4, size, turn);
      bloom(g, r + 29, -1, 4, ink.roof);
      bloom(g, r + 59, -0.6, 3.2, ink.pink);
      for (const [i, dx] of [20, 32, 52].entries()) bird(g, w - r - dx, 0.2, 0.86, i + 1);
    },
    key: (g, w, index) => {
      if (index % 2) bird(g, w - 7, 0.2, 0.62, index);
      else for (const a of [-0.6, 0.6]) leafy(g, 6, 0.6, 3.4, a);
    },
    lost,
    welcome,
    working,
    strip,
    parts,
    medal,
  };
}
