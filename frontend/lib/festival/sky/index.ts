import { SCENE, backdrop } from "../backdrop";
import type { MakeCostume } from "../costume";
import { kit } from "../kit";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { fadeScene, worldCostume } from "../world";

const PERIOD = 60;
/** The tower in the middle has one floor for each finished post. */
export const FLOORS = 16;

function skyInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([62, 86, 116], [190, 212, 240]),
    sky: pick([112, 174, 226], [48, 66, 140]),
    dusk: pick([248, 196, 168], [122, 84, 164]),
    shell: pick([150, 172, 198], [120, 142, 184]),
    leaf: pick([92, 168, 112], [88, 176, 134]),
    teal: pick([26, 158, 168], [112, 236, 226]),
    coral: pick([232, 120, 88], [255, 160, 124]),
    gold: pick([222, 168, 60], [250, 212, 124]),
    lamp: [255, 232, 176],
  } satisfies Record<string, Rgb>;
}

/** A white city that floats over the clouds: terraces, gardens and wind. Each finished post builds one more floor of its tower. */
export const sky: MakeCostume = (look, moving) => {
  const { light, tone, finished } = look;
  const ink = skyInks(look);
  const { line, wash, form, draw, inside, disc, plate, at, lamp, label } = kit(look, ink.line);
  const { aside, stamp, fadeLeft, cloud, stars } = backdrop(look);
  const white = light ? "#ffffff" : tone(0.62, [196, 212, 240]);
  const shade = light ? tone(0.2, ink.shell) : tone(0.36, ink.shell);
  const glass = light ? tone(0.36, ink.teal) : `rgb(${ink.lamp})`;
  const built = Math.min(FLOORS, finished);

  const bush = (g: Pen, x: number, y: number, r: number, colour: Rgb = ink.leaf) => {
    for (const [a, b, k, c] of [[-0.7, -0.6, 0.8, 0.62], [0.7, -0.6, 0.8, 0.7], [0, -1.1, 1, 0.52]]) disc(g, x + a * r, y + b * r, k * r, wash(colour, c), 0);
  };
  const tree = (g: Pen, x: number, y: number, r: number, colour: Rgb = ink.leaf) => {
    draw(g, `M${x} ${y}L${x} ${y - r * 1.6}`, Math.max(0.7, r * 0.26), tone(0.6, ink.shell));
    bush(g, x, y - r * 1.3, r, colour);
  };
  const vines = (g: Pen, x: number, y: number, count: number, wide: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) {
      const [a, h] = [x + (i / (count - 1) - 0.5) * wide, 3 + q() * 8];
      draw(g, `M${a.toFixed(1)} ${y}l0 ${h.toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, ink.leaf));
      disc(g, a, y + h, 0.9, tone(light ? 0.6 : 0.5, i % 4 ? ink.leaf : ink.coral), 0);
    }
  };

  // ── What stands on cards ──
  type Awake = (g: Pen, x: number, y: number, s: number, on: number, since: number) => void;
  /** A round gardener on one wheel, with a watering can. */
  const gardener: Awake = (g, x, y, s, on, since) =>
    at(g, x + Math.sin(since * 1.6) * 3 * on, y, s, () => {
      disc(g, 0, -3.6, 3.6, tone(light ? 0.6 : 0.3, ink.shell), 0.6);
      disc(g, 0, -3.6, 1.3, white, 0.4);
      form(g, "M-7-8C-7-15-4-17 0-17C4-17 7-15 7-8C5-5.6-5-5.6-7-8Z", white, 0.65);
      form(g, "M2.4-16.8C5.4-16 7-13.4 7-8C6.2-7 5-6.4 3.4-6.2C4.2-10 4-14 2.4-16.8Z", shade, 0);
      disc(g, 0, -11.4, 1.7, wash(ink.leaf, 0.7), 0.4);
      plate(g, -6.4, -25.6, 12.8, 8, 3.8, white, 0.65);
      plate(g, -4.6, -24, 9.6, 4.8, 2.4, light ? tone(0.8, ink.line) : "#0e1626", 0.4);
      for (const dx of [-1.8, 2.2]) disc(g, dx, -21.6, 0.95, `rgb(${light ? [140, 236, 232] : ink.teal})`, 0);
      draw(g, "M0-25.6L0-28.4", 0.8);
      bush(g, 0, -28, 1.6);
      const tip = 0.2 + on * 0.5;
      draw(g, "M6-13.4L11-12", 1.6);
      at(g, 12.6, -12, 1, () => {
        plate(g, -2.6, -2.6, 6, 5.4, 1, wash(ink.teal, 0.7), 0.55);
        draw(g, "M3.4-.6L8-3.4M-2.6-1.4C-5-2-5 2-2.6 1.6", 1);
        disc(g, 8.4, -3.6, 1, wash(ink.teal, 0.7), 0.4);
      }, tip);
      if (on) for (let i = 0; i < 5; i++) {
        const u = (since * 1.3 + i / 5) % 1;
        disc(g, 21 + (i % 3) * 1.4 + u * 1.6, -11 + u * u * 10, 0.6, `rgba(${ink.sky},${on * (1 - u)})`, 0);
      }
      tree(g, 21, 0, 2.4 + on * 0.5, ink.leaf);
      draw(g, "M-6-13C-9-12-9.4-9-8-7", 1.6);
    });
  const turbine: Awake = (g, x, y, s, on, since) =>
    at(g, x, y, s, () => {
      form(g, "M-7 0C-5-2.6 5-2.6 7 0Z", shade, 0.5);
      form(g, "M-1.3-1.4L-.7-22L.7-22L1.3-1.4Z", white, 0.55);
      at(g, 0, -22.4, 1, () => {
        for (let i = 0; i < 3; i++) at(g, 0, 0, 1, () => form(g, "M-.8 0C-2-4-1-9 .4-12C1.4-8 1.4-4 .8 0Z", white, 0.5), (i * TAU) / 3);
        disc(g, 0, 0, 1.5, wash(ink.coral, 0.8), 0.45);
      }, 0.4 + since * 3 * on);
      bush(g, -6, 0.4, 2);
      bush(g, 6.4, 0.4, 1.5);
      if (!light) lamp(g, 0, -22.4, 0.6, ink.coral, 1, 7);
    });
  /** A taxi with no wheels. */
  const pod: Awake = (g, x, y, s, on, since) => {
    const up = 2.4 + on * 6 + Math.sin(since * 2.2) * 1.2 * on;
    at(g, x, y, s, () => {
      disc(g, 0, 0, 11 - on * 3, `rgba(${light ? "60,90,130" : "0,0,0"},${0.16 - on * 0.06})`, 0, 1);
      at(g, 0, -up, 1, () => {
        glow(g, 0, 0, 13, ink.teal, 0.2 + on * 0.3);
        form(g, "M-14-4C-14-7-9-8-5-8.4C-3-13 5-14 9-9C13-8.4 15-7 15-4.4C15-1.4 9-.6 0-.6C-9-.6-14-1.4-14-4Z", white, 0.65);
        form(g, "M-3.4-8.2C-1.6-12 5-12.6 7.8-8.8C4-8-1-7.8-3.4-8.2Z", light ? tone(0.34, ink.teal) : `rgba(${ink.lamp},.8)`, 0.5);
        form(g, "M-14-4C-9-3 9-3 15-4.4C15-1.4 9-.6 0-.6C-9-.6-14-1.4-14-4Z", shade, 0.4);
        draw(g, "M-9-5.8L-5-6M10-6L12-5.8", 0.7, wash(ink.coral, 0.9));
        draw(g, "M-7-.4L7-.4", 1.4, `rgb(${ink.teal})`);
        lamp(g, 14.4, -4.8, 0.9, ink.lamp, 1, 8);
        label(g, "async", 1, -2.4, 2.6);
      });
    });
  };
  /** A small garden under glass; it flowers when somebody comes near. */
  const terrarium: Awake = (g, x, y, s, on) =>
    at(g, x, y, s, () => {
      if (!light) glow(g, 0, -10, 20, ink.teal, 0.24 + on * 0.2);
      form(g, "M-10-3C-12-14-6-22 0-22C6-22 12-14 10-3Z", light ? "rgba(255,255,255,.7)" : "rgba(150,230,240,.1)", 0);
      form(g, "M-9-3C-6-6 6-6 9-3Z", wash(ink.leaf, 0.7), 0.4);
      tree(g, 1, -4.4, 4.2 + on * 0.8);
      tree(g, -5, -4, 1.8);
      if (on) for (const [dx, dy, c] of [[-1.6, -11, ink.coral], [3.6, -12, ink.gold], [1, -15, ink.coral], [-5, -7.6, ink.gold], [5.6, -5, ink.coral]] as const) disc(g, dx, dy, 1.1 * on, wash(c, 0.95), 0);
      form(g, "M-10-3C-12-14-6-22 0-22C6-22 12-14 10-3Z", "rgba(255,255,255,.08)", 0.65);
      draw(g, "M-7.6-8C-8-13-5-17.6-2-19", 1, "rgba(255,255,255,.9)");
      form(g, "M-12 0L-11-3.4L11-3.4L12 0Z", white, 0.6);
      draw(g, "M-7-1.7L7-1.7", 0.8, `rgb(${ink.teal})`);
      draw(g, "M0-22L0-24M-1.4-24L1.4-24", 0.8);
    });
  /** A weather balloon on its line. */
  const balloon: Awake = (g, x, y, s, on, since) =>
    at(g, x, y, s, () => {
      const [dx, dy] = [Math.sin(since * 1.4) * 2.4 * on, -on * 5];
      plate(g, -4, -3, 8, 3, 1, shade, 0.5);
      draw(g, `M0-3C${dx * 0.3}-7 ${dx}-${9 - dy * 0.6} ${dx}-${11 - dy}`, 0.6);
      at(g, dx, dy, 1, () => {
        plate(g, -1.8, -13, 3.6, 2.6, 0.6, wash(ink.coral, 0.8), 0.45);
        draw(g, "M-1.4-13L-3.4-16M1.4-13L3.4-16", 0.5);
        form(g, "M0-15C-6-16-8.4-20-8.4-23C-8.4-28-4.6-31 0-31C4.6-31 8.4-28 8.4-23C8.4-20 6-16 0-15Z", white, 0.6);
        form(g, "M0-15C-3-17-3.4-20-3.4-23C-3.4-28-2-31 0-31C2-31 3.4-28 3.4-23C3.4-20 3-17 0-15Z", wash(ink.teal, 0.56), 0.4);
      });
    });

  // ── The city ──
  /** A disc in the air with its machinery below and a rim of green above. */
  const terrace = (g: Pen, x: number, y: number, r: number, seed: number, name?: string) => {
    const k = r / 40;
    if (!light) glow(g, x, y + 12 * k, r * 0.9, ink.teal, 0.3);
    form(g, `M${x - r * 0.8} ${y + 2}C${x - r * 0.6} ${y + 13 * k} ${x - r * 0.2} ${y + 17 * k} ${x} ${y + 30 * k}C${x + r * 0.2} ${y + 17 * k} ${x + r * 0.6} ${y + 13 * k} ${x + r * 0.8} ${y + 2}Z`, shade, 0.55);
    draw(g, `M${x - r * 0.5} ${y + 9 * k}C${x - r * 0.2} ${y + 13 * k} ${x + r * 0.2} ${y + 13 * k} ${x + r * 0.5} ${y + 9 * k}`, 1, `rgba(${ink.teal},.9)`);
    plate(g, x - r, y - 1.4, r * 2, 5.4, 2.7, white, 0.6);
    const q = seeded(seed);
    for (let u = -r + 5; u < r - 3; u += 5 + q() * 5) bush(g, x + u, y - 1, 1.6 + q() * 1.6, q() < 0.86 ? ink.leaf : ink.coral);
    vines(g, x - r * 0.72, y + 3.6, 5, r * 0.4, seed + 1);
    vines(g, x + r * 0.7, y + 3.6, 5, r * 0.4, seed + 2);
    if (name) {
      plate(g, x - name.length * 1.5 - 2, y + 5.6 * Math.max(1, k), name.length * 3 + 4, 6, 1.4, light ? tone(0.82, ink.line) : tone(0.16, ink.sky), 0.45);
      label(g, name, x, y + 5.6 * Math.max(1, k) + 3.1, 4.2, light ? "#f2fbff" : `rgb(${ink.teal})`);
    }
  };
  /** A slim white tower with bands of glass, and a garden on its shoulder. */
  const needle = (g: Pen, x: number, y: number, h: number, w: number, bands: number) => {
    const d = `M${x - w} ${y}C${x - w * 0.6} ${y - h * 0.4} ${x - w * 0.7} ${y - h * 0.7} ${x - w * 0.12} ${y - h}L${x + w * 0.12} ${y - h}C${x + w * 0.7} ${y - h * 0.7} ${x + w * 0.6} ${y - h * 0.4} ${x + w} ${y}Z`;
    form(g, d, white, 0.6);
    inside(g, d, () => {
      g.fillStyle = light ? "rgba(60,90,140,.13)" : "rgba(6,12,40,.34)";
      g.fillRect(x + w * 0.16, y - h, w, h);
      for (let i = 0; i < bands; i++) {
        const v = y - h * (0.12 + (i / bands) * 0.78);
        if (!light) glow(g, x, v, 7, ink.lamp, 0.22);
        g.fillStyle = glass;
        g.fillRect(x - w, v, w * 2, h * 0.035);
      }
    });
    draw(g, `M${x} ${y - h}L${x} ${y - h - 8}`, 0.7);
    lamp(g, x, y - h - 8.4, 0.9, ink.coral, 1, 9);
  };
  const greenhouse = (g: Pen, x: number, y: number, r: number) => {
    const d = `M${x - r} ${y}C${x - r} ${y - r * 1.3} ${x + r} ${y - r * 1.3} ${x + r} ${y}Z`;
    if (!light) glow(g, x, y - r * 0.4, r * 1.5, ink.lamp, 0.34);
    form(g, d, light ? "rgba(236,250,252,.9)" : tone(0.4, ink.teal), 0);
    inside(g, d, () => {
      for (const [u, k] of [[-0.5, 0.26], [0, 0.4], [0.5, 0.3]]) tree(g, x + u * r, y, r * k);
    });
    form(g, d, "rgba(255,255,255,.12)", 0.6);
    draw(g, `M${x} ${y - r * 0.98}L${x} ${y}M${x - r * 0.88} ${y - r * 0.5}L${x + r * 0.88} ${y - r * 0.5}M${x} ${y - r * 0.98}C${x - r * 0.5} ${y - r * 0.8} ${x - r * 0.52} ${y - r * 0.2} ${x - r * 0.52} ${y}M${x} ${y - r * 0.98}C${x + r * 0.5} ${y - r * 0.8} ${x + r * 0.52} ${y - r * 0.2} ${x + r * 0.52} ${y}`, 0.4);
  };
  const waterfall = (g: Pen, x: number, y: number, h: number, w: number) => {
    const G = g.createLinearGradient(0, y, 0, y + h);
    const bright = light ? "255,255,255" : "180,216,255";
    G.addColorStop(0, `rgba(${bright},.95)`);
    G.addColorStop(1, `rgba(${bright},0)`);
    form(g, `M${x - w / 2} ${y}L${x + w / 2} ${y}C${x + w} ${y + h * 0.4} ${x + w} ${y + h * 0.8} ${x + w * 1.3} ${y + h}L${x - w * 1.3} ${y + h}C${x - w} ${y + h * 0.8} ${x - w} ${y + h * 0.4} ${x - w / 2} ${y}Z`, G, 0);
  };
  /** The tower that is still being built: a floor for every finished post, and a crane while there is one to come. */
  const TOWER = { x: 1200, y: 132, each: 6.2 };
  const tower = (g: Pen) => {
    const { x, y, each } = TOWER;
    for (let i = 0; i < built; i++) {
      const w = 13 - i * 0.44;
      const v = y - i * each;
      if (!light) glow(g, x, v - 3, w + 6, ink.lamp, 0.2);
      plate(g, x - w + 1.6, v - each + 1, w * 2 - 3.2, each, 0.6, glass, 0.4);
      for (let u = -w + 5; u < w - 3; u += 4.2) draw(g, `M${(x + u).toFixed(1)} ${v}l0-${each - 1.4}`, 0.35, white);
      plate(g, x - w - 0.6, v - 1.4, w * 2 + 1.2, 2.2, 1, white, 0.5);
      if (i % 3 === 1) {
        bush(g, x - w + 1.4, v - 1.2, 1.7);
        bush(g, x + w - 2, v - 1.2, 1.3, i % 2 ? ink.coral : ink.leaf);
      }
    }
    const top = y - built * each;
    if (built < FLOORS) {
      const next = 12 - built * 0.44;
      draw(g, `M${x - next + 2} ${top}l0-8M${x} ${top}l0-8M${x + next - 2} ${top}l0-8`, 0.7, wash(ink.coral, 0.8));
      const [cx, cy] = [x + next + 5, top - 22];
      draw(g, `M${cx} ${y}L${cx} ${cy}M${cx - 24} ${cy}L${cx + 9} ${cy}M${cx - 22} ${cy}L${cx} ${cy - 6}L${cx + 8} ${cy}`, 0.9, wash(ink.gold, 1));
      for (let v = cy; v < y - 4; v += 6) draw(g, `M${cx - 1} ${v}l2 4`, 0.4, wash(ink.gold, 1));
    } else {
      form(g, `M${x - 6} ${top}C${x - 4} ${top - 5} ${x - 1} ${top - 8} ${x} ${top - 20}C${x + 1} ${top - 8} ${x + 4} ${top - 5} ${x + 6} ${top}Z`, white, 0.6);
      lamp(g, x, top - 20.6, 1.4, ink.teal, 1, 20);
    }
    return top;
  };
  /** An airship; what is written on it is what everybody up here promises. */
  const airship = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      form(g, "M-26-1L-34-8L-33 0L-34 8L-26 2Z", wash(ink.coral, 0.7), 0.55);
      form(g, "M-28 0C-22-9-8-11 4-11C18-11 28-6 30 0C28 6 18 10 4 10C-8 10-22 8-28 0Z", white, 0.65);
      form(g, "M-28 0C-18 3 20 4 30 0C28 6 18 10 4 10C-8 10-22 8-28 0Z", shade, 0);
      draw(g, "M-26-3C-14-6 16-7 28-3", 0.4);
      label(g, "99.999%", 3, -1.6, 6.4, wash(ink.teal, 1));
      draw(g, "M-4 10L-3 13M10 10L9 13", 0.6);
      plate(g, -6, 13, 18, 4.4, 2, wash(ink.coral, 0.7), 0.5);
      for (const dx of [-2.6, 1, 4.6, 8.2]) lamp(g, dx, 15, 0.8, ink.lamp, 1, 5);
    });

  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, 186);
        G.addColorStop(0, tone(light ? 0.36 : 0.26, ink.sky));
        G.addColorStop(0.62, tone(light ? 0.16 : 0.26, light ? ink.sky : ink.dusk));
        G.addColorStop(1, tone(light ? 0.3 : 0.34, ink.dusk));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 300);
        if (!light) stars(c, 120);
        // Far off, two more cities of the same kind.
        for (const [x, y, r] of [[1010, 92, 17], [1284, 58, 13]]) {
          c.globalAlpha = 0.5;
          terrace(c, x, y, r, x);
          for (const [dx, h, w] of [[-6, 20, 3], [2, 32, 3.4], [9, 16, 2.6]]) needle(c, x + dx * (r / 16), y - 1, h * (r / 16), w * (r / 16), 5);
          c.globalAlpha = 1;
        }
        if (light) for (const [x, y, w, a] of [[930, 40, 60, 0.8], [1120, 28, 46, 0.7], [1330, 84, 40, 0.8]]) cloud(c, x, y, w, a);
        // Rails between the terraces.
        draw(c, "M1086 118C1116 104 1130 112 1158 128M1244 128C1270 116 1290 98 1312 96", 2.6, line);
        draw(c, "M1086 118C1116 104 1130 112 1158 128M1244 128C1270 116 1290 98 1312 96", 1.7, white);
        for (const [x, y, turn] of [[1108, 110.6, -0.18], [1282, 107, -0.5]]) at(c, x, y - 2.4, 1, () => {
          plate(c, -10, -4, 20, 5.4, 2.6, white, 0.5);
          for (const dx of [-6, -2, 2, 6]) lamp(c, dx, -1.6, 0.9, ink.lamp, 1, 5);
        }, turn);
        waterfall(c, 1064, 124, 60, 5);
        waterfall(c, 1236, 137, 48, 5);
        waterfall(c, 1384, 102, 78, 6);
        // The left terrace: gardens under glass.
        needle(c, 1032, 119, 54, 6, 7);
        greenhouse(c, 1054, 119, 12);
        greenhouse(c, 1076, 119, 7);
        terrace(c, 1054, 119, 33, 3, "eu-west-1");
        // The middle: the tower.
        needle(c, 1172, 132, 66, 6, 8);
        needle(c, 1229, 132, 44, 5, 6);
        tower(c);
        terrace(c, 1200, 132, 46, 7, "us-east-1");
        // The right terrace, higher up.
        needle(c, 1332, 97, 74, 7, 9);
        needle(c, 1352, 97, 48, 6, 6);
        needle(c, 1392, 97, 58, 6, 7);
        greenhouse(c, 1372, 97, 11);
        terrace(c, 1362, 97, 44, 11, "ap-south-1");
        // The sea of clouds under it all.
        for (const [y, k, seed] of [[166, 0.72, 5], [178, 1, 9]] as const) {
          const q = seeded(seed);
          haze(c, 1180, y + 14, 330, 24, 0, light ? "rgb(255,255,255)" : tone(0.34, ink.dusk), 0.8 * k);
          for (let x = 850; x < 1450; x += 18 + q() * 16) {
            const r = 9 + q() * 12;
            c.fillStyle = light ? `rgba(255,255,255,${0.86 * k})` : tone(0.2 + 0.1 * k, ink.dusk);
            c.beginPath();
            c.arc(x, y + r * 0.7 + q() * 5, r, 0, TAU);
            c.fill();
          }
          c.fillStyle = light ? `rgba(255,255,255,${0.86 * k})` : tone(0.2 + 0.1 * k, ink.dusk);
          c.fillRect(SCENE.left, y + 13, SCENE.width, 60);
        }
        // Somebody lives on a cloud of their own.
        cloud(c, 960, 150, 40, light ? 1 : 0.16);
        at(c, 966, 143, 0.9, () => {
          plate(c, -5, -9, 10, 9, 1, white, 0.5);
          form(c, "M-7-8.4L0-15L7-8.4Z", wash(ink.coral, 0.7), 0.5);
          plate(c, -1.4, -5, 2.8, 5, 0.6, wash(ink.teal, 0.7), 0.4);
          draw(c, "M10 0L10-9", 0.8);
          plate(c, 6, -13, 14, 5, 0.8, white, 0.45);
          label(c, "cloud 9", 13, -10.4, 3.2);
        });
        fadeScene(c, fadeLeft, 186);
      }),
    );

  const move = (g: Pen, t: number) => {
    const turn = t / PERIOD;
    const q = turn * TAU;
    if (built < FLOORS) {
      // The crane brings the next floor.
      const top = TOWER.y - built * TOWER.each;
      const x = TOWER.x + 12 - built * 0.44 + 5 - 13 + Math.sin(q * 4) * 6;
      const drop = 9 + Math.sin(q * 8) * 3;
      draw(g, `M${x.toFixed(1)} ${top - 22}l0 ${drop.toFixed(1)}`, 0.5);
      plate(g, x - 6, top - 22 + drop, 12, 2.4, 1, white, 0.5);
    }
    // Small wheels of wind over the gardens.
    for (const [x, y, h, k] of [[1020, 118, 16, 1], [1406, 96, 20, 1.3], [1156, 131, 15, 0.8]]) {
      draw(g, `M${x} ${y}L${x} ${y - h}`, 0.8, white);
      for (let i = 0; i < 3; i++) at(g, x, y - h, 1, () => form(g, "M-.5 0C-1-3-.6-5 .2-7C.8-5 .8-3 .5 0Z", white, 0.35), (i * TAU) / 3 + q * 12 * k);
    }
    const lights = seeded(4);
    for (let i = 0; i < 5; i++) {
      // Traffic on two levels, in its lanes.
      const u = (turn * (2 + (i % 2)) + lights()) % 1;
      const y = i % 2 ? 62 : 150;
      const x = i % 2 ? 940 + u * 510 : 1450 - u * 510;
      g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 10);
      at(g, x, y + Math.sin(q * 5 + i) * 1.2, i % 2 ? 0.34 : -0.34, () => {
        form(g, "M-14-4C-14-7-9-8-5-8.4C-3-13 5-14 9-9C13-8.4 15-7 15-4.4C15-1.4 9-.6 0-.6C-9-.6-14-1.4-14-4Z", white, 1.1);
        form(g, "M-3.4-8.2C-1.6-12 5-12.6 7.8-8.8C4-8-1-7.8-3.4-8.2Z", wash(ink.teal, 0.8), 0.8);
        lamp(g, 15, -4.4, 1.6, ink.lamp, 1, 14);
      });
      g.globalAlpha = 1;
    }
    if (!moving) return airship(g, 1290, 40, 0.7);
    const u = turn % 1;
    g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 14);
    airship(g, 940 + u * 480, 34 + Math.sin(q * 3) * 3, 0.7);
    g.globalAlpha = 1;
  };

  /** A strip of white on an edge, with a line of light in it. */
  const strip = (g: Pen, x: number, w: number) => {
    plate(g, x - w / 2, -1.6, w, 2.6, 1.3, white, 0.5);
    draw(g, `M${x - w / 2 + 4} -.3L${x + w / 2 - 4} -.3`, 0.6, `rgb(${ink.teal})`);
  };
  return worldCostume(look, {
    period: PERIOD,
    avatarMargin: "0 16px 0 14px",
    scene: { still, movesIn: { x: 900, y: 0, w: 540, h: 176 }, move },
    fromHeader: {
      area: { x: 578, y: 0, w: 96, h: 50 },
      still: (g) => {
        // A planter that hangs, and what grows out of it.
        draw(g, "M600 0L604 16M650 0L646 16", 0.7);
        plate(g, 596, 16, 58, 6, 3, white, 0.6);
        draw(g, "M602 19L648 19", 0.7, `rgb(${ink.teal})`);
        for (const [x, r] of [[603, 2.6], [612, 3.4], [622, 2.8], [632, 3.6], [643, 3]]) bush(g, x, 16, r, x === 622 ? ink.coral : ink.leaf);
        vines(g, 626, 22, 11, 50, 3);
      },
    },
    cards: { half: 22, tall: 32, things: [gardener, turbine, pod, terrarium, balloon].map((draw) => (g, x, on, since) => draw(g, x, -1, 1, on, since)), edge: (g, _, x) => strip(g, x, 56) },
    tile: (g, box, i) => {
      vines(g, box.r + 16, 0.5, 8, 26, i + 3);
      for (const [dx, r] of [[box.r + 4, 2], [box.r + 13, 2.8], [box.r + 24, 2.1]]) bush(g, dx, 0.6, r, i === 1 && r > 2.5 ? ink.coral : ink.leaf);
    },
    button: (g, x) => {
      bush(g, x + 2, 0.4, 2.6);
      bush(g, x + 7, 0.4, 1.9, ink.coral);
    },
    bar: (g, x, big, i) => {
      strip(g, x, big ? 34 : 22);
      draw(g, `M${x} -1.4L${x} ${big ? -11 : -8}`, 0.9);
      at(g, x, big ? -11 : -8, big ? 0.52 : 0.4, () => {
        for (let k = 0; k < 3; k++) at(g, 0, 0, 1, () => form(g, "M-.8 0C-2-4-1-7 .4-9C1.4-7 1.4-4 .8 0Z", white, 0.8), (k * TAU) / 3 + i);
      });
      bush(g, x + 9, -1.2, big ? 2.4 : 1.7);
    },
    avatar: (g) => {
      // A ring of light with a leaf on each side.
      if (!light) glow(g, 0, 0, 27, ink.teal, 0.26);
      g.lineCap = "round";
      for (const [r, w, colour] of [[19, 3.4, line], [19, 2.4, white], [19, 0.7, `rgb(${ink.teal})`]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, Math.PI * 0.62, Math.PI * 2.38);
        g.stroke();
      }
      for (const side of [-1, 1]) at(g, side * 20.6, -2, 1, () => {
        g.scale(side, 1);
        form(g, "M0 1C1-5 5-8.4 9.6-8.6C9.4-3.4 6 1.6 0 3Z", wash(ink.leaf, 0.7), 0.5);
        form(g, "M0 2C4 0 7 1 8.6 3.4C5.6 6 2 5.6 0 3.4Z", wash(ink.leaf, 0.56), 0.5);
      });
    },
    rule: (g, w, q, i) => {
      // A rail with its train at a stop.
      const stop = w * (0.4 + q() * 0.32);
      draw(g, `M4 1.4L${w - 4} 1.4`, 2.4, line);
      draw(g, `M4 1.4L${w - 4} 1.4`, 1.6, white);
      for (let x = 20; x < w - 14; x += 46) draw(g, `M${x} 2.6L${x} 6`, 0.9);
      for (const x of [4, w - 4]) disc(g, x, 1.4, 3, white, 0.6);
      const train = (x: number) => {
        plate(g, x - 23, -8.4, 46, 8.6, 4.2, white, 0.6);
        plate(g, x - 18, -6.6, 36, 3.6, 1.6, glass, 0.35);
        for (const dx of [-9, 0, 9]) draw(g, `M${x + dx} -6.6l0 3.6`, 0.6, white);
        draw(g, `M${x - 20} -1.6L${x + 20} -1.6`, 0.9, wash([ink.coral, ink.teal, ink.gold][i % 3], 0.9));
      };
      train(stop);
      const tr = stop > w / 2 ? stop - w * 0.24 : stop + w * 0.24;
      bush(g, tr, 0.6, 2.8);
      bush(g, tr + 6, 0.6, 2, ink.coral);
    },
    ring: (g, R, share) => {
      const parts = R > 24 ? 16 : 10;
      for (let i = 0; i < parts; i++) {
        const on = (i + 0.5) / parts <= share;
        const [from, to] = [(i / parts) * TAU - Math.PI / 2 + 0.05, ((i + 1) / parts) * TAU - Math.PI / 2 - 0.05];
        g.beginPath();
        g.arc(0, 0, R + 1.4, from, to);
        g.arc(0, 0, R - 5.4, to, from, true);
        g.closePath();
        g.fillStyle = on ? wash(ink.teal, light ? 0.62 : 0.8) : white;
        g.fill();
        g.strokeStyle = line;
        g.lineWidth = 0.5;
        g.stroke();
      }
      if (share > 0.01) {
        const a = share * TAU - Math.PI / 2;
        at(g, Math.cos(a) * (R + 2), Math.sin(a) * (R + 2), 1, () => bush(g, 0, 0, 2.4), a + Math.PI / 2);
      }
    },
    tools: (g, R) => {
      if (!light) glow(g, 0, 0, R + 11, ink.teal, 0.24);
      // One orbit, tilted, that passes behind the button and in front of it.
      g.save();
      g.rotate(-0.24);
      for (const [w, colour] of [[3.4, line], [2.4, white], [0.7, `rgb(${ink.teal})`]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(0, R * 0.3, R + 8, R * 0.62, 0, -0.06 * Math.PI, 1.06 * Math.PI);
        g.stroke();
      }
      bush(g, -R - 7.4, R * 0.3, 2.6);
      lamp(g, R + 7.6, R * 0.26, 2, ink.coral, 1, 10);
      g.restore();
    },
    footer: (g, { w, right, field }) => {
      // Two quays let into the page: gardens on the left, the edge of the city on the right.
      for (const [from, to] of [[-6, 214], [right(1090), w + 6]]) {
        plate(g, from, -3.4, to - from, 5.4, 2.7, white, 0.6);
        draw(g, `M${from + 8} -.6L${to - 8} -.6`, 0.7, `rgb(${ink.teal})`);
      }
      needle(g, 22, -3, 66, 8, 7);
      needle(g, 44, -3, 40, 6, 5);
      greenhouse(g, 78, -3, 20);
      gardener(g, 118, -3, 1.08, 0, 0);
      for (const [x, r] of [[158, 4], [170, 5.4], [184, 3.6]]) tree(g, x, -3, r, r > 5 ? ink.coral : ink.leaf);
      turbine(g, right(1126), -3, 1.2, 0, 0);
      pod(g, right(1172), -4, 1.14, light ? 0 : 0.3, 0);
      greenhouse(g, right(1226), -3, 24);
      for (const [x, h, k, b] of [[1272, 58, 8, 7], [1300, 88, 10, 9], [1330, 48, 8, 5], [1410, 96, 11, 10], [1434, 62, 8, 6]]) needle(g, right(x), -3, h, k, b);
      greenhouse(g, right(1366), -3, 19);
      for (const [x, r] of [[1106, 3.4], [1149, 3], [1196, 3.4], [1286, 3], [1344, 3.4], [1392, 4]]) tree(g, right(x), -3, r, x % 4 ? ink.leaf : ink.coral);
      vines(g, 110, 2, 18, 180, 4);
      vines(g, right(1270), 2, 26, 300, 5);
      if (field) at(g, field.x + field.w - 22, field.y, 1, () => (strip(g, 0, 28), bush(g, -5, -1, 2.6), bush(g, 2, -1, 3.4), bush(g, 8, -1, 2, ink.coral)));
    },
    bars: (g, bar, i) => {
      // A tall day has a garden on its roof.
      plate(g, bar.x - 1, bar.y - 1.6, bar.w + 2, 2.6, 1.3, white, 0.45);
      bush(g, bar.x + bar.w * 0.34, bar.y - 1.4, bar.w * 0.16);
      bush(g, bar.x + bar.w * 0.7, bar.y - 1.4, bar.w * 0.12, i % 3 ? ink.leaf : ink.coral);
    },
    air: {
      count: 18, rounds: 1, rises: false,
      draw: (g, x, y, i, size, turn) => at(g, x + Math.sin(turn * TAU * 4 + i) * 5, y, 0.8 + size * 0.6, () => {
        // Seeds of a dandelion, on their way to another roof.
        for (let k = -2; k <= 2; k++) draw(g, `M0 0L${k * 1.7} ${-4.4 + Math.abs(k) * 0.7}`, 0.45, tone(light ? 0.5 : 0.6, ink.shell));
        draw(g, "M0 0L0 3.4", 0.5, tone(light ? 0.6 : 0.6, ink.shell));
        disc(g, 0, 3.8, 0.7, wash(ink.gold, 0.9), 0);
      }, Math.sin(turn * TAU * 3 + i) * 0.4),
    },
  });
};
