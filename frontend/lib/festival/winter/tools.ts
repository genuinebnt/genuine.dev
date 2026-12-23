import { around, edge, type Costume, type Drawing, type Part } from "../costume";
import { flurry } from "../flurry";
import { TAU, seeded, smooth, type Look, type Pen } from "../look";
import { at } from "../pen";
import { shelfBeside } from "../shelf";
import { growingCrystal } from "./crystal";
import type { crystals } from "./frost";
import type { iceHut } from "./hut";
import { winterInks } from "./inks";
import type { lakeBeside } from "./lakeside";
import type { shore } from "./shore";

/** A ring narrower than this is the header's. The timer's card has a large one. */
const SMALL_RING = 40;
/** Seconds in which the thinking crystal grows, stays, and melts, and how long it takes to turn once. */
const GROWS = 3;
/** The welcome's ground, across. */
const GROUND = 250;

/** How far round a timer is, 0 to 1. While the reader rests the ring stays frozen. */
const timeSpent = (ring: HTMLElement) => (ring.hasAttribute("data-rest") ? 1 : (Number(ring.style.getPropertyValue("--p")) || 0) / 100);

type Drawn = { frost: ReturnType<typeof crystals>; shore: ReturnType<typeof shore>; hut: ReturnType<typeof iceHut>; lakeside: ReturnType<typeof lakeBeside> };

