import { type Look } from "../look";
import { at, fill, line } from "../pen";
import { passed, places, traveller, type AlongStrip } from "../strip";

/** A maple leaf that turns from green to red down the page, with others lying where it has been. */
export function autumnStrip(look: Look): AlongStrip {
  const { light } = look;

  const LEAF = "M0 6 L.4 2.6 L4.6 3.4 L3.6 1.6 L7 -1.4 L4.6 -1.6 L5 -3.6 L2.4 -2 L1.6 -4.4 L0 -7 L-1.6 -4.4 L-2.4 -2 L-5 -3.6 L-4.6 -1.6 L-7 -1.4 L-3.6 1.6 L-4.6 3.4 L-.4 2.6 z";
  return (g, w, p) => {
    const tip = w * p;
    // Green where the page begins, then amber and red.
    const turned = (share: number, dark: number) => {
      const inks = light ? [[112, 142, 66], [206, 146, 40], [192, 82, 42]] : [[146, 174, 94], [232, 176, 84], [218, 112, 72]];
      const u = Math.min(1.999, share * 2), i = Math.floor(u);
      return `rgb(${inks[i].map((v, k) => Math.round((v + (inks[i + 1][k] - v) * (u - i)) * dark))})`;
    };
    const maple = (size: number, share: number) => {
      fill(g, turned(share, 1), LEAF);
      line(g, turned(share, light ? 0.68 : 0.62), 0.5 / size, "M0 7.6 V-5 M0 1.4 L4.8 -1.6 M0 1.4 L-4.8 -1.6");
    };
    places(7, w, 58, (x, q, i) => {
      const down = passed(x, tip - 10, 40);
      if (!down) return;
      const size = 0.4 + q() * 0.16;
      g.globalAlpha = Math.min(1, down * 2);
      at(g, x, -2 - (1 - down) * 6, (q() - 0.5) * 2 + Math.PI / 2 * (i % 2 ? 1 : -1) + (1 - down) * 2, size, () => maple(size, x / w));
      g.globalAlpha = 1;
    });
    const sway = Math.sin(tip * 0.026);
    at(g, traveller(w, p, 11), -6.6 - Math.abs(Math.cos(tip * 0.026)) * 1.4, sway * 0.75 + 0.5, 0.8, () => maple(0.8, p));
  };
}
