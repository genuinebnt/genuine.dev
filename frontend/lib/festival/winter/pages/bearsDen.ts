import type { MakeOwnPage } from "../../costume";
import { TAU, glow, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { birchWood } from "./birchWood";

const DEN = 30;
/** How many breaths a minute, and the seconds of it at which the cub puts its head to the other side. */
const [BREATHS, TURNS] = [12, [8, 28, 48]];

/** Status: the snow is cut open, and under it all is well. The bear sleeps. The cub on its back goes up and down with it, and cannot sleep any more. */
export const bearsDen: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, white, snow, edge, warm, pick } = birchWood(look);
  const [fur, furDark, muzzle] = [pick("#a47c5e", "#8a6a54"), pick("#8d674c", "#6f5544"), pick("#dcbd9f", "#bb9c84")];
  const [cubFur, cubDark] = [pick("#c39a74", "#a98668"), pick("#a98260", "#8c6e56")];
  const nose = pick("#2f2422", "#171112");

  const hollow = "M-24 -4 C-30 -34 -6 -62 34 -62 C74 -62 92 -36 86 -4 Q30 1 -24 -4 Z";
  /** Asleep on its paws, its back up to 0, 0. */
  const back = (g: Pen) => {
    fill(g, fur, "M-24 38 C-28 14 -16 0 6 0 C30 0 42 16 40 38 Z");
    fill(g, furDark, "M16 38 C14 24 26 18 34 24 C40 28 41 34 40 38 Z");
  };
  const head = (g: Pen) => {
    fill(g, furDark, "M-15 -13 a5.4 5.4 0 1 0 10.8 0 a5.4 5.4 0 1 0 -10.8 0 M4.2 -13 a5.4 5.4 0 1 0 10.8 0 a5.4 5.4 0 1 0 -10.8 0");
    fill(g, fur, "M-18 1 C-18 -11 -10 -16 0 -16 C10 -16 18 -11 18 1 C18 9 10 12 0 12 C-10 12 -18 9 -18 1 Z");
    fill(g, muzzle, "M-8.6 4 C-8.6 -.6 -4 -2.4 0 -2.4 C4 -2.4 8.6 -.6 8.6 4 C8.6 9 4 11.4 0 11.4 C-4 11.4 -8.6 9 -8.6 4 Z");
    fill(g, nose, "M-3.4 .4 a3.4 2.6 0 1 0 6.8 0 a3.4 2.6 0 1 0 -6.8 0");
    line(g, furDark, 0.9, "M0 3 V5.4 M-3 7 Q0 9 3 7");
    eyes(g, [[-8.6, -4.6], [8.6, -4.6]], 2.4, 0, nose);
  };
  /** Lying flat on the bear, all four legs down; its head is where the bear's back begins. */
  const cub = (g: Pen, open: number, turned: number) => {
    line(g, cubDark, 5, "M-2 -2 Q-6 3 -6 8 M20 -1 Q26 4 26 9");
    fill(g, cubFur, "M-6 1 C-6 -9 4 -11 12 -10 C22 -9 26 -4 24 2 C16 -1 4 -2 -6 1 Z");
    at(g, -9 + 2 * turned, -7, -0.24 + 0.46 * turned, 1, () => {
      fill(g, cubDark, "M-9.6 -7 a3.4 3.4 0 1 0 6.8 0 a3.4 3.4 0 1 0 -6.8 0 M2.8 -7 a3.4 3.4 0 1 0 6.8 0 a3.4 3.4 0 1 0 -6.8 0");
      fill(g, cubFur, "M-10.4 0 C-10.4 -6.6 -6 -9 0 -9 C6 -9 10.4 -6.6 10.4 0 C10.4 5 6 7 0 7 C-6 7 -10.4 5 -10.4 0 Z");
      fill(g, muzzle, "M-4.8 2.6 a4.8 3.8 0 1 0 9.6 0 a4.8 3.8 0 1 0 -9.6 0");
      fill(g, nose, "M-1.9 .8 a1.9 1.5 0 1 0 3.8 0 a1.9 1.5 0 1 0 -3.8 0");
      eyes(g, [[-4.8, -2], [4.8, -2]], 1.9, open, nose);
    });
  };

  return {
    nothingFalls: hollow,
    beside: {
      view: (g) => {
        wood(g, [[146, 88, 1, 0.03]], 0);
        const hill = "M-84 1 C-70 -30 -44 -74 6 -76 C54 -78 80 -58 104 -42 C130 -25 152 -4 186 1";
        at(g, DEN, 0, 0, 1, () => {
          fill(g, light ? white : tone(0.26, snow), `${hill} Z`);
          line(g, edge, 0.5, hill);
        });
        fill(g, light ? "#d9c6b2" : tone(0.16, [150, 120, 104]), hollow);
        g.save();
        g.clip(new Path2D(hollow));
        fill(g, pick("#cdb288", "#5f4e40"), "M-30 1 V-6 Q0 -10 30 -7 Q60 -10 90 -6 V1 Z");
        // Nobody has lit a lamp: it is warm from the two of them.
        glow(g, DEN, -20, 58, light ? [255, 228, 176] : warm, light ? 1 : 0.62);
        g.restore();
      },
      moves: (g, t) => {
        const breath = Math.sin((t / 60) * TAU * BREATHS);
        at(g, DEN, -5, 0, 1, () => {
          at(g, 8, -38 - breath * 1.3, 0, 1, () => {
            g.save();
            g.scale(1, (38 + breath * 1.3) / 38);
            back(g);
            g.restore();
            at(g, 6, 4, 0.03 * breath, 1, () => cub(g, blinks(t, 5.4), momentOf(t, TURNS, 8, 0.8)));
          });
          fill(g, furDark, "M-32 0 C-34 -7 -18 -8 -16 0 Z M-8 0 C-8 -8 10 -8 10 0 Z");
          at(g, -12, -13 - breath * 0.5, 0, 1, () => head(g));
        });
      },
    },
  };
};
