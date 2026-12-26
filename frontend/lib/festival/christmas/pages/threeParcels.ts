import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { RED, trims } from "../trims";
import { PICTURE_LOOP } from "../../stage";
import { FEW, quietSnow } from "./quietSnow";

/** The middle of the largest parcel, and how high its rim is. */
const [PARCEL, RIM] = [28, -33];
/** Seconds from one time the lid goes up to the next, for how long it stays up, and how far on all this is at second 0: it is up already. */
const [EVERY, LONG, BEGINS] = [20, 9, 1.7];
/** How often in a minute the puppy breathes, which lifts the lid a little each time. */
const BREATHS = 14;

/** Discover: three parcels, and one of them has a look at who is there. */
export const threeParcels: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { drift, trees, warm } = quietSnow(look);
  const { parcel } = trims(look);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const paper = ink(0.76, 0.6, [78, 122, 168]);
  const under = ink(0.94, 0.42, [70, 110, 154]);
  const ribbon = ink(0.94, 0.8, [226, 178, 84]);
  const coat = ink(0.96, 0.84, [238, 212, 176]);
  const ear = ink(0.86, 0.62, [142, 94, 62]);
  const dark = light ? "#2c3040" : "#20242f";

  const box = (g: Pen) => {
    fill(g, paper, `M-23 1L-22 ${RIM}H22L23 1Z`);
    fill(g, ribbon, `M-3.6 1V${RIM}H3.6V1Z`);
  };
  /** The lid has the ribbon's bow on it, and it lies on the puppy's head like a hat. */
  const lid = (g: Pen) => {
    fill(g, paper, "M-25 0V-8H25V0Z");
    fill(g, under, "M-25 0V-1.6H25V0Z");
    fill(g, ribbon, "M-3.6 0V-8H3.6V0Z");
    fill(g, ribbon, "M0 -8C-4 -16 -14 -17 -13 -11.4C-12.6 -8.4 -5 -7.4 0 -8C5 -7.4 12.6 -8.4 13 -11.4C14 -17 4 -16 0 -8Z");
    line(g, ink(0.7, 0.5, [176, 128, 50]), 0.8, "M-1 -8.8Q-6 -12.6 -9.6 -11.6M1 -8.8Q6 -12.6 9.6 -11.6");
  };
  /** Its head, 26 wide, with its eyes at 0. */
  const puppy = (g: Pen, looks: number, open: number) => {
    fill(g, ink(0.9, 0.68, [222, 190, 150]), "M-8 8L-10 24H10L8 8Z");
    fill(g, coat, "M-12.6 -1C-12.6 -10 12.6 -10 12.6 -1C13 6 10.4 14 0 14C-10.4 14 -13 6 -12.6 -1Z");
    fill(g, ear, "M2 -7.6C8 -8.6 12.8 -6 12.6 -1C12.8 2 11 4.4 8 4.4C3 4.4 1.4 -3 2 -7.6Z");
    at(g, looks * 1.6, 0, 0, 1, () => {
      fill(g, light ? "#fffaf2" : "#f0e4d2", "M-6.4 8C-6.4 3.4 -3 3 0 3C3 3 6.4 3.4 6.4 8C6.4 11.4 3 12.4 0 12.4C-3 12.4 -6.4 11.4 -6.4 8Z");
      fill(g, dark, "M-2.8 4.6C-2.8 3 2.8 3 2.8 4.6C2.8 6.4 1 7.2 0 7.2C-1 7.2 -2.8 6.4 -2.8 4.6Z");
      line(g, dark, 0.7, "M0 7.2V8.8Q-1.6 10.4 -3.6 9.4M0 8.8Q1.6 10.4 3.6 9.4");
    });
    eyes(g, [[-5.6 + looks * 1.5, 0], [5.6 + looks * 1.5, 0]], 2, open, dark);
  };

  return {
    beside: {
      view: (g) => {
        trees(g, [], FEW);
        // Its cream bow would be lost on a white page: only what is under the parcel's upper edge is drawn.
        g.save();
        g.beginPath();
        g.rect(-32, -20.3, 32, 22);
        g.clip();
        parcel(g, -30, 1, 28, 21, RED, [246, 236, 214]);
        g.restore();
        parcel(g, 58, 1, 32, 14, [84, 130, 100], RED);
        at(g, PARCEL, 0, 0, 1, () => box(g));
        for (const [x, w, h] of [[-32, 22, 4.4], [54, 18, 4]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        const since = (t + BEGINS) % EVERY;
        const up = momentOf(since, [0], LONG, 1.4);
        /** First to the left, then to the right, and then at us again. */
        const looks = momentOf(since, [5.6], 1.4, 0.7) - momentOf(since, [2.8], 1.4, 0.7);
        const breath = 0.5 - 0.5 * Math.cos((t / PICTURE_LOOP) * TAU * BREATHS);
        const head = RIM - 3 - up * 12.4 - breath * 1.7;
        at(g, PARCEL, 0, 0, 1, () => {
          // By night the one warm light is in the box, and the more the lid is up the more of it comes out.
          if (!light) glow(g, 0, RIM - 10, 50, warm, 0.1 + 0.3 * up);
          fill(g, `rgb(${mix(light ? [206, 196, 186] : [84, 70, 58], light ? [246, 206, 132] : warm, up).map(Math.round).join()})`, `M-21 ${RIM}a21 3.4 0 1 1 42 0Z`);
          g.save();
          g.beginPath();
          g.rect(-30, -110, 60, 110 + RIM);
          g.clip();
          at(g, 0, head, 0, 1, () => puppy(g, looks, blinks(t, 14)));
          for (const side of [-1, 1]) at(g, side * 11.6, head - 2.4, side * (0.1 + 0.1 * up), 1, () => {
            g.scale(side, 1);
            fill(g, ear, "M-2.6 -3C2 -5 6 -1 6.8 5C7.4 10.4 5.6 15 2.4 14.6C-1 14 -.6 6 -2.6 -3Z");
          });
          g.restore();
          // Two paws come over the rim.
          const holds = smooth(up * 1.6 - 0.4);
          if (holds > 0) for (const x of [-7, 7]) at(g, x, RIM - 1.8, 0, 1, () => {
            g.scale(1, holds);
            fill(g, coat, "M-3.4 4.2c0 -5.4 6.8 -5.4 6.8 0c0 2.6 -6.8 2.6 -6.8 0Z");
          });
          at(g, 0, head - 4.4, 0.05 + looks * 0.05, 1, () => lid(g));
        });
      },
    },
  };
};
