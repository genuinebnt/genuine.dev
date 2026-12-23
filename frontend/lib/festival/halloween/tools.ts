import { edge, type Drawing, type Part } from "../costume";
import { TAU, glow, seeded, smooth, type Look, type Pen } from "../look";
import { WELCOME, assistantStar, besideParts, besideSign, onFacts, thinningOut, timerRing, workingSign } from "../onTools";
import { at, dayOrNight, fill, line } from "../pen";
import { scatter, type Place } from "../scatter";
import { shelfBeside } from "../shelf";
import type { bats } from "./bats";
import { halloweenInks } from "./inks";
import type { patch } from "./patch";
import type { pumpkins } from "./pumpkin";

/** Seconds a bat takes once round the assistant's star. */
const CIRCLES_IN = 3;
/** How far a spoke of the timer's web reaches out of its ring. */
const WEB = { small: 4, large: 11 };

type Drawn = { winged: ReturnType<typeof bats>; gourds: ReturnType<typeof pumpkins>; ground: ReturnType<typeof patch>; lying: Place };

/** Halloween on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { winged: { bat, spider, spiderOnThread }, gourds: { pumpkin, face }, ground: site, lying }: Drawn) {
  const { light, tone } = look;
  const { lamp } = halloweenInks(look);
  const pick = dayOrNight(look);
  const { fence, bareTree, owl, cauldron, broom, carved, heap, sheaf, cart, farWood, fullMoon, oldHouse, strewn, soil } = site;
  const silk = tone(light ? 0.62 : 0.74);
  const black = light ? tone(0.86) : tone(0.62, [176, 170, 206]);
  const iron = tone(light ? 0.62 : 0.5, light ? [66, 64, 78] : [170, 166, 190]);

  // ── The focus timer: a spider walks round it and spins as it goes ──
  const web = (g: Pen, R: number, p: number, small: boolean) => {
    const reach = small ? WEB.small : WEB.large;
    g.strokeStyle = tone(light ? 0.2 : 0.24);
    g.lineWidth = small ? 0.8 : 1;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    if (p <= 0) return;
    const n = small ? 16 : 28;
    const out = (share: number, by: number): [number, number] => {
      const a = share * TAU - Math.PI / 2;
      return [Math.cos(a) * (R + by), Math.sin(a) * (R + by)];
    };
    const spun = Math.min(1, p);
    g.strokeStyle = silk;
    g.lineWidth = small ? 1 : 1.5;
    g.beginPath();
    g.arc(0, 0, R, -Math.PI / 2, spun * TAU - Math.PI / 2);
    g.stroke();
    g.lineWidth = 0.7;
    const q = seeded(5);
    const long = Array.from({ length: n + 1 }, () => reach * (0.86 + q() * 0.14));
    long[n] = long[0];
    g.beginPath();
    for (let i = 0; i <= n && i / n <= spun; i++) {
      g.moveTo(...out(i / n, 0));
      g.lineTo(...out(i / n, long[i]));
    }
    g.stroke();
    // Threads between two spokes sag towards the middle.
    g.lineWidth = 0.55;
    g.beginPath();
    for (const share of small ? [0.86] : [0.34, 0.64, 0.92])
      for (let i = 0; i < n && (i + 1) / n <= spun; i++) {
        g.moveTo(...out(i / n, long[i] * share));
        g.quadraticCurveTo(...out((i + 0.5) / n, reach * share * 0.66), ...out((i + 1) / n, long[i + 1] * share));
      }
    g.stroke();
    if (small) return;
    g.fillStyle = tone(light ? 0.5 : 0.9);
    for (let i = 0; i < 40; i++) {
      const [share, by] = [Math.floor(q() * n) / n, reach * (0.3 + q() * 0.6)];
      if (share > spun - 0.01) continue;
      g.beginPath();
      g.arc(...out(share, by), 0.75, 0, TAU);
      g.fill();
    }
    g.fillStyle = g.strokeStyle = tone(light ? 0.8 : 0.86);
    spider(g, ...out(spun === 1 ? 0 : spun, reach * 0.62), 1);
  };
  const timerWeb = (part: Part) => timerRing(part, web);

  // ── The assistant ──
  /** Bats circle the assistant's star, as they do a lamp. */
  const thinking = (part: Part) =>
    workingSign(part, (g, t) => {
      for (let i = 0; i < 4; i++) {
        const a = (t / CIRCLES_IN + i / 4) * TAU;
        bat(g, Math.cos(a) * 9.4, Math.sin(a) * 9 - 0.6, 3.1, Math.sin(t * TAU * 2.4 + i * 1.7), Math.cos(a) * 0.3, black);
      }
      assistantStar(g, look);
    });
  /** The assistant's sign before a conversation stands in the patch, between an owl's tree and the cauldron. */
  const welcome = (part: Part) =>
    besideSign(part, (g) => {
      g.fillStyle = thinningOut(g, -WELCOME / 2, WELCOME, soil, 0.95);
      g.fillRect(-WELCOME / 2, -1, WELCOME, 3);
      at(g, -84, 0, 0, 0.74, () => bareTree(g, 21));
      at(g, -46, 0, 0, 0.8, () => carved(g));
      at(g, 50, 0, 0, 0.84, () => cauldron(g));
      at(g, 68, 0, -0.2, 0.84, () => broom(g));
      pumpkin(g, 90, 0.6, 0.38, { H: 14, n: 4, seed: 7 });
      strewn(g, -106, 106, () => 1, 1.2, 26, 6);
    });

  // ── ⌘K and the assistant's panel ──
  const leafPanel = ({ box, index }: Part): Drawing => ({ area: edge(box, 12, 8), still: (g) => scatter(g, box, box.w > 500 ? 11 : 6, index + 31, lying) });
  /** On ⌘K's top edge stands a piece of the fence, with an owl on it and pumpkins before it. */
  const fenceSearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 40;
    const lain = leafPanel(part);
    return {
      area: { x: -8, y: -90, w: box.w + 16, h: 102 },
      still: (g) => {
        at(g, right + 2, 0.4, 0, 0.98, () => bareTree(g, 21));
        fence(g, right - 150, right - 26, 0.4, 5);
        at(g, right - 47, -16, 0, 0.96, () => owl(g));
        at(g, right - 102, 0.6, 0, 0.9, () => heap(g));
        strewn(g, right - 170, right + 30, () => 0.8, 0.6, 18, 6);
        lain.still!(g);
      },
    };
  };
  /** The patch lies along the foot of the facts over ⌘K's rows. */
  const patchFacts = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        farWood(g, x - 20, w + 40, floor - 3, 32, 7);
        g.fillStyle = `rgb(${soil})`;
        g.fillRect(x, floor - 5, w, 5);
        strewn(g, x, x + w, () => floor - 1, 2, Math.round(w / 20), 6);
      },
      stands: [
        (g) => at(g, 0, 0, 0, 0.92, () => heap(g)),
        (g) => {
          at(g, 16, 0, -0.2, 0.86, () => broom(g));
          at(g, -6, 0, 0, 1, () => cauldron(g));
        },
        (g) => {
          at(g, 8, 0, 0, 0.72, () => bareTree(g, 21));
          at(g, -14, 0, 0, 0.8, () => carved(g));
        },
      ],
    });
  const leafKey = ({ box, index }: Part): Drawing => ({ area: edge(box, 8, 3), still: (g) => scatter(g, box, 1, index + 83, lying) });

  // ── What reading earns ──
  /** A candle 15 high on a small dish. */
  const candle = (g: Pen, lit: boolean, tall: number) => {
    fill(g, iron, "M-5.4 0 H5.4 L4 2 H-4 z");
    if (lit && !light) glow(g, 0, -tall - 3, 15, lamp, 0.42);
    fill(g, pick("#e9dcc4", "#cfc3ae"), `M-2.4 0 V${-tall} Q-1.2 ${-tall - 1} 0 ${-tall + 0.4} Q1.4 ${-tall - 0.8} 2.4 ${-tall + 0.4} V0 z`);
    fill(g, pick("#d2c2a4", "#aa9f8d"), `M1 0 V${-tall + 0.2} L2.4 ${-tall + 0.4} V0 z M-3 0 q-.2 ${-tall * 0.5} .8 ${-tall * 0.56} q.7 0 .6 ${tall * 0.56} z`);
    line(g, tone(0.7), 0.6, `M0 ${-tall + 0.2} V${-tall - 1.8}`);
    if (!lit) return;
    fill(g, pick("#e8923f", "#f6a452"), `M0 ${-tall - 8.2} C2.8 ${-tall - 4.6} 2.2 ${-tall - 1.2} 0 ${-tall - 1} C-2.2 ${-tall - 1.2} -2.6 ${-tall - 4.2} 0 ${-tall - 8.2} z`);
    fill(g, pick("#ffe09a", "#fff0c4"), `M0 ${-tall - 5} C1.3 ${-tall - 3.4} 1 ${-tall - 1.6} 0 ${-tall - 1.4} C-1 ${-tall - 1.6} -1.2 ${-tall - 3.4} 0 ${-tall - 5} z`);
  };
  /** Down the left of a series' parts goes an iron stand with a candle at each part: lit once it is read. */
  const partsCandles = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const post = x - (phone ? 4 : 7);
      const size = phone ? 0.8 : 1;
      line(g, iron, phone ? 1.2 : 1.7, `M${post} -4 V${foot + 6}`);
      line(g, iron, 1, `M${post} -4 q0 -4 3.4 -4 q3 .4 2.4 3 q-1 1.6 -2.4 .4`);
      line(g, iron, 1.2, `M${post - 4} ${foot + 9} Q${post - 3.4} ${foot + 5} ${post} ${foot + 5} Q${post + 3.4} ${foot + 5} ${post + 4} ${foot + 9}`);
      for (const [i, { y, read }] of rows.entries()) {
        const dish = y + 7;
        const by = x + (phone ? 2 : 1.6);
        line(g, iron, 1, `M${post} ${dish + 9} Q${by} ${dish + 8} ${by} ${dish + 1} M${post} ${dish + 5} q2.4 -.2 2.2 -2.4 q-.6 -1 -1.2 0`);
        at(g, by, dish, 0, size, () => candle(g, read, 9 + ((i * 2) % 3) * 1.6));
      }
      const [last, end] = [rows.at(-1)?.y ?? 0, foot + 2];
      if (end - last < 40) return;
      g.save();
      g.translate(0, last + 9);
      spiderOnThread(g, x + 1.6, Math.min(20, end - last - 20), silk, 0);
      g.restore();
    });
  /** The medal of a finished post is the moon with bats before it, which fly out when the post ends. */
  const medalMoon = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    /** Where each bat is, its size and the way it leans. All keep to the left: on the right are the words. */
    const flock = [
      [-1.02, -0.92, 6.6, -0.3],
      [-1.3, 0.16, 4.6, -0.12],
      [-0.16, -1.36, 4.4, 0.16],
      [-0.8, 1.06, 5.4, 0.2],
      [0.72, -1.14, 3.6, 0.3],
    ];
    const rise = (g: Pen, p: number, beat: number) => {
      g.save();
      g.beginPath();
      g.rect(-R * 3, -R * 3, R * 6, R * 6);
      g.arc(0, 0, R - 0.5, 0, TAU);
      g.clip("evenodd");
      if (!light) glow(g, 0, 0, R + 16, [238, 226, 196], 0.3 * p);
      g.fillStyle = light ? "#e9cf93" : tone(0.86, [238, 226, 196]);
      g.beginPath();
      g.arc(0, 0, R + 6 * p, 0, TAU);
      g.fill();
      const q = seeded(8);
      g.fillStyle = light ? "rgba(176,134,66,.3)" : "rgba(104,98,84,.34)";
      for (let i = 0; i < 16; i++) {
        const a = q() * TAU;
        g.beginPath();
        g.arc(Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), 0.8 + q() * 2, 0, TAU);
        g.fill();
      }
      for (const [i, [x, y, r, lean]] of flock.entries()) bat(g, x * R * p, y * R * p, r, Math.sin(beat * TAU * 4 + i * 1.4), lean, light ? tone(0.86) : tone(0.06));
      g.restore();
    };
    return {
      area: { x: -20, y: -20, w: box.w + 40, h: box.h + 40 },
      still: (g) => at(g, R, R, 0, 1, () => rise(g, 1, 0.1)),
      arrives: { lasts: 1.6, plays: fresh, draw: (g, p) => at(g, R, R, 0, 1, () => rise(g, smooth(p * 1.3), 0.1 + (1 - p))) },
    };
  };

  // ── The admin ──
  type Put = (share: number, draw: () => void, size?: number) => void;
  const inPatch = (part: Part, behind: (g: Pen, along: (share: number) => number) => void, stand: (g: Pen, put: Put, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 2 });
    return {
      area,
      still: (g) => {
        behind(g, along);
        farWood(g, along(0.05), along(0.95) - along(0.05), place(0.5).y + 2, 40, 7);
        ground(g, soil, 0.95);
        stand(g, (share, draw, size = 1) => at(g, place(share).x, place(share).y, 0, size, draw), place);
        strewn(g, along(0.14), along(0.86), (x) => top(x) + 1, 4, 34, 6);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    inPatch(part, (g, along) => fullMoon(g, along(0.655), part.room!.floor - 62, 24), (g, put, place) => {
      put(0.6, () => oldHouse(g), 0.68);
      fence(g, place(0.32).x, place(0.53).x, place(0.42).y, 5);
      put(0.3, () => sheaf(g), 0.94);
      put(0.375, () => cart(g));
      put(0.475, () => heap(g), 1.04);
      put(0.72, () => {
        bareTree(g, 21);
        at(g, -14, 0, 0.25, 0.94, () => broom(g));
      }, 0.94);
    });
  const besideCalendar = (part: Part) =>
    inPatch(part, (g, along) => fullMoon(g, along(0.37), part.room!.floor - 60, 24), (g, put, place) => {
      put(0.33, () => bareTree(g, 21), 0.94);
      fence(g, place(0.38).x, place(0.6).x, place(0.49).y, 3);
      put(0.505, () => at(g, 0, -15.6, 0, 0.94, () => owl(g)));
      put(0.43, () => carved(g, 1, true), 1.04);
      put(0.565, () => cauldron(g));
      put(0.65, () => cart(g));
      pumpkin(g, place(0.715).x, place(0.715).y, 0.5, { H: 15, n: 4, seed: 9 });
    });
  /** The calendar's 31 October: a carved pumpkin stands in it. */
  const lastOfOctober = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const size = phone ? 0.52 : 1;
    const x = phone ? box.w / 2 : box.w - 28;
    const area = { x: x - 26, y: box.h - 36 * size - 10, w: 52, h: 36 * size + 8 };
    if (!part.isEmpty({ ...area, x: x - 15 * size, w: 30 * size })) return null;
    return { area, still: (g) => at(g, x, box.h - 7, 0, size, () => carved(g)) };
  };
  /** The header's clock on that day: a small carved pumpkin before the date. */
  const pumpkinDate = ({ box }: Part): Drawing => ({
    area: { x: -24, y: box.h / 2 - 12, w: 24, h: 24 },
    still: (g) => {
      const foot = box.h / 2 + 7;
      pumpkin(g, -12, foot, 0.46, { n: 5, seed: 4 });
      face(g, -12, foot - 6.7, 0.46, 1);
    },
  });

  return { timerWeb, thinking, welcome, leafPanel, fenceSearch, patchFacts, leafKey, partsCandles, medalMoon, besideLibrary, besideCalendar, lastOfOctober, pumpkinDate };
}
