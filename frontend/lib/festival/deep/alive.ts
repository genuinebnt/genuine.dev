import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look, type Pen, type Rgb } from "../look";
import { deepIcon } from "./icon";
import { deepInks } from "./inks";

/** Round the foot of the great dome a reef grows, one coral a week. Half in the sand a shell is shut tight. */
export const deepAlive = (look: Look): Alive => {
  const { light, tone } = look;
  const ink = deepInks(look);
  const k = kit(look, ink.line);

  const branch = (g: Pen, x: number, y: number, s: number, colour: Rgb) =>
    k.at(g, x, y, s, () => {
      const d = "M0 0V-6M0-4Q-5-5-5-11M0-5Q4-6 4.6-12M-4.6-8Q-8-9-8-12M4-9Q7.4-10 7.6-14M0-6Q1-10-.6-15";
      k.draw(g, d, 2.5, k.line);
      k.draw(g, d, 1.7, k.wash(colour, 0.95));
    });
  const fan = (g: Pen, x: number, y: number, s: number, colour: Rgb) =>
    k.at(g, x, y, s, () => {
      k.form(g, "M0 0C-3-3-11-4-10-11C-9-16-4-18 0-17C5-18 10-15 10-10C10-4 3-3 0 0Z", k.wash(colour, 0.78), 0.55);
      k.draw(g, "M0 0V-16M0-2Q-5-6-6-14M0-2Q5-6 6-14M0-3Q-7-5-9-9M0-3Q7-5 9-9", 0.4);
    });
  const brain = (g: Pen, x: number, y: number, r: number, colour: Rgb) => {
    k.form(g, `M${x - r} ${y}A${r} ${r * 0.86} 0 0 1 ${x + r} ${y}Z`, k.wash(colour, 0.85), 0.55);
    k.draw(g, `M${x - r * 0.6} ${y - r * 0.2}q${r * 0.2} ${-r * 0.4} ${r * 0.5} ${-r * 0.1}t${r * 0.6} ${-r * 0.1}M${x - r * 0.3} ${y - r * 0.6}q${r * 0.3} ${-r * 0.2} ${r * 0.6} 0`, 0.4);
  };
  const anemone = (g: Pen, x: number, y: number, colour: Rgb) => {
    k.draw(g, `M${x - 3} ${y - 3}Q${x - 6} ${y - 6} ${x - 5} ${y - 9}M${x - 1.4} ${y - 3}Q${x - 3} ${y - 8} ${x - 1.6} ${y - 11}M${x + 1} ${y - 3}Q${x + 1} ${y - 8} ${x + 2} ${y - 11}M${x + 3} ${y - 3}Q${x + 6} ${y - 6} ${x + 5.4} ${y - 9}`, 1.4, k.wash(colour, 1));
    k.form(g, `M${x - 4} ${y}L${x - 3.4} ${y - 4}H${x + 3.4}L${x + 4} ${y}Z`, k.wash(ink.violet, 0.8), 0.5);
  };
  const fish = (g: Pen, x: number, y: number, s: number, colour: Rgb) =>
    k.at(g, x, y, s, () => {
      k.form(g, "M-5 0L-9-3L-8.4 0L-9 3ZM-6 0C-4-4 3-4 5 0C3 4-4 4-6 0Z", k.wash(colour, 1), 0.45);
      k.form(g, "M-1.6-2.9Q.4 0-1.6 2.9L-3 2.4Q-1.4 0-3-2.4Z", light ? "#fff" : "rgb(230,236,250)", 0);
      k.disc(g, 2.8, -0.8, 0.55, light ? "#2a3c50" : "#101828", 0);
    });

  const crab = (g: Pen, x: number, y: number) =>
    k.at(g, x, y, 1, () => {
      k.draw(g, "M-3-1L-6 .6M-3.4-2L-6.6-1.4M3-1L6 .6M3.4-2L6.6-1.4M-3-3L-5.4-5M3-3L5.4-5", 0.8, k.wash(ink.coral, 1));
      for (const way of [-1, 1]) k.form(g, `M${way * 5}-4.6Q${way * 3.6}-8 ${way * 6.4}-8.4L${way * 6}-6.6L${way * 7.8}-7.4Q${way * 7.6}-4.6 ${way * 5}-4.6Z`, k.wash(ink.coral, 1), 0.4);
      k.disc(g, 0, -2.4, 4.2, k.wash(ink.coral, 1), 0.5, 2.6);
      for (const way of [-1, 1]) k.disc(g, way * 1.5, -5.4, 0.7, light ? "#2a3c50" : "#101828", 0);
    });

  /** What comes to the reef, in the order it does. The back row is drawn first whatever its week. */
  const REEF: readonly (readonly [week: number, draw: (g: Pen) => void])[] = [
    [4, (g) => fan(g, 1187, 178, 1, ink.violet)],
    [1, (g) => branch(g, 1226, 177, 0.92, ink.pink)],
    [2, (g) => brain(g, 1196, 180, 7, ink.brass)],
    [3, (g) => anemone(g, 1213, 181, ink.glow)],
    [5, (g) => brain(g, 1236, 181, 5.4, ink.coral)],
    [6, (g) => fish(g, 1203, 163, 0.8, ink.coral)],
    [7, (g) => crab(g, 1224, 183)],
    [8, (g) => fish(g, 1222, 156, -0.7, ink.brass)],
    [9, (g) => fish(g, 1238, 162, -0.6, ink.pink)],
    [10, (g) => fish(g, 1206, 151, 0.6, ink.violet)],
  ];
  const reef: Alive["tale"]["draw"] = (g, chapter) => {
    k.form(g, "M1170 183L1173 178Q1186 174 1210 175T1249 179L1252 184Q1210 191 1170 183Z", k.wash(ink.rock, light ? 0.72 : 0.7), 0.5);
    k.form(g, "M1173 178Q1186 174 1210 175T1249 179Q1210 184 1173 178Z", k.wash(ink.rock, light ? 0.44 : 0.9), 0);
    if (!light && chapter > 5) glow(g, 1212, 172, 30, ink.glow, 0.08 * (chapter - 5));
    for (const [week, draw] of REEF) if (chapter >= week) draw(g);
    if (chapter > 10) {
      // At last a seahorse, by the pink coral.
      k.at(g, 1250, 168, 0.9, () => {
        k.draw(g, "M1-12Q6-8 3-3Q0 2 4 4Q7 5 6 1.6", 2.6, k.line);
        k.draw(g, "M1-12Q6-8 3-3Q0 2 4 4Q7 5 6 1.6", 1.8, k.wash(ink.brass, 1));
        k.form(g, "M4-15C1-17-1.4-14-1-12L-5-10.6L-4.6-9.4L0-9.6C3-9 5-12 4-15Z", k.wash(ink.brass, 1), 0.5);
        k.disc(g, 1, -12.8, 0.6, light ? "#2a3c50" : "#101828", 0);
        k.form(g, "M4.6-7L8-6L4-3.4Z", k.wash(ink.glow, 0.8), 0.35);
      });
    }
  };

  const shell: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1140, 172, 1, () => {
      const colour = k.wash(ink.pink, 0.72);
      const ribs = (up: number) => k.draw(g, `M0-1L-7-${up * 0.6}M0-1L-3-${up}M0-1L3-${up}M0-1L7-${up * 0.6}`, 0.4);
      k.disc(g, 0, 1, 14, light ? "rgba(90,110,130,.22)" : "rgba(0,0,0,.3)", 0, 2.6);
      const bowl = () => k.form(g, "M-11-3Q-8-1.6-5.4-3T0-3T5.6-3T11-3C10 2 5 3.4 0 3.4S-10 2-11-3Z", k.wash(ink.pink, 0.9), 0.6);
      if (!found) {
        k.form(g, "M-11-3C-11-9-5-12 0-12S11-9 11-3Q8-1.6 5.6-3T0-3T-5.4-3T-11-3Z", colour, 0.6);
        ribs(11);
        return bowl();
      }
      const open = found === 1 ? 0 : 5;
      k.form(g, `M-11-${5 + open * 0.4}C-13-${13 + open} -6-${17 + open} 0-${17 + open}S13-${13 + open} 11-${5 + open * 0.4}Z`, colour, 0.6);
      k.form(g, `M-9.4-${5.6 + open * 0.4}C-10-${11 + open} -5-${14 + open} 0-${14 + open}S10-${11 + open} 9.4-${5.6 + open * 0.4}Z`, light ? "#fff4f6" : k.wash([240, 210, 226], 0.8), 0);
      k.disc(g, 0, -4, 9.6, light ? "#ffe3ea" : k.wash([236, 180, 204], 0.8), 0.4, 2.4);
      if (found === 1) {
        // Two eyes look out first.
        for (const way of [-1, 1]) {
          k.disc(g, way * 2.6, -6.6, 1, "#223", 0, 1.4);
          k.disc(g, way * 2.6 + 0.3, -7.2, 0.35, "#fff", 0);
        }
      } else {
        if (!light) glow(g, 0, -8, 24, [255, 244, 226], 0.5);
        k.disc(g, 0, -8, 4.4, light ? "#fdfaf4" : "#fff8ec", 0.6);
        k.disc(g, -1.3, -9.4, 1.3, "#ffffff", 0);
        k.draw(g, "M1-4.6A4 4 0 0 0 3.6-7", 0.6, tone(0.5, ink.pink));
      }
      bowl();
    });

  return {
    icon: deepIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 255, y: h - 14, size: 0.9 } : { x: w - 525, y: h - 22, size: 1.35 }),
      board: (g) => {
        // A board from a wreck, on a chain between two floats.
        k.draw(g, "M-12-16L-6-1M12-16L6-1", 0.8);
        k.form(g, "M-10 1C-10-4-4-5 0-4C5-5 10-4 10 1Z", k.wash(ink.rock, 0.8), 0.6);
        for (const x of [-12, 12]) k.disc(g, x, -47, 3.6, k.wash(x < 0 ? ink.coral : ink.brass, 0.95), 0.6);
        k.plate(g, -18, -44, 36, 28, 2, light ? "#d9b98a" : "rgb(150,122,92)", 0.8);
        k.draw(g, "M-18-34.6H-14M14-34.6H18M-18-25.4H-14M14-25.4H18", 0.5);
        k.plate(g, -14, -41, 28, 22, 1.4, light ? "#fbf1dc" : "rgb(226,214,190)", 0.4);
        branch(g, -15, -14, 0.55, ink.pink);
      },
      face: { up: 30, size: 1.05, ink: "#26485f" },
    },
    tale: { chapters: 12, draw: reef },
    lamps: leftOut("The windows, the domes, the coral and the jellyfish each begin to shine where they are drawn."),
    secret: { spot: { x: 1122, y: 146, w: 36, h: 28 }, draw: shell },
  };
};
