import { glow, type Look, type Pen, type Rgb } from "./look";
import { dayOrNight, fill, line } from "./pen";

/** A street lamp 64 high, its foot at 0, 0. After dark it is lit, in `lamp`'s ink, unless `isLit` says that it is only a post. */
export function streetLamp(look: Look, lamp: Rgb, isLit = true) {
  const { light, tone } = look;
  const pick = dayOrNight(look);
  const iron = pick(tone(0.78, [58, 66, 84]), tone(0.5, [150, 160, 184]));
  return (g: Pen) => {
    if (!light && isLit) glow(g, 0, -57, 36, lamp, 0.22);
    fill(g, iron, "M-.9 -51 h1.8 V1 h-1.8 z M-3 1 q.2 -4.6 2 -6.4 h2 q1.8 1.8 2 6.4 z M-1.8 -30 h3.6 v1.4 h-3.6 z M-3 -51 h6 l-1.4 -1.8 h-3.2 z");
    fill(g, pick("#e6edf5", isLit ? "#ffe3a6" : tone(0.26, [150, 160, 184])), "M-3 -52.6 L-4.2 -61 h8.4 L3 -52.6 z");
    line(g, iron, 0.7, "M-3 -52.6 L-4.2 -61 h8.4 L3 -52.6 z M0 -61 V-52.6");
    fill(g, iron, "M-5.2 -60.8 L-1.4 -64.6 h2.8 L5.2 -60.8 z M-.6 -67.4 h1.2 v3 h-1.2 z");
  };
}
