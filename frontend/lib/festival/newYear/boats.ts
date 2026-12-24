import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import { partyInks } from "./inks";

type Boat = { x: number; y: number; size: number; hull: Rgb; dir: 1 | -1 };
/** Where each boat lies, in the order their lamps are lit: x, how far out from the quay, and its size. */
const MOORINGS = [
  [1018, 11, 0.72], [1212, 20, 0.98], [1104, 15, 0.84], [1306, 12, 0.76], [962, 17, 0.86], [1264, 13, 0.76], [1062, 24, 1.06],
  [1390, 19, 0.96], [1168, 27, 1.1], [1344, 25, 1.08], [990, 22, 1.06], [1424, 13, 0.78], [1236, 29, 1.12], [1130, 23, 1.02],
];

/** One sailing boat: `read` ones have their sail up by day and their lamp lit by night, and `strung` ones have lights along their rigging. */
export function sailingBoat(look: Look) {
  const { light, tone, isLit } = look;
  const { gold, rose, blue, mint, cream, lamp } = partyInks(look);

  return (g: Pen, { x, y, size, hull, dir }: Boat, read: boolean, strung: boolean) => {
    const burns = read && isLit(x);
    const on = light ? read : burns;
    const shed = light ? EVENING_LAMP : lamp;
    g.save();
    g.translate(x, y);
    if (burns) {
      g.globalAlpha = 0.5;
      const G = g.createLinearGradient(0, 1, 0, 20 * size);
      G.addColorStop(0, `rgb(${shed})`);
      G.addColorStop(1, `rgba(${shed},0)`);
      g.fillStyle = G;
      for (let k = 0; k < 8; k++) g.fillRect(-1.6 + Math.sin(k * 1.9) * 1.1, 2 + k * 2.2 * size, 3.4 - k * 0.2, 1.1);
      g.globalAlpha = 1;
    }
    g.scale(size * dir, size);
    const wood = tone(light ? 0.62 : 0.5, light ? [110, 82, 62] : [170, 140, 118]);
    /* the hull and its shadow on the water */
    g.fillStyle = tone(light ? 0.2 : 0.05, light ? [84, 116, 158] : [120, 150, 200]);
    g.beginPath();
    g.ellipse(0, 1.4, 12, 1.7, 0, 0, TAU);
    g.fill();
    g.fillStyle = tone(light ? 0.74 : on ? 0.52 : 0.32, hull);
    g.beginPath();
    g.moveTo(-10.4, -4.4);
    g.quadraticCurveTo(0, -2.6, 11.6, -5.4);
    g.quadraticCurveTo(9.4, 0.6, 6.4, 1.2);
    g.lineTo(-8.2, 1.2);
    g.quadraticCurveTo(-10.2, -0.6, -10.4, -4.4);
    g.fill();
    g.strokeStyle = tone(light ? 0.2 : 0.62, cream);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-10.4, -4.1);
    g.quadraticCurveTo(0, -2.3, 11.4, -5);
    g.stroke();
    /* the cabin */
    g.fillStyle = tone(light ? 0.34 : 0.36, light ? [170, 150, 126] : cream);
    g.beginPath();
    g.roundRect(-8, -8.4, 6.4, 5.2, 0.8);
    g.fill();
    g.fillStyle = on ? (light && !burns ? "#f0b64c" : "#ffd98a") : tone(light ? 0.5 : 0.14, light ? [86, 118, 154] : [150, 170, 210]);
    g.fillRect(-7, -7.2, 1.8, 2);
    g.fillRect(-4.4, -7.2, 1.8, 2);
    /* mast, stays, boom */
    g.strokeStyle = wood;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(1, -3.4);
    g.lineTo(1, -23);
    g.moveTo(1, -7);
    g.lineTo(-8.6, -9.4);
    g.stroke();
    g.lineWidth = 0.3;
    g.beginPath();
    g.moveTo(1, -22.6);
    g.lineTo(11.4, -5.4);
    g.moveTo(1, -22.6);
    g.lineTo(-10, -4.6);
    g.stroke();
    if (light && on) {
      g.strokeStyle = tone(0.5, hull);
      g.lineWidth = 0.4;
      for (const [k, sail] of [[0, [[0.4, -21.6], [-5.4, -14.6], [-8.4, -10], [0.4, -8.2]]], [1, [[2, -20], [6.6, -13], [9.8, -7], [2, -6.6]]]] as const) {
        g.fillStyle = k ? "#fffdf8" : tone(0.5, hull);
        g.beginPath();
        g.moveTo(sail[0][0], sail[0][1]);
        g.quadraticCurveTo(sail[1][0], sail[1][1], sail[2][0], sail[2][1]);
        g.lineTo(sail[3][0], sail[3][1]);
        g.closePath();
        g.fill();
        g.stroke();
      }
    } else {
      /* the sail, rolled on its boom */
      g.fillStyle = tone(light ? 0.12 : 0.46, light ? [150, 130, 110] : cream);
      g.save();
      g.translate(-3.6, -8.9);
      g.rotate(0.24);
      g.beginPath();
      g.roundRect(-4.6, -1.1, 9, 2, 1);
      g.fill();
      g.restore();
    }
    if (strung)
      for (let k = 1; k < 7; k++)
        for (const [ex, ey] of [
          [11.4, -5.4],
          [-10, -4.6],
        ]) {
          const u = k / 7,
            X = 1 + (ex - 1) * u,
            Y = -22.6 + (ey + 22.6) * u,
            ink = [rose, gold, blue, mint][k % 4];
          if (burns) glow(g, X, Y, 2.8, ink, 0.5);
          g.fillStyle = `rgb(${ink})`;
          g.beginPath();
          g.arc(X, Y, 0.75, 0, TAU);
          g.fill();
        }
    if (on) {
      if (burns) {
        // Fourteen boats dressed in lights need no bright mastheads, or they melt into one yellow band with the quay's lamps.
        if (strung) glow(g, 1, -24, 5, shed, light ? 0.2 : 0.35);
        else {
          glow(g, 1, -24, 11, shed, light ? 0.4 : 0.7);
          glow(g, -4.6, -6, 8, shed, light ? 0.25 : 0.4);
        }
      }
      g.fillStyle = burns ? "#ffe9bd" : tone(0.9, gold);
      g.beginPath();
      g.arc(1, -24, burns ? 1.5 : 1, 0, TAU);
      g.fill();
    }
    g.restore();
  };
}

/** Boats at their moorings. Each finished post lights a boat's lamp by night and raises its sail by day; once all are, each further one strings lights along a rigging. */
export function boats(look: Look, water: number) {
  const { finished } = look;
  const { gold, rose, blue, mint } = partyInks(look);
  const boat = sailingBoat(look);
  const hulls = [rose, blue, mint, gold];
  const fleet: Boat[] = MOORINGS.map(([x, out, size], i) => ({ x, y: water + out, size, hull: hulls[i % 4], dir: i % 3 ? 1 : -1 }));

  /** Furthest first. */
  const order = fleet.map((_, i) => i).sort((a, b) => fleet[a].y - fleet[b].y);
  return (g: Pen) => {
    for (const i of order) boat(g, fleet[i], i < finished, i < finished - fleet.length);
  };
}
