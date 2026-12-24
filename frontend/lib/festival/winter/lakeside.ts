import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { spread, stretchArea, wholeStretch } from "../onTools";
import { winterInks } from "./inks";
import { shore } from "./shore";

type Room = NonNullable<Part["room"]>;
/** Narrower than this nothing fits beside the title, and under `WIDE` only the fisher and a birch do. */
const NARROWEST = 60;
const WIDE = 300;
/** The width the small scene is drawn for. */
const SMALL = 104;
const TALLEST = 124;
/** How far up the lake's other shore is from the card's edge. */
const ACROSS = 17;
/** How long a skater takes for one loop and for one stride, in seconds. */
const LAP = 12;
const STRIDE = 2;
/** How deep a loop is, seen from the bank. */
const DEEP = 1.2;
/** The stretch the loops are drawn for; on a shorter one they are shorter. */
const ROOMY = 440;

/**
 * Who is out on the ice, how far left of the last one, how far up the lake, and how large: the further out the smaller. They keep to groups,
 * with open ice between, and leave the fisher alone. Each goes round a long flat loop: `reach` is how far to either side of its place, and
 * `late` how far behind the others of its group it is, in seconds.
 */
const SKATERS: { off: number; up: number; size: number; dir: number; coat: "rose" | "ochre" | "teal"; swing: number; reach: number; late?: number; stick?: boolean }[] = [
  { off: 0, up: 8.2, size: 1.16, dir: -1, coat: "rose", swing: 0.8, reach: 34 },
  { off: 72, up: 13.2, size: 0.72, dir: 1, coat: "ochre", swing: -0.6, reach: 24 },
  { off: 87, up: 13.4, size: 0.66, dir: 1, coat: "teal", swing: 0.4, reach: 24, late: 0.5 },
  // A game with a puck, far out: each keeps to a stretch of their own.
  { off: 268, up: 13, size: 0.74, dir: 1, coat: "rose", swing: 0.9, reach: 12, stick: true },
  { off: 297, up: 14.2, size: 0.64, dir: 1, coat: "teal", swing: -0.4, reach: 10, late: 3.4, stick: true },
  { off: 238, up: 11.6, size: 0.82, dir: -1, coat: "ochre", swing: 0.2, reach: 12, late: 1.6, stick: true },
  { off: 208, up: 14, size: 0.66, dir: -1, coat: "teal", swing: 0.6, reach: 11, late: 5, stick: true },
  { off: 446, up: 9.8, size: 1, dir: 1, coat: "teal", swing: 1, reach: 58 },
  { off: 648, up: 14.4, size: 0.58, dir: -1, coat: "ochre", swing: 0.3, reach: 24 },
  { off: 657, up: 14.4, size: 0.5, dir: -1, coat: "rose", swing: -0.5, reach: 24, late: 0.4 },
  { off: 880, up: 12.4, size: 0.76, dir: 1, coat: "rose", swing: 0.5, reach: 44 },
];

