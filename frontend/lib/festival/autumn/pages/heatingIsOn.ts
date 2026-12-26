import type { MakeOwnPage } from "../../costume";
import { TAU, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** The radiator: its two ends, its top and its foot. */
const [FROM, TO, TOP, FOOT] = [-24, 64, -44, -7];
const LAMP = 106;

/** Status: the heating is on. One can tell by the cat, which lies on it as flat as a cloth. */
export const heatingIsOn: MakeOwnPage = (look) => {
  const { light, ground, shine, glass, pick, ink, dark, pale, near, dusk, behind, wood, woodDark, warmEdge } = quietWood(look);
  const [iron, ironDark, ironLight, brass] = [pick("#f1e9dc", "#8d867e"), pick("#cfc3b1", "#5f5a55"), pick("#fffaf0", "#a9a198"), ink(0.94, 0.74, [206, 160, 84])];
  const [fur, stripe, belly, pink] = [ink(0.94, 0.72, [172, 148, 128]), ink(0.94, 0.62, [118, 96, 84]), pick("#efe3d3", "#b9ab9b"), ink(0.94, 0.76, [226, 140, 134])];
  const shade = light ? "rgb(214,160,120)" : "rgb(210,160,120)";

  /** The head lies on its chin, seen from the front. */
  const head = (g: Pen, open: number, ear: number, smiles: number) => {
    for (const side of [-1, 1]) at(g, side * 6.6, -6.6, side * 0.3 + (side > 0 ? 0.6 * ear : 0), 1, () => {
      fill(g, fur, "M-4.6 2.4L0 -7L4.6 2.4Z");
      fill(g, pink, "M-2.4 1.4L0 -4L2.4 1.4Z");
    });
    fill(g, fur, "M-12.4 1C-12.4 -6.6 -6.6 -9.4 0 -9.4C6.6 -9.4 12.4 -6.6 12.4 1C12.4 6.4 7 8 0 8C-7 8 -12.4 6.4 -12.4 1Z");
    line(g, stripe, 1.5, "M0 -8.8V-5.4M-3.4 -8.4L-2.8 -5.8M3.4 -8.4L2.8 -5.8M-12 .6L-9 1.2M12 .6L9 1.2M-11.6 4L-9 3.6M11.6 4L9 3.6");
    oval(g, belly, 0, 4.4, 5, 3.4);
    fill(g, pink, "M-1.5 1.6H1.5L0 3.2Z");
    line(g, dark, 0.7, `M0 3.2V4.2M0 4.2Q-1.4 ${5.6 + smiles} -3.4 ${4.4 - smiles * 0.4}M0 4.2Q1.4 ${5.6 + smiles} 3.4 ${4.4 - smiles * 0.4}`);
    for (const side of [-1, 1]) {
      if (open > 0.25) { oval(g, dark, side * 5.4, -0.6, 1.7, 1.7 * open); oval(g, "#ffffff", side * 5.4 + 0.5, -1.1, 0.5); }
      else line(g, dark, 0.9, `M${side * 5.4 - 2.2} -.6q2.2 1.8 4.4 0`);
    }
    warmEdge(g, 1, 12.2, 9, -0.6);
    line(g, light ? stripe : belly, 0.4, "M-6 3.4L-14.6 2.4M-6 4.6L-14.2 5.8M6 3.4L14.6 2.4M6 4.6L14.2 5.8");
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          const pane = "M-140 -90H-62V-42H-140Z";
          fill(g, pale, pane);
          dusk(g, pane, [-90, -42]);
          line(g, near, 3, `${pane}M-101 -90V-42`);
          fill(g, near, "M-148 -42H-54V-37H-148Z");
          // A plant on the sill, and a picture on the wall.
          fill(g, near, "M-132 -42L-134 -50H-122L-124 -42Z");
          line(g, near, 2, "M-128 -50Q-128 -60 -134 -66M-128 -50Q-126 -60 -121 -64M-128 -50Q-128 -62 -127 -71");
          line(g, near, 2.4, "M150 -76H190V-48H150Z");
          fill(g, pale, "M152 -50L163 -64L171 -56L178 -61L188 -50Z");
        }, [-330, 316]);
        ground(g, light ? [200, 172, 146] : [102, 82, 70]);
        // A small lamp on a stool.
        shine(g, LAMP, -36, 68);
        line(g, woodDark, 2.8, `M${LAMP - 8} -20L${LAMP - 12} 0M${LAMP + 8} -20L${LAMP + 12} 0`);
        fill(g, wood, `M${LAMP - 14} -23H${LAMP + 14}V-19H${LAMP - 14}Z`);
        fill(g, brass, `M${LAMP - 5} -23Q${LAMP - 1} -26 ${LAMP - 1} -34H${LAMP + 1}Q${LAMP + 1} -26 ${LAMP + 5} -23Z`);
        fill(g, light ? glass(ink(0.8, 0.6, [240, 204, 128]), "#ffe2a4") : "#ffe2a4", `M${LAMP - 11} -34L${LAMP - 6} -48H${LAMP + 6}L${LAMP + 11} -34Z`);
        // The pipe with its tap comes out of the floor.
        line(g, ironDark, 2.6, `M${TO + 7} 0V-12H${TO}M${FROM - 5} 0V-12H${FROM}`);
        fill(g, brass, `M${TO + 4} -17H${TO + 10}V-10H${TO + 4}Z`);
        line(g, brass, 2.4, `M${TO + 3} -18.6H${TO + 11}`);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // Outside a tree has a hard time.
          g.save();
          g.clip(new Path2D("M-138 -88H-102.6V-44H-138ZM-99.4 -88H-64V-44H-99.4Z"));
          at(g, -84, -36, 0.09 * often(8) + 0.05 * often(19, 1), 1, () => line(g, near, 2, "M0 0Q-2 -18 -8 -34M-2 -14Q8 -24 10 -40M-5 -26Q-16 -32 -20 -42M4 -20Q14 -24 18 -32"));
          g.restore();
        }, [-330, 316]);
        const breath = often(15);
        const wags = 0.5 * often(10) + 0.5 * momentOf(since, [3, 8.4, 14], 1.2, 0.3);
        // The tail hangs down behind.
        line(g, stripe, 5, `M${FROM + 8} -50C${FROM - 8} -52 ${FROM - 9} -42 ${FROM - 9} -34Q${FROM - 9} ${-24 - 2 * wags} ${FROM - 9 - 8 * wags} ${-20 - 6 * wags}`);
        // The radiator, one rib beside the other.
        for (let x = FROM; x < TO; x += 11) {
          fill(g, ironDark, `M${x} ${TOP + 3}Q${x} ${TOP} ${x + 3} ${TOP}H${x + 7.6}Q${x + 10.4} ${TOP} ${x + 10.4} ${TOP + 3}V${FOOT - 3}Q${x + 10.4} ${FOOT} ${x + 7.6} ${FOOT}H${x + 3}Q${x} ${FOOT} ${x} ${FOOT - 3}Z`);
          fill(g, iron, `M${x} ${TOP + 3}Q${x} ${TOP} ${x + 3} ${TOP}H${x + 6}Q${x + 8} ${TOP} ${x + 8} ${TOP + 3}V${FOOT - 3}Q${x + 8} ${FOOT} ${x + 6} ${FOOT}H${x + 3}Q${x} ${FOOT} ${x} ${FOOT - 3}Z`);
          line(g, ironLight, 1.3, `M${x + 2.6} ${TOP + 5}V${FOOT - 5}`);
        }
        line(g, ironDark, 3, `M${FROM + 5} ${FOOT}V0M${TO - 5} ${FOOT}V0`);
        // The cat: all of it has run down on to the warm iron.
        const wakes = momentOf(since, [9.4], 3.4, 0.4);
        fill(g, fur, `M${FROM + 2} ${TOP + 1}C${FROM - 1} ${-56 - breath} ${FROM + 12} ${-61 - 1.6 * breath} ${FROM + 28} ${-59 - 1.4 * breath}C${FROM + 46} ${-57 - breath} 34 -56 46 -53Q53 -48 50 ${TOP + 1}Z`);
        for (const [x, y] of [[-14, -57], [-5, -59], [4, -59], [13, -57.6]] as const) line(g, stripe, 2.6, `M${x} ${y + 1.4 - 1.3 * breath}Q${x - 2.4} ${y + 6} ${x - 1} ${y + 9.4}`);
        // A hind leg and a front leg hang down over the ribs, as if they belonged to nobody.
        const swings = 0.07 * often(9) + 0.1 * momentOf(since, [6.2], 1.2, 0.3) * often(60);
        for (const [x, long, late] of [[FROM + 13, 13, 0.4], [22, 21, 1]] as const) at(g, x, TOP - 1, swings * late, 1, () => {
          line(g, stripe, 8, `M0 0V${long}`);
          line(g, fur, 6.8, `M0 0V${long}`);
          line(g, stripe, 1.6, `M-3 ${long * 0.4}H1M-3 ${long * 0.4 + 4}H1`);
          oval(g, belly, 0, long + 1.6, 4, 3.2);
          line(g, stripe, 0.6, `M-1.4 ${long + 2.4}v2M1.4 ${long + 2.4}v2`);
        });
        at(g, 45, -51.4 - 2 * wakes - 0.3 * breath, 0.06 - 0.08 * wakes, 1, () => head(g, 0.62 * wakes * blinks(t, 2), momentOf(since, [2, 5.4, 16.4], 0.4, 0.12), 0.8));
        oval(g, belly, 58, TOP - 1.6, 5, 2.8);
        line(g, stripe, 0.6, `M59.4 ${TOP - 2}h2.4M59 ${TOP - 0.2}h2.4`);
        // It is warm above it.
        for (const [x, late] of [[-12, 0.1], [2, 0.6], [16, 0.35]] as const) {
          const up = (t / 4 + late) % 1;
          g.globalAlpha = (light ? 0.6 : 0.42) * Math.sin(up * Math.PI);
          line(g, shade, 1.7, `M${x} ${-65 - 7 * up}q${3 - up} -3.4 0 -7t0 -7`);
        }
        g.globalAlpha = 1;
      },
    },
  };
};
