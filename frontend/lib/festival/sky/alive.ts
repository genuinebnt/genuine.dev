import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import type { Look } from "../look";
import { skyIcon } from "./icon";
import { skyThings } from "./things";

/** Between two parts of the city a small island grows from a rock with one sapling to somebody's home. By the lone hut on its cloud a kite has been left. */
export const skyAlive = (look: Look): Alive => {
  const { light, tone } = look;
  const { ink, white, room, shed, bush, tree } = skyThings(look);
  const k = kit(look, ink.line);
  const wood = k.wash([170, 128, 92], light ? 0.8 : 0.7);
  const lit = look.isLit(5) || !light ? room(5) : k.wash(ink.teal, 0.5);

  const island: Alive["tale"]["draw"] = (g, chapter) =>
    k.at(g, 1122, 148, 1, () => {
      const wide = 11 + Math.min(4, chapter) * 2.15;
      // It hangs in the air by itself, its rock pointing down.
      k.form(g, `M${-wide} 0L${-wide * 0.7} 6L${-wide * 0.42} 9L${-wide * 0.2} ${wide}L${wide * 0.1} ${wide * 1.2}L${wide * 0.34} 10L${wide * 0.72} 6L${wide} 0Z`, light ? tone(0.34, ink.shell) : tone(0.4, ink.shell), 0.6);
      k.draw(g, `M${-wide * 0.4} 1L${-wide * 0.24} 8M${wide * 0.3} 1L${wide * 0.18} 9`, 0.4);
      k.form(g, `M${-wide - 0.6} .8Q${-wide} -2.6 ${-wide * 0.5} -2.4H${wide * 0.5}Q${wide} -2.6 ${wide + 0.6} .8Q0 2.6 ${-wide - 0.6} .8Z`, k.wash(ink.leaf, 0.8), 0.5);
      if (chapter < 4) {
        // One sapling, on hardly more than a rock.
        k.draw(g, "M-4-2Q-4.4-5-4-9", 0.9, wood);
        k.form(g, "M-4-8.4Q-9-8.4-9.4-12Q-4.6-12.4-4-8.4ZM-4-6.4Q.4-6.4 1-9.8Q-3.4-10-4-6.4Z", k.wash(ink.leaf, 0.9), 0.45);
      }
      if (chapter > 6) {
        // The house stands behind what grows round it.
        k.plate(g, -7, -12, 12, 10, 0.4, white, 0.6);
        if (chapter > 7) k.form(g, "M-9-11.6L-1-19L7-11.6Z", k.wash(ink.coral, 0.86), 0.6);
        k.plate(g, -1.6, -8, 3.4, 6, 0.4, wood, 0.4);
        if (chapter > 7) shed(g, 5, -4.3, -7.5, 9, light ? 0.3 : 0);
        k.plate(g, -5.6, -9, 2.6, 3, 0.3, chapter > 7 ? lit : k.wash(ink.shell, 0.5), 0.4);
      }
      if (chapter === 5 || chapter === 6) {
        // Its frame first.
        k.draw(g, `M-7-2V-12M5-2V-12M-1-2V-12M-7-12H5${chapter > 5 ? "M-9-11.6L-1-19L7-11.6" : ""}`, 1, wood);
        k.plate(g, 8, -4, 5, 2, 0.2, wood, 0.4);
      }
      if (chapter > 1) bush(g, wide - 4, -2, 2.6);
      if (chapter > 2) bush(g, -wide + 4, -2, 2);
      if (chapter > 3) k.at(g, -13, -2, 0.22 + Math.min(4, chapter - 3) * 0.07, () => tree(g, 0, 0, 14));
      if (chapter > 8) k.draw(g, `M${wide - 1} -2V-8M${wide - 5} -2V-7M${wide - 5} -6Q${wide - 3} -4.6 ${wide - 1} -7`, 0.5);
      if (chapter > 8) for (const [i, c] of [ink.coral, ink.gold].entries()) k.plate(g, wide - 4.6 + i * 1.8, -5.9 - i * 0.3, 1.4, 2.4, 0, k.wash(c, 0.9), 0.25);
      if (chapter > 9) k.form(g, `M${wide - 6} 1C${wide - 6} 8 ${wide - 5} 14 ${wide - 5.4} 20L${wide - 2.6} 20C${wide - 3.4} 14 ${wide - 3} 8 ${wide - 3.2} 1Z`, light ? tone(0.26, ink.sky) : tone(0.5, [150, 190, 250]), 0);
      if (chapter > 10) {
        // Visitors have tied up their balloon.
        k.draw(g, "M-19 .4Q-26 3-33-4.4", 0.4);
        k.at(g, -45, 21, 1, () => {
          k.draw(g, "M9.4-31.4L10.6-28M14.6-31.4L13.4-28", 0.4);
          k.form(g, "M12-46C18.6-46 19.4-37 14.6-31.4H9.4C4.6-37 5.4-46 12-46Z", k.wash(ink.gold, 0.9), 0.6);
          k.form(g, "M12-46C14.6-44 14.6-36 13-31.4H11C9.4-36 9.4-44 12-46Z", k.wash(ink.coral, 0.9), 0.35);
          k.plate(g, 10.4, -28, 3.2, 2.6, 0.5, wood, 0.4);
        });
      }
    });

  const kite: Alive["secret"]["draw"] = (g, found) => {
    const [px, py] = [953, 139];
    // A cloud of its own, as firm as the one the hut stands on.
    for (const [dx, dy, r] of [[-14, 5, 5], [2, 5, 5], [-6, 5, 8]]) k.disc(g, px + dx, py + dy, r, light ? "#ffffff" : tone(0.34, ink.shell), 0, r * 0.62);
    if (!found) {
      // It lies against its post on the cloud.
      return k.at(g, px - 2, py, 0.64, () => {
        k.form(g, "M-6 0L-9-6L-3-12L1-3Z", k.wash(ink.coral, 0.9), 0.6);
        k.draw(g, "M-6 0L-3-12M-9-6L1-3M-6 0Q-10 1-13-1", 0.5);
      });
    }
    const [x, y, s] = found === 1 ? [940, 104, 0.6] : [932, 76, 0.75];
    k.draw(g, `M${px} ${py - 4}Q${px - 2} ${(y + py) / 2 + 12} ${x} ${y}`, 0.5);
    k.draw(g, `M${px} ${py}v-6`, 1, wood);
    k.at(g, x, y, s, () => {
      k.draw(g, "M-1 9Q-7 13-3 17Q2 21-4 26", 0.6, k.wash(ink.gold, 1));
      for (const [tx, ty] of [[-4.6, 13.4], [-1.6, 18.6], [-3.6, 25]]) k.form(g, `M${tx} ${ty}l-2.6-1.6v3.2ZM${tx} ${ty}l2.6-1.6v3.2Z`, k.wash(ink.teal, 0.9), 0.3);
      k.form(g, "M1-11L8-2L-1 9L-7-3Z", k.wash(ink.coral, 0.92), 0.6);
      k.form(g, "M1-11L8-2L.2-2.5ZM-1 9L-7-3L.2-2.5Z", k.wash(ink.gold, 0.92), 0.3);
      k.draw(g, "M1-11L-1 9M-7-3L8-2", 0.5);
    });
  };

  return {
    icon: skyIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 240, y: h - 34, size: 0.9 } : { x: w - 613, y: h - 58, size: 1.35 }),
      board: (g) => {
        // A drone holds it up, over a cloud.
        for (const [x, y, r] of [[-9, -3, 5], [0, -5, 7], [9, -3, 5]]) k.disc(g, x, y, r, light ? "#ffffff" : tone(0.4, ink.shell), 0, r * 0.62);
        k.draw(g, "M-14-44L-9-51H9L14-44", 0.8);
        k.plate(g, -9, -54, 18, 5, 2.4, white, 0.7);
        for (const way of [-1, 1]) {
          k.draw(g, `M${way * 9} -52H${way * 16}V-55`, 0.9);
          k.disc(g, way * 16, -55.6, 7, light ? tone(0.24, ink.teal) : tone(0.34, ink.teal), 0.4, 1.1);
        }
        k.plate(g, -18, -44, 36, 29, 4, white, 0.8);
        k.plate(g, -18, -18, 36, 3, 1.4, k.wash(ink.teal, 0.8), 0);
      },
      face: { up: 31, size: 1.05, ink: light ? "#2c4a68" : "#f2f6ff" },
    },
    tale: { chapters: 12, draw: island },
    lamps: leftOut("Every tower, garden and tram lights its own rooms where they are drawn, floor by floor."),
    secret: { spot: { x: 934, y: 120, w: 30, h: 26 }, draw: kite },
  };
};
