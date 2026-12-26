import { elbow } from "../../joints";
import type { Pen } from "../../look";
import { oval } from "../../oval";
import { at, line } from "../../pen";
import { mix, type Head, type Mood, type Place } from "../../people";
import type { OutThere } from "./outThere";

/** Who is outside wears a suit, white, with a stripe in a colour of its own. Its feet are at 0, 0 and it is 74 high, and behind the glass of the helmet one can see the face. */
export function suitOf({ light, tone, rim, shell, shellDark, steel, steelDark, plate, burns, sign, head, blue, mint, warn }: OutThere, stripe: string, cloth: string = shell) {
  /** What there is to breathe, behind the shoulders, and before it the suit itself. */
  const body = (g: Pen) => {
    plate(g, steel, "M-14 -45H14V-22Q14 -20 12 -20H-12Q-14 -20 -14 -22Z");
    plate(g, cloth, "M-11 -42Q0 -46 11 -42C13 -34 12.6 -24 11 -16Q0 -12.6 -11 -16C-12.6 -24 -13 -34 -11 -42Z");
    line(g, stripe, 2.4, "M-11.6 -20.4Q0 -17 11.6 -20.4");
    plate(g, shellDark, "M-5.6 -34H5.6V-26H-5.6Z", 0.6);
    sign(g, mint, -2.6, -30, 1.3);
    sign(g, warn, 2, -30, 1.3);
  };
  /** One leg, from the hip down, turned by `turn`, and how far its boot is off the ground. */
  const leg = (g: Pen, side: number, turn: number, up = 0) => at(g, side * 5, -18 - up, turn, 1, () => {
    plate(g, cloth, "M-5 -2H5L5.4 12Q5 15 0 15Q-5 15 -5.4 12Z");
    plate(g, steelDark, `M${-5 * side} 11H${5 * side}V15Q${7 * side} 19 ${side} 19Q${-5 * side} 19 ${-5 * side} 15Z`, 0.6);
  });
  const sleeve = (g: Pen, shoulder: Place, hand: Place, to: Place) => {
    const bent = elbow(shoulder, hand, 14.6, to);
    for (const [colour, wide] of [[rim, 8.4], [cloth, 7]] as const) line(g, colour, wide, `M${shoulder}L${bent}L${mix(hand, bent, 0.16)}`);
  };
  const glove = (g: Pen, hand: Place) => { oval(g, rim, ...hand, 4); oval(g, stripe, ...hand, 3.3); };
  /** The helmet with its lamp, that is at the left (-1) or at the right. */
  const helmet = (g: Pen, who: Head, mood: Mood, lampSide: 1 | -1) => {
    plate(g, steel, "M-10 -43.6Q0 -47.6 10 -43.6V-40Q0 -43.6 -10 -40Z");
    oval(g, light ? tone(0.09, blue) : tone(0.2, blue), 0, -57, 16.4, 15.6);
    at(g, 0, -46.4, 0.04 * (mood.gaze?.[0] ?? 0), 1, () => head(g, who, mood));
    line(g, rim, 1.5, "M-16.4 -57A16.4 15.6 0 1 0 16.4 -57A16.4 15.6 0 1 0 -16.4 -57");
    line(g, light ? "#ffffff" : "rgba(255,255,255,.5)", 1.6, "M-12.6 -61.6Q-10.8 -67 -6 -69.6");
    plate(g, shell, `M${lampSide * 20} -61H${lampSide * 14.4}V-53H${lampSide * 20}Z`, 0.7);
    oval(g, burns ? "#ffe9bd" : steel, lampSide * 20.4, -57, 1.8, 3.6);
  };
  return { body, leg, sleeve, glove, helmet };
}
