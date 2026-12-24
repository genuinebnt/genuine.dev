import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { neonIcon } from "./icon";
import { neonInks } from "./inks";

/** The tower's middle, the line it stands behind, its half width and how high a floor is. */
const TOWER = { x: 1222, y: 117, half: 10, floor: 5.4, floors: 9 };

/** Behind the rail a tower goes up, one floor a week. On a roof somebody's robot cat has run down. */
export const neonAlive = (look: Look): Alive => {
  const { light, tone, isLit } = look;
  const ink = neonInks(look);
  const k = kit(look, ink.line);
  const wall = tone(light ? 0.42 : 0.3, ink.wall);
  const edge = tone(light ? 0.56 : 0.5, ink.wall);
  /** A tube of gas: it shines by night, and is a coloured line by day. */
  const tube = (g: Pen, d: string, colour: Rgb, x: number, y: number, R: number, width = 1.1) => {
    if (isLit(x)) glow(g, x, y, R, colour, 0.5);
    k.draw(g, d, width, tone(light ? 0.95 : isLit(x) ? 1 : 0.4, colour));
  };

  const tower: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y, half, floor, floors } = TOWER;
    const done = Math.min(floors, chapter);
    const top = y - done * floor;
    const q = seeded(41);
    g.beginPath();
    g.rect(0, 0, 2000, y);
    g.clip();
    for (let i = 0; i < done; i++) {
      const at = y - (i + 1) * floor;
      const w = half - (i > 5 ? 2 : 0);
      k.plate(g, x - w, at, w * 2, floor, 0, wall, 0);
      k.draw(g, `M${x - w} ${at}H${x + w}M${x - w} ${at}V${at + floor}M${x + w} ${at}V${at + floor}`, 0.45, edge);
      for (let n = -2; n <= 2; n++) {
        const on = q();
        if (Math.abs(n * 4) + 2 > w) continue;
        const isOn = isLit(i * 5 + n);
        k.plate(g, x + n * 4 - 1.1, at + 1.6, 2.2, 2.4, 0, on < 0.55 && (light || isOn) ? (light ? (isOn ? "#ffc65c" : "rgba(255,250,240,.9)") : tone(0.75, on < 0.12 ? ink.cyan : on < 0.22 ? ink.pink : ink.lamp)) : tone(light ? 0.6 : 0.16, ink.wall), 0);
      }
    }
    if (done < floors) {
      // Bare steel, and the crane that brings the next floor.
      k.draw(g, `M${x - half} ${top}v-${floor}M${x - half / 2} ${top}v-${floor}M${x} ${top}v-${floor}M${x + half / 2} ${top}v-${floor}M${x + half} ${top}v-${floor}`, 0.5, edge);
      const [cx, cy] = [x + half + 4, top - 15];
      k.draw(g, `M${cx} ${y}V${cy}M${cx + 7} ${cy}H${cx - 23}M${cx} ${cy - 5}L${cx - 20} ${cy}M${cx} ${cy - 5}L${cx + 6} ${cy}M${cx} ${cy}V${cy - 5}M${cx - 17} ${cy}V${cy + 6}`, 0.8, tone(light ? 0.86 : 0.8, ink.amber));
      k.plate(g, cx - 20, cy + 6, 6, 1.6, 0, edge, 0);
      return k.lamp(g, cx, cy - 6, 0.9, ink.pink, 1, 8);
    }
    // Finished: a garden on the roof, then a ring of gas round it, then its spire.
    if (chapter > floors) for (const dx of [-5, -1, 3.4]) k.disc(g, x + dx, top - 1.4, 2.4, tone(light ? 0.6 : 0.5, [70, 160, 110]), 0);
    if (chapter > floors + 1) tube(g, `M${x - 9} ${top + 4}A9 2.6 0 0 0 ${x + 9} ${top + 4}`, ink.pink, x, top + 5, 18, 1.4);
    if (chapter > floors + 2) {
      k.draw(g, `M${x} ${top - 2}V${top - 15}`, 0.8, edge);
      tube(g, `M${x - 3} ${top - 8}h6M${x - 2} ${top - 11}h4`, ink.cyan, x, top - 9, 13);
      k.lamp(g, x, top - 15.6, 1, ink.pink, 1, 8);
    }
  };

  const cat: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1226, 141.4, 0.52, () => {
      const body = light ? "#f6f6fb" : tone(0.86, [198, 202, 232]);
      const dull = light ? "#d5d6e4" : tone(0.62, [150, 152, 190]);
      const eyes = (y: number, x: number) => {
        if (!light) glow(g, x, y, 11, ink.cyan, 0.5);
        for (const way of [-1, 1]) k.plate(g, x + way * 2.1 - 0.8, y - 1, 1.6, 2, 0.5, tone(1, ink.cyan), 0);
      };
      const head = (x: number, y: number, face: () => void) =>
        k.at(g, x, y, 1, () => {
          k.form(g, "M-5-2.6L-5.2-8L-1.6-5ZM5-2.6L5.2-8L1.6-5Z", found ? body : dull, 0.5);
          k.plate(g, -5.6, -5, 11.2, 8.6, 3, found ? body : dull, 0.6);
          k.plate(g, -4, -3.2, 8, 5, 2, light ? "#3b3a5c" : "rgb(26,26,48)", 0.3);
          face();
        });
      if (!found) {
        // Lying where it stopped, its key in its back and one lamp left on.
        k.form(g, "M-9 0C-10-6-5-8 0-7.4C6-7.4 9-5 9 0Z", dull, 0.6);
        k.draw(g, "M-8-1C-13-1-14-3-12.6-4.6", 1.3, dull);
        k.draw(g, "M-3-7.6V-10.4M-6-11.8h6M-6-13h6", 0.8, tone(0.9, ink.amber));
        return head(8, -3.4, () => k.draw(g, "M-2.8-.8h1.6M1.2-.8h1.6", 0.7, tone(0.8, ink.violet)));
      }
      k.form(g, "M-6 0C-7-8-4-12 0-12C4-12 6-8 5.6 0Z", body, 0.6);
      k.draw(g, found === 1 ? "M-5-1C-11-1-12-6-9.4-8" : "M-5-1C-12-1-12-9-8-13C-6.6-14.6-8.4-16.6-10-15.6", 1.5, body);
      k.disc(g, 0, -5, 1.6, tone(0.95, found === 1 ? ink.amber : ink.pink), 0.4);
      head(1, -14, () => {
        eyes(-0.8, 0);
        if (found === 2) k.draw(g, "M-1.4 .7Q0 2 1.4 .7", 0.6, tone(1, ink.cyan));
      });
      if (found === 2) tube(g, "M12-23C10.4-25.6 6.8-23.4 12-19.4C17.2-23.4 13.6-25.6 12-23Z", ink.pink, 12, -22, 12);
    });

  return {
    icon: neonIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 12 : 22), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        k.plate(g, -1.4, -16, 2.8, 17, 0.4, edge, 0.5);
        k.plate(g, -7, -1, 14, 2.4, 0.8, edge, 0.5);
        if (!light) glow(g, 0, -30, 36, ink.pink, 0.34);
        k.plate(g, -18, -44, 36, 29, 4, light ? "#33315a" : "rgb(22,20,42)", 0.8);
        tube(g, "M-12-41.4H12A3.4 3.4 0 0 1 15.4-38V-21A3.4 3.4 0 0 1 12-17.6H-12A3.4 3.4 0 0 1-15.4-21V-38A3.4 3.4 0 0 1-12-41.4Z", ink.pink, 0, -30, 8, 1.3);
      },
      face: { up: 29.5, size: 1.02, ink: light ? "#8ff0ff" : "#a6f6ff" },
    },
    tale: { chapters: TOWER.floors + 4, draw: tower },
    lamps: leftOut("Each is lit where it is drawn: the signs in their own colours, and the windows, which the wet street has to give back."),
    secret: { spot: { x: 1216, y: 124, w: 22, h: 20 }, draw: cat },
  };
};
