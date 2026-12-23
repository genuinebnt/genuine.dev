import { TAU, glow, seeded, type Look } from "../look";
import { line } from "../pen";
import { passed, type AlongStrip } from "../strip";

/** A constellation, joined star by star. */
export function nightSkyStrip(look: Look): AlongStrip {
  const { light } = look;

  return (g, w, p) => {
    const tip = w * p;
    const ink = light ? [92, 104, 168] : [206, 216, 250];
    const n = Math.max(6, Math.round(w / 130));
    const stars = Array.from({ length: n }, (_, i) => {
      const q = seeded(900 + i);
      return { x: ((i + 0.5 + (q() - 0.5) * 0.5) / n) * w, y: -3.4 - q() * 7.4, R: 1.5 + q() * 1.1 };
    });
    let from: { x: number; y: number } | null = null;
    for (const star of stars) {
      const reached = passed(star.x, tip, 30);
      if (from) {
        // The line sets out for the next star as soon as this one is reached.
        const share = Math.min(1, Math.max(0, (tip - from.x) / (star.x - from.x)));
        if (share) line(g, `rgba(${ink},.5)`, 0.6, `M${from.x} ${from.y} L${from.x + (star.x - from.x) * share} ${from.y + (star.y - from.y) * share}`);
      }
      from = star;
      if (reached && !light) glow(g, star.x, star.y, 8, ink, 0.35 * reached);
      const R = star.R * (0.45 + reached * 0.75);
      g.fillStyle = `rgba(${reached && !light ? [250, 246, 226] : ink},${0.3 + reached * 0.7})`;
      g.beginPath();
      for (let i = 0; i < 8; i++) g.lineTo(star.x + Math.sin((i * TAU) / 8) * (i % 2 ? R * 0.36 : R * 1.35), star.y - Math.cos((i * TAU) / 8) * (i % 2 ? R * 0.36 : R * 1.35));
      g.fill();
    }
    const G = g.createLinearGradient(tip - 34, 0, tip, 0);
    G.addColorStop(0, `rgba(${ink},0)`);
    G.addColorStop(1, `rgba(${light ? ink : [255, 250, 232]},.9)`);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(tip - 34, 0);
    g.lineTo(tip, -1.5);
    g.arc(tip, 0, 1.5, -Math.PI / 2, 0);
    g.fill();
  };
}
