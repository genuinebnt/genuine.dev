import { type Look } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { passed, places, traveller, type AlongStrip } from "../strip";

/** A skater, with frost growing on the ice behind. */
export function winterStrip(look: Look): AlongStrip {
  const { light } = look;
  const pick = dayOrNight(look);

  return (g, w, p) => {
    const tip = w * p;
    // Frost grows on what is behind the skater.
    const ice = light ? [84, 138, 186] : [186, 216, 242];
    const swell = (x: number) => 0.55 + 0.45 * Math.sin(x * 0.05 + Math.sin(x * 0.013) * 3);
    let needles = "";
    places(6, w, 1.7, (x, q) => {
      const h = (1.1 + swell(x) * (1.4 + q() * 2.4)) * passed(x, tip - 16, 90);
      if (h > 0.3) needles += `M${x} .2 l${0.15 * h + (q() - 0.5) * 1.1} ${-h}`;
    });
    line(g, `rgba(${ice},${light ? 0.7 : 0.6})`, 0.5, needles);
    const swing = Math.sin(tip * 0.05);
    at(g, traveller(w, p, 14), 0, 0.1, 0.98, () => {
      const coat = pick("#b8323c", "#d6545a"), dark = pick("#2f3b54", "#aebbd6"), skin = pick("#d9a987", "#e2b896");
      line(g, dark, 1.3, `M0 -5.4 L1 -2.6 L.4 -.6 M0 -5.4 L${-2.4 - swing} -3.4 L${-5 - swing * 1.4} ${-2.8 - swing * 0.6}`);
      line(g, pick("#6d7c96", "#dfe8f6"), 0.6, `M-1.2 -.1 h3.6 M${-6.4 - swing * 1.4} ${-2.4 - swing * 0.6} l2.4 -.9`);
      line(g, coat, 2.3, "M.2 -5.6 L1.6 -8.6");
      line(g, coat, 1.05, `M1.5 -8.3 L${4.6 + swing * 0.6} ${-7.6 + swing} M1.3 -8.2 L-1.6 ${-7.4 - swing}`);
      fill(g, skin, "M1 -10.6 a1.45 1.45 0 1 0 2.9 0 a1.45 1.45 0 1 0 -2.9 0");
      fill(g, dark, "M.8 -10.9 c0 -2.2 3 -2.4 3.2 -.4 z");
      line(g, pick("#d59a2c", "#f0c674"), 1, `M1.4 -9.1 C-1 -9.6 -2 ${-8.4 - swing} -4.4 ${-9.4 - swing}`);
    });
  };
}
