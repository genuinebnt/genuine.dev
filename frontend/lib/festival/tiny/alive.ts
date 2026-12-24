import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, type Look, type Rgb } from "../look";
import { tinyIcon } from "./icon";
import { tinyInks } from "./things";

/** How high one storey is, and how many the tower gets. */
const STOREY = 8;
const STOREYS = 8;
const GREEN: Rgb = [96, 226, 130];

/** On the empty lot at the edge of town chips are stacked to a tower, one a week. Down on the board a small light has gone out. */
export const tinyAlive = (look: Look): Alive => {
  const { light, isLit } = look;
  const ink = tinyInks(look);
  const k = kit(look, ink.line);
  const tin = k.wash(ink.tin, 0.9);
  const window = (place: number) => (light ? (isLit(place) ? "#ffb93c" : k.wash(ink.yellow, 0.95)) : isLit(place) ? `rgb(${ink.lamp})` : k.wash(ink.sky, 0.6));

  const tower: Alive["tale"]["draw"] = (g, chapter) =>
    k.at(g, 950, 160, 1, () => {
      const done = Math.min(STOREYS, chapter);
      // Its lot: gold pads that wait for legs, with a rail round them.
      k.form(g, "M-24 3L-19-5H22L27 3Z", k.wash(ink.mask, light ? 0.7 : 0.6), 0.5);
      for (let i = 0; i < 6; i++) k.form(g, `M${-19 + i * 7} 1.6l1-3.6h3.4l-.6 3.6Z`, k.wash(ink.gold, 0.9), 0.35);
      for (let i = 0; i < done; i++) {
        const y = -3 - (i + 1) * STOREY;
        const shift = i % 2 ? 1.4 : 0;
        // Legs on both sides carry it on the one below.
        for (let n = 0; n < 5; n++) k.draw(g, `M${-14 + n * 7 + shift} ${y + STOREY - 2}v3.4`, 1.2, tin);
        k.form(g, `M${17 + shift} ${y}l4-2v${STOREY - 2}l-4 2Z`, k.wash(ink.slate, 1), 0.5);
        k.plate(g, -17 + shift, y, 34, STOREY - 2, 0.6, k.wash([ink.slate, ink.dimm, ink.plum, ink.blue][i % 4], 0.95), 0.6);
        k.form(g, `M${-17 + shift} ${y}l4-2h34l-4 2Z`, k.wash(ink.tin, 0.6), 0.5);
        if (i < done - 1 || chapter > STOREYS) for (let n = 0; n < 6; n++) if ((n * 5 + i * 3) % 7 < 5) k.plate(g, -13.6 + n * 5 + shift, y + 1.6, 2.6, 2.6, 0.3, window(i * 13 + n * 5), 0);
      }
      const top = -3 - done * STOREY;
      if (chapter > 0 && chapter <= STOREYS) {
        // The next chip hangs from a pick-up arm.
        k.draw(g, `M30 2V${top - 20}H-4M30 ${top - 12}L22 ${top - 20}M0 ${top - 20}V${top - 12}`, 1.1, k.wash(ink.orange, 1));
        k.plate(g, -9, top - 12, 18, 4.4, 0.6, k.wash([ink.slate, ink.dimm, ink.plum, ink.blue][done % 4], 0.95), 0.5);
      }
      if (chapter > STOREYS + 1) {
        // Finished, it gets a cooler for a roof, then its name.
        for (let n = 0; n < 8; n++) k.plate(g, -13 + n * 4, top - 9, 2, 8, 0.3, tin, 0.4);
        k.plate(g, -15, top - 2.6, 34, 2, 0.3, tin, 0.5);
      }
      if (chapter > STOREYS + 2) {
        if (!light) glow(g, 2, top - 15, 26, ink.lamp, 0.3);
        k.plate(g, -16, top - 19, 36, 9, 1.2, light ? k.wash(ink.cream, 1) : `rgb(${ink.lamp})`, 0.6);
        k.label(g, "8 layers", 2, top - 14.4, 6, k.wash(ink.red, 1));
      }
    });

  const led: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1156, 171, 1, () => {
      const colour: Rgb = found === 1 ? ink.orange : GREEN;
      k.form(g, "M-15 2.6L-12-2.4H12L15 2.6Z", light ? "rgba(40,70,60,.18)" : "rgba(0,0,0,.3)", 0);
      for (const way of [-1, 1]) k.form(g, `M${way * 6} 1.6V-4.4h${way * 6}l${way * 1.6} 6Z`, k.wash(ink.gold, 0.95), 0.5);
      k.plate(g, -7, -7, 14, 8.6, 1.2, k.wash(ink.cream, 1), 0.6);
      if (found) glow(g, 0, -9, light ? 17 : 30, colour, light ? 0.6 : 0.55);
      k.form(g, "M-5-6.4V-9.6A5 5 0 0 1 5-9.6V-6.4Z", found ? `rgb(${colour})` : k.wash(ink.dust, 0.8), 0.6);
      k.draw(g, "M-2.8-10A3 3 0 0 1-.6-12.2", 0.8, "rgba(255,255,255,.8)");
      if (found !== 2) return;
      // Two of those who live here have come to sit in its light.
      for (const [x, c] of [[-20, ink.red], [20, ink.denim]] as const) {
        k.draw(g, `M${x - 1.3} -1V3.4M${x + 1.3} -1V3.4`, 1.5, k.wash(ink.slate, 1));
        k.form(g, `M${x - 2.8} -.4Q${x - 3.2}-6 ${x} -6.4T${x + 2.8} -.4Z`, k.wash(c, 0.95), 0.5);
        k.disc(g, x, -8.6, 2.6, light ? "#f0c8a4" : "rgb(214,176,148)", 0.5);
        k.form(g, `M${x - 2.6}-9A2.7 2.7 0 0 1 ${x + 2.6}-9Q${x}-10 ${x - 2.6}-9Z`, k.wash(ink.slate, 1), 0);
      }
    });

  return {
    icon: tinyIcon,
    sign: {
      stand: ({ w, h, phone }) => ({ x: phone ? w - 44 : w * 0.42, y: h - (phone ? 12 : 22), size: phone ? 0.9 : 1.35 }),
      board: (g) => {
        // A chip stood on its edge, on two of its own legs.
        for (const x of [-10, 10]) k.form(g, `M${x - 1.6} -16H${x + 1.6}V-3L${x + 4} 1H${x - 1.6}Z`, tin, 0.6);
        for (let i = 0; i < 4; i++) for (const way of [-1, 1]) k.plate(g, way > 0 ? 17 : -21, -42 + i * 7, 4, 2.6, 0.4, tin, 0.45);
        k.plate(g, -18, -46, 36, 31, 1.6, k.wash(ink.slate, 1), 0.8);
        k.plate(g, -14, -42.6, 28, 24, 1, k.wash(ink.cream, 1), 0.4);
        k.disc(g, -15.8, -44, 0.9, k.wash(ink.cream, 1), 0);
      },
      face: { up: 30.6, size: 1.08, ink: "#34404c" },
    },
    tale: { chapters: STOREYS + 4, draw: tower },
    lamps: leftOut("The LED street lamps, the bus stop and the windows of the chips light up where they are drawn, each at its own moment."),
    secret: { spot: { x: 1138, y: 146, w: 36, h: 28 }, draw: led },
  };
};
