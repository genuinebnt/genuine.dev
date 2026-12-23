import { TAU, smooth, type Look } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { passed, places, traveller, type AlongStrip } from "../strip";

/** An egg rolls through the grass, and gets a painted band for every fifth of the page. */
export function easterStrip(look: Look): AlongStrip {
  const { light } = look;
  const pick = dayOrNight(look);

  return (g, w, p) => {
    const tip = w * p;
    const greens = light ? ["#6f9a52", "#86ae62", "#5b8647"] : ["#7fa866", "#96bd7a", "#688f55"];
    places(3, w, 3.2, (x, q, i) => {
      const grown = passed(x, tip - 6, 60);
      if (!grown) return;
      const h = (1.8 + q() * 2.8) * grown;
      line(g, greens[i % 3], 0.7, `M${x} .4 q${(q() - 0.5) * 1.6} ${-h * 0.6} ${(q() - 0.5) * 3} ${-h}`);
    });
    places(5, w, 74, (x, q, i) => {
      const grown = passed(x, tip - 20, 70);
      if (grown < 0.3) return;
      line(g, greens[2], 0.6, `M${x} 0 v${-5 * grown}`);
      at(g, x, -5.4 * grown, q(), 1.9 * grown, () => {
        for (let k = 0; k < 8; k++) at(g, 0, 0, (k * TAU) / 8, 1, () => fill(g, i % 2 ? pick("#fdf6ff", "#efe6f4") : pick("#fff3c2", "#f4e6b0"), "M0 0 q-.36 -.6 0 -1.1 q.36 .5 0 1.1 z"));
        fill(g, pick("#dba436", "#e8bd62"), "M-.32 0 a.32 .32 0 1 0 .64 0 a.32 .32 0 1 0 -.64 0");
      });
    });
    // An egg rolls along; a band is painted on it with every fifth of the page.
    const [rx, ry] = [5.6, 4.6];
    const turn = tip / 5.1;
    const lift = Math.abs(Math.sin(turn)) * (rx - ry);
    at(g, traveller(w, p, 9), -ry - lift, turn, 1, () => {
      const shell = "M-5.6 0 C-5.6 -3.4 -2.6 -4.7 .4 -4.6 C3.6 -4.5 5.6 -2.4 5.6 0 C5.6 2.4 3.6 4.5 .4 4.6 C-2.6 4.7 -5.6 3.4 -5.6 0 z";
      fill(g, pick("#fff8ec", "#f0e6d4"), shell);
      g.save();
      g.clip(new Path2D(shell));
      const bands: [number, number, string][] = [[-0.6, 1.9, "#e58fa6"], [2, 1.3, "#7fb3d8"], [-3, 1.3, "#f0c35a"], [3.7, 1.1, "#9ac48a"], [-4.7, 1, "#b59ad6"]];
      bands.forEach(([x, b, ink], i) => {
        const done = smooth(p * 5.2 - i);
        g.globalAlpha = done;
        g.fillStyle = ink;
        g.fillRect(x - b / 2, -5, b, 10);
      });
      if (p > 0.5) {
        g.globalAlpha = smooth(p * 4 - 2);
        for (const y of [-3, -1, 1, 3]) fill(g, "#fff", `M-1 ${y} a.42 .42 0 1 0 .84 0 a.42 .42 0 1 0 -.84 0`);
      }
      g.restore();
      line(g, pick("#b39a72", "#8a7a62"), 0.5, shell);
    });
  };
}
