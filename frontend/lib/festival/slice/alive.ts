import type { Alive } from "../alive";
import { kit } from "../kit";
import type { Look, Pen } from "../look";
import { sliceIcon } from "./icon";
import { sliceThings } from "./things";

/** Where each sunflower stands along the line, and how high it gets: two groups, with the way to the platform between them. */
const ROW: readonly (readonly [x: number, full: number])[] = [[943, 16], [951, 24], [961, 18], [969, 28], [979, 21], [987, 14], [1064, 18], [1072, 26], [1082, 21], [1090, 14]];

/** Along the railway somebody has sown sunflowers, and they come up over the weeks. By the wall there is a box with a note on it. */
export const sliceAlive = (look: Look): Alive => {
  const { light } = look;
  const { ink, white, dark, sunflower, leafy } = sliceThings(look);
  const k = kit(look, ink.line);

  const row: Alive["tale"]["draw"] = (g, chapter) => {
    ROW.forEach(([x, full], i) => {
      // They do not all come up in the same week.
      const age = chapter - ((i * 3) % 4);
      if (age < 1) return k.form(g, `M${x - 2.6} 180Q${x} 177.6 ${x + 2.6} 180Z`, k.wash(ink.wood, 0.8), 0.35);
      const h = full * Math.min(1, age / 7);
      // They stand close: with leaves as large as those of one that stands alone they would be a hedge.
      if (age > 5) return sunflower(g, x, 180, h, (i % 3) - 1, h / 5);
      const top = 180 - h;
      k.draw(g, `M${x} 180V${top}`, 1.2, k.wash(ink.leaf, 0.9));
      const leaf = Math.min(4.6, h / 4);
      leafy(g, x, top + 1, leaf, 1);
      leafy(g, x, top + 1, leaf, -1);
      if (age > 2) leafy(g, x, top + h * 0.4, leaf, i % 2 ? 1 : -1);
      if (age > 3) k.disc(g, x, top - 1, 2.2, k.wash(ink.leaf, 1), 0.4);
      if (age > 4) k.form(g, `M${x - 2} ${top - 1.6}Q${x} ${top - 6} ${x + 2} ${top - 1.6}Z`, k.wash(ink.yellow, 0.95), 0.35);
    });
    if (chapter > 10) {
      // A straw hat somebody forgot among them.
      k.disc(g, 1003, 181, 7, k.wash(ink.yellow, 0.7), 0.5, 1.8);
      k.form(g, "M998.8 180.6C999 175.6 1007 175.6 1007.2 180.6Z", k.wash(ink.yellow, 0.7), 0.5);
      k.draw(g, "M999 179.4H1007", 1.1, k.wash(ink.red, 0.9));
    }
  };

  const box: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1116, 181, 1, () => {
      const card = k.wash([206, 164, 116], light ? 0.9 : 0.8);
      const fur = light ? "#fbf5ec" : k.wash([226, 220, 224], 0.9);
      const patch = k.wash(ink.ginger, 0.95);
      const face = (g: Pen, x: number, y: number, happy: boolean) =>
        k.at(g, x, y, 1, () => {
          k.form(g, "M-6-2L-5.4-8.4L-1.8-5.6ZM6-2L5.4-8.4L1.8-5.6Z", patch, 0.5);
          k.disc(g, 0, 0, 6.2, fur, 0.6, 5.4);
          k.form(g, "M.6-5.3C4-5.4 6-2.6 6-.4C3.4-.6 1-2.4 .6-5.3Z", patch, 0);
          if (happy) k.draw(g, "M-3.6 .2Q-2.4-1.4-1.2 .2M1.2 .2Q2.4-1.4 3.6 .2", 0.7);
          else for (const way of [-1, 1]) k.disc(g, way * 2.4, 0, 0.9, dark, 0);
          k.form(g, "M-.8 1.7H.8L0 2.6Z", k.wash(ink.pink, 1), 0);
          k.draw(g, "M-7.4 1L-4.6 1.6M-7.2 3L-4.6 2.6M7.4 1L4.6 1.6M7.2 3L4.6 2.6", 0.35);
        });
      k.form(g, "M-10-9L-14-13H-4L-2-9ZM10-9L14-13H4L2-9Z", card, 0.5);
      if (!found) {
        // Only its ears can be seen.
        k.form(g, "M-6-8L-5.4-16L-1.4-11.4Q0-12 1.4-11.4L5.4-16L6-8Z", fur, 0.6);
        k.form(g, "M-5-11.4L-4.8-14.4L-2.6-11.8ZM5-11.4L4.8-14.4L2.6-11.8Z", k.wash(ink.pink, 1), 0);
      } else face(g, found === 1 ? 0 : -1, found === 1 ? -13 : -14, found === 2);
      k.plate(g, -10, -9, 20, 10, 0.6, card, 0.6);
      if (found) for (const x of [-4.6, 2.6]) k.plate(g, x, -10.4, 3, 3, 1.4, fur, 0.45);
      k.plate(g, -5, -6.4, 10, 5, 0.4, white, 0.4);
      k.draw(g, "M-3.4-4.8H3.4M-3.4-3.2H1", 0.5);
      if (found === 2) {
        // Somebody has brought milk, and an umbrella against the rain.
        k.disc(g, 17, 0, 4.6, k.wash(ink.teal, 0.8), 0.5, 1.6);
        k.disc(g, 17, -0.6, 3.4, white, 0, 0.9);
        k.draw(g, "M12-2L4-30", 0.8);
        k.form(g, "M-15-19C-13-31 2-37 13-31C19-28 22-24 22-21Q18-25 13.4-22Q8-26 2.6-21.6Q-3-24-7.6-19.6Q-12-21-15-19Z", k.wash(ink.red, 0.86), 0.6);
        k.draw(g, "M4-34Q-5-29-7.6-19.6M4-34Q2-29 2.6-21.6M4-34Q12-30 13.4-22", 0.4);
      }
    });

  return {
    icon: sliceIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 204, y: h - 12, size: 0.9 } : { x: w - 496, y: h - 22, size: 1.35 }),
      board: (g) => {
        // The board of a road crew, over its striped rail.
        for (const x of [-15, 15]) k.draw(g, `M${x} -20L${x - 3} 1M${x} -20L${x + 3} 1`, 1.1);
        k.plate(g, -20, -14, 40, 6, 1, k.wash(ink.yellow, 0.96), 0.6);
        for (let x = -18; x < 17; x += 8) k.form(g, `M${x} -8.4L${x + 4} -13.6H${x + 7}L${x + 3} -8.4Z`, light ? "#3a3f4e" : "#20222e", 0);
        k.plate(g, -16, -47, 32, 30, 2, white, 0.7);
        k.plate(g, -16, -47, 32, 5, 2, k.wash(ink.red, 0.9), 0.5);
      },
      face: { up: 29, size: 1.02, ink: light ? "#39425a" : "#232637" },
    },
    tale: { chapters: 12, draw: row },
    secret: { spot: { x: 1099, y: 146, w: 34, h: 28 }, draw: box },
  };
};
