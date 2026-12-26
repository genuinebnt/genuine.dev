import type { MakeOwnPage } from "../../costume";
import type { Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { balloonDog, sways } from "./balloonDog";
import { quietQuay } from "./quietQuay";

const [BOLLARD, DOG] = [18, 92];
/** Where each balloon is over the bollard, how low its string begins, and how often in a minute it sways. */
const FOUR = [
  { shape: "moon", x: -13, y: -80, low: 13, rounds: 9, late: 0 },
  { shape: "heart", x: 17, y: -76, low: 13, rounds: 10, late: 2.1 },
  { shape: "star", x: -34, y: -53, low: 10, rounds: 11, late: 4 },
  { shape: "fish", x: 32, y: -47, low: 8, rounds: 8, late: 1 },
] as const;

/** Topics: four balloons on one bollard, each another shape. The dog has not decided yet which one it likes best. */
export const fourBalloons: MakeOwnPage = (look) => {
  const { quay, litter, bollard, gold, rose, blue, mint } = quietQuay(look);
  const { foil, head, tail, collar, string, coat, shade, patch } = balloonDog(look);
  const inks = { star: gold, moon: mint, heart: rose, fish: blue };

  /** Sitting with its back to the lamp, 44 high, without its head and its tail. */
  const sits = (g: Pen) => {
    fill(g, coat, "M-6 -29 C-10 -20 -9.6 -10 -8 1 H12 C16.6 -8 12 -22 3 -29 Z");
    fill(g, patch, "M3.4 -25 C10 -20 13.8 -11 12.8 -5 C7.4 -8 3.4 -16 3.4 -25 Z");
    line(g, shade, 0.8, "M1.4 -3 C1.6 -9 8 -12 12.4 -8 M-3.6 -2 V-13");
    fill(g, coat, "M-11.6 1 C-11.6 -2.6 -4 -2.6 -4 1 Z M-2 1 C-2 -3 7 -3 7 1 Z");
    line(g, shade, 0.6, "M-11.6 .6 C-11.6 -2.6 -4 -2.6 -4 .6 M-2 .6 C-2 -3 7 -3 7 .6");
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [], { lit: [-62, 1], end: 1 });
        litter(g, -26, 40, 6);
        litter(g, 136, 50, 8);
      },
      moves: (g, t) => {
        for (const { shape, x, y, low, rounds, late } of FOUR) {
          const [dx, turn] = [sways(t, rounds, late) * 2.6, sways(t, rounds, late - 0.7) * 0.07];
          const [bx, by] = [BOLLARD + x + dx, y + sways(t, rounds - 3, late) * 1.4];
          string(g, `M${BOLLARD} -4 Q${BOLLARD + x * 0.36 - dx} ${(by + low) * 0.56} ${bx - Math.sin(turn) * low} ${by + low}`);
          at(g, bx, by, turn, 1, () => foil(g, shape, inks[shape], low));
        }
        at(g, BOLLARD, 0, 0, 1, () => bollard(g));
        at(g, DOG, 0, 0, 1, () => {
          // The tail wags for a moment, every twenty seconds.
          const glad = Math.max(0, Math.sin((((t + 6) % 20) / 3) * Math.PI)) * ((t + 6) % 20 < 3 ? 1 : 0);
          at(g, 11, -3, 0, 1, () => tail(g, 0.5 + glad * Math.sin(t * 9) * 0.3));
          sits(g);
          at(g, -3, -35, 0, 1, () => head(g, 0.5 + sways(t, 3) * 0.12, blinks(t, 12), 0.36));
          collar(g, rose, "M-5.4 -27.6 Q-.4 -24.6 4.6 -27.8");
        });
      },
    },
  };
};