/** Winter on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { frost: { fern, frost }, shore: { birch, reeds, skater }, hut: { hut, skates }, lakeside: { bank, acrossLake } }: Drawn) {
  const { light, tone, ground: paper } = look;
  const { ice, snow, scarf } = winterInks(look);
  const crystal = growingCrystal(look);

  // ── The focus timer: a ring that freezes ──
  const freeze = (g: Pen, R: number, p: number) => {
    const small = R < SMALL_RING / 2;
    const from = -Math.PI / 2;
    const arc = (r: number, width: number, ink: string, a: number, b: number) => {
      g.strokeStyle = ink;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r, a, b);
      g.stroke();
    };
    arc(R, small ? 0.9 : 1.2, tone(light ? 0.24 : 0.26, ice), 0, TAU);
    if (p <= 0) return;
    const to = from + Math.min(1, p) * TAU;
    const width = small ? 2 : 3.8;
    arc(R, width, tone(light ? 0.42 : 0.46, ice), from, to);
    arc(R - width * 0.22, width * 0.24, light ? "#ffffff" : tone(0.9, snow), from, to);
    arc(R + width * 0.5, 0.5, tone(0.78, ice), from, to);
    // Ferns grow outwards only: inside are the timer's words.
    const q = seeded(8);
    const n = small ? 18 : 46;
    g.strokeStyle = tone(light ? 0.7 : 0.78, light ? ice : snow);
    g.lineWidth = small ? 0.5 : 0.6;
    for (let i = 0; i < n; i++) {
      const long = (small ? 1.4 : 2.6) + q() * (small ? 1.4 : i % 4 === 0 ? 7.4 : 4);
      const grown = smooth((p * n - i) / 3);
      if (grown <= 0) continue;
      const a = from + ((i + 0.4) / n) * TAU;
      fern(g, Math.cos(a) * (R + width * 0.5), Math.sin(a) * (R + width * 0.5), a, long * grown, 1);
    }
    if (p >= 1 && !small) for (let i = 0; i < 6; i++) at(g, Math.cos((i / 6) * TAU + 0.52) * (R + 5.4), Math.sin((i / 6) * TAU + 0.52) * (R + 5.4), i, 1, () => crystal(g, 7, 1));
  };
  const timerIce = ({ box, element }: Part): Drawing => ({
    area: around(box, 14),
    replaces: true,
    follows: {
      element,
      read: timeSpent,
      draw: (g, p) => at(g, box.w / 2, box.h / 2, 0, 1, () => freeze(g, box.w / 2 - (box.w < SMALL_RING ? 1.5 : 1), p)),
    },
  });

  // ── The assistant ──
  /** Round the assistant's star while it works a crystal grows, again and again. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 15, y: box.h / 2 - 15, w: 30, h: 30 },
    replaces: true,
    isSign: true,
    move: (g, t) => {
      // The round begins with it full grown, which is also how it looks without motion.
      const round = (t / GROWS + 0.7) % 1;
      at(g, box.w / 2, box.h / 2, (t / (GROWS * 4)) * TAU, 1, () => {
        g.globalAlpha = 1 - smooth((round - 0.86) / 0.14);
        crystal(g, 12.4, smooth(round / 0.66), { from: 3.4, width: 1.05 });
        g.globalAlpha = 1;
      });
      at(g, box.w / 2, box.h / 2, 0, 1, () => {
        g.fillStyle = light ? "#8a63d2" : "#b69cf4";
        g.fill(new Path2D("M0 -4.6 Q.7 -.7 4.4 0 Q.7 .7 0 4.6 Q-.7 .7 -4.4 0 Q-.7 -.7 0 -4.6 Z"));
      });
    },
  });
  /** The assistant's sign before a conversation stands on the ice between birches; somebody's skates are beside it. */
  const welcome = ({ box }: Part): Drawing => ({
    area: { x: (box.w - GROUND) / 2 - 10, y: -16, w: GROUND + 20, h: box.h + 28 },
    still: (g) =>
      at(g, box.w / 2, box.h + 2, 0, 1, () => {
        const end = GROUND / 2;
        const across = (rgb: readonly number[], alpha: number) => {
          const G = g.createLinearGradient(-end, 0, end, 0);
          for (const [share, a] of [[0, 0], [0.18, alpha], [0.82, alpha], [1, 0]]) G.addColorStop(share, `rgba(${rgb},${a})`);
          return G;
        };
        const q = seeded(8);
        birch(g, q, -96, 1, 44, 3.4, 0.05);
        birch(g, q, -80, 2, 58, 4, 0.03);
        birch(g, q, 94, 1, 52, 3.8, -0.05);
        reeds(g, 24, 74, 90, () => 1, 7, 13);
        g.fillStyle = across(ice, light ? 0.26 : 0.24);
        g.fillRect(-end, -1, GROUND, 8);
        g.fillStyle = across(light ? [255, 255, 255] : snow, light ? 1 : 0.6);
        g.fillRect(-end, -1.4, GROUND, 1);
        for (let i = 0; i < 12; i++) g.fillRect((q() - 0.5) * GROUND * 0.8, 1 + q() * 4.6, 6 + q() * 18, 0.6);
        bank(g, -88, 1.6, 46, 6);
        bank(g, 88, 1.6, 40, 5);
        at(g, 50, 1.4, 0, 0.92, () => skates(g));
      }),
  });

  // ── ⌘K and the assistant's panel ──
  const frostedPanel = ({ box, index }: Part): Drawing => ({
    area: edge(box, 8, 6),
    still: (g) => {
      frost(g, box, index + 5, 0);
      if (box.w > 420) frost(g, box, index + 9, 0, 0.8);
    },
  });
  const gust: Costume["gust"] = { words: ["snow", "winter", "ice"], lasts: 2.6, draw: flurry(look) };

  // ── What reading earns ──
  /** Down the left of a series' parts hangs a thread white with frost, with a crystal at each part that is read. */
  const partsFrost = ({ rows, box }: Part): Drawing | null => {
    const last = rows.at(-1);
    if (!last) return null;
    const phone = box.w < 500;
    const x = phone ? -7 : -8.5;
    return {
      area: { x: -24, y: -14, w: 30, h: last.y + 30 },
      still: (g) => {
        const q = seeded(5);
        g.lineWidth = 0.55;
        for (let y = -5; y < last.y + 4; y += 1.7) {
          const side = q() < 0.5 ? -1 : 1;
          const long = (1.2 + q() * 2.4) * (0.6 + 0.4 * Math.sin(y * 0.09));
          g.strokeStyle = light ? tone(0.4 + q() * 0.4, ice) : tone(0.4 + q() * 0.4, snow);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + side * long, y + long * 0.6);
          g.stroke();
        }
        g.strokeStyle = tone(light ? 0.5 : 0.54, ice);
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(x, -6);
        g.lineTo(x, last.y + 5);
        g.stroke();
        for (const { y, read } of rows) {
          if (!read) continue;
          g.fillStyle = paper;
          g.beginPath();
          g.arc(x, y, phone ? 7 : 9, 0, TAU);
          g.fill();
          at(g, x, y, 0, 1, () => crystal(g, phone ? 6.6 : 8.6, 1, { width: 1.1 }));
        }
      },
    };
  };
  /** The medal of a finished post is set in ice, and ferns of frost shoot out of it when the post ends. */
  const medalIce = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    return {
      area: around(box, 16),
      still: (g) =>
        at(g, R, R, 0, 1, () => {
          for (const [r, width, ink] of [[R, 5, tone(light ? 0.34 : 0.34, ice)], [R + 2.5, 0.6, tone(0.72, ice)], [R - 2.4, 0.6, tone(0.6, ice)]] as const) {
            g.strokeStyle = ink;
            g.lineWidth = width;
            g.beginPath();
            g.arc(0, 0, r, 0, TAU);
            g.stroke();
          }
          g.strokeStyle = light ? "#ffffff" : tone(0.86, snow);
          g.lineWidth = 1.1;
          for (const [a, b] of [[3.5, 4.9], [0.4, 1.1]]) {
            g.beginPath();
            g.arc(0, 0, R + 0.6, a, b);
            g.stroke();
          }
        }),
      arrives: {
        lasts: 1.6,
        plays: fresh,
        draw: (g, p) =>
          at(g, R, R, 0, 1, () => {
            const q = seeded(12);
            g.strokeStyle = tone(light ? 0.74 : 0.84, light ? ice : snow);
            g.lineWidth = 0.65;
            for (let i = 0; i < 36; i++) {
              const a = (i / 36) * TAU;
              const long = i % 6 === 0 ? 12 : i % 3 === 0 ? 8 : 3 + q() * 3;
              fern(g, Math.cos(a) * (R + 2.6), Math.sin(a) * (R + 2.6), a, long * smooth(p * 1.6 - q() * 0.5), 1);
            }
          }),
      },
    };
  };

  // ── The admin ──
  const onIce = (part: Part, stand: (g: Pen, put: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf || !part.room) return null;
    const { x, w } = part.room;
    const floor = part.box.h - 5;
    return {
      area: shelf.area,
      still: (g) => {
        acrossLake(g, x, w, floor);
        stand(g, (share) => ({ x: x + w * share, y: floor - 1 }));
      },
    };
  };
  const besideLibrary = (part: Part) =>
    onIce(part, (g, put) => {
      const q = seeded(8);
      for (const [share, high, thick, lean] of [[0.17, 48, 3.6, 0.05], [0.21, 62, 4.2, 0.04], [0.82, 66, 4.4, -0.05]]) birch(g, q, put(share).x, put(share).y + 1, high, thick, lean);
      reeds(g, 24, put(0.25).x, put(0.32).x, () => put(0).y + 1, 10, 15);
      bank(g, put(0.2).x, put(0).y + 1.6, part.room!.w * 0.15, 7);
      bank(g, put(0.82).x, put(0).y + 1.6, part.room!.w * 0.12, 6);
      skater(g, put(0.45).x, put(0).y - 4, 1.6, 1, scarf, 0.8);
      skater(g, put(0.6).x, put(0).y - 9, 1.05, -1, light ? [208, 152, 58] : [236, 190, 110], -0.6);
    });
  const besideCalendar = (part: Part) =>
    onIce(part, (g, put) => {
      const q = seeded(6);
      birch(g, q, put(0.72).x, put(0).y + 1, 64, 4.4, 0.04);
      birch(g, q, put(0.755).x, put(0).y + 1, 48, 3.4, -0.05);
      reeds(g, 21, put(0.66).x, put(0.71).x, () => put(0).y + 1, 9, 14);
      bank(g, put(0.735).x, put(0).y + 1.6, part.room!.w * 0.12, 6);
      at(g, put(0.42).x, put(0).y - 2, 0, 1.06, () => hut(g));
      at(g, put(0.42).x - 40, put(0).y, 0, 0.95, () => skates(g));
    });

  return { timerIce, thinking, welcome, frostedPanel, gust, partsFrost, medalIce, besideLibrary, besideCalendar };
}
