import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import { spaceIcon } from "./icon";
import { spaceInks } from "./inks";

/** Beyond the window a station is built, one part a week. On the desk, beside the big plant, something else has been planted. */
export const spaceAlive = (look: Look): Alive => {
  const { light, tone, isLit } = look;
  const ink = spaceInks(look);
  const k = kit(look, ink.line);
  const hull = light ? "#fdfeff" : k.wash(ink.hull, 0.9);
  const shade = k.wash(ink.hull, light ? 0.4 : 0.55);
  const LAMP: Rgb = ink.lamp;

  const station: Alive["tale"]["draw"] = (g, chapter) =>
    k.at(g, 944, 40, 0.68, () => {
      const windows = (x: number, y: number, count: number) => {
        const isOn = isLit(x);
        if (isOn && light) glow(g, x + 1.5, y, 7, EVENING_LAMP, 0.8);
        for (let i = 0; i < count; i++) k.disc(g, x + i * 3, y, 0.75, light ? (isOn ? "#ff9d1e" : k.wash(ink.blue, 0.9)) : isOn ? `rgb(${LAMP})` : tone(0.24, ink.hull), 0);
      };
      const wing = (x: number, y: number, way: 1 | -1) => {
        k.draw(g, `M${x} ${y}h${way * 4}`, 0.8);
        const from = way > 0 ? x + 4 : x - 16;
        k.plate(g, from, y - 4.6, 12, 9.2, 0.5, k.wash(ink.blue, light ? 0.72 : 0.66), 0.5);
        k.draw(g, `M${from + 4} ${y - 4.6}v9.2M${from + 8} ${y - 4.6}v9.2M${from} ${y}h12`, 0.35, light ? "#fff" : k.line);
      };
      // Four wings on a long truss.
      if (chapter > 1) {
        k.draw(g, chapter > 5 ? "M-24-1.3H24M-24 1.3H24M-24-1.3l3 2.6 3-2.6 3 2.6 3-2.6M24-1.3l-3 2.6-3-2.6-3 2.6-3-2.6" : "M0-1.3H24M0 1.3H24M24-1.3l-3 2.6-3-2.6-3 2.6-3-2.6", 0.45);
        wing(16, -7, 1);
        k.draw(g, "M18-7V7", 0.7);
      }
      if (chapter > 2) wing(16, 7, 1);
      if (chapter > 5) {
        k.draw(g, "M-18-7V7", 0.7);
        wing(-16, -7, -1);
      }
      if (chapter > 6) wing(-16, 7, -1);
      if (chapter > 3) k.plate(g, -14, -3, 10, 6, 1.6, hull, 0.6);
      if (chapter > 4) k.plate(g, 4, -2.6, 9, 5.2, 1.4, hull, 0.6);
      if (chapter > 7) {
        // A garden under glass.
        k.form(g, "M-6-6C-6-14 6-14 6-6Z", k.wash(ink.ice, light ? 0.6 : 0.42), 0.6);
        k.disc(g, -2, -8, 2, k.wash(ink.leaf, 0.9), 0.3);
        k.disc(g, 2, -8.6, 2.4, k.wash(ink.mint, 0.9), 0.3);
      }
      if (chapter > 8) {
        k.draw(g, "M-9-3V-7", 0.6);
        k.form(g, "M-13-8C-12-5-7-5-6-8Z", hull, 0.5);
        k.draw(g, "M-9.5-8L-10-11", 0.4);
      }
      // The first module, with its way in below.
      k.plate(g, -4.6, -6, 9.2, 12, 2.6, hull, 0.7);
      k.plate(g, -4.6, 2, 9.2, 2, 0, shade, 0);
      k.plate(g, -2, 6, 4, 2, 0.5, shade, 0.5);
      if (chapter > 0) windows(-2, -2, 2);
      if (chapter > 3) windows(-12, 0, 2);
      if (chapter > 4) windows(7, 0, 2);
      if (chapter > 9) {
        // A shuttle has come alongside.
        k.form(g, "M-2 8.4H2L3.4 13L5 17H-5L-3.4 13Z", hull, 0.6);
        k.form(g, "M-1.2 9.6H1.2L1.6 11.4H-1.6Z", k.wash(ink.blue, 0.8), 0);
      }
      if (chapter > 10) for (const [x, y, c] of [[-29, -7, ink.coral], [29, -7, ink.mint], [-29, 7, ink.coral], [29, 7, ink.mint]] as const) k.lamp(g, x + (x > 0 ? 3.6 : -3.6), y, 1, c, 1, 8);
    });

  const pot: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1374, 159.5, 1, () => {
      const leaf = (x: number, y: number, dx: number, dy: number) => k.form(g, `M${x} ${y}q${dx * 0.2} ${dy} ${dx} ${dy}q0 ${-dy * 0.6} ${-dx} ${-dy}Z`, k.wash(ink.leaf, 0.95), 0.4);
      if (!found) leaf(0, -8, 3.4, -3);
      else {
        const h = found === 1 ? 17 : 21;
        k.draw(g, `M0-8Q-1.4-${h * 0.7} 0-${h}`, 1, k.wash(ink.leaf, 1));
        leaf(-0.4, -10, -5.4, -3.4);
        leaf(-0.4, -12, 5.4, -3.6);
        if (found === 1) k.form(g, `M-2-${h - 1}Q-2.4-${h + 4} 0-${h + 5}Q2.4-${h + 4} 2-${h - 1}Z`, k.wash(ink.violet, 0.9), 0.5);
        else {
          for (let i = 0; i < 7; i++) k.at(g, 0, -h - 2, 1, () => k.form(g, "M0 0C-2.6-2-1.6-6 0-6.6C1.6-6 2.6-2 0 0Z", k.wash(ink.violet, 0.86), 0.4), (i / 7) * Math.PI * 2);
          k.lamp(g, 0, -h - 2, 1.9, ink.amber, 1, 8);
        }
      }
      // An empty ration tin does for a pot.
      k.plate(g, -5, -8, 10, 8.4, 1, light ? "#e9eef6" : k.wash(ink.ice, 0.8), 0.6);
      k.plate(g, -5, -5.6, 10, 3, 0, k.wash(ink.teal, 0.8), 0.3);
    });

  return {
    icon: spaceIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 12 : 22), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        // A beacon left where something needs watching.
        k.form(g, "M-9 1L-3-8H3L9 1ZM-3-8L-1.6-14H1.6L3-8Z", shade, 0.6);
        k.plate(g, -18, -44, 36, 30, 5, light ? "#2c3650" : "rgb(24,32,52)", 0.9);
        k.plate(g, -15.4, -41.4, 30.8, 24.8, 3, light ? "#3a486a" : "rgb(34,46,74)", 0.4);
        k.lamp(g, -13, -47, 1.7, ink.amber, 1, 12);
        k.lamp(g, 13, -47, 1.7, ink.coral, 1, 12);
        k.draw(g, "M-13-45.4V-44M13-45.4V-44", 0.9);
      },
      face: { up: 29, size: 1.1, ink: light ? "#ffd69a" : "#ffdca4" },
    },
    tale: { chapters: 12, draw: station },
    lamps: leftOut("There is no evening in space, only a change of watch: the instruments on the desk and the station's windows are lit where they are drawn."),
    secret: { spot: { x: 1358, y: 134, w: 32, h: 28 }, draw: pot },
  };
};
