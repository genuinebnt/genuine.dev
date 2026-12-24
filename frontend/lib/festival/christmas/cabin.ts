import { kit } from "../kit";
import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import { snowInks } from "../snow";
import { DAY_LAMP, warmInk } from "./inks";

const TIMBER: Rgb = [146, 98, 64];
const BRICK: Rgb = [156, 84, 68];
/** Where the smoke comes from, measured from the middle of the cabin's foot. */
const CHIMNEY = { x: 12, y: -36 };

/** A log cabin in the snow, 50 wide and 38 high, with somebody at home. */
export function logCabin(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { wash, form, draw, disc, plate } = kit(look, light ? [84, 62, 54] : [190, 170, 158]);
  const warm = warmInk(look);
  const white = light ? "#ffffff" : tone(0.86, snow);
  const rim = light ? tone(0.45, snowEdge) : tone(0.6, [150, 172, 206]);
  const lit = light ? DAY_LAMP : `rgb(${warm})`;

  const cabin = (g: Pen) => {
    if (!light) {
      // The snow it stands on ends the light.
      g.save();
      g.beginPath();
      g.rect(-60, -70, 120, 71);
      g.clip();
      glow(g, 6, -9, 46, warm, 0.26);
      g.restore();
    }
    plate(g, CHIMNEY.x - 3.2, CHIMNEY.y + 1, 6.4, 14, 0.4, wash(BRICK, light ? 0.78 : 0.62), 0.45);
    form(g, `M${CHIMNEY.x - 4} ${CHIMNEY.y + 1.6} q4 -4 8 0 Z`, white, 0.35);
    form(g, "M-20 1 V-17 H20 V1 Z", wash(TIMBER, light ? 0.72 : 0.46), 0.5);
    draw(g, "M-20 -3 H20 M-20 -6.6 H20 M-20 -10.2 H20 M-20 -13.8 H20", 0.45, wash(TIMBER, light ? 1 : 0.7));
    // The ends of the logs, where the walls cross.
    for (const x of [-20, 20]) for (const y of [-1.2, -4.8, -8.4, -12, -15.6]) disc(g, x, y, 1.7, wash([214, 172, 122], light ? 0.9 : 0.6), 0.4);
    form(g, "M-12 1 V-11 Q-8.6 -13.6 -5.2 -11 V1 Z", wash([72, 108, 92], light ? 0.9 : 0.62), 0.45);
    g.strokeStyle = tone(light ? 0.85 : 0.6, [62, 122, 88]);
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(-8.6, -7.2, 1.8, 0, TAU);
    g.stroke();
    plate(g, 1.6, -12, 12, 8, 0.5, lit, 0.7);
    draw(g, "M7.6 -12 V-4 M1.6 -8 H13.6", 0.6);
    form(g, "M.8 -3.8 H14.4 Q14 -5.4 12 -5 Q7 -5.8 3.4 -5 Q1.2 -5.2 .8 -3.8 Z", white, 0.3);
    form(g, "M-26 -14.6 C-22 -20 -18 -28.6 -15 -30.4 H15 C18 -28.6 22 -20 26 -14.6 C22 -12.2 18 -15.4 13 -13.8 C7 -12.2 2 -15.4 -5 -13.8 C-12 -12.2 -18 -15.4 -26 -14.6 Z", white, 0);
    draw(g, "M-26 -14.6 C-22 -20 -18 -28.6 -15 -30.4 H15 C18 -28.6 22 -20 26 -14.6", 0.5, rim);
  };
  /** Smoke from its chimney, `high` over it, `turn` from 0 to 1 for one round. */
  const smoke = (g: Pen, turn: number, high: number) => {
    for (let i = 0; i < 8; i++) {
      const p = (turn + i / 8) % 1;
      g.fillStyle = light ? tone(0.2, snowEdge) : tone(0.3, [170, 186, 214]);
      g.globalAlpha = Math.sin(p * Math.PI) * 0.5;
      g.beginPath();
      g.arc(CHIMNEY.x + Math.sin(p * 4 + i) * 2 + p * 9, CHIMNEY.y - 2 - p * high, 1.4 + p * 3.6, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  return { cabin, smoke };
}
