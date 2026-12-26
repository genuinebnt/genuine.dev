import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { quietMeadow } from "./quietMeadow";

/** The eggs of the breakfast table, from father's to the third: where, how large, the hat's wool, and its stripes. */
const EGGS = [[6, 1, "b", "y"], [57, 0.9, "p", "l"], [103, 0.8, "g", "o"]] as const;
const NEIGHBOUR = EGGS[2];
/** The smallest one, and its hat, which was father's once. */
const SMALLEST = { x: 176, size: 0.6, hat: 1.12, wool: ["b", "y"] } as const;
const LAMP = -84;
/** How far the hat walks before it runs into the cup of its neighbour, and in how many steps. */
const [WAY, STEPS] = [39, 5] as const;
/** Every fifteen seconds the same happens. The seconds: it sets off, bumps, stands there as if nothing had been, sneaks back, arrives, hops up into its cup, slides, and falls down with a plop. */
const TURN = 15;
const [GOES, BUMPS, SNEAKS, ARRIVES, HOPS, SLIDES, PLOP, FEET] = [0.5, 3.1, 6.2, 9, 9.9, 10.9, 12.6, 13.5] as const;
/** How high the hat is on the egg after the hop, and how much of that it has lost when it lets go. */
const [HIGH, SLID] = [17, 6] as const;

