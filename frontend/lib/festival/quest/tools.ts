import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { at, fill, line } from "../pen";
import { thinSmoke } from "../smoke";
import { passed, places, traveller as along } from "../strip";
import { WIDE_PLACE } from "../vista";
import { gathers, isCorner, nightStars, type Stand, type WorldTools } from "../worldTools";
import type { Icons } from "./icons";
import type { things } from "./things";

/** Seconds a page of the assistant's book takes to turn. */
const PAGE = 1.5;
/** Seconds in which everything beside the Articles title is back where it was. */
const PERIOD = 12;
/** Where the road comes to the camp, from the left end of the place. */
const CAMP = 336;
/** Where the country goes on for more than this, there is life in the far half of it too. */
const FAR_COUNTRY = 300;
const EARTH: Rgb = [198, 160, 104];

/** Fantasy quest on the pages beyond Home and on the site's own tools: the same country, seen from the road. */
export function questTools(look: Look, drawn: Icons, { grass, signpost, chest, lantern, books, cross, traveller, fire }: ReturnType<typeof things>): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pencil, wash, stroke, shape, paint, STOPS } = drawn;
  const [village, windmill, , , , , , , , , , , , , , castle] = STOPS;
  const trailInk = wash(ink.trail, 0.94);

  /** Someone on their way with a pack and a staff, about 21 high. Faces right; `step` swings the legs. */
  const walker = (g: Pen, step = 0) => {
    const swing = Math.sin(step) * 1.6;
    stroke(g, [[-0.4, -5], [-1.6 - swing, 0], [-0.4 - swing, 0]], true, 1.5, wash(ink.wood, 1));
    stroke(g, [[0.8, -5], [1.6 + swing, 0], [3 + swing, 0]], true, 1.5, wash(ink.wood, 1));
    stroke(g, [[5.4, 0], [4.4, -17.4]], true, 0.9, wash(ink.wood, 1));
    g.beginPath();
    g.roundRect(-5.4, -12.4, 4.4, 6.2, 1.6);
    paint(g, true, ink.wood, 0.7, 0.45);
    g.beginPath();
    g.moveTo(-3.4, -3);
    g.quadraticCurveTo(-2.8, -9, -0.8, -13);
    g.lineTo(1.6, -13);
    g.quadraticCurveTo(3.4, -8.6, 3.4, -3.4);
    g.quadraticCurveTo(0, -2.2, -3.4, -3);
    paint(g, true, ink.pine, 0.88, 0.5);
    stroke(g, [[1, -10.6], [4.6, -8.8]], true, 1.2, wash(ink.pine, 1));
    g.beginPath();
    g.arc(0.7, -14.8, 2.2, 0, TAU);
    paint(g, true, [224, 180, 150], 0.84, 0.4);
    shape(g, [[-3.6, -15.4], [-1.4, -16.8], [-1.6, -21.4], [2.2, -17.2], [4.6, -16.6]], true, ink.slate, 0.9, 0.5);
  };

  /** Mountains as one range: the high peaks stand together, with the low ones at their feet. */
  const range = (g: Pen, x: number, w: number, y: number, high: number, rise: (u: number) => number = () => 1) => {
    const q = seeded(17);
    const peaks = [];
    for (let far = x + 20; far < x + w - 16; far += high * (0.6 + q() * 1.5)) {
      const h = high * (0.45 + (0.5 + 0.5 * Math.sin((far - x) * 0.031 + 5)) * 0.8 + q() * 0.4) * rise((far - x) / w) * smooth(((far - x) / w) * 6) * smooth(((x + w - far) / w) * 6);
      if (h > high * 0.3) peaks.push({ far, h, across: h * (1.5 + q() * 0.7) });
    }
    for (const [i, { far, h, across }] of peaks.sort((a, b) => b.h - a.h).entries()) drawn.mountain(g, far, y, across, h, false, 30 + i);
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    const tall = (at: number) => smooth(((at - x) / w) * 6) * smooth(((x + w - at) / w) * 6);
    const q = seeded(17);
    g.save();
    // Far off the map is still only a line.
    g.globalAlpha = 0.6;
    range(g, x, w, y, high, gathers(0.34, 0.2));
    g.globalAlpha = 0.85;
    for (let near = x + 12; near < x + w - 8; near += 11 + q() * 34) {
      const k = tall(near);
      if (k < 0.2) continue;
      // Woods and clearings, not a hedge.
      if (Math.sin(near * 0.024 + 1) < -0.1) continue;
      if (q() < 0.62) drawn.pineTree(g, near, y, high * (0.3 + q() * 0.22) * k, true, 0.5 + q() * 0.24);
      else drawn.roundTree(g, near, y, high * (0.1 + q() * 0.04) * k, true, Math.round(near));
    }
    g.restore();
    g.fillStyle = thinningOut(g, x, w, ink.leaf, light ? 0.62 : 0.5, 0.1);
    g.fillRect(x, y - 1.4, w, 2.4);
    for (let tuft = x + w * 0.08; tuft < x + w * 0.9; tuft += 26 + q() * 60) grass(g, tuft, y - 0.6, 8 + q() * 16, Math.round(tuft));
  };
  /** Where the castle stands in a country that begins at `x`. */
  const castleFrom = (x: number) => -WIDE_PLACE / 2 - Math.max(20, (-WIDE_PLACE / 2 - x) * 0.5 - 40);
  /** The far side of the country: one range of mountains, and the road that climbs to the castle at the foot of it. */
  const onward: WorldTools["onward"] = (g, x, w) => {
    if (!light) nightStars(g, x, w);
    const more = w - WIDE_PLACE;
    const k = Math.min(1, 0.5 + more / 1000);
    const castleAt = castleFrom(x);
    g.save();
    g.globalAlpha = 0.6;
    // The highest is left of the castle, and all the others lean on it.
    for (const [i, [dx, h, across]] of ([[-46, 62, 150], [-112, 44, 118], [22, 47, 112], [-176, 27, 92], [84, 30, 90], [136, 17, 64], [-232, 14, 60]] as const).entries())
      if (castleAt + dx * k - (across * k) / 2 > x + 10) drawn.mountain(g, castleAt + dx * k, 0, across * k, h * k, false, 70 + i);
    g.restore();
    /** Meadows that rise to the castle's hill, and roll on low past the village. */
    const swell = (u: number, middle: number, high: number, wide: number) => high * Math.exp(-(((u - middle) / wide) ** 2));
    const top = (u: number) => -swell(u, castleAt, 17 * k, 96 * k) - swell(u, castleAt + 190 * k, 4, 70);
    // Low hills behind the village, one longer than the other.
    const hills = (u: number) => -smooth((u - castleAt - 24) / 90) * (swell(u, x + more + 96, 21, 92) + swell(u, x + more + 244, 13, 74));
    g.fillStyle = tone(light ? 0.2 : 0.26, ink.leaf);
    g.beginPath();
    g.moveTo(castleAt, 0);
    for (let u = castleAt; u <= x + w - 40; u += 4) g.lineTo(u, hills(u));
    g.lineTo(x + w - 40, 0);
    g.fill();
    for (const under of [ground, null]) {
      if (under) g.fillStyle = under;
      else g.fillStyle = thinningOut(g, x, w, ink.leaf, light ? 0.42 : 0.4, 0.12);
      g.beginPath();
      g.moveTo(x, 1);
      for (let u = x; u <= x + w; u += 4) g.lineTo(u, top(u) - (under ? 0 : 1.4));
      g.lineTo(x + w, 1);
      g.fill();
    }
    at(g, castleAt, top(castleAt) + 1, 0, 0.94 * k, () => castleHere(g));
    // The road: wide at the camp, past the village, a thread at the gate.
    const road = Array.from({ length: 41 }, (_, i) => {
      const u = i / 40;
      const along = castleAt + 4 + u * (x + more + CAMP - castleAt);
      return [along, top(along) * (1 - 0.34 * Math.sin(u * Math.PI * 2.4) ** 2) + 1.4 + u * 0.6, 0.7 + u * 1.9] as const;
    });
    const earth = g.createLinearGradient(x + more + CAMP - 70, 0, x + more + CAMP, 0);
    earth.addColorStop(0, `rgba(${EARTH},${light ? 0.8 : 0.5})`);
    earth.addColorStop(1, `rgba(${EARTH},0)`);
    g.fillStyle = earth;
    g.beginPath();
    for (const [a, b] of road) g.lineTo(a, b);
    for (const [a, b, wide] of [...road].reverse()) g.lineTo(a, b - wide);
    g.fill();
    // Somebody has nearly made it.
    if (more > FAR_COUNTRY) {
      const [a, b] = road[18];
      at(g, a, b, 0, 0.5, () => walker(g, 0.8));
    }
    // One wood on the near side of the hill, and a few that stand alone.
    for (const [dx, h, dense] of [[98, 22, 0.62], [107, 29, 0.56], [117, 24, 0.7], [125, 33, 0.6], [137, 26, 0.66], [146, 18, 0.7], [-88, 19, 0.6], [-97, 13, 0.7], [-190, 11, 0.6]] as const) {
      const tree = castleAt + dx * k;
      if (tree > x + 40) drawn.pineTree(g, tree, top(tree) + 0.6, h * k, true, dense);
    }
  };
  const mill = (turn: number) => (g: Pen) => {
    windmill(g, true);
    drawn.sails(g, turn, true);
  };
  const byTheFire = (g: Pen) => {
    traveller(g, -22, 0, 1.3, ink.slate, 1, "staff");
    traveller(g, 22, 0, 1.3, ink.roof, -1, "bow");
  };
  const flames = (t: number) => (g: Pen) => fire(g, 0, 0, 1.1, (t / 6) * TAU);
  const scholarsTower = (g: Pen) => {
    drawn.tower(g, 0, 0, 25, 62, true, ink.roof, 13);
    for (const y of [-52, -36, -20]) drawn.windowAt(g, y === -36 ? 2 : -6, y, true, 3.4, 5.6);
  };
  const castleHere = (g: Pen) => at(g, 0, -4, 0, 1, () => castle(g, true));
  const smoke = thinSmoke(look);
  /** One house of the village has its fire lit: its chimney ends at 8.2, -24. */
  const villageAtHome = (g: Pen) =>
    at(g, 0, -3, 0, 1, () => {
      shape(g, [[7.2, -15], [7.2, -21], [9.4, -21], [9.4, -15]], true, ink.stone, 0.84, 0.5);
      village(g, true);
    });
  /** A bird a long way off. `lift` moves the tips of its wings. */
  const bird = (g: Pen, lift = 0) => line(g, pencil, 0.9, `M-5 ${-1.6 + lift}Q-2.6 ${-3.4 + lift * 0.4} 0 0Q2.6 ${-3.4 + lift * 0.4} 5 ${-1.6 + lift}`);
  /** The birds that know the way to the castle: from where it stands, how high and how large. */
  const BIRDS = [[118, -84, 1], [131, -91, 0.8], [149, -86, 0.7], [-206, -70, 0.6], [-219, -75, 0.5]] as const;
  /** The same birds where nothing moves, over the castle of a wide page. */
  const birdsAtRest = BIRDS.map(([dx, y, s]): Stand => [-520 + dx, (g) => at(g, 0, y, 0, s, () => bird(g))]);

  // ── A page that is not on the map ──
  /** Where every way is named and none is yours. */
  const crossroads = (g: Pen, number: string) => {
    signpost(g, 0, 0, 1.5);
    shape(g, [[-1.2, -25], [-1, -37], [1, -37], [1.2, -25]], true, ink.wood, 0.8, 0.6);
    shape(g, [[-3, -36], [15, -36.8], [19, -33.4], [15, -30], [-3, -30]], true, ink.wood, 0.84, 0.7);
    g.fillStyle = light ? "#fffaf0" : tone(0.96, ink.line);
    g.font = "600 5px ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText(number, 6.4, -31.6);
  };
  /** A clearing at the edge of the wood, where the road ends. */
  const offTheMap: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 54, empty: 100, lost: 124 },
    draw: (g, { w, h, ground, phone, number, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.12;
      const mid = phone ? w - 92 : Math.min(w - 250, besideNumber + 6);
      const y = (ground + h) / 2 - (phone ? 6 : 10);
      const meadow = (top: (x: number) => number, alpha: number) => {
        const G = g.createLinearGradient(from, 0, from + w * 0.3, 0);
        G.addColorStop(0, `rgba(${ink.leaf},0)`);
        G.addColorStop(1, `rgba(${ink.leaf},${alpha})`);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(from, h);
        for (let x = from; x <= w + 6; x += 6) g.lineTo(x, top(x));
        g.lineTo(w + 6, h);
        g.fill();
      };
      const far = (x: number) => y - 6 * s * Math.exp(-(((x - mid - 130 * s) / (90 * s)) ** 2)) + Math.sin(x * 0.012) * 1.6 * s;
      const near = (x: number) => y + (9 + Math.sin(x * 0.009 + 1) * 3) * s;
      g.globalAlpha = 0.5;
      range(g, mid - 190 * s, 420 * s, y + 4, 40 * s);
      g.globalAlpha = 1;
      at(g, mid + 118 * s, far(mid + 118 * s) + 1, 0, s * 0.86, () => castleHere(g));
      meadow(far, light ? 0.3 : 0.26);
      // The wood stands round the clearing, its tallest trees at the back.
      const wood = [[-150, 20, 0], [-132, 27, 1], [-112, 24, 2], [-101, 37, 0], [-86, 46, 1], [-68, 38, 2], [58, 34, 1], [70, 47, 0], [84, 30, 3]];
      for (const [dx, tall, back] of phone ? wood.filter(([dx]) => dx > -100 && dx < 80) : wood) drawn.pineTree(g, mid + dx * s, near(mid + dx * s) - (3 - back) * 1.4 * s, tall * s, true, 0.56 + (back % 3) * 0.1);
      meadow(near, light ? 0.5 : 0.4);
      // The road comes in out of nothing and stops at the traveller's feet.
      const ends = mid - 30 * s;
      for (let x = from + w * 0.08; x < ends; x += 9 * s) {
        g.globalAlpha = Math.min(1, ((x - from) / (ends - from)) * 1.5);
        g.strokeStyle = trailInk;
        g.lineWidth = 1.5 * s;
        g.beginPath();
        g.moveTo(x, near(x) + 9 * s + Math.sin(x * 0.02) * 2 * s);
        g.lineTo(x + 5 * s, near(x + 5 * s) + 9 * s + Math.sin((x + 5 * s) * 0.02) * 2 * s);
        g.stroke();
      }
      g.globalAlpha = 1;
      at(g, mid, near(mid) + 4 * s, 0, s, () => {
        if (!light) glow(g, 12, -8, 70, ink.lamp, 0.3);
        crossroads(g, number);
        at(g, -21, 1, 0, 1.36, () => walker(g));
        lantern(g, 19, 2, 1.3, 1);
        for (const [x, wide, seed] of [[-14, 14, 6], [4, 12, 9], [28, 18, 4], [-52, 16, 12]]) grass(g, x, 1.6, wide, seed);
      });
      for (const [dx, dy, wide, seed] of [[-96, 14, 22, 21], [62, 12, 26, 22], [110, 18, 20, 23], [-150, 19, 16, 24]]) grass(g, mid + dx * s, Math.min(h - 3, near(mid + dx * s) + dy * s), wide * s * 0.8, seed);
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    g.fillStyle = thinningOut(g, -half, WELCOME, ink.leaf, light ? 0.6 : 0.5);
    g.fillRect(-half, -1, WELCOME, 2);
    for (const [x, h] of [[-96, 17], [-84, 25], [96, 22], [107, 15]]) drawn.pineTree(g, x, 0, h, true, 0.7);
    signpost(g, -62, 0, 1.36);
    books(g, 54, 0, 1.06);
    lantern(g, 82, 0, 1.1);
    for (const [x, w, seed] of [[-112, 26, 3], [-54, 16, 5], [36, 12, 8], [84, 24, 9]]) grass(g, x, 0.4, w, seed);
  };
  /** An open book whose pages turn, with the assistant's star over it. */
  const working = (g: Pen, t: number) => {
    const paper = light ? "#fffaf0" : tone(0.86, [238, 228, 206]);
    const edgeInk = wash(ink.trail, 0.9);
    fill(g, edgeInk, "M-11.4 3.4 L0 6 L11.4 3.4 V10.4 L0 13 L-11.4 10.4 Z");
    for (const side of [-1, 1]) {
      const page = `M0 5 Q${side * 5} 1.6 ${side * 10.6} 3 V9.4 Q${side * 5} 8 0 11.6 Z`;
      fill(g, paper, page);
      line(g, pencil, 0.5, page);
      line(g, pencil, 0.5, `M${side * 2.6} 5.4 Q${side * 5} 4.2 ${side * 8.6} 4.8 M${side * 2.6} 7.6 Q${side * 5} 6.4 ${side * 8.6} 7`);
    }
    const turn = Math.cos(((t / PAGE) % 1) * Math.PI);
    fill(g, paper, `M0 5 Q${turn * 5} ${1.4 - (1 - Math.abs(turn)) * 4} ${turn * 10.4} ${3 - (1 - Math.abs(turn)) * 5} V${9.4 - (1 - Math.abs(turn)) * 5} Q${turn * 5} ${7 - (1 - Math.abs(turn)) * 3} 0 11.6 Z`);
    line(g, pencil, 0.5, `M0 5 Q${turn * 5} ${1.4 - (1 - Math.abs(turn)) * 4} ${turn * 10.4} ${3 - (1 - Math.abs(turn)) * 5} V${9.4 - (1 - Math.abs(turn)) * 5}`);
    const beat = (t / PAGE) * TAU;
    at(g, 0, -6 + Math.sin(beat / 2) * 0.7, 0, 1.05, () => assistantStar(g, look));
    for (let i = 0; i < 3; i++) {
      const u = (t / PAGE + i / 3) % 1;
      fill(g, `rgba(${ink.gold},${Math.sin(u * Math.PI) * 0.9})`, `M${(i - 1) * 6 - 0.8} ${1 - u * 9} l.8 -1.6 l.8 1.6 l-.8 1.6 z`);
    }
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    // What the reader has come past is on the map now.
    places(5, w, 64, (x, q, i) => {
      const up = passed(x, tip - 10, 26);
      if (!up || x > w - 40) return;
      g.globalAlpha = up;
      if (i % 3 === 1) drawn.house(g, x, 0, 5.6, 3.6 * up, true, i % 2 ? ink.roof : ink.slate);
      else drawn.pineTree(g, x, 0, (7 + q() * 4) * up, true, 0.66);
      g.globalAlpha = 1;
    });
    const end = w - 13;
    drawn.tower(g, end, 0, 6, 6.4, true, null);
    const flag = smooth((p - 0.985) / 0.015);
    if (flag) drawn.pennant(g, end, -9, 1 + 5 * flag, true);
    at(g, along(w, p), 0, 0, 0.62, () => walker(g, tip / 9));
  };

  // ── What reading earns ──
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const walked = Math.max(0, ...rows.filter(({ read }) => read).map(({ y }) => y));
    const bend = (y: number) => x + Math.sin(y * 0.06) * (phone ? 1.2 : 2);
    const way = (from: number, to: number, ink: string, width: number, dash: number[]) => {
      if (to <= from) return;
      g.strokeStyle = ink;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      for (let y = from; y <= to; y += 2) g.lineTo(bend(y), y);
      g.stroke();
      g.setLineDash([]);
    };
    way(walked, foot, pencil, 1.1, [2.4, 3.6]);
    way(-4, walked, trailInk, 1.7, [4.6, 3.4]);
    for (const { y, read } of rows) {
      const at = bend(y);
      g.fillStyle = look.ground;
      g.beginPath();
      g.arc(at, y, phone ? 5 : 6.6, 0, TAU);
      g.fill();
      if (read) cross(g, at, y, phone ? 3 : 4);
      else {
        g.strokeStyle = pencil;
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(at, y, phone ? 2.4 : 3.2, 0, TAU);
        g.stroke();
      }
    }
  };
  /** A seal of red wax on two ribbons: the quest is done. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    for (const side of [-1, 1]) {
      const long = 26 * p;
      if (long > 2)
        at(g, side * 6, R * 0.8, -side * 0.28, 1, () => {
          fill(g, wash(ink.gold, side < 0 ? 0.94 : 0.76), `M-4.6 0 h9.2 V${long} L0 ${long - 4.6} L-4.6 ${long} Z`);
          line(g, light ? "rgba(255,250,236,.7)" : "rgba(60,40,20,.5)", 0.7, `M-3 0 V${long - 2.8} M3 0 V${long - 2.8}`);
        });
    }
    const q = seeded(5);
    const rim = Array.from({ length: 13 }, (_, i) => [(i / 13) * TAU, R + 4.8 + q() * 3] as const);
    const spot = (i: number, more = 0) => {
      const [a, r] = rim[i % 13];
      return [Math.cos(a) * (r + more), Math.sin(a) * (r + more)] as const;
    };
    const blob = (more: number) => {
      g.beginPath();
      for (let i = 0; i <= 13; i++) {
        const [a, b] = [spot(i, more), spot(i + 1, more)];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
        if (!i) g.moveTo(...mid);
        else g.quadraticCurveTo(...a, ...mid);
      }
      g.arc(0, 0, R - 2.4, 0, TAU, true);
    };
    blob(0);
    g.fillStyle = wash(ink.trail, 0.96);
    g.fill("evenodd");
    // The rim the stamp pressed up, light on one side and dark on the other.
    for (const [r, from, colour] of [[R + 2.8, 2.6, "rgba(255,255,255,.34)"], [R + 2.8, -0.5, "rgba(60,10,4,.34)"], [R + 0.4, -0.5, "rgba(255,255,255,.22)"], [R + 0.4, 2.6, "rgba(60,10,4,.4)"]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(0, 0, r, from, from + 3);
      g.stroke();
    }
    for (const [i, u] of [[1, 0.3], [9, 0.6]] as const) {
      const [x, y] = spot(i, -2 - u);
      fill(g, "rgba(255,255,255,.32)", `M${x - 1.6} ${y} a1.6 .9 0 1 0 3.2 0 a1.6 .9 0 1 0 -3.2 0`);
    }
  };

  return {
    land,
    onward,
    shelf: {
      // Two rest at the edge of a wood. The village they came through is a morning behind them, and the castle further still.
      stands: [
        [-140, (g) => at(g, 0, -2.6, 0, 1, () => windmill(g, true)), 0.8],
        [-92, villageAtHome, 0.74],
        ...([[172, 58, 0.6], [187, 42, 0.7], [50, 46, 0.66]] as const).map(([x, h, k]) => [x, (g: Pen) => drawn.pineTree(g, 0, 0.6, h, true, k)] as const),
        [112, byTheFire, 1.3],
      ],
      few: [[12, castleHere, 0.86], [-30, (g) => windmill(g, true), 0.9]],
      moves: (g, put, t, from) => {
        const turn = (t / PERIOD) * TAU;
        const wind = (g: Pen) => drawn.sails(g, 0.3 + turn, true);
        if (isCorner(from)) return put(-30, wind, 0.9);
        put(-140, (g) => at(g, 0, -2.6, 0, 1, () => wind(g)), 0.8);
        put(-92, (g) => at(g, 8.2, -24, 0, 0.6, () => smoke(g, (t / PERIOD) * 2, 34)), 0.74);
        // Each flock goes round in the air over its own hill.
        if (from < -WIDE_PLACE / 2 - FAR_COUNTRY)
          for (const [i, [dx, y, s]] of BIRDS.entries()) {
            const own = turn - (i % 3) * 0.3;
            at(g, castleFrom(from) + dx + (Math.sin(own) + Math.sin((i % 3) * 0.3)) * 24 * s, y + Math.sin(own * 2) * 3 * s, 0, s, () => bird(g, Math.sin(turn * 9 + i * 2) * 1.5 * smooth(Math.sin(own + i) * 2 + 1)));
          }
        put(112, flames(t), 1.3);
      },
    },
    library: {
      // Where books are kept: a scholar's tower at the edge of the wood, and what was carried out of it to read.
      stands: [
        [-116, (g) => drawn.pineTree(g, 0, 0.6, 62, true, 0.62)],
        [-98, (g) => drawn.pineTree(g, 0, 0.6, 44, true, 0.7)],
        [-62, scholarsTower],
        [-24, (g) => chest(g, 0, 0, 0.66, 0.7)],
        [8, (g) => traveller(g, 0, 0, 1.5, ink.slate, 1, "staff")],
        [30, (g) => books(g, 0, 0, 0.66)],
        [48, (g) => lantern(g, 0, 0, 0.8)],
      ],
      farther: birdsAtRest,
    },
    calendar: {
      // Which way today: the signpost, somebody who has made up their mind, and the village they will reach tonight.
      stands: [[96, (g) => village(g, true), 1.9], [-28, (g) => signpost(g, 0, 0, 2.1)], [-82, (g) => walker(g, 0.8), 2], [6, (g) => lantern(g, 0, 0, 1.6)]],
      farther: birdsAtRest,
    },
    facts: [
      castleHere,
      (g) => {
        signpost(g, -13, 0, 1.6);
        at(g, 10, 0, 0, 1.5, () => walker(g));
      },
      (g) => at(g, 0, 0, 0, 1.25, () => mill(0.3)(g)),
    ],
    perch: (g) => {
      for (const [x, h, k] of [[4, 34, 0.7], [-9, 26, 0.62], [-118, 24, 0.62], [-104, 32, 0.72]]) drawn.pineTree(g, x, 0.6, h, true, k);
      at(g, -56, 0, 0, 1, () => byTheFire(g));
      fire(g, -56, 0, 1.1, 0.4);
      grass(g, -126, 0.6, 34, 12);
      grass(g, -20, 0.6, 28, 13);
    },
    panel: (g, { w, r }) => {
      grass(g, r + 6, 0.6, 30, 31);
      grass(g, w * 0.36, 0.6, 18, 32);
      grass(g, w - r - 34, 0.6, 24, 33);
    },
    key: (g, w, index) => grass(g, index % 2 ? w * 0.45 : 2, 0.6, w * 0.4, 50 + index),
    lost: offTheMap,
    welcome,
    working,
    strip,
    parts,
    medal,
  };
}
