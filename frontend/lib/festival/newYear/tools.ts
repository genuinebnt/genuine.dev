import { around, edge, type Costume, type Drawing, type Part } from "../costume";
import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { scatter, type Place } from "../scatter";
import { shelfBeside } from "../shelf";
import { houses } from "./houses";
import { partyInks } from "./inks";
import { partyPaper } from "./paper";
import type { people } from "./people";

/** A ring narrower than this is the header's. The timer's card has a large one. */
const SMALL_RING = 40;
/** How often in a second a sparkler's sparks change. */
const BEATS = 9;
/** The welcome's ground, across. */
const GROUND = 250;
/** Folds in a paper rosette. */
const FOLDS = 26;

/** How far round a timer is, 0 to 1. While the reader rests the fuse stays burnt down. */
const timeSpent = (ring: HTMLElement) => (ring.hasAttribute("data-rest") ? 1 : (Number(ring.style.getPropertyValue("--p")) || 0) / 100);

/** New Year on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { sparks, popper, hat, rockets, lampPost, bunting }: ReturnType<typeof people>, lying: Place) {
  const { light, tone } = look;
  const { gold, rose, blue, mint, cream, paper, lamp } = partyInks(look);
  const { bit, ribbon, balloon } = partyPaper(look);
  const town = houses(look);
  const pick = dayOrNight(look);

  // ── The focus timer: a fuse ──
  const cord = (g: Pen, R: number, from: number, to: number, width: number) => {
    if (to <= from) return;
    const angle = (share: number) => share * TAU - Math.PI / 2;
    g.lineCap = "round";
    g.strokeStyle = tone(light ? 0.6 : 0.56, gold);
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, 0, R, angle(from), angle(to));
    g.stroke();
    // The twist in it.
    g.strokeStyle = tone(light ? 0.95 : 0.9, light ? [150, 100, 30] : cream);
    g.lineWidth = width * 0.3;
    g.beginPath();
    const turns = Math.round(R * 1.5);
    for (let i = Math.ceil(from * turns); i < to * turns; i++) {
      const a = angle(i / turns);
      const lean = (width * 0.7) / R;
      g.moveTo(Math.cos(a) * (R - width * 0.42), Math.sin(a) * (R - width * 0.42));
      g.lineTo(Math.cos(a + lean) * (R + width * 0.42), Math.sin(a + lean) * (R + width * 0.42));
    }
    g.stroke();
  };
  const fuseRing = (g: Pen, R: number, p: number) => {
    const small = R < SMALL_RING / 2;
    const width = small ? 1.7 : 3.2;
    // What has burnt is a thin line of ash.
    g.strokeStyle = tone(0.26);
    g.lineWidth = small ? 0.8 : 1.1;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    cord(g, R, p, 1, width);
    if (p > 0 && p < 1) {
      const a = p * TAU - Math.PI / 2;
      sparks(g, Math.cos(a) * R, Math.sin(a) * R, small ? 4.6 : 9, Math.round(p * 400), { away: a });
    }
    if (p < 1) return;
    // Burnt down, it has set off a ring of fireworks. Inside the ring are the timer's words.
    const n = small ? 16 : 48;
    const q = seeded(4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const ink = paper[i % 3];
      const [near, far] = small ? [R - 1.4, R + 1.6 + (i % 2) * 1.4] : [R - 1, R + 4 + (i % 3) * 2.6 + q() * 1.5];
      const [c, s] = [Math.cos(a), Math.sin(a)];
      line(g, tone(light ? 0.9 : 0.84, ink), small ? 0.9 : 1.1, `M${c * near} ${s * near} L${c * far} ${s * far}`);
      if (!small && i % 2) fill(g, tone(0.9, ink), `M${c * (far + 2.4) - 0.8} ${s * (far + 2.4)} a.8 .8 0 1 0 1.6 0 a.8 .8 0 1 0 -1.6 0`);
    }
  };
  const timerFuse = ({ box, element }: Part): Drawing => ({
    area: around(box, 14),
    replaces: true,
    follows: {
      element,
      read: timeSpent,
      draw: (g, p) => at(g, box.w / 2, box.h / 2, 0, 1, () => fuseRing(g, box.w / 2 - (box.w < SMALL_RING ? 1.5 : 1), p)),
    },
  });

  // ── The assistant ──
  /** A sparkler in place of the assistant's star while it works, with the star at its tip. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 15, y: box.h / 2 - 15, w: 30, h: 30 },
    replaces: true,
    isSign: true,
    move: (g, t) =>
      at(g, box.w / 2 + 1.5, box.h / 2 - 2, 0, 1, () => {
        line(g, pick("#8a8f9c", "#c4cad8"), 1.1, "M-1 2 L-8.4 12.4");
        sparks(g, 0, 0, 10.5, Math.floor(t * BEATS), { shine: 13 });
        fill(g, light ? "#8a63d2" : "#b69cf4", "M0 -5.4 Q.8 -.8 5 0 Q.8 .8 0 5.4 Q-.8 .8 -5 0 Q-.8 -.8 0 -5.4 Z");
      }),
  });
  /** What a popper throws, from its mouth at 0, 0 and up along its own axis. */
  const thrown = (g: Pen, seed: number, reach: number) => {
    const q = seeded(seed);
    for (let i = 0; i < 3; i++) {
      const lean = (i - 1) * 0.42;
      g.strokeStyle = tone(light ? 0.84 : 0.76, paper[(i + seed) % 3]);
      g.lineWidth = 1.3;
      g.lineCap = "round";
      g.beginPath();
      for (let u = 0; u <= 1; u += 0.04) {
        const along = u * reach * (i === 1 ? 1 : 0.84);
        const wave = Math.sin(u * 15 + i) * 2.4 * u;
        const out = lean + u * u * lean * 0.9;
        g.lineTo(Math.sin(out) * along + Math.cos(out) * wave, -Math.cos(out) * along + Math.sin(out) * wave);
      }
      g.stroke();
    }
    for (let i = 0; i < 20; i++) {
      const a = (q() - 0.5) * 1.5;
      const far = reach * (0.3 + q() * 0.85);
      bit(g, Math.sin(a) * far, -Math.cos(a) * far, q, q() * 3, 0.5 + q() * 0.5);
    }
  };
  /** The assistant's sign before a conversation stands between two poppers that have just gone off. */
  const welcome = ({ box }: Part): Drawing => ({
    area: { x: (box.w - GROUND) / 2 - 10, y: -14, w: GROUND + 20, h: box.h + 26 },
    still: (g) =>
      at(g, box.w / 2, box.h + 2, 0, 1, () => {
        const end = GROUND / 2;
        const G = g.createLinearGradient(-end, 0, end, 0);
        const ink = light ? [120, 130, 152] : [170, 184, 214];
        for (const [share, alpha] of [[0, 0], [0.2, 0.3], [0.8, 0.3], [1, 0]]) G.addColorStop(share, `rgba(${ink},${alpha})`);
        g.fillStyle = G;
        g.fillRect(-end, 0, GROUND, 1);
        const q = seeded(23);
        for (let i = 0; i < 46; i++) {
          const u = (q() + q() + q()) / 1.5 - 1;
          bit(g, u * end * 0.86, -1.2 + q() * 4, q, 0, 0.6);
        }
        for (const side of [-1, 1] as const)
          at(g, side * 58, -1, side * 0.34, 1.15, () => {
            popper(g, side < 0 ? rose : blue);
            at(g, 0, -14, 0, 1, () => thrown(g, side < 0 ? 5 : 9, 30));
          });
      }),
  });

  // ── The header's clock, and ⌘K ──
  /** Two balloons tied before the date, on New Year's Day. */
  const newYearDate = ({ box }: Part): Drawing => ({
    area: { x: -24, y: box.h - 34, w: 24, h: 36 },
    still: (g) => {
      balloon(g, -15.5, box.h - 18, 0.56, rose, 0.12);
      balloon(g, -8, box.h - 24, 0.66, gold, -0.06);
    },
  });
  const paperPanel = (part: Part): Drawing => {
    const { box, index, isEmpty } = part;
    const hangs = box.w > 420 && isEmpty({ x: box.w - 60, y: 2, w: 48, h: 20 });
    return {
      area: edge(box, 8, 34),
      still: (g) => {
        scatter(g, box, box.w > 500 ? 18 : 9, index + 7, lying);
        if (!hangs) return;
        ribbon(g, box.w - 28, -0.6, 21, paper[0]);
        ribbon(g, box.w - 42, -0.6, 15, paper[1]);
      },
    };
  };
  /** Confetti thrown up from both lower corners, on its way down again. */
  const confetti = (g: Pen, w: number, h: number, p: number) => {
    const q = seeded(64);
    for (let i = 0; i < 230; i++) {
      const [a, b, c, d] = [q(), q(), q(), q()];
      const side = i % 2 ? 1 : -1;
      const u = Math.min(1, p * 1.12 - c * 0.12);
      if (u <= 0) continue;
      const x = (side > 0 ? 0 : w) + side * w * (0.06 + a * 0.62) * (1 - (1 - u) ** 2.2);
      const y = h * (1.02 - (2.5 + b * 1.5) * u + (2.2 + b * 1.2) * u * u);
      g.globalAlpha = Math.min(1, (1 - p) * 3) * (0.6 + d * 0.4);
      at(g, x, y, u * 9 + i, 1.25 + d * 0.5, () => bit(g, 0, 0, seeded(i), 0, Math.cos(u * 20 + i)));
    }
    g.globalAlpha = 1;
  };
  const gust: Costume["gust"] = { words: ["new year", "party", "fireworks"], lasts: 2.6, draw: confetti };

  // ── What reading earns ──
  /** A rosette folded from paper, its middle at 0, 0: folds from `inner` out to `outer`. */
  const rosette = (g: Pen, inner: number, outer: number, ink: Rgb, folds = FOLDS) => {
    for (let i = 0; i < folds; i++) {
      const [a, half] = [(i / folds) * TAU, Math.PI / folds];
      const corner = (turn: number, R: number) => `${Math.cos(turn) * R} ${Math.sin(turn) * R}`;
      fill(g, tone(light ? 0.88 : 0.84, ink), `M${corner(a - half, inner)} L${corner(a - half, outer - 0.8)} L${corner(a, outer + 0.8)} L${corner(a, inner)} Z`);
      fill(g, tone(light ? 0.62 : 0.56, ink), `M${corner(a, inner)} L${corner(a, outer + 0.8)} L${corner(a + half, outer - 0.8)} L${corner(a + half, inner)} Z`);
    }
  };
  const disc = (g: Pen, R: number, ink: string) => fill(g, ink, `M${-R} 0 a${R} ${R} 0 1 0 ${R * 2} 0 a${R} ${R} 0 1 0 ${-R * 2} 0`);
  /** Down the left of a series' parts hangs a ribbon, with a paper rosette at each part that is read. */
  const partsRibbon = ({ rows, box }: Part): Drawing | null => {
    const last = rows.at(-1);
    if (!last) return null;
    const phone = box.w < 500;
    const x = phone ? -7 : -8.5;
    return {
      area: { x: -24, y: -14, w: 30, h: last.y + 30 },
      still: (g) => {
        // It turns over on itself as it hangs: the front in one ink, the back darker.
        const [turn, wide] = [17, phone ? 1.7 : 2.2];
        for (let y = -6, i = 0; y < last.y + 6; y += turn, i++) {
          const end = Math.min(turn, last.y + 6 - y);
          const side = i % 2 ? -1 : 1;
          const across = (u: number) => side * wide * Math.cos((u / turn) * Math.PI);
          g.fillStyle = tone(light ? (i % 2 ? 0.44 : 0.68) : i % 2 ? 0.36 : 0.58, rose);
          g.beginPath();
          for (let u = 0; u <= end; u += 1) g.lineTo(x + across(u), y + u);
          for (let u = end; u >= 0; u -= 1) g.lineTo(x - across(u), y + u);
          g.fill();
        }
        for (const [i, { y, read }] of rows.entries())
          if (read)
            at(g, x, y, 0, phone ? 0.78 : 1, () => {
              rosette(g, 0, 8.2, [gold, blue, mint][i % 3], 14);
              disc(g, 3, light ? "#fffaf0" : tone(0.88, cream));
              disc(g, 1.7, tone(0.9, rose));
            });
      },
    };
  };
  /** The medal of a finished post sits in a rosette. Its ribbon ends come with the end of the post, and paper flies. */
  const medalRosette = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    const tails = (g: Pen, p: number) => {
      for (const side of [-1, 1]) {
        const long = 25 * smooth(p * 1.6);
        if (long < 2) continue;
        at(g, side * 5, R * 0.8, -side * 0.3, 1, () => {
          fill(g, tone(light ? (side < 0 ? 0.88 : 0.72) : side < 0 ? 0.8 : 0.62, rose), `M-4.4 0 h8.8 V${long} L0 ${long - 4.4} L-4.4 ${long} Z`);
          line(g, light ? "rgba(255,246,230,.8)" : "rgba(240,226,206,.5)", 0.7, `M-2.8 0 V${long - 2.6} M2.8 0 V${long - 2.6}`);
        });
      }
    };
    return {
      area: { x: -34, y: -34, w: box.w + 68, h: box.h + 68 },
      still: (g) => at(g, R, R, 0, 1, () => rosette(g, R - 2.6, R + 8, gold)),
      arrives: {
        lasts: 1.4,
        plays: fresh,
        draw: (g, p) =>
          at(g, R, R, 0, 1, () => {
            tails(g, p);
            // The folds lie over the ribbon's upper ends.
            rosette(g, R - 2.6, R + 8, gold);
            const q = seeded(31);
            for (let i = 0; i < 20; i++) {
              // Not to the right, where the card's words begin.
              const a = (0.62 + q() * 0.94) * Math.PI;
              const far = R + 11 + (6 + q() * 13) * smooth(p * 1.5);
              g.globalAlpha = Math.min(1, p * 4) * (p < 1 ? 1 : 0.9);
              bit(g, Math.cos(a) * far, Math.sin(a) * far, q, p * 5, 0.8);
            }
            g.globalAlpha = 1;
          }),
      },
    };
  };

  // ── The admin ──
  /** A strip of quay beside a title, with the town far behind it. */
  const onQuay = (part: Part, stand: (g: Pen, put: (share: number, draw: () => void, size?: number, turn?: number) => void, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 3 });
    return {
      area,
      still: (g) => {
        const [x0, x1] = [along(0.06), along(0.94)];
        const tall = (x: number) => smooth(((x - x0) / (x1 - x0)) * 4) * smooth(((x1 - x) / (x1 - x0)) * 4);
        town(g, 44, x0, x1, top(along(0.5)) + 5, 16, 40, light ? 0.13 : 0.16, light ? 0.08 : 0.34, tall);
        ground(g, light ? [206, 210, 220] : [78, 90, 116], light ? 0.9 : 0.8);
        const q = seeded(37);
        for (let i = 0; i < 34; i++) {
          const { x, y } = place(0.14 + q() * 0.72);
          bit(g, x, y - 0.5 + q() * 3, q, 0, 0.6);
        }
        stand(g, (share, draw, size = 1, turn = 0) => at(g, place(share).x, place(share).y, turn, size, draw), place);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    onQuay(part, (g, put) => {
      put(0.4, () => rockets(g), 1.25);
      put(0.49, () => hat(g, 24));
      put(0.57, () => popper(g, blue), 1.1, 1.36);
    });
  const besideCalendar = (part: Part) =>
    onQuay(part, (g, put, place) => {
      const [left, right] = [place(0.36), place(0.62)];
      put(0.36, () => lampPost(g), 0.95);
      put(0.62, () => lampPost(g), 0.95);
      bunting(g, left.x + 1, left.y - 47, right.x - 1, right.y - 47, 6, 0);
      put(0.49, () => rockets(g), 1.1);
    });
  /** New Year's Day in the calendar: a paper hat with confetti round it, unless there is a post in the box. */
  const newYearsDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const tall = phone ? 18 : 40;
    const x = phone ? box.w / 2 : box.w - 30;
    const area = { x: x - 25, y: box.h - tall - 14, w: 50, h: tall + 13 };
    if (!part.isEmpty(area)) return null;
    return {
      area,
      still: (g) => {
        const foot = box.h - 7;
        const q = seeded(3);
        for (let i = 0; i < (phone ? 9 : 22); i++) bit(g, x + (q() + q() - 1) * (phone ? 14 : 23), foot + 1 + q() * 3.4, q, 0, 0.7);
        if (!light) glow(g, x, foot - tall * 0.4, tall * 0.6, lamp, 0.14);
        at(g, x, foot, 0.08, 1, () => hat(g, tall));
      },
    };
  };

  return { timerFuse, thinking, welcome, newYearDate, paperPanel, gust, partsRibbon, medalRosette, besideLibrary, besideCalendar, newYearsDay };
}
