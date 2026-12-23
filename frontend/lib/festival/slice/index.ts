import { SCENE, backdrop } from "../backdrop";
import type { MakeCostume } from "../costume";
import { kit } from "../kit";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { fadeScene, worldCostume } from "../world";

const PERIOD = 60;
const STREET = 176;
const RAIL = 160;
/** One bird sits down on the wires for each finished post. */
export const BIRDS = 16;

function sliceInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([68, 76, 96], [208, 212, 236]),
    sky: pick([84, 164, 224], [38, 48, 122]),
    dusk: pick([232, 244, 246], [140, 96, 164]),
    cloud: pick([170, 198, 228], [96, 100, 168]),
    sea: pick([92, 176, 212], [56, 88, 158]),
    leaf: pick([110, 170, 96], [70, 122, 110]),
    grass: pick([152, 194, 104], [84, 130, 108]),
    roof: pick([92, 120, 156], [92, 108, 166]),
    tile: pick([196, 108, 86], [186, 112, 108]),
    wall: pick([246, 236, 216], [190, 182, 196]),
    stone: pick([176, 178, 182], [112, 114, 148]),
    wood: pick([166, 126, 96], [150, 122, 118]),
    red: pick([222, 86, 78], [240, 116, 104]),
    yellow: pick([244, 196, 74], [252, 216, 120]),
    teal: pick([70, 172, 172], [116, 206, 210]),
    pink: pick([240, 158, 160], [244, 162, 178]),
    ginger: pick([232, 156, 84], [232, 162, 104]),
    lamp: [255, 224, 150],
  } satisfies Record<string, Rgb>;
}

