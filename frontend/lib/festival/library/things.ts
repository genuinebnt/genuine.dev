import { ownOf } from "../../themeOptions";
import { kit } from "../kit";
import { TAU, haze, smooth, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

export const libraryInks = {
  line: [58, 50, 58], wood: [158, 116, 78], deep: [142, 114, 80], iron: [64, 88, 94], brass: [196, 156, 84], paper: [238, 228, 206], stone: [168, 158, 148],
  lamp: [255, 214, 140], shade: [62, 118, 92], sky: [150, 184, 206], night: [74, 98, 150], air: [150, 164, 176],
  skin: [226, 178, 148], hair: [84, 60, 50], mustard: [206, 158, 72], denim: [78, 96, 128], red: [160, 78, 66], slip: [196, 92, 84],
  oxblood: [150, 78, 68], moss: [96, 122, 98], navy: [78, 100, 134], ochre: [192, 152, 88], plum: [124, 96, 118], buckram: [206, 190, 160], slate: [112, 136, 142], leather: [142, 106, 80],
} satisfies Record<string, Rgb>;
/** What books are bound in, in an order that puts no two alike side by side. */
const BINDINGS: readonly Rgb[] = (["oxblood", "buckram", "navy", "ochre", "moss", "slate", "plum", "leather"] as const).map((name) => libraryInks[name]);
/** Old green glass: the shade shines, and what falls through it is green too. */
const GREEN_GLASS = { lamp: [178, 240, 176], shade: [76, 172, 116] } satisfies Record<string, Rgb>;

/** The colours of the library, with the lamps that were chosen for it. */
export function libraryPaint(look: Look) {
  const isGreen = ownOf("library", look).lamps === "green_glass";
  const ink = isGreen ? { ...libraryInks, ...GREEN_GLASS } : libraryInks;
  const evening: Rgb = isGreen ? [196, 232, 150] : EVENING_LAMP;
  /** The light a lamp gives. */
  const lampLight = look.light ? evening : ink.lamp;
  return { ink, lampLight };
}

/** A lamp by night: what is near it has its colour back. */
export type Light = readonly [x: number, y: number, reach: number, power: number];
/**
 * How something at a distance is drawn: `k` is how much of its colour the air leaves, `ambient` how much of that a night without a lamp
 * leaves. Round `focus` there is `more` of it, for the one place in a long wall that somebody is busy at.
 */
export type Depth = { k: number; lights: readonly Light[]; ambient: number; focus?: readonly [x: number, reach: number, more: number] };
/** A book that stands: how wide, how high, and which of the bindings. */
export type Volume = readonly [wide: number, high: number, binding: number];

/** The pens of a library as large as a canyon, its light, its furniture and its people, who are 26 tall at size 1. */
export function libraryThings(look: Look) {
  const { light, tone, isLit } = look;
  const own = ownOf("library", look);
  const { ladders: hasLadders } = own;
  const { ink, lampLight } = libraryPaint(look);
  const pens = kit(look, ink.line);
  const { line, wash, form, draw, disc, plate, at, label } = pens;
  const dark = tone(light ? 0.72 : 0.5, ink.line);
  const cream = light ? "#fffdf5" : tone(0.84, ink.paper);
  const skin = wash(ink.skin, 0.9);
  const [timber, brass, steel] = [wash(ink.wood, 0.82), wash(ink.brass, 0.92), tone(light ? 0.62 : 0.6, ink.iron)];

  // ── Light ──
  const lit = ({ lights, ambient }: Depth, x: number, y: number) =>
    light ? 1 : Math.min(1.25, lights.reduce((sum, [lx, ly, reach, power]) => sum + power * smooth(1 - Math.hypot(x - lx, (y - ly) * 0.9) / reach), ambient));
  /** A colour at a place: by day the air pales it, by night only the lamps show it. */
  const shade = (depth: Depth, colour: Rgb, share: number, x: number, y: number) => {
    const { k, focus, ambient } = depth;
    const here = k + (focus ? focus[2] * smooth(1 - Math.abs(x - focus[0]) / focus[1]) : 0);
    const bright = lit(depth, x, y);
    const warm = light ? 0 : Math.max(0, bright - ambient) * 0.3;
    return tone(Math.min(1, here * share * bright), warm ? colour.map((v, i) => v + (ink.lamp[i] - v) * warm) : colour);
  };
  /** A flat area in that light: in small pieces only where the light changes across it. */
  const area = (g: Pen, depth: Depth, colour: Rgb, share: number, x: number, y: number, w: number, h: number) => {
    const even = !depth.focus && (light || !depth.lights.some(([lx, ly, reach]) => lx + reach > x && lx - reach < x + w && ly + reach > y - 6 && ly - reach < y + h + 6));
    const step = even ? Math.max(w, h) : 5;
    for (let v = 0; v < h; v += step) for (let u = 0; u < w; u += step) {
      const [a, b] = [Math.min(step, w - u), Math.min(step, h - v)];
      g.fillStyle = shade(depth, colour, share, x + u + a / 2, y + v + b / 2);
      // A hair over, so that no seam shows between two pieces.
      g.fillRect(x + u, y + v, a + (u + a < w ? 0.3 : 0), b + (v + b < h ? 0.3 : 0));
    }
  };
  /** A soft pool of light under the lamp at `place`, once that is on. */
  const pool = (g: Pen, x: number, y: number, a: number, b: number, alpha: number, place = 0) => {
    if (isLit(place)) haze(g, x, y, a, b, 0, `rgb(${lampLight})`, light ? Math.min(0.5, alpha * 1.8) : alpha);
  };

  // ── Signs and lamps ──
  const enamel = (g: Pen, words: string, x: number, y: number, w: number, h: number, size: number, k = 1) => {
    plate(g, x - w / 2, y - h / 2, w, h, 0.9, light ? tone(0.9 * k, [252, 249, 240]) : tone(0.74 * k, ink.paper), 0.45);
    label(g, words, x, y, size, light ? tone(0.86 * k, ink.line) : "rgb(24,24,32)");
  };
  /** The dome of a lamp, its opening at 0, 0 and 8 across, and the bulb in it. */
  const dome = (g: Pen, k: number, colour: Rgb, isOn: boolean) => {
    if (isOn) disc(g, 0, 0.2, 1.6, light ? "#ffe08c" : "#fff2cf", 0);
    else disc(g, 0, 0.2, 1.2, light ? "#ffffff" : tone(0.4, ink.paper), 0.3);
    form(g, "M-1-3.6L1-3.6Q3.8-2.3 4 0L-4 0Q-3.8-2.3-1-3.6Z", tone(light ? k : k * 0.98, colour), 0.4);
  };
  /** A lamp that hangs out from the edge of a gallery at x, y. */
  const hanging = (g: Pen, x: number, y: number, s: number, colour: Rgb = ink.shade) =>
    at(g, x, y, s, () => {
      // By day's look the air over the shade is as bright as the light: only what falls down is seen.
      if (light) pool(g, 0, 17, 17, 9, 0.12 + 0.18 * s, x);
      else pool(g, 0, 8, 24, 24, 0.12 + 0.18 * s, x);
      draw(g, "M0 0L0 3", 0.9, steel);
      at(g, 0, 6.2, 1, () => dome(g, 0.42 + 0.32 * s, colour, isLit(x)));
    });
  /** A lamp on a post along a bridge or beside a stack. Its foot is at 0, 0; `place` says when its turn comes. */
  const post = (g: Pen, high: number, colour: Rgb = ink.shade, place = 0) => {
    const isOn = isLit(place);
    if (isOn) {
      const G = g.createLinearGradient(0, 4 - high, 0, 0);
      G.addColorStop(0, `rgba(${lampLight},${light ? 0.45 : 0.3})`);
      G.addColorStop(1, `rgba(${lampLight},0)`);
      form(g, `M1.4 ${4.4 - high}L6.6 ${4.4 - high}L${4 + high / 2} 0L${4 - high / 2} 0Z`, G, 0);
      if (!light) pool(g, 4, 6 - high, 24, 24, 0.24, place);
    }
    draw(g, `M0 0L0 ${2 - high}Q0 ${-1 - high} 3 ${-1 - high}L4 ${-1 - high}L4 ${1 - high}`, 0.85, light ? tone(0.6, ink.iron) : tone(0.5, ink.iron));
    at(g, 4, 4.6 - high, 1, () => dome(g, 0.72, colour, isOn));
  };
  /** The lamp of a reading table, 34 tall: a heavy brass foot, a bent stem, a green shade. `on` makes it brighter still. */
  const deskLamp = (g: Pen, on = 0) => {
    pool(g, 7, -17, 24, 16, 0.36 + on * 0.24);
    if (light && on) haze(g, 7, -14, 14, 11, 0, `rgb(${ink.lamp})`, 0.7 * on);
    draw(g, "M0-3L0-24Q0-31.4 7-31.4", 2.5);
    draw(g, "M0-3L0-24Q0-31.4 7-31.4", 1.5, brass);
    form(g, "M-8 0C-8-2.2-4.4-3.6 0-3.6C4.4-3.6 8-2.2 8 0Z", brass, 0.6);
    disc(g, 7, -20.4, 2.5, light && !on ? "#ffffff" : "#fff0c4", 0.4);
    form(g, "M4.8-33L9.2-33L9.8-30.6Q17-28.4 17.6-21L-3.6-21Q-3-28.4 4.2-30.6Z", wash(ink.shade, light ? 0.86 : 0.96), 0.65);
    draw(g, "M-.2-24.4Q1-27.6 4-28.8", 0.9, "rgba(255,255,255,.55)");
    plate(g, -4.2, -21.8, 22.4, 1.8, 0.9, brass, 0.45);
    draw(g, "M13.4-20L13.4-13.6", 0.5);
    disc(g, 13.4, -13, 0.9, brass, 0.35);
  };

  // ── Books in the hand ──
  const cloth = (binding: number, k = 0.84) => wash(BINDINGS[binding % BINDINGS.length], k);
  /** Books that stand side by side from x on a board at y. */
  const row = (g: Pen, x: number, y: number, volumes: readonly Volume[], width = 0.4, strength = 0.84) => {
    for (const [w, h, binding] of volumes) {
      plate(g, x, y - h, w, h, 0.3, cloth(binding, strength), width);
      if (w > 1.7) plate(g, x + w * 0.2, y - h * 0.8, w * 0.6, h * 0.16, 0, binding % 2 ? wash(ink.brass, 1) : cream, 0);
      x += w;
    }
  };
  /** One that lies flat, its spine towards us, with its foot at y. */
  const flat = (g: Pen, x: number, y: number, w: number, thick: number, binding: number, width = 0.4) => {
    plate(g, x, y - thick, w, thick, 0.4, cloth(binding), width);
    plate(g, x + w * 0.16, y - thick * 0.72, w * 0.2, thick * 0.44, 0, binding % 2 ? wash(ink.brass, 1) : cream, 0);
  };
  /** Books on top of each other, none quite over the last. */
  const pile = (g: Pen, x: number, y: number, sizes: readonly Volume[], width = 0.4) => {
    let up = y;
    sizes.forEach(([thick, w, binding], i) => {
      flat(g, x - w / 2 + Math.sin(i * 2.3) * w * 0.07, up, w, thick, binding, width);
      up -= thick;
    });
    return up;
  };
  /** A card from the catalogue: a red line, a few words, and the hole for the rod. */
  const card = (g: Pen, s = 1) =>
    at(g, 0, 0, s, () => {
      plate(g, -5.5, -3.6, 11, 7.2, 0.5, cream, 0.45);
      draw(g, "M-5.2-1.6L5.2-1.6", 0.5, wash(ink.slip, 0.9));
      draw(g, "M-4 0L2.6 0M-4 1.5L0 1.5", 0.45, tone(0.45, ink.line));
      disc(g, 3.6, 2.2, 0.6, tone(0.3, ink.line), 0);
    });
  /** The stamp for the date, 15 tall. */
  const stamp = (g: Pen) => {
    plate(g, -5.6, -1.6, 11.2, 1.8, 0.4, wash(ink.slip, 0.9), 0.4);
    plate(g, -6.2, -4.4, 12.4, 3, 0.8, wash(ink.wood, 0.7), 0.5);
    form(g, "M-2-4.4C-1.4-7-2.8-8.6-2.8-11C-2.8-15.6 2.8-15.6 2.8-11C2.8-8.6 1.4-7 2-4.4Z", wash(ink.wood, 0.96), 0.5);
    draw(g, "M-1.4-12.4Q-1-13.6 0-13.8", 0.6, "rgba(255,255,255,.7)");
  };

  // ── Furniture ──
  /** Two wheels at the foot, two hooks over a rail at the top, and narrower there because it leans away from us. */
  const ladder = (g: Pen, depth: Depth, x: number, y: number, high: number, s: number) => {
    if (!hasLadders) return;
    const half = (u: number) => (4.2 - 0.9 * u) * s;
    const own = { ...depth, k: Math.min(1, depth.k * 1.2) };
    const tint = (u: number) => shade(own, [178, 132, 84], 1, x, y - high * u);
    const n = Math.round(high / (4.2 * s));
    for (let i = 1; i < n; i++) plate(g, x - half(i / n), y - (i * high) / n - 0.5 * s, half(i / n) * 2, 1.1 * s, 0.2, tint(i / n), 0.3 * s);
    for (const side of [-1, 1]) {
      const [foot, top] = [x + side * half(0), x + side * half(1)];
      const G = g.createLinearGradient(0, y - high, 0, y);
      for (const u of [0, 0.5, 1]) G.addColorStop(u, tint(1 - u));
      form(g, `M${foot - 0.75 * s} ${y - 1.4 * s}L${top - 0.65 * s} ${y - high - 1.6 * s}L${top + 0.65 * s} ${y - high - 1.6 * s}L${foot + 0.75 * s} ${y - 1.4 * s}Z`, G, 0.4 * s);
      disc(g, foot, y - 1.1 * s, 1.1 * s, dark, 0.3 * s);
      draw(g, `M${top} ${y - high - 1.4 * s}q${side * 1.4 * s} -1.6 ${side * 1.6 * s} .6`, 0.7 * s, tone(light ? 0.8 : 0.6, ink.brass));
    }
  };
  /** Pushed from its left end, where the handle is at 9, -15. `turned` is how far its wheels have come. */
  const trolley = (g: Pen, turned = 0) => {
    draw(g, "M8.6-15L11-15L11-2.6M31-13.4L31-2.6", 1.1, steel);
    plate(g, 10.4, -12.6, 21.2, 1.2, 0.3, steel, 0.35);
    plate(g, 10.4, -4.6, 21.2, 1.4, 0.3, steel, 0.35);
    row(g, 11.8, -4.6, [[1.8, 6.4, 7], [1.8, 6.4, 7], [1.8, 6.4, 7], [1.8, 6.4, 7], [2.6, 5.6, 2], [1.4, 6, 1], [1.4, 6, 1], [1.4, 6, 1], [2.2, 5, 0], [2, 6.2, 5]], 0.35);
    row(g, 11.8, -12.6, [[2, 6, 3], [2, 6, 3], [2, 6, 3], [2, 6, 3], [1.6, 5, 4], [2.2, 5.6, 0]], 0.35);
    pile(g, 27, -12.6, [[1.6, 7, 5], [1.5, 6, 0], [1.3, 6.4, 1]], 0.35);
    plate(g, 30, -15.4, 1.8, 0.6, 0, cream, 0.25);
    for (const x of [13, 29]) at(g, x, -1.4, 1, () => (disc(g, 0, 0, 1.4, dark, 0.35), draw(g, "M-1 0L1 0", 0.5, steel)), turned);
  };
  /** The card catalogue, 28 tall. One drawer takes everything that fits nowhere else, and does not close any more. */
  const catalogue = (g: Pen) => {
    for (const x of [-16, 14]) plate(g, x, -5, 2, 5, 0.2, timber, 0.4);
    plate(g, -17.4, -26, 34.8, 21.4, 0.5, wash(ink.wood, 0.62), 0.5);
    plate(g, -18.4, -27.6, 36.8, 2, 0.5, timber, 0.45);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) {
      if (r === 3 && i > 2) continue;
      const [x, y] = [-16.2 + i * 6.5, -25 + r * 5];
      plate(g, x, y, 5.9, 4.3, 0.3, wash(ink.wood, 0.78), 0.32);
      plate(g, x + 1.4, y + 0.7, 3.1, 1.3, 0, cream, 0.2);
      disc(g, x + 2.95, y + 3, 0.5, brass, 0.2);
    }
    for (let i = 0; i < 6; i++) plate(g, 3.6 + i * 1.95, -12.2 - ((i * 7) % 3) * 0.5, 1.9, 4, 0, cream, 0.25);
    plate(g, 2.6, -10.4, 13.6, 5.8, 0.3, wash(ink.wood, 0.9), 0.4);
    plate(g, 5, -9.7, 8.8, 3.4, 0, cream, 0.25);
    label(g, "misc", 9.4, -8, 3.2, light ? line : "rgb(24,22,26)");
  };
  /** A table `w` long from x, 11 high, seen from the side. */
  const table = (g: Pen, x: number, w: number) => {
    for (const leg of [x + 2, x + w - 4]) plate(g, leg, -9.4, 1.8, 9.4, 0.3, timber, 0.4);
    draw(g, `M${x + 3.8}-3.4L${x + w - 4}-3.4`, 0.9, timber);
    plate(g, x + 1.6, -9.6, w - 3.4, 1.6, 0, wash(ink.wood, 0.66), 0.35);
    plate(g, x, -11, w, 1.6, 0.4, wash(ink.wood, 0.92), 0.45);
  };
  /** A globe on its foot, 40 tall. `turn` goes round once from 0 to 1. */
  const globe = (g: Pen, turn: number) => {
    form(g, "M-9 0C-9-2.6-4-3.4-2-4.4L-1.2-10L1.2-10L2-4.4C4-3.4 9-2.6 9 0Z", timber, 0.6);
    disc(g, 0, -24, 12, wash(ink.slate, light ? 0.56 : 0.62), 0.7);
    pens.inside(g, "M-12-24A12 12 0 1 0 12-24A12 12 0 1 0-12-24Z", () => {
      for (const lap of [-1, 0, 1]) at(g, ((turn % 1) + lap) * 44, -24, 1, () => {
        form(g, "M-9-9C-4-11 0-9-1-6C-3-4-5-3-5 0C-8-2-10-5-9-9Z", wash(ink.ochre, 0.86), 0.35);
        form(g, "M-4 1C0 0 2 3 0 6C-1 9-3 10-4 8C-5 5-6 3-4 1Z", wash(ink.moss, 0.8), 0.35);
        form(g, "M10-8C16-11 24-9 26-5C24-1 20 0 18 3C14 2 14-2 11-3C9-5 9-7 10-8Z", wash(ink.moss, 0.86), 0.35);
        form(g, "M13 3C18 2 20 5 17 8C14 9 12 6 13 3Z", wash(ink.ochre, 0.8), 0.35);
      });
      draw(g, "M-12-24Q0-21 12-24M-10.6-29.6Q0-27.2 10.6-29.6M-10.6-18.4Q0-15.4 10.6-18.4", 0.3);
    });
    draw(g, "M-7-34.6Q-9.4-31-9.6-27", 1.1, "rgba(255,255,255,.6)");
    // The ring it hangs in, tilted as the earth is.
    at(g, 0, -24, 1, () => {
      draw(g, "M0-14.2A14.2 14.2 0 0 1 0 14.2", 2.4);
      draw(g, "M0-14.2A14.2 14.2 0 0 1 0 14.2", 1.5, brass);
      disc(g, 0, -13.6, 1.4, brass, 0.4);
      disc(g, 0, 13.6, 1.4, brass, 0.4);
    }, 0.4);
  };
  /** Three steps to the shelf that is just too high, 29 tall. */
  const steps = (g: Pen) => {
    draw(g, "M4-28L11 0", 2.4);
    draw(g, "M4-28L11 0", 1.5, wash(ink.wood, 0.7));
    draw(g, "M-6-9L8.6-9", 0.6, steel);
    for (const [x, y, w] of [[-10.4, -9.2, 12], [-7.8, -18.4, 11], [-5.4, -27.8, 13]]) plate(g, x, y - 1.8, w, 1.8, 0.4, timber, 0.45);
    form(g, "M-12 0L-5.6-28L-3.2-28L-9.4 0Z", wash(ink.wood, 0.96), 0.55);
  };

  // ── People, looking right, 26 tall ──
  /** A bent arm over the body: shoulder, elbow, hand. */
  const arm = (g: Pen, d: string, hand: readonly [number, number], colour: Rgb) => {
    draw(g, d, 2.8);
    draw(g, d, 2, wash(colour, 0.98));
    disc(g, hand[0], hand[1], 0.95, skin, 0.3);
  };
  const head = (g: Pen, x: number, y: number, hair: string, bun = false) =>
    at(g, x, y, 1, () => {
      form(g, "M-1.9 1.4L.1 1.8L0 3.6L-1.8 3.4Z", skin, 0.3);
      disc(g, 0, 0, 2.35, skin, 0.4);
      form(g, "M-2.5.7C-3-2.1-1.3-3.2.4-2.9C1.8-2.6 2.3-1.7 2.1-1.1C.7-1.2-.1-.7-.4.7C-.7 1.9-1.9 2.3-2.5.7Z", hair, 0.35);
      if (bun) disc(g, -3.1, -1.3, 1.3, hair, 0.35);
    });
  /** One leg of somebody who walks, `phase` in radians. */
  const leg = (g: Pen, phase: number, colour: string) => {
    const thigh = 0.44 * Math.sin(phase);
    const shin = thigh - 0.1 - 0.62 * Math.max(0, Math.cos(phase));
    const [kx, ky] = [Math.sin(thigh) * 6, -12.4 + Math.cos(thigh) * 6];
    const [fx, fy] = [kx + Math.sin(shin) * 5.6, ky + Math.cos(shin) * 5.6];
    // Not as written outlines: those are kept, and these are new in every frame.
    const trace = (to: () => void, width: number, ink: string) => {
      g.strokeStyle = ink;
      g.lineWidth = width;
      g.beginPath();
      to();
      g.stroke();
    };
    const limb = () => (g.moveTo(0, -12.4), g.lineTo(kx, ky), g.lineTo(fx, fy));
    trace(limb, 3.3, line);
    trace(limb, 2.5, colour);
    trace(() => (g.moveTo(fx - 0.4, fy + 0.6), g.lineTo(fx + 2.2, fy + 0.7 + Math.min(0, shin) * 1.6)), 1.5, dark);
  };
  /** The archivist, pushing. `phase` moves the feet. */
  const archivist = (g: Pen, phase = 0.95) => {
    if (!own.people) return;
    leg(g, phase + Math.PI, wash([64, 78, 104], 0.86));
    leg(g, phase, wash(ink.denim, 0.86));
    form(g, "M-2.2-11.4C-2.7-15.8-1.9-19.6.2-20.8C1.6-21.4 3.2-20.8 3.6-19.4C4-16.6 3.3-14 3.2-11.4Z", wash(ink.mustard, 0.9), 0.5);
    form(g, "M2.4-21L3.5-19.8C3.9-16.8 3.3-14 3.2-11.6L2.3-11.6C2.7-15 2.8-18 1.7-20.9Z", cream, 0.3);
    draw(g, "M-2.3-12.2L2.3-12.2M-1.2-14.8L.9-14.6", 0.35);
    head(g, 3.3, -23.9, wash(ink.hair, 0.9), true);
    disc(g, 4.7, -23.9, 0.75, light ? "rgba(255,255,255,.6)" : "rgba(255,236,190,.5)", 0.35);
    draw(g, "M4-23.9L2.6-24.1", 0.3);
    form(g, "M0-19.2C1-20.4 2.7-20 2.9-18.6L4.8-15.7L8.3-15.8L8.5-14L4-13.4C2.4-14.6.6-16.6 0-19.2Z", wash(ink.mustard, 0.98), 0.45);
    disc(g, 9, -14.9, 0.95, skin, 0.3);
  };
  /** Somebody who stands. `d` and `hand` are where the arm goes. */
  const stander = (g: Pen, top: Rgb, hair: Rgb, d: string, hand: readonly [number, number], bun = false) => {
    if (!own.people) return;
    form(g, "M-2.2-12.6L1.8-12.6L1.7-1L-1.6-1Z", wash([84, 78, 90], 0.84), 0.45);
    form(g, "M-1.6-1.2L1.7-1.2C3.2-1 4-.5 4 0L-1.7 0Z", dark, 0.3);
    form(g, "M-2.8-10.8C-3.3-15.6-2.4-19.6-.4-20.6C1.2-21.2 2.6-20.4 2.9-19C3.3-16.2 2.7-13.4 2.6-10.8Z", wash(top, 0.84), 0.5);
    head(g, 1.5, -23.7, wash(hair, light ? 0.88 : 0.78), bun);
    arm(g, d, hand, top);
  };
  /** Somebody at a table, with a book. The chair is part of it, the table begins at 7. */
  const reader = (g: Pen) => {
    draw(g, "M-4.6-7L-5.4 0M4-7L4.4 0", 1, timber);
    plate(g, -5.2, -7.8, 10, 1.3, 0.5, timber, 0.4);
    form(g, "M-5.2-7.6L-6.4-16L-5.2-16.2L-3.9-7.6Z", timber, 0.4);
    if (own.people) {
      form(g, "M-2.6-10.4L6-9.8L6.8-8.4L5.4-1L3.2-1L4-6.8L-2-7.6Z", wash([84, 78, 90], 0.86), 0.45);
      form(g, "M2.8-1.1L5.5-1.1C7-.9 7.9-.5 7.9 0L2.8 0Z", dark, 0.3);
      form(g, "M-3.2-7.6C-3.7-11.4-3-15-1.2-16.4C.6-17 2-16.2 2.4-14.6C2.8-12.2 2.2-9.6 2.2-7.8Z", wash(ink.red, 0.8), 0.5);
      head(g, 1.7, -19.3, wash([58, 52, 62], light ? 0.9 : 0.7));
      draw(g, "M3-19.2l.8.2", 0.4);
    }
    table(g, 7, 32);
    form(g, "M9.4-11.3L12.6-12.4L16-11.3L16.6-15.2L13-16.4L9.8-15.4Z", cream, 0.4);
    draw(g, "M12.6-12.4L13-16.4", 0.35);
    if (own.people) {
      form(g, "M-1.8-14.8C-.8-16 .8-15.6 1-14.2L4.2-11.8L8.4-12.6L8.7-11L4-9.9C1.6-10.8-.9-12.6-1.8-14.8Z", wash(ink.red, 0.9), 0.45);
      disc(g, 9.2, -12.2, 0.95, skin, 0.3);
    }
    form(g, "M18.6-13.2L21-13.2L20.7-11L18.9-11Z", light ? "#fff" : cream, 0.35);
    draw(g, "M21-12.8q1.3.3 0 1.2", 0.35);
    pile(g, 33.6, -11, [[1.5, 8, 2], [1.5, 7, 3], [1.5, 7.4, 4]], 0.35);
    at(g, 23.4, -11, 0.42, () => deskLamp(g));
  };
  /** Somebody on a ladder, seen from behind, one arm out to a shelf. */
  const climber = (g: Pen) => {
    if (!own.people || !hasLadders) return;
    form(g, "M-3-12L-.2-12L-.6-1L-3-1Z", wash(ink.denim, 0.86), 0.4);
    form(g, "M.2-12L3.2-12L3.4-5L1-4.6Z", wash(ink.denim, 0.86), 0.4);
    form(g, "M-3.6-11.4C-4-16-3.4-19.4-1.4-20.4L1.6-20.4C3.6-19.4 4-16 3.4-11.4Z", wash(ink.mustard, 0.92), 0.5);
    form(g, "M2-20C5-20.6 8-22.6 11-25L12-23.6C9-20.4 6-18 3-17Z", wash(ink.mustard, 0.98), 0.45);
    form(g, "M-3-19.4C-5-17.6-5-15-3.6-12.6L-2-13.4L-2.4-17Z", wash(ink.mustard, 0.98), 0.45);
    disc(g, 12, -24.8, 1, skin, 0.3);
    disc(g, 0.2, -23.4, 2.6, wash(ink.hair, 0.9), 0.4);
  };

  /** A ring of brass, `wide` across. */
  const rail = (g: Pen, radius: number, wide: number) => {
    for (const [width, tint] of [[wide + 1, line], [wide, brass]] as const) {
      g.strokeStyle = tint;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, radius, 0, TAU);
      g.stroke();
    }
  };

  return {
    ink, pens, dark, cream, timber, brass, steel, shade, area, pool, enamel, hanging, post, deskLamp, cloth, row, flat, pile, card, stamp,
    ladder, trolley, catalogue, table, globe, steps, archivist, stander, reader, climber, rail,
  };
}
export type LibraryThings = ReturnType<typeof libraryThings>;
