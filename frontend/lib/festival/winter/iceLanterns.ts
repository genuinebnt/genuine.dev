import { TAU, type Look, type Pen } from "../look";
import { putSprite, spriteOf } from "../sprite";
import { EVENING_LAMP } from "../twilight";
import { winterInks } from "./inks";

type Lantern = { x: number; y: number; size: number };

/** Blocks of ice with a candle in them, lit in the evening, one for each finished post: first round the rink, whose middle is at `rinkX`, `rinkY`, then along the near bank. */
export function iceLanterns(look: Look, rinkX: number, rinkY: number, bank: (x: number) => number) {
  const { light, tone, isLit } = look;
  const { ice } = winterInks(look);
  const round: Lantern[] = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * TAU + 0.3;
    return { x: rinkX + Math.cos(a) * 124, y: rinkY + Math.sin(a) * 15, size: 0.86 + Math.sin(a) * 0.24 };
  });
  const ashore: Lantern[] = [[1376, 15], [1412, 13], [1268, 4], [1348, 14], [1286, 6], [1432, 15], [1394, 17], [1300, 9]].map(([x, down]) => ({ x, y: bank(x) + down, size: 1.2 }));
  const lit = [...round, ...ashore].slice(0, look.finished);
  const behind = lit.filter(({ y }) => y < rinkY);
  const before = lit.filter(({ y }) => y >= rinkY);

  /** One lantern, its foot at 0, 0. */
  const lantern = (burns: boolean) => (g: Pen) => {
    if (burns) {
      g.save();
      g.scale(1, 0.34);
      const pool = g.createRadialGradient(0, 0, 0, 0, 0, 17);
      pool.addColorStop(0, light ? `rgba(${EVENING_LAMP},.6)` : "rgba(255,196,110,.42)");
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
    halo.addColorStop(0, light ? `rgba(${EVENING_LAMP},.5)` : "rgba(255,200,120,.42)");
    halo.addColorStop(1, `rgba(${light ? EVENING_LAMP : "255,200,120"},0)`);
    g.fillStyle = halo;
    g.fillRect(-10, -13, 20, 20);
  };
  const [waiting, burning] = [false, true].map((burns) => spriteOf(18, look.dpr * 1.25, lantern(burns)));
  const put = (g: Pen, lanterns: Lantern[]) => {
    for (const { x, y, size } of lanterns) putSprite(g, isLit(x) ? burning : waiting, x, y, size);
  };
  return { behindSkaters: (g: Pen) => put(g, behind), beforeSkaters: (g: Pen) => put(g, before) };
}
