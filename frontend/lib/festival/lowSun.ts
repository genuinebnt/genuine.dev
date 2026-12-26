import { glow, haze, type Look, type Pen, type Rgb } from "./look";
import { mix } from "./paint";
import { fill } from "./pen";
import { EVENING_LAMP, airOf } from "./twilight";
import { RIGHT, type Frame, type Vista } from "./vista";

/** How high the low sky reaches. */
const REACHES = 98;
/** Over how much of it it thins out at its right end, where what lies far away does too, and at the left of a narrow place: so much, or that share of a narrow one. */
const END = { wide: 170, share: 0.34 };
/** Beside a title on a wide page it begins no sooner than what lies far away, or an orange patch would stand there alone. */
const BEGINS = { from: -345, thins: 215 };
/** How it thins out, from its end inwards: slowly at first, or it looks like a box. */
const THINNING = [[0, 0], [0.3, 0.12], [0.65, 0.62], [1, 1]] as const;
/** How strong the low sky is, and how much whatever stands before it takes of the shade or of the sky's own colour: as much whether it moves or not, for one animal may be both. */
const STRENGTH = { day: { sky: 0.66, shade: 0.12 }, night: { sky: 0.72, shade: 0.1 } };
/** By day what stands before a warm sky is in a cool shade, and snow in it is blue: with the sky's own colour it would turn brown. */
const SHADE: Rgb = [92, 84, 140];
/** What lies far away takes this colour before a low sky, by day and by night. */
const BEFORE_IT: { day: Rgb; night: Rgb } = { day: [150, 92, 120], night: [74, 66, 118] };
/** The same sky in a small window, where all of it has to be seen. */
const IN_A_WINDOW = [[0, 0.5, "top"], [0.45, 0.8, "middle"], [0.86, 1, "low"], [1, 1, "low"]] as const;
/** Higher than any picture is painted. */
const HEADROOM = 140;
/** In the light look a lamp sheds no further than this: a larger spot of light would be taken for a sun. */
const SHEDS = 17;
/** How strong the light of a lamp with a shade is on its way down, in the light look, and how much wider it gets on it: a narrower cone in a wider one, so that its edges are soft. */
const FALLS = { much: [[0, 0.3], [0.5, 0.17], [1, 0]], spreads: [0.34, 0.5] } as const;
/** Lit glass in the light look, once the evening has come. */
const GLASS_AT_DUSK = "#ffcf74";
/** How much of a lamp's light lies on what is near it, over the shade. */
const OUT_OF_SHADE = 0.45;

/** Where the light comes out of a lamp with a shade: at that height, and so wide to each side. */
export type Mouth = readonly [from: number, half: number];

/** Lamps that are on while a picture is being drawn, `on` so much, in the canvas's own coordinates. */
type Lamp = { x: number; y: number; R: number; on: number };
const lampsOf = new WeakMap<Look, Lamp[]>();
const onCanvas = (g: Pen, x: number, y: number, R: number, on: number): Lamp => {
  const { a, b, c, d, e, f } = g.getTransform();
  return { x: a * x + c * y + e, y: b * x + d * y + f, R: R * Math.hypot(a, b), on };
};
/** The same lamps where the pen is now: pictures are never turned, so only its size and its place count. */
const underPen = (g: Pen, lamps: readonly Lamp[]): Lamp[] => {
  const { a, e, f } = g.getTransform();
  return lamps.map(({ x, y, R, on }) => ({ x: (x - e) / a, y: (y - f) / a, R: R / a, on }));
};

/**
 * A picture beside a title at dawn or at dusk: a low sky behind all of it, thinner and thinner upwards and towards the words, and everything
 * that stands before it a little in its shade, but for what a lamp shines on. The sun itself is never seen. A room has the shade and no sky, for that is in its
 * window. At any other hour it is the picture as it is.
 */
