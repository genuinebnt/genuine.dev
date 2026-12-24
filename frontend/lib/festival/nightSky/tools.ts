import { edge, type Drawing, type Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen } from "../look";
import { phase } from "../moon";
import { WELCOME, assistantStar, besideParts, besideSign, onFacts, thinningOut, timerRing, wholeStretch, workingSign } from "../onTools";
import { at, line } from "../pen";
import { shelfBeside } from "../shelf";
import type { camp } from "./camp";
import type { standing } from "./hilltop";
import { nightInks } from "./inks";
import { FIGURES, type stars } from "./stars";

/** Moons round the timer: new at its top, full half way round. */
const MOONS = 14;
/** How the two orbits round the assistant's star lie. */
const ORBITS = [
  { wide: 13.4, high: 5, lean: -0.42, rounds: 2, size: 1.9 },
  { wide: 11.6, high: 4.2, lean: 0.9, rounds: 3, size: 1.4 },
] as const;
const PERIOD = 12;

type Drawn = { sky: ReturnType<typeof stars>; hill: ReturnType<typeof standing>; ground: ReturnType<typeof camp> };

/** The night sky on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { sky, hill, ground: site }: Drawn) {
  const { light, tone, ground: page } = look;
  const { blue, gold, lamp, moonlight, coat } = nightInks(look);
  const { spark, figure, chain, drawChain, dust } = sky;
  const { pines, observatory, watcher } = hill;
  const { tent, telescope, globeTable, chair, stargazer, hearth, flame, starry, farRidge, turf } = site;
  const starInk = light ? tone(0.72, blue) : "#eef3ff";
  const goldInk = light ? tone(0.8, gold) : `rgb(${gold})`;
  const moonInk = light ? tone(0.72, blue) : tone(0.92, moonlight);

  // ── The focus timer: the moon goes through its phases round the ring ──
  const moons = (g: Pen, R: number, p: number, small: boolean) => {
    g.strokeStyle = tone(light ? 0.3 : 0.34, blue);
    g.lineWidth = small ? 0.9 : 1.1;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    const angle = (share: number) => share * TAU - Math.PI / 2;
    const out = (share: number, by: number): [number, number] => [Math.cos(angle(share)) * (R + by), Math.sin(angle(share)) * (R + by)];
    if (p > 0) {
      g.strokeStyle = tone(light ? 0.8 : 0.86, blue);
      g.lineWidth = small ? 1.4 : 1.8;
      g.lineCap = "round";
      g.beginPath();
      g.arc(0, 0, R, angle(0), angle(Math.min(1, p)));
      g.stroke();
    }
    if (!small)
      for (let i = 0; i < MOONS; i++) {
        const share = (i + 0.5) / MOONS;
        const up = smooth((p - share) * 12);
        const [x, y] = out(share, 6.4);
        g.globalAlpha = 0.45 + up * 0.55;
        if (up > 0) phase(g, x, y, 2.2 + up * 1.4, 0.1 + share * 1.8, moonInk, tone(light ? 0.14 : 0.22, blue));
        g.strokeStyle = tone(light ? 0.5 : 0.5, blue);
        g.lineWidth = 0.5;
        g.beginPath();
        g.arc(x, y, 2.2 + up * 1.4, 0, TAU);
        g.stroke();
        if (up > 0) spark(g, ...out(i / MOONS, 6.4), 2.4, goldInk, up);
      }
    g.globalAlpha = 1;
    if (p <= 0 || p >= 1) return;
    // The line's end is a comet's head.
    const [x, y] = out(p, 0);
    if (!light) glow(g, x, y, small ? 5 : 9, blue, 0.5);
    g.fillStyle = light ? tone(0.9, blue) : "#fff";
    g.beginPath();
    g.arc(x, y, small ? 1.7 : 2.6, 0, TAU);
    g.fill();
  };
  const timerMoons = (part: Part) => timerRing(part, moons);

  // ── The assistant ──
  /** Two moons go round the assistant's star, passing behind it. */
  const thinking = (part: Part) =>
    workingSign(part, (g, t) => {
      for (const { wide, high, lean } of ORBITS) {
        g.strokeStyle = tone(light ? 0.44 : 0.5, blue);
        g.lineWidth = 0.6;
        g.beginPath();
        g.ellipse(0, 0, wide, high, lean, 0, TAU);
        g.stroke();
      }
      const moonsAt = ORBITS.map(({ wide, high, lean, rounds, size }, i) => {
        const a = (t / PERIOD) * TAU * rounds * 2 + i * 2.2 + 0.7;
        const [ex, ey] = [Math.cos(a) * wide, Math.sin(a) * high];
        return { x: ex * Math.cos(lean) - ey * Math.sin(lean), y: ex * Math.sin(lean) + ey * Math.cos(lean), isBehind: Math.sin(a) < 0, size };
      });
      const draw = (isBehind: boolean) => {
        for (const [i, moon] of moonsAt.entries())
          if (moon.isBehind === isBehind) {
            g.fillStyle = i ? goldInk : moonInk;
            g.beginPath();
            g.arc(moon.x, moon.y, moon.size, 0, TAU);
            g.fill();
          }
      };
      draw(true);
      assistantStar(g, look);
      draw(false);
    });
  /** The assistant's sign before a conversation stands between a tent and a telescope. */
  const welcome = (part: Part) =>
    besideSign(part, (g) => {
      // None over the sign itself, in the middle.
      starry(g, -WELCOME / 2, 98, -8, 44, 5);
      starry(g, WELCOME / 2 - 98, 98, -8, 44, 9);
      g.fillStyle = thinningOut(g, -WELCOME / 2, WELCOME, turf, 0.95);
      g.fillRect(-WELCOME / 2, -1, WELCOME, 3);
      pines(g, 5, -112, -92, () => -2, 14, 32, light ? 0.5 : 0.32);
      pines(g, 8, 84, 110, () => -2, 14, 32, light ? 0.5 : 0.32);
      if (!light) haze(g, -66, 0, 30, 3, 0, `rgb(${lamp})`, 0.3);
      at(g, -66, 0, 0, 0.72, () => tent(g));
      at(g, 66, 0, 0, 0.8, () => telescope(g));
    });

  // ── ⌘K and the assistant's panel ──
  const starPanel = ({ box, index }: Part): Drawing => ({
    area: edge(box, 20, 4),
    still: (g) => {
      dust(g, box, index + 31, box.w > 500 ? 14 : 8);
      if (box.w > 500) drawChain(g, chain({ ...box, w: box.w * 0.5 }, 5, 6));
    },
  });
  /** On ⌘K's top edge stands the observatory, with somebody at a telescope beside it. */
  const domeSearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 44;
    const strewn = starPanel(part);
    return {
      area: { x: -8, y: -88, w: box.w + 16, h: 98 },
      still: (g) => {
        starry(g, right - 250, 290, -10, 74, 7);
        figure(g, FIGURES.cassiopeia, right - 168, -76, 0.62, 0.9);
        pines(g, 5, right + 18, right + 38, () => -2, 16, 38, light ? 0.56 : 0.36);
        pines(g, 9, right - 74, right - 40, () => -2, 14, 34, light ? 0.56 : 0.36);
        observatory(g, right - 6, -1.6, 1.06);
        watcher(g, right - 62, 0, 1.5, coat);
        strewn.still!(g);
      },
    };
  };
  /** A dark ridge under the stars lies along the foot of the facts over ⌘K's rows. */
  const campFacts = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        starry(g, x, w, floor - 10, 24, 7);
        farRidge(g, x - w * 0.2, w * 1.4, floor - 3, 26);
        const q = seeded(15);
        for (let from = x + 30; from < x + w; from += 90 + q() * 130) pines(g, Math.round(from - x), from, from + 18 + q() * 30, () => floor - 6, 9, 21, light ? 0.5 : 0.34);
        g.fillStyle = `rgb(${turf})`;
        g.fillRect(x, floor - 5, w, 5);
      },
      stands: [
        (g) => observatory(g, 0, -1, 1.12),
        (g) => {
          at(g, -4, 0, 0, 0.9, () => tent(g));
          if (light) return;
          at(g, 32, 0, 0, 0.56, () => (hearth(g), flame(g, 0.3)));
        },
        (g) => at(g, 2, 0, 0, 0.92, () => telescope(g)),
      ],
    });
  const starKey = ({ box, index }: Part): Drawing => ({ area: edge(box, 6, 3), still: (g) => spark(g, box.w * (0.3 + ((index * 3) % 5) * 0.12), 0, 3.2, index % 2 ? goldInk : starInk) });

  // ── What reading earns ──
  /** Down the left of a series' parts is a figure of its own: its stars come out as the parts are read, and two in a row are joined. */
  const partsFigure = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const place = (i: number) => x + (i % 2 ? 1 : -1) * (phone ? 1.6 : 2.4);
      const q = seeded(7);
      for (let y = -4; y < foot; y += 5 + q() * 8) {
        g.fillStyle = q() < 0.75 ? starInk : goldInk;
        g.globalAlpha = 0.25 + q() * 0.4;
        g.beginPath();
        g.arc(x + (q() - 0.5) * (phone ? 6 : 11), y, 0.4 + q() * 0.4, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      for (let i = 1; i < rows.length; i++) {
        const isJoined = rows[i - 1].read && rows[i].read;
        g.setLineDash(isJoined ? [] : [1.4, 3.4]);
        line(g, tone(isJoined ? (light ? 0.6 : 0.66) : light ? 0.36 : 0.34, blue), isJoined ? 1 : 0.7, `M${place(i - 1)} ${rows[i - 1].y + 8} L${place(i)} ${rows[i].y - 8}`);
      }
      g.setLineDash([]);
      for (const [i, { y, read }] of rows.entries()) {
        g.fillStyle = page;
        g.beginPath();
        g.arc(place(i), y, 5.4, 0, TAU);
        g.fill();
        if (!read) {
          g.strokeStyle = tone(light ? 0.5 : 0.5, blue);
          g.lineWidth = 0.8;
          g.beginPath();
          g.arc(place(i), y, 2.2, 0, TAU);
          g.stroke();
          continue;
        }
        if (!light) glow(g, place(i), y, 11, gold, 0.4);
        spark(g, place(i), y, phone ? 6.4 : 7.6, goldInk);
        g.fillStyle = light ? goldInk : "#fff";
        g.beginPath();
        g.arc(place(i), y, 1.6, 0, TAU);
        g.fill();
      }
    });
  /** The medal of a finished post is a bright star, whose rays come out when the post ends. */
  const medalStar = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    const rays = (g: Pen, p: number) => {
      g.save();
      g.beginPath();
      g.rect(-R * 3, -R * 3, R * 6, R * 6);
      g.arc(0, 0, R + 1, 0, TAU);
      g.clip("evenodd");
      if (!light) glow(g, 0, 0, R + 16, gold, 0.24 * p);
      for (let i = 0; i < 16; i++)
        at(g, 0, 0, (i / 16) * TAU, 1, () => {
          const reach = R + [12, 4, 7.4, 4][i % 4] * p;
          g.fillStyle = i % 2 ? tone(light ? 0.56 : 0.6, gold) : goldInk;
          g.beginPath();
          g.moveTo(-R * 0.13, -R);
          g.quadraticCurveTo(-0.4, -R - (reach - R) * 0.3, 0, -reach);
          g.quadraticCurveTo(0.4, -R - (reach - R) * 0.3, R * 0.13, -R);
          g.fill();
        });
      g.restore();
      for (const [x, y, size] of [[-R - 5, -R * 0.72, 2.8], [R * 0.74, -R - 3, 2.4], [-R * 0.66, R + 5, 2.4]]) spark(g, x, y, size, starInk, p);
    };
    return {
      area: { x: -20, y: -20, w: box.w + 40, h: box.h + 40 },
      still: (g) => at(g, R, R, 0, 1, () => rays(g, 0.7)),
      arrives: { lasts: 1.4, plays: fresh, draw: (g, p) => at(g, R, R, 0, 1, () => rays(g, 0.2 + 0.8 * smooth(p * 1.4))) },
    };
  };

  // ── The admin ──
  type Put = (share: number, draw: () => void, size?: number) => void;
  const onHill = (part: Part, stand: (g: Pen, put: Put, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { room, area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 2 });
    return {
      area,
      still: (g) => {
        const sky = wholeStretch(room);
        starry(g, sky.x, sky.w, place(0.5).y - 12, 78, 5);
        farRidge(g, sky.x, sky.w, place(0.5).y + 3, 30);
        site.overhead(g, room, room.floor);
        ground(g, turf, 0.95);
        stand(g, (share, draw, size = 1) => at(g, place(share).x, place(share).y, 0, size, draw), place);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    onHill(part, (g, put, place) => {
      const level = (x: number) => place(0.5).y - 2 + Math.abs(x - place(0.5).x) * 0.008;
      pines(g, 5, place(0.29).x, place(0.38).x, level, 18, 42, light ? 0.52 : 0.32);
      if (!light) haze(g, place(0.42).x, place(0.42).y, 40, 4, 0, `rgb(${lamp})`, 0.3);
      put(0.42, () => tent(g));
      put(0.535, () => (chair(g), stargazer(g)));
      put(0.625, () => telescope(g), 1.04);
      pines(g, 8, place(0.66).x, place(0.73).x, level, 18, 40, light ? 0.52 : 0.32);
      figure(g, FIGURES.cassiopeia, place(0.5).x, place(0.5).y - 89, 0.56, 0.9);
    });
  const besideCalendar = (part: Part) =>
    onHill(part, (g, put, place) => {
      const level = (x: number) => place(0.5).y - 2 + Math.abs(x - place(0.5).x) * 0.008;
      put(0.49, () => globeTable(g));
      watcher(g, place(0.6).x, place(0.6).y, 1.6, coat);
      observatory(g, place(0.67).x, place(0.67).y - 2, 1.14);
      pines(g, 8, place(0.71).x, place(0.81).x, level, 18, 44, light ? 0.52 : 0.32);
      figure(g, FIGURES.plough, place(0.42).x, place(0.5).y - 84, 0.6, 0.9);
    });

  return { timerMoons, thinking, welcome, starPanel, domeSearch, campFacts, starKey, partsFigure, medalStar, besideLibrary, besideCalendar };
}
