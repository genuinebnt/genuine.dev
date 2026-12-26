import type { Pen, Rgb } from "./look";
import { oval } from "./oval";
import { mix } from "./paint";
import { at, line } from "./pen";
import { eyes } from "./small";

/** Skins as they are in a street. */
const SKINS = { fair: [246, 210, 184], light: [234, 190, 154], tan: [212, 160, 118], brown: [170, 116, 82], dark: [126, 84, 64] } as const;
/**
 * How a face looks: turned to the left (-1) or the right (1), how far the eyes are down and open, how far the lids are down, how high the
 * brows are, how much it smiles, how red its cheeks and ears are, and which eye is shut when the other one is not.
 */
export type Mood = { turn?: number; down?: number; open?: number; lift?: number; smile?: number; lids?: number; blush?: number; r?: number; shuts?: -1 | 1 };
/** A head that is turned as far as it goes is seen from three quarters: both eyes stay well inside the face, and only the nose comes over its edge. */
const ROUND = 0.38;
const NOSE = 1.24;

/** What is needed of a theme's own kit. */
type Inks = { ink: (day: number, night: number, colour: Rgb) => string; dark: string; lamp: Rgb };

/** People of a few strokes: a head that turns, with a face on it. Whose hair it is, each picture draws itself. */
export function faces(look: { light: boolean }, { ink, dark, lamp }: Inks) {
  const skinOf = (is: keyof typeof SKINS | Rgb) => {
    const colour: Rgb = typeof is === "string" ? SKINS[is] : is;
    const warmer = (...much: Rgb) => colour.map((v, i) => v * much[i]);
    return { skin: ink(0.94, 0.78, colour), shade: ink(0.94, 0.68, warmer(0.9, 0.8, 0.74)), ear: ink(0.94, 0.74, warmer(0.97, 0.88, 0.83)) };
  };
  type Skin = ReturnType<typeof skinOf>;
  /** Hair as it is by day; by night dark hair is lighter, or a head would have no outline. */
  const hairOf = (colour: Rgb) => ink(0.9, 0.62, look.light ? colour : mix(colour, [156, 134, 146], 0.42));
  /** By night, a warm edge on the side of the lamp, round a head of this size. It lies only on what is there already. */
  const warmEdge = (g: Pen, side: number, rx = 10, ry = 9.8, y = -1.8) => {
    if (look.light) return;
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.strokeStyle = `rgba(${lamp},.34)`;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(0, y, rx, ry, 0, side > 0 ? -1.3 : Math.PI - 0.3, side > 0 ? 0.3 : Math.PI + 1.3);
    g.stroke();
    g.restore();
  };
  /**
   * A head round 0, 0, 18 high. What is in the face sits on a ball: when it turns, the far eye gets narrower, and the nose comes over
   * the edge. It gives back where the mouth, the two eyes and the ear at the back have gone, for whatever else belongs there.
   */
  const face = (g: Pen, { skin, shade, ear }: Skin, brows: string, { turn = 0, down = 0, open = 1, lift = 0, smile = 1, lids = 0, blush = 0, r = 1.4, shuts }: Mood) => {
    const round = (angle: number) => {
      const a = angle + turn * ROUND;
      return { x: 8.7 * Math.sin(a), wide: Math.max(0.16, Math.cos(a)) };
    };
    /** Nothing of `half` a width at this height goes over the edge of the face. */
    const within = (x: number, y: number, half: number) => {
      const edge = 8.5 * Math.sqrt(Math.max(0, 1 - (y / 8.8) ** 2)) - half;
      return Math.max(-edge, Math.min(edge, x));
    };
    const [nose, turned] = [9.2 * Math.sin(turn * NOSE), Math.min(1, Math.abs(turn))];
    const oneEar = (side: number, x: number) => {
      oval(g, ear, side * x, 1.2, 2, 2.6);
      if (blush) oval(g, `rgba(224,72,72,${(look.light ? 0.5 : 0.3) * blush})`, side * x, 1.2, 2, 2.6);
      line(g, shade, 0.5, `M${side * (x + 0.5)} -.1q${side * -1.5} .9 ${side * -0.2} 2.6`);
    };
    // The ear on the side it turns to goes behind the cheek; the other one sits at the back edge.
    for (const side of [-1, 1]) if (side * turn > 0) oneEar(side, 9 - 7 * turned);
    oval(g, skin, nose, 1.9 + down * 0.4, 1.9, 1.7);
    oval(g, skin, 0, 0, 8.6, 8.9);
    const back = 9 - 1.7 * turned;
    for (const side of [-1, 1]) if (side * turn <= 0) oneEar(side, back);
    const y = -0.5 + down;
    const sights = ([-1, 1] as const).map((side) => ({ side, ...round(side * 0.42) }));
    for (const { side, x, wide } of sights) {
      const [cheek, opened] = [round(side * 0.72), side === shuts ? 0 : open];
      at(g, x, y, 0, 1, () => {
        g.scale(Math.min(1, wide + 0.08), 1);
        eyes(g, [[0, 0]], r, opened, dark);
        if (!lids || opened < 0.2) return;
        // The lid lies over the upper part of the eye.
        const low = r * (2.4 * lids - 1.2);
        g.fillStyle = skin;
        g.fillRect(-r * 1.5, -r * 1.4, r * 3, low + r * 1.4);
        line(g, dark, 0.6, `M${-r * 1.1} ${low}Q0 ${low + 0.5} ${r * 1.1} ${low}`);
      });
      const [cy, cw, by] = [3.3 + down * 0.5, (1.8 + 0.9 * blush) * cheek.wide, y - 3.2 - lift];
      if (cheek.wide > 0.2) oval(g, `rgba(224,${110 - 26 * blush},${110 - 22 * blush},${0.4 + (look.light ? 0.24 : 0.06) * blush})`, within(cheek.x, cy, cw), cy, cw, 1.3 + 0.6 * blush);
      const bx = within(x, by, 1.2 * wide);
      line(g, brows, 0.9, `M${bx - 1.7 * wide} ${by}Q${bx} ${by - 1.1} ${bx + 1.7 * wide} ${by}`);
    }
    if (turned < 0.6) line(g, shade, 0.9, `M${nose - 0.9} ${2.2 + down * 0.6}q.9 .9 1.8 0`);
    const [{ x: middle, wide }, mouth] = [round(turn * 0.3), 4.9 + down * 0.6];
    const x = within(middle, mouth, 2.5 * wide);
    line(g, dark, 0.8, `M${x - 2.5 * wide} ${mouth}Q${x} ${mouth + 2 * smile} ${x + 2.5 * wide} ${mouth}`);
    return { x, wide, mouth, sights, y, back };
  };
  return { skinOf, hairOf, warmEdge, face };
}
