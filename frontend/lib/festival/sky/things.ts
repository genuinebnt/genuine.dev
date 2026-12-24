import { ownOf } from "../../themeOptions";
import { kit } from "../kit";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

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

/** What the city in the sky is built from, and who lives there. Feet at x, y; `on` from 0 to 1 is how awake one is, `since` the seconds it has been. */
export function skyThings(look: Look) {
  const { light, tone, isLit } = look;
  const { turbines: hasTurbines } = ownOf("sky", look);
  const ink = skyInks(look);
  const pens = kit(look, ink.line);
  const { wash, form, draw, inside, disc, plate, at, lamp, label } = pens;
  const white = light ? "#ffffff" : tone(0.62, [196, 212, 240]);
  const shade = light ? tone(0.2, ink.shell) : tone(0.36, ink.shell);
  const glass = light ? tone(0.36, ink.teal) : `rgb(${ink.lamp})`;
  /** The glass of the room at `place`, which somebody lights in the evening. */
  const room = (place: number) => (isLit(place) ? (light ? "#ffce66" : `rgb(${ink.lamp})`) : tone(light ? 0.36 : 0.3, ink.teal));
  /** What a lit room sheds round it. */
  const shed = (g: Pen, place: number, x: number, y: number, R: number, alpha: number) => {
    if (isLit(place)) glow(g, x, y, R, light ? EVENING_LAMP : ink.lamp, light ? Math.min(0.6, alpha * 1.6) : alpha);
  };
  /** A small lamp that is on after dark; by day only its colour shows. */
  const beacon = (g: Pen, x: number, y: number, r: number, colour: Rgb, reach: number, place = x) => {
    const isOn = isLit(place);
    if (light && isOn) glow(g, x, y, reach, colour, 0.3);
    lamp(g, x, y, r, colour, light || isOn ? 1 : 0, reach);
  };

  const bush = (g: Pen, x: number, y: number, r: number, colour: Rgb = ink.leaf) => {
    for (const [a, b, k, c] of [[-0.7, -0.6, 0.8, 0.8], [0.7, -0.6, 0.8, 0.94], [0, -1.1, 1, 0.7]]) disc(g, x + a * r, y + b * r, k * r, wash(colour, c), 0);
  };
  const tree = (g: Pen, x: number, y: number, r: number, colour: Rgb = ink.leaf) => {
    draw(g, `M${x} ${y}L${x} ${y - r * 1.6}`, Math.max(0.7, r * 0.26), tone(0.6, ink.shell));
    bush(g, x, y - r * 1.3, r, colour);
  };
  const vines = (g: Pen, x: number, y: number, count: number, wide: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) {
      const [a, h] = [x + (i / (count - 1) - 0.5) * wide, 1.6 + q() * 3];
      const leaf = tone(light ? 0.7 : 0.6, ink.leaf);
      draw(g, `M${a.toFixed(1)} ${y}l0 ${h.toFixed(1)}`, 1, leaf);
      for (const side of [-1, 1]) disc(g, a + side * 0.9, y + h - (side + 1) * 0.6, 1.5, leaf, 0, 0.8, side * 0.7);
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
  /** A wind wheel without its wheel, for a place where that turns. */
  const mast = (g: Pen, x: number, y: number, s: number) =>
    hasTurbines &&
    at(g, x, y, s, () => {
      form(g, "M-7 0C-5-2.6 5-2.6 7 0Z", shade, 0.5);
      form(g, "M-1.3-1.4L-.7-22L.7-22L1.3-1.4Z", white, 0.55);
      bush(g, -6, 0.4, 2);
      bush(g, 6.4, 0.4, 1.5);
    });
  /** The wheel of a `mast` that stands at x, y. */
  const vanes = (g: Pen, x: number, y: number, s: number, turn: number) =>
    hasTurbines &&
    at(g, x, y, s, () =>
      at(g, 0, -22.4, 1, () => {
        for (let i = 0; i < 3; i++) at(g, 0, 0, 1, () => form(g, "M-.8 0C-2-4-1-9 .4-12C1.4-8 1.4-4 .8 0Z", white, 0.5), (i * TAU) / 3);
        disc(g, 0, 0, 1.5, wash(ink.coral, 0.8), 0.45);
        if (!light) lamp(g, 0, 0, 0.6, ink.coral, 1, 7);
      }, 0.4 + turn));
  const turbine: Awake = (g, x, y, s, on, since) => {
    mast(g, x, y, s);
    vanes(g, x, y, s, since * 3 * on);
  };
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
        shed(g, x + i * 5, x, v, 7, 0.22);
        g.fillStyle = room(x + i * 5);
        g.fillRect(x - w, v, w * 2, h * 0.035);
      }
    });
    draw(g, `M${x} ${y - h}L${x} ${y - h - 8}`, 0.7);
    beacon(g, x, y - h - 8.4, 0.9, ink.coral, 6);
  };
  const greenhouse = (g: Pen, x: number, y: number, r: number) => {
    const d = `M${x - r} ${y}C${x - r} ${y - r * 1.3} ${x + r} ${y - r * 1.3} ${x + r} ${y}Z`;
    shed(g, x, x, y - r * 0.4, r * 1.5, 0.34);
    form(g, d, light ? (isLit(x) ? "rgba(255,232,172,.95)" : "rgba(236,250,252,.9)") : tone(isLit(x) ? 0.4 : 0.2, ink.teal), 0);
    inside(g, d, () => {
      for (const [u, k] of [[-0.5, 0.26], [0, 0.4], [0.5, 0.3]]) tree(g, x + u * r, y, r * k);
    });
    form(g, d, "rgba(255,255,255,.12)", 0.6);
    draw(g, `M${x} ${y - r * 0.98}L${x} ${y}M${x - r * 0.88} ${y - r * 0.5}L${x + r * 0.88} ${y - r * 0.5}M${x} ${y - r * 0.98}C${x - r * 0.5} ${y - r * 0.8} ${x - r * 0.52} ${y - r * 0.2} ${x - r * 0.52} ${y}M${x} ${y - r * 0.98}C${x + r * 0.5} ${y - r * 0.8} ${x + r * 0.52} ${y - r * 0.2} ${x + r * 0.52} ${y}`, 0.4);
  };
  /** Water that falls until the wind has taken it: threads that end at their own heights, and a veil round them. */
  const waterfall = (g: Pen, x: number, y: number, h: number, w: number) => {
    const bright = light ? "255,255,255" : "176,206,244";
    const thin = (length: number, alpha: number) => {
      const G = g.createLinearGradient(0, y, 0, y + length);
      G.addColorStop(0, `rgba(${bright},${alpha})`);
      G.addColorStop(0.5, `rgba(${bright},${alpha * 0.5})`);
      G.addColorStop(1, `rgba(${bright},0)`);
      return G;
    };
    for (const k of [1.5, 1, 0.6]) form(g, `M${x - w * 0.4} ${y}H${x + w * 0.4}Q${x + w * k * 0.6} ${y + h * 0.3} ${x + w * k * 0.7} ${y + h}H${x - w * k * 0.7}Q${x - w * k * 0.6} ${y + h * 0.3} ${x - w * 0.4} ${y}Z`, thin(h, light ? 0.4 : 0.16), 0);
    const q = seeded(x);
    for (let i = 0; i < 6; i++) {
      const [from, long] = [(i / 5 - 0.5) * w * 0.8, h * (0.35 + q() * 0.5)];
      draw(g, `M${x + from} ${y}Q${x + from * 1.4} ${y + long * 0.4} ${x + from * 1.7} ${y + long}`, 0.6, thin(long, light ? 0.95 : 0.6));
    }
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

  /** A low hedge on an edge, highest in its middle. */
  const hedge = (g: Pen, x: number, w: number) => {
    const count = Math.round(w / 5);
    let d = `M${x - w / 2} .6`;
    for (let i = 0; i < count; i++) d += `q${w / count / 2}-${(3 + 2.6 * Math.sin(((i + 0.5) / count) * Math.PI) + (i % 2)).toFixed(1)} ${w / count} 0`;
    form(g, `${d}Z`, wash(ink.leaf, 0.9), 0.4);
  };
  /** A balloon with its basket, 15 high, for where there is little room. */
  const smallBalloon = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      draw(g, "M-3.6-6.6L-1.6-3M3.6-6.6L1.6-3", 0.6);
      form(g, "M0-15.4C-7-15.4-7-9-2.4-6L2.4-6C7-9 7-15.4 0-15.4Z", wash(ink.coral, 1), 0.6);
      form(g, "M0-15.4C-3-13.4-2.6-8.6-1-6L1-6C2.6-8.6 3-13.4 0-15.4Z", white, 0.35);
      plate(g, -2.2, -3.2, 4.4, 3.2, 0.7, wash(ink.gold, 1), 0.5);
    });
  /** A strip of white on an edge, with a line of light in it. */
  const strip = (g: Pen, x: number, w: number) => {
    plate(g, x - w / 2, -1.6, w, 2.6, 1.3, white, 0.5);
    draw(g, `M${x - w / 2 + 4} -.3L${x + w / 2 - 4} -.3`, 0.6, `rgb(${ink.teal})`);
  };
  return { ink, pens, white, shade, glass, room, shed, beacon, bush, tree, vines, gardener, turbine, pod, terrarium, balloon, terrace, needle, greenhouse, waterfall, airship, strip, hedge, smallBalloon, mast, vanes };
}
export type SkyThings = ReturnType<typeof skyThings>;
