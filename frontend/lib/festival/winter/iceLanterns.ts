import { TAU, type Look, type Pen } from "../look";
import { putSprite, spriteOf } from "../sprite";
import { EVENING_LAMP } from "../twilight";
import { winterInks } from "./inks";

type Lantern = { x: number; y: number; size: number };

/** Where people step off the bank onto the ice, and where the way comes out at the rink. */
const WAY = { shore: { x: 1228, y: 175.5, size: 0.98 }, rink: { x: 1203, y: 162, size: 0.72 } };
/** Two at a time along the way, so however much is read it stays a way and the ice stays open. */
const PAIRS = 3;
/** Then along the edge of the rink, outside the skaters' round: at which angles, from the way to the igloo, and open where the way comes in. */
const EDGE = [-0.34, 0.28, -0.5, 0.45, -0.66, 0.62, -0.81, 0.78];
/** How many posts put a lantern out. */
export const LANTERNS = PAIRS * 2 + EDGE.length;

/**
 * Blocks of ice with a candle in them, lit in the evening, one for each of the first finished posts: first on both sides of the way from the bank to the skaters,
 * then round the rink, `round` being where the skaters go.
 */
export function iceLanterns(look: Look, round: { x: number; y: number; rx: number; ry: number }) {
  const { light, tone, isLit } = look;
  const { ice } = winterInks(look);
  const { shore, rink } = WAY;
  const way = Array.from({ length: PAIRS * 2 }, (_, i): Lantern => {
    const far = Math.floor(i / 2) / (PAIRS - 1);
    const size = shore.size + (rink.size - shore.size) * far;
    const side = i % 2 ? -1 : 1;
    return { x: shore.x + (rink.x - shore.x) * far + side * 3, y: shore.y + (rink.y - shore.y) * far + side * 4.4 * size, size };
  });
  const edge = EDGE.map((turn): Lantern => {
    const near = Math.sin(turn * Math.PI);
    return { x: round.x + Math.cos(turn * Math.PI) * (round.rx + 10), y: round.y + near * (round.ry + 4.5), size: 0.62 + near * 0.12 };
  });
  const furthestFirst = [...way, ...edge].slice(0, look.finished).sort((a, b) => a.y - b.y);

  /** One lantern, its foot at 0, 0. */
  const lantern = (burns: boolean) => (g: Pen) => {
    if (burns) {
      g.save();
      g.scale(1, 0.34);
      const pool = g.createRadialGradient(0, 0, 0, 0, 0, 17);
      pool.addColorStop(0, light ? `rgba(${EVENING_LAMP},.3)` : "rgba(255,196,110,.34)");
      pool.addColorStop(1, `rgba(${light ? EVENING_LAMP : "255,190,110"},0)`);
      g.fillStyle = pool;
      g.fillRect(-18, -18, 36, 36);
      g.restore();
    }
    const body = g.createLinearGradient(0, -8, 0, 0);
    body.addColorStop(0, light ? tone(0.3, ice) : "rgba(210,226,246,.6)");
    body.addColorStop(0.5, burns ? "#ffd792" : light ? "#ffffff" : tone(0.4, ice));
    body.addColorStop(1, burns ? "#ffb95e" : tone(light ? 0.36 : 0.26, ice));
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-3.2, 0);
    g.lineTo(-2.7, -6.6);
    g.quadraticCurveTo(0, -7.6, 2.7, -6.6);
    g.lineTo(3.2, 0);
    g.quadraticCurveTo(0, 1.2, -3.2, 0);
    g.fill();
    g.strokeStyle = light ? tone(0.62, ice) : "rgba(230,240,255,.8)";
    g.lineWidth = 0.5;
    g.stroke();
    g.beginPath();
    g.ellipse(0, -6.7, 2.7, 0.8, 0, 0, TAU);
    g.stroke();
    if (!burns) {
      // The candle waits for the dark.
      g.fillStyle = light ? "#fdf6e6" : tone(0.7, ice);
      g.fillRect(-1, -3.4, 2, 3.2);
      g.strokeStyle = tone(0.8, ice);
      g.beginPath();
      g.moveTo(0, -3.4);
      g.lineTo(0, -4.6);
      g.stroke();
      return;
    }
    g.fillStyle = "#fff6dc";
    g.beginPath();
    g.ellipse(0, -2.6, 0.8, 1.7, 0, 0, TAU);
    g.fill();
    const halo = g.createRadialGradient(0, -3, 0, 0, -3, 10);
    halo.addColorStop(0, light ? `rgba(${EVENING_LAMP},.26)` : "rgba(255,200,120,.34)");
    halo.addColorStop(1, `rgba(${light ? EVENING_LAMP : "255,200,120"},0)`);
    g.fillStyle = halo;
    g.fillRect(-10, -13, 20, 20);
  };
  const [waiting, burning] = [false, true].map((burns) => spriteOf(18, look.dpr * 1.25, lantern(burns)));
  const put = (g: Pen, some: Lantern[]) => {
    for (const { x, y, size } of some) putSprite(g, isLit(x) ? burning : waiting, x, y, size);
  };
  return {
    /** Those on the far side of the rink, which the skaters pass in front of. */
    beyond: (g: Pen) => put(g, furthestFirst.filter(({ y }) => y < round.y)),
    before: (g: Pen) => put(g, furthestFirst.filter(({ y }) => y >= round.y)),
  };
}
