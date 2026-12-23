import { glow, smooth, type Look } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { traveller, type AlongStrip } from "../strip";

/** A paper plane on its way to a heart, which fills when it arrives. */
export function valentineStrip(look: Look): AlongStrip {
  const { light } = look;
  const pick = dayOrNight(look);

  return (g, w, p) => {
    const tip = w * p;
    const flight = (x: number) => -6.4 - Math.sin(x * 0.028) * 2.6;
    const rosy = light ? [196, 70, 98] : [240, 146, 166];
    for (let d = 13; d < 150; d += 5) if (tip - d > 4) fill(g, `rgba(${rosy},${0.8 * (1 - d / 150)})`, `M${tip - d - 0.7} ${flight(tip - d)} a.7 .7 0 1 0 1.4 0 a.7 .7 0 1 0 -1.4 0`);
    const turn = Math.atan2(flight(tip + 2) - flight(tip - 2), 4);
    at(g, traveller(w, p), flight(tip), turn, 1, () => {
      fill(g, pick("#ffffff", "#f4e6e6"), "M8.4 -.6 L-8.6 -5.6 L-5.2 -.4 z");
      fill(g, pick("#e8c3cb", "#cda5ae"), "M8.4 -.6 L-5.2 -.4 L-4.4 4.6 z");
      fill(g, pick("#f8e3e7", "#e6cbd0"), "M8.4 -.6 L-5.2 -.4 L-7.6 2.6 z");
      line(g, pick("#b06a7a", "#8e5f6b"), 0.45, "M8.4 -.6 L-8.6 -5.6 L-5.2 -.4 L8.4 -.6 L-4.4 4.6 L-5.2 -.4");
    });
    const full = smooth((p - 0.985) / 0.015);
    const heart = "M0 4.4 C-7.4 -.4 -4.4 -5.6 0 -2.4 C4.4 -5.6 7.4 -.4 0 4.4 z";
    at(g, w - 13, -6.4, 0.06, 1.05 + full * 0.15, () => {
      if (full && !light) glow(g, 0, 0, 12, rosy, 0.4 * full);
      if (full) fill(g, `rgba(${light ? [206, 62, 90] : [232, 104, 130]},${full})`, heart);
      line(g, `rgba(${rosy},.85)`, 0.7, heart);
    });
  };
}
