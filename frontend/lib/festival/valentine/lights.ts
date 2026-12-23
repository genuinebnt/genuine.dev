import { TAU, type Look, type Pen } from "../look";
import { valentineInks } from "./inks";

/** What rises over the water: paper lanterns by night, a balloon by day. */
export function lights(look: Look) {
  const { light, tone } = look;
  const { petals: RS, paper: PP, lamp: LAMP } = valentineInks(look);

  const lantern = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const G = g.createRadialGradient(0, 0, 1, 0, 0, 17);
    G.addColorStop(0, `rgba(${LAMP},.5)`);
    G.addColorStop(1, `rgba(${LAMP},0)`);
    g.fillStyle = G;
    g.fillRect(-17, -17, 34, 34);
    const F = g.createLinearGradient(0, -7, 0, 6);
    F.addColorStop(0, "#c96a4e");
    F.addColorStop(1, "#ffdca4");
    g.fillStyle = F;
    g.beginPath();
    g.moveTo(-3.6, 5.6);
    g.bezierCurveTo(-6.6, -1, -5.6, -7, 0, -7.2);
    g.bezierCurveTo(5.6, -7, 6.6, -1, 3.6, 5.6);
    g.fill();
    g.strokeStyle = "rgba(120,50,40,.5)";
    g.lineWidth = 0.5;
    g.beginPath();
    g.ellipse(0, 5.6, 3.6, 1, 0, 0, TAU);
    g.moveTo(-1.6, 5.6);
    g.quadraticCurveTo(-3, -2, -1.4, -7);
    g.moveTo(1.6, 5.6);
    g.quadraticCurveTo(3, -2, 1.4, -7);
    g.stroke();
    g.restore();
  };

  const balloon = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.save();
    g.beginPath();
    g.moveTo(-3, 14);
    g.bezierCurveTo(-9, 8, -15, 2, -14, -7);
    g.bezierCurveTo(-13, -20, 13, -20, 14, -7);
    g.bezierCurveTo(15, 2, 9, 8, 3, 14);
    g.closePath();
    g.fillStyle = tone(0.6, RS.a);
    g.fill();
    g.clip();
    g.fillStyle = light ? "#fff3ee" : tone(0.6, PP);
    for (const d of [-9.6, -3, 3.6]) {
      g.beginPath();
      g.ellipse(d + 1.4, -4, 2.1, 20, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = tone(0.7, RS.b);
    g.fillRect(-16, -2, 32, 2);
    g.restore();
    g.strokeStyle = tone(0.6);
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(-3, 14);
    g.lineTo(-2, 19);
    g.moveTo(3, 14);
    g.lineTo(2, 19);
    g.stroke();
    g.fillStyle = tone(0.6, [140, 100, 70]);
    g.beginPath();
    g.roundRect(-2.6, 19, 5.2, 4, 1);
    g.fill();
    g.restore();
  };

  return { lantern, balloon };
}
