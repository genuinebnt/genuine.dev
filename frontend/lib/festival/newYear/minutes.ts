import { around, type Drawing, type Part } from "../costume";
import { TAU, type Look, type Pen } from "../look";
import { stroke } from "../pen";
import { partyInks } from "./inks";

/** The dial at the end of the line, and how far apart the marks for one minute are. */
const DIAL = 8;
const MINUTE = 8;
/** What the clock says on one line after the other: it gets later down the page, and stays at midnight. */
const MINUTES_LEFT = [15, 5, 0];

/** The minutes of the old year in place of a section's line, up to a clock that has almost come round. */
export function minutesLine(look: Look) {
  const { light, tone } = look;
  const { gold, rose } = partyInks(look);
  const brass = tone(light ? 0.9 : 0.86, gold);

  const clock = (g: Pen, x: number, left: number) => {
    g.fillStyle = light ? "#fffdf8" : "#17140f";
    g.strokeStyle = brass;
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(x, 0, DIAL, 0, TAU);
    g.fill();
    g.stroke();
    const hand = (turn: number, long: number, width: number, ink: string) => stroke(g, ink, width, x, 0, x + Math.sin(turn * TAU) * long, -Math.cos(turn * TAU) * long);
    for (let i = 0; i < 4; i++) stroke(g, tone(0.5), 0.7, x + Math.sin((i * TAU) / 4) * 5.6, -Math.cos((i * TAU) / 4) * 5.6, x + Math.sin((i * TAU) / 4) * 6.7, -Math.cos((i * TAU) / 4) * 6.7);
    g.lineCap = "round";
    hand(-left / 720, 3.4, 1.3, tone(0.8));
    hand(-left / 60, 5.6, 0.9, tone(light ? 0.95 : 0.9, rose));
    g.lineCap = "butt";
  };

  return ({ box, index }: Part): Drawing => ({
    area: around(box, 11),
    replaces: true,
    still: (g) => {
      g.save();
      g.translate(0, box.h / 2);
      const dial = box.w - DIAL - 1.4;
      const last = dial - DIAL - 6;
      for (let i = 0, x = last; x > 0; i++, x -= MINUTE) {
        const isFive = i % 5 === 0;
        stroke(g, isFive ? brass : tone(0.34), isFive ? 1.5 : 1, x, isFive ? -4.4 : -2.4, x, isFive ? 4.4 : 2.4);
      }
      clock(g, dial, MINUTES_LEFT[Math.min(index, MINUTES_LEFT.length - 1)]);
      g.restore();
    },
  });
}
