import { smooth, type Look, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { eyes } from "../../small";

/** What a face does: how far its eyes are open, how much it smiles, how wide its mouth is open, and how far its brows are up. */
export type Mood = { open?: number; smile?: number; says?: number; brows?: number };
type Head = { skin: string; blush: string; shade: string; hair: string };

/**
 * A head with short hair for the people of Easter: its middle is at 0, 0 and it is 2 * `R` wide. `turn` goes from -1, seen from the side and
 * looking left, over 0, towards us, to 1. Mouth, nose and eyes lie on a ball: the far eye gets narrow and is gone before it comes to the edge.
 */
export function faces({ light }: Look) {
  const [dark, mouth] = light ? ["#2e2a30", "#6e4040"] : ["#15131a", "#4a2a2c"];
  return (g: Pen, { skin, blush, shade, hair }: Head, R: number, turn: number, { open = 1, smile = 1, says = 0, brows = 0 }: Mood, over?: (x: number, rx: number) => void) => {
    const angle = turn * 1.25;
    const lies = Math.sin(angle);
    const [x, y, rx, ry] = [R * 0.3 * lies, R * 0.12, R * (0.88 - 0.12 * Math.abs(lies)), R * 0.92];
    const on = (place: number) => [x + rx * 0.94 * Math.sin(place + angle), Math.cos(place + angle)] as const;
    oval(g, hair, -R * 0.08 * lies, -R * 0.08, R * 1.08, R * 1.06);
    g.save();
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.clip();
    // The hair over the forehead stays free, so that no rim of skin shines through it.
    fill(g, skin, `M${x - rx - 2} ${y - R * 0.4}Q${x - rx * 0.2} ${y - R * 0.46} ${x + rx * 0.1} ${y - R * 0.78}Q${x + rx * 0.5} ${y - R * 0.44} ${x + rx + 2} ${y - R * 0.42}V${R * 2}H${x - rx - 2}Z`);
    for (const side of [-1, 1]) {
      const [cx, near] = on(side * 0.86);
      if (near > 0) oval(g, blush, cx, y + R * 0.4, R * 0.24 * (0.4 + 0.6 * near), R * 0.17);
    }
    over?.(x, rx);
    // Seen from the side only half of the mouth is there, and that reaches further round the cheek.
    const wide = 0.36 + 0.3 * Math.abs(lies);
    // It follows the turn a little less than the nose does, and so stays well inside the cheek.
    const lipAt = (place: number) => x + rx * 0.9 * Math.sin(place + angle * 0.72);
    const [from, mid, to] = [lipAt(-wide), lipAt(0), lipAt(wide)];
    const lips = y + R * 0.5;
    if (says > 0.05) oval(g, mouth, mid, lips + R * 0.08, Math.max(R * 0.1, (to - from) * 0.24), R * (0.04 + 0.16 * says));
    else line(g, mouth, R * 0.075, `M${from} ${lips}Q${mid} ${lips + R * 0.3 * smile} ${to} ${lips - R * 0.04 * smile}`);
    g.restore();
    for (const side of [-1, 1]) {
      const [sight, near] = on(side * 0.46);
      const seen = smooth((near - 0.12) / 0.24);
      if (seen < 0.02) continue;
      // However far it has turned, an eye keeps off the edge of the face.
      const ex = Math.max(x - rx * 0.7, Math.min(x + rx * 0.7, sight));
      at(g, ex, y + R * 0.06, 0, 1, () => {
        g.scale(0.5 + 0.5 * near, 1);
        eyes(g, [[0, 0]], R * 0.145 * seen, open, dark);
      });
      if (brows && seen > 0.6) line(g, hair, R * 0.07, `M${ex - R * 0.16 * near} ${y - R * (0.26 + 0.12 * brows)}Q${ex} ${y - R * (0.34 + 0.12 * brows)} ${ex + R * 0.16 * near} ${y - R * (0.26 + 0.12 * brows)}`);
    }
    // The ear one sees is the one on this side.
    for (const side of [-1, 1]) {
      const [ex, near] = on(side * 1.62);
      if (near < -0.2) continue;
      oval(g, skin, ex, y + R * 0.06, R * 0.17, R * 0.22);
      oval(g, shade, ex, y + R * 0.08, R * 0.08, R * 0.12);
    }
    oval(g, Math.abs(lies) > 0.6 ? skin : shade, x + (rx + R * 0.04) * lies, y + R * 0.27, R * 0.13, R * 0.1);
  };
}
