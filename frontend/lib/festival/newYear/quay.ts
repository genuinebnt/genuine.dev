import type { Drawing, Part } from "../costume";
import { TAU, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { footOf, spread, stretchArea, wholeStretch } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { sailingBoat } from "./boats";
import { fireworks } from "./fireworks";
import { houses } from "./houses";
import { partyInks } from "./inks";
import { partyPaper } from "./paper";
import type { people } from "./people";

/** Narrower than this nothing fits beside the title, and under `WIDE` only the child and a lamp do. */
const NARROWEST = 60;
const WIDE = 300;
const TALLEST = 124;
/** How far up the harbour's other side is from the card's edge. */
const ACROSS = 15;
/** Seconds the festival's loop has room for: one round of rockets, and one swing of the balloon. */
const ROUND = 12;
const SWING = 6;
/** Seconds one rocket burns, and how often in a second a sparkler's sparks change. */
const BURNS = 2.6;
const BEATS = 9;
/** What there is of it further along the harbour, left of the party's own stretch, and smaller for being far off. */
const FAR_BOATS = [
  { off: 128, size: 0.6, dir: 1 },
  { off: 505, size: 0.5, dir: -1 },
  { off: 580, size: 0.42, dir: -1 },
] as const;
const FAR_SHOTS = [
  { off: 96, up: 86, R: 15, starts: 5 },
  { off: 372, up: 92, R: 18, starts: 7.8 },
  { off: 432, up: 80, R: 11, starts: 8.5 },
  { off: 790, up: 88, R: 13, starts: 2.2 },
];
const FAR_BALLOONS = [
  { off: 70, up: 78, size: 0.4, lag: 2 },
  { off: 318, up: 84, size: 0.34, lag: 3.4 },
  { off: 336, up: 74, size: 0.38, lag: 4.4 },
  { off: 742, up: 80, size: 0.32, lag: 0.7 },
];
const DEEP = { phone: 40, wide: 76 };
const HEADROOM = { phone: 24, empty: 40, lost: 90 };

/** The harbour from its quay: beside the Articles page's title while it is happening, and the morning after where a page is not. */
export function quay(look: Look, moving: boolean, { pair, child, lampPost, bunting, rockets, popper, hat }: ReturnType<typeof people>) {
  const { light, tone } = look;
  const { gold, rose, blue, lamp } = partyInks(look);
  const { bit, curl, balloon } = partyPaper(look);
  const { burst } = fireworks(look);
  const { row: town } = houses(look);
  const boat = sailingBoat(look);
  const pick = dayOrNight(look);
  const water: Rgb = light ? [128, 162, 204] : [92, 124, 180];

  const across = (g: Pen, x: number, w: number, rgb: Rgb, alpha: number, ends = 0.12) => {
    const G = g.createLinearGradient(x, 0, x + w, 0);
    for (const [u, share] of [[0, 0], [ends, 1], [1 - ends, 1], [1, 0]]) G.addColorStop(u, `rgba(${rgb},${alpha * share})`);
    return G;
  };
  /** The far side of the harbour with the water before it, from `y` up. Both thin out at the ends, so they belong to the page. */
  const farSide = (g: Pen, x: number, w: number, y: number, high: number) => {
    const far = y - ACROSS;
    const tall = (at: number) => smooth(((at - x) / w) * 5) * smooth(((x + w - at) / w) * 5) * (0.72 + 0.28 * Math.sin(at * 0.021 + 1));
    town(g, 31, x + w * 0.03, x + w * 0.95, far, high * 0.4, high, light ? 0.17 : 0.2, [0.1, 0.42], tall);
    g.fillStyle = across(g, x, w, water, light ? 0.24 : 0.2);
    g.fillRect(x, far, w, ACROSS);
    const q = seeded(12);
    for (let i = 0; i < w / 9; i++) {
      const [sx, sy] = [x + w * (0.05 + q() * 0.88), far + 1.5 + q() * (ACROSS - 3)];
      g.strokeStyle = across(g, x, w, light ? [255, 255, 255] : i % 3 ? lamp : [170, 196, 236], (light ? 0.8 : 0.34) * (0.4 + q() * 0.6));
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + 3 + q() * 13, sy);
      g.stroke();
    }
  };
  /** The quay's own stones, along the card's edge. */
  const stones = (g: Pen, x: number, w: number, y: number) => {
    g.fillStyle = across(g, x, w, light ? [168, 170, 178] : [96, 108, 134], light ? 0.75 : 0.7, 0.07);
    g.fillRect(x, y - 2.6, w, 2.8);
    g.fillStyle = across(g, x, w, light ? [110, 114, 126] : [40, 48, 66], 0.7, 0.07);
    for (let sx = x + 8; sx < x + w; sx += 17) g.fillRect(sx, y - 2.4, 0.6, 2.4);
  };
  const bollard = (g: Pen) => {
    const iron = pick(tone(0.7, [66, 76, 98]), tone(0.44, [150, 160, 184]));
    fill(g, iron, "M-2.4 0 V-6 h4.8 V0 z M-3.6 -5.8 q0 -3 3.6 -3 q3.6 0 3.6 3 z");
    line(g, pick("#b79a72", "#9a8468"), 1, "M-2.8 -3.6 h5.6 M-2.8 -2.4 h5.6");
  };

  // ── Beside the Articles title ──
  type Room = NonNullable<Part["room"]>;
  type Shot = { x: number; y: number; R: number; ink: Rgb; starts: number };
  const rounds = (g: Pen, shots: Shot[], t: number) => {
    shots.forEach(({ x, y, R, ink, starts }, i) => {
      const age = ((t - starts + ROUND) % ROUND) / BURNS;
      if (age < 1) burst(g, x, y, R, age, ink, i + 40);
    });
  };
  const farBalloons = (g: Pen, room: Room, y: number, q: number) => {
    for (const [i, { x, up, size, lag }] of spread(room, room.x, FAR_BALLOONS).entries())
      balloon(g, x + Math.sin(q + lag) * 1.4, y - up + Math.sin(q + lag * 2) * 1.4, size, [rose, blue, gold][i % 3], Math.sin(q + lag) * 0.05);
  };
  const farShots = (room: Room, y: number): Shot[] => spread(room, room.x, FAR_SHOTS).map((shot, i) => ({ ...shot, y: y - shot.up, ink: [rose, gold, blue][i % 3] }));
  /** Boats on the open water, which sail a little way and drift back in one round of `q`. */
  const farBoats = (g: Pen, room: Room, y: number, q: number) => {
    for (const [i, { x, size, dir }] of spread(room, room.x, FAR_BOATS).entries()) boat(g, { x: x + dir * Math.sin(q + i * 2) * 9, y: y - ACROSS + 5, size, hull: i % 2 ? gold : blue, dir }, false, false);
  };
  /** What is over the town left of a scene in which nothing moves: balloons by day, and rockets that stand open after dark. */
  const overTown = (g: Pen, room: Room, y: number) => {
    if (light) farBalloons(g, room, y, 0);
    else for (const { x, y: up, R, ink } of farShots(room, y)) burst(g, x, up, R, 0.5, ink, 40);
  };
  const drift = (g: Pen, room: Room, y: number, t: number) => {
    const { x, w } = room;
    const q = (t / SWING) * TAU;
    for (const [share, up, size, ink, lag] of [[0.33, 60, 0.62, gold, 0], [0.365, 72, 0.5, rose, 1.2], [0.7, 66, 0.56, blue, 2.6]] as const)
      balloon(g, x + w * share + Math.sin(q + lag) * 2, y - up + Math.sin(q + lag * 2) * 2, size, ink, Math.sin(q + lag) * 0.05);
    farBalloons(g, room, y, q);
  };
  const large = (g: Pen, room: Room, y: number) => {
    const { x, w } = room;
    const harbour = wholeStretch(room);
    const put = (share: number) => x + w * share;
    farSide(g, harbour.x, harbour.w, y, 34);
    boat(g, { x: put(0.298), y: y - 5, size: 0.98, hull: rose, dir: 1 }, true, false);
    boat(g, { x: put(0.76), y: y - 7, size: 0.8, hull: blue, dir: -1 }, false, false);
    stones(g, harbour.x, harbour.w, y);
    const posts = [put(0.2), put(0.4), put(0.6), put(0.8)];
    if (!light) for (const post of posts) haze(g, post, y - 1, 40, 4, 0, `rgb(${lamp})`, 0.34);
    // The left ones end under the line over the title.
    for (const [i, post] of posts.entries()) at(g, post, y - 1, 0, i === 0 ? 0.84 : 1, () => lampPost(g));
    // Tied to the tips of the lamps, over the paper hat.
    bunting(g, posts[1], y - 68, posts[2], y - 68, 7, 1);
    at(g, put(0.5), y - 2, 0, 1.06, () => pair(g));
    at(g, put(0.26), y - 1.4, 0, 1, () => bollard(g));
    at(g, put(0.335), y - 1.4, 0, 1, () => bollard(g));
    at(g, put(0.655), y - 1.4, 0, 0.96, () => rockets(g));
    const q = seeded(6);
    for (let i = 0; i < 26; i++) bit(g, put(0.12 + q() * 0.76), y - 1.2 - q() * 1.4, q, 0, 0.6);
  };
  const small = (g: Pen, { x, w }: Room, y: number) => {
    farSide(g, x, w, y, 24);
    stones(g, x, w, y);
    if (!light) haze(g, x + w * 0.24, y - 1, 26, 3, 0, `rgb(${lamp})`, 0.34);
    at(g, x + w * 0.24, y - 1, 0, 0.72, () => lampPost(g));
    at(g, x + w * 0.88, y - 1, 0, 0.62, () => rockets(g));
  };
  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w } = room;
    const y = room.floor - 0.5;
    const wide = w >= WIDE;
    const childAt = x + w * (wide ? 0.715 : 0.5);
    const shots: Shot[] = wide
      ? [[0.5, 99, 22, gold, 0.4], [0.3, 82, 20, blue, 3.6], [0.68, 92, 22, rose, 6.4], [0.42, 96, 17, gold, 9]].map(([share, up, R, ink, starts]) => ({ x: x + w * (share as number), y: y - (up as number), R: R as number, ink: ink as Rgb, starts: starts as number })).concat(farShots(room, y))
      : [{ x: x + w * 0.66, y: y - 62, R: 13, ink: gold, starts: 0.4 }, { x: x + w * 0.4, y: y - 66, R: 10, ink: rose, starts: 6 }];
    return {
      area: stretchArea(room, TALLEST),
      still: (g) => (wide ? large : small)(g, room, y),
      move: (g, t) => {
        if (wide) farBoats(g, room, y, (t / ROUND) * TAU);
        if (light && wide) drift(g, room, y, t);
        if (!light && moving) rounds(g, shots, t);
        // Without motion one stands still in the sky, wide open.
        if (!light && !moving) burst(g, shots[0].x, shots[0].y, shots[0].R, 0.5, shots[0].ink, 40);
        at(g, childAt, y - 1.4, 0, wide ? 1.12 : 1, () => child(g, moving ? Math.floor(t * BEATS) : 0));
      },
    };
  };

  // ── The morning after ──
  /** A gull that has found a ribbon. Faces left; its feet are at 0, 0. */
  const gull = (g: Pen) => {
    const [white, wing, tip] = [pick("#ffffff", "#dfe7f3"), pick("#a9b7c9", "#8797b2"), pick("#46505f", "#3a4458")];
    line(g, pick("#d98a3c", "#d99a58"), 0.9, "M-1.4 0 V-4.6 M1.8 0 V-4.6 M-3 .2 h2.6 M.2 .2 h2.6");
    fill(g, white, "M-6.6 -9.4 C-6.8 -5 -1.6 -3.4 3 -4.6 C6.4 -5.6 9.4 -8.6 12.4 -9.8 C8 -12.4 2.4 -13.8 -2.2 -13 C-2.8 -15.4 -3 -17.6 -5.6 -18.4 C-8.8 -19.2 -11 -16.6 -10.2 -13.8 C-9.6 -12 -7 -11.6 -6.6 -9.4 Z");
    if (light) line(g, "rgba(96,116,146,.6)", 0.5, "M-6.6 -9.4 C-6.8 -5 -1.6 -3.4 3 -4.6 C6.4 -5.6 9.4 -8.6 12.4 -9.8 M-2.2 -13 C-2.8 -15.4 -3 -17.6 -5.6 -18.4 C-8.8 -19.2 -11 -16.6 -10.2 -13.8 C-9.6 -12 -7 -11.6 -6.6 -9.4");
    fill(g, wing, "M-3 -11.8 C1 -13.6 8 -12.4 15.4 -8.8 C9.4 -7.8 3.4 -5.8 -.6 -7.2 C-2.8 -8.2 -3.6 -10 -3 -11.8 Z");
    fill(g, tip, "M9.4 -10.9 L15.4 -8.8 L8.6 -7.8 Z");
    fill(g, tip, "M-8 -15.6 a.7 .7 0 1 0 1.4 0 a.7 .7 0 1 0 -1.4 0");
    fill(g, pick("#e0a03a", "#e3b062"), "M-10 -15.2 L-14.6 -13.6 L-10 -13 Z");
    g.lineJoin = "round";
    line(g, tone(light ? 0.86 : 0.8, rose), 1.5, "M-13.4 -13.6 q-3 1 -2.6 3.6 q.6 2.6 -2 3.4 q-2 1 -1.2 3.6");
  };

  const morningAfter = (part: Part): Drawing => {
    const { w, h, phone, area, ground, besideNumber, clip } = footOf(part, DEEP, HEADROOM);
    const s = phone ? 0.8 : 1.45;
    const deep = h - ground;
    const edgeOf = h - deep * 0.52;
    const postAt = phone ? w - 112 : Math.min(w - 300, besideNumber - 60);
    const boatAt = { x: phone ? w - 42 : postAt + 150, y: edgeOf - (phone ? 4 : 7), size: phone ? 1.1 : 1.9, hull: rose, dir: -1 as const };
    const movesFrom = Math.max(0, postAt - 60 * s);
    return {
      area,
      movesIn: { x: movesFrom, y: area.y, w: w - movesFrom, h: area.h },
      still: (g) => {
        g.save();
        clip(g);
        const waterline = edgeOf - (phone ? 13 : 26);
        const fromLeft = phone ? 0 : w * 0.2;
        town(g, 52, fromLeft, w + 10, waterline, phone ? 8 : 18, phone ? 22 : 54, light ? 0.13 : 0.15, [0.06, 0.16], (x) => smooth((x - fromLeft) / (w * 0.4)));
        const G = g.createLinearGradient(0, 0, w, 0);
        G.addColorStop(0, `rgba(${water},${light ? 0.08 : 0.06})`);
        G.addColorStop(1, `rgba(${water},${light ? 0.28 : 0.22})`);
        g.fillStyle = G;
        g.fillRect(0, waterline, w, edgeOf - waterline);
        const q = seeded(29);
        for (let i = 0; i < w / 14; i++) {
          g.fillStyle = light ? "rgba(255,255,255,.85)" : "rgba(190,210,242,.2)";
          g.fillRect(q() * w, waterline + 2 + q() * (edgeOf - waterline - 4), 5 + q() * 18, 0.7);
        }
        // The quay: a kerb, then paving.
        g.fillStyle = tone(light ? 0.12 : 0.13);
        g.fillRect(0, edgeOf, w, h - edgeOf);
        g.fillStyle = tone(light ? 0.22 : 0.24);
        g.fillRect(0, edgeOf, w, phone ? 2.4 : 3.4);
        g.strokeStyle = tone(light ? 0.2 : 0.2);
        g.lineWidth = 0.7;
        g.beginPath();
        for (let row = 0, y = edgeOf + (phone ? 9 : 13); y < h; row++, y += 11 + row * 4) {
          g.moveTo(0, y);
          g.lineTo(w, y);
          for (let x = row % 2 ? 24 : 52; x < w; x += 56) {
            g.moveTo(x, y);
            g.lineTo(x - 3, y - (row ? 11 : phone ? 6 : 9));
          }
        }
        g.stroke();
        // What the night left.
        const lie = seeded(61);
        for (let i = 0; i < (phone ? 60 : 190); i++) {
          const u = lie() ** 0.8;
          at(g, u * w, edgeOf + 5 + lie() * (h - edgeOf - 8), 0, phone ? 0.9 : 1.25, () => bit(g, 0, 0, lie, 0, 0.5));
        }
        for (const [share, down, ink] of [[0.09, 0.5, rose], [0.3, 0.72, blue], [0.47, 0.42, gold]] as const) at(g, w * share, edgeOf + (h - edgeOf) * down, 0, phone ? 0.8 : 1.2, () => curl(g, 0, 0, ink, 8));
        at(g, phone ? w * 0.42 : postAt - 150, edgeOf + (h - edgeOf) * 0.6, 1.32, 1, () => hat(g, phone ? 17 : 27));
        at(g, phone ? w * 0.2 : postAt - 240, edgeOf + (h - edgeOf) * 0.8, -1.2, s, () => popper(g, blue));
        g.fillStyle = light ? "rgba(70,86,116,.16)" : "rgba(4,8,18,.4)";
        g.beginPath();
        g.ellipse(postAt, edgeOf + 6 * s, 11 * s, 2 * s, 0, 0, TAU);
        g.fill();
        at(g, postAt, edgeOf + 6 * s, 0, s * 1.5, () => bollard(g));
        at(g, postAt, edgeOf + 6 * s - 8.8 * s * 1.5, 0, s, () => gull(g));
        g.restore();
      },
      move: (g, t) => {
        const q = (t / SWING) * TAU;
        g.save();
        clip(g);
        at(g, boatAt.x, boatAt.y + Math.sin(q) * 0.7, Math.sin(q + 0.6) * 0.02, 1, () => boat(g, { ...boatAt, x: 0, y: 0 }, !light, false));
        // A balloon somebody tied to the bollard and forgot.
        const tied = { x: postAt + 4 * s, y: edgeOf + 1 };
        at(g, tied.x, tied.y, 0.5 + Math.sin(q) * 0.05, 1, () => balloon(g, 0, -32 * s * 1.1, s * 1.1, gold, 0));
        g.restore();
      },
    };
  };

  return { besideTitle, overTown, morningAfter, farSide, stones };
}
