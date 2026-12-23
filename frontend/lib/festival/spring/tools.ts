import { edge, type Drawing, type Part } from "../costume";
import type { cherry } from "../cherry";
import { TAU, haze, seeded, smooth, type Look, type Pen } from "../look";
import { WELCOME, assistantStar, besideParts, besideSign, onFacts, thinningOut, timerRing, workingSign } from "../onTools";
import { at, line } from "../pen";
import { scatter, type Place } from "../scatter";
import { shelfBeside } from "../shelf";
import { songbird } from "../songbird";
import type { garden } from "./garden";
import { springInks } from "./inks";

/** Seconds in which a flower opens round the assistant's star and lets its petals go. */
const OPENS_IN = 3;

type Drawn = { flowers: ReturnType<typeof cherry>; grounds: ReturnType<typeof garden>; lying: Place };

/** Spring on the site's own tools and in the admin, and what it gives a reader for what they have read. */
export function tools(look: Look, { flowers: { blossom, bud, petal, pinks, bark }, grounds, lying }: Drawn) {
  const { light, tone, ground: page } = look;
  const { lamp } = springInks(look);
  const { stoneLantern, teaBench, bridge, brook, cherryTree, fence, rock, fallenPetals, farTrees, olive, moss } = grounds;
  const bird = songbird(look);
  const wood = tone(light ? 0.76 : 0.62, bark);

  // ── The focus timer: a branch that grows round and comes into flower ──
  const branch = (g: Pen, R: number, p: number, small: boolean) => {
    g.strokeStyle = tone(light ? 0.22 : 0.24, bark);
    g.lineWidth = small ? 0.9 : 1.2;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    if (p <= 0) return;
    const angle = (share: number) => share * TAU - Math.PI / 2;
    const out = (share: number, by: number): [number, number] => [Math.cos(angle(share)) * (R + by), Math.sin(angle(share)) * (R + by)];
    g.strokeStyle = wood;
    g.lineCap = "round";
    const end = Math.min(1, p);
    for (let u = 0; u < end; u += 0.01) {
      g.lineWidth = (small ? 1.2 : 1.7) + (small ? 0.7 : 1.5) * (1 - u / end);
      g.beginPath();
      g.moveTo(...out(u, Math.sin(u * TAU * 6) * (small ? 0.2 : 0.6)));
      g.lineTo(...out(Math.min(end, u + 0.01), Math.sin((u + 0.01) * TAU * 6) * (small ? 0.2 : 0.6)));
      g.stroke();
    }
    // Shoots and flowers go outwards only: inside are the timer's words.
    const n = small ? 9 : 26;
    for (let i = 0; i < n; i++) {
      const share = (i + 0.5) / n;
      const open = smooth((p - share) * 10);
      if (open <= 0) continue;
      const [x, y] = out(share, small ? 1.2 : 3 + (i % 3) * 1.9);
      line(g, wood, small ? 0.6 : 0.9, `M${out(share - 0.006, 0).join(" ")} L${x} ${y}`);
      if (open < 0.5 || i % 6 === 5) bud(g, x, y, (small ? 1 : 2) * (0.5 + open * 0.5), angle(share));
      else blossom(g, x, y, (small ? 2.3 : 4.2 + (i % 4) * 0.4) * open, i);
    }
  };
  const timerBranch = (part: Part) => timerRing(part, branch);

  // ── The assistant ──
  /** A cherry flower opens round the assistant's star petal by petal, then lets them go one after another. */
  const thinking = (part: Part) =>
    workingSign(part, (g, t) => {
      // The round begins with it whole, which is also how it looks without motion.
      const round = (t / OPENS_IN + 0.6) % 1;
      for (let i = 0; i < 5; i++) {
        const open = smooth((round - i * 0.1) / 0.14);
        const gone = Math.max(0, Math.min(1, (round - 0.68 - i * 0.045) / 0.14));
        if (open <= 0 || gone >= 1) continue;
        const turn = (i / 5) * TAU;
        g.globalAlpha = 1 - gone;
        at(g, Math.sin(turn) * gone * 3, gone * gone * 5, turn, 1, () => {
          g.scale(open, open);
          g.fillStyle = tone(light ? 1 : 0.86, i % 2 ? pinks.a : pinks.b);
          g.strokeStyle = tone(light ? 0.6 : 0.5, pinks.d);
          g.lineWidth = 0.5;
          g.beginPath();
          g.moveTo(0, -2);
          g.bezierCurveTo(-7.4, -4.4, -6.4, -11.6, -1.6, -12);
          g.lineTo(0, -10.4);
          g.lineTo(1.6, -12);
          g.bezierCurveTo(6.4, -11.6, 7.4, -4.4, 0, -2);
          g.fill();
          g.stroke();
        });
      }
      g.globalAlpha = 1;
      assistantStar(g, look);
    });
  /** The assistant's sign before a conversation stands between a cherry tree and a stone lantern. */
  const welcome = (part: Part) =>
    besideSign(part, (g) => {
      g.fillStyle = thinningOut(g, -WELCOME / 2, WELCOME, moss, light ? 0.95 : 0.9);
      g.fillRect(-WELCOME / 2, -1, WELCOME, 3);
      if (!light) haze(g, 62, 0, 24, 3, 0, `rgb(${lamp})`, 0.3);
      at(g, -70, 0, 0, 0.72, () => cherryTree(g, 4));
      at(g, 62, 0, 0, 0.86, () => stoneLantern(g));
      fence(g, 76, 104, 0);
      rock(g, 48, 0.4, 0.5);
      bird(g, -36, 0, 0.72, 1, olive, 0, true);
      fallenPetals(g, -104, 44, 0.6, 2, 16, 5);
    });

  // ── ⌘K and the assistant's panel ──
  const petalPanel = ({ box, index }: Part): Drawing => ({ area: edge(box, 9, 8), still: (g) => scatter(g, box, box.w > 500 ? 14 : 8, index + 31, lying) });
  /** On ⌘K's top edge tea is served under the parasol, beside a tree in flower. */
  const gardenSearch = (part: Part): Drawing => {
    const { box } = part;
    const right = box.w - 40;
    const strewn = petalPanel(part);
    return {
      area: { x: -8, y: -78, w: box.w + 16, h: 90 },
      still: (g) => {
        at(g, right, 0, 0, 0.94, () => cherryTree(g, 11, -1));
        at(g, right - 66, 0, 0, 0.96, () => teaBench(g));
        at(g, right - 118, 0, 0, 0.92, () => stoneLantern(g));
        bird(g, right - 119, -42.6, 0.66, -1, olive, 0, true);
        strewn.still!(g);
      },
    };
  };
  /** A garden by a brook lies along the foot of the facts over ⌘K's rows. */
  const gardenFacts = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        farTrees(g, x, w, floor - 3, 26, 7);
        g.fillStyle = `rgb(${moss})`;
        g.fillRect(x, floor - 5, w, 5);
        fallenPetals(g, x, x + w, floor - 3, 2, Math.round(w / 20), 6);
      },
      stands: [
        (g) => {
          at(g, 8, 0, 0, 0.76, () => cherryTree(g, 11, -1));
          at(g, -21, 0, 0, 0.8, () => stoneLantern(g));
        },
        (g) => at(g, -2, 0, 0, 0.94, () => teaBench(g)),
        (g) => {
          brook(g, 0, 0.6, 34);
          at(g, 0, -4, 0, 0.74, () => bridge(g));
        },
      ],
    });
  const petalKey = ({ box, index }: Part): Drawing => ({ area: edge(box, 7, 3), still: (g) => scatter(g, box, 1, index + 83, lying) });

  // ── What reading earns ──
  /** Down the left of a series' parts grows a twig: in bud at each part, in flower where it is read. */
  const partsTwig = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const bend = (y: number) => x + Math.sin(y * 0.031) * 1.5;
      g.strokeStyle = wood;
      g.lineCap = "round";
      for (let y = -6; y < foot + 8; y += 4) {
        g.lineWidth = (phone ? 1.4 : 1.8) + (0.9 * y) / (foot + 8);
        g.beginPath();
        g.moveTo(bend(y), y);
        g.lineTo(bend(y + 4), y + 4);
        g.stroke();
      }
      const q = seeded(7);
      for (let y = 4; y < foot; y += 15 + q() * 13) {
        const side = q() < 0.62 ? -1 : 1;
        const [ex, ey] = [bend(y) + side * (3 + q() * 2.4), y - 4 - q() * 2];
        line(g, wood, 0.7, `M${bend(y)} ${y} L${ex} ${ey}`);
        bud(g, ex, ey, 1.5, -Math.PI / 2 + side * 0.6);
      }
      for (const { y, read } of rows) {
        const size = phone ? 0.84 : 1;
        if (!read) {
          bud(g, bend(y) - 2.4, y - 1, 2.7 * size, -Math.PI * 0.72);
          continue;
        }
        g.fillStyle = page;
        g.beginPath();
        g.arc(bend(y), y, 7.4 * size, 0, TAU);
        g.fill();
        blossom(g, bend(y), y, 7.6 * size, y);
      }
    });
  /** The medal of a finished post is the heart of a cherry flower, which opens when the post ends. */
  const medalFlower = ({ box, fresh }: Part): Drawing => {
    const R = box.w / 2;
    const open = (g: Pen, p: number) => {
      g.save();
      g.beginPath();
      g.rect(-R * 3, -R * 3, R * 6, R * 6);
      g.arc(0, 0, R - 0.5, 0, TAU);
      g.clip("evenodd");
      const reach = R + 3 + 6 * p;
      const wide = R * (0.5 + 0.24 * p);
      for (let i = 0; i < 5; i++)
        at(g, 0, 0, (i / 5) * TAU, 1, () => {
          const G = g.createLinearGradient(0, -R, 0, -reach);
          G.addColorStop(0, tone(light ? 1 : 0.84, pinks.b));
          G.addColorStop(1, tone(light ? 1 : 0.88, pinks.a));
          g.fillStyle = G;
          g.strokeStyle = tone(light ? 0.56 : 0.6, pinks.d);
          g.lineWidth = 0.7;
          g.beginPath();
          g.moveTo(-wide * 0.6, -R * 0.6);
          g.bezierCurveTo(-wide * 1.24, -R * 0.95, -wide, -reach, -wide * 0.22, -reach);
          g.lineTo(0, -reach + 2.6);
          g.lineTo(wide * 0.22, -reach);
          g.bezierCurveTo(wide, -reach, wide * 1.24, -R * 0.95, wide * 0.6, -R * 0.6);
          g.fill();
          g.stroke();
          line(g, tone(light ? 0.44 : 0.5, pinks.d), 0.5, `M0 ${-R - 1.6} V${-reach + 5} M${-wide * 0.3} ${-R - 1.4} L${-wide * 0.42} ${-reach + 5} M${wide * 0.3} ${-R - 1.4} L${wide * 0.42} ${-reach + 5}`);
        });
      g.restore();
    };
    return {
      area: { x: -20, y: -20, w: box.w + 40, h: box.h + 40 },
      still: (g) => at(g, R, R, 0, 1, () => open(g, 0.4)),
      arrives: { lasts: 1.6, plays: fresh, draw: (g, p) => at(g, R, R, 0, 1, () => open(g, 0.4 + 0.6 * smooth(p * 1.3))) },
    };
  };

  // ── The admin ──
  type Put = (share: number, draw: () => void, size?: number) => void;
  const inGarden = (part: Part, stand: (g: Pen, put: Put, place: (share: number) => { x: number; y: number }) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at: along, top, ground } = shelf;
    const place = (share: number) => ({ x: along(share), y: top(along(share)) + 2 });
    return {
      area,
      still: (g) => {
        farTrees(g, along(0.04), along(0.96) - along(0.04), place(0.5).y + 3, 34, 7);
        ground(g, moss, light ? 0.95 : 0.9);
        stand(g, (share, draw, size = 1) => at(g, place(share).x, place(share).y, 0, size, draw), place);
        fallenPetals(g, along(0.2), along(0.8), place(0.5).y, 4, 22, 6);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    inGarden(part, (g, put, place) => {
      put(0.36, () => cherryTree(g, 4), 1.1);
      put(0.465, () => teaBench(g));
      if (!light) haze(g, place(0.56).x, place(0.56).y, 30, 4, 0, `rgb(${lamp})`, 0.3);
      put(0.56, () => stoneLantern(g), 1.06);
      put(0.595, () => rock(g, 0, 0, 0.7));
      fence(g, place(0.6).x, place(0.7).x, place(0.65).y);
      bird(g, place(0.56).x - 1, place(0.56).y - 49.6, 0.74, -1, olive, 0, true);
    });
  const besideCalendar = (part: Part) =>
    inGarden(part, (g, put, place) => {
      if (!light) haze(g, place(0.41).x, place(0.41).y, 30, 4, 0, `rgb(${lamp})`, 0.3);
      put(0.41, () => stoneLantern(g), 1.06);
      brook(g, place(0.535).x, place(0.535).y, 40);
      at(g, place(0.535).x, place(0.535).y - 3.6, 0, 1.04, () => bridge(g));
      put(0.665, () => cherryTree(g, 11, -1));
    });

  return { timerBranch, thinking, welcome, petalPanel, gardenSearch, gardenFacts, petalKey, partsTwig, medalFlower, besideLibrary, besideCalendar };
}
