import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { at, fill, line, stroke } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { people } from "../people";
import { quietQuay } from "./quietQuay";

const RACCOON = 56;
/** The paw that holds the sparkler, seen from the raccoon's feet, and which way the wire goes from there. */
const PAW = { x: 24.8, y: -27 };
/** How long each half of its foreleg is. */
const ARM = 8.5;
const WIRE = { turn: -0.98, long: 47, bare: 12 };
/** Seconds at which it is lit and burnt down, and between which a new one is there. Whoever opens the page finds it burning. */
const [LIT, BURNT, FROM] = [1, 56, 6];
const NEW = [57.2, 59.4] as const;
/** How often in a second it throws other sparks. */
const BEATS = 7;

const alongWire = (far: number) => [PAW.x + Math.cos(WIRE.turn) * far, PAW.y + Math.sin(WIRE.turn) * far] as const;

/** One series: a sparkler as long as a raccoon's patience. The further down it burns, the further back the raccoon leans, but it holds on. */
export const longSparkler: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { quay, litter, blue, pick } = quietQuay(look);
  const { sparks } = people(look);
  const grey = light ? [128, 126, 138] : [158, 158, 180];
  const fur = tone(light ? 0.86 : 0.72, grey);
  /** The edge of a foreleg where it lies on the body. */
  const sleeve = tone(light ? 0.92 : 0.6, grey.map((v) => v * 0.8));
  const dark = pick("#3f3d4c", "#2c2c3a");
  const pale = pick("#f4f0ea", "#d6d4dc");

  const body = (g: Pen) => {
    g.lineCap = "round";
    line(g, fur, 10, "M-9 -5 C-20 -1 -30 -7 -28.6 -19");
    g.save();
    g.lineCap = "butt";
    g.setLineDash([4.4, 4.8]);
    g.lineDashOffset = -9;
    g.strokeStyle = dark;
    g.lineWidth = 10;
    g.stroke(new Path2D("M-9 -5 C-20 -1 -30 -7 -28.6 -19"));
    g.restore();
    fill(g, fur, "M-11 1 C-17 -10 -13 -22 -7 -28 H8 C13 -22 15.4 -9 11 1 Z");
    fill(g, pale, "M-5.6 -1 C-9 -10 -6 -20 1 -22 C8 -20 10.6 -9 7.4 -1 Q1 .6 -5.6 -1 Z");
    fill(g, dark, "M-11.6 1 C-12 -3.6 -2 -3.6 -2 1 Z M2.4 1 C2.4 -3.6 12.4 -3.6 12 1 Z");
    // The paw that has nothing to hold lies on its belly.
    line(g, sleeve, 5.6, "M-9 -21.6 Q-13.6 -14 -5.6 -10.6");
    line(g, fur, 4.4, "M-9 -21.6 Q-13.6 -14 -5.6 -10.6");
    fill(g, dark, "M-6.6 -10.4 a2.9 2.6 0 1 0 5.8 0 a2.9 2.6 0 1 0 -5.8 0");
  };
  /** Its head, looking at us, `wide` from 0 to 1 how large its eyes have grown over the sparkler. */
  const head = (g: Pen, wide: number, open: number) => {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      fill(g, dark, "M4.6 -44.6 C6 -51 12.6 -53 14.4 -49.4 C15.8 -46 14.6 -42 12.4 -39.4 Z");
      fill(g, pale, "M7.4 -44.6 C8.6 -48.6 12 -50 13 -47.6 C13.6 -45.4 13 -43 11.6 -41 Z");
      g.restore();
    }
    fill(g, fur, "M-15.6 -34.6 C-15 -44 -8 -47.4 0 -47.4 C8 -47.4 15 -44 15.6 -34.6 C15 -28.6 7 -24 0 -24 C-7 -24 -15 -28.6 -15.6 -34.6 Z");
    fill(g, pale, "M0 -38.6 C-3 -44 -11 -43 -14.6 -36 L-15.6 -34.6 C-14 -28.6 -7 -24 0 -24 C7 -24 14 -28.6 15.6 -34.6 L14.6 -36 C11 -43 3 -44 0 -38.6 Z");
    fill(g, dark, "M-1.4 -36.6 C-4 -41 -11 -40 -14.6 -33 C-12 -29.6 -5 -29.8 -2.6 -32.6 Z M1.4 -36.6 C4 -41 11 -40 14.6 -33 C12 -29.6 5 -29.8 2.6 -32.6 Z");
    fill(g, fur, "M-1.6 -46.6 L0 -33 L1.6 -46.6 Z");
    fill(g, dark, "M-2.8 -31.2 a2.8 2.1 0 1 0 5.6 0 a2.8 2.1 0 1 0 -5.6 0");
    line(g, dark, 0.8, `M-3 ${-26.8 + wide * 0.8} Q0 ${-27.4 - wide * 2} 3 ${-26.8 + wide * 0.8}`);
    eyes(g, [[-6, -35], [7.2, -35]], 1.8 + 0.7 * wide, open, "#1c1b26", "#fffbe8");
  };
  /** The wire with what is left of it to burn, from the paw to `left`. */
  const wire = (g: Pen, left: number) => {
    stroke(g, pick("#8d8794", "#6e6a7a"), 0.9, ...alongWire(0), ...alongWire(WIRE.long));
    g.lineCap = "round";
    if (left > WIRE.bare) stroke(g, pick("#8b7f86", "#b0a6ae"), 2.6, ...alongWire(WIRE.bare), ...alongWire(left));
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[164, 1]], { end: 2 });
        litter(g, 4, 40, 6);
        litter(g, 124, 50, 7, blue);
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        const gone = Math.max(0, Math.min(1, (t - LIT) / (BURNT - LIT)));
        const left = WIRE.long - (WIRE.long - WIRE.bare) * gone;
        const isNew = smooth((t - NEW[0]) / (NEW[1] - NEW[0]));
        const nerve = smooth(gone * 1.1 - 0.1) * (1 - smooth((t - BURNT - 0.4) / 3.2));
        const leans = -0.05 - 0.13 * nerve;
        at(g, RACCOON, 0, 0, 1, () => {
          wire(g, left);
          g.globalAlpha = isNew;
          if (isNew) wire(g, WIRE.long);
          g.globalAlpha = 1;
          at(g, 0, 0, leans, 1, () => {
            body(g);
            head(g, nerve, blinks(t, 12));
          });
          const shoulder: Place = [9 * Math.cos(leans) + 22 * Math.sin(leans), 9 * Math.sin(leans) - 22 * Math.cos(leans)];
          const wrist: Place = [PAW.x - 3, PAW.y + 0.6];
          g.lineCap = "round";
          const foreleg = `M${shoulder}L${elbow(shoulder, wrist, ARM, [0, 1])}L${wrist}`;
          line(g, sleeve, 6.2, foreleg);
          line(g, fur, 5, foreleg);
          fill(g, dark, `M${PAW.x - 3} ${PAW.y} a3 2.8 0 1 0 6 0 a3 2.8 0 1 0 -6 0`);
          g.globalAlpha = smooth((t - LIT) / 1.2) * (1 - smooth((t - BURNT) / 1.4));
          if (g.globalAlpha) sparks(g, ...alongWire(left), 11, Math.floor(t * BEATS), { shine: 28 });
          g.globalAlpha = 1;
        });
      },
    },
  };
};
