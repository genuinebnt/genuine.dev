import { ownOf } from "../../themeOptions";
import { kit } from "../kit";
import { haze, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

export function tinyInks(look: Look) {
  const { light } = look;
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  const board = {
    green: { board: pick([116, 164, 136], [62, 116, 98]), near: pick([92, 154, 118], [62, 116, 98]), across: pick([170, 208, 184], [36, 66, 62]), mask: pick([88, 138, 112], [92, 156, 130]), trace: pick([148, 194, 162], [84, 146, 122]) },
    blue: { board: pick([116, 150, 190], [56, 88, 142]), near: pick([92, 134, 186], [56, 88, 142]), across: pick([170, 192, 220], [34, 48, 78]), mask: pick([80, 114, 162], [92, 130, 186]), trace: pick([150, 178, 214], [88, 124, 182]) },
    black: { board: pick([112, 118, 126], [52, 56, 66]), near: pick([92, 98, 108], [52, 56, 66]), across: pick([180, 184, 190], [30, 33, 41]), mask: pick([84, 90, 100], [112, 118, 130]), trace: pick([148, 154, 164], [98, 104, 118]) },
  }[ownOf("tiny", look).board];
  return {
    /** What the board is made of: its green, or another colour of board. */
    ...board,
    line: pick([62, 74, 84], [186, 200, 214]),
    sky: pick([168, 198, 214], [58, 76, 116]),
    air: pick([226, 232, 222], [70, 92, 120]),
    leaf: pick([88, 138, 112], [92, 156, 130]),
    copper: pick([204, 146, 100], [198, 140, 100]),
    gold: pick([222, 184, 108], [220, 180, 112]),
    tin: pick([186, 194, 202], [150, 162, 180]),
    slate: pick([84, 94, 108], [78, 92, 116]),
    blue: pick([104, 142, 176], [86, 122, 164]),
    plum: pick([150, 120, 146], [132, 106, 142]),
    dimm: pick([82, 138, 146], [58, 112, 126]),
    cream: pick([250, 244, 228], [220, 214, 204]),
    red: pick([206, 100, 86], [222, 116, 100]),
    orange: pick([232, 152, 84], [236, 160, 96]),
    yellow: pick([236, 200, 110], [240, 206, 126]),
    denim: pick([84, 112, 150], [104, 132, 176]),
    dust: pick([168, 164, 160], [150, 150, 156]),
    lamp: [255, 220, 156],
    silk: pick([255, 255, 255], [214, 224, 226]),
  } satisfies Record<string, Rgb>;
}

/** The pens of a town inside a computer, the parts that are its furniture, and the people, who are 20 tall at size 1. */
export function tinyThings(look: Look) {
  const { light, tone, isLit } = look;
  const ink = tinyInks(look);
  const pens = kit(look, ink.line);
  const { wash, form, draw, disc, plate, at, fall, label } = pens;
  const dark = light ? "#465160" : "#10151f";
  const white = light ? "#fdfdfb" : tone(0.76, ink.cream);
  const skin = light ? "#e8bd98" : "#c39a80";
  /** Strength of a colour at a depth: 1 is right in front, 0.25 is as far as one can see. */
  const far = (colour: Rgb, k: number, own = 0.8) => tone((light ? own : own * 0.72) * k, colour);
  const edge = (k: number) => far(ink.line, k, 0.86);
  /** A window at a depth. `on` is whether somebody is in tonight; `place` gives it its own moment to light up. */
  const pane = (k: number, on = true, place = 0) => {
    if (on && isLit(place)) return light ? tone(0.36 + 0.6 * k, [255, 200, 96]) : tone(0.3 + 0.62 * k, ink.lamp);
    return light ? tone(0.2 + 0.12 * k, ink.sky) : tone(0.16 * k, ink.sky);
  };

  /** Outlined shapes for things that are further off: the outline pales with the rest. */
  const block = (g: Pen, x: number, y: number, w: number, h: number, r: number, colour: string | CanvasGradient, k: number, width = 0.5) => {
    plate(g, x, y, w, h, r, colour, 0);
    g.strokeStyle = edge(k);
    g.lineWidth = width;
    g.stroke();
  };
  const cut = (g: Pen, d: string, colour: string | CanvasGradient, k: number, width = 0.5) => {
    form(g, d, colour, 0);
    draw(g, d, width, edge(k));
  };

  /** An LED on its two legs: a street lamp. A person beside it is 20 tall. `on` is how bright it is where it can be brighter. */
  const ledLamp = (g: Pen, x: number, y: number, s: number, k = 1, on = 0) =>
    at(g, x, y, s, () => {
      const isOn = isLit(x);
      if (isOn && light) (haze(g, 0, -58, 44, 40, 0, tone(1, EVENING_LAMP), 0.6 * k), haze(g, 0, 0, 40, 6, 0, tone(1, EVENING_LAMP), 0.3 * k));
      else if (isOn) (haze(g, 0, -58, 54, 50, 0, tone(1, ink.lamp), (0.26 + 0.2 * on) * k), haze(g, 0, 0, 52, 8, 0, tone(0.7, ink.lamp), 0.28 * k));
      else if (on) haze(g, 0, -58, 22, 20, 0, tone(1, ink.yellow), 0.6 * on);
      for (const dx of [-3, 3]) {
        block(g, dx - 0.8, -48, 1.6, 48, 0, far(ink.tin, k, 0.95), k, 0.4);
        cut(g, `M${dx - 2.8} 0.4C${dx - 1.4}-.6 ${dx - 1}-2 ${dx - 0.9}-3.6L${dx + 0.9}-3.6C${dx + 1}-2 ${dx + 1.4}-.6 ${dx + 2.8} .4Z`, far(ink.tin, k, 0.7), k, 0.4);
      }
      block(g, -3, -30, 6, 1.6, 0.3, far(ink.tin, k, 0.95), k, 0.35);
      cut(g, "M-6.4-51L-6.4-61C-6.4-70 6.4-70 6.4-61L6.4-51Z", light ? tone((isOn ? 0.95 : 0.24 + 0.5 * on) * k, ink.yellow) : tone(isOn ? 0.3 + 0.62 * k : 0.3 * k, [255, 234, 190]), k, 0.6);
      // The cup with the chip in it, and the leg that reaches over to it.
      cut(g, "M-4-51L-3.2-56L-4.4-58.4L1-58.4L-.4-56L-.2-51Z", far(ink.tin, k, light ? 0.8 : 0.5), k, 0.35);
      draw(g, "M3-51L3-57.6L1.6-59.4", 0.8, far(ink.line, k, 0.55));
      draw(g, "M-4.4-62C-3.8-65.4-2-66-.6-66.2", 0.9, light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.7)");
      block(g, -7.6, -51.4, 15.2, 2.8, 0.8, light ? tone((isOn ? 0.8 : 0.32) * k, ink.yellow) : tone((isOn ? 0.7 : 0.26) * k, ink.lamp), k, 0.5);
    });

  /** A chip resistor: a bench with a metal foot at each end. */
  const bench = (g: Pen, x: number, y: number, w: number, code: string) => {
    plate(g, x, y - 7, w, 7, 0.4, wash(ink.slate, 0.86), 0.5);
    form(g, `M${x} ${y - 7}L${x + 1.6} ${y - 10}L${x + w - 1.6} ${y - 10}L${x + w} ${y - 7}Z`, wash(ink.slate, 0.62), 0.45);
    for (const u of [x, x + w - 5]) {
      plate(g, u, y - 7, 5, 7, 0.4, wash(ink.tin, 0.95), 0.45);
      form(g, u === x ? `M${u} ${y - 7}l1.6-3l4.6 0l-1.2 3Z` : `M${u} ${y - 7}l-1.2-3l4.6 0l1.6 3Z`, wash(ink.tin, 0.6), 0.4);
    }
    label(g, code, x + w / 2, y - 3.5, 4.4, white);
  };

  /** A face, a neck and hair, looking right. */
  const head = (g: Pen, x: number, y: number, hair: string) => {
    plate(g, x - 1.1, y + 1, 1.9, 2.4, 0.4, skin, 0.35);
    disc(g, x, y, 2.05, skin, 0.4, 2.2);
    form(g, `M${x - 2.1} ${y + 0.8}C${x - 2.9} ${y - 2.6} ${x - 0.4} ${y - 3.2} ${x + 1.4} ${y - 2}C${x + 0.4} ${y - 1.4} ${x - 0.6} ${y - 1} ${x - 0.9} ${y + 0.9}Z`, hair, 0.3);
  };

  /** The garbage collector: overalls, cap, a wide broom. 20 tall. */
  const sweeper = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      form(g, "M-2.9-9L-.4-9L-1.4-4.6L-3.4-1.2L-5.4-1.8L-3.5-5Z", wash(ink.denim, 0.9), 0.4);
      form(g, "M-1-9L2.6-9L3.2-5L3-1.2L.9-1.2L.8-4.8Z", wash(ink.denim, 0.76), 0.4);
      form(g, "M-5.6-2L-3.4-1.2L-2.8 0L-5.4 0Z", dark, 0.3);
      form(g, "M.8-1.4L3.1-1.4L4.9-.5L4.9 0L.8 0Z", dark, 0.3);
      // The arm behind, the broom, then the coat.
      draw(g, "M1.6-13.4L4.6-11.6L7-12", 2, wash(ink.orange, 0.95));
      draw(g, "M4.4-15.6L12.4-2.4", 1.5, pens.line);
      draw(g, "M4.4-15.6L12.4-2.4", 0.9, wash(ink.gold, 0.95));
      form(g, "M10.2-2.9L14.6-2.9L16.2 0L9.6 0Z", wash(ink.gold, 0.7), 0.4);
      draw(g, "M11.4-2.6L10.9-.2M12.6-2.6L12.6-.2M13.7-2.6L14.4-.2", 0.35);
      plate(g, 10, -3.8, 4.8, 1.2, 0.4, wash(ink.red, 0.85), 0.35);
      form(g, "M-3.2-8.4C-3.6-11.6-2.4-14.8-.4-15.3L1.8-15C3.2-13.6 3-10.8 2.9-8.4Z", wash(ink.orange, 0.8), 0.45);
      draw(g, "M-3.2-10.4L2.9-10.4", 1.2, light ? "#fffbe6" : "#fff6d2");
      head(g, 1.6, -17.4, light ? "#6a5548" : "#8a7466");
      form(g, "M-.8-18.4C-.8-20.8 3.4-21.2 3.7-18.9L5.8-18.3L5.6-17.8L-.7-17.9Z", wash(ink.denim, 0.95), 0.4);
      draw(g, "M.2-13.6L2.6-10.2L6.6-9.2", 2.8, pens.line);
      draw(g, "M.2-13.6L2.6-10.2L6.4-9.2", 2, wash(ink.orange, 0.9));
      disc(g, 7.2, -9.7, 0.95, skin, 0.3);
      disc(g, 7.2, -12, 0.85, skin, 0.3);
    });
  /** The cart: a drum in a frame between two spoked wheels, with a spare broom. */
  const cart = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      draw(g, "M12-13.4L18-15.4", 2, pens.line);
      draw(g, "M12-13.4L18-15.4", 1.2, wash(ink.tin, 0.95));
      draw(g, "M-8-8L-11.6-23", 0.9, wash(ink.gold, 1));
      form(g, "M-13.6-23.4L-10-24.2L-10.6-28L-14.6-27Z", wash(ink.gold, 0.7), 0.35);
      form(g, "M-9.4-18L11-18L9.6-3.4L-8-3.4Z", fall(g, -18, -3, wash(ink.leaf, 0.7), wash(ink.leaf, 0.86)), 0.55);
      // What was swept up already: fluff.
      for (const [dx, dy, r] of [[-5.4, -19, 2.8], [-0.6, -20.4, 3.6], [4.6, -19.4, 3.2], [8, -18.6, 2.2]]) disc(g, dx, dy, r, wash(ink.dust, 0.5), 0.35, r * 0.8);
      draw(g, "M-3-22q2-2 3.4 0t3.4-.4M2.4-20q2.4-1 3.4.8M-6.6-19.4q1.4-1.4 2.8 0", 0.35);
      plate(g, -10.4, -18.4, 22.4, 2, 0.8, wash(ink.leaf, 0.95), 0.45);
      label(g, "GC", 1.6, -13.1, 5.8, white, "700 {} ui-monospace, monospace");
      draw(g, "M12-14L12.6-.4", 1.2, wash(ink.tin, 0.95));
      disc(g, -1, -4.8, 4.8, "rgba(0,0,0,0)", 1.5);
      disc(g, -1, -4.8, 4.8, "rgba(0,0,0,0)", 0.6);
      for (let i = 0; i < 4; i++) at(g, -1, -4.8, 1, () => draw(g, "M0-4.4L0 4.4", 0.4), (i / 4) * Math.PI);
      disc(g, -1, -4.8, 1.1, wash(ink.tin, 0.95), 0.35);
    });

  /** One of those who live here, 7 high, for where another card is right above. `arm` is where one hand is, from the shoulder. */
  const little = (g: Pen, x: number, y: number, coat: Rgb, arm: readonly [number, number] = [1.6, 2]) =>
    at(g, x, y, 1, () => {
      draw(g, "M-.7-2.4L-1 0M.7-2.4L1 0", 1.1, light ? dark : tone(0.6, ink.tin));
      form(g, "M-1.7-2C-1.8-4.4-1-5 0-5C1-5 1.8-4.4 1.7-2Z", wash(coat, 1), 0.35);
      draw(g, `M.6-4.2l${arm[0]} ${arm[1]}`, 1, wash(coat, 1));
      disc(g, 0, -6, 1.25, skin, 0.35);
      form(g, "M-1.3-6C-1.4-8 1.4-8 1.3-6.2Z", light ? "#4c4450" : "#a08a7a", 0);
    });

  /** Somebody who sits, seen from the front, with an open paper. */
  const waiting = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      for (const dx of [-1.7, 1.7]) (draw(g, `M${dx} -9L${dx * 1.1} -.8`, 2.4, pens.line), draw(g, `M${dx} -9L${dx * 1.1} -.8`, 1.7, wash(ink.plum, 0.9)), plate(g, dx * 1.1 - 1.2, -1.3, 2.4, 1.3, 0.5, dark, 0));
      form(g, "M-3.4-9C-3.8-13-3-15.2 0-15.4C3-15.2 3.8-13 3.4-9Z", wash(ink.blue, 0.86), 0.45);
      disc(g, 0, -17.3, 2, skin, 0.4, 2.2);
      form(g, "M-2.2-16.8C-2.8-20.4 2.8-20.4 2.2-16.8C1.4-18.4-1.2-18.4-2.2-16.8Z", light ? "#4c4450" : "#7a7088", 0.3);
      form(g, "M-4.6-14.4L0-13.6L4.6-14.4L4.6-9.4L0-8.6L-4.6-9.4Z", white, 0.45);
      draw(g, "M0-13.6L0-8.6M-3.8-12.8l3 .5M-3.8-11.6l3 .5M.9-12.2l3-.5M.9-11l3-.5", 0.35);
    });

  /** Somebody on the way home with a bag, seen from behind. */
  const walker = (g: Pen, x: number, y: number, s: number, coat: Rgb, k: number) =>
    at(g, x, y, s, () => {
      haze(g, 0, 0, 8, 1.6, 0, tone(light ? 0.86 : 0.02, ink.mask), 0.5);
      cut(g, "M-3-9L0-9L-.6-.6L-3-.6Z", far(ink.slate, k, 0.95), k, 0.6);
      cut(g, "M0-9L3-9L2.8-2.6L.8-2.6Z", far(ink.slate, k, 0.8), k, 0.6);
      cut(g, "M-3.4-7.6C-4-12-3.2-15.2 0-15.4C3.2-15.2 4-12 3.4-7.6Z", far(coat, k, 0.9), k, 0.7);
      draw(g, "M3-13.6L4.8-8.6", 2, far(coat, k, 1));
      cut(g, "M3.4-8L7-8L7.6-2.8L2.8-2.8Z", far(ink.cream, k, 1), k, 0.6);
      disc(g, 0, -17.6, 2.5, light ? "#7c6656" : "#6f6058", 0.5, 2.7);
    });
  /** The 64 from the side, on its way to the right. 60 long, 30 high: a person beside it is 15. `beams` is for where there is room ahead of it for what its lamps light. */
  const bus = (g: Pen, x: number, y: number, s: number, k = 1, beams = true) =>
    at(g, x, y, s, () => {
      if (!light && beams) haze(g, 34, -5, 26, 7, 0, tone(0.8, ink.lamp), 0.34 * k);
      cut(g, "M-29-4L-29-25C-29-28-27-30-24-30L24-30C28-30 29-27 29.6-22L30-4Z", far(ink.red, k, 0.8), k, 0.7);
      plate(g, -26, -25, 47, 9, 1, pane(k), 0);
      for (let u = -16.6; u < 20; u += 9.4) draw(g, `M${u.toFixed(1)}-25l0 9`, 0.9, far(ink.red, k, 0.9));
      cut(g, "M23.4-25L27.4-25L28.6-16L23.4-16Z", pane(k), k, 0.4);
      plate(g, -29, -12.4, 58.8, 1.6, 0, far(ink.cream, k, 0.95), 0);
      label(g, "64", 0, -8, 5.4, far(ink.cream, k, 1), "700 {} ui-monospace, monospace");
      for (const u of [-17, 17]) (disc(g, u, -3.6, 4, dark, 0.4), disc(g, u, -3.6, 1.7, far(ink.tin, k, 0.9), 0.3));
      disc(g, 29.2, -8, 1.1, far(ink.yellow, k, 1), 0.3);
    });
  /** Dust, swept into a small heap that somebody will have to sweep again. */
  const fluff = (g: Pen, x: number, y: number, s: number) => {
    for (const [dx, dy, r] of [[0, -1.4, 2.2], [3.6, -1, 1.7], [6, -1.4, 1.2], [-2.6, -0.4, 1.4]]) disc(g, x + dx * s, y + dy * s, r * s, wash(ink.dust, 0.56), 0.3, r * s * 0.7);
  };
  /** Where a track goes through the board: a ring of tin round a hole. */
  const via = (g: Pen, x: number, y: number, r: number) => (disc(g, x, y, r, wash(ink.tin, 0.7), 0.4), disc(g, x, y, r * 0.42, dark, 0));
  /** Bare copper along points, turning as tracks do. */
  const track = (g: Pen, d: string, width = 2) => {
    draw(g, d, width + 0.9, tone(light ? 0.9 : 0.24, light ? [176, 116, 76] : ink.copper));
    draw(g, d, width, wash(ink.copper, 0.72));
  };

  const silk = (alpha: number) => `rgba(${ink.silk},${light ? alpha : alpha * 0.5})`;

  return { ink, pens, dark, white, skin, far, edge, pane, block, cut, silk, ledLamp, bus, fluff, via, track, bench, head, sweeper, cart, little, waiting, walker };
}
export type TinyThings = ReturnType<typeof tinyThings>;