/** An ordinary afternoon in a small town by the sea. Each finished post is one more bird on the wires. */
export const slice: MakeCostume = (look, moving) => {
  const { light, tone, finished } = look;
  const ink = sliceInks(look);
  const { line, wash, form, draw, inside, disc, plate, at, lamp, label } = kit(look, ink.line);
  const { aside, stamp, fadeLeft, stars } = backdrop(look);
  const white = light ? "#ffffff" : tone(0.78, [230, 232, 248]);
  const dark = light ? "#3a4256" : "#141829";
  const pane = light ? tone(0.36, ink.sky) : `rgb(${ink.lamp})`;
  const settled = Math.min(BIRDS, finished);

  const bird = (g: Pen, x: number, y: number, s: number, i: number, hop = 0) =>
    at(g, x, y - hop, (i % 3 ? 1 : -1) * s, () => {
      form(g, "M-5.4-1.2C-3.4-5-1-6 1-6C2-8.4 5.4-8 5-5.4C5-2 2.4-.2-.6-.2C-2.4-.2-4-.6-7-.2Z", light ? tone(0.72, ink.line) : tone(0.86, ink.line), 0);
      form(g, "M-.6-1C1-1 3.4-2 3.8-4.4C2-3-.6-3-1.4-2Z", light ? "#fff" : dark, 0);
      form(g, "M5-6.4L7-5.8L5-5.2Z", wash(ink.yellow, 1), 0);
    });
  const cat = (g: Pen, x: number, y: number, s: number, colour: Rgb, on = 0, since = 0) =>
    at(g, x, y, s, () => {
      // Folded up like a loaf. One eye opens when somebody comes.
      const fur = wash(colour, 0.74);
      const tail = Math.sin(since * 3) * 4 * on;
      const t = `M10-2C16-1 ${(17 + tail).toFixed(1)}-6 ${(14 + tail).toFixed(1)}-11`;
      draw(g, t, 4, line);
      draw(g, t, 2.9, fur);
      form(g, "M-11 0C-12-7-7-11 0-11C8-11 13-7 12 0Z", fur, 0.65);
      draw(g, "M1-11C1.6-8.6 1.6-7.6 1-6M5-10.6C5.8-8.4 6-7.4 5.6-6M8.6-9C9.4-7.4 9.6-6.6 9.2-5.4", 1, wash(colour, 1));
      form(g, "M-15-8C-16-14.6-4-14.6-4.6-8C-5-4-14.6-4-15-8Z", fur, 0.65);
      for (const [a, b, c] of [[-14.4, -11, -13.8], [-5, -8, -5.6]]) form(g, `M${a} -10.6L${c} -15.4L${b} -12.6Z`, fur, 0.55);
      const eye = Math.min(1, on * 1.2) * 1.1;
      for (const [i, ex] of [-12, -7.6].entries()) {
        if (i === 0 && eye > 0.1) (disc(g, ex, -9.2, 1.1, white, 0.35, eye), disc(g, ex, -9.2, 0.6, dark, 0, eye * 0.8));
        else draw(g, `M${ex - 1.2} -9.4q1.2 1.1 2.4 0`, 0.65);
      }
      draw(g, "M-10.6-7.6L-9.8-7L-9-7.6M-9.8-7L-9.8-6.4M-15-7.4L-18-8M-15-6.4L-17.8-6M-4.8-7.4L-2-8M-4.8-6.4L-2.2-6", 0.45);
      if (!on) for (const [dx, dy, r] of [[-1, -16, 2.6], [3, -20, 3.4]]) label(g, "z", dx, dy, r * 1.7, tone(0.5, ink.line));
    });
  const vending = (g: Pen, x: number, y: number, s: number, on = 0, since = 0) =>
    at(g, x, y, s, () => {
      if (!light) glow(g, 0, -20, 32, ink.lamp, 0.5);
      plate(g, -10, -34, 20, 34, 1.4, wash(ink.red, 0.8), 0.7);
      plate(g, -8, -31.6, 12.6, 17.6, 0.6, light ? "#f4fbff" : "#fff3d4", 0.5);
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 4; i++) plate(g, -6.8 + i * 2.9, -30.6 + r * 5.6, 2, 3.8, 0.6, wash([ink.teal, ink.yellow, ink.pink, ink.leaf, ink.red][(i + r * 2) % 5], 0.86), 0.25);
        draw(g, `M-8 ${-26.4 + r * 5.6}l12.6 0`, 0.35);
      }
      plate(g, -8, -12.8, 12.6, 4, 0.5, white, 0.4);
      label(g, "npm i", -1.7, -10.7, 3.5);
      plate(g, -7.4, -7, 11.4, 4.4, 0.6, dark, 0.4);
      for (const v of [-29, -26, -23]) disc(g, 7.2, v, 0.9, white, 0.3);
      lamp(g, 7.2, -18.6, 0.8, ink.leaf, on ? 1 : 0.4, 6);
      plate(g, 5.9, -15, 2.6, 5, 0.3, dark, 0);
      if (on) {
        // One was asked for. A good many arrive.
        const n = Math.min(9, Math.floor(since * 4) + 1);
        for (let i = 0; i < n; i++) {
          const u = Math.min(1, since * 4 - i);
          const to = [14, 18, 22, 16, 20, 18, 26, 24, 22][i];
          const up = [0, 0, 0, 4.2, 4.2, 8.4, 0, 4.2, 8.4][i];
          at(g, 3 + (to - 3) * u, -up - 2 - Math.sin(u * Math.PI) * 6, 1, () => plate(g, -1.6, -1.8, 3.2, 3.8, 0.7, wash([ink.teal, ink.yellow, ink.pink][i % 3], 0.9), 0.35), (1 - u) * 5);
        }
      }
    });
  const bicycle = (g: Pen, x: number, y: number, s: number, on = 0, since = 0) =>
    at(g, x, y, s, () => {
      for (const dx of [-10.4, 10.4]) at(g, dx, -7, 1, () => {
        disc(g, 0, 0, 6.6, "rgba(0,0,0,0)", 1.2);
        for (let i = 0; i < 5; i++) at(g, 0, 0, 1, () => draw(g, "M0-6.4L0 6.4", 0.3), (i / 5) * Math.PI);
        disc(g, 0, 0, 1, dark, 0);
      }, since * 5 * on);
      draw(g, "M-10.4-7L-3.6-17L6-17L-1-7ZM-3.6-17L-1-7L-10.4-7M6-17L10.4-7M6-17L5-21L8.4-21.4", 1.4, wash(ink.teal, 0.95));
      draw(g, "M-3.6-17L-4.4-20", 1.1);
      form(g, "M-8-21.4C-6-22 -2-22-1-20.4L-7-19.6Z", dark, 0.4);
      disc(g, -1, -7, 1.9, white, 0.6);
      form(g, "M7.4-21L17-21L15.6-13.6L8.8-13.6Z", wash(ink.wood, 0.5), 0.55);
      draw(g, "M8-18.6L16.4-18.6M8.4-16L16-16M10.6-21L11-13.6M13.8-21L13.6-13.6", 0.35);
      // Shopping: a loaf and something green.
      form(g, "M9-21L10-28C10.4-29.4 12-29.4 12-28L12.4-21Z", wash(ink.wood, 0.72), 0.45);
      draw(g, "M10-26.4l1.8-.6M10-24l2-.6", 0.4);
      for (const [dx, dy] of [[13.6, -25], [15, -26], [16, -23.6]]) draw(g, `M14.4-21L${dx} ${dy}`, 1.3, wash(ink.leaf, 0.9));
      if (on) for (let i = 0; i < 2; i++) draw(g, `M-19 ${-12 + i * 6}l-${4 + ((since * 14 + i * 3) % 5)} 0`, 0.7, `rgba(${ink.cloud},${on})`);
    });
  const fan = (g: Pen, x: number, on: number, since: number) =>
    at(g, x, 0.4, 1, () => {
      form(g, "M-7 0C-7-2.4-3-3-1.4-3.4L1.4-3.4C3-3 7-2.4 7 0Z", white, 0.6);
      draw(g, "M0-3L0-14", 2.2, white);
      draw(g, "M-1.1-3L-1.1-13M1.1-3L1.1-13", 0.45);
      disc(g, 0, -1.6, 0.9, wash(ink.red, 0.9), 0.3);
      at(g, 0, -20, 1, () => {
        disc(g, 0, 0, 11, light ? "rgba(255,255,255,.75)" : "rgba(200,210,240,.12)", 0.7);
        for (let i = 0; i < 3; i++) at(g, 0, 0, 1, () => form(g, "M0-1C-5-3-6-8-2-9.4C2-9.4 3-4 0-1Z", wash(ink.teal, 0.6), 0.45), (i / 3) * TAU + since * (4 + on * 9) * on);
        for (let i = 0; i < 12; i++) at(g, 0, 0, 1, () => draw(g, "M0-2.6L0-11", 0.3), (i / 12) * TAU);
        disc(g, 0, 0, 7, "rgba(0,0,0,0)", 0.35);
        disc(g, 0, 0, 2.6, white, 0.5);
      });
      // Streamers: still they hang, in the wind they fly.
      for (const [i, colour] of [ink.red, ink.yellow].entries()) {
        const [dy, w] = [i * 3, Math.sin(since * 11 + i) * 2.4 * on];
        draw(g, `M6 ${-19 + dy}C${(6 + 7 * on).toFixed(1)} ${(-13 + dy - 5 * on + w).toFixed(1)} ${(7 + 12 * on).toFixed(1)} ${(-9 + dy - 11 * on - w).toFixed(1)} ${(6.6 + 19 * on).toFixed(1)} ${(-6 + dy - 13 * on + w).toFixed(1)}`, 1.3, wash(colour, 0.95));
      }
      // Half a melon keeps cool in front of it.
      form(g, "M-19-7L-6-7C-6.6-1.6-10 0-12.5 0C-15 0-18.4-1.6-19-7Z", wash(ink.leaf, 0.9), 0.55);
      form(g, "M-17.8-7L-7.2-7C-7.8-3-10.4-1.6-12.5-1.6C-14.6-1.6-17.2-3-17.8-7Z", wash(ink.red, 0.72), 0.3);
      for (const [dx, dy] of [[-14.6, -5.4], [-12.4, -4], [-10.2, -5.4]]) disc(g, dx, dy, 0.55, dark, 0, 0.8);
    });
  const noodles = (g: Pen, x: number, on: number, since: number) =>
    at(g, x, 0.4, 1, () => {
      // Three minutes are a long time.
      form(g, "M-9-14L9-14L6.6 0L-6.6 0Z", white, 0.65);
      form(g, "M-8.4-10.6L8.4-10.6L7.4-4.4L-7.4-4.4Z", wash(ink.red, 0.8), 0);
      label(g, "sleep(180)", 0, -7.4, 2.7, "#fff");
      const lift = on * 0.5;
      at(g, 0, -14.4, 1, () => {
        g.translate(-9, 0);
        g.rotate(-lift);
        g.translate(9, 0);
        plate(g, -10, -1.6, 20, 1.8, 0.8, wash(ink.yellow, 0.7), 0.5);
        plate(g, -8, -3.4, 15, 1.7, 0.4, wash(ink.wood, 0.9), 0.4);
      });
      if (on) for (let i = 0; i < 3; i++) {
        const u = (since * 0.5 + i / 3) % 1;
        g.globalAlpha = on * Math.sin(Math.PI * u) * 0.8;
        draw(g, `M${-3 + i * 4} ${(-19 - u * 10).toFixed(1)}q-2.4-2.4 0-4.8t0-4.8`, 1.1, light ? tone(0.36, ink.line) : white);
        g.globalAlpha = 1;
      }
      // The clock that counts, and it is a hen.
      at(g, 16, 0, 1, () => {
        form(g, "M-6 0C-8-6-6-11-3-11C-2.6-14.6 3-14.6 3-10.6C6-9 7-4 5.4 0Z", white, 0.6);
        form(g, "M-2.4-13.6C-2.4-16-.6-16-.4-14.6C0-16.4 2-16 2-13.6Z", wash(ink.red, 0.95), 0.4);
        form(g, "M3-11.4L6-10.4L3-9.4Z", wash(ink.yellow, 1), 0.35);
        disc(g, 1.2, -11.6, 0.6, dark, 0);
        disc(g, -1, -4.4, 3.1, light ? "#fdf7e8" : dark, 0.45);
        at(g, -1, -4.4, 1, () => draw(g, "M0 0L0-2.4", 0.7, wash(ink.red, 1)), since * 1.6 * on);
      });
    });
  const plane = (g: Pen, x: number, y: number, s: number, turn = 0) =>
    at(g, x, y, s, () => (form(g, "M-10 3L11-3L-4 6Z", white, 0.5), form(g, "M11-3L-4 6L-3.4 10Z", tone(light ? 0.14 : 0.5, ink.line), 0.45), form(g, "M-10 3L11-3L-5.6 0Z", white, 0.5)), turn);

  // ── The town ──
  const tower = (c: Pen, x: number, y: number, w: number, h: number, seed: number) => {
    // A summer cloud that stands taller than it is wide.
    const q = seeded(seed);
    const puffs: [number, number, number][] = [];
    for (let i = 0; i < 46; i++) {
      const v = q();
      const spread = w * (0.5 - 0.3 * v ** 0.7) * (0.75 + 0.4 * Math.sin(v * 7 + seed));
      puffs.push([x + (q() - 0.5) * 2 * spread, y - v * h, w * (0.09 + 0.08 * q()) * (1.1 - v * 0.3)]);
    }
    c.save();
    c.beginPath();
    c.rect(SCENE.left, 0, SCENE.width, y);
    c.clip();
    for (const [dx, dy, colour] of [
      [0, 0, light ? tone(0.34, ink.cloud) : tone(0.34, ink.cloud)],
      [-2.4, -2.6, light ? "#ffffff" : tone(0.52, ink.cloud)],
    ] as const) {
      c.fillStyle = colour;
      for (const [px, py, r] of puffs) {
        c.beginPath();
        c.arc(px + dx * (r / 6), py + dy * (r / 6), r * (dy ? 0.84 : 1), 0, TAU);
        c.fill();
      }
    }
    // The shade gathers under each step.
    c.fillStyle = light ? tone(0.2, ink.cloud) : tone(0.42, ink.cloud);
    for (const [px, py, r] of puffs) if (q() < 0.4) {
      c.beginPath();
      c.ellipse(px + r * 0.2, py + r * 0.5, r * 0.62, r * 0.24, 0, 0, TAU);
      c.fill();
    }
    c.restore();
  };
  const house = (c: Pen, x: number, y: number, w: number, h: number, roof: Rgb, seed: number, k = 1) => {
    const q = seeded(seed);
    const own = tone((light ? 0.4 : 0.36) * k, ink.wall);
    plate(c, x, y - h, w, h + 6, 0, own, 0.45);
    form(c, `M${x - 2.4} ${y - h + 0.6}L${x + w * 0.24} ${y - h - w * 0.3}L${x + w * 0.8} ${y - h - w * 0.3}L${x + w + 2.4} ${y - h + 0.6}Z`, tone((light ? 0.6 : 0.5) * k, roof), 0.45);
    for (let u = x + 1; u < x + w; u += 3) draw(c, `M${u.toFixed(1)} ${y - h}l${((x + w / 2 - u) * 0.36).toFixed(1)} ${(-w * 0.29).toFixed(1)}`, 0.22);
    for (let i = 0; i < Math.floor(w / 7); i++) for (let v = 0; v < Math.floor(h / 8); v++) if (q() < 0.8) plate(c, x + 2.6 + i * 7, y - h + 3 + v * 8, 3.8, 3.6, 0.2, light || q() < 0.7 ? pane : tone(0.3, ink.roof), 0.35);
  };
  const tree = (c: Pen, x: number, y: number, r: number, seed: number, k = 0.5) => {
    const q = seeded(seed);
    for (const [amount, n, share] of [[k * (light ? 1.24 : 0.8), 14, 1], [k, 12, 0.84], [k * (light ? 0.74 : 1.24), 7, 0.56]] as const) {
      c.fillStyle = tone(amount, ink.leaf);
      for (let i = 0; i < n; i++) {
        const [a, d] = [q() * TAU, Math.sqrt(q()) * r * 0.62 * share];
        c.beginPath();
        c.arc(x + Math.cos(a) * d * 1.2 - (1 - share) * r * 0.2, y - r * 0.7 + Math.sin(a) * d * 0.8 - (1 - share) * r * 0.4, r * 0.34 * (0.7 + q() * 0.5), 0, TAU);
        c.fill();
      }
    }
  };
  const POLES = [[934, 24], [1086, 34], [1232, 28], [1392, 36]] as const;
  const pole = (c: Pen, x: number, top: number, foot: number, s = 1) => {
    plate(c, x - 1.8 * s, top, 3.6 * s, foot - top, 0.6, tone(light ? 0.5 : 0.44, ink.stone), 0.5);
    for (const [dy, w] of [[7, 13], [15, 10]]) {
      plate(c, x - w * s, top + dy * s, w * 2 * s, 1.8 * s, 0.4, tone(light ? 0.6 : 0.5, ink.stone), 0.45);
      for (const u of [-0.86, -0.4, 0.4, 0.86]) disc(c, x + u * w * s, top + dy * s - 1.2 * s, 1 * s, white, 0.35);
    }
    plate(c, x + 2.4 * s, top + 20 * s, 7 * s, 11 * s, 1.4, tone(light ? 0.4 : 0.44, ink.stone), 0.5);
  };
  /** The four wires, by which of them and how far along it. */
  const wire = (span: number, side: number, u: number): readonly [number, number] => {
    const [[x1, y1], [x2, y2]] = [POLES[span], POLES[span + 1]];
    const [a, b] = [x1 + side * 11, x2 + side * 11];
    return [a + (b - a) * u, y1 + 6 + (y2 - y1) * u + (side > 0 ? 10 : 8) * 4 * u * (1 - u) + (side > 0 ? 0 : 8)];
  };
  const PERCH: readonly (readonly [span: number, side: number, u: number])[] = [
    [1, 1, 0.3], [1, 1, 0.36], [1, 1, 0.54], [2, 1, 0.24], [1, -1, 0.44], [2, 1, 0.3], [0, 1, 0.8], [2, 1, 0.52], [1, 1, 0.6], [1, 1, 0.66], [2, -1, 0.4], [2, 1, 0.72], [0, 1, 0.72], [1, -1, 0.74], [2, -1, 0.47], [2, 1, 0.78],
  ];
  const train = (g: Pen, x: number, cars: number) => {
    for (let i = 0; i < cars; i++) at(g, x + i * 63, RAIL, 1, () => {
      const body = "M-30-3L-30-21C-30-24-28-25-26-25L26-25C28-25 30-24 30-21L30-3Z";
      form(g, body, tone(light ? 0.5 : 0.5, ink.wall), 0.65);
      inside(g, body, () => (plate(g, -31, -11, 62, 9, 0, wash(ink.teal, 0.76), 0), plate(g, -31, -12.6, 62, 1.2, 0, wash(ink.yellow, 0.9), 0)));
      draw(g, body, 0.65);
      plate(g, -27, -27, 54, 2.2, 1, tone(light ? 0.5 : 0.44, ink.stone), 0.45);
      if (!light) glow(g, 0, -17, 38, ink.lamp, 0.26);
      for (const u of [-26, -8, 2, 20]) plate(g, u, -21.6, 6.4, 7, 0.8, light ? "#e4f4fb" : `rgb(${ink.lamp})`, 0.45);
      for (const u of [-18, 11]) plate(g, u, -22, 7.4, 18.4, 0.6, light ? "#eef8fb" : "#fff0c6", 0.5);
      for (const u of [-23.4, -5, 4.6, 22.6]) disc(g, u, -16.6, 1.6, light ? tone(0.6, ink.line) : dark, 0);
      for (const u of [-22, -14, 14, 22]) disc(g, u, -1.8, 2, dark, 0.35);
      if (i === 0) label(g, "main", 0, -7.4, 4, "#fff");
      if (i === cars - 1) (lamp(g, 30, -8, 1.3, ink.yellow, 1, 14), plate(g, 27, -21.6, 3, 7, 0.4, light ? "#e4f4fb" : `rgb(${ink.lamp})`, 0.4));
    });
  };
  const CROSS = 1290;
  const signalPost = (g: Pen, x: number, y: number, s: number, blink: number) =>
    at(g, x, y, s, () => {
      plate(g, -1.4, -40, 2.8, 40, 0.5, white, 0.5);
      for (let v = -34; v < -2; v += 8) plate(g, -1.4, v, 2.8, 4, 0, dark, 0);
      for (const a of [-0.7, 0.7]) at(g, 0, -40, 1, () => {
        plate(g, -9, -1.8, 18, 3.6, 0.4, wash(ink.yellow, 0.95), 0.5);
        for (const u of [-6, 3]) plate(g, u, -1.8, 3, 3.6, 0, dark, 0);
      }, a);
      plate(g, -7, -30, 14, 6.4, 3, dark, 0.5);
      lamp(g, -3.4, -26.8, 2.1, ink.red, blink > 0 ? 1 : 0.12, 12);
      lamp(g, 3.4, -26.8, 2.1, ink.red, blink < 0 ? 1 : 0.12, 12);
    });
  const person = (g: Pen, x: number, y: number, s: number, top: Rgb, low: Rgb, hair: string, bag?: Rgb) =>
    at(g, x, y, s, () => {
      draw(g, "M-1.4-7L-1.4 0M1.4-7L1.4 0", 1.5, light ? "#f0cba8" : "#c9a48a");
      draw(g, "M-1.4-1L-1.4 0M1.4-1L1.4 0", 2.2, dark);
      form(g, "M-3.8-5L-2.6-10L2.6-10L3.8-5Z", wash(low, 0.8), 0.4);
      form(g, "M-3.2-9C-3.6-14-2.4-15.4 0-15.4C2.4-15.4 3.6-14 3.2-9Z", wash(top, 0.7), 0.45);
      disc(g, 0, -18, 2.8, light ? "#f0cba8" : "#c9a48a", 0.4);
      form(g, "M-3.2-17C-3.8-22 3.8-22 3.2-17C2.6-15.6-2.6-15.6-3.2-17Z", hair, 0.4);
      if (bag) (plate(g, -2.8, -14.4, 5.6, 5.8, 1.2, wash(bag, 0.86), 0.45), draw(g, "M-2.8-11.4L2.8-11.4", 0.4));
    });
  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, 140);
        G.addColorStop(0, tone(light ? 0.62 : 0.3, ink.sky));
        G.addColorStop(0.6, tone(light ? 0.3 : 0.4, light ? ink.sky : ink.dusk));
        G.addColorStop(1, tone(light ? 0.5 : 0.5, ink.dusk));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 240);
        if (!light) {
          stars(c, 150);
          glow(c, 1012, 40, 40, [255, 246, 220], 0.24);
          disc(c, 1012, 40, 8, tone(0.94, [255, 246, 220]), 0);
        }
        tower(c, 1180, 126, 150, 104, 3);
        tower(c, 1300, 128, 118, 66, 8);
        tower(c, 1060, 128, 96, 42, 12);
        // The sea, and a headland with a small lighthouse.
        c.fillStyle = tone(light ? 0.52 : 0.46, ink.sea);
        c.fillRect(SCENE.left, 118, SCENE.width, 60);
        for (let i = 0; i < 26; i++) draw(c, `M${900 + ((i * 97) % 420)} ${121 + ((i * 7) % 16)}l${6 + ((i * 5) % 12)} 0`, 0.7, light ? "rgba(255,255,255,.8)" : "rgba(210,220,255,.34)");
        form(c, "M880 120C910 108 950 106 984 112C1004 115 1020 118 1034 120Z", tone(light ? 0.4 : 0.36, ink.leaf), 0);
        // The hill, with houses all the way up.
        form(c, "M1230 172C1262 140 1300 116 1344 96C1380 80 1420 72 1450 70L1450 180L1230 180Z", tone(light ? 0.42 : 0.38, ink.leaf), 0.5);
        for (const [x, y, r] of [[1420, 74, 13], [1440, 76, 15], [1376, 92, 11], [1336, 106, 11], [1300, 122, 9]]) tree(c, x, y, r, x);
        house(c, 1396, 92, 24, 14, ink.roof, 3, 0.86);
        house(c, 1424, 98, 24, 15, ink.tile, 9, 0.9);
        house(c, 1352, 110, 25, 14, ink.tile, 5, 0.9);
        tree(c, 1390, 112, 11, 71);
        house(c, 1318, 128, 24, 14, ink.roof, 6, 0.94);
        house(c, 1382, 124, 30, 17, ink.roof, 7);
        house(c, 1420, 130, 28, 18, ink.roof, 21);
        for (const [x, y, r] of [[1352, 132, 10], [1414, 134, 10], [1298, 140, 9]]) tree(c, x, y, r, x + 1);
        house(c, 1346, 150, 32, 18, ink.tile, 14);
        house(c, 1398, 152, 34, 18, ink.tile, 11);
        // The bank under the line, and the line.
        form(c, "M700 156L1444 150L1444 236L700 236Z", tone(light ? 0.46 : 0.38, ink.grass), 0.5);
        const q = seeded(5);
        for (let i = 0; i < 90; i++) {
          const x = 880 + q() * 560;
          draw(c, `M${x.toFixed(0)} ${(168 + q() * 6).toFixed(0)}l${((q() - 0.5) * 2).toFixed(1)} -${(2 + q() * 3).toFixed(1)}`, 0.6, tone(light ? 0.7 : 0.54, ink.leaf));
        }
        plate(c, 700, RAIL - 1, 744, 5, 0, tone(light ? 0.4 : 0.36, ink.stone), 0);
        for (let x = 860; x < 1444; x += 7) plate(c, x, RAIL, 3, 2.4, 0.2, tone(light ? 0.7 : 0.5, ink.wood), 0);
        draw(c, `M700 ${RAIL}L1444 ${RAIL}`, 1.1);
        // The station. Everybody has been here.
        at(c, 1040, RAIL - 1, 1, () => {
          plate(c, -40, -5, 84, 6, 0.4, tone(light ? 0.36 : 0.36, ink.stone), 0.5);
          draw(c, "M-40-4L44-4", 1, wash(ink.yellow, 0.9));
          for (const dx of [-28, 0, 28]) plate(c, dx - 1.2, -30, 2.4, 25, 0.3, white, 0.45);
          plate(c, -26, -25, 26, 20, 0.3, tone(light ? 0.34 : 0.4, ink.wall), 0.45);
          plate(c, -22, -20, 7, 6, 0.4, pane, 0.4);
          plate(c, -12, -20, 7, 15, 0.4, tone(0.6, ink.wood), 0.4);
          form(c, "M-38-29L-32-36L36-36L42-29Z", wash(ink.tile, 0.62), 0.55);
          for (let u = -34; u < 40; u += 4) draw(c, `M${u} -29l1-7`, 0.25);
          plate(c, 6, -24, 27, 8.4, 0.8, white, 0.55);
          plate(c, 6, -17.4, 27, 1.8, 0, wash(ink.teal, 0.8), 0);
          label(c, "localhost", 19.5, -20.6, 4.3);
          plate(c, 8, -10, 16, 1.6, 0.4, wash(ink.teal, 0.8), 0.4);
          draw(c, "M10-8.4L10-5M22-8.4L22-5", 0.7);
          if (!light) for (const dx of [-14, 20]) lamp(c, dx, -28.4, 1.4, ink.lamp, 1, 16);
        });
        for (const [x, y, r] of [[968, 160, 14], [986, 160, 10], [1108, 160, 9]]) tree(c, x, y, r, x + 5, 0.6);
        // The street this side: a wall, a road, and the way over the line.
        form(c, `M${CROSS - 16} ${RAIL + 1}L${CROSS + 18} ${RAIL + 1}L${CROSS + 44} 236L${CROSS - 40} 236Z`, tone(light ? 0.26 : 0.3, ink.stone), 0);
        plate(c, 700, STREET + 6, 744, 60, 0, tone(light ? 0.26 : 0.3, ink.stone), 0);
        for (let x = 900; x < 1440; x += 30) plate(c, x, STREET + 15, 15, 1.4, 0, light ? "#fff" : "rgba(255,255,255,.3)", 0);
        draw(c, `M700 ${STREET + 6}L1444 ${STREET + 6}`, 0.5);
        for (const [x1, x2] of [[1118, 1240], [1346, 1444]]) {
          plate(c, x1, STREET - 9, x2 - x1, 15, 0.4, tone(light ? 0.34 : 0.36, ink.stone), 0.5);
          for (let v = 0; v < 3; v++) for (let x = x1 + (v % 2) * 6; x < x2; x += 12) draw(c, `M${x} ${STREET - 9 + v * 5}l0 5`, 0.3);
          plate(c, x1 - 1, STREET - 11, x2 - x1 + 2, 2.6, 0.6, tone(light ? 0.46 : 0.46, ink.stone), 0.45);
        }
        cat(c, 1160, STREET - 11, 0.78, ink.ginger);
        vending(c, 1364, STREET + 7, 0.86);
        // Two on the way home, and one who is late.
        person(c, 1196, STREET + 12, 1.04, ink.wall, ink.roof, light ? "#5b4438" : "#7a6460", ink.red);
        person(c, 1208, STREET + 12, 0.98, ink.wall, ink.roof, light ? "#2f3344" : "#4a5070", ink.teal);
        bicycle(c, 1412, STREET + 13, 0.8);
        draw(c, `M${1410} ${STREET - 7}L${1408} ${STREET + 3}`, 1.8, light ? tone(0.7, ink.roof) : tone(0.6, ink.roof));
        person(c, 1409, STREET - 0.4, 0.94, ink.pink, ink.roof, light ? "#7a4c34" : "#8f6a56");
        for (const [x, top] of POLES) pole(c, x, top, x === 1086 ? RAIL - 1 : STREET + 6);
        c.strokeStyle = light ? tone(0.72, ink.line) : tone(0.56, ink.line);
        c.lineWidth = 0.7;
        for (let s = 0; s < 3; s++) for (const side of [1, -1]) {
          c.beginPath();
          for (let i = 0; i <= 16; i++) c.lineTo(...wire(s, side, i / 16));
          c.stroke();
        }
        haze(c, 1180, 160, 120, 8, 0, tone(light ? 0.1 : 0.36, light ? ink.dusk : ink.lamp), 0.24);
        signalPost(c, CROSS - 26, STREET + 7, 0.94, 0);
        signalPost(c, CROSS + 30, STREET + 7, 0.94, 0);
        fadeScene(c, fadeLeft, 192);
      }),
    );
  const move = (g: Pen, t: number) => {
    const turn = t / PERIOD;
    // The train: it comes, it stops at the station, it goes on. Twice a minute.
    const v = moving ? (turn * 2) % 1 : 0.4;
    const ease = (u: number) => 1 - (1 - u) ** 3;
    const x = v < 0.25 ? 780 + ease(v / 0.25) * 232 : v < 0.5 ? 1012 : v < 0.86 ? 1012 + ((v - 0.5) / 0.36) ** 2.2 * 500 : 1600;
    const near = moving && v > 0.42 && v < 0.84;
    g.save();
    g.beginPath();
    g.rect(880, 120, 560, 46);
    g.clip();
    if (v < 0.86) {
      const away = Math.max(0, Math.min(1, (x - 860) / 110));
      g.globalAlpha = away;
      train(g, x - 4, 2);
      g.globalAlpha = 1;
    }
    g.restore();
    // Both gates of the crossing.
    const down = near ? Math.min(1, (v - 0.42) / 0.05, (0.84 - v) / 0.04) : 0;
    for (const side of [-1, 1]) {
      const px = side < 0 ? CROSS - 26 : CROSS + 30;
      if (near) for (const dx of [-3.4, 3.4]) lamp(g, px + dx * 0.94, STREET + 7 - 26.8 * 0.94, 2.1, ink.red, Math.sin(t * 7 + dx) > 0 ? 1 : 0.1, 13);
      at(g, px, STREET - 3, side < 0 ? 1 : -1, () => {
        plate(g, 0, -1, 30, 2, 0.6, wash(ink.yellow, 0.95), 0.4);
        for (let u = 4; u < 28; u += 8) plate(g, u, -1, 4, 2, 0, dark, 0);
      }, side * (1 - down) * 1.36);
    }
    PERCH.slice(0, settled).forEach(([span, side, u], i) => {
      const [bx, by] = wire(span, side, u);
      const hop = moving ? Math.max(0, Math.sin(turn * TAU * 9 + i * 2.3) - 0.93) * 40 : 0;
      bird(g, bx, by, 0.82, i, hop);
    });
    if (!light) for (let i = 0; i < 8; i++) lamp(g, 1130 + ((i * 41) % 150) + Math.sin(turn * TAU * 3 + i) * 6, 168 + Math.sin(turn * TAU * 4 + i * 2) * 5, 0.8, ink.yellow, Math.max(0, Math.sin(turn * TAU * 12 + i * 1.8)), 7);
    if (!moving) return;
    const p = (turn * 1.5 + 0.2) % 1;
    if (p < 0.5) {
      const w = p / 0.5;
      g.globalAlpha = Math.min(1, w * 8, (1 - w) * 8);
      plane(g, 1400 - w * 420, 96 - Math.sin(w * 5) * 16 - w * 20, 0.6, Math.PI + Math.cos(w * 5) * 0.2);
      g.globalAlpha = 1;
    }
  };

  const leafy = (g: Pen, x: number, y: number, r: number, turn: number) => at(g, x, y, r / 5, () => form(g, "M0 0C-4-1-6-4-4-7C-2-7-1-6 0-5C1-6 2-7 4-7C6-4 4-1 0 0Z", tone(light ? 0.62 : 0.54, ink.leaf), 0.35), turn);
  const bloom = (g: Pen, x: number, y: number, r: number, colour: Rgb) => {
    disc(g, x, y, r, wash(colour, 0.72), 0.45);
    for (let i = 0; i < 5; i++) at(g, x, y, 1, () => draw(g, `M0 ${-r * 0.3}L0 ${-r * 0.96}`, 0.6, light ? "#fff" : white), (i / 5) * TAU);
    disc(g, x, y, r * 0.34, white, 0);
    disc(g, x, y, r * 0.14, wash(ink.yellow, 1), 0);
  };
  const sunflower = (g: Pen, x: number, y: number, h: number, lean: number) => {
    draw(g, `M${x} ${y}Q${x} ${y - h * 0.6} ${x + lean} ${y - h}`, 1.5, tone(light ? 0.7 : 0.6, ink.leaf));
    leafy(g, x + lean * 0.2, y - h * 0.34, 6, 1.3);
    leafy(g, x + lean * 0.36, y - h * 0.52, 5.4, -1.3);
    at(g, x + lean, y - h, h / 36, () => {
      for (let i = 0; i < 14; i++) at(g, 0, 0, 1, () => form(g, "M0-3C-2-5-1.4-8.6 0-10C1.4-8.6 2-5 0-3Z", wash(ink.yellow, 0.92), 0.35), (i / 14) * TAU);
      disc(g, 0, 0, 4.4, wash(ink.wood, 1), 0.5);
      for (let i = 0; i < 9; i++) disc(g, Math.cos(i * 2.4) * Math.sqrt(i) * 1.2, Math.sin(i * 2.4) * Math.sqrt(i) * 1.2, 0.4, dark, 0);
    });
  };
  const riceBall = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      form(g, "M-6.6-1C-7.4-3-2-11 0-11C2-11 7.4-3 6.6-1C6-.2-6-.2-6.6-1Z", white, 0.55);
      form(g, "M-2.8-4.6L2.8-4.6L3-.3L-3-.3Z", dark, 0.3);
    });
  return worldCostume(look, {
    period: PERIOD,
    avatarMargin: "0 10px 0 8px",
    scene: { still, movesIn: { x: 870, y: 0, w: 570, h: 192 }, move },
    fromHeader: {
      area: { x: 578, y: 0, w: 92, h: 50 },
      still: (g) => {
        // Wind chimes. Each one says something when the wind asks.
        for (const [x, y, colour, word, turn] of [[602, 8, ink.teal, "ping", 0.14], [642, 4, ink.pink, "pong", 0.08]] as const) {
          draw(g, `M${x} 0L${x} ${y}`, 0.7);
          form(g, `M${x - 9} ${y + 11}C${x - 11} ${y + 3} ${x - 5} ${y} ${x} ${y}C${x + 5} ${y} ${x + 11} ${y + 3} ${x + 9} ${y + 11}Z`, light ? `rgba(${colour},.3)` : `rgba(${colour},.36)`, 0.65);
          draw(g, `M${x - 7} ${y + 8}C${x - 7.6} ${y + 4} ${x - 5} ${y + 2.4} ${x - 3} ${y + 2}`, 1, "rgba(255,255,255,.95)");
          disc(g, x + 3, y + 6.6, 1.7, wash(colour, 0.9), 0);
          draw(g, `M${x} ${y + 3}L${x} ${y + 15}`, 0.5);
          disc(g, x, y + 13, 1.3, wash(ink.yellow, 1), 0.35);
          at(g, x, y + 15, 1, () => (plate(g, -4.2, 0, 8.4, 19, 0.4, white, 0.5), plate(g, -4.2, 15, 8.4, 4, 0.3, wash(colour, 0.6), 0), at(g, 0, 7.6, 1, () => label(g, word, 0, 0, 4.4), Math.PI / 2)), turn);
        }
      },
    },
    cards: {
      half: 21, tall: 36,
      things: [(g, x, on, since) => cat(g, x + 2, 0.4, 1.06, ink.ginger, on, since), (g, x, on, since) => vending(g, x - 2, 0.4, 0.98, on, since), (g, x, on, since) => bicycle(g, x, 0.4, 1.04, on, since), fan, noodles],
      edge: (g, box, x, i) => {
        // Grass in the joints, and daisies.
        const q = seeded(i * 19 + 4);
        const way = x > box.w / 2 ? -1 : 1;
        for (let k = 0; k < 12; k++) {
          const [dx, h] = [way * (24 + q() * 36), 3 + q() * 4.4];
          if (k % 5 === 0) {
            draw(g, `M${(x + dx).toFixed(1)} .4l0 -${h.toFixed(1)}`, 0.6, tone(0.6, ink.leaf));
            for (let p = 0; p < 6; p++) disc(g, x + dx + Math.cos((p / 6) * TAU) * 1.4, -h + Math.sin((p / 6) * TAU) * 1.4, 0.9, white, 0.25);
            disc(g, x + dx, -h, 0.9, wash(ink.yellow, 1), 0);
          } else draw(g, `M${(x + dx).toFixed(1)} .4q0-${(h * 0.6).toFixed(1)} ${((q() - 0.5) * 4).toFixed(1)} -${h.toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, q() < 0.6 ? ink.leaf : ink.grass));
        }
      },
    },
    tile: (g, box, i) => {
      // Morning glory has found the corner.
      const r = box.r;
      const d = `M0 ${r + 16}C-3 ${r + 6} 3 ${r} 0 ${r * 0.7}C2 0 ${r * 0.7} -2 ${r} 0C${r + 8} 3 ${r + 14} -3 ${r + 24} 0`;
      draw(g, d, 1.2, tone(light ? 0.7 : 0.56, ink.leaf));
      for (const [x, y, a, s] of [[-0.6, r + 11, -1.1, 5], [1, r + 3, 1.2, 4.4], [r * 0.5, 0.6, -0.4, 5], [r + 6, 1.4, 2.6, 4.6], [r + 13, -0.4, 0.2, 4.8], [r + 22, 0, 1.2, 4]]) leafy(g, x, y, s, a);
      bloom(g, r * 0.24, r * 0.3, 4.4, [ink.roof, ink.pink, ink.teal][i % 3]);
      bloom(g, r + 17, 0.4, 3.2, [ink.pink, ink.teal, ink.roof][i % 3]);
    },
    button: (g, x) => bird(g, x + 3, 0, 0.8, 1),
    bar: (g, x, big, i) => {
      if (i % 2) riceBall(g, x, 0.4, big ? 0.86 : 0.62);
      else for (const [k, dx] of [-8, 0, 9].entries()) if (big || k < 2) bird(g, x + dx, 0.2, big ? 0.9 : 0.72, k + i);
    },
    avatar: (g) => cat(g, 1, -16.4, 0.92, ink.ginger),
    rule: (g, w, q, i) => {
      // The line that runs along the coast, and the small train that is always nearly there.
      draw(g, `M4 2L${w - 4} 2`, 1.1);
      for (let x = 6; x < w - 5; x += 6) plate(g, x, 2.6, 2.8, 2, 0.2, tone(light ? 0.56 : 0.5, ink.wood), 0);
      const x = w * (0.3 + q() * 0.36);
      for (let k = 0; k < 2; k++) at(g, x + k * 31, 1.4, 0.48, () => {
        plate(g, -30, -25, 60, 22, 3, tone(light ? 0.44 : 0.5, ink.wall), 1);
        plate(g, -30, -12, 60, 8, 0, wash([ink.teal, ink.tile, ink.roof][i % 3], 0.8), 0.6);
        for (const u of [-25, -10, 5, 18]) plate(g, u, -21.4, 9, 7.4, 1, light ? "#e4f4fb" : `rgb(${ink.lamp})`, 0.7);
        for (const u of [-20, -12, 12, 20]) disc(g, u, -1.4, 2.4, dark, 0.5);
      });
      for (const u of [0.1, 0.88]) {
        const px = w * u;
        draw(g, `M${px} 2l0 -13M${px - 4} -9l8 0M${px - 3} -6.6l6 0`, 0.9);
      }
      g.strokeStyle = line;
      g.lineWidth = 0.4;
      g.beginPath();
      g.moveTo(w * 0.1, -9.4);
      g.quadraticCurveTo(w * 0.49, -1, w * 0.88, -9.4);
      if (w < 200) g.stroke();
    },
    ring: (g, R, share) => {
      // A station clock: its hand is where the reader is.
      const top = -Math.PI / 2;
      const wide = R > 24 ? 8 : 5.6;
      const band = (from: number, to: number, colour: string) => {
        g.beginPath();
        g.arc(0, 0, R + 1.6, from, to);
        g.arc(0, 0, R + 1.6 - wide, to, from, true);
        g.fillStyle = colour;
        g.fill();
      };
      band(0, TAU, white);
      if (share > 0.01) band(top, top + TAU * Math.min(0.999, share), wash(ink.teal, 0.66));
      for (const [r, lw] of [[R + 2.4, 1.6], [R + 1.6 - wide, 0.6]]) {
        g.strokeStyle = line;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      const n = R > 24 ? 60 : 24;
      for (let i = 0; i < n; i++) {
        const long = i % 5 === 0;
        at(g, 0, 0, 1, () => draw(g, `M0 ${-R - 1}l0 ${long ? wide * 0.5 : wide * 0.26}`, long ? 1.3 : 0.5, light ? line : dark), (i / n) * TAU);
      }
      at(g, 0, 0, 1, () => (draw(g, `M0 ${-R - 1}L0 ${-R - 1 + wide}`, 2, wash(ink.red, 1)), disc(g, 0, -R - 1 + wide, 1.7, wash(ink.red, 1), 0)), share * TAU);
    },
    tools: (g, R) => {
      // A bicycle wheel, its mudguard and a bell.
      g.strokeStyle = dark;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, R + 1.6, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? "#fff" : white;
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(0, 0, R + 0.4, 0, TAU);
      g.stroke();
      for (const [w, colour] of [[4.4, line], [3.2, wash(ink.teal, 0.9)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, R + 6, Math.PI * 1.06, Math.PI * 1.86);
        g.stroke();
      }
      at(g, (R + 6) * 0.88, -(R + 6) * 0.5, 1, () => (lamp(g, 0, 0, 3, ink.yellow, 1, 14), disc(g, 0, 0, 3, wash(ink.yellow, 0.95), 0.55)));
      disc(g, (R + 1.6) * -0.7, (R + 1.6) * 0.7, 1.4, white, 0.4);
    },
    footer: (g, { right, field }) => {
      // Left: the corner shop's wall. Right: a house, its washing, and the poles.
      plate(g, -4, -20, 104, 21, 0.4, tone(light ? 0.3 : 0.34, ink.stone), 0.6);
      for (let v = 0; v < 4; v++) for (let x = (v % 2) * 8; x < 100; x += 16) draw(g, `M${x} ${-20 + v * 5.4}l0 5.4M-4 ${-20 + v * 5.4}L100 ${-20 + v * 5.4}`, 0.35);
      plate(g, -4, -23, 106, 3.4, 0.6, tone(light ? 0.42 : 0.44, ink.stone), 0.55);
      cat(g, 62, -23, 1.1, ink.ginger);
      cat(g, 26, -23, 0.9, ink.stone);
      vending(g, 122, 0, 1.24);
      bicycle(g, 166, 0, 1.16);
      sunflower(g, 200, 0, 38, 4);
      sunflower(g, 211, 0, 29, 5);
      const x = right(1346);
      const tall = [right(1196), right(1432)] as const;
      for (const px of tall) pole(g, px, -96, 0, 0.92);
      g.strokeStyle = tone(0.7, ink.line);
      g.lineWidth = 0.7;
      const hang = (u: number, dy: number): readonly [number, number] => [tall[0] + (tall[1] - tall[0]) * u, -90 + dy + 15 * 4 * u * (1 - u)];
      for (const dy of [0, 8]) {
        g.beginPath();
        for (let i = 0; i <= 20; i++) g.lineTo(...hang(i / 20, dy));
        g.stroke();
      }
      for (const [i, u] of [0.2, 0.25, 0.42, 0.7, 0.75].entries()) bird(g, ...hang(u, 0), 1, i);
      // The house: a door that slides, a porch, and a roof of tiles.
      plate(g, x - 34, -27, 68, 27, 0, tone(light ? 0.36 : 0.4, ink.wall), 0.6);
      for (const dx of [-29, -15, 5, 19]) {
        plate(g, x + dx, -21, 12, 17, 0.4, light ? tone(0.24, ink.sky) : `rgba(${ink.lamp},.86)`, 0.5);
        draw(g, `M${x + dx + 6} -21l0 17M${x + dx} -13l12 0`, 0.35);
      }
      plate(g, x - 40, -4, 80, 2.4, 0.4, wash(ink.wood, 0.8), 0.5);
      for (const dx of [-37, 36]) plate(g, x + dx - 1, -27, 2.4, 27, 0.2, wash(ink.wood, 0.9), 0.4);
      form(g, `M${x - 46} -26L${x - 26} -47L${x + 26} -47L${x + 46} -26Z`, wash(ink.roof, 0.7), 0.65);
      for (let u = -42; u < 44; u += 5) draw(g, `M${x + u} -26L${(x + u * 0.58).toFixed(1)} -47`, 0.35);
      for (const v of [-31, -36, -41]) draw(g, `M${x - 46 - (v + 26) * -0.95} ${v}L${x + 46 + (v + 26) * -0.95} ${v}`, 0.3);
      plate(g, x - 28, -49, 56, 3, 1, wash(ink.roof, 0.9), 0.5);
      // Two people who have nowhere to be.
      for (const [dx, colour, hair] of [[-8, ink.pink, light ? "#6a4636" : "#83665a"], [3, ink.teal, light ? "#2f3344" : "#4a5070"]] as const) {
        form(g, `M${x + dx - 3.4} -4C${x + dx - 3.8} -11 ${x + dx + 3.8} -11 ${x + dx + 3.4} -4Z`, wash(colour, 0.76), 0.45);
        draw(g, `M${x + dx - 1.4} -3l0 3M${x + dx + 1.4} -3l0 3`, 1.4, light ? "#f0cba8" : "#c9a48a");
        disc(g, x + dx, -12.6, 2.8, light ? "#f0cba8" : "#c9a48a", 0.4);
        form(g, `M${x + dx - 3} -12.4C${x + dx - 3.4} -17 ${x + dx + 3.4} -17 ${x + dx + 3} -12.4C${x + dx + 1.4} -14 ${x + dx - 1.4} -14 ${x + dx - 3} -12.4Z`, hair, 0.35);
      }
      // Washing on a line.
      const y = -24;
      const [a, b] = [right(1226), right(1294)];
      for (const px of [a, b]) draw(g, `M${px} 0L${px} ${y - 3}`, 1.2, wash(ink.wood, 1));
      draw(g, `M${a} ${y}L${b} ${y}`, 0.7);
      form(g, `M${a + 6} ${y}l14 0l1 15l-16 0Z`, white, 0.5);
      form(g, `M${a + 26} ${y}l3 0q2 2.4 4 0l3 0l4 5l-3 2l-1.4-1.6l0 10l-9 0l0-10l-1.4 1.6l-3-2Z`, wash(ink.teal, 0.66), 0.5);
      label(g, "git", a + 31, y + 9, 3.4, "#fff");
      form(g, `M${a + 44} ${y}l3.4 0l0 7l2.6 2l-1 1.8l-5-2Z`, wash(ink.red, 0.8), 0.45);
      form(g, `M${a + 55} ${y}l7 0l0 11l-7 0Z`, wash(ink.yellow, 0.7), 0.45);
      for (const [dx, h] of [[1394, 40], [1406, 31], [1416, 44]]) sunflower(g, right(dx), 0, h, 4);
      signalPost(g, right(1168), 0, 1.16, 0);
      if (field) for (const [i, dx] of [-34, -25, -10].entries()) bird(g, field.x + field.w + dx, field.y + 0.2, 0.96, i + 1);
    },
    bars: (g, bar, i) => {
      // A tall day has a plant on its roof.
      const x = bar.x + bar.w / 2;
      form(g, `M${x - 3.6} ${bar.y - 4.4}L${x + 3.6} ${bar.y - 4.4}L${x + 2.6} ${bar.y}L${x - 2.6} ${bar.y}Z`, wash(ink.tile, 0.9), 0.4);
      for (const a of [-0.7, 0, 0.7]) leafy(g, x, bar.y - 4.4, 4.4, a);
      bloom(g, x, bar.y - 9, 2.4, [ink.pink, ink.roof, ink.yellow][i % 3]);
    },
    air: {
      count: 16, rounds: 1, rises: true,
      draw: (g, x, y, i, size, turn) => {
        const sway = x + Math.sin(turn * TAU * 4 + i) * 8;
        if (!light) return lamp(g, sway, y, 0.9 + size * 0.4, ink.yellow, 0.3 + 0.7 * Math.max(0, Math.sin(turn * TAU * 10 + i * 2)), 8);
        // A dandelion's seed.
        at(g, sway, y, 0.8 + size * 0.5, () => {
          draw(g, "M0 5L0-1", 0.5);
          for (let k = -3; k <= 3; k++) draw(g, `M0-1L${(k * 1.3).toFixed(1)} ${(-5 + Math.abs(k) * 0.7).toFixed(1)}`, 0.35);
          disc(g, 0, 5, 0.7, wash(ink.wood, 1), 0);
        }, Math.sin(turn * TAU * 3 + i) * 0.4);
      },
    },
  });
};
