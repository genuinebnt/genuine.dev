import type { Look, Pen, Rgb } from "./look";
import { lamplight } from "./lowSun";
import { dayOrNight, fill, line } from "./pen";

/** A street lamp 64 high, its foot at 0, 0. From dusk to dawn it is lit, and sheds light in `lamp`'s ink unless it is one of `many`: a picture has one warm light, and another lamp that stays dark would look broken. */
export function streetLamp(look: Look, lamp: Rgb, many = false) {
  const { light, tone } = look;
  const pick = dayOrNight(look);
  const { burns, shed } = lamplight(look, lamp);
  const unlit = pick("#e6edf5", tone(0.26, [150, 160, 184]));
  const lit = many ? tone(light ? 0.7 : 0.56, [255, 214, 140]) : "#ffe3a6";
  const iron = pick(tone(0.78, [58, 66, 84]), tone(0.5, [150, 160, 184]));
  return (g: Pen) => {
    if (!many) shed(g, 0, -57, 36, 0.22);
    fill(g, iron, "M-.9 -51 h1.8 V1 h-1.8 z M-3 1 q.2 -4.6 2 -6.4 h2 q1.8 1.8 2 6.4 z M-1.8 -30 h3.6 v1.4 h-3.6 z M-3 -51 h6 l-1.4 -1.8 h-3.2 z");
    fill(g, burns ? lit : unlit, "M-3 -52.6 L-4.2 -61 h8.4 L3 -52.6 z");
    line(g, iron, 0.7, "M-3 -52.6 L-4.2 -61 h8.4 L3 -52.6 z M0 -61 V-52.6");
    fill(g, iron, "M-5.2 -60.8 L-1.4 -64.6 h2.8 L5.2 -60.8 z M-.6 -67.4 h1.2 v3 h-1.2 z");
  };
}
