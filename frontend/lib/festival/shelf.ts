import type { Part } from "./costume";
import type { Pen, Rgb } from "./look";
import { stretchArea } from "./onTools";

/** A strip narrower than this has no room for anything to stand on it. */
const NARROWEST = 340;
/** How tall what stands on it may be, with the light round a lamp. */
const TALLEST = 112;
/** How high the ground rises in its middle. */
const RISE = 7;

/**
 * A low mound beside an admin page's title, on the card under it: a festival's own things stand on it. `at` gives the place a share of the
 * way along it, `top` how high the ground is there. The canvas reaches over the rest of the row, for what lies far behind. Without room there
 * is none.
 */
export function shelfBeside({ room }: Part) {
  if (!room || room.w < NARROWEST) return null;
  const { x: left, w, floor } = room;
  /** It comes down to the card at both ends, so its foot is the card's own edge. */
  const top = (x: number) => {
    const share = Math.min(1, Math.max(0, (x - left) / w));
    return floor - (RISE + Math.sin(x * 0.021 + 1) * 1.2) * Math.sin(share * Math.PI) ** 0.7;
  };
  const outline = (g: Pen) => {
    g.beginPath();
    for (let x = left; x <= left + w; x += 3) g.lineTo(x, top(x));
    g.lineTo(left + w, floor);
  };
  /** Fills the ground, and draws its edge where one is given. */
  const ground = (g: Pen, face: Rgb, strength: number, edge?: { ink: Rgb; strength: number }) => {
    g.fillStyle = `rgba(${face},${strength})`;
    outline(g);
    g.fill();
    if (!edge) return;
    g.strokeStyle = `rgba(${edge.ink},${edge.strength})`;
    g.lineWidth = 0.7;
    outline(g);
    g.stroke();
  };
  return { room, area: stretchArea(room, RISE + TALLEST), at: (share: number) => left + w * share, top, ground };
}
