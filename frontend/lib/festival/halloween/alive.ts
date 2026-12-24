import type { Alive } from "../alive";
import { kit } from "../kit";
import { glow, type Look, type Pen, type Rgb } from "../look";
import { halloweenIcon } from "./icon";
import { halloweenInks } from "./inks";

/** The washing line goes from the cottage's wall to a post. */
const LINE = { from: 982, to: 1032, y: 150, sag: 2.4 };
/** From the 24th to the 31st. The line is empty on the first evening, and full before the last. */
const DAYS = 8;
const GHOSTS = 6;

/** Every evening one more little ghost hangs on the cottage's washing line, and on the 31st they wake up. On its roof something is watching. */
export const halloweenAlive = (look: Look): Alive => {
  const { light } = look;
  const { lamp } = halloweenInks(look);
  const k = kit(look, light ? [72, 66, 92] : [196, 192, 214]);
  const sheet = light ? "#ffffff" : "#dcdce8";
  const dark = light ? "#3b3550" : "#17141f";

  const ghosts: Alive["tale"]["draw"] = (g, chapter) => {
    const { from, to, y, sag } = LINE;
    const at = (u: number) => ({ x: from + (to - from) * u, y: y + sag * 4 * u * (1 - u) });
    k.draw(g, `M${to} ${y - 2}V${y + 37}M${to - 3} ${y}H${to + 3}`, 1.2, k.wash([104, 88, 92], 0.8));
    g.beginPath();
    for (let i = 0; i <= 16; i++) g.lineTo(at(i / 16).x, at(i / 16).y);
    g.lineWidth = 0.7;
    g.strokeStyle = k.line;
    g.stroke();
    const awake = chapter === DAYS - 1;
    for (let i = 0; i < Math.min(GHOSTS, chapter); i++) {
      const { x, y: top } = at((i + 0.7) / (GHOSTS + 0.3));
      const s = i % 3 === 1 ? 0.48 : 0.56;
      k.at(g, x, top - (awake ? 2 : 0), s, () => {
        k.form(g, "M-4.2 0Q-4.5-4.2 0-4.4T4.2 0L4.8 12L2.4 10.2L0 12.4L-2.4 10.2L-4.8 12Z", sheet, 0.5);
        if (!awake) for (const way of [-1, 1]) k.draw(g, `M${way * 3}-4.8v2.6`, 1.3, k.wash([190, 140, 90], 0.9));
        for (const way of [-1, 1]) awake ? k.disc(g, way * 1.6, 1, 0.9, dark, 0, 1.3) : k.draw(g, `M${way * 1.6 - 0.8} 1.5h1.6`, 0.7, dark);
        if (awake) k.disc(g, 0, 4.2, 1.1, dark, 0, i % 2 ? 1.5 : 0.7);
      });
    }
  };

  const coat = light ? "#474059" : "#2c2738";
  const head = (g: Pen, x: number, y: number, isAwake: boolean) =>
    k.at(g, x, y, 1, () => {
      k.form(g, "M-4.8 0L-5-7L-1.5-4.2H1.5L5-7L4.8 0Q3 3 0 3T-4.8 0Z", coat, 0.5);
      if (!isAwake) return k.draw(g, "M-3-.6q1.1 .9 2.2 0M.8-.6q1.1 .9 2.2 0", 0.6, k.wash([176, 168, 196], 0.9));
      if (!light) glow(g, 0, -0.5, 7, lamp as Rgb, 0.5);
      for (const way of [-1, 1]) {
        k.disc(g, way * 1.9, -0.5, 1.25, light ? "#e8a43c" : "#ffd98a", 0, 1.4);
        k.disc(g, way * 1.9, -0.5, 0.4, "#17141f", 0, 1.2);
      }
    });
  /** A cat on the roof's ridge: asleep, then with its head up, and from the next day on it sits. */
  const cat: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 957, 137.2, 0.62, () => {
      if (found === 2) {
        k.draw(g, "M5-1Q14-2 11-9Q9-14 13-16", 2.2, coat);
        k.form(g, "M-5 .5Q-5-9 0-11Q7-8 7 .5Z", coat, 0.5);
        return head(g, 0, -13, true);
      }
      k.form(g, "M-6 .6Q-7.5-5.6 0-6.4Q9-6.6 9 .6Z", coat, 0.5);
      k.draw(g, "M8.4-.8Q3 1.4-1.5 .2", 2, coat);
      head(g, -5.4, found ? -7.4 : -2.4, found > 0);
    });

  return {
    icon: halloweenIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 284, y: h - 12, size: 0.9 } : { x: w - 838, y: h - 18, size: 1.35 }),
      board: (g) => {
        k.at(g, 0, 0, 1, () => {
          k.form(g, "M-1.8-14L2-14L2.4 1L-2.2 1Z", k.wash([96, 78, 80], 0.9), 0.5);
          k.form(g, "M-18-40L-12-41L-9-39L4-41L18-40L16.5-34L18-28L17-15L8-13.5L5-15L-10-13.5L-17-14.5L-16-22L-18-30Z", k.wash([140, 112, 98], 0.9), 0.7);
          k.draw(g, "M-16-31L-6-31.5M7-31L16-31.5M-16-22L-8-22.5M9-21.5L17-22", 0.6);
        }, -0.05);
        k.draw(g, "M17-41Q22-39 22-34V-29M22-29l-2.5 2M22-29l2.5 2M22-29v3", 0.6);
        k.disc(g, 22, -28.5, 1.7, dark, 0);
      },
      face: { up: 27, size: 1, ink: "#f4e4d0" },
    },
    tale: { chapters: DAYS, draw: ghosts },
    secret: { spot: { x: 945, y: 121, w: 24, h: 18 }, draw: cat },
  };
};
