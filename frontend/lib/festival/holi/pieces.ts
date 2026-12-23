import { around, type Drawing, type Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Box, type Look, type Pen } from "../look";
import { at } from "../pen";
import { rimLight } from "../rim";
import { FIRE } from "./ghat";
import { POWDERS, holiInks } from "./inks";
import { palash } from "./palash";
import { powder } from "./powder";

const PHONE = 500;
const PUFF = 1.8;

/** What Holi does with the page's own parts: powder settles on their edges, runs along the section lines and fills the rings. */
export function pieces(look: Look) {
  const { light, tone } = look;
  const inks = holiInks(look);
  const { full, hues, drift, puff, bowl, ring, brass, brassLit, brassDeep, bright } = powder(look);
  const { twig, spray } = palash(look);

  /** Where powder lies along a box's top: most of it in one long drift at one end, and a little further along. */
  const drifts = (box: Box, seed: number) => {
    const q = seeded(seed * 29 + 11);
    const right = q() < 0.5;
    const from = box.r * 0.55 + 2;
    const long = Math.min(190, box.w * 0.46) * (0.8 + q() * 0.3);
    const some = Math.min(70, box.w * 0.2);
    const free = box.w - from * 2 - long - some;
    const other = from + long + free * (0.35 + q() * 0.55);
    const place = (x: number, w: number) => (right ? [box.w - x - w, box.w - x] : [x, x + w]);
    const rows = [{ x: place(from, long), h: Math.min(4.6, 2.4 + box.w / 160), n: 3 }];
    if (free > 20) rows.push({ x: place(other, some), h: 1.8, n: 2 });
    return rows;
  };
  const settled = (g: Pen, box: Box, seed: number, k = 1) => drifts(box, seed).forEach(({ x, h, n }, i) => drift(g, x[0], x[1], box.y, h * k, seed * 3 + i, n));

  const card = ({ box, index, isEmpty }: Part): Drawing => {
    const tall = box.h > 84;
    const seed = index + 5;
    const reach = box.w > 300 ? 62 : 46;
    const blossoms = tall && index % 3 === 2 && isEmpty({ x: box.w - reach * 1.5, y: 0, w: reach * 1.5, h: reach * 0.86 });
    const rows = drifts(box, seed);
    const under = (g: Pen) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      // A breath of the same colour just inside the edge, where dust would hang.
      rows.slice(0, 1).forEach(({ x }) => hues(seed * 3, 3).forEach((ink, i) => haze(g, x[0] + ((x[1] - x[0]) * (i + 0.5)) / 3, 0, (x[1] - x[0]) * 0.26, Math.min(20, box.h * 0.3), 0, full[ink], light ? 0.13 : 0.16)));
      if (blossoms) {
        twig(g, box.w + 4, reach * 0.24, Math.PI - 0.1, reach * 1.1, index + 3, { size: reach * 0.105, w: 1.9 });
        spray(g, box.w - reach * 0.16, reach * 0.2, 1.9, reach * 0.26, index + 8, reach * 0.1);
      }
      g.restore();
    };
    return {
      area: { x: 0, y: -10, w: box.w, h: Math.min(box.h, 80) + 10 },
      still: (g) => {
        under(g);
        settled(g, box, seed);
      },
      // Pointing at a card raises a little of it, which comes down again.
      touched: {
        area: { x: 0, y: -46, w: box.w, h: Math.min(box.h, 80) + 46 },
        lasts: PUFF,
        draw: (g, away, since) => {
          under(g);
          settled(g, box, seed, 1 - away * 0.4);
          const p = Math.min(1, since / PUFF);
          rows.forEach(({ x, n }, i) =>
            hues(seed * 3 + i, n).forEach((ink, k) => {
              const own = Math.max(0, Math.min(1, p * 1.25 - k * 0.1));
              puff(g, x[0] + ((x[1] - x[0]) * (k + 0.5)) / n + own * 12, -4 - Math.sin(own * Math.PI) * 17, 9 + own * 12, ink, Math.sin(own * Math.PI) * 0.85, k + index);
            }),
          );
        },
      },
    };
  };
  const tile = ({ box, index, sheetX }: Part): Drawing => ({
    area: { x: -4, y: -9, w: box.w + 8, h: box.h + 13 },
    still: (g) => {
      if (!light) rimLight(g, box, FIRE.x - sheetX, 110, 0.6, [255, 160, 84]);
      settled(g, box, index + 23, 0.9);
    },
  });
  const lyingOn = (seed: number) => ({ box, index }: Part): Drawing => ({
    area: { x: 0, y: -8, w: box.w, h: 12 },
    still: (g) => settled(g, { ...box, y: 0 }, index + seed, 0.72),
  });

  /** A section's line is drawn on the ground in dry colour, let fall between two fingers. */
  const powderLine = ({ box }: Part): Drawing => ({
    area: around(box, 8),
    still: (g) => {
      const q = seeded(Math.round(box.w));
      const y = box.h / 2;
      const hue = (u: number) => POWDERS[Math.floor(Math.min(0.999, Math.max(0, u)) * 5)];
      const G = g.createLinearGradient(0, 0, box.w, 0);
      for (let i = 0; i < 5; i++) {
        G.addColorStop((i + 0.2) / 5, full[POWDERS[i]]);
        G.addColorStop((i + 0.8) / 5, full[POWDERS[i]]);
      }
      g.fillStyle = G;
      g.beginPath();
      for (let x = 0; x <= box.w; x += 3) g.lineTo(x, y - 1 - Math.abs(Math.sin(x * 0.09) * 0.4 + Math.sin(x * 0.31) * 0.3));
      for (let x = box.w; x >= 0; x -= 3) g.lineTo(x, y + 0.9 + Math.abs(Math.sin(x * 0.11) * 0.4));
      g.fill();
      for (let i = 0; i < box.w * 1.9; i++) {
        const u = q();
        const off = (q() + q() + q() - 1.5) * 3.4;
        const ink = hue(u + (q() - 0.5) * 0.05);
        g.fillStyle = q() < 0.5 ? full[ink] : bright[ink];
        g.beginPath();
        g.arc(u * box.w, y + off, 0.2 + q() * 0.42, 0, TAU);
        g.fill();
      }
    },
  });

  /** A ring of colour, as far round as the reader is. */
  const powderRing = ({ box, share, kind, fresh }: Part): Drawing => {
    const [cx, cy, R] = [box.w / 2, box.h / 2, box.w / 2 - 3];
    const medal = kind === "medal";
    const track = (g: Pen) => {
      g.strokeStyle = tone(light ? 0.13 : 0.14);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, R, 0, TAU);
      g.stroke();
    };
    return {
      area: around(box, 24),
      still: (g) => {
        track(g);
        if (!medal) ring(g, cx, cy, R, share, 5.4, 3);
      },
      arrives: medal
        ? {
            lasts: 1.7,
            plays: fresh,
            draw: (g, p) => {
              ring(g, cx, cy, R, smooth(p * 1.6), 5, 3);
              // A handful goes up as it closes, and only a trace of it stays.
              const u = Math.max(0, Math.min(1, p * 1.7 - 0.7));
              for (let i = 0; i < 5; i++) {
                const a = (i / 5) * TAU + 0.5;
                // Less far towards the words beside it.
                const far = R + 1 + smooth(u) * (Math.cos(a) > 0.3 ? 4 : 9);
                puff(g, cx + Math.cos(a) * far, cy + Math.sin(a) * far, 5 + u * 7, POWDERS[i], u ? 0.75 * Math.sin(Math.min(1, u * 0.86) * Math.PI) + 0.14 : 0, i + 3);
              }
            },
          }
        : undefined,
    };
  };

  /** The reading tools' round button is the middle of a brass plate, with a heap of each colour round its rim. */
  const plateButton = ({ box }: Part): Drawing => ({
    area: around(box, 20),
    still: (g) => {
      const R = box.w / 2;
      if (!light) {
        g.save();
        g.beginPath();
        g.rect(-20, -20, box.w + 40, box.h + 40);
        g.arc(R, R, R, 0, TAU);
        g.clip("evenodd");
        glow(g, R, R, R * 1.6, inks.lamp, 0.2);
        g.restore();
      }
      const G = g.createLinearGradient(-6, -6, box.w + 6, box.h + 6);
      for (const [share, ink] of [[0, brassLit], [0.45, brass], [0.7, brassLit], [1, brassDeep]] as const) G.addColorStop(share, ink);
      g.strokeStyle = G;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(R, R, R + 4.4, 0, TAU);
      g.stroke();
      for (const [r, w] of [[R + 8.9, 0.8], [R + 0.2, 0.8]]) {
        g.strokeStyle = brassDeep;
        g.lineWidth = w;
        g.beginPath();
        g.arc(R, R, r, 0, TAU);
        g.stroke();
      }
      const q = seeded(5);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - 1.2;
        const [x, y] = [R + Math.cos(a) * (R + 4.5), R + Math.sin(a) * (R + 4.5)];
        const ink = POWDERS[i % 5];
        haze(g, x, y, 4.4, 4.4, 0, full[ink], 1);
        for (let k = 0; k < 34; k++) {
          const b = q() * TAU;
          const d = Math.sqrt(q()) * 4.7;
          g.fillStyle = q() < 0.5 ? full[ink] : bright[ink];
          g.beginPath();
          g.arc(x + Math.cos(b) * d, y + Math.sin(b) * d, 0.24 + q() * 0.4, 0, TAU);
          g.fill();
        }
      }
    },
  });

  /** The avatar has been coloured like everyone else: soft smudges round its edge. */
  const smudged = ({ box }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.beginPath();
      g.rect(-14, -14, box.w + 28, box.h + 28);
      g.arc(R, R, R - 1.4, 0, TAU);
      g.clip("evenodd");
      for (const [a, r, ink, seed] of [[2.5, 9, "rose", 2], [3.3, 7, "yellow", 4], [-0.5, 9, "teal", 5], [-1.3, 7, "violet", 6], [0.7, 6.4, "orange", 8]] as const) puff(g, R + Math.cos(a) * (R + 1.4), R + Math.sin(a) * (R + 1.4), r, ink, 1, seed);
      g.restore();
      ring(g, R, R, R, 1, 2.6, 7);
    },
  });

  /** Down the left of a series' parts stand small clay bowls on a line of colour, heaped once a part is read. */
  const bowls = ({ rows, box }: Part): Drawing | null => {
    const last = rows.at(-1);
    if (!last) return null;
    const phone = box.w < PHONE;
    const x = phone ? -7.5 : -10;
    const size = phone ? 0.78 : 1.06;
    return {
      area: { x: -24, y: -14, w: 32, h: last.y + 36 },
      still: (g) => {
        const q = seeded(8);
        for (let i = 0; i < last.y * 2.4; i++) {
          const y = -6 + q() * (last.y + 6);
          const near = rows.findIndex((row) => row.y >= y);
          const read = rows[near === -1 ? rows.length - 1 : near].read;
          const ink = POWDERS[(near === -1 ? rows.length - 1 : near) % 5];
          g.fillStyle = read ? (q() < 0.5 ? full[ink] : bright[ink]) : tone(light ? 0.2 : 0.22);
          g.beginPath();
          g.arc(x + (q() + q() - 1) * 1.7, y, 0.24 + q() * 0.4, 0, TAU);
          g.fill();
        }
        rows.forEach(({ y, read }, i) =>
          at(g, x, y + 4.4 * size, 0, size, () => {
            g.fillStyle = look.ground;
            g.beginPath();
            g.ellipse(0, -4, 8.6, 7, 0, 0, TAU);
            g.fill();
            bowl(g, read ? POWDERS[i % 5] : null, i + 1);
          }),
        );
      },
    };
  };
  /** A string of palash blossoms hanging from the header. */
  const fromHeader = (g: Pen, x: number, swing: number) => {
    at(g, x, 0, swing, 1, () => {
      g.strokeStyle = tone(light ? 0.6 : 0.4, inks.bark);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, 62);
      g.stroke();
      for (const [y, l, size, a] of [[14, 13, 6.4, 1.9], [27, 14, 7, 1.2], [42, 15, 7.4, 1.95], [57, 20, 7.8, 1.57]]) spray(g, 0, y, a, l, Math.round(y), size);
    });
  };
  return { settled, card, tile, lyingOn, powderLine, powderRing, plateButton, smudged, bowls, fromHeader };
}