/** A small frozen lake seen from its bank, somebody fishing through the ice and two people skating: beside the Articles page's title, on the card under it, and in the admin. */
export function lakeBeside(look: Look) {
  const { light, tone } = look;
  const { ice, snow } = winterInks(look);
  const { birch, reeds, skater } = shore(look);
  const pick = dayOrNight(look);
  const white = light ? "#ffffff" : tone(0.8, snow);
  const rim = light ? tone(0.42, ice) : tone(0.8, snow);

  /** Somebody on an upturned bucket, watching a line. Faces right; the hole is 25 away. */
  const fisher = (g: Pen) => {
    const coat = pick("#3f6f9c", "#5f8fbe"), dark = pick("#2f3b54", "#8fa0c0"), skin = pick("#d9a987", "#e2b896");
    // The hole: a rim of slush round dark water.
    fill(g, white, "M17.6 .4 a7.6 2.5 0 1 0 15.2 0 a7.6 2.5 0 1 0 -15.2 0");
    line(g, rim, 0.5, "M17.6 .4 a7.6 2.5 0 1 0 15.2 0 a7.6 2.5 0 1 0 -15.2 0");
    fill(g, pick("#3d6488", "#0c1a2c"), "M19.8 .3 a5.4 1.5 0 1 0 10.8 0 a5.4 1.5 0 1 0 -10.8 0");
    fill(g, pick("#b9573f", "#a3553f"), "M-6.4 -8 h9.6 l-1.2 8.6 h-7.2 z");
    line(g, pick("#8d3f2d", "#c87a60"), 0.7, "M-6.6 -7.8 h10 M-5.8 -4 h8.4");
    // Boots, legs, a thick coat, a hood with fur.
    line(g, dark, 3.4, "M-1 -9.4 L7.6 -9.2 L8 -2");
    fill(g, pick("#4a3b34", "#a08c7e"), "M6 -2.6 h4 l3.2 1.6 q.6 1.6 -.6 1.6 h-6.6 z");
    fill(g, coat, "M-5.4 -7.6 C-7.4 -15 -5 -22.4 .6 -23 C5.4 -23 6.8 -16 5.8 -7.8 Z");
    line(g, tone(light ? 0.86 : 0.5, light ? [44, 82, 120] : [120, 160, 200]), 0.6, "M2.4 -21.6 C4.2 -17 4 -12 3.6 -8");
    line(g, coat, 3.2, "M1.4 -19 L6 -14.4 L11 -15.2");
    fill(g, dark, "M10 -16.8 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0");
    fill(g, coat, "M-3.6 -23.6 C-4.6 -31 5 -32.4 5.8 -25.8 C6 -23.6 4 -21.6 1 -21.6 C-1.4 -21.6 -3.2 -22 -3.6 -23.6 Z");
    fill(g, skin, "M1.6 -25.6 a2.5 2.7 0 1 0 5 0 a2.5 2.7 0 1 0 -5 0");
    line(g, pick("#e9dfd2", "#d9d3cc"), 1.7, "M2.4 -29 C-.2 -27.6 0 -23.8 2.6 -22.4");
    line(g, dark, 0.7, "M5 -26 h.1");
    // A short rod, and the line going down.
    line(g, pick("#6f4f35", "#b8977a"), 0.9, "M9.4 -14.8 L25 -20.4");
    line(g, pick("rgba(70,90,120,.75)", "rgba(210,226,246,.7)"), 0.45, "M25 -20.4 L25.2 .2");
  };
  /** What came along: a tin box, a thermos, and at night a lantern by the hole. */
  const kit = (g: Pen) => {
    fill(g, pick("#7a92ae", "#6d86a6"), "M-7 -6 h13 v6.4 h-13 z");
    line(g, pick("#5a7290", "#9db4d2"), 0.6, "M-7 -3.8 h13 M-2.6 -6 q2 -2.8 4.2 0");
    fill(g, pick("#c0453f", "#c9605a"), "M8.4 -8.4 h3 v8.8 h-3 z");
    fill(g, pick("#e8e4dc", "#d5dbe6"), "M8.4 -9.8 h3 v1.6 h-3 z");
  };
  const lantern = (g: Pen) => {
    if (!light) {
      glow(g, 0, -4, 34, [255, 198, 120], 0.34);
      haze(g, 0, 1, 34, 4, 0, "rgb(255,198,120)", 0.34);
    }
    fill(g, pick("#e9c98a", "#ffdf9c"), "M-1.9 -6.6 h3.8 v5.2 h-3.8 z");
    line(g, pick("#46546c", "#54627c"), 0.8, "M-2.4 -6.8 h4.8 M-2.6 -1.2 h5.2 M0 -7 v-1.6 M-1.9 -8.2 q1.9 -2.6 3.8 0 M0 -6.6 v5.2");
  };

  /** The ice, from the card's edge to the far shore. It thins out at both ends, so it belongs to the page and is not a picture on it. */
  const sheet = (g: Pen, x: number, w: number, y: number) => {
    const across = (rgb: readonly number[], alpha: number) => {
      const G = g.createLinearGradient(x, 0, x + w, 0);
      for (const [u, share] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) G.addColorStop(u, `rgba(${rgb.join()},${alpha * share})`);
      return G;
    };
    const q = seeded(11);
    const far = y - ACROSS;
    // Low hills and a wood on the other side.
    g.fillStyle = across(ice, light ? 0.16 : 0.1);
    g.beginPath();
    g.moveTo(x, far);
    for (let u = 0; u <= 1; u += 0.02) g.lineTo(x + w * u, far - 5 - 13 * Math.sin(u * 3.1) - 5 * Math.sin(u * 11 + 1));
    g.lineTo(x + w, far);
    g.fill();
    g.fillStyle = across(light ? [84, 118, 150] : [120, 150, 186], light ? 0.5 : 0.34);
    for (let tx = x; tx < x + w; tx += 2.2 + q() * 3) {
      // They stand in clumps, taller in the middle of one, with a clearing here and there.
      const clump = Math.sin(tx * 0.019 + 1) * Math.sin(tx * 0.0067 + 2);
      const h = (3 + q() * 5.4) * (1 + 0.9 * clump);
      if (h < 2.2 || clump < -0.72) continue;
      g.beginPath();
      g.moveTo(tx - 1.7, far + 0.4);
      g.lineTo(tx, far - h);
      g.lineTo(tx + 1.7, far + 0.4);
      g.fill();
    }
    g.fillStyle = across(ice, light ? 0.22 : 0.16);
    g.fillRect(x, far, w, ACROSS);
    g.strokeStyle = across(light ? [255, 255, 255] : snow, light ? 0.9 : 0.42);
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(x, far + 0.4);
    g.lineTo(x + w, far + 0.4);
    g.stroke();
    // Sheens, and the long cracks seen from the side.
    for (let i = 0; i < w / 18; i++) {
      const sx = x + w * (0.05 + q() * 0.85);
      const sy = far + 2 + q() * (ACROSS - 3);
      g.strokeStyle = across(light ? [255, 255, 255] : snow, (light ? 0.9 : 0.26) * (0.4 + q() * 0.6));
      g.lineWidth = 0.5 + q() * 0.5;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + 8 + q() * 34, sy + (q() - 0.5) * 0.6);
      g.stroke();
    }
    if (w > WIDE) for (const [from, to, dy] of [[0.24, 0.5, 9], [0.46, 0.4, 7], [0.58, 0.66, -6]]) {
      g.strokeStyle = across(light ? [104, 152, 204] : [206, 226, 248], light ? 0.6 : 0.5);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x + w * from, far + (dy > 0 ? 3 : 12));
      g.quadraticCurveTo(x + w * (from + to) * 0.5, far + 4 + dy * 0.3, x + w * to, far + (dy > 0 ? 3 : 12) + dy);
      g.stroke();
    }
  };
  /** Snow lying where the lake meets its bank, over the card's edge. */
  const bank = (g: Pen, x: number, y: number, w: number, h: number) => {
    const path = `M${x - w / 2} ${y} C${x - w * 0.3} ${y - h} ${x + w * 0.1} ${y - h * 1.15} ${x + w / 2} ${y} Z`;
    fill(g, white, path);
    line(g, rim, 0.5, `M${x - w / 2} ${y} C${x - w * 0.3} ${y - h} ${x + w * 0.1} ${y - h * 1.15} ${x + w / 2} ${y}`);
  };

  const small = (g: Pen, { x, w }: Room, y: number) => {
    const s = Math.min(1, w / SMALL);
    sheet(g, x, w, y);
    birch(g, seeded(5), x + w * 0.8, y, 66 * s, 4.2 * s, 0.04);
    bank(g, x + w * 0.8, y + 1, 26 * s, 5);
    at(g, x + w * 0.24, y - 1, 0, 0.96 * s, () => fisher(g));
  };
  const farthestFirst = [...SKATERS].sort((a, b) => b.up - a.up);
  const coats = { rose: light ? [190, 74, 82] : [220, 116, 122], ochre: light ? [208, 152, 58] : [236, 190, 110], teal: light ? [58, 128, 140] : [112, 184, 194] } satisfies Record<string, Rgb>;
  /** Everybody who is out on the lake left of `from`, `t` seconds into a round. At 0 everybody is at their own place. */
  const skating = (g: Pen, room: Room, from: number, y: number, t = 0) => {
    for (const { x: place, up, size, dir, coat, swing, reach, late = 0, stick } of spread(room, from, farthestFirst, room.free * 0.1)) {
      const wide = reach * Math.min(1, room.w / ROOMY);
      const start = (-dir / 4 - late / LAP) * TAU;
      const now = start + (t / LAP) * TAU;
      const along = (turn: number) => place + wide * (Math.cos(turn) - Math.cos(start));
      const across = (turn: number) => y - up + DEEP * (Math.sin(turn) - Math.sin(start));
      // The mark they leave.
      g.strokeStyle = light ? "rgba(255,255,255,.95)" : "rgba(196,214,246,.5)";
      g.lineWidth = 0.6 * size;
      g.beginPath();
      for (let i = 0; i < 16; i++) g.lineTo(along(now - i * 0.05), across(now - i * 0.05) + 0.6);
      g.stroke();
      at(g, along(now), across(now), 0, size, () => {
        // They turn round at either end, not from one frame to the next.
        g.scale(Math.max(-1, Math.min(1, -Math.sin(now) * 5)), 1);
        skater(g, 0, 0, 1, 1, coats[coat], swing * Math.cos((t / STRIDE) * TAU));
        if (stick) line(g, pick("#6f4f35", "#c8a98a"), 0.55 / size, "M3.6 -8 L8.4 -.2 h1.8");
      });
    }
  };
  const large = (g: Pen, room: Room, y: number) => {
    const { x, w } = room;
    const lake = wholeStretch(room);
    const put = (share: number) => x + w * share;
    const q = seeded(8);
    sheet(g, lake.x, lake.w, y);
    // One shore, at the end the reader comes from; the rest is open ice.
    birch(g, q, put(0.765), y, 58, 3.8, -0.06);
    birch(g, q, put(0.8), y, 82, 4.6, -0.03);
    birch(g, q, put(0.845), y, 104, 6, 0.02);
    birch(g, q, put(0.885), y, 62, 3.4, 0.08);
    reeds(g, 24, put(0.7), put(0.755), () => y, 11, 17);
    bank(g, put(0.825), y + 1.4, w * 0.2, 9);
    const seat = put(0.565);
    at(g, seat - 22, y - 1.6, 0, 1, () => kit(g));
    at(g, seat, y - 2, 0, 1.12, () => fisher(g));
    at(g, seat + 45, y - 1.4, 0, 1.05, () => lantern(g));
  };

  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const y = room.floor - 0.5;
    const area = stretchArea(room, TALLEST);
    if (room.w < WIDE) return { area, still: (g) => small(g, room, y) };
    return { area, still: (g) => large(g, room, y), move: (g, t) => skating(g, room, room.x + room.w * 0.33, y, t) };
  };
  return { besideTitle, acrossLake: sheet, skating, bank, fisher, kit, lantern };
}
