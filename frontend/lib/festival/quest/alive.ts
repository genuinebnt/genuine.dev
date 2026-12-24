import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import type { Look, Pen } from "../look";
import { questIcon } from "./icon";
import { questInks } from "./inks";

/** Out at sea, below the ship. */
const ISLE = { x: 908, y: 176 };
const COAST = "M-26 3C-29-3-22-8-15-8C-11-13-3-12 1-10C8-14 19-11 22-6C30-5 29 3 22 5C15 11 6 7 0 9C-8 12-22 10-26 3Z";

/** Off the coast an island is put on the map, one voyage at a time. In the grass by the road a cross marks a spot nobody has dug at. */
export const questAlive = (look: Look): Alive => {
  const { light, tone } = look;
  const ink = questInks(look);
  const k = kit(look, ink.line);
  const pencil = tone(light ? 0.42 : 0.5, ink.line);
  const wood = k.wash(ink.wood, 0.94);
  const gold = k.wash(ink.gold, 0.98);

  const palm = (g: Pen, x: number, y: number, h: number, lean: number) => {
    k.draw(g, `M${x} ${y}Q${x} ${y - h * 0.6} ${x + lean} ${y - h}`, 1.1, k.wash(ink.wood, 1));
    for (const [dx, dy] of [[-5, 1.6], [-3.8, -2.4], [0.4, -3.4], [4, -2], [5, 1.8]]) k.form(g, `M${x + lean} ${y - h}q${dx * 0.5} ${dy - 2.6} ${dx} ${dy}q${-dx * 0.4} -1.2 ${-dx} ${-dy}Z`, k.wash(ink.pine, 0.9), 0.3);
  };
  const isle: Alive["tale"]["draw"] = (g, chapter) =>
    k.at(g, ISLE.x, ISLE.y, 1, () => {
      if (chapter < 2) {
        // Only a rumour yet.
        g.setLineDash([2.4, 2.6]);
        k.draw(g, chapter ? COAST : "M-14 0A14 7 0 1 1 14 0A14 7 0 1 1-14 0Z", 0.8, pencil);
        g.setLineDash([]);
        return k.label(g, "?", 0, 0, 9, pencil, "italic 600 {} Georgia, serif");
      }
      k.draw(g, "M-31 5C-35-4-26-12-17-12M27-9C35-6 34 5 26 9M-20 14C-10 16-4 13 4 13", 0.5, pencil);
      k.form(g, COAST, light ? "#f6e8c6" : k.wash(ink.paper, 1), 0.9);
      if (chapter < 3) return;
      k.form(g, "M-20-3C-15-10-9-9-6-4C-2-8 4-7 6-2C0 1-14 2-20-3Z", k.wash(ink.leaf, 0.55), 0);
      k.form(g, "M-19-3L-12-17L-9-13L-7-15.5L0-3Z", k.wash(ink.rock, 0.9), 0.7);
      k.form(g, "M-12-17L-14-13L-11.6-13.6L-10.4-12L-9-13Z", light ? "#fff" : "rgb(210,206,200)", 0.35);
      if (chapter > 3) palm(g, 9, 2, 13, 3);
      if (chapter > 4) {
        palm(g, 15, 0, 10, 3.4);
        palm(g, 4, 1, 9, -2.6);
      }
      if (chapter > 5) {
        k.form(g, "M-19 5L-19 1L-12 1L-12 5Z", light ? "#fbf1dc" : k.wash(ink.stone, 1), 0.5);
        k.form(g, "M-21 1.4L-15.5-3.4L-10 1.4Z", k.wash(ink.gold, 0.8), 0.5);
        k.form(g, "M-16.6 5L-16.6 2.6L-14.4 2.6L-14.4 5Z", k.wash(ink.wood, 1), 0);
      }
      if (chapter > 6) {
        k.draw(g, "M-10-14L-10-23", 0.7);
        k.form(g, "M-10-23L-2.6-21L-10-19Z", k.wash(ink.trail, 0.95), 0.4);
      }
      if (chapter > 7) k.form(g, "M-6 11C-6 14 4 14 5 11Z", wood, 0.5);
      if (chapter > 8) {
        g.setLineDash([2, 1.7]);
        k.draw(g, "M-1 9C1 6-5 5-3 3C0 0 8 7 14 4", 1, k.wash(ink.trail, 1));
        g.setLineDash([]);
      }
      if (chapter === 10) k.draw(g, "M15.5 1.5L20.5 5M20.5 1.5L15.5 5", 1.5, k.wash(ink.trail, 1));
      if (chapter > 10) {
        k.plate(g, 14, 0.4, 8, 4.6, 0.6, wood, 0.5);
        k.form(g, "M14 .4C14-3.6 22-3.6 22 .4Z", gold, 0.5);
      }
      // And something large that lives far out.
      if (chapter > 11)
        k.at(g, -78, -78, 1.1, () => {
          k.form(g, "M28 13C28 8 34 8 34 13ZM36 13C36 6.4 43 6.4 43 13Z", k.wash(ink.scale, 0.9), 0.5);
          k.form(g, "M45 13C45 4 45 0 50-1C55-1.6 57 1.4 53 2.6C49 3 50 8 49.6 13Z", k.wash(ink.scale, 0.9), 0.5);
          k.disc(g, 50.6, 0.8, 0.6, k.line, 0);
          k.draw(g, "M24 14.6q3-1.6 6 0t6 0 6 0 6 0 6 0", 0.6, pencil);
        });
    });

  const cross: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1100, 173, 0.8, () => {
      if (!found) return k.draw(g, "M-4-2.6L4 2.6M4-2.6L-4 2.6", 1.7, k.wash(ink.trail, light ? 0.62 : 0.7));
      k.disc(g, 1, 1, 12, k.wash([96, 70, 50], light ? 0.78 : 0.7), 0.7, 4);
      k.form(g, "M10 3C11-3 15-5 18-3.6C22-5 25-1 26 3.6Q18 6 10 3Z", k.wash(ink.wood, 0.7), 0.6);
      if (found === 1) {
        k.draw(g, "M17-4L23-19", 1.5, wood);
        k.draw(g, "M20.6-20L25.4-18.2", 1.6, wood);
        return k.form(g, "M14.4-4.6L19.6-2.6L16.6 2.6Q13.6 1 14.4-4.6Z", k.wash(ink.slate, 0.9), 0.5);
      }
      k.plate(g, -8, -7, 17, 8, 0.8, wood, 0.7);
      k.form(g, "M-8.6-8C-9.6-15.5-7.6-17-5.4-17L6.6-17C8.8-17 10.6-15.4 9.6-8Z", k.wash([112, 78, 50], 0.95), 0.7);
      k.form(g, "M-7-7.6Q-5-11-2.4-10Q0-12.6 2.6-10.4Q6-11 8-7.6Z", gold, 0.5);
      k.disc(g, -3, -9.4, 1.2, light ? "#fff3c4" : "#fff0c0", 0.3);
      k.disc(g, 4, -9, 1.2, k.wash(ink.trail, 1), 0.3);
      k.plate(g, -1, -7, 3, 3.4, 0.5, gold, 0.4);
    });

  return {
    icon: questIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 12 : 22), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        k.plate(g, -1.8, -46, 3.6, 47, 0.6, wood, 0.6);
        // A page of the map, nailed to a post, its corners curling.
        k.form(g, "M-17-43C-10-44.4 10-41.6 17-43C16-35 18-24 16.4-14.6C12-13 8-15-2-13.8C-8-13-14-14.8-17-13.6C-18-22-15.6-32-17-43Z", light ? "#fbefd2" : "rgb(196,176,138)", 0.8);
        k.form(g, "M16.4-14.6C12-14.4 11.4-16 11.6-19.6C13-17.6 15-17.8 16.8-19Z", light ? "#e2cfa4" : "rgb(150,130,96)", 0.5);
        k.disc(g, 0, -41, 1.3, k.wash(ink.trail, 1), 0.4);
      },
      face: { up: 27, size: 1.1, ink: "#4c3423" },
    },
    tale: { chapters: 13, draw: isle },
    lamps: leftOut("The windows and the fires belong to the stops on the map, and only those the reader has reached are lit."),
    secret: { spot: { x: 1082, y: 146, w: 36, h: 28 }, draw: cross },
  };
};
