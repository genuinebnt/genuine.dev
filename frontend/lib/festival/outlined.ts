import { elbow } from "./joints";
import { TAU, type Pen } from "./look";
import { at, fill, line } from "./pen";
import { mix, type Place } from "./people";

/** A limb with a joint in its middle: where it begins, where it would like to be, how long each half of it is, and the side to which its joint points. */
export type Limb = { from: Place; to: Place; half: number; bends: Place };

/** Flat shapes with one thin line round each of them, and arms and legs made of them, for the quiet pictures. `rim` is the ink of that line. */
export function outlined(rim: string) {
  const inked = (g: Pen, colour: string | CanvasGradient, path: string, wide = 0.9) => {
    fill(g, colour, path);
    if (wide) line(g, rim, wide, path);
  };
  const round = (g: Pen, colour: string | CanvasGradient, x: number, y: number, rx: number, ry = rx, turn = 0, wide = 0.9) => {
    g.fillStyle = colour;
    g.strokeStyle = rim;
    g.lineWidth = wide;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, TAU);
    g.fill();
    if (wide) g.stroke();
  };
  /** Something long: an arm, a leg, a pole. `wide` is without its line. */
  const pipe = (g: Pen, colour: string, wide: number, path: string, edge = 1.7) => {
    line(g, rim, wide + edge, path);
    line(g, colour, wide, path);
  };
  const inside = (g: Pen, shape: string, draw: () => void) => {
    g.save();
    g.clip(new Path2D(shape));
    draw();
    g.restore();
  };

  /** Where the joint and the end of a limb really are: it never gets longer than it is. */
  const reach = ({ from, to, half, bends }: Limb): readonly [joint: Place, end: Place] => {
    const wish = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const end = wish > half * 1.98 ? mix(from, to, (half * 1.98) / wish) : to;
    return [elbow(from, end, half, bends), end];
  };
  /** An arm of skin with a sleeve on it, and what the hand does, drawn round its wrist and pointing to the right. It gives back where the wrist is and how it is turned. */
  const arm = (g: Pen, limb: Limb, skin: string, sleeve: { colour: string; share?: number; wide?: number } | null, hand?: (g: Pen) => void, wide = 4.4) => {
    const [joint, end] = reach(limb);
    pipe(g, skin, wide, `M${limb.from}L${joint}L${end}`);
    const turn = Math.atan2(end[1] - joint[1], end[0] - joint[0]);
    if (hand) at(g, end[0], end[1], turn, 1, () => hand(g));
    if (sleeve) {
      // Up to 1 it ends above the elbow, up to 2 below it.
      const { colour, share = 0.62, wide: own = wide + 2 } = sleeve;
      const cuff = share <= 1 ? [mix(limb.from, joint, share)] : [joint, mix(joint, end, share - 1)];
      pipe(g, colour, own, `M${limb.from}L${cuff.join("L")}`);
    }
    return { joint, end, turn };
  };
  /** A leg to its heel. */
  const leg = (g: Pen, limb: Limb, colour: string, wide = 5.4) => {
    const [joint, end] = reach(limb);
    pipe(g, colour, wide, `M${limb.from}L${joint}L${end}`);
    return end;
  };

  return { inked, round, pipe, inside, reach, arm, leg };
}