export function inLowSun(look: Look, { view, moves }: Vista, { isStrip }: Frame, isInside = false): Vista {
  const { hour, light } = look;
  if (!hour.warm) return { view, moves };
  const { top, middle, low } = airOf(look);
  const { sky, shade } = STRENGTH[light ? "day" : "night"];
  const tint = light ? SHADE : mix(low, middle, 0.4).map(Math.round);
  /** Draws something in that shade, with the lamps that are on in it and those `around` it. */
  const shaded = (g: Pen, from: number, around: readonly Lamp[], draw: () => void): Lamp[] => {
    const found: Lamp[] = [];
    lampsOf.set(look, found);
    draw();
    lampsOf.delete(look);
    const own = underPen(g, found);
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(${tint},${shade * hour.warm})`;
    g.fillRect(from, -HEADROOM, RIGHT - from, HEADROOM + 10);
    for (const { x, y, R, on } of [...around, ...own]) glow(g, x, y, R, EVENING_LAMP, OUT_OF_SHADE * on);
    g.restore();
    return own;
  };
  /** Drawn on a sheet of its own, for it thins out in two directions. */
  const lowSky = (from: number) => {
    const wide = RIGHT - from;
    const sheet = document.createElement("canvas");
    [sheet.width, sheet.height] = [wide, REACHES];
    const g = sheet.getContext("2d")!;
    const up = g.createLinearGradient(0, 0, 0, REACHES);
    for (const [at, alpha, ink] of [[0, 0, top], [0.16, 0.04, top], [0.38, 0.3, top], [0.66, 0.64, middle], [0.92, 1, low], [1, 1, low]] as const) up.addColorStop(at, `rgba(${ink},${alpha * sky * hour.warm})`);
    g.fillStyle = up;
    g.fillRect(0, 0, wide, REACHES);
    if (isStrip) return sheet;
    const end = Math.min(END.wide, wide * END.share) / wide;
    const begin = from > BEGINS.from ? end : BEGINS.thins / wide;
    const along = g.createLinearGradient(0, 0, wide, 0);
    for (const [at, alpha] of THINNING) for (const place of [begin * at, 1 - end * at]) along.addColorStop(place, `rgba(0,0,0,${alpha})`);
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = along;
    g.fillRect(0, 0, wide, REACHES);
    return sheet;
  };
  /** The lamps of what stands still, which shine on what moves too. */
  let standing: Lamp[] = [];
  return {
    view: (g, from) => {
      standing = shaded(g, from, [], () => view(g, from));
      if (isInside) return;
      g.save();
      g.globalCompositeOperation = "destination-over";
      const begins = isStrip ? from : Math.max(BEGINS.from, from);
      g.drawImage(lowSky(begins), begins, 1 - REACHES);
      g.restore();
    },
    moves: moves && ((g, t, from) => void shaded(g, from, standing, () => moves(g, t, from))),
  };
}

/** At dawn and at dusk the low sky in the window of a room: over its glass, from the upper edge of the window down to its sill. */
export function skyInWindow(look: Look, g: Pen, glass: string, [upper, sill]: readonly [number, number]) {
  const { hour, light } = look;
  if (!hour.warm) return;
  const air = airOf(look);
  const down = g.createLinearGradient(0, upper, 0, sill);
  for (const [at, alpha, ink] of IN_A_WINDOW) down.addColorStop(at, `rgba(${air[ink]},${alpha * STRENGTH[light ? "day" : "night"].sky * hour.warm})`);
  g.fillStyle = down;
  g.fill(new Path2D(glass));
}

/** What lies far away is darker before a low sky than under a high one, and takes its colour. */
export const beforeLowSky = ({ hour, light }: Look, ink: Rgb): Rgb => (hour.warm ? mix(ink, BEFORE_IT[light ? "day" : "night"], 0.6 * hour.warm) : ink);

/**
 * What gives light in a picture beside a title. In the dark look it always burns; in the light one it comes on at dusk and goes out after dawn. `burns` says whether it
 * does. `glass` is the colour of its glass or of a lit window, from what it is unlit and what it is by night. `shed` paints what falls from it on the air around, as
 * strong as `alpha` by night; one that is brighter at times is `on` so much, from 0 to 1. In the light look that is a small round spot, and before a pale wall or sky it
 * can still be taken for a sun. So in the light look use `falls` for a lamp with a shade, and for an open light (a lantern, a candle, a screen) nothing but its own `glass`.
 */
export function lamplight(look: Look, lamp: Rgb) {
  const { light } = look;
  const burns = !light || look.isLit(0);
  const shed = (g: Pen, x: number, y: number, R: number, alpha: number, on = 1) => {
    if (!light) glow(g, x, y, R, lamp, alpha);
    else if (burns && on > 0) {
      glow(g, x, y, Math.min(SHEDS, R), EVENING_LAMP, 0.9 * on);
      lampsOf.get(look)?.push(onCanvas(g, x, y, Math.min(SHEDS, R), on));
    }
  };
  /** For the light look: the faint wide cone under a lamp with a shade, from its mouth down to the `floor`, where it is lost. By night there is none, for there `shed` does it. */
  const falls = (g: Pen, x: number, [from, half]: Mouth, floor: number, on = 1) => {
    if (!light || !burns || on <= 0) return;
    const down = g.createLinearGradient(0, from, 0, floor);
    for (const [share, much] of FALLS.much) down.addColorStop(share, `rgba(${EVENING_LAMP},${much * on})`);
    for (const spread of FALLS.spreads) {
      const wide = half + spread * (floor - from);
      fill(g, down, `M${x - half} ${from}H${x + half}L${x + wide} ${floor}H${x - wide}Z`);
    }
  };
  return {
    burns,
    glass: (unlit: string, night: string) => (!burns ? unlit : light ? GLASS_AT_DUSK : night),
    shed,
    falls,
    /** The one light of a picture, from dusk to dawn: by night round the lamp and on the `ground` under it, in the light look only what falls out of its `mouth`, if it has a shade. */
    shine: (g: Pen, x: number, y: number, R: number, on = 1, ground: number | null = null, mouth?: Mouth) => {
      if (on <= 0) return;
      if (light) return void (mouth && falls(g, x, mouth, ground ?? 0, on));
      shed(g, x, y, R, 0.4 * on, on);
      if (ground !== null) haze(g, x, ground, R * 0.9, 4, 0, `rgb(${lamp})`, 0.24 * on);
    },
  };
}
