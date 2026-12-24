import type { Alive } from "../alive";
import { kit } from "../kit";
import { glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { libraryIcon } from "./icon";
import { libraryInks as ink, libraryPaint } from "./things";

/** The bridge's floor, and the rail along it. */
const FLOOR = 160;
const RAIL = 145.6;
/** Where the books that came back stand: in the daylight, clear of the lamp's post, and as large as those on the trolley. */
const RETURNED = { x: 1088, size: 0.56 } as const;
const COVERS: readonly Rgb[] = [ink.oxblood, ink.navy, ink.ochre, ink.moss, ink.plum, ink.slate, ink.leather];

/** At the back of the bridge, where the trolley goes past in front of them, the books that people bring back pile up over the weeks. On its rail somebody has left the one they were reading. */
export const libraryAlive = (look: Look): Alive => {
  const { light, isLit } = look;
  const { lampLight } = libraryPaint(look);
  const k = kit(look, light ? ink.line : [150, 138, 128]);
  const paper = light ? "#fffbef" : k.wash(ink.paper, 0.86);
  const cover = (colour: Rgb) => k.wash(colour, light ? 0.92 : 0.8);

  const lying = (g: Pen, x: number, y: number, w: number, h: number, colour: Rgb) => {
    k.plate(g, x - w / 2, y - h, w, h, 0.5, cover(colour), 0.5);
    k.plate(g, x + w / 2 - 2.2, y - h + 0.7, 2, h - 1.4, 0, paper, 0);
    k.draw(g, `M${x - w / 2 + 2.4} ${y - h + 0.5}V${y - 0.5}`, 0.5, k.wash(ink.brass, 1));
  };
  /** One pile, `count` high, its foot at 0; gives back where its top is. */
  const pile = (g: Pen, x: number, count: number, seed: number) => {
    const q = seeded(seed);
    let y = 0;
    for (let i = 0; i < count; i++) {
      const h = 2.6 + q() * 1.3;
      lying(g, x + (q() - 0.5) * 3, y, 12 + q() * 3.4, h, COVERS[(i * 3 + seed) % COVERS.length]);
      y -= h;
    }
    return y;
  };
  const returned: Alive["tale"]["draw"] = (g, chapter) => {
    if (isLit(1056)) glow(g, RETURNED.x, FLOOR - 10, 34, lampLight, light ? 0.3 : 0.16);
    k.at(g, RETURNED.x, FLOOR, RETURNED.size, () => {
      const first = pile(g, -9, Math.min(12, 2 + chapter), 3);
      // High enough at the end for the cat to lie above the rail.
      const top = pile(g, 9, Math.max(0, Math.min(8, (chapter - 5) * 2)), 8);
      if (chapter > 8) {
        // One stands and leans on the rest.
        k.at(g, -22, 0, 1, () => {
          k.plate(g, -1.8, -13, 3.6, 13, 0.5, cover(ink.moss), 0.5);
          k.draw(g, "M-1.8-10H1.8M-1.8-3H1.8", 0.5, k.wash(ink.brass, 1));
        }, 0.3);
      }
      if (chapter > 9) {
        // The house cat has found the warmest place, and sleeps curled up on it.
        k.at(g, 9, top, 0.86, () => {
          const fur = cover([214, 206, 204]);
          const dim = cover([158, 150, 154]);
          k.form(g, "M-8 0C-10-6-4-10.4 2-10C8-9.4 11-5 9.6 0Z", fur, 0.7);
          k.draw(g, "M1.4-9.8Q2.6-7.6 1.6-5.4M4.8-9Q6-7 5-4.8M7.6-7Q8.6-5.4 7.8-3.6", 0.9, dim);
          k.form(g, "M-11-4L-11.4-9.6L-8.6-7.6H-5.4L-2.6-9.6L-3-4Q-3.2-.2-7-.2T-11-4Z", fur, 0.7);
          k.draw(g, "M-9.6-4.2q1 1 2 0M-6.4-4.2q1 1 2 0", 0.7, light ? "#2c262c" : "#120e12");
          k.form(g, "M-7.6-2.6h1.2l-.6.8Z", cover([196, 132, 130]), 0);
          k.form(g, "M9.8-2.6Q9 .6 3 .6Q-1.6.6-3.6-.8Q-3.6-2.6-2-2.6Q3-1.4 7.4-4Z", fur, 0.6);
          k.draw(g, "M-1.8-2.2l-.2 2M.6-1.8v2", 0.8, dim);
        });
      }
      // Somebody left a slip in the middle of the pile: this one next.
      if (chapter > 10) k.form(g, `M-15 ${first + 7}h-6l1.4 1.5-1.4 1.5h6Z`, k.wash(ink.mustard, 1), 0.3);
    });
  };

  const left: Alive["secret"]["draw"] = (g, found) =>
    k.at(g, 1238, RAIL, 0.52, () => {
      k.plate(g, -12, -0.4, 30, 1.8, 0.4, k.wash(ink.wood, light ? 0.9 : 0.7), 0.5);
      if (!found) {
        lying(g, 0, -0.6, 15, 3.8, ink.red);
        return k.draw(g, "M2-1.6V3.6", 1.3, k.wash(ink.mustard, 1));
      }
      // Open at the page they had come to.
      k.form(g, "M-11-1L-9.4-8.6Q-4.6-10 0-7.4Q4.6-10 9.4-8.6L11-1Q5-2.4 0-.4Q-5-2.4-11-1Z", cover(ink.red), 0.5);
      k.form(g, "M-9.6-2L-8.4-9.2Q-4-10.4 0-8Q4-10.4 8.4-9.2L9.6-2Q4.6-3.2 0-1.2Q-4.6-3.2-9.6-2Z", paper, 0.5);
      k.draw(g, "M0-8V-1.2", 0.5);
      k.draw(g, "M-7-7.6Q-4.6-8-2-7M-7.2-5.8Q-4.6-6.2-2-5.2M-7.4-4Q-4.6-4.4-2-3.4M2-7Q4.6-8 7-7.6M2-5.2Q4.6-6.2 7.2-5.8M2-3.4Q4.6-4.4 7.4-4", 0.35);
      if (found === 1) return;
      // They are back: their tea, their glasses.
      if (isLit(1200)) glow(g, 2, -8, 26, lampLight, light ? 0.5 : 0.34);
      k.form(g, "M12.4-7.4H19L18.4-1.6Q15.6-.2 13-1.6Z", light ? "#ffffff" : k.wash([226, 222, 216], 0.9), 0.55);
      k.draw(g, "M19-6.2Q22-6 21-3.8Q20-2.6 18.6-3", 0.7);
      k.draw(g, "M14.6-9.4q-1.4-1.6 0-3.2t0-3.2M17.2-9.4q-1.4-1.6 0-3.2", 0.55);
      for (const x of [-5.4, 0.2]) k.disc(g, x, -5.2, 2.2, light ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.12)", 0.8);
      k.draw(g, "M-3.2-5.4Q-2.6-6-2-5.4", 0.7);
    });

  return {
    icon: libraryIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 220, y: h - 12, size: 0.9 } : { x: w - 438, y: h - 22, size: 1.35 }),
      board: (g) => {
        // A notice on the brass stand that also keeps people out of the stacks.
        k.plate(g, -1.4, -18, 2.8, 18, 0.4, k.wash(ink.brass, 1), 0.6);
        k.form(g, "M-8 1Q-7-3-1.4-3.4H1.4Q7-3 8 1Z", k.wash(ink.brass, 1), 0.6);
        k.plate(g, -17, -48, 34, 31, 1.6, k.wash(ink.brass, 1), 0.8);
        k.plate(g, -14.6, -45.6, 29.2, 26.2, 0.6, light ? "#fffaf0" : "rgb(226,214,190)", 0.5);
        k.draw(g, "M-8-22.4H8", 0.5, k.wash(ink.red, 0.9));
      },
      face: { up: 34, size: 1.0, ink: "#463a3c" },
    },
    tale: { chapters: 12, draw: returned },
    secret: { spot: { x: 1228, y: 130, w: 24, h: 18 }, draw: left },
  };
};
