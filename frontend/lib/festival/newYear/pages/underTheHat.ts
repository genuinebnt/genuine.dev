import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { at, dayOrNight, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { quietQuay } from "./quietQuay";

/** The hat with somebody under it: where it is, and how far it is off the ground when that one hides and when it looks out. */
const HAT = { x: 26, tall: 56, hides: 8, looks: 22 };
/** The seconds of every twenty between which it looks out. Whoever opens the page finds it doing so. */
const [UP, DOWN, FROM] = [3, 14, 5.4];

/** Discover: three hats were left over, and one of them has found a hedgehog. */
export const underTheHat: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { quay, litter, gold, rose, blue, mint } = quietQuay(look);
  const pick = dayOrNight(look);
  const cream = light ? "#fff8ea" : tone(0.7, [240, 232, 214]);

  /** A paper hat, its brim at 0 and `tall` high, with a pompom. Only one of them has a `pattern`. */
  const hat = (g: Pen, tall: number, ink: Rgb, pompom: Rgb, pattern?: () => void) => {
    const half = tall * 0.43;
    const cone = `M${-half} 0 Q0 ${half * 0.3} ${half} 0 L0 ${-tall} Z`;
    fill(g, tone(light ? 0.84 : 0.72, ink), cone);
    g.save();
    g.clip(new Path2D(cone));
    pattern?.();
    fill(g, pick("rgba(70,30,60,.12)", "rgba(8,10,24,.26)"), `M${half * 0.34} ${half} L0 ${-tall} H${half} V${half} Z`);
    g.restore();
    line(g, tone(light ? 0.98 : 0.56, ink), 1, `M${-half} 0 Q0 ${half * 0.3} ${half} 0`);
    g.fillStyle = tone(light ? 0.92 : 0.82, pompom);
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const [x, y] = [Math.cos((i / 9) * TAU) * 3, -tall + Math.sin((i / 9) * TAU) * 3];
      g.moveTo(x + 2, y);
      g.arc(x, y, 2, 0, TAU);
    }
    g.arc(0, -tall, 3, 0, TAU);
    g.fill();
  };
  const stripes = (g: Pen) => () => line(g, cream, 4.4, "M-30 -2 L30 -14 M-30 -15 L30 -27 M-30 -28 L30 -40 M-30 -41 L30 -53");

  /** Sitting on the quay, 30 high without the hat, all but its eyes. */
  const hedgehog = (g: Pen) => {
    const [spines, fur, dark] = [pick("#7d6656", "#6e5c54"), pick("#e8c9a4", "#c8a988"), pick("#4c3a34", "#2a2224")];
    let coat = "M-19 1";
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + (i / 14) * Math.PI;
      const [far, near] = [[22, 27], [18, 23]].map(([rx, ry]) => (turn: number) => `L${Math.cos(turn) * rx} ${Math.sin(turn) * ry - 1}`);
      coat += `${far(a)} ${near(a + 0.11)}`;
    }
    fill(g, spines, `${coat} L19 1 Z`);
    // Its face runs to a point, and the spines come down over the forehead.
    fill(g, fur, "M-13.4 -13 C-14 -21 -6 -22 0 -18 C6 -22 14 -21 13.4 -13 C12.6 -7.6 6 -6.4 3.4 -3.4 Q0 -.8 -3.4 -3.4 C-6 -6.4 -12.6 -7.6 -13.4 -13 Z");
    fill(g, spines, "M-13.6 -23 L-9.4 -18 L-6.6 -21 L-3.4 -16 L0 -19.6 L3.4 -16 L6.6 -21 L9.4 -18 L13.6 -23 Z");
    fill(g, dark, "M-2.9 -5.2 a2.9 2.5 0 1 0 5.8 0 a2.9 2.5 0 1 0 -5.8 0");
    line(g, "rgba(255,255,255,.75)", 0.9, "M-1.2 -6.1 h.6");
    fill(g, pick("#c99a74", "#a07c62"), "M-12 1 C-12 -2.6 -5 -2.6 -5 1 Z M5 1 C5 -2.6 12 -2.6 12 1 Z");
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[-86, 1]], { lit: [126, 1], end: 1 });
        litter(g, -52, 30, 5);
        litter(g, 162, 50, 8, blue);
        at(g, -22, -1, -0.04, 1, () => hat(g, 38, blue, gold));
        // The third one has fallen over.
        at(g, 70, -7.4, 1.36, 1, () => hat(g, 32, mint, rose));
        at(g, HAT.x, 0, 0, 1, () => hedgehog(g));
      },
      moves: (g, t) => {
        const second = (t + FROM) % 20;
        const out = smooth((second - UP) / 1.8) * (1 - smooth((second - DOWN) / 1.8));
        // It looks to one side, then to the other.
        const aside = out * (smooth((second - 6.4) / 0.6) * -1.5 + smooth((second - 9.4) / 0.6) * 3 - smooth((second - 12) / 0.6) * 1.5);
        // The hat goes up and down with its breath.
        const breath = Math.sin((t / 60) * TAU * 16);
        at(g, HAT.x, 0, 0, 1, () => {
          eyes(g, [[-5.8 + aside, -12.4], [5.8 + aside, -12.4]], 2, blinks(t + FROM, 8.4), pick("#33282a", "#171216"));
          at(g, 0, -HAT.hides - (HAT.looks - HAT.hides) * out - breath * 0.9, breath * 0.012 + 0.03 + 0.07 * out + aside * 0.014, 1, () => hat(g, HAT.tall, rose, gold, stripes(g)));
        });
      },
    },
  };
};
