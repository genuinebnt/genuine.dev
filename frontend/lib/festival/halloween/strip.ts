import { glow, smooth, type Look } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { passed, places, traveller, type AlongStrip } from "../strip";

/** A bat over a vine with small pumpkins, and a large one at the end whose face lights when the page is read. */
export function halloweenStrip(look: Look): AlongStrip {
  const { light } = look;
  const pick = dayOrNight(look);

  return (g, w, p) => {
    const tip = w * p;
    const black = pick("#2c2438", "#b9aecb");
    const flap = Math.sin(tip * 0.12);
    /** A pumpkin 11 wide with its foot at 0. */
    const gourd = () => {
      const skin = light ? ["#d9782c", "#c4641e", "#e58d42"] : ["#c9702f", "#a9571f", "#dd8a45"];
      fill(g, skin[1], "M-5.6 -4.4 C-5.6 -8 -2.6 -8.8 0 -8.4 C2.6 -8.8 5.6 -8 5.6 -4.4 C5.6 -.8 2.8 .2 0 .1 C-2.8 .2 -5.6 -.8 -5.6 -4.4 z");
      fill(g, skin[0], "M-3.8 -4.4 C-3.8 -8 -1.6 -8.8 0 -8.4 C1.6 -8.8 3.8 -8 3.8 -4.4 C3.8 -.8 1.8 .2 0 .1 C-1.8 .2 -3.8 -.8 -3.8 -4.4 z");
      fill(g, skin[2], "M-1.6 -4.4 C-1.6 -7.6 -.8 -8.6 0 -8.4 C.8 -8.6 1.6 -7.6 1.6 -4.4 C1.6 -1 .8 .2 0 .1 C-.8 .2 -1.6 -1 -1.6 -4.4 z");
      line(g, pick("#5f7a3c", "#8aa860"), 1.1, "M0 -8.4 q-.2 -1.8 1.2 -2.6");
    };
    const wing = (side: number) => {
      const up = -2.4 - flap * 2.4;
      const x = (v: number) => v * side;
      return `M0 -1.4 Q${x(3)} ${up - 2.6} ${x(9.4)} ${up} Q${x(8)} ${up + 1.4} ${x(7.8)} ${up + 3.4} Q${x(6)} ${up + 1.8} ${x(4.9)} ${up + 4} Q${x(3.4)} ${up + 2.6} ${x(1.6)} 2.2 z`;
    };
    // A vine creeps along the part that is read, with small pumpkins on it.
    const vine = light ? "#6d7f45" : "#7f9560";
    const low = (x: number) => -0.9 - Math.sin(x * 0.06) * 0.7;
    g.beginPath();
    for (let x = 0; x <= tip - 14; x += 4) g.lineTo(x, low(x));
    g.strokeStyle = vine;
    g.lineWidth = 0.8;
    g.stroke();
    places(9, w, 31, (x, q, i) => {
      const grown = passed(x, tip - 20, 60);
      if (!grown) return;
      if (i % 5 === 2) return at(g, x, 0.3, 0, (0.5 + q() * 0.14) * grown, () => gourd());
      if (i % 3 === 0) return line(g, vine, 0.55, `M${x} ${low(x)} q1.6 -3.6 3.4 -3 q1.4 .8 .2 1.8 q-1 .4 -1.1 -.6`);
      at(g, x, low(x), (q() - 0.5) * 1.2, grown, () => {
        fill(g, i % 2 ? vine : light ? "#8d9a52" : "#97a86c", "M0 0 L-1.2 -1.4 L-3.4 -1.6 L-2.4 -3 L-2.8 -4.6 L-1 -4.1 L0 -5.4 L1 -4.1 L2.8 -4.6 L2.4 -3 L3.4 -1.6 L1.2 -1.4 z");
      });
    });
    at(g, traveller(w, p, 29), -6.8 - flap * 0.8, 0.12, 0.92, () => {
      fill(g, black, wing(1));
      fill(g, black, wing(-1));
      fill(g, black, "M-1.7 -1 Q-1.9 -3 -1.4 -4.4 L-.5 -3.3 H.5 L1.4 -4.4 Q1.9 -3 1.7 -1 Q1.4 3 0 3.4 Q-1.4 3 -1.7 -1 z");
      fill(g, pick("#f0c35a", "#2c2438"), "M-.9 -1.9 a.34 .34 0 1 0 .68 0 a.34 .34 0 1 0 -.68 0 M.24 -1.9 a.34 .34 0 1 0 .68 0 a.34 .34 0 1 0 -.68 0");
    });
    const lit = smooth((p - 0.985) / 0.015);
    at(g, w - 13, 0, 0, 1, () => {
      if (lit && !light) glow(g, 0, -4.4, 15, [250, 178, 84], 0.5 * lit);
      gourd();
      const face = "M-2.9 -5 l1 -1.4 l1 1.4 z M.9 -5 l1 -1.4 l1 1.4 z M-3 -3.4 q3 1.6 6 0 q-1 2.4 -3 2.4 q-2 0 -3 -2.4 z";
      fill(g, lit ? `rgba(255,224,140,${lit})` : "rgba(60,28,10,.72)", face);
    });
  };
}
