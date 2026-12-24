import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { type Look, type Pen } from "../look";
import { easterIcon } from "./icon";
import { easterInks } from "./inks";

/** The egg that hatches, its middle and its foot on the grass. */
const EGG = { x: 1106, y: 181 };

/** One egg in the grass is not painted, and over the days a chick comes out of it. Further along, a carrot is waiting for somebody. */
export const easterAlive = (look: Look): Alive => {
  const { light } = look;
  const { paints, grass } = easterInks(look);
  const k = kit(look, light ? [92, 78, 64] : [222, 214, 200]);
  const shell = light ? "#fdf6ea" : "#d8cfc0";
  const inShell = light ? "#efe0c8" : "#a99d8a";
  const yolk = k.wash([250, 206, 78], 0.95);
  const orange = k.wash([238, 140, 52], 0.95);
  const dark = light ? "#3a2e24" : "#1a1410";
  const green = k.wash(grass, 0.9);
  /** Grass before what stands in it. */
  const blades = (g: Pen, x: number, y: number, w: number) => {
    let d = "";
    for (let i = -w; i <= w; i += 3) d += `M${x + i} ${y + 1.5}q${(i % 2) * 0.8}-4 ${((i * 7) % 5) * 0.5}-${5 + ((i * 13) % 4)}`;
    k.draw(g, d, 0.9, green);
  };

  const chick = (g: Pen, x: number, y: number) => {
    k.disc(g, x, y - 6, 6.6, yolk, 0.5, 6);
    k.disc(g, x + 0.5, y - 14.5, 5, yolk, 0.5);
    k.form(g, `M${x - 6} ${y - 8}q-4.5 1-5-2.5q2.5.5 5-1Z`, yolk, 0.5);
    k.draw(g, `M${x - 3} ${y - 6}q2.5 3 5 0M${x} ${y - 19.5}q-1.5-2 .5-3.5M${x + 1.5} ${y - 19.3}q0-2 2-2.5`, 0.7);
    k.form(g, `M${x + 4.8} ${y - 15.5}l4 1.3-4 1.4Z`, orange, 0.4);
    k.disc(g, x + 2.5, y - 15.6, 0.85, dark, 0);
    k.draw(g, `M${x - 2} ${y - 0.5}v2M${x + 2} ${y - 0.5}v2`, 1, orange);
  };
  const cup = (g: Pen, x: number, y: number, s: number, turn: number) =>
    k.at(g, x, y, s, () => {
      k.disc(g, 0, -8, 8, inShell, 0.4, 2);
      k.form(g, "M-8-8L-5.5-6L-3-8.5L0-5.5L3-8.5L5.5-6L8-8Q8.5 0 0 0T-8-8Z", shell, 0.55);
    }, turn);
  const egg: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y } = EGG;
    k.disc(g, x + 1, y, 11, light ? "rgba(70,90,50,.2)" : "rgba(0,0,0,.3)", 0, 1.8);
    if (chapter < 2) {
      k.at(g, x, y, 1, () => {
        k.form(g, "M0-23C5.5-23 8.5-14 8.5-8.5S5 0 0 0S-8.5-3-8.5-8.5S-5.5-23 0-23Z", shell, 0.55);
        k.form(g, "M5.5-17.5C8-13 8.5-10 8.5-8.5C8.5-3 5 0 0 0C-3 0-5.5-1-7-3C3-2 6.5-8 5.5-17.5Z", inShell, 0);
        if (chapter) k.draw(g, "M-8-10L-5-12.5L-2.5-9.5L.5-13L3-10L5-12.5L8.3-10.5M.5-13L-.5-17L1.5-19.5", 0.9);
      }, chapter ? 0.1 : 0);
    } else if (chapter === 2) {
      k.at(g, x, y, 1, () => {
        k.disc(g, 0, -13, 5.6, yolk, 0.5, 5.4);
        for (const way of [-1, 1]) k.disc(g, way * 2.2, -13.5, 0.85, dark, 0);
        k.form(g, "M-1.5-12L0-9.8L1.5-12Q0-13-1.5-12Z", orange, 0.4);
        cup(g, 0, 0, 1.06, 0);
        k.form(g, "M-6.5-16L-4-14.5L-1.5-16.8L1-14.8L3.5-17L6.5-15.5Q6-23 0-23.5Q-6-22.5-6.5-16Z", shell, 0.55);
      });
    } else {
      cup(g, x - 12, y, 0.9, -0.5);
      cup(g, x + 14, y + 1, 0.8, 0.9);
      chick(g, x, y);
    }
    blades(g, x, y, 13);
  };

  const carrot = (g: Pen, x: number, y: number, turn: number, long = 15) =>
    k.at(g, x, y, 1, () => {
      k.draw(g, "M0-1Q-3-7-6-8M0-1Q-1-8-1.5-11M0-1Q2-7 5-9", 1.5, green);
      k.form(g, `M-3.6 0Q0-2.5 3.6 0Q3 ${long * 0.6} 0 ${long}Q-3 ${long * 0.6}-3.6 0Z`, orange, 0.5);
      k.draw(g, "M-3 3h3M1 5.5h2M-2.5 8h2.5", 0.5, k.wash([176, 92, 36], 0.8));
    }, turn);
  const visitor: Alive["secret"]["draw"] = (g, found) => {
    const [x, y] = [1018, 183];
    if (!found) {
      // Only its green shows.
      k.draw(g, `M${x} ${y}Q${x - 4} ${y - 8} ${x - 8} ${y - 10}M${x} ${y}Q${x - 1} ${y - 11} ${x - 2} ${y - 15}M${x} ${y}Q${x + 3} ${y - 9} ${x + 7} ${y - 12}M${x} ${y}Q${x + 2} ${y - 6} ${x + 8} ${y - 6}`, 1.6, green);
      k.form(g, `M${x - 3.5} ${y + 1}Q${x} ${y - 3} ${x + 3.5} ${y + 1}Z`, orange, 0.5);
      return blades(g, x, y, 9);
    }
    if (found === 1) {
      k.disc(g, x - 8, y, 5, k.wash([146, 106, 74], 0.8), 0.4, 1.8);
      return carrot(g, x + 1, y - 3, -1.3);
    }
    // A small rabbit has found it.
    const coat = k.wash([222, 206, 190], light ? 0.95 : 0.8);
    const pink = k.wash(paints.p, 0.8);
    k.disc(g, x - 10, y - 3.5, 2.8, light ? "#ffffff" : "#e2ded8", 0.4);
    for (const [dx, turn] of [[-1, -0.24], [3, 0.12]]) k.at(g, x + dx, y - 15, 1, () => {
      k.form(g, "M-1.8 0Q-3-8 0-11Q3-8 1.8 0Z", coat, 0.5);
      k.form(g, "M-.8-1Q-1.3-6 0-8.5Q1.3-6 .8-1Z", pink, 0);
    }, turn);
    k.form(g, `M${x - 9} ${y}Q${x - 11} ${y - 10} ${x - 2} ${y - 11}Q${x + 5} ${y - 10} ${x + 5} ${y}Z`, coat, 0.5);
    k.disc(g, x + 2, y - 12, 5, coat, 0.5, 4.6);
    k.disc(g, x + 3.6, y - 13, 0.8, dark, 0);
    k.disc(g, x + 6.7, y - 11.5, 0.7, pink, 0);
    k.at(g, x + 12, y - 8.5, 0.8, () => carrot(g, 0, 0, 1.85, 9));
    k.disc(g, x + 5, y - 5.5, 2, coat, 0.4, 1.5);
    blades(g, x - 2, y, 10);
  };

  return {
    icon: easterIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 10 : 18), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        k.form(g, "M-2-14L2-14L2.4 1L-2.4 1Z", k.wash([150, 116, 84], 0.9), 0.5);
        k.form(g, "M-17-20Q-17-42-2-42H2Q17-42 17-20Q17-13 0-13T-17-20Z", k.wash(paints.y, light ? 0.62 : 0.85), 0.7);
        k.draw(g, "M-15.5-32.5l3.5 2.5 3-3 3 3M15.5-32.5l-3.5 2.5-3-3-3 3", 1.2, k.wash(paints.p, 0.9));
        blades(g, 0, 0, 10);
      },
      face: { up: 26, size: 0.95, ink: "#5d4326" },
    },
    tale: { chapters: 4, draw: egg },
    lamps: leftOut("Each is lit where it is drawn: the mill has the only windows, and the other lights are fireflies."),
    secret: { spot: { x: 1000, y: 156, w: 38, h: 32 }, draw: visitor },
  };
};
