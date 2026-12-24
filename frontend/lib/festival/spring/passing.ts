import { TAU, type Look, type Pen } from "../look";
import { EVENING_LAMP } from "../twilight";
import { springInks } from "./inks";

/** The lanterns in the bough and the cranes that fly past. */
export function passing(look: Look) {
  const { light, tone } = look;
  const { bark: BARK } = springInks(look);

  /** A paper lantern on a cord `len` long: ribs of split bamboo, black caps, a tassel. Red when `k`; `on` is how bright it burns, 0 before it is lit. */
  const lantern = (g: Pen, x: number, y0: number, len: number, S: number, sw: number, k: boolean, on: number) => {
    g.save();
    g.translate(x, y0);
    g.rotate(sw);
    g.strokeStyle = tone(light ? 0.6 : 0.55, BARK);
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, len);
    g.stroke();
    g.translate(0, len + 10 * S);
    g.scale(S, S);
    if (on) {
      const shed = light ? EVENING_LAMP : [255, 184, 110];
      const G = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      G.addColorStop(0, `rgba(${shed},${(light ? 0.6 : 0.34) * on})`);
      G.addColorStop(1, `rgba(${shed},0)`);
      g.fillStyle = G;
      g.fillRect(-30, -30, 60, 60);
    }
    const P = () => {
      g.beginPath();
      g.moveTo(-4, -9);
      g.bezierCurveTo(-10.4, -7, -10.4, 7, -4, 9);
      g.lineTo(4, 9);
      g.bezierCurveTo(10.4, 7, 10.4, -7, 4, -9);
      g.closePath();
    };
    P();
    const G = g.createRadialGradient(-1, 1, 1, 0, 0, 11);
    if (!on && !light) {
      G.addColorStop(0, tone(0.5, k ? [206, 84, 62] : [214, 200, 184]));
      G.addColorStop(1, tone(0.34, k ? [168, 60, 42] : [192, 160, 130]));
    } else if (on && light) {
      G.addColorStop(0, k ? "#ffd79a" : "#fff0c0");
      G.addColorStop(0.55, k ? "#f4825a" : "#ffd488");
      G.addColorStop(1, k ? "#cf4f38" : "#e6ae6a");
    } else if (light) {
      G.addColorStop(0, k ? "#ee8a6c" : "#fffaf2");
      G.addColorStop(1, k ? "#cf4f38" : "#ecdccb");
    } else {
      G.addColorStop(0, k ? "#ffc48a" : "#fff0cc");
      G.addColorStop(0.55, k ? "#ee7a52" : "#f6cc92");
      G.addColorStop(1, k ? "#a83c2a" : "#c08a58");
    }
    g.fillStyle = G;
    g.fill();
    g.save();
    P();
    g.clip();
    g.strokeStyle = k ? (light ? "rgba(120,30,20,.4)" : "rgba(90,20,12,.5)") : "rgba(130,84,50,.4)";
    g.lineWidth = 0.4;
    for (let i = -4; i <= 4; i++) {
      g.beginPath();
      g.ellipse(0, i * 2, 9.6, 1.1, 0, 0, Math.PI);
      g.stroke();
    }
    g.restore();
    if (light && !k) {
      P();
      g.strokeStyle = "rgba(150,110,80,.6)";
      g.lineWidth = 0.5;
      g.stroke();
    }

    // a blossom painted on the paper
    g.globalAlpha = 0.85;
    g.fillStyle = k ? (light ? "#fff3e6" : "#ffe6bc") : light ? "#d8697f" : "#d4604a";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      g.beginPath();
      g.ellipse(Math.cos(a) * 2.3, Math.sin(a) * 2.3, 1.7, 1.15, a, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = light ? tone(0.9, [50, 46, 54]) : tone(0.24, [150, 150, 160]);
    g.beginPath();
    g.roundRect(-4.6, -10.6, 9.2, 2.2, 0.6);
    g.roundRect(-4.6, 8.4, 9.2, 2.2, 0.6);
    g.fill();
    g.strokeStyle = k ? (light ? "#cf4f38" : "#d8694a") : light ? "#c8906a" : "#d8a070";
    g.lineWidth = 0.45;
    g.beginPath();
    for (let i = -1.5; i < 2; i++) {
      g.moveTo(i * 0.4, 10.6);
      g.lineTo(i * 0.8, 16);
    }
    g.stroke();
    g.restore();
  };
  /** A crane far off. `f` is where its wings are in the beat, `a` how much of it shows. */
  const crane = (g: Pen, x: number, y: number, S: number, f: number, a: number) => {
    g.save();
    g.translate(x, y + f * 1.2);
    g.scale(S, S);
    g.globalAlpha = a;
    g.lineCap = "round";
    const w = light ? "#fff" : tone(0.8, [236, 240, 248]),
      e = light ? tone(0.6, [90, 104, 132]) : tone(0.5),
      b = light ? tone(0.84, [44, 50, 66]) : tone(0.24, [130, 146, 180]);
    const wing = (k: number, m: number) => {
      g.fillStyle = w;
      g.strokeStyle = e;
      g.lineWidth = 0.45;
      g.beginPath();
      g.moveTo(3, 0);
      g.quadraticCurveTo(2 + m, -5 * k, -1 + m, -11 * k);
      g.quadraticCurveTo(-4 + m, -9.5 * k, -6.4 + m, -9 * k);
      g.quadraticCurveTo(-5, -3 * k, -4.4, 0.4);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = b;
      g.beginPath();
      g.moveTo(-1 + m, -11 * k);
      g.quadraticCurveTo(-4 + m, -9.5 * k, -6.4 + m, -9 * k);
      g.quadraticCurveTo(-5.6 + m * 0.5, -5.6 * k, -4.8, -2 * k);
      g.quadraticCurveTo(-3.6 + m * 0.5, -6 * k, -1 + m, -11 * k);
      g.fill();
    };
    wing(0.35 + 0.75 * f, 3);
    g.strokeStyle = b;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(-5, 0.6);
    g.lineTo(-14, 1.6);
    g.stroke();
    g.fillStyle = w;
    g.strokeStyle = e;
    g.lineWidth = 0.45;
    g.beginPath();
    g.moveTo(-7, 0.8);
    g.quadraticCurveTo(-1, -2.6, 5, -0.8);
    g.quadraticCurveTo(10, -1.4, 14.4, -2.4);
    g.lineTo(14.6, -1.4);
    g.quadraticCurveTo(9, 0.2, 5, 1.2);
    g.quadraticCurveTo(-1, 2.8, -7, 0.8);
    g.fill();
    g.stroke();
    g.strokeStyle = b;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(9, -0.5);
    g.lineTo(13, -1.5);
    g.stroke();
    g.fillStyle = "#d2463c";
    g.beginPath();
    g.arc(14.4, -2.3, 0.75, 0, TAU);
    g.fill();
    g.strokeStyle = b;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(15, -1.9);
    g.lineTo(18, -1.9);
    g.stroke();
    wing(0.4 + 0.8 * f, 0);
    g.restore();
  };

  return { lantern, crane };
}
