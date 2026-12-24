import { DAY_MS } from "../../dates";
import type { Alive } from "../alive";
import { kit } from "../kit";
import { glow, type Look } from "../look";
import { EVENING_LAMP } from "../twilight";
import { HOTEL } from "./houses";
import { newYearIcon } from "./icon";
import { partyInks } from "./inks";

/** The year this festival brings: its days are the last ones of one year and the first of the next. */
const yearToCome = () => String(new Date(Date.now() + 40 * DAY_MS).getFullYear());
/** The scaffold on the hotel's roof that carries the figures. */
const SCAFFOLD = 9;
/** Where the figures stand: the middle of the first, and the foot of all of them. */
const ROOF = { x: 1208, y: HOTEL.top - SCAFFOLD, step: 13.5 };
/** The chapter that has the first figure, and the one that has them in their colours. */
const FIRST = 1;
const LIT = 5;

/** The year is put up on the hotel, one figure a day, each lit in plain lamplight from its first evening; when it begins they get their colours. In the harbour a bottle floats by. */
export const newYearAlive = (look: Look): Alive => {
  const { light } = look;
  const { gold, rose, blue, cream, lamp } = partyInks(look);
  const k = kit(look, light ? [58, 66, 92] : [186, 196, 222]);
  const iron = look.tone(light ? 0.46 : 0.42);

  const year: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y, step } = ROOF;
    const [from, to] = [x - 8, x + step * 3 + 8];
    let scaffold = `M${from} ${y}H${to}M${from} ${y + 5}H${to}`;
    for (let at = from; at <= to + 0.1; at += (to - from) / 6) scaffold += `M${at} ${y}V${y + SCAFFOLD}`;
    k.draw(g, scaffold, 0.9, iron);
    const hasBegun = chapter >= LIT;
    const burns = look.isLit(x);
    for (const [i, figure] of [...yearToCome()].entries()) {
      if (chapter < FIRST + i) break;
      const at = x + i * step;
      const colour = [gold, rose, gold, blue][i];
      if (burns) glow(g, at, y - 8, light ? 15 : 20, light ? EVENING_LAMP : hasBegun ? colour : lamp, light ? 0.5 : hasBegun ? 0.55 : 0.32);
      g.font = "800 20px ui-sans-serif, system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.lineWidth = 2.4;
      g.strokeStyle = hasBegun ? `rgb(${light ? colour.map((v) => Math.round(v * 0.72)) : colour})` : burns && !light ? `rgb(${lamp})` : iron;
      g.strokeText(figure, at, y - 0.6);
      g.fillStyle = burns || hasBegun ? "#fff8e2" : light ? "#f3f4f8" : look.tone(0.6, cream);
      g.fillText(figure, at, y - 0.6);
    }
    // The day after has a star over it, and the last one flags from the star down to both ends.
    if (chapter > LIT + 1) {
      const [top, middle] = [y - 27, x + step * 1.5];
      for (const side of [-1, 1]) {
        const end = middle + side * (step * 1.5 + 13);
        k.draw(g, `M${middle} ${top}Q${middle + side * 16} ${top + 9} ${end} ${y - 7}`, 0.6);
        for (let i = 1; i < 5; i++) {
          const u = i / 5;
          const at = (a: number, b: number, c: number) => a * (1 - u) ** 2 + 2 * b * u * (1 - u) + c * u * u;
          const [fx, fy] = [at(middle, middle + side * 16, end), at(top, top + 9, y - 7)];
          k.form(g, `M${fx - 2.2} ${fy - 0.4}h4.4L${fx} ${fy + 4.6}Z`, `rgb(${[rose, gold, blue][i % 3]})`, 0.3);
        }
      }
    }
    if (chapter > LIT) k.form(g, `M${x + step * 1.5} ${y - 32}l1.7 4 4.2.3-3.2 2.8 1 4.2-3.7-2.2-3.7 2.2 1-4.2-3.2-2.8 4.2-.3Z`, `rgb(${gold})`, 0.4);
  };

  // Left of the boats, on open water.
  const bottle: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 897, 166, 0.6, () => {
      const wave = light ? "rgba(255,255,255,.9)" : "rgba(170,196,236,.6)";
      const paper = light ? "#fffaf0" : "#e2dcd0";
      if (found === 2) {
        // The letter has been read, folded, and put to sea.
        k.form(g, "M-13-5L13-5L8 2L-8 2Z", paper, 0.6);
        k.form(g, "M0-17L7.5-5L-7.5-5Z", paper, 0.6);
        k.draw(g, "M0-17V-5", 0.4);
        k.form(g, "M0-17v-5l6 2-6 2Z", `rgb(${rose})`, 0.4);
      } else {
        k.at(g, 0, -1, 1, () => {
          k.form(g, "M-9-3.6H3Q5-3.6 6-1.7H10.5V1.5H6Q5 3.5 3 3.5H-9Q-10.5 3.5-10.5 0T-9-3.6Z", light ? "rgba(140,196,170,.75)" : "rgba(110,168,146,.7)", 0.6);
          k.form(g, "M-7.5-1.7H2V1.7H-7.5Z", paper, 0.35);
          if (!found) k.form(g, "M10.5-1.6h3v3h-3Z", k.wash([176, 128, 82], 0.95), 0.4);
          k.draw(g, "M-8-2.5H1", 0.6, "rgba(255,255,255,.8)");
        }, -0.5);
        if (found) {
          // The cork is out, and the letter is on its way through the neck.
          k.at(g, 16.4, -9.4, 1, () => {
            k.form(g, "M-7-5H6Q8-5 8-3V5H-5Q-7 5-7 3Z", paper, 0.6);
            k.draw(g, "M-4.5-2H5M-4.5.5H5M-4.5 3H1", 0.6, k.wash([90, 100, 130], 0.7));
          }, -0.5);
        }
      }
      k.draw(g, "M-15 3q4-2.2 8 0t8 0t8 0t8 0M-9 6q4-2 8 0t8 0", 0.9, wave);
    });

  return {
    icon: newYearIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 175, y: h - 10, size: 0.9 } : { x: w - 549, y: h - 18, size: 1.35 }),
      board: (g) => {
        k.draw(g, "M-9-14L-13 1M9-14L13 1M-11.5-5H11.5", 1.6, iron);
        k.plate(g, -17, -42, 34, 28, 3, light ? "#38415c" : "#262d42", 0.8);
        for (let i = 0; i < 7; i++) for (const y of [-42, -14]) k.disc(g, -15 + i * 5, y, 1.3, [`rgb(${gold})`, `rgb(${rose})`, `rgb(${blue})`][i % 3], 0.3);
      },
      face: { up: 28, size: 1.1, ink: "#fff3d2" },
    },
    tale: { chapters: LIT + 3, draw: year },
    secret: { spot: { x: 880, y: 148, w: 34, h: 24 }, draw: bottle },
  };
};
