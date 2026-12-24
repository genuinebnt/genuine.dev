import { around, edge, type Drawing, type Part } from "../costume";
import { TAU, glow, smooth, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { rimLight } from "../rim";
import { gusty, scatter, type Place } from "../scatter";
import { trifleAt, trifleOn, withStanding } from "../standing";
import { lunarInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { lanterns } from "./lantern";
import { plum } from "./plum";

/** Under this width a list or a card has a phone's shape. */
const PHONE = 500;

/** What Chinese New Year does with the page's own parts: gilt corners, plum petals, red cord with knots, papercuts and small lanterns. */
export function pieces(look: Look) {
  const { light, tone, ground } = look;
  const { red, deep, gold, lamp, leaf, bark } = lunarInks(look);
  const { petal, twig, flower, bud } = plum(look);
  const { shape, hang } = lanterns(look);
  const { onCards, trifle } = keepsakes(look, { flower, petal });
  const gilt = tone(light ? 0.86 : 0.72, gold);
  const silk = tone(light ? 0.9 : 0.8, red);
  const fold = tone(light ? 0.95 : 0.46, deep);

  const lying: Place = (g, x, y, q, i, wind) => {
    const [size, face, tilt, kind] = [4.4 + q() ** 1.6 * 4, 0.5 + q() * 0.45, (q() - 0.5) * 1.2, Math.floor(q() * 3)];
    if (wind) return petal(g, x, y - 1, tilt + wind * 6, size, Math.cos(wind * 8 + i), 1, kind);
    petal(g, x, y - size * (0.22 * face + 0.24 * Math.abs(Math.sin(tilt))), (q() < 0.5 ? Math.PI : 0) + tilt, size, face, 1, kind);
  };

  /** A lacquer screen's corner, drawn in one gilt line that turns in on itself, and gone along the edge and down the side. `m` is -1 on the right, `size` that of the fret inside it. */
  const corner = (g: Pen, x: number, m: number, r: number, reach: number, size: number) => {
    const G = g.createLinearGradient(x, 0, x + m * reach, 0);
    const rgb = gilt.slice(4, -1);
    G.addColorStop(0, `rgba(${rgb},.95)`);
    G.addColorStop(0.45, `rgba(${rgb},.7)`);
    G.addColorStop(1, `rgba(${rgb},0)`);
    g.strokeStyle = G;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x + m * 0.5, r);
    g.arcTo(x + m * 0.5, 0.5, x + m * r, 0.5, Math.max(1, r - 0.5));
    g.lineTo(x + m * reach, 0.5);
    g.stroke();
    const side = r + 18;
    const S = g.createLinearGradient(0, side - 12, 0, side);
    S.addColorStop(0, `rgba(${rgb},.95)`);
    S.addColorStop(1, `rgba(${rgb},0)`);
    g.strokeStyle = S;
    g.beginPath();
    g.moveTo(x + m * 0.5, r);
    g.lineTo(x + m * 0.5, side);
    g.stroke();
    g.strokeStyle = G;
    // The fret inside the corner: two squared turns, as on a lattice window.
    const a = Math.max(4.6, r * 0.5);
    g.lineWidth = 0.8;
    g.globalAlpha = 0.85;
    g.beginPath();
    for (const [i, [px, py]] of [[0, 16], [0, 0], [16, 0], [16, 5.4], [5.4, 5.4], [5.4, 10.6], [10.6, 10.6]].entries()) {
      const [X, Y] = [x + m * (a + px * size), a + py * size];
      if (i) g.lineTo(X, Y);
      else g.moveTo(X, Y);
    }
    g.stroke();
    g.globalAlpha = 1;
  };
  /** A gilt corner at the left, at the right or at both, as cards take turns and words leave room, and on some a plum branch in place of the right one. */
  const lyingOnCard = ({ box, index, isEmpty }: Part, at: number | null): Drawing => {
    /** The largest fret a corner has room for. */
    const fretAt = (isRight: boolean) =>
      [1, 0.8, 0.62].find((size) => {
        const wide = Math.max(4.6, box.r * 0.5) + 16 * size + 2;
        return isEmpty({ x: isRight ? box.w - wide - 4 : 0, y: 0, w: wide + 4, h: wide - 4 * size });
      });
    const reach = box.w > 300 ? 52 : 40;
    const hasTwig = index % 3 === 2 && isEmpty({ x: box.w - reach * 1.6, y: 0, w: reach * 1.6, h: reach * 0.9 });
    const under = (g: Pen) => {
      g.save();
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.clip();
      const long = Math.min(180, box.w * 0.42);
      const isTall = box.h > 60;
      const [left, right] = [isTall && box.w > 240 ? fretAt(false) : undefined, isTall && !hasTwig ? fretAt(true) : undefined];
      if (left && (index % 3 !== 1 || !right)) corner(g, 0, 1, box.r, long, left);
      if (right && (index % 3 !== 2 || !left)) corner(g, box.w, -1, box.r, long, right);
      if (hasTwig) {
        const open: [number, number][] = [];
        twig(g, box.w + 3, reach * 0.3, Math.PI - 0.04, reach * 1.45, index + 54, { R: 4.4, w: 1.9, under: 0, open });
        twig(g, box.w - reach * 0.2, -3, Math.PI * 0.64, reach * 0.7, index + 57, { R: 3.8, w: 1.3, under: 0, open });
      }
      g.restore();
    };
    return gusty(box, at, box.w > 500 ? 8 : box.w > 300 ? 6 : 5, index, lying, under);
  };
  const card = (each: Part) => withStanding(each, (at) => lyingOnCard(each, at), onCards);
  const tile = ({ box, index, sheetX }: Part): Drawing => ({
    area: { x: -4, y: -13, w: box.w + 8, h: box.h + 17 },
    still: (g) => {
      if (!light) {
        rimLight(g, box, 1296 - sheetX, 96, 0.6, lamp);
        rimLight(g, box, 1080 - sheetX, 80, 0.34, lamp);
        rimLight(g, box, 1390 - sheetX, 70, 0.4, lamp);
      } else {
        g.save();
        g.beginPath();
        g.roundRect(0, 0, box.w, box.h, box.r);
        g.clip();
        const G = g.createLinearGradient(0, 0, box.w, 0);
        for (const [share, a] of [[0.05, 0], [0.5, 0.85], [0.95, 0]]) G.addColorStop(share, `rgba(${gilt.slice(4, -1)},${a})`);
        g.fillStyle = G;
        g.fillRect(0, 0, box.w, 1.2);
        g.restore();
      }
      scatter(g, box, 2, index + 23, lying, { clearOf: trifleAt.tile(box, index) });
      trifleOn.tile(g, box, index, trifle);
    },
  });
  const lyingOn = ({ box, index }: Part, seed: number, clearOf: number | null, beside: (g: Pen) => void): Drawing => ({
    area: edge(box, 12, 4),
    still: (g) => {
      if (box.w > 200 || index % 2) scatter(g, box, box.w > 200 ? 3 : 1, index + seed, lying, { clearOf });
      beside(g);
    },
  });
  const button = (each: Part) => lyingOn(each, 50, trifleAt.button(each.box, each.index), (g) => trifleOn.button(g, each.box, each.index, trifle));
  const bar = (each: Part) => lyingOn(each, 61, trifleAt.bar(each), (g) => trifleOn.bar(g, each, trifle));

  /** An endless knot of silk cord, about 13 wide at size 1. */
  const knot = (g: Pen, x: number, y: number, size: number) =>
    at(g, x, y, Math.PI / 4, size, () => {
      const loops = "M-3.6 -3.6 H3.6 V3.6 H-3.6 Z M-1.2 -3.6 C-1.2 -6.6 1.2 -6.6 1.2 -3.6 V3.6 C1.2 6.6 -1.2 6.6 -1.2 3.6 Z M-3.6 -1.2 C-6.6 -1.2 -6.6 1.2 -3.6 1.2 H3.6 C6.6 1.2 6.6 -1.2 3.6 -1.2 Z M-3.6 -3.6 C-6.4 -3.8 -3.8 -6.4 -3.6 -3.6 M3.6 3.6 C6.4 3.8 3.8 6.4 3.6 3.6 M3.6 -3.6 C3.8 -6.4 6.4 -3.8 3.6 -3.6 M-3.6 3.6 C-3.8 6.4 -6.4 3.8 -3.6 3.6";
      line(g, fold, 1.7, loops);
      line(g, silk, 1.05, loops);
      line(g, light ? "rgba(255,226,206,.7)" : "rgba(255,214,190,.5)", 0.3, loops);
    });
  const tassel = (g: Pen, x: number, y: number, long: number) => {
    fill(g, gilt, `M${x - 1} ${y} h2 v1.8 h-2 z`);
    g.strokeStyle = silk;
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(x + i * 0.35, y + 1.8);
      g.quadraticCurveTo(x + i * 0.6, y + long * 0.6, x + i * 0.75, y + long - Math.abs(i) * 0.7);
    }
    g.stroke();
  };
  /** Two strands of red cord twisted together, from point to point. */
  const cord = (g: Pen, along: (u: number) => [number, number], length: number, width = 1.9) => {
    const steps = Math.max(2, Math.round(length / 2));
    g.lineCap = "butt";
    g.strokeStyle = silk;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i <= steps; i++) g.lineTo(...along(i / steps));
    g.stroke();
    g.strokeStyle = fold;
    g.lineWidth = 0.55;
    g.beginPath();
    for (let i = 0; i < length / 2.6; i++) {
      const u = i / (length / 2.6);
      const [x, y] = along(u);
      const [nx, ny] = along(Math.min(1, u + 0.004));
      const a = Math.atan2(ny - y, nx - x);
      g.moveTo(x - Math.cos(a + 0.9) * width * 0.62, y - Math.sin(a + 0.9) * width * 0.62);
      g.lineTo(x + Math.cos(a + 0.9) * width * 0.62, y + Math.sin(a + 0.9) * width * 0.62);
    }
    g.stroke();
    g.lineCap = "round";
  };
  /** A section's line is a red cord with a knot tied in it now and then. */
  const cordLine = ({ box, index }: Part): Drawing => {
    const swags = Math.max(1, Math.round(box.w / 190));
    const y = (x: number) => box.h / 2 + Math.sin((x / box.w) * Math.PI * swags) ** 2 * 2.6;
    return {
      area: around(box, 12),
      still: (g) => {
        cord(g, (u) => [u * box.w, y(u * box.w)], box.w, 1.7);
        for (let i = 0; i < swags; i++) {
          const x = ((i + 0.5) / swags) * box.w;
          if ((i + index) % 2 === 0 || swags < 3) knot(g, x, y(x), 0.72);
          else {
            flower(g, x, y(x), 4.2, i, 0.95);
            bud(g, x - 5.4, y(x) - 1, 1.5);
          }
        }
      },
    };
  };

  /** A round lattice window with a plum twig growing across it, in place of a progress ring: pale wood, lacquered red and gilt as far round as the reader is. */
  const windowRing = ({ box, share, kind, fresh }: Part): Drawing => {
    const [cx, cy, R] = [box.w / 2, box.h / 2, box.w / 2 - 3];
    const done = kind === "medal" ? 1 : share;
    return {
      area: around(box, 16),
      still: (g) => {
        const hoop = (ink: string, width: number, part: number) => {
          g.strokeStyle = ink;
          g.lineWidth = width;
          g.beginPath();
          g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + part * TAU);
          g.stroke();
        };
        // The blog's own ring is still under this one, in its own colour.
        hoop(ground, 6.6, 1);
        hoop(tone(light ? 0.2 : 0.2, gold), 5, 1);
        if (done) {
          hoop(fold, 5, done);
          hoop(silk, 3.4, done);
        }
        // Small frets, cut all the way round.
        g.lineWidth = 0.75;
        const count = Math.round((R * TAU) / 7.4);
        for (let i = 0; i < count; i++) {
          g.save();
          g.translate(cx, cy);
          g.rotate(((i + 0.5) / count) * TAU);
          g.strokeStyle = (i + 0.5) / count < done ? gilt : tone(light ? 0.6 : 0.42, gold);
          g.beginPath();
          g.moveTo(-2.4, -R + 1.1);
          g.lineTo(-2.4, -R - 1.1);
          g.lineTo(1.2, -R - 1.1);
          g.lineTo(1.2, -R + 0.5);
          g.lineTo(-0.8, -R + 0.5);
          g.stroke();
          g.restore();
        }
        if (kind === "medal") return;
        twig(g, cx - R * 0.99, cy + R * 0.42, 1.0, R * 1.05, 21, { R: 3.9, w: 1.5 });
        flower(g, cx + R * 0.72, cy - R * 0.72, 4.4, 0.4);
        bud(g, cx + R * 0.93, cy - R * 0.44, 1.6);
      },
      // A finished post gets a knot and its tassel tied on, and blossom opening beside them.
      arrives:
        kind === "medal"
          ? {
              lasts: 1.4,
              plays: fresh,
              draw: (g, p) => {
                const tied = smooth(p * 2.2);
                if (tied) at(g, cx, cy + R + 3, 0, tied, () => (knot(g, 0, 0, 0.95), tassel(g, 0, 6.6, 9)));
                [[2.5, 4.6], [2.95, 3.6], [0.62, 4.6], [0.16, 3.6]].forEach(([a, size], i) => {
                  const open = smooth(p * 3 - 1.2 - i * 0.3);
                  if (open) flower(g, cx + Math.cos(a) * R, cy + Math.sin(a) * R, size * open, a);
                });
              },
            }
          : undefined,
    };
  };

  /** The reading tools' round button is a lantern: gilt caps, ribs, a tassel. */
  const lanternButton = ({ box }: Part): Drawing => ({
    area: { x: -22, y: -18, w: box.w + 44, h: box.h + 40 },
    still: (g) => {
      const R = box.w / 2;
      if (!light) {
        g.save();
        g.beginPath();
        g.rect(-22, -18, box.w + 44, box.h + 40);
        g.arc(R, R, R, 0, TAU);
        g.clip("evenodd");
        glow(g, R, R, R * 1.6, lamp, 0.36);
        g.restore();
      }
      g.save();
      g.beginPath();
      g.arc(R, R, R, 0, TAU);
      g.clip();
      g.strokeStyle = silk;
      g.lineWidth = 0.9;
      for (const x of [0.72, 0.88]) {
        g.globalAlpha = 0.6;
        g.beginPath();
        g.ellipse(R, R, R * x, R * 1.04, 0, 0, TAU);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = silk;
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(R, R, R - 0.6, 0, TAU);
      g.stroke();
      line(g, silk, 1, `M${R} -4 V-12`);
      for (const y of [-4, R * 2 - 1.4]) {
        fill(g, gilt, `M${R - 9} ${y} h18 v5 h-18 z`);
        let marks = "";
        for (let i = -3; i <= 3; i++) marks += `M${R + i * 2.4} ${y + 1} v3 `;
        line(g, tone(light ? 0.98 : 0.36, light ? [130, 86, 24] : gold), 0.5, marks);
      }
      tassel(g, R, R * 2 + 4, 13);
    },
  });

  /** The avatar is a mandarin orange with its two leaves on, which people give each other at New Year. */
  const mandarin = ({ box }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const R = box.w / 2;
      const skin = tone(light ? 0.92 : 0.86, [238, 142, 52]);
      const G = g.createLinearGradient(0, 0, box.w, box.h);
      G.addColorStop(0, tone(light ? 1 : 0.94, [250, 176, 86]));
      G.addColorStop(1, skin);
      g.strokeStyle = G;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(R, R, R - 0.2, 0, TAU);
      g.stroke();
      g.strokeStyle = tone(light ? 0.8 : 0.5, [196, 96, 30]);
      g.lineWidth = 0.5;
      g.beginPath();
      g.arc(R, R, R + 1.3, 0.1, Math.PI * 0.95);
      g.stroke();
      at(g, R + 0.6, -0.6, 0, box.w / 34, () => {
        const green = tone(light ? 0.9 : 0.74, leaf);
        const vein = tone(light ? 0.45 : 0.4, leaf);
        fill(g, green, "M0 0 C-3.4 -6.6 -11 -8 -15 -4.6 C-11.6 .8 -5 2 0 0 Z");
        fill(g, tone(light ? 1 : 0.86, leaf), "M0 0 C2 -6.4 8.6 -10.4 13.4 -8.4 C12 -2.4 6 1.4 0 0 Z");
        line(g, vein, 0.5, "M-.6 -.4 C-5 -3 -9.6 -4.4 -13.6 -4.4 M-5 -2.8 l-1.4 -2 M-8.4 -4 l-1.2 1.8 M.6 -.6 C4 -4.2 8 -7 12 -7.8 M4.6 -4 l.2 -2.2 M7.6 -6 l1.8 1");
        line(g, tone(light ? 0.86 : 0.56, bark), 1.3, "M0 .6 V-3.4");
        fill(g, green, "M-3.2 1.2 L-1.2 -.6 L0 -1.4 L1.4 -.6 L3.4 1 L1 .8 L0 2 L-1 .8 Z");
      });
    },
  });

  /** Down the left of a series' parts hangs a red cord with a small lantern at each part, alight once it is read. */
  const lanternCord = ({ rows, box }: Part): Drawing | null => {
    const last = rows.at(-1);
    if (!last) return null;
    const phone = box.w < PHONE;
    const x = phone ? -7.5 : -10;
    const size = phone ? 0.44 : 0.58;
    return {
      area: { x: -24, y: -14, w: 30, h: last.y + 36 },
      still: (g) => {
        cord(g, (u) => [x + Math.sin(u * last.y * 0.03) * 0.6, -6 + u * (last.y + 2)], last.y, 1.3);
        for (const { y, read } of rows) {
          // The cord goes behind the lantern, which would otherwise look threaded on it.
          if (read && !light) glow(g, x, y, 14, lamp, 0.36);
          at(g, x, y - 1, 0, size, () => {
            if (light && !read) g.globalAlpha = 0.36;
            shape(g, read ? 1 : 0.12, 0);
          });
          g.globalAlpha = 1;
        }
      },
    };
  };


  return { lying, trifle, card, tile, button, bar, cord, knot, tassel, cordLine, windowRing, lanternButton, mandarin, lanternCord, hang, gilt, silk, fold };
}
