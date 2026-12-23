import { TAU, seeded, type Look, type Pen } from "../look";
import { eggs } from "./eggs";
import { easterInks } from "./inks";
import { meadow } from "./meadow";

/** A nest seen from above: a ring of twigs `R` round about 0, 0, with three eggs at its lower edge. `laid` is how far they have come down into it. */
export function nest(look: Look) {
  const { light, tone } = look;
  const { grass } = easterInks(look);
  const { egg } = eggs(look);
  const { daisy } = meadow(look);
  const twigInk = light ? [132, 98, 66] : [178, 140, 104];

  return (g: Pen, R: number, laid = 1) => {
    const q = seeded(8);
    const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
    for (let i = 0; i < 230; i++) {
      const a = q() * TAU;
      const d = R + (q() - 0.5) * 7;
      const l = 0.18 + q() * 0.34;
      const end = (q() - 0.5) * 3.4;
      g.strokeStyle = tone((light ? 0.4 : 0.3) + q() * 0.5, q() < 0.14 ? grass : twigInk);
      g.lineWidth = 0.6 + q() * 0.6;
      g.beginPath();
      g.moveTo(...at(a, d));
      g.quadraticCurveTo(...at(a + l / 2, d + 1.4), ...at(a + l, d + end));
      g.stroke();
    }
    const floor = R + 3.4;
    if (laid > 0)
      for (const [dx, h, lean, design] of [
        [-9.5, 11.5, -0.3, 1],
        [9.6, 11.5, 0.3, 4],
        [0, 13, 0.04, 0],
      ])
        egg(g, dx, floor - Math.abs(dx) * 0.22, h * laid, lean, design);
    for (let i = 0; i < 34; i++) {
      const sx = (q() - 0.5) * 32;
      const sy = floor + 1.6 - Math.abs(sx) * 0.24;
      g.strokeStyle = tone((light ? 0.4 : 0.34) + q() * 0.45, twigInk);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(sx - 4, sy + (q() - 0.5) * 3);
      g.quadraticCurveTo(sx, sy + 1.4, sx + 4, sy - 1 + (q() - 0.5) * 3);
      g.stroke();
    }
    for (const a of [-2.4, -0.7]) {
      const [dx, dy] = at(a, R + 2);
      daisy(g, dx, dy + 3, 3, 2.9, seeded(3));
    }
  };
}
