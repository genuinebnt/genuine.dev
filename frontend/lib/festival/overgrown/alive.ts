import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { seeded, type Look } from "../look";
import { overgrownIcon } from "./icon";
import { overgrownPlants } from "./plants";

/** By the pavement stands a car nobody came back for, and a tree grows out through its roof. In a crack in the street something has come up. */
export const overgrownAlive = (look: Look): Alive => {
  const { light, isLit } = look;
  const { ink, pens: k, c, close, white, dark, lit, tuft, flower, ivy, tree, seedling, bird } = overgrownPlants(look);

  const car: Alive["tale"]["draw"] = (g, chapter) =>
    k.at(g, 960, 177, 1.22, () => {
      const paint = c(ink.coral, 0.62, 0.52);
      const shade = c(ink.stone, 0.7);
      k.disc(g, 0, 1, 31, light ? "rgba(60,80,60,.16)" : "rgba(0,0,0,.3)", 0, 3.4);
      if (chapter > 1) {
        // It stands behind the car's near side, so its trunk comes out of the open roof.
        const h = [0, 0, 9, 14, 18, 23, 28, 32, 36, 40, 42, 44][Math.min(11, chapter)];
        if (chapter < 4) seedling(g, -1, -15, h);
        else tree(g, -1, -9, h, 12, { k: 0.86, size: 1.8 + h * 0.034, many: 7 });
      }
      // A small car from long ago: round roof, round lamps, flat tyres.
      k.form(g, "M-26-2C-29-9-25-12-18-13C-15-21-10-22.6-6-22.8L-5-20L5-20.4L6-22.6C11-22 14-19 17-12.6C25-12 29-8 27-2Z", paint, 0.7);
      k.form(g, "M-15-13.4C-13-19-10-20.4-7-20.6L-3-19V-13.4ZM0-13.4V-19.2L6-20.4C9-20 11-18 13-13.4Z", chapter > 2 ? c(ink.deep, 0.6) : c(ink.sage, 0.5), 0.5);
      k.draw(g, "M-1.4-19V-4M-24-7H25", 0.45);
      k.disc(g, 24.4, -8.4, 2, white, 0.5);
      k.form(g, "M27-5H30V-2.6H25Z", shade, 0.5);
      k.form(g, "M-28-5H-24V-2.6H-28Z", shade, 0.5);
      for (const x of [-15, 15]) {
        k.form(g, `M${x - 7} 0A7 6.4 0 0 1 ${x + 7} 0Z`, dark, 0.4);
        k.disc(g, x, -2.2, 2.6, shade, 0.5);
      }
      const q = seeded(9);
      for (let i = 0; i < 3 + chapter; i++) tuft(g, -29 + ((i * 17) % 58), 1.6, 4 + q() * 2.4, 4, q, 0.8);
      if (chapter > 3) ivy(g, -27, 0, 14, 12 + chapter * 0.6, 3 + Math.floor(chapter / 3), 1.7, 21, { k: 0.85 });
      if (chapter > 5) ivy(g, 12, 0, 13, 10 + chapter * 0.5, 3 + Math.floor(chapter / 4), 1.7, 5, { k: 0.85 });
      if (chapter > 6) for (const [x, h, kind] of [[-22, 9, "daisy"], [-6, 8, "poppy"], [6, 9, "daisy"], [21, 8, "buttercup"]] as const) flower(g, x, 2, h, kind, q, 0.95);
      if (chapter > 8) {
        // A nest on the roof, by the trunk.
        k.form(g, "M7-22.4C7-18.8 17-18.6 17-21.4Q12-20 7-22.4Z", close(ink.wood, 0.9), 0.5);
        bird(g, 12, -21, 0.72);
      }
      // By night somebody small has put a light in it.
      if (chapter > 9) {
        k.disc(g, 6, -16, 1.8, light || !isLit(958) ? close(ink.sun, 0.9) : `rgb(${ink.lamp})`, 0.4);
        lit(g, 6, -15, 22, 0.8, 1, 958);
      }
    });

  const sprout: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1130, 172, 1, () => {
      k.draw(g, "M-15 1L-8-1.6L-3 .6L4-1.2L9 1.4L16-.6", 1.2, c(ink.soil, 0.9));
      k.disc(g, 0, 0, 4, close(ink.soil, 0.9), 0.4, 1.5);
      if (!found) return seedling(g, 0, 0, 5.6, 1);
      // It has been watered.
      k.disc(g, 1, 1.4, 10, light ? "rgba(70,90,100,.2)" : "rgba(130,170,200,.16)", 0, 2.8);
      if (found === 1) {
        seedling(g, 0, 0, 12, 1);
        k.draw(g, "M0-6V-13", 1, close(ink.leaf, 1));
        k.form(g, "M-2-12.6Q-2.4-17 0-18Q2.4-17 2-12.6Z", close(ink.fresh, 1), 0.5);
        for (const [x, y] of [[-5, -10], [5, -13]]) k.form(g, `M${x} ${y}q-1.4 2.4 0 2.8q1.4-.4 0-2.8Z`, close(ink.water, 1), 0.3);
        return;
      }
      k.draw(g, "M0 0Q-1.4-10 0-19", 1.3, close(ink.leaf, 1));
      k.form(g, "M-.4-6Q-7-6-9-11Q-3-11.4-.4-6ZM-.6-10Q6-10 8-15Q2-15.4-.6-10Z", close(ink.fresh, 1), 0.45);
      for (let i = 0; i < 8; i++) k.at(g, 0, -21, 1, () => k.form(g, "M0-1.6C-2.4-3-2-7 0-7.8C2-7 2.4-3 0-1.6Z", close(ink.red, 1), 0.4), (i / 8) * Math.PI * 2);
      k.disc(g, 0, -21, 2.4, close(ink.sun, 1), 0.45);
      lit(g, 0, -20, 20, 0.5);
      // Somebody has put a ring of stones round it, so that nobody treads on it.
      for (const [x, y] of [[-10, 1], [-6, 3], [0, 4], [6, 3], [10, 1]]) k.disc(g, x, y, 2.4, close(ink.stone, 0.9), 0.45, 1.7);
    });

  return {
    icon: overgrownIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 237, y: h - 22, size: 0.9 } : { x: w - 452, y: h - 42, size: 1.35 }),
      board: (g) => {
        // A road sign that plants have started on.
        k.plate(g, -1.6, -20, 3.2, 21, 0.4, c(ink.steel, 0.9), 0.6);
        k.form(g, "M0-54Q1.4-54 2.4-53L20.6-34.8Q22.4-33 20.6-31.2L2.4-13Q0-11-2.4-13L-20.6-31.2Q-22.4-33-20.6-34.8L-2.4-53Q-1.4-54 0-54Z", light ? "#f3cf62" : "rgb(214,178,84)", 0.9);
        k.form(g, "M0-50.6L17.6-33L0-15.4L-17.6-33Z", light ? "#f3cf62" : "rgb(214,178,84)", 0.5);
        ivy(g, -7, 1, 14, 24, 4, 2, 7, { k: 0.95 });
        const q = seeded(3);
        for (const x of [-7, -3, 5, 8]) tuft(g, x, 1.4, 6, 4, q, 0.95);
      },
      face: { up: 33, size: 0.98, ink: "#3f3a24" },
    },
    tale: { chapters: 12, draw: car },
    lamps: leftOut("The greenhouse, the robot, the car and the few windows with a lamp in them light up where they are drawn."),
    secret: { spot: { x: 1112, y: 146, w: 36, h: 28 }, draw: sprout },
  };
};
