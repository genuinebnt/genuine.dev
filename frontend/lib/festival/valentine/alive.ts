import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { type Look, type Pen, type Rgb } from "../look";
import { valentineIcon } from "./icon";
import { valentineInks } from "./inks";
import { roses } from "./roses";

/** The nest among the reeds, left of the swans, and where each cygnet swims. */
const NEST = { x: 1037, y: 172 };
const CYGNETS = [[1088, 183], [1072, 187], [1056, 190]] as const;

/** The swans have a nest: eggs on the first day, and a cygnet more behind them each day after. One bud on the bough is still closed. */
export const valentineAlive = (look: Look): Alive => {
  const { light } = look;
  const { leaf, petals, wax, paper } = valentineInks(look);
  const { rose } = roses(look);
  const k = kit(look, light ? [112, 72, 84] : [226, 204, 212]);

  const cygnet = (g: Pen, x: number, y: number) => {
    const down = light ? "rgb(214,206,204)" : "rgb(176,168,172)";
    k.disc(g, x, y + 3.2, 8, light ? "rgba(255,255,255,.8)" : "rgba(190,200,230,.24)", 0, 1.2);
    k.form(g, `M${x - 7} ${y - 1.5}Q${x - 8} ${y - 4} ${x - 6} ${y - 5}Q${x - 4} ${y - 4.5} ${x - 1} ${y - 4.5}Q${x + 3} ${y - 5} ${x + 3} ${y - 9}Q${x + 3.4} ${y - 12} ${x + 6} ${y - 11.6}Q${x + 8.6} ${y - 11} ${x + 7.6} ${y - 8.6}Q${x + 6} ${y - 7} ${x + 6.6} ${y - 3}Q${x + 5.5} ${y + 3} ${x - 1} ${y + 3}Q${x - 6} ${y + 3} ${x - 7} ${y - 1.5}Z`, down, 0.5);
    k.draw(g, `M${x - 4} ${y - 2}Q${x - 1} ${y + 0.5} ${x + 3} ${y - 1.5}`, 0.6);
    k.form(g, `M${x + 8} ${y - 10.2}l3 .8-3 1Z`, light ? "#6a5660" : "#4a3c44", 0);
    k.disc(g, x + 6.2, y - 9.9, 0.6, light ? "#33242b" : "#1c1418", 0);
  };
  const nest: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y } = NEST;
    const reed = k.wash(leaf, 0.8);
    k.draw(g, `M${x - 14} ${y + 3}Q${x - 17} ${y - 12} ${x - 22} ${y - 20}M${x - 11} ${y + 3}Q${x - 11} ${y - 14} ${x - 13} ${y - 27}M${x + 13} ${y + 3}Q${x + 14} ${y - 10} ${x + 19} ${y - 18}M${x + 10} ${y + 3}Q${x + 11} ${y - 12} ${x + 10} ${y - 23}`, 1.3, reed);
    for (const [dx, dy] of [[-13, -29], [10, -25]]) k.plate(g, x + dx - 1.3, y + dy, 2.6, 8, 1.3, k.wash([134, 92, 66], 0.85), 0.3);
    const left = 3 - Math.min(3, chapter);
    for (let i = 0; i < left; i++) k.disc(g, x - 5 + i * 5 + (3 - left) * 1.5, y - 4.4 - (i % 2) * 0.8, 3.2, light ? "#fbf6ee" : "#d6cfc6", 0.4, 4);
    if (left < 3) k.form(g, `M${x + 2} ${y - 3}l1.5-3.5 1.5 1.8 1.6-2 1.6 3.5Z`, light ? "#fbf6ee" : "#d6cfc6", 0.4);
    k.form(g, `M${x - 14} ${y - 3}Q${x} ${y + 1} ${x + 14} ${y - 3}Q${x + 13} ${y + 5} ${x} ${y + 5}T${x - 14} ${y - 3}Z`, k.wash([170, 130, 92], 0.8), 0.5);
    k.draw(g, `M${x - 12} ${y - 0.5}Q${x} ${y + 3} ${x + 12} ${y - 0.5}M${x - 9} ${y + 2.5}Q${x} ${y + 4.5} ${x + 9} ${y + 2}M${x - 15} ${y - 4}l6 3M${x + 15} ${y - 4.5}l-6 3.5`, 0.6, k.wash([112, 78, 52], 0.85));
    for (const [cx, cy] of CYGNETS.slice(0, chapter)) cygnet(g, cx, cy);
  };

  const bud: Alive["secret"]["draw"] = (g, found) => {
    const [x, y] = [1262, 62];
    const green = k.wash(leaf, 0.9);
    k.draw(g, `M1252 13Q${x + 3} ${y - 34} ${x} ${y - 9}`, 1.2, green);
    k.form(g, `M${x + 1} ${y - 24}q8-6 12 0q-6 4-12 0Z`, green, 0.4);
    const pink = (i: 0 | 1 | 2) => k.wash([petals.a, petals.b, petals.d][i], 0.95);
    if (found === 2) return rose(g, x, y, 9.5, 0.4);
    const open = found ? 1.5 : 1;
    k.form(g, `M${x} ${y + 8}Q${x - 5.5 * open} ${y + 2} ${x - 3 * open} ${y - 6}Q${x} ${y - 9} ${x + 3 * open} ${y - 6}Q${x + 5.5 * open} ${y + 2} ${x} ${y + 8}Z`, pink(1), 0.4);
    if (found) k.form(g, `M${x - 7.5} ${y - 5}Q${x - 4} ${y - 1} ${x} ${y + 8}Q${x - 9} ${y + 4} ${x - 7.5} ${y - 5}ZM${x + 7.5} ${y - 5}Q${x + 4} ${y - 1} ${x} ${y + 8}Q${x + 9} ${y + 4} ${x + 7.5} ${y - 5}Z`, pink(0), 0.4);
    k.draw(g, `M${x - 1} ${y - 6}Q${x + 3} ${y - 2} ${x} ${y + 6}`, 0.7, pink(2));
    k.form(g, `M${x - 4} ${y - 5}Q${x} ${y - 11} ${x + 4} ${y - 5}L${x + 2} ${y - 6.5} ${x + 1} ${y - 1.5} ${x - 1} ${y - 6.5}Z`, green, 0.3);
  };

  return {
    icon: valentineIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 10 : 18), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        k.draw(g, "M0-14V1", 2.2, k.wash([150, 122, 112], 0.9));
        k.plate(g, -18, -41, 36, 27, 2, `rgb(${(paper as Rgb).join()})`, 0.7);
        k.draw(g, "M-17.5-40L-8-31M17.5-40L8-31M-17.5-15L-9-23M17.5-15L9-23", 0.6, light ? "#d9c3bb" : "#a89490");
        k.disc(g, 0, -13.5, 3.8, `rgb(${wax.join()})`, 0.5);
        k.form(g, "M0-11.5C-3-13.6-2.2-15.9 0-14.6C2.2-15.9 3-13.6 0-11.5Z", "rgba(255,255,255,.75)", 0);
      },
      face: { up: 28.5, size: 1, ink: "#7a2236" },
    },
    tale: { chapters: CYGNETS.length + 1, draw: nest },
    lamps: leftOut("Each is lit where it is drawn: the temple stands across the lake, and the candles sit in flowers that open one by one."),
    secret: { spot: { x: 1246, y: 44, w: 32, h: 32 }, draw: bud },
  };
};
