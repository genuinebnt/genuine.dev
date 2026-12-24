import { glow, smooth, type Look, type Pen } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { passed, places, traveller, type AlongStrip } from "../strip";

/** A sleigh over the snow that has settled on what is read, and a fir at the end whose star lights when the page is. */
export function christmasStrip(look: Look): AlongStrip {
  const { light, tone } = look;
  const pick = dayOrNight(look);

  const pine = light ? [54, 116, 86] : [92, 156, 120];
  /** 10.6 high at size 1. */
  const smallFir = (g: Pen, x: number, size: number) =>
    at(g, x, 0, 0, size, () => {
      fill(g, pick("#7a5a3c", "#8a6a4c"), "M-.7 0 v-2.4 h1.4 v2.4 z");
      for (const [y, r, h] of [[-1.6, 4.4, 4.6], [-4.4, 3.4, 4.2], [-7, 2.3, 3.6]]) fill(g, tone(light ? 0.86 : 0.7, pine), `M${-r} ${y} L0 ${y - h} L${r} ${y} Q0 ${y + 1} ${-r} ${y} z`);
    });

  return (g, w, p) => {
    const tip = w * p;
    // Snow has settled on the part that is read, thinner towards the sleigh.
    const deep = (x: number) => (1.7 + Math.sin(x * 0.043) * 0.7 + Math.sin(x * 0.11 + 2) * 0.5) * Math.min(1, x / 14) * smooth((tip - x) / 70 + 0.25);
    g.beginPath();
    g.moveTo(0, 0.6);
    for (let x = 0; x <= tip; x += 3) g.lineTo(x, -deep(x));
    g.lineTo(tip, 0.6);
    g.fillStyle = pick("#ffffff", tone(0.86, [222, 232, 246]));
    g.fill();
    if (light) {
      g.strokeStyle = tone(0.4, [128, 156, 194]);
      g.lineWidth = 0.6;
      g.stroke();
    }
    // What the sleigh has gone past: firs, and now and then a house.
    places(3, w, 74, (x, q, i) => {
      const up = passed(x, tip - 14, 26);
      if (!up || x > w - 76) return;
      at(g, x, -0.8, 0, up, () => {
        if (i % 3 === 1) {
          fill(g, tone(light ? 0.62 : 0.5, i % 2 ? [156, 84, 68] : [98, 122, 158]), "M-3.6 0 V-3.8 H3.6 V0 Z");
          fill(g, pick("#f0b64c", "rgb(250,208,122)"), "M-1 -3 h2 v1.8 h-2 z");
          fill(g, pick("#ffffff", tone(0.86, [222, 232, 246])), "M-4.8 -3.4 L0 -7.4 L4.8 -3.4 Q0 -4.4 -4.8 -3.4 Z");
          if (light) line(g, tone(0.4, [128, 156, 194]), 0.4, "M-4.8 -3.4 L0 -7.4 L4.8 -3.4");
        } else {
          smallFir(g, 0, 0.62 + q() * 0.26);
        }
      });
    });
    at(g, traveller(w, p) + 2, -0.6, 0, 1, () => {
      const red = pick("#c2303a", "#d24a50"), dark = pick("#8f1f2a", "#8e2b35"), gold = pick("#b98524", "#e6bd6a");
      fill(g, pick("#7a5a3c", "#8a6a4c"), "M-9 -5.4 c-2.4 -1 -2.6 -5.6 .6 -6.2 c1 -1.2 2.6 -.8 3 .4 c2.6 .2 2.8 4 1.2 5.8 z");
      fill(g, pick("#e8d9b8", "#efe2c4"), "M-6.6 -11.6 l1.6 .5 l-.5 1.1 l-1.7 -.4 z");
      fill(g, red, "M-10.6 -8.6 c-.2 3.4 1 5.6 3.4 5.8 h7.6 c3 0 4.6 -2.2 4.4 -5 c-1.6 1.4 -3 1.8 -4.6 1.6 c-1.6 0 -2 -1.2 -3.6 -1.2 c-2.6 0 -4.4 .6 -7.2 -1.2 z");
      fill(g, dark, "M-7.6 -2.8 h8 c2.2 0 3.6 -1.2 4.1 -2.8 c-3 1.6 -9 1.8 -14.6 .6 c.6 1.4 1.4 2.1 2.5 2.2 z");
      line(g, gold, 0.8, "M-10.4 -.1 H4.6 c3 0 4.2 -2 3.2 -3.8 M-6.4 -2.8 l-.6 2.6 M1 -2.8 l.6 2.6");
      line(g, gold, 0.5, "M-10.4 -8.4 c2.6 1.6 4.6 1.2 7 1.2 c1.6 0 2 1.1 3.6 1.2 c1.6 .1 3 -.4 4.4 -1.6");
    });
    // A small fir waits at the end, and its star lights when the page is read.
    const x = w - 12;
    smallFir(g, x, 1);
    const lit = smooth((p - 0.985) / 0.015);
    if (lit && !light) glow(g, x, -11, 12, [250, 208, 122], 0.5 * lit);
    g.fillStyle = lit ? pick("#d99a26", "#ffdc8c") : tone(0.4);
    g.beginPath();
    for (let i = 0; i < 10; i++) g.lineTo(x + Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.8 : 1.7 + lit * 0.5), -11 - Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.8 : 1.7 + lit * 0.5));
    g.fill();
  };
}
