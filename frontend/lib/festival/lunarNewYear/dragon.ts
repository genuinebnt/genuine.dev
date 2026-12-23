import { TAU, glow, seeded, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { lunarInks } from "./inks";

/** Where the middle of the dragon's back is, `along` behind its head: to the left and down are more. */
export type Spine = (along: number) => readonly [x: number, y: number];

/** How much of the body, from the head, is as thick as it gets. */
const FULL = 0.42;

/**
 * A Chinese dragon in flight, flying to the right: antlers, a mane like flames, long whiskers, four short legs. It is drawn along a line
 * that moves, so everything on it is placed by how far behind the head it is.
 */
export function dragons(look: Look) {
  const { light, tone } = look;
  const { red, deep, gold, lamp } = lunarInks(look);
  const skin = tone(light ? 0.92 : 0.74, red);
  const shade = tone(light ? 0.94 : 0.62, deep);
  const gilt = tone(light ? 0.92 : 0.84, gold);
  const bright = tone(light ? 0.62 : 0.94, light ? [240, 190, 96] : [250, 214, 140]);
  const horn = tone(light ? 0.7 : 0.8, light ? [168, 122, 62] : [236, 206, 150]);
  const cream = light ? "#fff3da" : tone(0.92, [255, 238, 206]);

  /** One tongue of flame, `l` long, with its root at 0, 0 and its point to the left. */
  const lock = (g: Pen, x: number, y: number, turn: number, l: number, ink: string) =>
    at(g, x, y, turn, l / 10, () => fill(g, ink, "M1 -1.700 C-2 -2.900 -5 -2.300 -6.600 -.9 C-8 .3 -9 .1 -10 -.9 C-9.600 1.300 -7.800 2.200 -5.600 1.900 C-3 1.600 -1 2.200 1 1.700 C2.200 1 2.200 -1 1 -1.700 Z"));

  const head = (g: Pen, wave: number) => {
    // The mane streams back from behind the jaw.
    const stream = (k: number) => Math.sin(wave + k) * 0.09;
    lock(g, -1, -5, 0.44 + stream(0), 17, gilt);
    lock(g, -3, -2, 0.12 + stream(1), 20, bright);
    lock(g, -2, 3, -0.16 + stream(2), 18, gilt);
    lock(g, 0, 6.500, -0.5 + stream(3), 13, bright);
    // The far antler, then the near one.
    line(g, shade, 1.1, "M7 -8.500 C5 -14 1 -17.500 -5 -19.500 M3.600 -14.600 C4.400 -17.500 5.600 -19 7.600 -20.500");
    line(g, horn, 1.7, "M3.600 -8 C1 -13 -4 -16.500 -11 -17.500 M-1.600 -13.600 C-2.200 -17 -1.200 -19.500 .8 -21.500 M-6 -16.200 C-8.500 -18.800 -9.500 -20.500 -9.700 -22.500");
    // The open mouth: its dark inside, the tongue, then the jaws.
    fill(g, shade, "M7 2 L23 .4 L20.500 7 C15 8.500 9 7.500 6 5 Z");
    fill(g, tone(light ? 0.6 : 0.9, [240, 140, 120]), "M9 5.400 C13 3.700 17 4 21 5.400 C18.500 6.900 13 7.500 9 5.400 Z");
    fill(g, skin, "M-5 8.200 C-1 7 3 5.600 6.600 4.200 C9.500 6.700 14 7.600 18 6.400 C20 5.800 21.500 5.600 22.600 5.900 C22.400 8.900 18.500 11.200 13.500 11.100 C6.500 11 0 11.500 -5 8.200 Z");
    fill(g, skin, "M-6 -7.400 C-1 -10.600 5.500 -11 9.500 -8.800 C12.500 -8.300 14 -5.800 17.600 -5.500 C20 -7.600 25 -7.200 26.200 -4.200 C27.200 -1.500 25.400 1 22.800 1 C19 .7 15 2.500 10.600 3 C8 3.300 7 5.400 3 7.300 C-1 9.200 -5 9 -7 7.600 Z");
    line(g, bright, 0.8, "M23.500 1 C19 .7 15 2.500 10.600 3 C8.600 3.300 7.500 4.600 5.600 6");
    line(g, bright, 0.7, "M22.400 6.100 C19.500 6 15.500 8.600 10.500 7.400");
    fill(g, cream, "M21.600 1 L20.900 3.700 L19.300 1.100 Z M17.200 1.700 L16.400 3.500 L15.300 2 Z M13.500 2.600 L12.800 4.200 L11.700 2.900 Z M20.300 6 L19.300 4.200 L18.400 6.500 Z");
    // The nose, and the bridge drawn in three folds.
    line(g, shade, 0.7, "M24.600 -3.400 C23.600 -4.700 21.800 -4.200 22 -2.900 C22.200 -2 23.300 -2.100 23.300 -2.800 M17.200 -4 C18.200 -3.200 18.300 -1.800 17.600 -.7 M15 -4.200 C16 -3.200 16 -1.600 15.200 -.3 M12.800 -4.200 C13.700 -3 13.600 -1.300 12.800 0");
    // Ear, cheek and brow.
    fill(g, gilt, "M1 -7 C-3 -11.500 -7.500 -11.500 -10.500 -10.200 C-7.500 -9.400 -6 -6 -1.500 -4.600 Z");
    fill(g, gilt, "M2 2.200 C-1 0 -5 .4 -7.500 -1 C-7 1 -8.500 2.600 -10.500 3 C-8 4 -8 6 -9 7.800 C-5.500 6.800 -1.500 7.600 2 5.400 Z");
    line(g, shade, 0.45, "M0 3 C-3 2.200 -5 2.200 -7 1.600 M0 4.600 C-3 4.800 -4.600 5 -6.500 5.600");
    g.fillStyle = cream;
    g.beginPath();
    g.ellipse(8.600, -4.600, 2.700, 2.100, 0.12, 0, TAU);
    g.fill();
    g.fillStyle = light ? "#3a1512" : "#241010";
    g.beginPath();
    g.arc(9.400, -4.500, 1.250, 0, TAU);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(9.900, -5, 0.4, 0, TAU);
    g.fill();
    fill(g, bright, "M12.500 -6.800 C10 -9 6 -9 4 -7.200 C2 -8.600 -.5 -8.400 -2.500 -9.600 C-2 -6.600 2 -5.200 5.500 -6.200 C8 -7.200 10.500 -7 12.500 -6.800 Z");
    // A beard, and two whiskers that trail after the head.
    lock(g, 12, 10.500, -1.050 + stream(1.5), 8, gilt);
    lock(g, 7.500, 10.800, -0.85 + stream(2.2), 10, bright);
    lock(g, 2.500, 10.300, -0.65 + stream(3), 9, gilt);
    const drift = Math.sin(wave * 0.5) * 2.4;
    line(g, bright, 1, `M23 .6 C31 3 32 ${11 + drift} 24 ${15 + drift} C17 ${18 + drift} 8 ${16 - drift} -1 ${21 - drift}`);
    line(g, gilt, 1, `M25.500 -6 C33 -7 ${38 + drift * 0.4} -12 36 ${-18 + drift * 0.5} C34.500 ${-22 + drift} 29.500 ${-22 + drift} 28.500 ${-18.5 + drift}`);
  };

  /** A short leg that reaches back, its foot spread: four claws. */
  const leg = (g: Pen, x: number, y: number, turn: number, size: number, near: boolean) =>
    at(g, x, y, turn, size, () => {
      const ink = near ? skin : shade;
      lock(g, -3, 6, 0.3, 8, near ? gilt : shade);
      line(g, ink, 4.6, "M0 0 C-2 3 -4 5 -4.500 7.500");
      line(g, ink, 3.200, "M-4.500 7.500 C-2 9.500 1 10 3 12.500");
      line(g, near ? gilt : shade, 1.250, "M3 12.500 C5.500 12 7.500 12.600 8.500 14.500 M3 12.700 C4.800 13.600 6 15 6 17 M3 12.700 C3 14.600 2.700 16 1.500 17.500 M2.600 12.500 C.6 12.700 -.7 13.700 -1.300 15.300");
    });

  /**
   * The whole dragon: `spine` says where it is, `long` how long, `R` half its thickness, `wave` how far its mane and whiskers have waved. One of
   * cloth, which people carry, has no legs.
   */
  const dragon = (g: Pen, spine: Spine, long: number, R: number, wave: number, { ofCloth = false } = {}) => {
    const steps = Math.max(24, Math.round(long / 4));
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const u = i / steps;
      const [x, y] = spine(u * long);
      const [ax, ay] = spine(Math.max(0, u * long - 1.5));
      const [bx, by] = spine(u * long + 1.5);
      // Along the body towards the head; its left side is the back.
      const turn = Math.atan2(ay - by, ax - bx);
      const slim = u < FULL ? 1 : 1 - ((u - FULL) / (1 - FULL)) ** 1.35 * 0.84;
      return { x, y, turn, w: R * slim * (0.8 + 0.2 * Math.min(1, u * 9)) };
    });
    const side = ({ x, y, turn, w }: (typeof points)[number], across: number) => [x - Math.sin(turn) * w * across, y + Math.cos(turn) * w * across] as const;
    const place = (u: number) => points[Math.round(u * steps)];
    const size = R / 8.5;
    const legs = ofCloth ? [] : ([[0.2, 0.5], [0.58, 0.1]] as const);
    for (const [u, reach] of legs) {
      const p = place(u + 0.035);
      const [x, y] = side(p, 0.4);
      leg(g, x, y, p.turn + reach + Math.sin(wave * 0.5 + u * 9) * 0.1 - 0.35, size * 0.9, false);
    }
    // The tail ends in flames.
    const end = points[steps];
    at(g, end.x, end.y, end.turn, size, () => {
      for (const [turn, l, ink] of [[0.62, 15, gilt], [-0.62, 15, gilt], [0.3, 21, bright], [-0.3, 21, bright], [0, 25, gilt]] as const) lock(g, 2, 0, turn + Math.sin(wave + turn * 3) * 0.08, l, ink);
    });
    // The fin along the back, one flame after another.
    points.forEach((p, i) => {
      if (i < 3 || i % 2) return;
      const [x, y] = side(p, -0.86);
      lock(g, x, y, p.turn + 0.62, p.w * 1.15, i % 4 ? gilt : bright);
    });
    const outline = (from: number, to: number) => {
      g.beginPath();
      points.forEach((p) => g.lineTo(...side(p, from)));
      for (let i = steps; i >= 0; i--) g.lineTo(...side(points[i], to));
      g.closePath();
    };
    outline(-1, 1);
    g.fillStyle = skin;
    g.fill();
    // Scales in rows, each lying over the one behind it.
    g.strokeStyle = shade;
    g.lineWidth = 0.5 * Math.max(1, size);
    g.beginPath();
    points.forEach((p, i) => {
      if (i < 2 || p.w < R * 0.3) return;
      const r = p.w * 0.3;
      for (const across of i % 2 ? [-0.72, -0.12] : [-0.42, 0.18]) {
        const [x, y] = side(p, across);
        g.moveTo(x + Math.cos(p.turn - 1.9) * r, y + Math.sin(p.turn - 1.9) * r);
        g.arc(x, y, r, p.turn - 1.9, p.turn + 1.9, true);
      }
    });
    g.stroke();
    // The plates of its belly.
    outline(0.44, 1);
    g.fillStyle = bright;
    g.fill();
    g.strokeStyle = tone(light ? 0.8 : 0.5, light ? [150, 96, 36] : deep);
    g.lineWidth = 0.5;
    g.beginPath();
    points.forEach((p) => {
      g.moveTo(...side(p, 0.44));
      g.lineTo(...side(p, 0.98));
    });
    g.stroke();
    for (const [u, reach] of legs) {
      const p = place(u);
      const [x, y] = side(p, 0.3);
      leg(g, x, y, p.turn + reach + Math.sin(wave * 0.5 + u * 9 + 1.6) * 0.1, size, true);
    }
    const [x, y] = spine(0);
    const { turn } = points[1];
    at(g, x, y, turn, size * 1.16, () => head(g, wave));
  };

  /** The pearl it is after, in a wisp of flame. */
  const pearl = (g: Pen, x: number, y: number, size: number, wave: number) => {
    glow(g, x, y, 24 * size, lamp, light ? 0.3 : 0.4);
    at(g, x, y, 0, size, () => {
      for (const [turn, l] of [[0.5, 13], [0.05, 17], [-0.42, 12]]) lock(g, -2, turn * -4, turn + Math.sin(wave + turn * 5) * 0.12, l, gilt);
      g.fillStyle = cream;
      g.beginPath();
      g.arc(0, 0, 4.4, 0, TAU);
      g.fill();
      line(g, gilt, 0.7, "M-2.600 .6 A2.700 2.700 0 1 1 .4 2.600 M-1 .3 A1.200 1.200 0 1 1 .6 1.100");
    });
  };

  /** A cloud in the old manner: curls that wind inwards over a long flat tail. */
  const cloud = (g: Pen, x: number, y: number, size: number, seed: number, strength: number) =>
    at(g, x, y, 0, size, () => {
      const q = seeded(seed);
      if (q() < 0.5) g.scale(-1, 1);
      fill(g, tone(strength, light ? [255, 255, 255] : [116, 134, 176]), "M-40 6 C-30 4 -26 5 -20 3 C-24 -5 -13 -11 -7 -5 C-6 -15 10 -17 13 -6 C19 -11 28 -5 24 3 C32 2 38 5 46 6 C30 9 -20 9 -40 6 Z");
      line(g, tone(light ? 0.4 : strength + 0.24, light ? [130, 156, 190] : [170, 186, 220]), 0.8, "M-40 6 C-30 4 -26 5 -20 3 C-24 -5 -13 -11 -7 -5 C-6 -15 10 -17 13 -6 C19 -11 28 -5 24 3 C32 2 38 5 46 6 M-7 -5 C-3 -2 -6 3 -11 2 C-15 1 -14 -4 -11 -3.600 M13 -6 C14 1 5 4 1 0 C-2 -4 3 -9 7 -6 C9 -4 6 -1.500 4.600 -3 M24 3 C22 6 17 5 17 1.500 C17 -1 20 -1.500 20.600 .4");
    });

  return { dragon, pearl, cloud };
}
