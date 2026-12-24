import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import type { TinyThings } from "./things";

/** The houses of the town: each is a part of a computer, with doors and windows. */
export function tinyBuildings(look: Look, things: TinyThings) {
  const { light, tone, isLit } = look;
  const { ink, pens, dark, white, skin, far, edge, pane, block, cut, head } = things;
  const { wash, form, draw, inside, disc, plate, at, fall, label, dayNight } = pens;

  /** An electrolytic capacitor: a round tower. Its foot's middle at x, y; `s` is how tall a person is there. */
  const tower = (g: Pen, x: number, y: number, r: number, h: number, colour: Rgb, k: number, s: number, words: string, seed: number) => {
    const q = seeded(seed);
    const [low, high] = [r * 0.1, r * 0.13];
    const groove = y - Math.max(3, h * 0.09);
    const shade = (c: Rgb, own: number) => {
      const G = g.createLinearGradient(x - r, 0, x + r, 0);
      G.addColorStop(0, far(c, k, own * 0.92));
      G.addColorStop(0.28, far(c, k, own * 0.74));
      G.addColorStop(1, far(c, k, own * 1.1));
      return G;
    };
    const body = `M${x - r} ${y - h + 1.6}C${x - r} ${y - h - high * 0.4} ${x - r * 0.7} ${y - h - high} ${x} ${y - h - high}C${x + r * 0.7} ${y - h - high} ${x + r} ${y - h - high * 0.4} ${x + r} ${y - h + 1.6}L${x + r} ${groove - 1}Q${x + r - 1.4} ${groove} ${x + r} ${groove + 1}L${x + r} ${y - 0.6}Q${x} ${y + low * 2} ${x - r} ${y - 0.6}L${x - r} ${groove + 1}Q${x - r + 1.4} ${groove} ${x - r} ${groove - 1}Z`;
    cut(g, body, shade(colour, 0.78), k, 0.55);
    inside(g, body, () => {
      // The aluminium shows at the top, where the sleeve ends.
      form(g, `M${x - r} ${y - h - 9}L${x + r} ${y - h - 9}L${x + r} ${y - h + 2.4}Q${x} ${y - h - high * 1.2 + 2.6} ${x - r} ${y - h + 2.4}Z`, shade(ink.tin, 0.6), 0);
      draw(g, `M${x - r} ${y - h + 2.4}Q${x} ${y - h - high * 1.2 + 2.6} ${x + r} ${y - h + 2.4}`, 0.4, edge(k));
      // The stripe on the side of the minus leg.
      plate(g, x + r * 0.42, y - h + 1.6, r * 0.34, h, 0, far(light ? ink.cream : ink.tin, k, 0.62), 0);
      for (let v = y - h + 9; v < groove - 6; v += 9) draw(g, `M${x + r * 0.5} ${v.toFixed(1)}l${r * 0.18} 0`, 0.9, far(colour, k, 0.95));
      draw(g, `M${x - r} ${groove}Q${x} ${groove + low * 2} ${x + r} ${groove}`, 0.8, edge(k * 0.8));
    });
    // Windows, one to a landing; they close up towards the side as it turns away.
    const step = s * 1.55;
    for (let v = y - h + step * 0.9, i = 0; v < groove - s * 1.5; v += step, i++)
      for (const [u, w] of [[-0.78, 0.7], [-0.36, 1]]) if (q() < 0.86) block(g, x + u * r - (s * 0.24 * w), v + (1 - u * u) * high * 0.4, s * 0.48 * w, s * 0.62, 0.3, pane(k, q() < 0.62, x + i * 7 + u), k, 0.35);
    // The way in.
    const door = x - r * 0.24;
    cut(g, `M${door - s * 0.34} ${y + low}l0 ${-s * 0.9}q0 ${-s * 0.34} ${s * 0.34} ${-s * 0.34}t${s * 0.34} ${s * 0.34}l0 ${s * 0.9}Z`, pane(k, true, x), k, 0.45);
    draw(g, `M${door} ${y - s * 1.2 + low}L${door} ${y + low}`, 0.35, edge(k));
    if (words) at(g, x + r * 0.16, y - h * 0.5, 1, () => label(g, words, 0, 0, Math.min(6.4, r * 0.34), far(ink.cream, k, light ? 0.95 : 0.8)), -Math.PI / 2);
  };

  /** A heat sink: terraces of fins. `steps` is how tall each group of fins is, `n` how many fins it has. */
  const terraces = (g: Pen, x: number, y: number, fin: number, steps: readonly (readonly [n: number, h: number])[], k: number, s: number) => {
    const wide = steps.reduce((sum, [n]) => sum + n * fin * 2, 0) - fin;
    const base = s * 1.7;
    let u = x;
    for (const [n, h] of steps) {
      plate(g, u, y - h, n * fin * 2 - fin, h, 0, far(ink.slate, k, 0.5), 0);
      for (let i = 0; i < n; i++) block(g, u + i * fin * 2, y - h, fin, h, 0.5, fall(g, y - h, y, far(ink.tin, k, 0.5), far(ink.tin, k, 0.86)), k, 0.35);
      // Bridges from fin to fin make a floor people can use.
      for (let v = y - h + s * 1.6; v < y - base - 2; v += s * 1.9) draw(g, `M${u} ${v.toFixed(1)}l${(n * fin * 2 - fin).toFixed(1)} 0`, 0.6, far(ink.line, k, 0.5));
      u += n * fin * 2;
    }
    block(g, x - fin, y - base, wide + fin * 2, base, 0.6, far(ink.tin, k, 0.78), k, 0.5);
    return wide;
  };

  const moon: Rgb = [176, 202, 236];
  const [body, blade] = [tone(light ? 0.4 : 0.24, ink.sky), tone(light ? 0.52 : 0.26, light ? [128, 158, 182] : ink.sky)];
  const soft = tone(light ? 0.66 : 0.62, light ? [112, 142, 168] : moon);
  /** The moon of this town: by night what light there is stands behind the blades. */
  const fan = (g: Pen, x: number, y: number, R: number) => {
    if (!light) haze(g, x, y, R * 1.5, R * 1.35, 0, tone(1, moon), 0.2);
    const F = R + 4;
    plate(g, x - F, y - F, F * 2, F * 2, 9, body, 0);
    g.strokeStyle = soft;
    g.lineWidth = 0.6;
    g.stroke();
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      disc(g, x + a * (F - 6.4), y + b * (F - 6.4), 2.7, tone(light ? 0.1 : 0.08, ink.sky), 0);
      g.strokeStyle = soft;
      g.lineWidth = 0.45;
      g.stroke();
    }
    // The opening: what light there is comes through it.
    const G = g.createRadialGradient(x, y, 0, x, y, R);
    G.addColorStop(0, light ? tone(0.03, ink.air) : tone(0.74, moon));
    G.addColorStop(1, light ? tone(0.14, ink.sky) : tone(0.46, moon));
    disc(g, x, y, R, light ? tone(0.5, ink.sky) : tone(0.8, moon), 0);
    g.stroke();
    g.beginPath();
    g.arc(x, y, R - 2, 0, TAU);
    g.fillStyle = G;
    g.fill();
    g.stroke();
  };
  /** What turns in it. */
  const blades = (g: Pen, x: number, y: number, R: number, turn: number) => {
    g.strokeStyle = soft;
    g.lineWidth = 0.45;
    const n = 7;
    for (let i = 0; i < n; i++) at(g, x, y, R / 50, () => {
      const d = "M-3-13C-9-22-13-34-9-46C-3-48.4 9-48 17-43.6C11-34 7-24 6-12Z";
      const shade = g.createLinearGradient(-12, -30, 14, -30);
      shade.addColorStop(0, tone(light ? 0.36 : 0.42, ink.sky));
      shade.addColorStop(1, blade);
      form(g, d, shade, 0);
      draw(g, d, 0.5, soft);
      draw(g, "M-6.4-44C-9-33-6-22-1-14", 0.35, light ? tone(0.16, ink.sky) : tone(0.42, moon));
    }, (i / n) * TAU + 0.2 + turn);
    disc(g, x, y, R * 0.3, body, 0);
    g.stroke();
    disc(g, x, y, R * 0.24, light ? tone(0.12, ink.air) : tone(0.86, [236, 236, 226]), 0);
    g.stroke();
    draw(g, `M${x - 6} ${y - 3}l12 0M${x - 7.4} ${y}l14.8 0M${x - 5} ${y + 3}l10 0`, 0.6, light ? soft : "#4a5876");
  };

  /** A shop in a DIP-8: four legs to a side, so three bays between them. Its left foot at x, y; 133 wide, a person 20. */
  const shop = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      form(g, "M0 0L133 0L128-7L4-7Z", tone(light ? 0.62 : 0.2, light ? ink.mask : ink.slate), 0);
      const body = "M3-65L130-65L133-38L130-7L3-7L0-38Z";
      form(g, body, wash(ink.slate, dayNight(0.8, 0.5)), 0);
      inside(g, body, () => (plate(g, 0, -38, 133, 32, 0, wash(ink.slate, dayNight(0.94, 0.4)), 0), plate(g, 0, -65, 133, 2.2, 0, wash(ink.slate, dayNight(0.6, 0.72)), 0)));
      draw(g, body, 0.8);
      draw(g, "M0-38L133-38", 0.6);
      const glass = (place: number) => (isLit(x + place) ? (light ? "#ffcf74" : `rgb(${ink.lamp})`) : light ? tone(0.3, ink.sky) : tone(0.2, ink.sky));
      // Upstairs.
      for (const [u, on] of [[9, 1], [23, 0], [101, 1], [115, 1]]) {
        plate(g, u, -58, 9, 12, 0.6, on || !isLit(x + u) ? glass(u) : tone(light ? 0.3 : 0.2, ink.sky), 0.5);
        draw(g, `M${u + 4.5} -58l0 12M${u} -52.6l9 0`, 0.4);
        plate(g, u - 1, -46, 11, 1.4, 0.3, wash(ink.tin, 0.8), 0.4);
      }
      form(g, "M116-46.4C116-49 118-50 119.6-48.6C121-50.4 123.4-49 123-46.4Z", wash(ink.leaf, 0.95), 0.35);
      // The bays: a window, the door, a window.
      for (const [u, reach, alpha] of [[66.5, 40, 0.3], [30.5, 30, 0.22]]) if (isLit(x + u)) glow(g, u, -14, reach, light ? EVENING_LAMP : ink.lamp, light ? 0.6 : alpha);
      for (const [u, kind] of [[30.5, 0], [66.5, 1], [102.5, 0]]) {
        if (kind) {
          plate(g, u - 7.4, -32, 14.8, 25, 0.6, wash(ink.gold, 0.85), 0.5);
          plate(g, u - 5.6, -30, 11.2, 23, 0.4, wash(ink.red, 0.72), 0.5);
          plate(g, u - 3.8, -28, 7.6, 11, 0.4, glass(u), 0.4);
          draw(g, `M${u} -28l0 11`, 0.35);
          disc(g, u + 3.8, -14.4, 0.7, wash(ink.gold, 1), 0.3);
          plate(g, u - 9, -7, 18, 3.5, 0.3, wash(ink.tin, 0.7), 0.45);
          plate(g, u - 11, -3.5, 22, 3.5, 0.3, wash(ink.tin, 0.8), 0.45);
        } else {
          plate(g, u - 9, -30, 18, 17, 0.5, glass(u), 0.55);
          draw(g, `M${u - 9} -20.6l18 0`, 0.5);
          // On the shelves: things kept close at hand.
          for (const [dx, w, h, c] of [[-7, 3, 5, ink.red], [-3, 4, 3.6, ink.blue], [2.2, 2.6, 6, ink.gold], [5.4, 2.4, 4, ink.leaf]] as const) plate(g, u + dx, -13.6 - h, w, h, 0.4, wash(c, 0.86), 0.3);
          for (const [dx, w, h, c] of [[-6.4, 4, 3, ink.gold], [-1, 2.6, 5, ink.plum], [3, 4.4, 3.4, ink.orange]] as const) plate(g, u + dx, -20.8 - h, w, h, 0.4, wash(c, 0.8), 0.3);
          plate(g, u - 10, -13.4, 20, 1.8, 0.3, wash(ink.tin, 0.85), 0.4);
        }
      }
      // The sign, on two brackets.
      plate(g, 40, -58, 53, 13, 1.2, light ? "#fffaf0" : tone(isLit(x + 40) ? 0.86 : 0.5, ink.lamp), 0.65);
      label(g, "cache only", 66.5, -51.4, 7.8, light ? "#4a5160" : "#2a2420", "700 {} ui-monospace, monospace");
      // The legs: broad at the wall, narrow in the board, a cone of solder round each.
      for (const u of [12.5, 48.5, 84.5, 120.5]) {
        form(g, `M${u - 7} -39.4L${u + 7} -39.4L${u + 7} -20L${u + 3.2} -15L${u + 3} 0L${u - 3} 0L${u - 3.2} -15L${u - 7} -20Z`, fall(g, -40, 0, wash(ink.tin, 0.55), wash(ink.tin, 0.95)), 0.6);
        draw(g, `M${u - 7} -36.4l14 0`, 0.4);
        form(g, `M${u - 6.6} 1C${u - 4} 0 ${u - 3.4} -2.4 ${u - 3.1} -5L${u + 3.1} -5C${u + 3.4} -2.4 ${u + 4} 0 ${u + 6.6} 1Z`, wash(ink.tin, 0.72), 0.5);
      }
    });

  /** The town clock is a quartz crystal, as in every computer. Middle of its foot at x, y; a person is 13. Its keeper is drawn by `keeper`. */
  const clockTower = (g: Pen, x: number, y: number, on = 0) =>
    at(g, x, y, 1, () => {
      haze(g, 0, 0, 40, 3, 0, tone(light ? 0.7 : 0.02, ink.mask), 0.5);
      if (!light) haze(g, 0, -54, 44, 40, 0, tone(1, ink.lamp), 0.3);
      // Two leads through glass beads, and the flange the can is welded to.
      for (const u of [-15, 15]) (plate(g, u - 1, -6, 2, 6, 0, wash(ink.tin, 0.95), 0.45), form(g, `M${u - 3.4} .6C${u - 1.6} 0 ${u - 1.4}-1.6 ${u - 1.2}-2.8L${u + 1.2}-2.8C${u + 1.4}-1.6 ${u + 1.6} 0 ${u + 3.4} .6Z`, wash(ink.tin, 0.7), 0.4));
      const can = "M-29-8L-29-58C-29-73-18-82 0-82C18-82 29-73 29-58L29-8Z";
      const G = g.createLinearGradient(-29, 0, 29, 0);
      G.addColorStop(0, wash(ink.tin, dayNight(0.72, 0.5)));
      G.addColorStop(0.2, wash(ink.tin, dayNight(0.36, 0.62)));
      G.addColorStop(0.7, wash(ink.tin, dayNight(0.56, 0.52)));
      G.addColorStop(1, wash(ink.tin, dayNight(0.86, 0.36)));
      form(g, can, G, 0.7);
      draw(g, "M-26-11L-26-58C-26-70.6-16.4-79 0-79C16.4-79 26-70.6 26-58L26-11", 0.4);
      plate(g, -33, -9.4, 66, 3.8, 1.6, wash(ink.tin, 0.86), 0.6);
      // The dial.
      disc(g, 0, -55, 17, wash(ink.gold, 0.9), 0.6);
      disc(g, 0, -55, 15, light ? "#fffdf4" : `rgb(${ink.lamp})`, 0.5);
      for (let i = 0; i < 12; i++) at(g, 0, -55, 1, () => draw(g, i % 3 ? "M0-12.8L0-13.8" : "M0-11.4L0-13.8", i % 3 ? 0.5 : 1, "#4a5160"), (i / 12) * TAU);
      at(g, 0, -55, 1, () => form(g, "M-.9 1.6L-.5-7.4L0-8.4L.5-7.4L.9 1.6Z", "#4a5160", 0), 2.2 + on * 0.52);
      at(g, 0, -55, 1, () => form(g, "M-.8 2L-.4-11L0-12L.4-11L.8 2Z", "#4a5160", 0), 5.32 + on * TAU);
      disc(g, 0, -55, 1.3, wash(ink.gold, 1), 0.4);
      label(g, "16.000 MHz", 6, -30.4, 5.7, light ? "#56606e" : "#dfe6ee", "700 {} ui-monospace, monospace");
      // The door for whoever winds it. It is never wound.
      form(g, "M10-9.4L10-20C10-24 18-24 18-20L18-9.4Z", wash(ink.dimm, 0.86), 0.5);
      disc(g, 16.4, -15, 0.6, wash(ink.gold, 1), 0.25);
      plate(g, 8, -6, 12, 3, 0.3, wash(ink.tin, 0.66), 0.4);
      plate(g, 6.4, -3, 15.2, 3.2, 0.3, wash(ink.tin, 0.76), 0.4);
      // The ladder the keeper is on.
      draw(g, "M-26 1L-22.6-51M-18 1L-16.4-51", 1.5, pens.line);
      draw(g, "M-26 1L-22.6-51M-18 1L-16.4-51", 0.9, wash(ink.gold, 0.9));
      for (let v = -3.6; v > -49; v -= 4.6) draw(g, `M${(-25.9 - v * 0.065).toFixed(1)} ${v.toFixed(1)}L${(-17.9 - v * 0.031).toFixed(1)} ${v.toFixed(1)}`, 0.8, wash(ink.gold, 1));
      // Somebody holds it for the keeper, and looks up.
      at(g, -33.4, 2.4, 0.74, () => {
        haze(g, 0, 0, 7, 1.4, 0, tone(light ? 0.86 : 0.02, ink.mask), 0.5);
        form(g, "M-2.8-9L-.2-9L-1.4-4.8L-2.4-1L-4.6-1.2L-3.6-5Z", wash(ink.slate, 0.86), 0.4);
        form(g, "M-.8-9L2.4-9L2.8-5L2.6-1L.4-1L.4-4.8Z", wash(ink.slate, 0.7), 0.4);
        form(g, "M-4.8-1.4L-2.4-1.2L-1.4 0L-4.8 0Z", dark, 0.3);
        form(g, "M.3-1.3L2.6-1.3L4.4-.4L4.4 0L.3 0Z", dark, 0.3);
        form(g, "M-3-8.4C-3.6-12-2.6-15 0-15.4C2.6-15 3.2-12 2.8-8.4Z", wash(ink.gold, 0.8), 0.45);
        for (const [ex, ey, hx, hy] of [[4, -15, 9.6, -16.6], [4.4, -11, 10, -11]]) {
          draw(g, `M.6-13.4L${ex} ${ey}L${hx} ${hy}`, 2.5, pens.line);
          draw(g, `M.6-13.4L${ex} ${ey}L${hx} ${hy}`, 1.8, wash(ink.gold, 0.92));
          disc(g, hx + 0.7, hy, 0.9, skin, 0.3);
        }
        at(g, 0.4, -17.6, 1, () => (head(g, 0, 0, light ? "#40414e" : "#6d7088"), disc(g, -2.4, -1.4, 1.3, light ? "#40414e" : "#6d7088", 0.3)), -0.4);
      });
      // Their tools.
      plate(g, -49, -3.4, 8, 4.6, 0.5, wash(ink.red, 0.8), 0.45);
      draw(g, "M-49-1.8L-41-1.8M-47-3.4L-47-5L-43-5L-43-3.4", 0.5);
    });

  /** Who sets its hand, up the ladder. `wipe` moves the raised arm over the glass, in radians. */
  const keeper = (g: Pen, x: number, y: number, wipe = 0) =>
    at(g, x - 20.2, y - 38.4, 0.74, () => {
      // Seen from behind: one foot a rung higher, one hand on the ladder.
      form(g, "M-3-9L0-9L-.8-1L-3.2-1Z", wash(ink.denim, 0.9), 0.45);
      form(g, "M0-9L3-9L3.4-5.4L2.6-4.2L.6-4.4Z", wash(ink.denim, 0.78), 0.45);
      plate(g, -3.5, -1.8, 3, 1.8, 0.6, dark, 0);
      plate(g, 0.4, -6, 3, 1.8, 0.6, dark, 0);
      draw(g, "M-2.4-14L-4.8-11.6L-4-9", 2.4, pens.line);
      draw(g, "M-2.4-14L-4.8-11.6L-4-9", 1.7, wash(ink.plum, 0.86));
      form(g, "M-3.4-8.4C-3.8-12-3.4-15.2 0-15.4C3.4-15.2 3.8-12 3.4-8.4Z", wash(ink.plum, 0.78), 0.5);
      draw(g, "M-1.6-15L-1.6-8.6M1.6-15L1.6-8.6", 0.7, wash(ink.denim, 0.95));
      at(g, 2.4, -14.2, 1, () => {
        draw(g, "M0 0L4-1.4L8.2-3.2", 2.4, pens.line);
        draw(g, "M0 0L4-1.4L8.2-3.2", 1.7, wash(ink.plum, 0.86));
        disc(g, 9, -3.6, 1, skin, 0.35);
      }, wipe);
      disc(g, 0, -17.8, 2.4, light ? "#7a5a44" : "#8f7058", 0.45, 2.6);
      form(g, "M-2.8-18.4C-2.8-21.4 2.8-21.4 2.8-18.4Z", wash(ink.red, 0.8), 0.45);
    });
  const clock = (g: Pen, x: number, y: number, on = 0) => (clockTower(g, x, y, on), keeper(g, x, y));
  /** The hand of its dial that jumps from second to second, as in every clock that runs on quartz. */
  const secondHand = (g: Pen, x: number, y: number, seconds: number) =>
    at(g, x, y - 55, 1, () => {
      form(g, "M-.5 3.4L-.25-12.4L.25-12.4L.5 3.4Z", wash(ink.red, 1), 0);
      disc(g, 0, 0, 0.9, wash(ink.red, 1), 0);
    }, ((Math.floor(seconds) + smooth((seconds % 1) * 7)) / 60) * TAU);

  /** A chip on gull-wing legs. Its middle at x, y; `w` long. */
  const lowChip = (g: Pen, x: number, y: number, w: number, h: number, legs: number, k: number, name: string) => {
    haze(g, x, y, w * 0.6, 2.6, 0, tone(light ? 0.7 * k : 0.02, ink.mask), 0.5);
    cut(g, `M${x - w / 2} ${y - 3}L${x - w / 2 - 1} ${y - h * 0.55}L${x - w / 2 + 2} ${y - h}L${x + w / 2 - 2} ${y - h}L${x + w / 2 + 1} ${y - h * 0.55}L${x + w / 2} ${y - 3}Z`, far(ink.slate, k, dayNight(0.84, 0.52)), k, 0.6);
    draw(g, `M${x - w / 2 - 1} ${y - h * 0.55}l${w + 2} 0`, 0.45, edge(k));
    const gap = w / legs;
    for (let i = 0; i < legs; i++) {
      const u = x - w / 2 + gap * (i + 0.5);
      cut(g, `M${u - 1.3} ${y - h * 0.56}L${u + 1.3} ${y - h * 0.56}L${u + 1.3} ${y - 1.6}L${u + 2.2} ${y + 0.6}L${u - 2.2} ${y + 0.6}L${u - 1.3} ${y - 1.6}Z`, far(ink.tin, k, 0.92), k, 0.4);
    }
    if (name) label(g, name, x + w / 2 - 9, y - h + 4.4, 4, far(ink.cream, k, 0.9));
  };

  /** Its ground floor is GND, as it should be. */
  const groundHouse = (g: Pen) => {
    const lit = light ? tone(0.3, ink.sky) : `rgb(${ink.lamp})`;
    lowChip(g, 0, 0, 84, 31, 6, 0.9, "U8");
    if (!light) haze(g, 0, -8, 34, 16, 0, tone(1, ink.lamp), 0.2);
    // Its ground floor is GND, as it should be.
    for (const [i, u] of [-28, -14, 0, 14, 28].entries()) {
      if (i === 2) {
        plate(g, u - 4.4, -16.8, 8.8, 14, 0.4, wash(ink.gold, 0.85), 0.45);
        plate(g, u - 3.2, -15.6, 6.4, 12.8, 0.3, wash(ink.leaf, 0.86), 0.4);
        plate(g, u - 2, -14, 4, 5, 0.3, lit, 0.35);
        disc(g, u + 2.2, -7, 0.4, wash(ink.gold, 1), 0.2);
        plate(g, u - 5.4, -3, 10.8, 3.4, 0.3, wash(ink.tin, 0.72), 0.4);
      } else {
        plate(g, u - 3.4, -13.4, 6.8, 7, 0.4, i === 3 && !light ? tone(0.2, ink.sky) : lit, 0.45);
        draw(g, `M${u} -13.4l0 7M${u - 3.4} -10l6.8 0`, 0.35);
        plate(g, u - 4, -6.4, 8, 1.1, 0.2, wash(ink.tin, 0.8), 0.35);
        if (i % 3 === 1) for (const dx of [-2, 0.4, 2.4]) disc(g, u + dx, -7.4, 1.2, wash(dx ? ink.leaf : ink.red, 0.9), 0.25);
      }
    }
    plate(g, -10, -28.4, 20, 8, 0.8, light ? "#fffaf0" : tone(0.86, ink.lamp), 0.55);
    label(g, "GND", 0, -24.2, 6.2, "#4a4a50", "700 {} ui-monospace, monospace");
    for (const u of [-35, -23, 16]) {
      plate(g, u, -27.6, 5.4, 6.4, 0.3, u === -23 && !light ? tone(0.2, ink.sky) : lit, 0.4);
      draw(g, `M${u + 2.7} -27.6l0 6.4`, 0.3);
    }
  };

  /** A tantalum capacitor is a kiosk. */
  const kiosk = (g: Pen) => {
    const lit = light ? tone(0.3, ink.sky) : `rgb(${ink.lamp})`;
    haze(g, 0, 0, 30, 2.4, 0, tone(light ? 0.7 : 0.02, ink.mask), 0.5);
    form(g, "M-22-13L-25.4-13L-25.4 .4L-14 .4L-14-2L-22-2ZM22-13L25.4-13L25.4 .4L14 .4L14-2L22-2Z", wash(ink.tin, 0.9), 0.5);
    form(g, "M-22-3L-23-15L-21-30L21-30L23-15L22-3Z", wash(ink.yellow, dayNight(0.74, 0.44)), 0.65);
    draw(g, "M-23-15L-16-15M9-15L23-15", 0.4);
    form(g, "M15-30L19.6-30L21.4-15L20.6-3L16-3L16.6-15Z", wash(ink.copper, 0.8), 0.3);
    if (!light) haze(g, -4, -14, 20, 10, 0, tone(1, ink.lamp), 0.34);
    plate(g, -16, -21, 25, 12, 0.5, lit, 0.5);
    // Who sells, and what: papers on a line, jars on the counter.
    form(g, "M-8-9C-8.4-12-7.6-13.8-5.4-14C-3.2-13.8-2.4-12-2.8-9Z", wash(ink.leaf, 0.8), 0.4);
    disc(g, -5.4, -15.8, 1.8, skin, 0.35, 2);
    form(g, "M-7.4-15.6C-7.8-18.8-3-18.8-3.4-15.6C-4.2-17-6.6-17-7.4-15.6Z", light ? "#5a463c" : "#87705f", 0.25);
    for (const [dx, h, c] of [[0.6, 3.6, ink.red], [3.4, 2.8, ink.blue], [6, 4, ink.plum]] as const) plate(g, dx, -9 - h, 2.2, h, 0.5, wash(c, 0.84), 0.3);
    form(g, "M-17.4-21.4L10.4-21.4L12.6-25L-15.2-25Z", white, 0.45);
    for (let u = -15; u < 9; u += 5) form(g, `M${u} -21.4l2.4 0l2-3.6l-2.4 0Z`, wash(ink.red, 0.76), 0);
    draw(g, "M-17.4-21.4L10.4-21.4L12.6-25L-15.2-25Z", 0.45);
    plate(g, -18, -9.2, 29, 1.8, 0.4, wash(ink.tin, 0.9), 0.4);
    label(g, "106", -3.4, -5.4, 4, light ? "#6a5a40" : "#d8c490", "700 {} ui-monospace, monospace");
  };

  /** Far away: a cooler as big as a mountain. Pipes carry the heat up into its fins. */
  const cooler = (g: Pen, k: number) => {
    const [x, y] = [0, 0];
    for (const dx of [-22, -10, 6, 18]) {
      const d = `M${x + dx * 0.5} ${y - 6}C${x + dx * 0.6} ${y - 14} ${x + dx} ${y - 12} ${x + dx} ${y - 24}`;
      draw(g, d, 3.4, edge(k));
      draw(g, d, 2.6, far(ink.copper, k, 0.9));
    }
    block(g, x - 17, y - 8, 34, 8, 0.8, far(ink.tin, k, 0.8), k);
    plate(g, x - 33, y - 89, 64, 66, 0, far(ink.slate, k, 0.34), 0);
    for (const dx of [-22, -10, 6, 18]) plate(g, x + dx - 1.4, y - 90, 2.8, 66, 0, far(ink.copper, k, 0.8), 0);
    for (let v = 0; v < 17; v++) block(g, x - 36, y - 24 - v * 4.1, 70, 2.5, 0.3, far(ink.tin, k, 0.62 + (v % 2) * 0.1), k, 0.3);
    for (const dx of [-22, -10, 6, 18]) block(g, x + dx - 1.6, y - 94, 3.2, 4, 1.4, far(ink.copper, k, 0.9), k, 0.35);
    block(g, x + 35, y - 92, 9, 72, 1.4, far(ink.blue, k, 0.66), k);
    draw(g, `M${x + 38} ${y - 88}l0 64M${x + 41} ${y - 88}l0 64`, 0.35, edge(k));
  };

  return { tower, terraces, fan, blades, shop, clock, clockTower, keeper, secondHand, lowChip, groundHouse, kiosk, cooler };
}
export type TinyBuildings = ReturnType<typeof tinyBuildings>;
