import { around, type Drawing, type Part } from "../costume";
import { TAU, glow, haze, smooth, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { onFacts } from "../onTools";
import { onStrip, passed, places, traveller, type AlongStrip } from "../strip";
import { courtyard } from "./courtyard";
import { dragons } from "./dragon";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
import { palace } from "./palace";
import { pieces } from "./pieces";
import { plum } from "./plum";

const SMALL_RING = 40;
/** A box narrower than this has no room for the dragon on it. */
const ROOMY = 420;
/** How long the dragon on the progress line is. */
const DRAGON = 66;
const timeSpent = (ring: HTMLElement) => (ring.hasAttribute("data-rest") ? 1 : (Number(ring.style.getPropertyValue("--p")) || 0) / 100);

/** Chinese New Year on the site's own tools: the timer, the assistant, the clock, ⌘K and the progress line. */
export function tools(look: Look) {
  const { light, tone } = look;
  const { lamp, stone, gold } = lunarInks(look);
  const { shape } = lanterns(look);
  const { dragon, pearl } = dragons(look);
  const { flower, bud, petal } = plum(look);
  const { knot, tassel, cord, gilt, silk, fold } = pieces(look);
  const { kumquat, standing, teaTable } = courtyard(look, false);
  const { longWall } = palace(look);

  /** A red cord winds round the timer with the time that has gone by, and is tied in a knot at the end. */
  const timerCord = ({ box, element }: Part): Drawing => ({
    area: around(box, 18),
    replaces: true,
    follows: {
      element,
      read: timeSpent,
      draw: (g, p) =>
        at(g, box.w / 2, box.h / 2, 0, 1, () => {
          const small = box.w < SMALL_RING;
          const R = box.w / 2 - (small ? 1.5 : 0.5);
          g.strokeStyle = tone(light ? 0.4 : 0.34, gold);
          g.lineWidth = small ? 0.9 : 1.4;
          g.beginPath();
          g.arc(0, 0, R, 0, TAU);
          g.stroke();
          if (p > 0) cord(g, (u) => [Math.sin(u * p * TAU) * R, -Math.cos(u * p * TAU) * R], R * TAU * p, small ? 1.9 : 3.4);
          if (!small)
            for (const share of [0.12, 0.38, 0.62, 0.88].filter((each) => p > each)) {
              const open = smooth((p - share) * 40);
              const [x, y] = [Math.sin(share * TAU) * R, -Math.cos(share * TAU) * R];
              flower(g, x, y, 5.4 * open, share * 9);
              bud(g, x + Math.cos(share * TAU) * 6.4, y + Math.sin(share * TAU) * 6.4, 1.8 * open);
            }
          if (p >= 1) at(g, 0, R + (small ? 1 : 2), 0, small ? 0.5 : 1.15, () => (knot(g, 0, 0, 1), tassel(g, 0, 7, 9)));
        }),
    },
  });

  const welcome = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 130, y: -14, w: 260, h: box.h + 26 },
    still: (g) =>
      at(g, box.w / 2, box.h + 6, 0, 1, () => {
        const G = g.createLinearGradient(-120, 0, 120, 0);
        for (const [share, alpha] of [[0, 0], [0.2, light ? 0.34 : 0.3], [0.8, light ? 0.34 : 0.3], [1, 0]]) G.addColorStop(share, `rgba(${stone},${alpha})`);
        g.fillStyle = G;
        g.fillRect(-120, 0, 240, 2.6);
        if (!light) haze(g, 0, 1, 80, 7, 0, `rgb(${lamp})`, 0.3);
        at(g, -74, 0.6, 0, 0.92, () => kumquat(g, 4));
        at(g, 74, 0.6, 0, 0.92, () => kumquat(g, 6));
        for (const m of [-1, 1]) at(g, m * 48, 0.6, 0, 0.9, () => (g.scale(-m, 1), standing(g)));
      }),
  });
  /** In place of the assistant's star while it works: a lantern that brightens and dims. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 15, y: box.h / 2 - 17, w: 30, h: 36 },
    replaces: true,
    isSign: true,
    move: (g, t) => {
      const lit = 0.55 + 0.45 * Math.cos((t / 2.4) * TAU);
      at(g, box.w / 2, box.h / 2 - 2, Math.sin((t / 6) * TAU) * 0.06, 0.92, () => {
        if (!light) glow(g, 0, 0, 17, lamp, 0.42 * lit);
        g.globalAlpha = light ? 0.55 + 0.45 * lit : 1;
        shape(g, lit, 0);
        g.globalAlpha = 1;
      });
    },
  });
  /** A small lantern before the date, on the day itself. */
  const theDate = ({ box }: Part): Drawing => ({
    area: { x: -27, y: box.h - 36, w: 27, h: 38 },
    still: (g) =>
      at(g, -13, box.h - 21, 0, 0.86, () => {
        if (!light) glow(g, 0, 0, 15, lamp, 0.34);
        line(g, silk, 0.8, "M0 -9 V-14");
        shape(g, 1, 0);
      }),
  });
  /** The top edge of what opens over a page: one gilt line that ends in a fret at both corners. */
  const panel = ({ box }: Part): Drawing => ({
    area: { x: -2, y: -4, w: box.w + 4, h: 40 },
    still: (g) => {
      const rgb = gilt.slice(4, -1);
      const G = g.createLinearGradient(0, 0, box.w, 0);
      for (const [share, a] of [[0, 0.95], [0.24, 0.25], [0.5, 0.08], [0.76, 0.25], [1, 0.95]]) G.addColorStop(share, `rgba(${rgb},${a})`);
      g.strokeStyle = G;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0.6, 32);
      g.lineTo(0.6, box.r);
      g.arcTo(0.6, 0.6, box.r, 0.6, Math.max(1, box.r - 0.6));
      g.lineTo(box.w - box.r, 0.6);
      g.arcTo(box.w - 0.6, 0.6, box.w - 0.6, box.r, Math.max(1, box.r - 0.6));
      g.lineTo(box.w - 0.6, 32);
      g.stroke();
      petal(g, box.w * 0.82, -1, 0.2, 5, 0.6);
      petal(g, box.w * 0.86, -1.2, -0.3, 4.4, 0.5);
      petal(g, box.w * 0.18, -1, 0.1, 4.6, 0.55);
    },
  });

  /** ⌘K has the same edge, and a dragon over its right end, on its way to the words. */
  const search = (part: Part): Drawing => {
    const { box } = part;
    const edge = panel(part);
    return {
      area: { x: -2, y: -64, w: box.w + 4, h: 100 },
      still: (g, ...rest) => {
        edge.still?.(g, ...rest);
        if (box.w < ROOMY) return;
        at(g, box.w - 206, -25, 0, 1, () => {
          g.scale(-1, 1);
          pearl(g, 27, 1, 0.6, 1);
          dragon(g, (along) => [-along * 0.94, Math.sin(along * 0.082 + 1) * 8 * Math.min(1, along / 26)], 168, 4.4, 1);
        });
      },
    };
  };
  /** The palace wall runs along the foot of the facts over ⌘K's rows, with what stands by a door at New Year before it. */
  const lead = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        longWall(g, x, x + w, floor - 3, 13);
        g.fillStyle = tone(light ? 0.3 : 0.24, stone);
        g.fillRect(x, floor - 3, w, 3);
      },
      stands: [(g) => at(g, 0, 0, 0, 1.1, () => kumquat(g, 4)), (g) => standing(g), (g) => teaTable(g)],
    });
  const key = ({ box, index }: Part): Drawing => ({
    area: around(box, 5),
    still: (g) => {
      petal(g, box.w * 0.7, -0.6, 0.2 + index * 0.3, 4.4, 0.6);
      if (index % 2) petal(g, box.w * 0.26, -0.6, -0.3, 3.8, 0.5);
    },
  });

  /** A small dragon flies along a red cord with knots in it; the lantern at the end lights when the page is read. */
  const along: AlongStrip = (g, w, p) => {
    const tip = w * p;
    cord(g, (u) => [u * tip, -0.4], tip, 1.5);
    places(9, w, 74, (x, q, i) => {
      const grown = passed(x, tip - 20, 40);
      if (!grown) return;
      if (i % 3 === 1) return knot(g, x, -3.4, 0.5 * grown);
      flower(g, x, -2.8, (2.9 + q() * 0.7) * grown, q() * 6, 0.86);
      bud(g, x + 4.6, -1.6, 1 * grown);
    });
    // It wriggles as the page is scrolled, and is drawn out from the cord's start.
    const wriggle = tip * 0.05;
    const long = Math.min(DRAGON, tip * 0.7);
    if (long > 14) at(g, traveller(w, p, 24) + 5, -5.2, 0, 1, () => dragon(g, (along) => [-along, Math.sin(along * 0.2 - wriggle) * 2 * Math.min(1, along / 12)], long, 1.9, wriggle));
    const lit = smooth((p - 0.985) / 0.015);
    const [x, y] = [w - 11, 0];
    line(g, fold, 0.9, `M${x - 5} ${y} V-13 h5`);
    at(g, x, -7.4, 0, 0.42, () => {
      if (!light && lit) glow(g, 0, 0, 32, lamp, 0.5 * lit);
      if (light) g.globalAlpha = 0.5 + 0.5 * lit;
      shape(g, lit, 0);
      g.globalAlpha = 1;
    });
    fill(g, gilt, `M${x - 6} -.4 h2 v.8 h-2 z`);
  };

  return { timerCord, welcome, thinking, theDate, panel, search, lead, key, strip: onStrip(along) };
}
