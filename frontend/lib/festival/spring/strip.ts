import { TAU, type Look } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import { passed, places, type AlongStrip } from "../strip";

/** A cherry branch that grows and opens its flowers behind the reader. */
export function springStrip(look: Look): AlongStrip {
  const { light, tone } = look;
  const pick = dayOrNight(look);

  return (g, w, p) => {
    const tip = w * p;
    const bark = tone(light ? 0.72 : 0.62, light ? [112, 78, 66] : [178, 138, 124]);
    const wood = (x: number) => -1.6 - Math.sin(x * 0.021) * 1.1 - Math.sin(x * 0.053 + 1) * 0.6;
    g.beginPath();
    for (let x = 0; x <= tip; x += 4) g.lineTo(x, wood(x));
    g.strokeStyle = bark;
    g.lineWidth = 1.1;
    g.lineCap = "round";
    g.stroke();
    const pinks = light ? ["#f3b6c6", "#eda0b6", "#f8cdd8"] : ["#f4c2cf", "#e9a3b7", "#fadfe6"];
    const flower = (x: number, y: number, R: number, open: number, i: number) => {
      if (open <= 0) return;
      if (open < 0.45) return fill(g, pick("#dd7c98", "#e58ba4"), `M${x - 1.1} ${y} a1.1 1.4 0 1 0 2.2 0 a1.1 1.4 0 1 0 -2.2 0`);
      at(g, x, y, i, R * open, () => {
        for (let k = 0; k < 5; k++) at(g, 0, 0, (k * TAU) / 5, 1, () => fill(g, pinks[(i + k) % 3], "M0 0 C-.62 -.3 -.52 -1.02 -.14 -1.04 L0 -.9 L.14 -1.04 C.52 -1.02 .62 -.3 0 0 z"));
        fill(g, pick("#b8436a", "#c2577a"), "M-.2 0 a.2 .2 0 1 0 .4 0 a.2 .2 0 1 0 -.4 0");
      });
    };
    places(8, w, 27, (x, q, i) => {
      const open = passed(x, tip, 110);
      if (tip < x) return;
      const up = q() < 0.7;
      const [dx, dy] = [q() * 5 - 1, up ? -3 - q() * 2.4 : 0.4];
      line(g, bark, 0.6, `M${x} ${wood(x)} l${dx} ${dy}`);
      flower(x + dx, wood(x) + dy - (up ? 0.6 : 0), 3.1 + q() * 1, open, i);
      if (i % 3 === 0) flower(x + dx + 4.6, wood(x) - 1.2, 2.7, open - 0.15, i + 1);
      if (i % 2) fill(g, pick("#8fae6a", "#9dbb80"), `M${x - 3} ${wood(x)} q-2.4 -1.2 -3.4 -3 q2.6 -.2 3.4 3 z`);
    });
    fill(g, pick("#dd7c98", "#e58ba4"), `M${tip - 0.8} ${wood(tip) - 0.2} q1.2 -2.2 3.4 -1.4 q-.2 2.2 -3.4 1.4 z`);
  };
}
