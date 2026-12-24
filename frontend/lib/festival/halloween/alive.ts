import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look, type Pen, type Rgb } from "../look";
import { halloweenIcon } from "./icon";
import { halloweenInks } from "./inks";

/** The washing line goes from the cottage's wall to a post. */
const LINE = { from: 984, to: 1072, y: 143, sag: 5 };
const DAYS = 8;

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
    k.draw(g, `M${to} ${y - 3}V${y + 30}M${to - 5} ${y}H${to + 5}`, 1.5, k.wash([104, 88, 92], 0.8));
    g.beginPath();
    for (let i = 0; i <= 16; i++) g.lineTo(at(i / 16).x, at(i / 16).y);
    g.lineWidth = 0.7;
    g.strokeStyle = k.line;
    g.stroke();
    const awake = chapter === DAYS - 1;
    for (let i = 0; i <= chapter; i++) {
      const { x, y: top } = at((i + 0.7) / (DAYS + 0.4));
      const s = i % 3 === 1 ? 0.8 : 1;
      if (awake && !light) glow(g, x, top + 6, 10, [220, 226, 255], 0.3);
      k.at(g, x, top - (awake ? 2 : 0), s, () => {
        k.form(g, "M-4.2 0Q-4.5-4.2 0-4.4T4.2 0L4.8 12L2.4 10.2L0 12.4L-2.4 10.2L-4.8 12Z", sheet, 0.5);
        if (!awake) for (const way of [-1, 1]) k.draw(g, `M${way * 3}-4.8v2.6`, 1.3, k.wash([190, 140, 90], 0.9));
        for (const way of [-1, 1]) awake ? k.disc(g, way * 1.6, 1, 0.9, dark, 0, 1.3) : k.draw(g, `M${way * 1.6 - 0.8} 1.5h1.6`, 0.7, dark);
        if (awake) k.disc(g, 0, 4.2, 1.1, dark, 0, i % 2 ? 1.5 : 0.7);
      });
    }
  };

  const eyes = (g: Pen, x: number, y: number) => {
    if (!light) glow(g, x, y, 7, lamp as Rgb, 0.5);
    for (const way of [-1, 1]) {
      k.disc(g, x + way * 1.9, y, 1.25, light ? "#e8a43c" : "#ffd98a", 0, 1.4);
      k.disc(g, x + way * 1.9, y, 0.4, "#17141f", 0, 1.2);
    }
  };
  const cat: Alive["secret"]["draw"] = (g, found) => {
    // On the roof's ridge.
    const [x, y] = [959, 137];
    const coat = light ? "#474059" : "#2c2738";
    const head = (up: number) => {
      k.form(g, `M${x - 4.8} ${y - up}L${x - 5}  ${y - up - 7}L${x - 1.5} ${y - up - 4.2}H${x + 1.5}L${x + 5} ${y - up - 7}L${x + 4.8} ${y - up}Q${x + 3} ${y - up + 3} ${x} ${y - up + 3}T${x - 4.8} ${y - up}Z`, coat, 0.5);
      eyes(g, x, y - up - 0.5);
    };
    if (!found) return eyes(g, x, y - 1.5);
    if (found === 2) {
      k.draw(g, `M${x + 5} ${y - 1}Q${x + 14} ${y - 2} ${x + 11} ${y - 9}Q${x + 9} ${y - 14} ${x + 13} ${y - 16}`, 2.2, coat);
      k.form(g, `M${x - 5} ${y + 0.5}Q${x - 5} ${y - 9} ${x} ${y - 11}Q${x + 7} ${y - 8} ${x + 7} ${y + 0.5}Z`, coat, 0.5);
    }
    head(found === 2 ? 13 : 3);
  };

  return {
    icon: halloweenIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 10 : 18), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        k.at(g, 0, 0, 1, () => {
          k.form(g, "M-1.8-14L2-14L2.4 1L-2.2 1Z", k.wash([96, 78, 80], 0.9), 0.5);
          k.form(g, "M-18-40L-12-41L-9-39L4-41L18-40L16.5-34L18-28L17-15L8-13.5L5-15L-10-13.5L-17-14.5L-16-22L-18-30Z", k.wash([140, 112, 98], 0.9), 0.7);
          k.draw(g, "M-16-31L-6-31.5M7-31L16-31.5M-16-22L-8-22.5M9-21.5L17-22", 0.6);
        }, -0.05);
        k.draw(g, "M17-41Q22-39 22-34V-29M22-29l-2.5 2M22-29l2.5 2M22-29v3", 0.6);
        k.disc(g, 22, -28.5, 1.7, dark, 0);
      },
      face: { up: 27, size: 1, ink: light ? "#2d2230" : "#f4e4d0" },
    },
    tale: { chapters: DAYS, draw: ghosts },
    lamps: leftOut("Each is lit where it is drawn: they are inside carved pumpkins and behind the cottage’s glass."),
    secret: { spot: { x: 942, y: 117, w: 34, h: 26 }, draw: cat },
  };
};
