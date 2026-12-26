import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { people } from "../people";
import { quietQuay } from "./quietQuay";

/** The first bottle and the step to the next: all five and the mole are whole in a page's large card. */
const [FIRST, STEP] = [36, 17];
const FIVE = [0, 1, 2, 3, 4];
/** How high the first rocket's tip is, and how much higher every next one. */
const [TIP, HIGHER] = [47, 6.4];
const ROCKET = 24;
const MOLE = 133;
/** Seconds after which the spark is there, that it stays at a rocket, and that it needs to the next one. Whoever opens the page finds it at the second. */
const [STARTS, STAYS, RUNS, FROM] = [2, 6, 4.5, 14];
const ENDS = STARTS + 5 * STAYS + 4 * RUNS;
/** How often in a second it throws other sparks. */
const BEATS = 7;

const bottleAt = (i: number) => FIRST + STEP * i;
const fuseOf = (i: number) => -(TIP + HIGHER * i - ROCKET);
/** The fuse between two rockets hangs through: where it is after `share` of the way from the `i`th. */
const onFuse = (i: number, share: number) => [bottleAt(i) + STEP * share, fuseOf(i) + (fuseOf(i + 1) - fuseOf(i)) * share + 26 * share * (1 - share)] as const;

/** Series: five rockets, each a little taller. A spark goes from one to the next, and nothing flies off; the mole does not believe it yet. */
export const fiveBottles: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { quay, litter, gold, rose, blue, mint, pick } = quietQuay(look);
  const { sparks } = people(look);
  const inks = [rose, gold, mint, blue, rose];
  const cream = light ? "#fffaf0" : tone(0.62, [240, 232, 214]);

  const rocket = (g: Pen, i: number) => at(g, bottleAt(i), fuseOf(i), 0, 1, () => {
    line(g, pick("#b39a78", "#8d7c68"), 1.1, `M0 0 V${-fuseOf(i) - 4}`);
    fill(g, tone(light ? 0.84 : 0.7, inks[i]), "M-3.6 0 V-17 H3.6 V0 Z");
    fill(g, cream, "M-3.6 -12 L3.6 -8.6 V-4.8 L-3.6 -8.2 Z");
    fill(g, tone(light ? 0.98 : 0.56, inks[i]), "M-5 -16.6 Q-1.6 -19 0 -24 Q1.6 -19 5 -16.6 Z");
  });
  const bottle = (g: Pen, i: number) => at(g, bottleAt(i), 0, 0, 1, () => {
    fill(g, pick("rgba(74,132,104,.82)", "rgba(74,120,102,.8)"), "M-6.4 1 V-11 C-6.4 -15 -2.4 -15 -2.4 -18.6 H2.4 C2.4 -15 6.4 -15 6.4 -11 V1 Z");
    line(g, pick("#4f8068", "#6d9c86"), 1.4, "M-2.6 -18.6 H2.6");
    line(g, "rgba(255,255,255,.4)", 0.8, "M-5 -1 V-10.6");
  });
  /** The label with the bottle's number, and how much of the spark's light it has. */
  const label = (g: Pen, i: number, on: number) => at(g, bottleAt(i), -6, 0, 1, () => {
    fill(g, cream, "M-5.4 -4.8 H5.4 V4.8 H-5.4 Z");
    g.globalAlpha = on;
    fill(g, light ? "#ffe2a0" : "#ffe7b4", "M-5.4 -4.8 H5.4 V4.8 H-5.4 Z");
    g.globalAlpha = 1;
    g.font = "800 8.4px ui-rounded, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = pick("#7d768c", "#4d4959");
    g.fillText(`${i + 1}`, 0, 0.6);
  });
  /** 46 high and mostly nose, both paws on its ear muffs. Its eyes are drawn later. */
  const mole = (g: Pen) => {
    const [coat, dark] = [tone(light ? 0.8 : 0.78, light ? [92, 88, 110] : [138, 134, 164]), tone(light ? 0.94 : 0.5, light ? [92, 88, 110] : [138, 134, 164])];
    const skin = pick("#eaa9a0", "#d8978f");
    const wool = tone(light ? 0.86 : 0.78, rose);
    fill(g, coat, "M-13 -.4 C-16.6 -12 -14.6 -20 -13 -28 C-12.4 -41 -6 -45.6 0 -45.6 C6 -45.6 12.4 -41 13 -28 C14.6 -20 16.6 -12 13 -.4 Q0 2 -13 -.4 Z");
    fill(g, tone(light ? 0.5 : 0.9, light ? [168, 160, 178] : [150, 146, 172]), "M-7.6 -2 C-10 -10 -7 -18.6 0 -18.6 C7 -18.6 10 -10 7.6 -2 Q0 -.4 -7.6 -2 Z");
    fill(g, tone(light ? 0.42 : 0.98, light ? [186, 176, 190] : [172, 168, 190]), "M-7 -27 C-7 -32 -3.4 -34 0 -34 C3.4 -34 7 -32 7 -27 C7 -22.4 3.4 -20.6 0 -20.6 C-3.4 -20.6 -7 -22.4 -7 -27 Z");
    fill(g, skin, "M-12 1 C-12.4 -4 -2.4 -4 -2.4 1 Z M2.4 1 C2.4 -4 12.4 -4 12 1 Z");
    line(g, dark, 0.8, "M-2.6 -23.4 q1.3 -1.2 2.6 0 q1.3 1.2 2.6 0");
    line(g, wool, 2.2, "M-13.4 -34 C-12.4 -50 12.4 -50 13.4 -34");
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      fill(g, wool, "M9.4 -33.4 a5 6.6 0 1 0 10 0 a5 6.6 0 1 0 -10 0");
      line(g, coat, 5.4, "M12 -17 C19 -17 21.6 -22 19 -28");
      fill(g, skin, "M13.6 -33 C13 -36.4 15 -38.6 16 -36.6 C16.4 -39.6 19 -39.6 19 -36.8 C20.4 -39 22.6 -37.4 21.8 -34.6 C23.6 -35 24 -32.6 22.6 -31 C21.4 -27.6 15 -27.4 13.6 -33 Z");
      g.restore();
    }
    fill(g, skin, "M-3.9 -30.6 a3.9 3.3 0 1 0 7.8 0 a3.9 3.3 0 1 0 -7.8 0");
    line(g, "rgba(255,255,255,.7)", 1, "M-1.8 -31.8 h.8");
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [[-44, 1]], [], { end: 1 });
        litter(g, 4, 40, 6);
        litter(g, 186, 50, 7);
        for (const i of FIVE) {
          rocket(g, i);
          bottle(g, i);
          if (i < 4) line(g, pick("#8a8494", "#a09cac"), 0.8, `M${bottleAt(i)} ${fuseOf(i)} Q${bottleAt(i) + STEP / 2} ${(fuseOf(i) + fuseOf(i + 1)) / 2 + 13} ${bottleAt(i + 1)} ${fuseOf(i + 1)}`);
        }
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        const been = Math.max(0, Math.min(ENDS - STARTS - 0.001, t - STARTS));
        const i = Math.floor(been / (STAYS + RUNS));
        const share = smooth((been - i * (STAYS + RUNS) - STAYS) / RUNS);
        const burns = smooth(t - STARTS + 1) * (1 - smooth((t - ENDS) / 1.4));
        for (const k of FIVE) label(g, k, burns * (k === i ? 1 - share : k === i + 1 ? share : 0));
        g.globalAlpha = burns;
        if (burns) sparks(g, ...onFuse(i, share), 7, Math.floor(t * BEATS), { shine: 24 });
        g.globalAlpha = 1;
        // Only when it is over does the mole look, with one eye first.
        const peeks = (from: number) => smooth((t - from) / 0.5) * (1 - smooth((t - 58.6) / 0.5));
        // It breathes, and shorter it is also a little wider.
        const breath = Math.sin((t / 60) * TAU * 18);
        at(g, MOLE, 0, 0.03, 1, () => {
          g.scale(1 - breath * 0.012, 1 + breath * 0.018);
          mole(g);
          const ink = pick("#2c2a38", "#16151e");
          for (const [x, from] of [[-6, 52], [6, 54.4]] as const) {
            const open = peeks(from);
            if (open < 0.2) line(g, ink, 1, `M${x * 1.3} -38 L${x * 0.86} -36.4 L${x * 1.3} -34.8`);
            else eyes(g, [[x, -36.4]], 1.7, open * blinks(t, 14), ink);
          }
        });
      },
    },
  };
};
