import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import { nightSkyIcon } from "./icon";
import { nightInks } from "./inks";

/** The place of the camp, beside the one at the telescope. */
const CAMP = { x: 1118, y: 172 };
const WISH = { x: 1010, y: 78 };

/** The one at the telescope is not alone for long: a tent, a friend, and tea for the last hours. One star is waiting for a wish. */
export const nightSkyAlive = (look: Look): Alive => {
  const { light } = look;
  const { blue, gold, lamp, violet } = nightInks(look);
  const k = kit(look, light ? [70, 82, 116] : [176, 190, 224]);
  const skin = k.wash([236, 194, 162], light ? 0.95 : 0.8);

  const camp: Alive["tale"]["draw"] = (g, chapter) => {
    const { x, y } = CAMP;
    if (!chapter) {
      // A rolled-up tent and a rucksack.
      return k.at(g, x, y, 0.7, () => {
        k.plate(g, -12, -5, 13, 5, 2.5, k.wash([96, 140, 128], 0.85), 0.6);
        k.draw(g, "M-8-5v5M-3-5v5", 0.7);
        k.form(g, "M4 0V-8Q8-13 12-8V0Z", k.wash([200, 116, 84], 0.85), 0.6);
      });
    }
    // A lamp hangs in the tent, and it shines through the cloth.
    const on = look.isLit(1);
    if (on) glow(g, x + 12, y - 8, 26, light ? EVENING_LAMP : lamp, light ? 0.6 : 0.4);
    const cloth = (lit: Rgb, unlit: Rgb, strength: number) => (on ? `rgb(${lit})` : k.wash(unlit, light ? strength : strength * 0.5));
    k.form(g, `M${x - 6} ${y}L${x + 11} ${y - 22}L${x + 30} ${y}Z`, cloth(light ? [236, 206, 142] : [176, 150, 104], [112, 158, 146], 0.8), 0.6);
    k.form(g, `M${x + 11} ${y - 22}L${x + 30} ${y}L${x + 21} ${y}Z`, cloth(light ? [168, 170, 130] : [120, 108, 88], [82, 126, 118], 0.8), 0.5);
    k.form(g, `M${x + 11} ${y - 20}L${x + 14} ${y}H${x + 4}Z`, cloth(light ? [255, 207, 96] : lamp, [58, 84, 88], 0.7), 0.5);
    if (chapter < 2) return;
    // The friend sits on the ground, no taller than the other's hip, and points up.
    k.at(g, x - 18, y, 0.62, () => {
      const jacket = k.wash(violet as Rgb, 0.85);
      k.form(g, "M-6-3Q2-6 9-3.4Q13-1.6 11 0H-5Q-8-.6-6-3Z", k.wash(blue as Rgb, 0.9), 0.6);
      k.form(g, "M-6-2.4Q-7-11 0-12Q5-10.6 5.4-2.4Z", jacket, 0.6);
      k.draw(g, "M2-9.4L8.4-16", 2.2, jacket);
      k.disc(g, 8.9, -16.8, 1.3, skin, 0.3);
      k.disc(g, 0, -15.2, 3.5, skin, 0.5);
      k.form(g, "M-3.8-15.2Q-4.3-19.4 0-19.4T3.8-16Q0-17.6-3.8-15.2Z", k.wash([92, 66, 52], 0.9), 0.4);
    });
    if (chapter < 3) return;
    const steam = light ? "rgba(120,130,150,.6)" : "rgba(214,222,240,.55)";
    k.plate(g, x - 9.4, y - 2.6, 2.8, 2.6, 0.6, k.wash(gold as Rgb, 0.9), 0.35);
    k.draw(g, `M${x - 8} ${y - 4}q-1.2-1.6 0-2.8t0-2.8`, 0.6, steam);
  };

  const spark = (g: Pen, x: number, y: number, r: number, ink: string) => k.form(g, `M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z`, ink, 0);
  const wish: Alive["secret"]["draw"] = (g, found) => {
    const { x, y } = WISH;
    const ink = `rgba(${gold},${light ? 0.8 : 0.75})`;
    if (found !== 1) spark(g, x, y, found ? 4.4 : 4, ink);
    if (!found) return;
    if (found === 1) {
      const trail = g.createLinearGradient(x + 22, y - 17, x, y);
      trail.addColorStop(0, `rgba(${gold},0)`);
      trail.addColorStop(1, ink);
      k.draw(g, `M${x + 22} ${y - 17}L${x} ${y}`, 1.1, trail);
      return spark(g, x, y, 4, ink);
    }
    // From the next night on it has a place of its own, with a small figure round it as faint as the others.
    k.draw(g, `M${x - 8} ${y + 5}L${x - 5} ${y - 6}L${x} ${y}L${x + 7} ${y - 5}L${x + 9} ${y + 4}`, 0.4, `rgba(${gold},.5)`);
    for (const [dx, dy] of [[-8, 5], [-5, -6], [7, -5], [9, 4]]) spark(g, x + dx, y + dy, 1.8, ink);
  };

  return {
    icon: nightSkyIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 10 : 18), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        k.draw(g, "M-7-14L-12 1M7-14L12 1M0-14V1", 1.5, k.wash([120, 98, 84], 0.9));
        k.disc(g, 0, -29, 17, light ? "#33406a" : "#1c2646", 0.8);
        k.disc(g, 0, -29, 15, "rgba(0,0,0,0)", 0.5);
        for (const [x, y] of [[-11, -36], [10, -39], [12, -22], [-9, -19]]) k.disc(g, x, y, 0.7, "#f6dc9a", 0);
        k.draw(g, "M0-46V-43.5M0-14.5V-12M-17-29H-14.5M17-29H14.5", 1, "#f6dc9a");
      },
      face: { up: 29, ink: "#fff3cf" },
    },
    tale: { chapters: 4, draw: camp },
    lamps: leftOut("Each is lit where it is drawn: in the slit of the dome, in two windows and inside the tent."),
    secret: { spot: { x: 990, y: 58, w: 40, h: 40 }, draw: wish },
  };
};
