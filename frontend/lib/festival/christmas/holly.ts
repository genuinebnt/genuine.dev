import type { Part } from "../costume";
import { TAU, smooth, type Look, type Pen, type Rgb } from "../look";
import { besideParts } from "../onTools";
import { at } from "../pen";

const LEAF: Rgb = [64, 138, 96];
const RIBBON: Rgb = [206, 62, 70];
/** One edge of a holly leaf, 10.4 long: a point at each of these, and the edge hollow between them. */
const POINTS = [[0, 0], [2.2, 2.5], [4.6, 3.2], [7.2, 2.2], [10.4, 0]];
/** Where the berries of a finished wreath sit, in the order they appear: up both sides from the bow, clear of the snow on top. */
const BERRIES = [2.2, 0.95, 2.75, 0.4, 3.3, -0.15, 3.85, -0.65];

/** Holly, berries and a ribbon: what Christmas gives a reader for what they have read. */
export function holly(look: Look) {
  const { light, tone } = look;
  const red = light ? "#b8323c" : tone(0.82, [226, 84, 84]);

  const berry = (g: Pen, x: number, y: number, R = 1.5) => {
    if (R <= 0) return;
    g.fillStyle = red;
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.75)";
    g.beginPath();
    g.arc(x - R * 0.3, y - R * 0.35, R * 0.28, 0, TAU);
    g.fill();
  };
  const leaf = (g: Pen, turn: number, shade: number) => {
    g.save();
    g.rotate(turn);
    g.fillStyle = tone(shade, LEAF);
    g.strokeStyle = tone(light ? 0.95 : 0.34, LEAF);
    g.lineWidth = 0.45;
    g.beginPath();
    g.moveTo(0, 0);
    for (const [side, edge] of [[-1, POINTS], [1, [...POINTS].reverse()]] as const)
      for (let i = 1; i < edge.length; i++) {
        const [[fromX, fromY], [x, y]] = [edge[i - 1], edge[i]];
        g.quadraticCurveTo((fromX + x) / 2, side * ((fromY + y) / 2 - 0.9), x, side * y);
      }
    g.fill();
    g.stroke();
    g.strokeStyle = light ? "rgba(255,255,255,.55)" : "rgba(210,236,220,.4)";
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(1, 0);
    g.lineTo(9, 0);
    g.stroke();
    g.restore();
  };
  /** Two leaves and three berries, about 22 wide at size 1. */
  const sprig = (g: Pen, x: number, y: number, size: number) => {
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    leaf(g, 0.42, light ? 0.82 : 0.72);
    leaf(g, Math.PI - 0.42, light ? 0.7 : 0.6);
    berry(g, -1.7, -0.6, 1.9);
    berry(g, 1.9, -0.2, 1.9);
    berry(g, 0.2, 2.4, 1.9);
    g.restore();
  };

  /** The same, lying: its leaves flat to both sides with their lowest points at y, and its berries on top. About 20 wide and 9 high at size 1. */
  const lyingSprig = (g: Pen, x: number, y: number, size: number) =>
    at(g, x, y - 4.1 * size, 0, size, () => {
      leaf(g, 0.2, light ? 0.82 : 0.72);
      leaf(g, Math.PI - 0.2, light ? 0.7 : 0.6);
      berry(g, -1.8, -0.3, 2);
      berry(g, 1.9, 0, 2);
      berry(g, 0.1, -2.9, 2);
    });

  /** A ribbon tied in a bow, its knot at x, y. `open` from 0 to 1 while it is being tied. */
  const bow = (g: Pen, x: number, y: number, open: number) => {
    if (open <= 0) return;
    const face = tone(light ? 0.88 : 0.84, RIBBON);
    const fold = tone(light ? 0.98 : 0.62, RIBBON);
    g.save();
    g.translate(x, y);
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side * open, open);
      g.fillStyle = fold;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(1.4, 4, 3, 7, 4.6, 12.4);
      g.lineTo(6.2, 10.2);
      g.lineTo(8.8, 10.8);
      g.bezierCurveTo(6.4, 6, 3.6, 2.6, 0, -0.6);
      g.fill();
      g.fillStyle = face;
      g.beginPath();
      g.moveTo(0, -1);
      g.bezierCurveTo(3, -6, 9.6, -6.8, 9.8, -2);
      g.bezierCurveTo(9.8, 2.6, 4, 2.6, 0, 1);
      g.fill();
      g.fillStyle = fold;
      g.beginPath();
      g.moveTo(1.4, -0.4);
      g.bezierCurveTo(4, -3.4, 7.4, -4, 7.6, -1.7);
      g.bezierCurveTo(7.4, 0.7, 4, 0.8, 1.4, 0.3);
      g.fill();
      g.restore();
    }
    g.fillStyle = face;
    g.strokeStyle = fold;
    g.lineWidth = 0.5;
    g.beginPath();
    g.roundRect(-1.9, -2.1, 3.8, 4.4, 1.3);
    g.fill();
    g.stroke();
    g.restore();
  };
  /** Down the left of a series' parts hangs a ribbon from its bow, with a sprig of holly at each part that is read. */
  const ribbonDown = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const half = phone ? 1.3 : 1.7;
      const end = foot + 8;
      const hang = (y: number) => x + Math.sin(y * 0.045) * (phone ? 0.8 : 1.3);
      g.fillStyle = tone(light ? 0.88 : 0.84, RIBBON);
      g.beginPath();
      for (let y = -4; y <= end; y += 3) g.lineTo(hang(y) - half, y);
      g.lineTo(hang(end) - half, end + 3);
      g.lineTo(hang(end), end);
      g.lineTo(hang(end) + half, end + 3);
      for (let y = end; y >= -4; y -= 3) g.lineTo(hang(y) + half, y);
      g.fill();
      g.strokeStyle = light ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.24)";
      g.lineWidth = 0.5;
      g.beginPath();
      for (let y = -4; y <= end; y += 3) g.lineTo(hang(y) - half * 0.4, y);
      g.stroke();
      at(g, hang(-4), -4, 0, phone ? 0.5 : 0.62, () => bow(g, 0, 0, 1));
      for (const { y, read } of rows) if (read) sprig(g, hang(y), y - 1, phone ? 0.7 : 0.86);
    });

  /** What a wreath of radius `R` gets once the post is finished: berries one after another, then its bow. `p` from 0 to 1. */
  const finishWreath = (g: Pen, x: number, y: number, R: number, p: number) => {
    BERRIES.forEach((a, i) => {
      const grown = smooth(p * 1.8 * BERRIES.length - i * 1.1);
      const spot = [x + Math.cos(a) * R, y + Math.sin(a) * R] as const;
      berry(g, ...spot, 1.9 * grown);
      berry(g, spot[0] + Math.cos(a + 1.6) * 3, spot[1] + Math.sin(a + 1.6) * 3, 1.6 * grown);
    });
    bow(g, x, y + R + 0.5, smooth((p - 0.6) / 0.4));
  };

  return { berry, bow, sprig, lyingSprig, ribbonDown, finishWreath };
}
