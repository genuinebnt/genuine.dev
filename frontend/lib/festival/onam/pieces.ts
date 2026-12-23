import { around, edge, type Drawing, type Part } from "../costume";
import { TAU, glow, seeded, smooth, type Look, type Pen } from "../look";
import { at, line } from "../pen";
import { rimLight } from "../rim";
import { gusty, scatter, type Place } from "../scatter";
import { flowers } from "./flowers";
import { onamInks } from "./inks";
import { lamps } from "./lamp";
import { palms } from "./palm";

const PHONE = 500;
const KINDS = ["yellow", "orange", "yellow", "red", "white", "violet"] as const;

/** What Onam does with the page's own parts: a gold border as on festival cloth, loose petals, garlands, and flower carpets where the site has rings. */
export function pieces(look: Look) {
  const { light, tone } = look;
  const { gold, lamp } = onamInks(look);
  const { petals, petal, marigold, chethi, jasmine, rosette } = flowers(look);
  const { festoon } = palms(look);
  const { flame, bright, mid, deep } = lamps(look);
  const thread = tone(light ? 0.92 : 0.78, gold);

  const lying: Place = (g, x, y, q, i, wind) => {
    const kind = KINDS[Math.floor(q() * KINDS.length)];
    const size = 4 + q() * 1.8;
    const turn = 0.45 + q() * 0.4;
    petal(g, x, y - size * 0.2 * turn - q() * 1.1, (q() - 0.5) * 0.7 + wind * 6, size, wind ? Math.cos(wind * 8 + i) : turn, kind);
  };
  /** The border of festival cloth: one broad line of gold and a hair line under it, from a corner and gone along the edge. */
  const border = (g: Pen, x: number, m: number, r: number, reach: number) => {
    const rgb = thread.slice(4, -1);
    for (const [inset, width, strength] of [[0.7, 1.7, 1], [3.6, 0.6, 0.8]]) {
      const G = g.createLinearGradient(x, 0, x + m * reach, 0);
      G.addColorStop(0, `rgba(${rgb},${0.95 * strength})`);
      G.addColorStop(0.5, `rgba(${rgb},${0.6 * strength})`);
      G.addColorStop(1, `rgba(${rgb},0)`);
      g.strokeStyle = G;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x + m * inset, Math.min(32, r + 16) - inset * 2);
      g.lineTo(x + m * inset, r);
      g.arcTo(x + m * inset, inset, x + m * r, inset, Math.max(1, r - inset));
      g.lineTo(x + m * reach, inset);
      g.stroke();
    }
  };
  const card = ({ box, index, isEmpty }: Part): Drawing => {
    const tall = box.h > 84;
    const reach = box.w > 300 ? 1 : 0.8;
    const hangs = tall && index % 3 === 2 && isEmpty({ x: box.w - 64 * reach, y: 0, w: 64 * reach, h: 46 * reach });
    const under = (g: Pen) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      const long = Math.min(200, box.w * 0.44);
      border(g, 0, 1, box.r, long);
      border(g, box.w, -1, box.r, long);
      if (hangs) [[14, 26, 0.8], [27, 34, 0.86], [40, 26, 0.8], [52, 17, 0.72]].forEach(([x, l, size]) => festoon(g, box.w - x * reach, 0.6, l, 0, size * reach));
      g.restore();
    };
    return gusty(box, box.w > 500 ? 8 : box.w > 300 ? 6 : 4, index + 5, lying, under);
  };
  const tile = ({ box, index, sheetX }: Part): Drawing => ({
    area: { x: -4, y: -8, w: box.w + 8, h: box.h + 12 },
    still: (g) => {
      if (!light) {
        rimLight(g, box, 1236 - sheetX, 92, 0.66, lamp);
        rimLight(g, box, 1347 - sheetX, 90, 0.4, lamp);
      } else {
        g.save();
        g.beginPath();
        g.roundRect(0, 0, box.w, box.h, box.r);
        g.clip();
        for (const [y, h, a] of [[0, 1.5, 0.9], [2.8, 0.6, 0.7]]) {
          const G = g.createLinearGradient(0, 0, box.w, 0);
          for (const [share, k] of [[0.05, 0], [0.5, a], [0.95, 0]]) G.addColorStop(share, `rgba(${thread.slice(4, -1)},${k})`);
          g.fillStyle = G;
          g.fillRect(0, y, box.w, h);
        }
        g.restore();
      }
      scatter(g, box, 5, index + 23, lying);
    },
  });
  const lyingOn = (above: number, count: number, seed: number) => ({ box, index }: Part): Drawing => ({
    area: edge(box, above, 4),
    still: (g) => scatter(g, box, box.w > 200 ? count + 1 : count, index + seed, lying),
  });

  /** Jasmine buds tied close on a thread, with red chethi now and then. */
  const garland = (g: Pen, along: (u: number) => [number, number], length: number, size: number, everyRed = 12) => {
    const n = Math.max(3, Math.round(length / (size * 0.62)));
    const ahead = (u: number): number => {
      const [x, y] = along(u);
      const [nx, ny] = along(Math.min(1, u + 0.003));
      const [px, py] = along(Math.max(0, u - 0.003));
      return Math.atan2(ny - py || y - py, nx - px || x - px);
    };
    g.strokeStyle = petals.leaf[1];
    g.lineWidth = size * 0.16;
    g.beginPath();
    for (let i = 0; i <= n; i++) g.lineTo(...along(i / n));
    g.stroke();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const [x, y] = along(u);
      const a = ahead(u);
      if (everyRed && i % everyRed === Math.floor(everyRed / 2)) continue;
      jasmine(g, x, y, a + (i % 2 ? 0.85 : -0.85), size);
    }
    if (everyRed)
      for (let i = Math.floor(everyRed / 2); i < n; i += everyRed) {
        const [x, y] = along((i + 0.5) / n);
        chethi(g, x, y, size * 0.95);
      }
  };
  /** A section's line is a garland laid along it, with marigolds where it is tied. */
  const garlandLine = ({ box }: Part): Drawing => {
    const swags = Math.max(1, Math.round(box.w / 190));
    const y = (x: number) => box.h / 2 + Math.sin((x / box.w) * Math.PI * swags) ** 2 * 3 - 0.6;
    return {
      area: around(box, 12),
      still: (g) => {
        garland(g, (u) => [u * box.w, y(u * box.w)], box.w, 4.4, 14);
        for (let i = 0; i <= swags; i++) marigold(g, Math.min(box.w - 1, Math.max(1, (i / swags) * box.w)), y((i / swags) * box.w), 3.8, i % 2 ? "yellow" : "orange");
      },
    };
  };

  /** A ring laid with flowers: a leaf edge all the way round, and blossom as far as the reader is. */
  const flowerRing = ({ box, share, kind, fresh }: Part): Drawing => {
    const [cx, cy, R] = [box.w / 2, box.h / 2, box.w / 2 - 3.4];
    const medal = kind === "medal";
    const wreath = (g: Pen, upTo: number) => {
      const n = Math.round((R * TAU) / 3.1);
      const q = seeded(5);
      const rows = [[3.4, "leaf"], [1.7, "yellow"], [-0.2, "orange"], [-2, "red"], [-3.6, "white"]] as const;
      rows.forEach(([off, ink], row) => {
        for (let i = 0; i < n; i++) {
          const u = (i + (row % 2) * 0.5) / n;
          const far = q();
          const laid = u <= upTo;
          if (row && !laid) continue;
          const a = u * TAU - Math.PI / 2;
          const r = R + off * (R < 24 ? 0.72 : 1);
          g.fillStyle = petals[ink === "yellow" && i % 6 < 2 ? "violet" : ink][Math.floor(far * 3)];
          g.globalAlpha = row || laid ? 1 : light ? 0.5 : 0.42;
          g.beginPath();
          g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.75, 1.05, a + (far - 0.5), 0, TAU);
          g.fill();
        }
      });
      g.globalAlpha = 1;
    };
    return {
      area: around(box, 14),
      still: medal ? undefined : (g) => wreath(g, share),
      arrives: medal
        ? {
            lasts: 1.6,
            plays: fresh,
            draw: (g, p) => {
              wreath(g, smooth(p * 1.5));
              const open = smooth(p * 3 - 2);
              if (open) for (const [a, size, ink] of [[1.57, 4.8, "orange"], [1.16, 3.8, "yellow"], [1.98, 3.8, "yellow"]] as const) marigold(g, cx + Math.cos(a) * (R + 0.6), cy + Math.sin(a) * (R + 0.6), size * open, ink);
            },
          }
        : undefined,
    };
  };

  /** The reading tools' round button is a hanging brass lamp seen from the front: a chain, a rim, and two small flames. */
  const hangingLamp = ({ box }: Part): Drawing => ({
    area: { x: -22, y: -26, w: box.w + 44, h: box.h + 44 },
    still: (g) => {
      const R = box.w / 2;
      if (!light) {
        g.save();
        g.beginPath();
        g.rect(-22, -26, box.w + 44, box.h + 44);
        g.arc(R, R, R, 0, TAU);
        g.clip("evenodd");
        glow(g, R, R, R * 1.6, lamp, 0.34);
        g.restore();
      }
      const G = g.createLinearGradient(0, 0, box.w, 0);
      for (const [share, ink] of [[0, deep], [0.35, bright], [0.65, mid], [1, deep]] as const) G.addColorStop(share, ink);
      g.strokeStyle = G;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(R, R, R + 0.4, 0, TAU);
      g.stroke();
      g.strokeStyle = deep;
      g.lineWidth = 0.6;
      g.beginPath();
      g.arc(R, R, R - 1.2, 0, TAU);
      g.stroke();
      g.fillStyle = bright;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        g.beginPath();
        g.arc(R + Math.cos(a) * (R + 0.5), R + Math.sin(a) * (R + 0.5), 0.7, 0, TAU);
        g.fill();
      }
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = i % 2 ? mid : deep;
        g.lineWidth = 0.9;
        g.beginPath();
        g.ellipse(R, -5.4 - i * 4.4, i % 2 ? 0.7 : 1.5, 2.5, 0, 0, TAU);
        g.stroke();
      }
      g.fillStyle = G;
      g.fill(new Path2D(`M${R - 6} ${R * 2 + 1} h12 q-1 4 -4.6 5 l-1.4 5 l-1.4 -5 q-3.6 -1 -4.6 -5 z`));
      for (const m of [-1, 1]) {
        const [x, y] = [R + m * (R + 5.4), R + 7];
        g.fill(new Path2D(`M${R + m * (R - 0.4)} ${y - 1.6} Q${x - m * 2} ${y - 1} ${x + m * 2} ${y - 2} Q${x - m} ${y + 3.4} ${R + m * (R - 1.4)} ${y + 3} Z`));
        flame(g, x + m * 0.4, y - 1.6, 6.4, m * 0.05);
      }
    },
  });

  /** A garland round the avatar. */
  const garlanded = ({ box }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const R = box.w / 2;
      garland(g, (u) => [R + Math.sin(u * TAU) * (R + 0.6), R - Math.cos(u * TAU) * (R + 0.6)], R * TAU, 4.6, 0);
      for (const [a, size, ink] of [[1.57, 4.2, "orange"], [1.02, 3.3, "yellow"], [2.12, 3.3, "yellow"]] as const) marigold(g, R + Math.cos(a) * (R + 1), R + Math.sin(a) * (R + 1), size, ink);
      chethi(g, R, -0.8, 3.4);
    },
  });

  /** Down the left of a series' parts runs a flower thread with a small carpet at each part, laid once it is read. */
  const carpets = ({ rows, box }: Part): Drawing | null => {
    const last = rows.at(-1);
    if (!last) return null;
    const phone = box.w < PHONE;
    const x = phone ? -7.5 : -10;
    const R = phone ? 5 : 7.4;
    return {
      area: { x: -30, y: -14, w: 36, h: last.y + 36 },
      still: (g) => {
        garland(g, (u) => [x + Math.sin(u * last.y * 0.03) * 0.6, -6 + u * (last.y + 4)], last.y, 2.6, 0);
        for (const { y, read } of rows) {
          g.fillStyle = look.ground;
          g.beginPath();
          g.arc(x, y, R + 1.4, 0, TAU);
          g.fill();
          if (read) rosette(g, x, y, R);
          else {
            g.strokeStyle = petals.leaf[1];
            g.lineWidth = 1.2;
            g.setLineDash([1.6, 1.5]);
            g.beginPath();
            g.arc(x, y, R - 0.6, 0, TAU);
            g.stroke();
            g.setLineDash([]);
          }
        }
      },
    };
  };
  const string = (g: Pen, x: number, long: number) => line(g, thread, 0.7, `M${x} 0 V${long}`);
  /** Tender palm leaf, cut and folded, hanging from the header. */
  const fromHeader = (g: Pen, x: number, swing: (i: number) => number) => {
    [[-20, 40, 0.86], [0, 62, 1], [20, 40, 0.86]].forEach(([dx, long, size], i) => {
      string(g, x + dx, 2);
      at(g, x + dx, 0, 0, 1, () => festoon(g, 0, 0, long, swing(i), size));
    });
  };
  return { lying, card, tile, lyingOn, garland, garlandLine, flowerRing, hangingLamp, garlanded, carpets, fromHeader, thread };
}
