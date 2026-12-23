import { edge, type Drawing, type Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, besideParts, besideSign, onFacts, thinningOut, timerRing, workingSign } from "../onTools";
import { at, fill, line } from "../pen";
import { scatter, type Place } from "../scatter";
import { shelfBeside } from "../shelf";
import type { birds } from "./birds";
import { valentineInks } from "./inks";
import type { park } from "./park";
import type { roses } from "./roses";

/** Stitches in the heart that is sewn round the assistant's star, and the seconds one heart takes. */
const STITCHES = 22;
const SEWN_IN = 3;

type Drawn = { flowers: ReturnType<typeof roses>; perched: ReturnType<typeof birds>; garden: ReturnType<typeof park>; lying: Place; cutRose: (g: Pen, x: number, s: number, dir: number) => void };

/** Valentine's Day on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { flowers: { heart, rose, leaflet, bud, petal }, perched: { bird }, garden, lying, cutRose }: Drawn) {
  const { light, tone, ground: page } = look;
  const { petals, leaf, wax, paper, lamp } = valentineInks(look);
  const { letter, letterBox, roseTree, cart, bench, hedge, farTrees, fallenPetals, lampPost } = garden;
  const [BLUE, RUST]: Rgb[] = light ? [[96, 128, 168], [190, 118, 96]] : [[142, 172, 210], [214, 150, 124]];
  const grass: Rgb = light ? [206, 218, 198] : [62, 80, 70];

  // ── The focus timer: a rose stem that grows round ──
  const stem = (g: Pen, R: number, p: number, small: boolean) => {
    g.strokeStyle = tone(light ? 0.24 : 0.26, petals.b);
    g.lineWidth = small ? 0.9 : 1.2;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    if (p <= 0) return;
    const angle = (share: number) => share * TAU - Math.PI / 2;
    const out = (share: number, by: number): [number, number] => [Math.cos(angle(share)) * (R + by), Math.sin(angle(share)) * (R + by)];
    g.strokeStyle = tone(light ? 0.8 : 0.66, leaf);
    g.lineWidth = small ? 1.3 : 2;
    g.lineCap = "round";
    g.beginPath();
    for (let u = 0; u <= Math.min(1, p) + 0.0001; u += 0.01) g.lineTo(...out(u, Math.sin(u * TAU * 5) * (small ? 0.3 : 0.7)));
    g.stroke();
    // Leaves and flowers go outwards only: inside are the timer's words.
    const n = small ? 12 : 30;
    for (let i = 0; i < n; i++) {
      const share = (i + 0.5) / n;
      const grown = smooth((p - share) * 14);
      if (grown <= 0) continue;
      leaflet(g, ...out(share, small ? 0.4 : 0.8), angle(share) + (i % 2 ? 0.55 : 1), (small ? 2.8 : 5.6 + (i % 3)) * grown);
    }
    // None of the large ring's stand where its lower line of words comes closest.
    const flowersOn = small ? 4 : 10;
    for (let i = 0; i < flowersOn; i++) {
      const share = (i + 0.5) / flowersOn;
      const open = smooth((p - share) * 9);
      if (open <= 0) continue;
      const [x, y] = out(share, small ? 1.2 : 4.4);
      if (open < 0.5) bud(g, x, y, (small ? 1 : 1.9) * (0.5 + open), angle(share));
      else rose(g, x, y, (small ? 2.1 : 4.6 + (i % 3) * 0.5) * open, i);
    }
    if (p >= 1 && !small) at(g, 0, R + 5, 0, 1, () => rose(g, 0, 0, 7, 0.4));
  };
  const timerStem = (part: Part) => timerRing(part, stem);

  // ── The assistant ──
  /** A heart is sewn round the assistant's star, stitch by stitch, again and again. */
  const thinking = (part: Part) =>
    workingSign(part, (g, t) => {
      // The round begins with it whole, which is also how it looks without motion.
      const round = (t / SEWN_IN + 0.74) % 1;
      const sewn = Math.floor(Math.min(1, round / 0.72) * STITCHES);
      const point = (u: number): [number, number] => {
        const a = u * TAU;
        return [0.72 * 16 * Math.sin(a) ** 3, -0.72 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) - 1];
      };
      g.globalAlpha = 1 - smooth((round - 0.9) / 0.1);
      g.strokeStyle = tone(light ? 0.95 : 0.9, petals.b);
      g.lineWidth = 1.5;
      g.lineCap = "round";
      g.beginPath();
      for (let i = 0; i < sewn; i++) {
        g.moveTo(...point((i + 0.18) / STITCHES));
        g.lineTo(...point((i + 0.72) / STITCHES));
      }
      g.stroke();
      if (sewn < STITCHES) {
        // The needle, with the thread through its eye.
        const [x, y] = point((sewn + 0.2) / STITCHES);
        const [nx, ny] = point((sewn + 0.9) / STITCHES);
        at(g, x, y, Math.atan2(ny - y, nx - x), 1, () => line(g, light ? "#77808f" : "#c9d1de", 0.9, "M-1 0 L6 0"));
      }
      g.globalAlpha = 1;
      assistantStar(g, look);
    });
  /** The assistant's sign before a conversation stands between two rose trees, with a bird on each side. */
  const welcome = (part: Part) =>
    besideSign(part, (g) => {
      g.fillStyle = thinningOut(g, -WELCOME / 2, WELCOME, grass, light ? 0.95 : 0.8);
      g.fillRect(-WELCOME / 2, -1, WELCOME, 3);
      hedge(g, -112, -84, 0, 11, 4);
      hedge(g, 84, 112, 0, 11, 9);
      at(g, -66, 0, 0, 0.94, () => roseTree(g, 11, 4));
      at(g, 66, 0, 0, 0.94, () => roseTree(g, 11, 9));
      bird(g, -40, 0, 0.8, 1, BLUE, 0);
      bird(g, 42, 0, 0.76, -1, RUST, 0);
      fallenPetals(g, -90, 90, 0.6, 2, 12, 5);
    });

  // ── ⌘K and the assistant's panel ──
  const petalPanel = ({ box, index }: Part): Drawing => ({ area: edge(box, 9, 8), still: (g) => scatter(g, box, box.w > 500 ? 12 : 7, index + 31, lying) });
  /** On ⌘K's top edge a letter waits by the letter box, and two birds sit by a rose tree. */
  const gardenSearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 34;
    const strewn = petalPanel(part);
    return {
      area: { x: -8, y: -70, w: box.w + 16, h: 82 },
      still: (g) => {
        hedge(g, right - 26, right + 22, 0, 14, 5);
        at(g, right - 40, 0, 0, 1, () => roseTree(g, 11, 4));
        at(g, right - 74, 0, 0, 1.04, () => letterBox(g));
        at(g, right - 96, 0, 0.06, 0.9, () => letter(g));
        bird(g, right - 73, -38.6, 0.84, 1, BLUE, 0);
        bird(g, right - 116, 0, 0.8, 1, RUST, 0);
        strewn.still!(g);
      },
    };
  };
  /** A garden lies along the foot of the facts over ⌘K's rows. */
  const gardenFacts = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        farTrees(g, x, w, floor - 3, 24, 7);
        g.fillStyle = tone(light ? 0.95 : 0.85, grass);
        g.fillRect(x, floor - 5, w, 5);
        const q = seeded(15);
        for (let from = x + 10; from < x + w; from += 70 + q() * 120) hedge(g, from, from + 30 + q() * 34, floor - 4, 9 + q() * 4, Math.round(from - x));
        fallenPetals(g, x, x + w, floor - 3, 2, Math.round(w / 26), 6);
      },
      stands: [
        (g) => {
          at(g, 12, 0, 0, 1, () => roseTree(g, 10.6, 4));
          at(g, -12, 0, 0, 1, () => letterBox(g));
          bird(g, -11.4, -37.4, 0.8, 1, BLUE, 0);
        },
        (g) => at(g, -4, 0, 0, 0.94, () => cart(g)),
        (g) => at(g, 0, 0, 0, 1.1, () => bench(g)),
      ],
    });
  const petalKey = ({ box, index }: Part): Drawing => ({ area: edge(box, 7, 3), still: (g) => scatter(g, box, 1, index + 83, lying) });

  // ── What reading earns ──
  /** A heart pressed into sealing wax, `R` round. */
  const seal = (g: Pen, R: number) => {
    g.fillStyle = tone(light ? 0.94 : 0.86, wax);
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU;
      const r = R * (1 + Math.sin(a * 5 + 1) * 0.05 + Math.sin(a * 3) * 0.05);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
    g.strokeStyle = tone(light ? 0.5 : 0.7, petals.d);
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(0, 0, R * 0.74, 0, TAU);
    g.stroke();
    heart(g, 0, 0, R * 0.42);
    g.fillStyle = light ? "#ffe9e6" : tone(0.94, paper);
    g.fill();
  };
  /** Down the left of a series' parts runs a sewn thread, with a wax seal at each part that is read. */
  const partsThread = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      g.strokeStyle = tone(light ? 0.7 : 0.62, petals.b);
      g.lineWidth = phone ? 1.2 : 1.4;
      g.lineCap = "round";
      g.beginPath();
      for (let y = -6; y < foot + 4; y += 9) {
        g.moveTo(x, y);
        g.lineTo(x, y + 5);
      }
      g.stroke();
      for (const { y, read } of rows)
        if (read)
          at(g, x, y, 0, phone ? 0.82 : 1, () => {
            g.fillStyle = page;
            g.fillRect(-4, -10, 8, 20);
            seal(g, 7.4);
          });
    });
  /** The medal of a finished post lies in a rose, whose outer petals open when the post ends. */
  const medalRose = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    const RINGS = [
      { n: 9, out: 7.4, wide: 0.44, ink: petals.b, turn: 0.2 },
      { n: 9, out: 4.6, wide: 0.42, ink: petals.a, turn: 0.55 },
    ];
    const open = (g: Pen, p: number) => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.5;
        leaflet(g, Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), a, 9 * p, 0.9);
      }
      for (const { n, out, wide, ink, turn } of RINGS)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + turn;
          const reach = R + out * p - 1;
          const corner = (by: number, r: number) => `${Math.cos(a + by) * r} ${Math.sin(a + by) * r}`;
          const shape = `M${corner(-wide, R - 3)} C${corner(-wide * 1.05, reach)} ${corner(-wide * 0.5, reach + 3)} ${corner(0, reach + 1)} C${corner(wide * 0.5, reach + 3)} ${corner(wide * 1.05, reach)} ${corner(wide, R - 3)} Z`;
          fill(g, tone(light ? 0.92 : 0.86, ink), shape);
          line(g, tone(light ? 0.4 : 0.5, petals.d), 0.6, shape);
        }
    };
    const inTheMiddle = (g: Pen, p: number) => {
      g.save();
      g.beginPath();
      g.rect(-R * 3, -R * 3, R * 6, R * 6);
      g.arc(0, 0, R - 0.5, 0, TAU);
      g.clip("evenodd");
      open(g, p);
      g.restore();
    };
    return {
      area: { x: -20, y: -20, w: box.w + 40, h: box.h + 40 },
      still: (g) => at(g, R, R, 0, 1, () => inTheMiddle(g, 0.35)),
      arrives: { lasts: 1.6, plays: fresh, draw: (g, p) => at(g, R, R, 0, 1, () => inTheMiddle(g, 0.35 + 0.65 * smooth(p * 1.3))) },
    };
  };

  // ── The admin ──
  type Put = (share: number, draw: () => void, size?: number) => void;
  const onLawn = (part: Part, stand: (g: Pen, put: Put, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 2 });
    return {
      area,
      still: (g) => {
        farTrees(g, along(0.06), along(0.94) - along(0.06), place(0.5).y + 3, 34, 7);
        ground(g, grass, light ? 0.95 : 0.85);
        stand(g, (share, draw, size = 1) => at(g, place(share).x, place(share).y, 0, size, draw), place);
        fallenPetals(g, along(0.2), along(0.8), place(0.5).y, 4, 16, 6);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    onLawn(part, (g, put, place) => {
      put(0.3, () => roseTree(g, 12, 4));
      put(0.42, () => cart(g), 1.08);
      put(0.56, () => letterBox(g), 1.1);
      put(0.62, () => letter(g), 0.9);
      bird(g, place(0.56).x + 1, place(0.56).y - 41, 0.9, 1, BLUE, 0);
      put(0.72, () => roseTree(g, 10.6, 9));
    });
  const besideCalendar = (part: Part) =>
    onLawn(part, (g, put, place) => {
      if (!light) haze(g, place(0.62).x, place(0.62).y, 40, 5, 0, `rgb(${lamp})`, 0.34);
      put(0.36, () => roseTree(g, 12, 4));
      put(0.5, () => bench(g), 1.16);
      put(0.62, () => lampPost(g));
      hedge(g, place(0.67).x, place(0.76).x, place(0.71).y, 14, 5);
      bird(g, place(0.5).x - 14, place(0.5).y - 24, 0.86, 1, RUST, 0);
    });
  /** The 14th in the calendar: a letter with a cut rose over it, unless there is a post in the box. */
  const valentinesDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const size = phone ? 0.9 : 2;
    const x = phone ? box.w / 2 : box.w - 36;
    const area = { x: x - 32, y: box.h - 12 * size - 18, w: 64, h: 12 * size + 16 };
    const words = { ...area, x: x - 9 * size, w: 18 * size };
    if (!part.isEmpty(words)) return null;
    return {
      area,
      still: (g) => {
        if (!light) glow(g, x, box.h - 6 * size - 6, 13 * size, lamp, 0.12);
        at(g, x, box.h - 7, -0.05, size, () => letter(g));
        if (!phone) at(g, x + 14, box.h - 5, 0, 1, () => cutRose(g, 0, 0.66, 1));
      },
    };
  };
  /** The header's clock on the day: a sealed letter before the date. */
  const valentineDate = ({ box }: Part): Drawing => ({
    area: { x: -24, y: box.h / 2 - 10, w: 24, h: 22 },
    still: (g) => at(g, -13, box.h / 2 + 5.4, -0.06, 1, () => letter(g)),
  });

  return { timerStem, thinking, welcome, petalPanel, gardenSearch, gardenFacts, petalKey, partsThread, medalRose, besideLibrary, besideCalendar, valentinesDay, valentineDate };
}