/** Series: the breakfast eggs in their hats, each a little smaller than the one before. The smallest one has father's old hat, which comes down to the table; and then it walks. */
export const hatTooLarge: MakeOwnPage = (look) => {
  const { light } = look;
  const { lit, paints, shine, ink, pick, edge, wood } = quietMeadow(look);
  const { pale, near, dusk, behind } = farAway(look, { day: [128, 116, 98], night: [176, 168, 156] });
  const [shell, shellDark] = [pick("#f6e3cc", "#d9c4aa"), pick("#e8cfb2", "#bfa88e")];
  const [cup, cupDark] = [pick("#ffffff", "#d6d8e0"), pick("#dfe5ec", "#a9afbd")];
  const wool = (which: keyof typeof paints) => ink(0.92, 0.78, paints[which]);
  const woolDark = (which: keyof typeof paints) => ink(0.94, 0.6, paints[which].map((v) => v * 0.86));

  const [foot, footDark] = [pick("#f08a3c", "#e08a48"), pick("#d06c28", "#bd6c38")];

  const table = (g: Pen) => {
    const across = g.createLinearGradient(-330, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.3, 1], [0.86, 1], [1, 0.3]] as const) across.addColorStop(share, `rgba(${wood.slice(4, -1)},${much * 0.6})`);
    fill(g, across, `M-330 1V-1.8H${RIGHT}V1Z`);
  };
  /** The lamp over the kitchen table, a white ball. Its flex goes up to where one does not see any more what it hangs from. */
  const kitchenLamp = (g: Pen) => {
    const flex = g.createLinearGradient(0, -97, 0, -80);
    flex.addColorStop(0, light ? "rgba(110,112,124,0)" : "rgba(150,152,164,0)");
    flex.addColorStop(1, light ? "rgba(110,112,124,.8)" : "rgba(150,152,164,.7)");
    fill(g, flex, "M-.6 -97H.6V-78H-.6Z");
    oval(g, lit("#fdfaf2", "#ffe6b0"), 0, -66, 12.4, 11.6);
    if (!light) oval(g, "#fff4d6", -1, -64, 7, 6.4);
    g.strokeStyle = edge;
    g.lineWidth = 0.7;
    g.beginPath();
    g.ellipse(0, -66, 12.4, 11.6, 0, 0, TAU);
    g.stroke();
    fill(g, ink(0.7, 0.6, [150, 140, 128]), "M-4.4 -76Q0 -81.4 4.4 -76L5 -74.6H-5Z");
  };
  /** A small kitchen window, and on its sill a branch in bud with eggs on it. */
  const kitchen = (g: Pen) => {
    dusk(g, "M-206 -91V-36H-142V-91Z", [-91, -36]);
    line(g, near, 3, "M-206 -91V-36H-142V-91Z");
    line(g, near, 1.7, "M-174 -91V-36M-206 -66H-142");
    fill(g, near, "M-213 -37H-135V-33H-213Z");
    fill(g, near, "M-166 -37L-168 -47H-157L-159 -37Z");
    line(g, near, 1.5, "M-162.4 -47Q-163 -62 -173 -71Q-179 -76 -187 -76M-163 -56Q-159 -69 -149 -74M-166 -64Q-164 -74 -167 -82");
  };
  const branchEggs = (g: Pen, t: number) => {
    for (const [i, [x, y]] of [[-184, -75.6], [-172, -70], [-152, -72.4], [-166, -79]].entries()) at(g, x, y, 0.13 * Math.sin((t / 60) * TAU * (7 + i) + i * 2), 1, () => {
      line(g, near, 0.6, "M0 0V5");
      oval(g, pale, 0, 8.6, 2.8, 3.7);
      oval(g, near, 0, 8.6, 2.8, 3.7);
    });
  };

  const eggCup = (g: Pen) => {
    const bowl = "M-15.6 -23Q-14.6 -8 -4 -6.4V-3.6Q-10.6 -2.6 -11 0H11Q10.6 -2.6 4 -3.6V-6.4Q14.6 -8 15.6 -23Z";
    fill(g, cup, bowl);
    fill(g, cupDark, "M15.6 -23Q14.6 -8 4 -6.4V-3.6Q10.6 -2.6 11 0H4Q3 -3 1.4 -5Q9 -10 9 -23Z");
    line(g, edge, 0.6, bowl);
    line(g, ink(0.86, 0.66, paints.b), 1.5, "M-15 -20.6H15");
  };
  const bobble = (g: Pen, own: keyof typeof paints) => {
    for (const [x, y] of [[-4, -4], [4, -4], [0, -8], [-3, -8], [3, -8], [0, -3]]) oval(g, wool(own), x, y, 3.8);
  };
  /** A knitted hat, its edge at 0. */
  const hat = (g: Pen, [own, stripe]: readonly [keyof typeof paints, keyof typeof paints], nods: number) => {
    const shape = "M-17 -2C-18.4 -20 -9 -30 0 -30S18.4 -20 17 -2Z";
    fill(g, wool(own), shape);
    g.save();
    g.clip(new Path2D(shape));
    for (const y of [-10.6, -18.4]) line(g, wool(stripe), 3, `M-20 ${y - 1}Q0 ${y + 3} 20 ${y - 1}`);
    line(g, woolDark(own), 0.6, "M-13 -30V0M-8.6 -32V0M-4.2 -32V0M4.2 -32V0M8.6 -32V0M13 -30V0");
    g.restore();
    fill(g, woolDark(own), "M-19 -4.4Q-19 -7 -16.6 -7Q0 -4 16.6 -7Q19 -7 19 -4.4V-1Q19 1.4 16.6 1.4Q0 4.4 -16.6 1.4Q-19 1.4 -19 -1Z");
    line(g, wool(own), 0.8, "M-14 -5.6V1.4M-9.4 -5V2M-4.8 -4.6V2.4M0 -4.6V2.6M4.8 -4.6V2.4M9.4 -5V2M14 -5.6V1.4");
    at(g, 0, -30, 0.12 * nods, 1, () => bobble(g, stripe));
  };
  /** Everything from the rim of the cup up leans, as an egg does in its cup. */
  const egg = (g: Pen, leans: number, wears: () => void) => {
    at(g, 0, -20, leans, 1, () => {
      fill(g, shell, "M0 -38C8 -38 15.4 -22 14.8 -5C14.6 6 8 10 0 10S-14.6 6 -14.8 -5C-15.4 -22 -8 -38 0 -38Z");
      fill(g, shellDark, "M14.8 -5C15.2 -20 10 -32 5 -36C10 -22 9 -8 3 9.6Q14 8 14.8 -5Z");
      wears();
    });
    eggCup(g);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => kitchen(g));
        table(g);
        shine(g, LAMP, -64, 30, 1.2);
        at(g, LAMP, 0, 0, 1, () => kitchenLamp(g));
        for (const [x, size, own, stripe] of EGGS.slice(0, 2)) at(g, x, 0, 0, size, () => egg(g, 0, () => at(g, 0, -18, 0, 1, () => hat(g, [own, stripe], 0))));
      },
      moves: (g, seconds) => {
        behind(g, () => branchEggs(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % TURN;
        const [out, back] = [smooth((t - GOES) / (BUMPS - GOES)), smooth((t - SNEAKS) / (ARRIVES - SNEAKS))];
        /** How far the two feet are out, and how far the hat is up on them. */
        const feet = t < FEET ? (1 - smooth((t - BUMPS - 0.3) / 0.4)) + smooth((t - SNEAKS + 0.7) / 0.5) * (1 - smooth((t - ARRIVES - 0.1) / 0.4)) : smooth((t - FEET) / 0.7);
        const step = Math.PI * STEPS * (out + back);
        const wobbles = (since: number, quick: number) => (since > 0 ? Math.exp(-3 * since) * Math.sin(since * quick) : 0);
        const bumped = wobbles(t - BUMPS, 15);
        at(g, NEIGHBOUR[0], 0, 0, NEIGHBOUR[1], () => egg(g, -0.11 * bumped + 0.008 * often(20), () => at(g, 0, -18, 0, 1, () => hat(g, [NEIGHBOUR[2], NEIGHBOUR[3]], -3 * bumped))));

        const hop = Math.min(1, Math.max(0, (t - HOPS) / 0.55));
        const fell = Math.min(1, Math.max(0, (t - PLOP) / 0.2));
        const isUp = t > HOPS && t < PLOP + 0.2;
        const up = isUp ? HIGH * smooth(hop) + 11 * Math.sin(Math.PI * hop) - SLID * smooth((t - SLIDES) / (PLOP - SLIDES)) - (HIGH - SLID) * fell ** 2 : 0;
        // Before a hop and after a fall wool is pressed together.
        const squeezed = 0.12 * smooth((t - HOPS + 0.35) / 0.25) * (1 - smooth((t - HOPS) / 0.15)) + 0.2 * Math.max(0, wobbles(t - PLOP - 0.2, 16)) + 0.05 * Math.abs(bumped);
        at(g, SMALLEST.x - WAY * (out - back) + 2.4 * Math.abs(bumped), 0, 0, 1, () => {
          if (isUp) at(g, 0, 0, 0, SMALLEST.size, () => egg(g, 0.03 * Math.sin(t * 9) * (1 - hop), () => {}));
          if (feet > 0) for (const [side, late] of [[-1, 0], [1, Math.PI]] as const) {
            const lifts = Math.max(0, Math.sin(step + late));
            at(g, side * 7.4 + 3 * Math.cos(step + late) * (out - back > 0 && out - back < 1 ? 1 : 0), -2.6 * lifts, 0, 1, () => {
              line(g, footDark, 2.2, "M0 -1.4V-7");
              fill(g, foot, `M${-4.6 * feet} 0Q${-4 * feet} -3 0 -3.4Q${4 * feet} -3 ${4.6 * feet} 0L${2.4 * feet} -.9L0 .4L${-2.4 * feet} -.9Z`);
            });
          }
          const looks = 0.05 * Math.sin((t - FEET - 0.7) * 5) * smooth((t - FEET - 0.6) / 0.2);
          at(g, 0, -4 - 4.4 * Math.min(1, feet) - up, 0.08 * Math.sin(step) + looks + 0.06 * bumped, SMALLEST.hat, () => {
            g.scale(1 + squeezed, 1 - squeezed);
            hat(g, SMALLEST.wool, 2 * Math.sin(step) + 5 * wobbles(t - PLOP - 0.2, 12) + 3 * bumped + 0.5 * often(16));
          });
        });
      },
    },
  };
};
