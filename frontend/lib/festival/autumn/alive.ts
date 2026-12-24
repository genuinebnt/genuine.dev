import type { Alive } from "../alive";
import { kit } from "../kit";
import { seeded, type Look, type Pen } from "../look";
import { autumnIcon } from "./icon";
import { autumnInks } from "./inks";
import { wood } from "./wood";

/** Where the hedgehog stands on the bank while it is awake. */
const AWAKE = { x: 1338, y: 169 };
/** The heap on the bank in front of it: its middle, its foot, and how wide and high it gets. */
const HEAP = { x: 1282, y: 181, half: 34, high: 24 };
const WEEKS = 9;
const LEAF = "M0-4Q3.4-2 2.6 1Q1.6 3.4 0 4.4Q-1.6 3.4-2.6 1Q-3.4-2 0-4Z";

/** The hedgehog's heap of leaves is a little larger every week, until it goes to sleep in there. On the other bank lies one acorn. */
export const autumnAlive = (look: Look): Alive => {
  const { light } = look;
  const { leaves, bark, acornCup } = autumnInks(look);
  const { hedgehog } = wood(look);
  const k = kit(look, light ? [96, 66, 46] : [222, 196, 172]);
  /** Between the leaves of the heap. The pen's own line is lighter than they are at night. */
  const between = light ? k.line : k.wash([96, 60, 38], 0.7);

  const heap: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y, half, high } = HEAP;
    const size = 0.34 + 0.66 * (Math.min(chapter, WEEKS - 2) / (WEEKS - 2));
    const q = seeded(31);
    k.disc(g, x, y, half * size + 3, light ? "rgba(90,70,40,.18)" : "rgba(0,0,0,.3)", 0, 2.5);
    const count = Math.round(150 * size * size);
    // From the back and the top forwards, so each leaf lies on the ones before it.
    for (let i = 0; i < count; i++) {
      const across = q() * 2 - 1;
      const up = (1 - i / count) * (1 - across * across) ** 0.8;
      k.at(g, x + across * half * size, y - up * high * size, 0.8 + q() * 0.35, () => {
        k.form(g, LEAF, k.wash(leaves[Math.floor(q() * leaves.length)], light ? 0.8 : 0.85), 0);
        k.draw(g, LEAF, 0.35, between);
      }, q() * 6.2);
    }
    if (chapter < WEEKS - 1) return hedgehog(g, AWAKE.x, AWAKE.y, 1.12, 0);
    // Spines, a nose and closed eyes, and it dreams.
    const [nx, ny] = [x - 8, y - 6];
    k.form(g, `M${nx - 2} ${ny - 2}l-.6-5 3.6 3 .2-5.4 3.6 4 1.4-5 2.6 5 3-3.6 .8 5.4 3.4-2-1 5 3 .4-2.6 4.2H${nx + 4}Z`, k.wash([112, 84, 66], 0.95), 0.45);
    k.form(g, `M${nx + 9} ${ny + 4}Q${nx + 6} ${ny - 7} ${nx - 2} ${ny - 3}L${nx - 8} ${ny + 2}Q${nx - 2} ${ny + 6} ${nx + 9} ${ny + 4}Z`, k.wash([226, 186, 146], 0.92), 0.5);
    k.disc(g, nx - 8, ny + 1.5, 1.3, light ? "#3a261c" : "#160e0a", 0);
    k.draw(g, `M${nx - 2} ${ny - 0.5}q1.5 1.5 3 0`, 0.8);
    k.label(g, "z", nx - 12, ny - 9, 7, k.line, "700 {} ui-sans-serif, sans-serif");
    k.label(g, "z", nx - 17, ny - 16, 9.5, k.line, "700 {} ui-sans-serif, sans-serif");
  };

  const acorn = (g: Pen, x: number, y: number, turn: number) =>
    k.at(g, x, y, 1, () => {
      k.form(g, "M-3.8-3Q-4 3 0 6Q4 3 3.8-3Z", k.wash([200, 146, 82], 0.92), 0.5);
      k.form(g, "M-4.8-2.5Q-5-6.5 0-6.5T4.8-2.5Q0-1-4.8-2.5Z", k.wash(acornCup as [number, number, number], 0.92), 0.5);
      k.draw(g, "M0-6.5Q0-8.5 1.5-9.5", 1.1);
    }, turn);
  const oak: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1034, 170, 0.55, () => {
      if (!found) return acorn(g, 0, -4, 1.2);
      k.form(g, "M-9 1Q-5-5 0-5T9 1Z", k.wash([122, 86, 60], 0.88), 0.5);
      if (found === 1) {
        // It is in the ground, with a ring of twigs round it, and the first green shows.
        const twig = k.wash(bark as [number, number, number], 0.9);
        k.draw(g, "M-13 3V-7M-8 5V-5M8 5V-5M13 3V-7M-14.5-3.6L-6.6-1.6M6.6-1.6L14.5-3.6", 1.4, twig);
        k.form(g, "M0-9Q-6-9.4-7-13.6Q-1-13.6 0-9ZM0-9Q6-9.4 7-13.6Q1-13.6 0-9Z", k.wash([124, 158, 84], 0.95), 0.5);
        return k.draw(g, "M0-4V-9", 1.5, k.wash([124, 158, 84], 0.95));
      }
      k.draw(g, "M0-3Q-1-12 0-24M0-10L-7-16M0-13L7-20", 1.5, k.wash(bark as [number, number, number], 0.95));
      const oakLeaf = "M0 0Q-3-1-2-3Q-5-4-3-6.5Q-5-9-2-9.5Q-2-12 0-12.5Q2-12 2-9.5Q5-9 3-6.5Q5-4 2-3Q3-1 0 0Z";
      for (const [dx, dy, turn, i] of [[-7, -16, -1, 1], [7, -20, 0.9, 0], [0, -23, 0, 1], [-1, -12, -1.7, 3], [1, -14, 1.7, 1]]) k.at(g, dx, dy, 0.85, () => k.form(g, oakLeaf, k.wash(leaves[i], 0.9), 0.45), turn);
    });

  return {
    icon: autumnIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 240, y: h - 12, size: 0.9 } : { x: w - 613, y: h - 18, size: 1.35 }),
      board: (g) => {
        k.form(g, "M-2.5-14L2.5-14L3 1L-3 1Z", k.wash([126, 90, 64], 0.9), 0.5);
        // A slice of a trunk, with its bark on.
        k.disc(g, 0, -29, 18, k.wash([128, 90, 62], 0.92), 0.7, 16);
        k.disc(g, 0, -29, 15.5, k.wash([230, 196, 148], 0.9), 0.4, 13.5);
        for (const r of [12.5, 9]) k.disc(g, 1, -29, r, "rgba(0,0,0,0)", 0.3, r * 0.86);
        for (const [x, turn, i] of [[-9, 1.2, 0], [8, -1, 1], [2, 1.7, 3]]) k.at(g, x, -1, 1.1, () => k.form(g, LEAF, k.wash(leaves[i], 0.9), 0.4), turn);
      },
      face: { up: 29, size: 0.95, ink: "#4a2f1e" },
    },
    tale: { chapters: WEEKS, draw: heap },
    secret: { spot: { x: 1021, y: 149, w: 26, h: 24 }, draw: oak },
  };
};
