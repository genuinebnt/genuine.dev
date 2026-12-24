import { TAU, glow, seeded, smooth, type Look, type Rgb } from "../look";
import { at, fill, line } from "../pen";
import { passed, places, traveller, type AlongStrip } from "../strip";

/** A sparkler burns along, confetti lies behind it, and fireworks go up at the end. */
export function newYearStrip(look: Look): AlongStrip {
  const { light } = look;

  const party: Rgb[] = light ? [[196, 146, 44], [206, 96, 128], [72, 130, 190], [96, 150, 104]] : [[240, 200, 110], [232, 132, 158], [128, 180, 232], [142, 204, 152]];
  return (g, w, p) => {
    const tip = w * p;
    places(4, w, 46, (x, q, i) => {
      const down = passed(x, tip, 20);
      if (!down) return;
      g.fillStyle = `rgba(${party[i % 4]},${down})`;
      at(g, x, -1 - (1 - down) * 7, q() * 3 + (1 - down) * 4, 1, () => (i % 3 ? g.fillRect(-1.7, -0.7, 3.4, 1.4) : fill(g, `rgba(${party[i % 4]},${down})`, "M-1.3 0 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0")));
    });
    // A sparkler: its rays change with every bit of the page.
    const x = traveller(w, p, 0, 14);
    const q = seeded(Math.round(tip / 5) + 3);
    if (!light) glow(g, x, 0, 16, [250, 214, 140], 0.4);
    for (let i = 0; i < 15; i++) {
      const a = -Math.PI * (0.02 + (i + q() * 0.7) / 15.4), R = 4 + q() * 7.5;
      line(g, `rgba(${light ? [190, 132, 24] : [255, 222, 150]},${0.55 + q() * 0.45})`, 0.75, `M${x + Math.cos(a) * 1.8} ${Math.sin(a) * 1.8} L${x + Math.cos(a) * R} ${Math.sin(a) * R}`);
      if (i % 3 === 0) fill(g, light ? "#c98a1c" : "#ffeec2", `M${x + Math.cos(a) * (R + 1.6)} ${Math.sin(a) * (R + 1.6)} m-.7 0 a.7 .7 0 1 0 1.4 0 a.7 .7 0 1 0 -1.4 0`);
    }
    const done = smooth((p - 0.985) / 0.015);
    if (done)
      for (const [dx, y, R, k] of [[-34, -6, 7, 1], [-62, -4, 5, 2], [-14, -7, 6, 3]])
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          line(g, `rgba(${party[k]},${0.9 * done})`, 0.8, `M${w + dx + Math.cos(a) * R * 0.45} ${y + Math.sin(a) * R * 0.45} L${w + dx + Math.cos(a) * R * done} ${y + Math.sin(a) * R * done}`);
        }
  };
}
