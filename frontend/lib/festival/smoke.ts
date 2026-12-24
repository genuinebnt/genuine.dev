import { TAU, type Look, type Pen } from "./look";
import { snowInks } from "./snow";

/** Thin smoke rising from 0, 0 and drifting to the right, `high` over it. `turn` is from 0 to 1 for one round. */
export function thinSmoke(look: Look) {
  const { light, tone } = look;
  const ink = light ? tone(0.2, snowInks(look).snowEdge) : tone(0.3, [170, 186, 214]);
  return (g: Pen, turn: number, high: number) => {
    g.fillStyle = ink;
    for (let i = 0; i < 8; i++) {
      const p = (turn + i / 8) % 1;
      g.globalAlpha = Math.sin(p * Math.PI) * 0.5;
      g.beginPath();
      g.arc(Math.sin(p * 4 + i) * 2 + p * 9, -2 - p * high, 1.4 + p * 3.6, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
}
