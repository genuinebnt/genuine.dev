import { around, type Drawing, type Part } from "../costume";
import { TAU, glow, haze, smooth, type Look } from "../look";
import { at, line } from "../pen";
import { onStrip, passed, places, traveller, type AlongStrip } from "../strip";
import { snakeBoat } from "./boat";
import { flowers } from "./flowers";
import { onamInks } from "./inks";
import { lamps } from "./lamp";
import { pieces } from "./pieces";
import { yard } from "./yard";

const SMALL_RING = 40;
const timeSpent = (ring: HTMLElement) => (ring.hasAttribute("data-rest") ? 1 : (Number(ring.style.getPropertyValue("--p")) || 0) / 100);

/** Onam on the site's own tools: the timer, the assistant, the clock, ⌘K and the progress line. */
export function tools(look: Look) {
  const { light, tone } = look;
  const { lamp, earth, water, gold } = onamInks(look);
  const { petal, marigold, carpet } = flowers(look);
  const { flame, standing, bright, mid, deep } = lamps(look);
  const { boat } = snakeBoat(look);
  const { garland, thread } = pieces(look);
  const { heaped } = yard(look, false);

  /** A garland grows round the timer with the time that has gone by, and is closed with marigolds. */
  const timerGarland = ({ box, element }: Part): Drawing => ({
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
          if (p > 0) garland(g, (u) => [Math.sin(u * p * TAU) * R, -Math.cos(u * p * TAU) * R], R * TAU * p, small ? 2.8 : 6.4, small ? 0 : 12);
          if (p >= 1) for (const [a, size] of [[Math.PI / 2, 1], [1.2, 0.8], [1.94, 0.8]]) marigold(g, Math.cos(a) * R, Math.sin(a) * R, (small ? 2.6 : 6) * size, size === 1 ? "orange" : "yellow");
        }),
    },
  });
  const welcome = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 130, y: -44, w: 260, h: box.h + 64 },
    still: (g) =>
      at(g, box.w / 2, box.h + 6, 0, 1, () => {
        const G = g.createLinearGradient(-120, 0, 120, 0);
        for (const [share, alpha] of [[0, 0], [0.2, light ? 0.4 : 0.3], [0.8, light ? 0.4 : 0.3], [1, 0]]) G.addColorStop(share, `rgba(${earth},${alpha})`);
        g.fillStyle = G;
        g.fillRect(-120, 0, 240, 2.6);
        if (!light) haze(g, 0, 1, 80, 7, 0, `rgb(${lamp})`, 0.3);
        carpet(g, 0, 3, 34, 10, { squash: 0.17, size: 1.9 });
        for (const m of [-1, 1]) at(g, m * 48, 1.6, 0, 0.92, () => standing(g));
        at(g, -80, 1.6, 0, 0.94, () => heaped(g, 3));
        at(g, 80, 1.6, 0, 0.94, () => heaped(g, 4));
      }),
  });
  /** In place of the assistant's star while it works: a clay lamp whose flame rises and falls. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 16, y: box.h / 2 - 17, w: 32, h: 32 },
    replaces: true,
    isSign: true,
    move: (g, t) => {
      const lit = 0.5 + 0.5 * Math.cos((t / 2.4) * TAU);
      at(g, box.w / 2, box.h / 2 + 3, 0, 1, () => {
        if (!light) glow(g, 0, -5, 16, lamp, 0.2 + 0.26 * lit);
        flame(g, 0, 0, 8.4 + lit * 3.4, Math.sin((t / 3) * TAU) * 0.07);
        dish(g);
      });
    },
  });
  const dish = (g: CanvasRenderingContext2D) => {
    const G = g.createLinearGradient(-8, 0, 8, 0);
    for (const [share, ink] of [[0, deep], [0.35, bright], [0.65, mid], [1, deep]] as const) G.addColorStop(share, ink);
    g.fillStyle = G;
    g.fill(new Path2D("M-8 -.4 H8 C7 3.4 3.6 4.4 2 4.8 L3.4 6.8 H-3.4 L-2 4.8 C-3.6 4.4 -7 3.4 -8 -.4 Z"));
  };
  const theDate = ({ box }: Part): Drawing => ({
    area: { x: -27, y: box.h - 34, w: 27, h: 36 },
    still: (g) =>
      at(g, -13, box.h - 12, 0, 0.9, () => {
        if (!light) glow(g, 0, -6, 15, lamp, 0.34);
        flame(g, 0, 0, 9.4);
        dish(g);
      }),
  });
  /** The top of what opens over a page is edged as festival cloth is. */
  const panel = ({ box }: Part): Drawing => ({
    area: { x: -2, y: -5, w: box.w + 4, h: 36 },
    still: (g) => {
      const rgb = thread.slice(4, -1);
      for (const [inset, width, k] of [[0.8, 1.8, 1], [4, 0.6, 0.7]]) {
        const G = g.createLinearGradient(0, 0, box.w, 0);
        for (const [share, a] of [[0, 0.95], [0.26, 0.4], [0.5, 0.16], [0.74, 0.4], [1, 0.95]]) G.addColorStop(share, `rgba(${rgb},${a * k})`);
        g.strokeStyle = G;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(inset, 30 - inset * 2);
        g.lineTo(inset, box.r);
        g.arcTo(inset, inset, box.r, inset, Math.max(1, box.r - inset));
        g.lineTo(box.w - box.r, inset);
        g.arcTo(box.w - inset, inset, box.w - inset, box.r, Math.max(1, box.r - inset));
        g.lineTo(box.w - inset, 30 - inset * 2);
        g.stroke();
      }
      petal(g, box.w * 0.82, -1, 0.2, 5, 0.6, "yellow");
      petal(g, box.w * 0.85, -1.2, -0.3, 4.4, 0.5, "red");
      petal(g, box.w * 0.18, -1, 0.1, 4.6, 0.55, "orange");
    },
  });

  /** The snake boat goes down the line with the reader, flowers float where it has been, and a lamp is lit at the end. */
  const along: AlongStrip = (g, w, p) => {
    const tip = w * p;
    g.strokeStyle = tone(light ? 0.8 : 0.6, water);
    g.lineWidth = 1.2;
    g.beginPath();
    for (let x = 0; x <= tip; x += 3) g.lineTo(x, -0.6 + Math.sin(x * 0.22) * 0.5);
    g.stroke();
    const kinds = ["orange", "yellow"] as const;
    places(9, w, 66, (x, q, i) => {
      const grown = passed(x, tip - 30, 40);
      if (!grown) return;
      if (i % 2) marigold(g, x, -2.4, (2.5 + q() * 0.5) * grown, kinds[i % 4 === 1 ? 0 : 1], 0.6);
      else for (const [k, ink] of (["red", "white", "yellow"] as const).entries()) petal(g, x + k * 4.4, -1.7, q() - 0.5, 4 * grown, 0.5, ink);
    });
    at(g, traveller(w, p, 40), -1.5, 0, 0.23, () => (g.scale(-1, 1), g.translate(98, 0), boat(g, p * 34)));
    const lit = smooth((p - 0.985) / 0.015);
    at(g, w - 9, 0.4, 0, 0.27, () => {
      if (!light && lit) glow(g, 0, -34, 50, lamp, 0.5 * lit);
      g.globalAlpha = 0.6 + 0.4 * lit;
      standing(g, 0, lit > 0.5);
      g.globalAlpha = 1;
    });
    line(g, tone(0.4, earth), 0.6, `M${w - 13} .4 h8`);
  };
  return { timerGarland, welcome, thinking, theDate, panel, strip: onStrip(along) };
}
