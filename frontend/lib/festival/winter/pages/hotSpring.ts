import type { MakeOwnPage } from "../../costume";
import { TAU, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { eyes, momentOf } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { birchWood } from "./birchWood";

/** The three in the water, how large each is, and the seconds of a minute at which it opens its eyes for a moment. The smallest waves then, and does so when somebody opens the page. */
const THREE = [
  { x: -27, size: 0.88, looks: [10] },
  { x: 10, size: 1, looks: [32, 50] },
  { x: 44, size: 0.74, looks: [0.3, 20.3, 40.3] },
] as const;
const [WAVES, FROM] = [5, 2];
/** All of it is drawn so much larger, from this place on. */
const [HERE, LARGER] = [18, 1.2];
/** How high the water is, and where the steam rises. */
const WATER = -15;
const STEAM = [{ x: -48, late: 0 }, { x: -9, late: 0.4 }, { x: 29, late: 0.75 }];

/** Guestbook: a hot spring in the snow, and three who are not coming out before spring. But the smallest one says hello. */
export const hotSpring: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, cap, ice, lantern, pick } = birchWood(look);
  const [stone, stoneDark] = [pick("#a9b3c2", "#59637a"), pick("#919cae", "#48526a")];
  const water = pick("#a5cbd8", "#345266");
  const [fur, face, dark] = [pick("#cdbfb0", "#a69a90"), pick("#e39a8b", "#cb877b"), pick("#3a2a2c", "#1d1518")];

  const rock = (g: Pen, x: number, w: number, h: number, snowed = false) => at(g, x, 1, 0, 1, () => {
    fill(g, stone, `M${-w / 2} 0 C${-w * 0.54} ${-h * 0.7} ${-w * 0.32} ${-h} ${-w * 0.06} ${-h} C${w * 0.3} ${-h} ${w * 0.54} ${-h * 0.7} ${w / 2} 0 Z`);
    fill(g, stoneDark, `M${w * 0.1} 0 C${w * 0.34} ${-h * 0.3} ${w * 0.36} ${-h * 0.6} ${w * 0.3} ${-h * 0.86} C${w * 0.5} ${-h * 0.7} ${w * 0.52} ${-h * 0.3} ${w / 2} 0 Z`);
    if (snowed) cap(g, `M${-w * 0.42} ${-h * 0.76} C${-w * 0.3} ${-h * 1.2} ${w * 0.28} ${-h * 1.2} ${w * 0.4} ${-h * 0.76} C${w * 0.2} ${-h * 0.92} ${-w * 0.2} ${-h * 0.92} ${-w * 0.42} ${-h * 0.76} Z`);
  });
  /** A snow monkey up to its neck, its chin at 0, 0 and 34 wide. */
  const monkey = (g: Pen, open: number) => {
    fill(g, fur, "M-17 5 C-20 -5 -18 -16 -12 -21 C-6 -27 6 -27 12 -21 C18 -16 20 -5 17 5 Z");
    line(g, pick("#b3a393", "#887d75"), 0.9, "M-15.4 -4 L-18 -2 M-15 1 L-17.6 3.4 M15.4 -4 L18 -2 M15 1 L17.6 3.4");
    fill(g, face, "M0 -15.6 C3 -19 10.6 -17 10.4 -10.4 C10.2 -7 8.6 -5.6 8.4 -2.4 C8 2 4 3.6 0 3.6 C-4 3.6 -8 2 -8.4 -2.4 C-8.6 -5.6 -10.2 -7 -10.4 -10.4 C-10.6 -17 -3 -19 0 -15.6 Z");
    fill(g, pick("#efb5a6", "#d99c8e"), "M-6.4 -2.6 C-6.4 -6 -3 -6.6 0 -6.6 C3 -6.6 6.4 -6 6.4 -2.6 C6.4 1.2 3.4 2.6 0 2.6 C-3.4 2.6 -6.4 1.2 -6.4 -2.6 Z");
    line(g, pick("#b56b60", "#965a52"), 1, "M-1.4 -4.8 v.6 M1.4 -4.8 v.6 M-3 -1.4 Q0 .8 3 -1.4");
    eyes(g, [[-4.6, -10], [4.6, -10]], 1.7, open, dark);
  };
  /** Its hand, up out of the water beside its head. */
  const hand = (g: Pen) => {
    line(g, fur, 8, "M0 4 L1 -10");
    fill(g, fur, "M-4.4 -13 a5.6 5.8 0 1 0 11.2 0 a5.6 5.8 0 1 0 -11.2 0");
    line(g, face, 2.6, "M-1.6 -16 L-2.6 -20 M1.4 -17 V-21.6 M4.4 -16 L6 -20 M5.4 -12.4 L8.8 -13.8");
    fill(g, face, "M-2.8 -13 a4 4.2 0 1 0 8 0 a4 4.2 0 1 0 -8 0");
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[-104, 80, 1]], 0);
        at(g, HERE, 0, 0, LARGER, () => {
          fill(g, water, `M-70 ${WATER} C-48 ${WATER - 5} 56 ${WATER - 5} 74 ${WATER} L70 1 H-66 Z`);
          rock(g, -64, 42, 27, true);
          rock(g, 82, 46, 22, true);
        });
        at(g, -62, -32, 0, 1, () => lantern(g, false));
      },
      moves: (g, t) => at(g, HERE, 0, 0, LARGER, () => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const now = (t + FROM) % PICTURE_LOOP;
        THREE.forEach(({ x, size, looks }, i) => at(g, x, WATER + 0.6 + beat(15, i * 2) * 0.8, beat(4, i) * 0.03, size, () => {
          const awake = momentOf(now, looks, WAVES, 0.5);
          if (i === 2 && awake) at(g, 21, 26 - 24 * awake, 0.2 + 0.22 * Math.sin(now * 5) * awake, 1, () => hand(g));
          monkey(g, awake);
          if (i === 1) at(g, 0, -23, 0.04, 0.92, () => {
            fill(g, tone(light ? 0.5 : 0.62, ice), "M-10.4 1 Q-11.4 -3 -9 -6 H9 Q11.4 -3 10.4 1 Q0 -2 -10.4 1 Z");
            line(g, pick("#ffffff", "#dfe7f4"), 1.2, "M-10.4 -1.6 Q0 -4.4 10.4 -1.6");
          });
        }));
        // The water before them, with rings round whoever moves in it.
        fill(g, water, `M-44 ${WATER + 1.6} C-30 ${WATER + 3.4} 42 ${WATER + 3.4} 60 ${WATER + 1.6} L58 1 H-46 Z`);
        THREE.forEach(({ x, size, looks }) => {
          const awake = momentOf(now, looks, WAVES, 0.5);
          for (const late of awake ? [0, 0.5] : []) {
            const out = (t / 2 + late) % 1;
            g.strokeStyle = `rgba(${light ? "255,255,255" : "196,222,236"},${awake * (light ? 0.95 : 0.6) * Math.sin(out * Math.PI)})`;
            g.lineWidth = 0.9;
            g.beginPath();
            g.ellipse(x, WATER + 3 + out, (17 + 9 * out) * size, 1.8 + 2.4 * out, 0, 0, TAU);
            g.stroke();
          }
        });
        for (const [x, w, h] of [[-52, 32, 11], [54, 34, 10]] as const) rock(g, x, w, h);
        for (const { x, late } of STEAM) {
          const up = (t / 12 + late) % 1;
          const sway = Math.sin(up * 7 + late * 9) * 3;
          g.globalAlpha = Math.sin(up * Math.PI) * (light ? 0.55 : 0.4);
          line(g, pick("#b9c9da", "#c8d6ea"), 2.6, `M${x + sway} ${-26 - up * 30} q4 -5 0 -10 q-4 -5 0 -10`);
        }
        g.globalAlpha = 1;
      }),
    },
  };
};
