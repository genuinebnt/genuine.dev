import { edge, type Drawing, type Part } from "../costume";
import { TAU, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, besideParts, besideSign, onFacts, thinningOut, timerRing, workingSign } from "../onTools";
import { at, line } from "../pen";
import { scatter, type Place } from "../scatter";
import { shelfBeside } from "../shelf";
import { autumnInks } from "./inks";
import type { litter } from "./litter";
import type { orchard } from "./orchard";
import type { wood } from "./wood";

/** Seconds a leaf takes once round the assistant's star. */
const WHIRLS_IN = 3;

type Drawn = { fallen: ReturnType<typeof litter>; trees: ReturnType<typeof wood>; ground: ReturnType<typeof orchard>; lying: Place };

/** Autumn on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { fallen: { maple, oak, acorn }, trees: { hedgehog, tree, blade }, ground: site, lying }: Drawn) {
  const { light, tone, ground: page } = look;
  const { leaves, bark, berry } = autumnInks(look);
  const { harvest, raked, squirrel, wall, appleTree, fingerPost, mushrooms, lantern, lowMoon, farWood, strewn, turf } = site;
  const wood = tone(light ? 0.7 : 0.62, bark);
  const green: Rgb = light ? [122, 148, 76] : [142, 164, 96];
  /** A leaf's colour on its way from green through amber to red. */
  const turning = (share: number) => {
    const way = [green, leaves[3], leaves[1], leaves[0], leaves[2]];
    const u = Math.min(way.length - 1.001, Math.max(0, share) * (way.length - 1));
    const i = Math.floor(u);
    return tone(light ? 0.84 : 0.8, way[i].map((v, k) => v + (way[i + 1][k] - v) * (u - i)));
  };

  // ── The focus timer: a wreath that grows round, green at its beginning and red at its end ──
  const wreath = (g: Pen, R: number, p: number, small: boolean) => {
    g.strokeStyle = tone(light ? 0.24 : 0.26, bark);
    g.lineWidth = small ? 0.9 : 1.2;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    if (p <= 0) return;
    const angle = (share: number) => share * TAU - Math.PI / 2;
    const out = (share: number, by: number): [number, number] => [Math.cos(angle(share)) * (R + by), Math.sin(angle(share)) * (R + by)];
    g.strokeStyle = wood;
    g.lineWidth = small ? 1.3 : 1.9;
    g.lineCap = "round";
    g.beginPath();
    for (let u = 0; u <= Math.min(1, p) + 0.0001; u += 0.01) g.lineTo(...out(u, Math.sin(u * TAU * 7) * (small ? 0.2 : 0.6)));
    g.stroke();
    // Leaves point outwards only: inside are the timer's words.
    const n = small ? 14 : 34;
    for (let i = 0; i < n; i++) {
      const share = (i + 0.5) / n;
      const grown = smooth((p - share) * 14);
      if (grown <= 0) continue;
      const lean = i % 2 ? 0.9 : 0.24;
      const [x, y] = out(share, small ? 1.4 : 3.4 + (i % 3) * 0.9);
      if (i % 3 || small) maple(g, x, y, angle(share) + Math.PI / 2 + lean - 0.5, (small ? 5 : 8.4 + (i % 4) * 0.6) * grown, turning(share));
      else oak(g, x, y, angle(share) + lean - 0.4, 7.4 * grown, turning(share));
    }
    if (small) return;
    g.fillStyle = tone(0.9, berry);
    for (let i = 0; i < 8; i++) {
      const share = (i + 0.76) / 8;
      if (p < share + 0.02) continue;
      for (const [turn, by] of [[0, 3], [0.008, 5], [-0.008, 5.2]]) {
        g.beginPath();
        g.arc(...out(share + turn, by), 1.3, 0, TAU);
        g.fill();
      }
    }
  };
  const timerWreath = (part: Part) => timerRing(part, wreath);

  // ── The assistant ──
  /** Leaves whirl round the assistant's star. */
  const thinking = (part: Part) =>
    workingSign(part, (g, t) => {
      for (let i = 0; i < 5; i++) {
        const a = (t / WHIRLS_IN + i / 5) * TAU;
        const reach = 9 + Math.sin(a * 2 + i) * 0.8;
        maple(g, Math.cos(a) * reach, Math.sin(a) * reach * 0.94, a * 2 + i, 7.2 + (i % 2) * 1.2, tone(0.86, leaves[i]), 0.55 + 0.45 * Math.abs(Math.cos(a * 1.5 + i)));
      }
      assistantStar(g, look);
    });
  /** The assistant's sign before a conversation stands between a tree and the harvest. */
  const welcome = (part: Part) =>
    besideSign(part, (g) => {
      g.fillStyle = thinningOut(g, -WELCOME / 2, WELCOME, turf, 0.95);
      g.fillRect(-WELCOME / 2, -1, WELCOME, 3);
      blade(g, -104, 104, () => 0, 0.5, 5);
      tree(g, 702, -80, 1, 58, 0, light ? 0.8 : 0.66);
      at(g, -46, 0, 0, 0.72, () => squirrel(g));
      at(g, 64, 0, 0, 0.74, () => harvest(g));
      strewn(g, -108, -28, () => 1, 1.4, 12, 6);
      strewn(g, 34, 106, () => 1, 1.4, 7, 9);
    });

  // ── ⌘K and the assistant's panel ──
  const leafPanel = ({ box, index }: Part): Drawing => ({ area: edge(box, 12, 8), still: (g) => scatter(g, box, box.w > 500 ? 11 : 6, index + 31, lying) });
  /** On ⌘K's top edge a squirrel sits on a wall between the apples and a tree. */
  const wallSearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 40;
    const lain = leafPanel(part);
    return {
      area: { x: -8, y: -90, w: box.w + 16, h: 102 },
      still: (g) => {
        blade(g, right - 178, right + 26, () => 0, 0.5, 5);
        tree(g, 703, right, 1, 80, 2, light ? 0.84 : 0.7);
        wall(g, right - 74, right - 18, 0.4, 5);
        at(g, right - 48, -16, 0, 0.94, () => squirrel(g));
        at(g, right - 116, 0.4, 0, 0.9, () => harvest(g));
        strewn(g, right - 170, right + 30, () => 0.6, 0.8, 16, 6);
        lain.still!(g);
      },
    };
  };
  /** An orchard lies along the foot of the facts over ⌘K's rows. */
  const orchardFacts = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        farWood(g, x - 20, w + 40, floor - 3, 27, 7);
        g.fillStyle = `rgb(${turf})`;
        g.fillRect(x, floor - 5, w, 5);
        blade(g, x, x + w, () => floor - 4, 0.6, 5);
        strewn(g, x, x + w, () => floor - 1, 2, Math.round(w / 26), 6);
      },
      stands: [
        (g) => {
          tree(g, 702, 10, 1, 60, 0, light ? 0.88 : 0.76);
          hedgehog(g, -14, 0, 0.9, 0);
        },
        (g) => at(g, 0, 0, 0, 0.96, () => harvest(g)),
        (g) => {
          wall(g, -26, 26, 0, 5);
          at(g, 0, -16, 0, 0.98, () => squirrel(g));
        },
      ],
    });
  const leafKey = ({ box, index }: Part): Drawing => ({ area: edge(box, 8, 3), still: (g) => scatter(g, box, 1, index + 83, lying) });

  // ── What reading earns ──
  /** Down the left of a series' parts hangs a twig, with a leaf at each part: green, and in its autumn colour once it is read. */
  const partsTwig = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const bend = (y: number) => x + Math.sin(y * 0.031) * 1.5;
      g.strokeStyle = wood;
      g.lineCap = "round";
      for (let y = -6; y < foot + 8; y += 4) {
        g.lineWidth = (phone ? 1.2 : 1.6) + 0.9 * (1 - y / (foot + 8));
        g.beginPath();
        g.moveTo(bend(y), y);
        g.lineTo(bend(y + 4), y + 4);
        g.stroke();
      }
      const q = seeded(7);
      for (let y = 10; y < foot; y += 19 + q() * 14) {
        if (rows.some((row) => Math.abs(row.y - y) < 13)) continue;
        const side = q() < 0.6 ? -1 : 1;
        line(g, wood, 0.7, `M${bend(y)} ${y} l${side * 3} 3.4`);
        if (q() < 0.3) acorn(g, bend(y) + side * 3, y + 6.4, 0.66);
        else oak(g, bend(y) + side * 3, y + 3.6, side > 0 ? 1 : 2.1, 5.4, turning(q() * 0.5));
      }
      for (const [i, { y, read }] of rows.entries()) {
        const size = (read ? 17 : 13) * (phone ? 0.84 : 1);
        g.strokeStyle = page;
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(bend(y), y - 6);
        g.lineTo(bend(y), y + 6);
        g.stroke();
        line(g, wood, 1, `M${bend(y - 7)} ${y - 7} L${bend(y)} ${y - 4}`);
        maple(g, bend(y), y - 0.4, Math.PI + (i % 2 ? 0.24 : -0.2), size, read ? tone(light ? 0.86 : 0.82, [leaves[0], leaves[1], leaves[2]][i % 3]) : tone(light ? 0.62 : 0.56, green));
      }
    });
  /** The medal of a finished post lies on a fan of leaves, which opens when the post ends. */
  const medalLeaves = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    const open = (g: Pen, p: number) => {
      g.save();
      g.beginPath();
      g.rect(-R * 3, -R * 3, R * 6, R * 6);
      g.arc(0, 0, R - 0.5, 0, TAU);
      g.clip("evenodd");
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU + 0.16;
        const reach = R - 2 + 6 * p;
        maple(g, Math.sin(a) * reach, -Math.cos(a) * reach, a, 13 + (i % 3) * 1.4, tone(light ? 0.84 : 0.8, leaves[(i * 2) % 5]));
      }
      g.fillStyle = tone(0.92, berry);
      for (const a of [0.9, 2.7, 4.6])
        for (const [turn, by] of [[0, 2.6], [0.1, 4.4], [-0.1, 4.6]]) {
          g.beginPath();
          g.arc(Math.sin(a + turn) * (R + by * p), -Math.cos(a + turn) * (R + by * p), 1.5, 0, TAU);
          g.fill();
        }
      g.restore();
    };
    return {
      area: { x: -20, y: -20, w: box.w + 40, h: box.h + 40 },
      still: (g) => at(g, R, R, 0, 1, () => open(g, 0.6)),
      arrives: { lasts: 1.4, plays: fresh, draw: (g, p) => at(g, R, R, 0, 1, () => open(g, -0.4 + 1.4 * smooth(p * 1.4))) },
    };
  };

  // ── The admin ──
  type Put = (share: number, draw: () => void, size?: number) => void;
  const inOrchard = (part: Part, moonAt: number, stand: (g: Pen, put: Put, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 2 });
    return {
      area,
      still: (g) => {
        lowMoon(g, along(moonAt), place(moonAt).y - 42, 18);
        farWood(g, along(0.05), along(0.95) - along(0.05), place(0.5).y + 2, 34, 7);
        ground(g, turf, 0.95);
        blade(g, along(0.12), along(0.88), (x) => top(x) + 1, 0.6, 5);
        stand(g, (share, draw, size = 1) => at(g, place(share).x, place(share).y, 0, size, draw), place);
        strewn(g, along(0.14), along(0.86), (x) => top(x) + 1, 4, 34, 6);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    inOrchard(part, 0.56, (g, put, place) => {
      put(0.345, () => appleTree(g, 701), 1);
      put(0.435, () => harvest(g));
      put(0.535, () => raked(g));
      put(0.487, () => lantern(g), 1.1);
      hedgehog(g, place(0.615).x, place(0.615).y, 0.98, 0);
      tree(g, 703, place(0.69).x, place(0.69).y + 1, 72, 2, light ? 0.84 : 0.68);
    });
  const besideCalendar = (part: Part) =>
    inOrchard(part, 0.55, (g, put, place) => {
      tree(g, 702, place(0.42).x, place(0.42).y + 1, 78, 0, light ? 0.84 : 0.68);
      put(0.51, () => fingerPost(g));
      put(0.49, () => mushrooms(g), 0.86);
      wall(g, place(0.53).x, place(0.65).x, place(0.59).y, 5);
      put(0.625, () => at(g, 0, -16, 0, 1, () => lantern(g)));
      put(0.58, () => at(g, 0, -16, 0, 1, () => squirrel(g)));
      put(0.69, () => appleTree(g, 701), 0.92);
    });

  return { timerWreath, thinking, welcome, leafPanel, wallSearch, orchardFacts, leafKey, partsTwig, medalLeaves, besideLibrary, besideCalendar };
}
