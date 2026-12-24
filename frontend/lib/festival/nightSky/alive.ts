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
      k.plate(g, x - 12, y - 5, 13, 5, 2.5, k.wash([96, 140, 128], 0.85), 0.5);
      k.draw(g, `M${x - 8} ${y - 5}v5M${x - 3} ${y - 5}v5`, 0.6);
      return k.form(g, `M${x + 4} ${y}V${y - 8}Q${x + 8} ${y - 13} ${x + 12} ${y - 8}V${y}Z`, k.wash([200, 116, 84], 0.85), 0.5);
    }
    // A lamp hangs in the tent, and it shines through the cloth.
    const on = look.isLit(1);
    if (on) glow(g, x + 12, y - 8, 26, light ? EVENING_LAMP : lamp, light ? 0.6 : 0.4);
    const cloth = (lit: Rgb, unlit: Rgb, strength: number) => (on ? `rgb(${lit})` : k.wash(unlit, light ? strength : strength * 0.5));
    k.form(g, `M${x - 6} ${y}L${x + 11} ${y - 22}L${x + 30} ${y}Z`, cloth(light ? [236, 206, 142] : [176, 150, 104], [112, 158, 146], 0.8), 0.6);
    k.form(g, `M${x + 11} ${y - 22}L${x + 30} ${y}L${x + 21} ${y}Z`, cloth(light ? [168, 170, 130] : [120, 108, 88], [82, 126, 118], 0.8), 0.5);
    k.form(g, `M${x + 11} ${y - 20}L${x + 14} ${y}H${x + 4}Z`, cloth(light ? [255, 207, 96] : lamp, [58, 84, 88], 0.7), 0.5);
    if (chapter < 2) return;
    // The friend sits in a blanket and points up.
    const at = x - 20;
    k.form(g, `M${at - 6} ${y}Q${at - 7} ${y - 11} ${at} ${y - 12}Q${at + 6} ${y - 10} ${at + 8} ${y}Z`, k.wash(violet as Rgb, 0.85), 0.5);
    k.draw(g, `M${at + 2} ${y - 9}L${at + 9} ${y - 16}`, 2, k.wash(violet as Rgb, 0.85));
    k.disc(g, at + 9.5, y - 16.5, 1.2, skin, 0.3);
    k.disc(g, at, y - 15.5, 3.7, skin, 0.45);
    k.form(g, `M${at - 4} ${y - 15.5}Q${at - 4.5} ${y - 20} ${at} ${y - 20}T${at + 4} ${y - 16.5}Q${at} ${y - 18} ${at - 4} ${y - 15.5}Z`, k.wash([92, 66, 52], 0.9), 0.4);
    if (chapter < 3) return;
    const steam = light ? "rgba(120,130,150,.6)" : "rgba(214,222,240,.55)";
    k.plate(g, x - 9, y - 4, 4, 4, 0.8, k.wash(gold as Rgb, 0.9), 0.4);
    k.plate(g, x - 14.5, y - 8, 3.6, 8, 1, k.wash(blue as Rgb, 0.8), 0.4);
    k.draw(g, `M${x - 7} ${y - 6}q-1.5-2 0-3.5t0-3.5`, 0.7, steam);
  };

  const spark = (g: Pen, x: number, y: number, r: number, ink: string) => k.form(g, `M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z`, ink, 0);
  const wish: Alive["secret"]["draw"] = (g, found) => {
    const { x, y } = WISH;
    const ink = `rgb(${gold})`;
    if (!found) return spark(g, x, y, 5, light ? `rgba(${gold},.8)` : `rgba(${gold},.6)`);
    if (found === 1) {
      const trail = g.createLinearGradient(x + 34, y - 26, x, y);
      trail.addColorStop(0, `rgba(${gold},0)`);
      trail.addColorStop(1, ink);
      k.draw(g, `M${x + 34} ${y - 26}L${x} ${y}`, 1.8, trail);
      if (!light) glow(g, x, y, 14, gold as Rgb, 0.5);
      return spark(g, x, y, 6, ink);
    }
    // From the next night on it has a place of its own, and a small figure round it.
    glow(g, x, y, light ? 15 : 24, gold as Rgb, light ? 0.3 : 0.5);
    const friends = [[-15, 9], [-9, -11], [13, -9], [16, 8]] as const;
    k.draw(g, `M${x - 15} ${y + 9}L${x - 9} ${y - 11}L${x} ${y}L${x + 13} ${y - 9}L${x + 16} ${y + 8}L${x} ${y + 17}Z`, 0.6, `rgba(${gold},.7)`);
    for (const [dx, dy] of [...friends, [0, 17]]) spark(g, x + dx, y + dy, 3, ink);
    spark(g, x, y, 9, ink);
    k.disc(g, x, y, 1.5, light ? "#fff7de" : "#ffffff", 0);
  };

  return {
    icon: nightSkyIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 211, y: h - 12, size: 0.9 } : { x: w - 547, y: h - 18, size: 1.35 }),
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
