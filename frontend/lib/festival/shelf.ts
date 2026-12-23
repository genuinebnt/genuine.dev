import type { Area, Part } from "./costume";
import type { Pen, Rgb } from "./look";

/** A strip narrower than this has no room for anything to stand on it. */
const NARROWEST = 340;
/** How tall what stands on it may be. */
const TALLEST = 86;

/**
 * A strip of ground beside an admin page's title, in the room its row leaves free: a festival's own things stand on it. `at` gives the
 * place a share of the way along it, `top` how high the ground is there. Without room there is none.
 */
export function shelfBeside({ box, room }: Part) {
  if (!room || room.w < NARROWEST) return null;
  const base = box.h - 7;
  const top = (x: number) => base - 5 - Math.sin(((x - room.x) / room.w) * Math.PI) * 5 - Math.sin(x * 0.021 + 1) * 1.6;
  const area: Area = { x: room.x - 10, y: base - TALLEST - 6, w: room.w + 20, h: TALLEST + 18 };
  /** Fills the ground, thinning out at both ends, and draws its edge where one is given. */
  const ground = (g: Pen, face: Rgb, strength: number, edge?: { ink: Rgb; strength: number }) => {
    const fading = (ink: Rgb, alpha: number) => {
      const G = g.createLinearGradient(room.x, 0, room.x + room.w, 0);
      for (const [share, a] of [[0, 0], [0.12, alpha], [0.88, alpha], [1, 0]]) G.addColorStop(share, `rgba(${ink},${a})`);
      return G;
    };
    const line = () => {
      for (let x = room.x; x <= room.x + room.w; x += 3) g.lineTo(x, top(x));
    };
    g.fillStyle = fading(face, strength);
    g.beginPath();
    g.moveTo(room.x, base + 6);
    line();
    g.quadraticCurveTo(room.x + room.w / 2, base + 9, room.x, base + 6);
    g.fill();
    if (!edge) return;
    g.strokeStyle = fading(edge.ink, edge.strength);
    g.lineWidth = 0.7;
    g.beginPath();
    line();
    g.stroke();
  };
  return { area, at: (share: number) => room.x + room.w * share, top, ground };
}
