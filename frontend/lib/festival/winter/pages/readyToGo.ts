import type { MakeOwnPage } from "../../costume";
import { TAU, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { birchWood } from "./birchWood";

const [SLEDGE, HUSKY] = [-8, 78];
/** The seconds of a minute at which the husky puts its head to one side. Before, it steps from one front paw to the other. */
const WONDERS = [0.4, 20.4, 40.4];

/** Follow: the sledge is ready, the blanket is rolled up, and there is room on it. The husky looks round: are you coming? */
export const readyToGo: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, drift, lantern, scarf, pick } = birchWood(look);
  const [coat, coatDark, pale] = [pick("#7f8da3", "#707e98"), pick("#66748b", "#56637c"), pick("#fdfbf7", "#dbe0ea")];
  const white = pick("#e6eaf0", "#cdd4e0");
  const [timber, timberDark] = [pick("#b98a5c", "#93735a"), pick("#94693f", "#745a46")];
  const red = tone(light ? 0.86 : 0.74, scarf);

  /** 74 long, its handle at the left, and the lantern at the bow. The blanket is pushed to the back, so that the rest of the seat is free. */
  const sledge = (g: Pen) => {
    at(g, 46, -14, 0, 1, () => lantern(g, false));
    line(g, timberDark, 2.4, "M-30 -12 V0 M-4 -12 V0 M20 -12 V0");
    line(g, timber, 3, "M-40 .2 H24 Q36 0 36 -14 Q36 -28 46 -28.6 M-32 -13 H34");
    line(g, timber, 3, "M-28 -12 L-36 -44 H-45");
    // The blanket, rolled up, from its end.
    fill(g, red, "M-27.6 -21.6 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0");
    line(g, tone(light ? 1 : 0.56, scarf), 1.1, "M-14 -20 C-14 -27 -24.4 -27.6 -24.8 -21.4 C-25 -16.6 -17 -16.4 -17 -21 C-17 -24 -21.6 -24 -21.6 -21.2");
  };
  /** Standing, seen from the side, its head to the right: all but head, tail and front legs. */
  const body = (g: Pen) => {
    line(g, coatDark, 5, "M-9 -13 L-10.4 -7 L-8.4 -.6");
    line(g, coat, 5.4, "M-15 -16 L-18 -8 L-15.6 -.8");
    line(g, white, 4.6, "M-15.8 -.8 H-13 M-8.8 -.6 H-6");
    fill(g, coat, "M-20 -21 C-21 -31 -8 -32 2 -32 C12 -34 20 -29 19 -20 C18 -11 8 -11 0 -12 C-8 -12 -19 -10 -20 -21 Z");
    fill(g, white, "M-15 -13 C-4 -17 8 -18 18.6 -23 C20 -11 8 -11 0 -12 C-6 -12 -11 -11 -15 -13 Z");
  };
  const head = (g: Pen, open: number, pants: number) => {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      fill(g, coat, "M3 -10 L10.4 -22 L14 -5 Z");
      fill(g, pick("#e9c4bd", "#b99a9c"), "M7 -11 L10 -17.4 L11.6 -8 Z");
      g.restore();
    }
    fill(g, coat, "M-14 -2 C-14 -10 -8 -14 0 -14 C8 -14 14 -10 14 -2 C14 5 8 10 0 10 C-8 10 -14 5 -14 -2 Z");
    // The white of its face, with the dark point between the eyes.
    fill(g, pale, "M0 -5 C-2 -11 -10.6 -11.6 -11.4 -4.4 C-12 2 -8.6 5 -7 7.6 C-5 12 5 12 7 7.6 C8.6 5 12 2 11.4 -4.4 C10.6 -11.6 2 -11 0 -5 Z");
    line(g, coatDark, 1.3, "M-8.4 -8.6 q2 -1.6 4 -.4 M8.4 -8.6 q-2 -1.6 -4 -.4");
    eyes(g, [[-6, -3.4], [6, -3.4]], 1.9, open, pick("#1d2430", "#0f131b"), pick("#8fc0ea", "#9ac4ea"));
    fill(g, pick("#e58c8c", "#c47678"), `M-2.8 5.6 H2.8 V${9.6 + pants} Q2.8 ${12.4 + pants} 0 ${12.4 + pants} Q-2.8 ${12.4 + pants} -2.8 ${9.6 + pants} Z`);
    fill(g, pale, "M-5 2.4 C-4 7 4 7 5 2.4 Z");
    line(g, coatDark, 0.9, "M-4.8 4.6 Q-2.2 7.2 0 4.6 Q2.2 7.2 4.8 4.6");
    fill(g, pick("#394152", "#262c3a"), "M-2.8 1.4 a2.8 2.2 0 1 0 5.6 0 a2.8 2.2 0 1 0 -5.6 0");
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[146, 84, 0.9]], 1, [162, 184]);
        drift(g, 148, 34, 6);
        at(g, SLEDGE, 0, 0, 1, () => sledge(g));
        line(g, timberDark, 1.1, `M${SLEDGE + 37} -12 Q${(SLEDGE + HUSKY) / 2 + 10} -13 ${HUSKY - 4} -23`);
      },
      moves: (g, t) => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const wonders = momentOf(t, WONDERS, 5, 0.6);
        const steps = (1 - wonders) * beat(36);
        at(g, HUSKY, 0, 0, 1, () => {
          at(g, -18, -26, 0.2 * beat(44), 1, () => {
            line(g, coat, 6.6, "M0 0 C-9 -2 -13 -12 -5 -17");
            line(g, pale, 5, "M-7 -15.6 L-4.4 -17.2");
          });
          body(g);
          const [near, far] = [Math.max(0, steps), Math.max(0, -steps)];
          line(g, pick("#c9d1dc", "#a3adc0"), 5, `M14 -16 V${-1.6 - 3.4 * far} h2.4`);
          line(g, white, 5, `M7 -16 V${-1.4 - 3.4 * near} h2.4`);
          line(g, red, 3, "M-3 -31.6 Q-6 -22 -2 -12.4 M-4.6 -23 Q8 -17 18 -17");
          at(g, 14, -37 - 0.5 * beat(18), -0.04 - 0.22 * wonders, 1, () => head(g, blinks(t, 12), 0.7 * beat(60)));
        });
      },
    },
  };
};
