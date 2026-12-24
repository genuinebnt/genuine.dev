import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { type Look, type Pen } from "../look";
import { springIcon } from "./icon";
import { springInks } from "./inks";
import { songbird } from "../songbird";

/** Where the nest lies on the thick bough. */
const NEST = { x: 1284, y: 50 };
/** The chapters of the nest: twigs, eggs, open beaks, and in the end the young ones on the bough. */
const [EGGS, CHICKS, GROWN] = [1, 4, 7];

/** A pair of birds nests on the bough: over the weeks there are eggs, then chicks, and in the end they sit there themselves. On the water a lotus is still closed. */
export const springAlive = (look: Look): Alive => {
  const { light } = look;
  const { vermilion } = springInks(look);
  const bird = songbird(look);
  const k = kit(look, light ? [92, 70, 72] : [220, 206, 210]);
  const twig = k.wash([132, 96, 72], 0.9);

  const beak = (g: Pen, x: number, y: number, turn: number) =>
    k.at(g, x, y, 1, () => {
      k.disc(g, 0, 0, 3, k.wash([150, 128, 120], 0.9), 0.4);
      k.form(g, "M-2-1.5L0-6.5L2-1.5Q0-.5-2-1.5Z", k.wash([240, 176, 62], 0.95), 0.4);
      k.form(g, "M-.9-2L0-4.8L.9-2Z", k.wash([214, 84, 72], 0.95), 0);
      for (const way of [-1, 1]) k.disc(g, way * 1.7, -0.2, 0.5, light ? "#2c2222" : "#161010", 0);
    }, turn);
  const nest: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y } = NEST;
    if (chapter >= EGGS && chapter < CHICKS) for (let i = 0; i <= Math.min(2, chapter - EGGS); i++) k.disc(g, x - 4.5 + i * 4.5, y - 4.8 - (i % 2), 2.5, k.wash([140, 190, 206], 0.9), 0.4, 3.2);
    if (chapter >= CHICKS && chapter < GROWN) for (let i = 0; i <= Math.min(2, chapter - CHICKS); i++) beak(g, x - 5.5 + i * 5.5, y - 5.4 - (i % 2) * 1.4, (i - 1) * 0.3);
    k.form(g, `M${x - 11} ${y - 4}Q${x} ${y - 1.5} ${x + 11} ${y - 4}Q${x + 10} ${y + 4} ${x} ${y + 4.5}T${x - 11} ${y - 4}Z`, twig, 0.6);
    k.draw(g, `M${x - 13} ${y - 5}l7 4M${x + 13} ${y - 5}l-8 4M${x - 10} ${y - 1.5}Q${x} ${y + 1.5} ${x + 10} ${y - 1.5}M${x - 7} ${y + 2}Q${x} ${y + 4} ${x + 7} ${y + 1.5}`, 0.6, k.wash([96, 66, 48], 0.9));
    if (chapter >= GROWN) for (const [i, [dx, dy, way]] of [[-30, -9, 1], [24, 3, 1], [44, 8, -1]].entries()) bird(g, x + dx, y + dy, 0.72, way, [150, 128, 120], i);
  };

  const lotus: Alive["secret"]["draw"] = (g, found) => {
    const [x, y] = [1002, 166];
    const pad = k.wash([112, 156, 104], 0.75);
    k.form(g, `M${x} ${y + 3}L${x + 15} ${y + 0.5}A17 5 0 1 0 ${x + 13} ${y + 5.5}Z`, pad, 0.5);
    k.form(g, `M${x + 27} ${y + 7}l8-2A9 2.8 0 1 0 ${x + 34} ${y + 8.5}Z`, pad, 0.4);
    const rosy = k.wash([238, 142, 168], 0.9);
    const pale = k.wash([252, 214, 222], light ? 0.95 : 0.85);
    const petal = (turn: number, long: number, wide: number, ink: string) => k.at(g, x - 1, y + 1, 1, () => k.form(g, `M0 0Q${-wide}-${long * 0.6} 0-${long}Q${wide}-${long * 0.6} 0 0Z`, ink, 0.45), turn);
    if (!found) return petal(0, 11, 4.5, rosy);
    if (found === 1) return [[-0.5, 11, 5], [0.5, 11, 5], [0, 12, 5]].forEach(([turn, long, wide], i) => petal(turn, long, wide, i < 2 ? rosy : pale));
    for (const turn of [-1.25, 1.25, -0.85, 0.85]) petal(turn, 13, 5, rosy);
    for (const turn of [-0.45, 0.45, 0]) petal(turn, 14, 5.5, pale);
    k.disc(g, x - 1, y - 1.5, 2.5, k.wash([240, 190, 80], 0.95), 0.3, 1.5);
    // Somebody found it too.
    k.at(g, x + 13, y + 0.5, 1, () => {
      const skin = k.wash([112, 172, 84], 0.95);
      k.form(g, "M-6 1Q-7-6 0-7T6 1Z", skin, 0.5);
      k.form(g, "M-7 1.5Q-8-3-4-2.5L-2 1.5ZM7 1.5Q8-3 4-2.5L2 1.5Z", skin, 0.4);
      for (const way of [-1, 1]) {
        k.disc(g, way * 3, -7.2, 2, skin, 0.4);
        k.disc(g, way * 3, -7.4, 0.9, light ? "#1f2a1a" : "#0f150d", 0);
      }
      k.draw(g, "M-3-3.5Q0-1.8 3-3.5", 0.6);
    });
  };

  return {
    icon: springIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 270, y: h - 10, size: 0.9 } : { x: w - 540, y: h - 18, size: 1.35 }),
      board: (g) => {
        // A votive board from the gate, hung from a small gate of its own.
        const red = k.wash(vermilion as [number, number, number], 0.94);
        for (const x of [-18, 15]) k.plate(g, x, -44, 3, 45, 0.8, red, 0.5);
        k.form(g, "M-23-47Q0-44 23-47L22-43Q0-41-22-43Z", k.wash([70, 74, 90], 0.9), 0.5);
        k.draw(g, "M-6-42L0-38L6-42", 1, red);
        k.form(g, "M-13-31L0-39L13-31V-13H-13Z", k.wash([232, 200, 154], 0.92), 0.6);
      },
      face: { up: 23.5, size: 0.95, ink: light ? "#5a3426" : "#3c2018" },
    },
    tale: { chapters: GROWN + 1, draw: nest },
    lamps: leftOut("Each is lit where it is drawn: the lanterns sway on the bough, and the pagoda stands behind the blossom."),
    secret: { spot: { x: 984, y: 146, w: 40, h: 30 }, draw: lotus },
  };
};
