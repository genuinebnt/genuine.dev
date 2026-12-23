import { edge, type Drawing, type Part } from "../costume";
import { TAU, seeded, smooth, type Box, type Look, type Pen } from "../look";
import { WELCOME, assistantStar, besideParts, besideSign, onFacts, thinningOut, timerRing, workingSign } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { shelfBeside } from "../shelf";
import type { animals } from "./animals";
import type { eggs } from "./eggs";
import { easterInks } from "./inks";
import type { meadow } from "./meadow";
import type { nest } from "./nest";
import type { orchard } from "./orchard";

/** Seconds in which the egg round the assistant's star gets its bands. */
const PAINTED_IN = 3;

export type Growth = { length?: number; h?: number; eggs?: number; eggHeight?: number; canes?: number; fromRight?: boolean };
type Drawn = {
  shells: ReturnType<typeof eggs>;
  grown: ReturnType<typeof meadow>;
  living: ReturnType<typeof animals>;
  twigs: ReturnType<typeof nest>;
  garden: ReturnType<typeof orchard>;
  grow: (g: Pen, box: Box, seed: number, growth?: Growth) => void;
};

/** Easter on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { shells: { egg }, grown: { blades, daisy }, living: { rabbit }, twigs, garden, grow }: Drawn) {
  const { light, tone, ground: page } = look;
  const { paints, grass } = easterInks(look);
  const pick = dayOrNight(look);
  const { basket, eggTree, hungEggs, fence, barrow, hatched, canes, farHills, sward, lawn } = garden;

  // ── The focus timer: grass comes up round the ring, then flowers, and an egg is hidden at every eighth ──
  const meadowRing = (g: Pen, R: number, p: number, small: boolean) => {
    g.strokeStyle = tone(light ? 0.3 : 0.26, grass);
    g.lineWidth = small ? 0.9 : 1.2;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    if (p <= 0) return;
    const angle = (share: number) => share * TAU - Math.PI / 2;
    g.strokeStyle = tone(light ? 0.8 : 0.7, grass);
    g.lineWidth = small ? 1.4 : 2.1;
    g.lineCap = "round";
    g.beginPath();
    g.arc(0, 0, R, angle(0), angle(Math.min(1, p)));
    g.stroke();
    /** Stands something on the ring's outer edge, upright from its middle. */
    const on = (share: number, draw: () => void) => at(g, Math.cos(angle(share)) * R, Math.sin(angle(share)) * R, angle(share) + Math.PI / 2, 1, draw);
    // All of it stands outwards: inside are the timer's words.
    const q = seeded(6);
    const n = small ? 44 : 170;
    for (let i = 0; i < n; i++) {
      const share = (i + q()) / n;
      const [tall, lean, ink] = [q(), q() - 0.5, q()];
      const up = smooth((p - share) * 16);
      if (up <= 0) continue;
      const l = (small ? 2.4 : 3.6 + tall * 4) * up;
      on(share, () => line(g, tone((light ? 0.5 : 0.42) + ink * 0.34, grass), small ? 0.6 : 0.8, `M0 0 Q${lean} ${-l * 0.6} ${lean * l * 0.8} ${-l}`));
    }
    const grown = small ? 4 : 16;
    for (let i = 0; i < grown; i++) {
      const share = (i + 0.5) / grown;
      const up = smooth((p - share) * 12);
      if (up <= 0) continue;
      on(share, () => {
        if (small) egg(g, 0, 0.6, 5.4 * up, 0.1, i * 2 + 1);
        else if (i % 2) egg(g, 0, 1, 9.6 * up, (i % 4) * 0.1 - 0.15, i);
        else daisy(g, 0, 0, 7 * up, 3.3 * up, seeded(i + 1), i % 4 ? 1 + (i % 3) : 0);
      });
    }
  };
  const timerMeadow = (part: Part) => timerRing(part, meadowRing);

  // ── The assistant ──
  /** The assistant's star is on an egg that is being painted, band after band, and rocks when it is done. */
  const thinking = (part: Part) =>
    workingSign(part, (g, t) => {
      // The round begins with it painted, which is also how it looks without motion.
      const round = (t / PAINTED_IN + 0.72) % 1;
      const rocks = Math.sin(Math.max(0, round - 0.7) * 60) * Math.max(0, 0.9 - round) * 0.7;
      const shell = new Path2D("M0 12 C7 12 9.8 7.6 9.2 2 C8.4 -6 4.4 -12.4 0 -12.4 C-4.4 -12.4 -8.4 -6 -9.2 2 C-9.8 7.6 -7 12 0 12 z");
      g.translate(0, 12);
      g.rotate(rocks);
      g.translate(0, -12);
      g.fillStyle = pick("#fff8ea", "#efe4d0");
      g.fill(shell);
      g.save();
      g.clip(shell);
      g.globalAlpha = 1 - smooth((round - 0.94) / 0.06);
      const bands = [
        [8.4, 3, paints.p],
        [-8.6, 2.6, paints.b],
        [5.4, 1.4, paints.y],
        [-6, 1.2, paints.g],
      ] as const;
      for (const [i, [y, tall, ink]] of bands.entries()) {
        const drawn = smooth((round - i * 0.15) / 0.15);
        if (drawn <= 0) continue;
        g.strokeStyle = tone(light ? 0.95 : 0.9, ink);
        g.lineWidth = tall;
        g.lineCap = "butt";
        g.beginPath();
        for (let x = -10; x <= -10 + 20 * drawn; x += 1) g.lineTo(x, y + 1.2 - (x / 10) ** 2 * 1.6);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = tone(0.5, [150, 120, 90]);
      g.lineWidth = 0.5;
      g.stroke(shell);
      assistantStar(g, look);
    });
  /** The assistant's sign before a conversation stands between an egg tree and a basket. */
  const welcome = (part: Part) =>
    besideSign(part, (g) => {
      g.fillStyle = thinningOut(g, -WELCOME / 2, WELCOME, lawn, light ? 0.95 : 0.9);
      g.fillRect(-WELCOME / 2, -1, WELCOME, 3);
      sward(g, -WELCOME / 2, WELCOME, () => 0, 5);
      fence(g, 78, 108, 0, 3);
      at(g, -74, 0, 0, 0.76, () => (eggTree(g, 4, 1), hungEggs(g, 0, 1)));
      at(g, 58, 0, 0, 0.9, () => basket(g));
      at(g, -40, 0.4, 0, 0.74, () => hatched(g, false));
      egg(g, 40, 0.4, 9, -0.24, 3);
      blades(g, 40, 0.8, 5, 3.4, seeded(3));
    });

  // ── ⌘K and the assistant's panel ──
  const grassPanel = ({ box, index }: Part): Drawing => ({ area: edge(box, 20, 8), still: (g) => grow(g, box, index + 31, { h: 7, eggs: box.w > 500 ? 2 : 1, eggHeight: 11, length: box.w > 500 ? 190 : 90, fromRight: false }) });
  /** On ⌘K's top edge the hunt is over: the basket is full, and a rabbit sits beside it. */
  const huntSearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 40;
    const meadow = grassPanel(part);
    return {
      area: { x: -8, y: -84, w: box.w + 16, h: 96 },
      still: (g) => {
        sward(g, right - 190, 216, () => 0.4, 5);
        at(g, right - 4, 0, 0, 0.98, () => (eggTree(g, 9), hungEggs(g, 0.3)));
        at(g, right - 54, 0.4, 0, 0.98, () => basket(g));
        rabbit(g, right - 96, 0.6, 0.98, -1);
        at(g, right - 134, 0.4, 0, 0.9, () => canes(g));
        egg(g, right - 74, 0.8, 10.4, 0.24, 6);
        blades(g, right - 98, 1, 14, 4, seeded(3));
        meadow.still!(g);
      },
    };
  };
  /** A meadow lies along the foot of the facts over ⌘K's rows. */
  const huntFacts = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        farHills(g, x - w * 0.2, w * 1.4, floor - 3, 27);
        g.fillStyle = `rgb(${lawn})`;
        g.fillRect(x, floor - 5, w, 5);
        sward(g, x - 40, w + 80, () => floor - 4, 5, 34);
      },
      stands: [
        (g) => {
          at(g, 11, 0, 0, 0.72, () => (eggTree(g, 4), hungEggs(g)));
          at(g, -16, 0, 0, 0.8, () => basket(g));
        },
        (g) => at(g, 0, 0, 0, 0.94, () => barrow(g)),
        (g) => {
          rabbit(g, 8, 0.6, 1.02, -1);
          at(g, -18, 0.4, 0, 0.9, () => canes(g));
        },
      ],
    });
  const grassKey = ({ box, index }: Part): Drawing => ({ area: edge(box, 8, 3), still: (g) => grow(g, box, index + 83, { length: box.w * 0.7, h: 3.4, eggs: 0 }) });

  // ── What reading earns ──
  /** Down the left of a series' parts grows a stalk, with an egg at each part: plain, and painted once it is read. */
  const partsEggs = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const bend = (y: number) => x + Math.sin(y * 0.034) * 1.3;
      g.strokeStyle = tone(light ? 0.74 : 0.62, grass);
      g.lineWidth = phone ? 1.2 : 1.5;
      g.lineCap = "round";
      g.beginPath();
      for (let y = -6; y <= foot + 8; y += 4) g.lineTo(bend(y), y);
      g.stroke();
      const q = seeded(7);
      for (let y = 8; y < foot; y += 17 + q() * 9) {
        const side = q() < 0.7 ? -1 : 1;
        fill(g, tone((light ? 0.6 : 0.5) + q() * 0.24, grass), `M${bend(y)} ${y} q${side * 1.4} -4.6 ${side * 6} -6.4 q${side * 0.2} 4.4 ${side * -6} 6.4 z`);
      }
      for (const [i, { y, read }] of rows.entries()) {
        const tall = phone ? 12 : 14.6;
        g.fillStyle = page;
        g.beginPath();
        g.ellipse(bend(y), y, tall * 0.46, tall * 0.6, 0, 0, TAU);
        g.fill();
        egg(g, bend(y), y + tall / 2, tall, 0.08, i, read);
      }
    });
  /** The medal of a finished post lies in a nest, and the eggs are laid when the post ends. */
  const medalNest = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    const inIt = (g: Pen, laid: number) => {
      g.save();
      g.beginPath();
      g.rect(-R * 3, -R * 3, R * 6, R * 6);
      g.arc(0, 0, R - 0.5, 0, TAU);
      g.clip("evenodd");
      twigs(g, R + 3, laid);
      g.restore();
    };
    return {
      area: { x: -20, y: -20, w: box.w + 40, h: box.h + 40 },
      still: (g) => at(g, R, R, 0, 1, () => inIt(g, 1)),
      arrives: { lasts: 1.2, plays: fresh, draw: (g, p) => at(g, R, R, 0, 1, () => inIt(g, smooth(p * 1.6) * (1 + Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.16))) },
    };
  };

  // ── The admin ──
  type Put = (share: number, draw: () => void, size?: number) => void;
  const inMeadow = (part: Part, stand: (g: Pen, put: Put, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 2 });
    return {
      area,
      still: (g) => {
        farHills(g, along(0.04), along(0.96) - along(0.04), place(0.5).y + 3, 30);
        ground(g, lawn, light ? 0.95 : 0.9);
        sward(g, along(0.05), along(0.95) - along(0.05), (x) => top(x) + 1, 5, 40);
        stand(g, (share, draw, size = 1) => at(g, place(share).x, place(share).y, 0, size, draw), place);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    inMeadow(part, (g, put, place) => {
      fence(g, place(0.47).x, place(0.66).x, place(0.56).y, 5);
      put(0.375, () => (eggTree(g, 4, 1), hungEggs(g, 0, 1)));
      rabbit(g, place(0.44).x, place(0.44).y + 1, 1.04, -1);
      put(0.515, () => basket(g), 1.02);
      put(0.605, () => barrow(g), 1.02);
      egg(g, place(0.553).x, place(0.553).y, 10.6, 0.26, 6);
    });
  const besideCalendar = (part: Part) =>
    inMeadow(part, (g, put, place) => {
      fence(g, place(0.37).x, place(0.48).x, place(0.42).y, 5);
      rabbit(g, place(0.5).x, place(0.5).y + 1, 1.06, -1);
      put(0.562, () => canes(g));
      put(0.61, () => hatched(g, false), 1.04);
      put(0.675, () => (eggTree(g, 9), hungEggs(g, 0.3)));
    });
  /** Easter Sunday in the calendar: a full basket, unless there is a post in the box. */
  const easterDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const size = phone ? 0.5 : 0.96;
    const x = phone ? box.w / 2 : box.w - 30;
    const area = { x: x - 24, y: box.h - 44 * size - 8, w: 48, h: 44 * size + 6 };
    if (!part.isEmpty({ ...area, x: x - 16 * size, w: 32 * size })) return null;
    return { area, still: (g) => at(g, x, box.h - 6, 0, size, () => basket(g)) };
  };
  /** The header's clock on Easter Sunday: an egg in the grass before the date. */
  const easterDate = ({ box }: Part): Drawing => ({
    area: { x: -22, y: box.h / 2 - 10, w: 22, h: 20 },
    still: (g) => {
      egg(g, -12, box.h / 2 + 6, 13.4, 0.1, 0);
      blades(g, -12, box.h / 2 + 6.6, 6, 4.4, seeded(3));
    },
  });

  return { timerMeadow, thinking, welcome, grassPanel, huntSearch, huntFacts, grassKey, partsEggs, medalNest, besideLibrary, besideCalendar, easterDay, easterDate };
}
