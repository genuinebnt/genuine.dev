import type { Alive } from "../alive";
import { kit } from "../kit";
import { type Look, type Pen, type Rgb } from "../look";
import { lunarNewYearIcon } from "./icon";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";

/** New Year's Eve and the fifteen days up to the Lantern Festival. */
const DAYS = 16;
/** The cord goes from the tip of one of the pagoda's eaves to the corner of the hall's upper roof, and sags this much in the middle. */
const CORD = { from: { x: 1065, y: 97 }, to: { x: 1191, y: 99 }, sag: 19 };
/** The part of it the lanterns hang on: clear of the pagoda's walls and of the hall's tiles. */
const HUNG = { from: 0.07, to: 0.97 };

/** Every day one more lantern hangs between the pagoda and the hall, until the Lantern Festival. Something golden lives in the lake. */
export const lunarNewYearAlive = (look: Look): Alive => {
  const { light } = look;
  const { red, gold, bark } = lunarInks(look);
  const { hang } = lanterns(look);
  const k = kit(look, light ? [84, 66, 64] : [206, 196, 196]);

  const cordAt = (u: number) => ({ x: CORD.from.x + (CORD.to.x - CORD.from.x) * u, y: CORD.from.y + (CORD.to.y - CORD.from.y) * u + CORD.sag * 4 * u * (1 - u) });
  const row: Alive["tale"]["draw"] = (g, day) => {
    g.beginPath();
    for (let i = 0; i <= 24; i++) g.lineTo(cordAt(i / 24).x, cordAt(i / 24).y);
    g.strokeStyle = k.wash(bark, 0.85);
    g.lineWidth = 0.7;
    g.stroke();
    for (let i = 0; i <= day; i++) {
      // From the middle outwards, so the row is even on every day.
      const place = i % 2 ? DAYS / 2 - 1 - (i - 1) / 2 : DAYS / 2 + i / 2;
      const { x, y } = cordAt(HUNG.from + ((HUNG.to - HUNG.from) * (place + 0.5)) / DAYS);
      hang(g, x, y, 0.8, 0.33, 0);
    }
  };

  const fish = (g: Pen, x: number, y: number, turn: number, size: number, coat: Rgb, spots: Rgb) =>
    k.at(g, x, y, size, () => {
      k.form(g, "M-9 0Q-15-5.5-18-3.5Q-15.5 0-18 4Q-14.5 5-9 0Z", k.wash(coat, 0.85), 0.4);
      k.form(g, "M-1-3.6Q-3-8-6.5-7.6Q-5.5-4.5-4-2.8ZM-1 3.6Q-3 8-6.5 7.6Q-5.5 4.5-4 2.8Z", k.wash(coat, 0.8), 0.4);
      k.form(g, "M10 0Q7-4.4 0-4.2Q-6-3.6-10.5 0Q-6 3.6 0 4.2Q7 4.4 10 0Z", k.wash(coat, 0.95), 0.5);
      k.form(g, "M5-2.9Q1-3.9-1-1.5Q2 .6 5-2.9ZM-3 .5Q-7 0-7.5 1.5Q-4 3.2-3 .5Z", k.wash(spots, 0.95), 0);
      for (const way of [-1, 1]) k.disc(g, 7.2, way * 1.7, 0.55, light ? "#2b2020" : "#120c0c", 0);
    }, turn);
  const koi: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1050, 170, 0.42, () => {
      const ring = (a: number, alpha: number) => k.draw(g, `M${-a} 0A${a} ${a * 0.32} 0 1 0 ${a} 0A${a} ${a * 0.32} 0 1 0 ${-a} 0Z`, 1.3, light ? `rgba(255,255,255,${alpha})` : `rgba(190,212,240,${alpha * 0.6})`);
      const white: Rgb = [250, 244, 238];
      ring(24, 0.6);
      if (!found) {
        // Something golden, still under the water.
        ring(15, 0.95);
        g.globalAlpha = 0.8;
        k.form(g, "M11 0Q7-4.6 0-4.2T-10-.6Q-14-5-18-3.4Q-15.6 0-18 4Q-14 5-10 .8T0 4.2Q7 4.6 11 0Z", k.wash(gold, 0.9), 0);
        g.globalAlpha = 1;
        return;
      }
      if (found === 1) {
        ring(13, 0.8);
        return fish(g, 0, -1, -0.12, 1.05, white, red);
      }
      fish(g, -16, 4, 0.24, 1.1, white, red);
      fish(g, 17, -6, Math.PI + 0.2, 1, gold, red);
    });

  return {
    icon: lunarNewYearIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 255, y: h - 10, size: 0.9 } : { x: w - 103, y: h - 18, size: 1.35 }),
      board: (g) => {
        const lacquer = k.wash(red, 0.95);
        for (const x of [-15, 12]) k.plate(g, x, -40, 3, 41, 0.6, lacquer, 0.5);
        k.form(g, "M-22-42Q-18-43-15-47H15Q18-43 22-42L20-39.5H-20Z", k.wash([72, 88, 104], 0.9), 0.6);
        k.plate(g, -12, -38, 24, 25, 0.8, light ? "#fbf1dc" : "#e6d4b4", 0.6);
        k.draw(g, "M-12-11H12", 1.4, lacquer);
        k.plate(g, -18, -1.5, 36, 3, 0.8, k.wash([150, 154, 164], 0.8), 0.5);
      },
      face: { up: 25.5, ink: "#7c1f1c" },
    },
    tale: { chapters: DAYS, draw: row },
    secret: { spot: { x: 1032, y: 149, w: 36, h: 24 }, draw: koi },
  };
};
