import { fadingEnds } from "../kit";
import { glow, smooth, type Pen, type Rand } from "../look";
import type { SitePage } from "../sitePage";
import type { smallCity } from "./small";
import type { Town } from "./town";

/** The line between two parts of a page is a way through this one of the city: a beam on pillars, the towers it passes, and what is on its way there. */
export function megaLine(town: Town, small: ReturnType<typeof smallCity>) {
  const { light, ink, pick, c, box, shine, people, homes, pens } = town;
  const { form, draw, disc, plate, at, lamp } = pens;
  const steel = c(ink.steel, 0.94, 0.56);
  /** Its foot is on the beam and its middle at 0; `half` is what it needs to each side. */
  type Passing = { half: number; draw: (g: Pen) => void };

  const train = (cars: number): Passing => ({ half: cars * 12, draw: (g) => small.train(g, -cars * 11.4, 0.2, 22, cars) });
  /** A part of a rocket on its way to the others, at one kilometre an hour. */
  const crawler: Passing = {
    half: 24,
    draw: (g) => {
      for (const x of [-20, 6]) {
        plate(g, x, -4.6, 14, 4.6, 2.3, c(ink.line, 0.86, 0.3), 0.5);
        for (const dx of [2.6, 7, 11.4]) disc(g, x + dx, -2.3, 1.1, steel, 0.25);
      }
      plate(g, -22, -7, 44, 2.8, 0.6, c(ink.sign, 0.92, 0.8), 0.5);
      for (const x of [-10, 9]) form(g, `M${x - 2.4}-7L${x - 1.6}-9.4L${x + 1.6}-9.4L${x + 2.4}-7Z`, steel, 0.35);
      plate(g, -15, -17, 29, 8.4, 0.8, c(ink.cloth, 0.97, 0.7), 0.55);
      for (const x of [-10.4, 8]) box(g, x, -16.8, 1.8, 8, c(ink.red, 0.9, 0.76));
      disc(g, -15, -12.8, 1.2, steel, 0.4, 4.2);
      form(g, "M15.6-7L15.6-12.6L20.4-12.6L21.4-9.8L21.4-7Z", c(ink.cloth, 0.9, 0.56), 0.45);
      box(g, 17.4, -11.6, 3, 2, light ? c(ink.line, 0.7) : "#ffdca0");
      lamp(g, 18, -13.6, 0.9, ink.sign, 1, 7);
    },
  };
  /** A long boat that somebody lives on, with a garden on its roof, in a canal that has glass over it. */
  const boat: Passing = {
    half: 34,
    draw: (g) => {
      for (let i = 0; i < 6; i++) box(g, -31 + i * 12.6, 0.2, 7, 0.8, shine([255, 255, 255], pick(0.8, 0.4)));
      form(g, "M-21-3.8L19-3.8L23.4-4.8C22.4-1.2 20.4.6 17.6.6L-18.6.6C-20.6-.4-21.4-2-21-3.8Z", c(ink.red, 0.82, 0.62), 0.5);
      plate(g, -16, -9.4, 27, 5.8, 1, c(ink.cyan, 0.72, 0.5), 0.5);
      if (!light) glow(g, -4, -6.6, 15, ink.lamp, 0.35);
      for (const x of [-13.4, -8, -2.6, 2.8]) box(g, x, -8, 3.4, 2.4, light ? c(ink.cloth, 0.95) : "#ffdca0");
      homes.plant(g, -11, -9.4, 5, () => 0.4);
      homes.plant(g, -4, -9.4, 4, () => 0.7);
      draw(g, "M5-9.4L5-12.6M4-12.6L6-12.6", 0.9, c(ink.line, 0.8, 0.5));
      people.somebody(g, -18.6, -3.6, 9, { coat: ink.sign, legs: ink.steel, hat: "cap" }, { near: 0.9 });
      // The glass over it: ribs, and one light that runs along them.
      const glass = shine(pick(ink.steel, ink.cyan), pick(0.7, 0.5));
      form(g, "M-34 0C-33-22 33-22 34 0Z", shine(ink.cyan, pick(0.1, 0.09)), 0);
      draw(g, "M-34 0C-33-22 33-22 34 0M-17 0L-17-13.4M0 0L0-16.4M17 0L17-13.4", 0.55, glass);
      draw(g, "M-26-9.4C-20-14-12-15.6-3-16", 0.8, shine([255, 255, 255], pick(0.95, 0.4)));
    },
  };
  /** Somebody on a scooter, with dinner for somebody else. */
  const courier: Passing = {
    half: 10,
    draw: (g) => {
      for (const x of [-5.6, 6.4]) disc(g, x, -1.5, 1.5, c(ink.line, 0.88, 0.4), 0.3);
      draw(g, "M-5.6-1.8L5-1.8L7.6-10.6L5.6-11.2", 1.1, c(ink.red, 0.9, 0.8));
      people.somebody(g, -0.6, -2.2, 13.4, { coat: ink.cyan, legs: ink.steel, hat: "helmet" }, { near: 0.95, far: 0.8, lean: 0.08 });
      plate(g, -7.6, -12.4, 5, 5.4, 0.7, c(ink.sign, 0.94, 0.86), 0.45);
      lamp(g, 8, -9, 0.8, ink.lamp, 1, 9);
    },
  };
  const onWay: Partial<Record<SitePage, Passing>> = { series: crawler, topic: boat, post: courier };

  return (g: Pen, w: number, q: Rand, index: number, page: SitePage) => {
    const faded = (x: number) => smooth((x / w) * 7) * smooth((1 - x / w) * 7);
    const { half, draw: passes } = onWay[page] ?? train(w > 420 ? 4 : 3);
    const x = Math.min(w * 0.74, w * (0.2 + ((index * 0.37 + 0.18) % 1) * 0.54)) + half;
    for (let u = w * 0.05; u < w * 0.95; ) {
      const wide = 5 + q() * 9;
      const h = (4 + q() ** 1.7 * 15) * faded(u + wide / 2);
      // Where something of this page comes along, the towers leave it the view.
      const isBehind = page in onWay && Math.abs(u + wide / 2 - x) < half + wide / 2 + 3;
      if (h > 3 && !isBehind) small.tower(g, u, wide, h, Math.floor(q() * 999), 0.44);
      u += wide + (q() < 0.4 ? 6 + q() * 22 : 1);
    }
    g.fillStyle = page === "topic" ? fadingEnds(g, w, light ? [72, 158, 176] : [40, 122, 142], 0.95) : fadingEnds(g, w, light ? [108, 124, 150] : [96, 118, 146], 0.95);
    g.fillRect(0, 0, w, 2.4);
    for (let u = 12 + q() * 20; u < w - 8; u += 38) g.fillRect(u, 2.4, 2, 4.6);
    g.fillStyle = fadingEnds(g, w, light ? [255, 255, 255] : [168, 196, 220], 0.7);
    g.fillRect(0, 0, w, 0.6);
    at(g, x, 0, 1, () => passes(g));
  };
}
