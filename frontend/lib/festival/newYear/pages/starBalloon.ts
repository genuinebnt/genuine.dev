import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { balloonDog, sways } from "./balloonDog";
import { quietQuay } from "./quietQuay";

const DOG = 40;
/** The star is nearly twice as large as among its three friends. */
const STAR = { x: 9, y: -67, size: 1.45, low: 10 };
/** A hand higher, and how many times a minute it is there. */
const [HIGHER, TIMES] = [8, 4];
/** Where the string is tied to the dog's harness, and where its hind paws stand. */
const [TIED, HIND] = [{ x: 5, y: -25.6 }, { x: 13, y: 0 }];

/** One topic: the star of the four, close by. It would like to go up, and the dog would like to keep it. */
export const starBalloon: MakeOwnPage = (look) => {
  const { quay, litter, gold, rose } = quietQuay(look);
  const { foil, head, tail, collar, string, coat, shade, patch } = balloonDog(look);

  /** Standing and looking to the left, 40 high. `hangs` from 0 to 1 is how much its front paws dangle. */
  const stands = (g: Pen, hangs: number, open: number) => {
    at(g, 15, -20, 0, 1, () => tail(g, 0.36 + hangs * 0.5));
    line(g, shade, 5, "M10 -12 L10.4 -1.6 H8");
    line(g, shade, 5, `M-9 -12 L${-9.4 - hangs * 2.4} ${-1.6 - hangs * 1.4} H${-11.4 - hangs * 2}`);
    fill(g, coat, "M-13 -19 C-13 -27 -4 -26.6 4 -25.6 C13 -25 18.4 -21 17.6 -14 C17 -8.6 11 -8 4 -8.6 C-5 -8.4 -12.6 -9 -13 -19 Z");
    fill(g, patch, "M2 -25.8 C11 -25.6 18 -22 17.6 -15 C10 -13 3 -18 2 -25.8 Z");
    line(g, coat, 5, "M14.6 -12 L14.4 -1.6 H12");
    line(g, coat, 5, `M-6 -12 L${-5.6 - hangs * 3.4} ${-1.6 - hangs * 0.6} H${-8 - hangs * 3}`);
    collar(g, rose, "M5 -25.6 C5 -20 2 -13 -2 -8.8");
    at(g, -13, -30, 0, 1, () => head(g, 0.34 + hangs * 0.06, open, hangs * 0.5));
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[-34, 1]], { lit: [104, 1] });
        litter(g, -2, 30, 5);
        litter(g, 150, 60, 8, rose);
      },
      moves: (g, t) => {
        const up = 0.5 - 0.5 * Math.cos((t / 60) * TAU * TIMES);
        // The string is taut before the paws leave the ground, and they are down again before it is loose.
        const lifts = smooth((up - 0.45) / 0.55);
        const turn = lifts * 0.25;
        const [dx, dy] = [TIED.x - HIND.x, TIED.y - HIND.y];
        const tied = { x: DOG + HIND.x + dx * Math.cos(turn) - dy * Math.sin(turn), y: HIND.y + dx * Math.sin(turn) + dy * Math.cos(turn) };
        const star = { x: DOG + STAR.x + sways(t, 7) * 2, y: STAR.y + 3 - HIGHER * up, turn: sways(t, 7, -0.8) * 0.06 };
        const low = { x: star.x - Math.sin(star.turn) * STAR.low * STAR.size, y: star.y + STAR.low * STAR.size };
        const loose = (1 - smooth(up / 0.5)) * 7;
        string(g, `M${tied.x} ${tied.y} Q${(tied.x + low.x) / 2 + loose} ${(tied.y + low.y) / 2 + loose} ${low.x} ${low.y}`);
        at(g, DOG + HIND.x, HIND.y, turn, 1, () => at(g, -HIND.x, -HIND.y, 0, 1, () => stands(g, lifts, blinks(t, 4))));
        at(g, star.x, star.y, star.turn, STAR.size, () => foil(g, "star", gold, STAR.low));
      },
    },
  };
};
