import { ownOf } from "../../themeOptions";
import { TAU, glow, haze, seeded, smooth, type Pen, type Rand } from "../look";
import type { OvergrownGarden } from "./garden";
import type { OvergrownPlants } from "./plants";

/** What the people of the city left in its streets, and who lives in it now. All of it stands with its foot at y; a person would be 40 tall beside it. */
export function overgrownCity(plants: OvergrownPlants, garden: OvergrownGarden) {
  const { look, ink, pens, c, close, white, dark, lit, stem, greens, leaf, tuft, flower, fern, ivy, trail, bird, board } = plants;
  const { paper, inkOnPaper, pot } = garden;
  const { light, tone } = look;
  const { animals: hasAnimals } = ownOf("overgrown", look);
  const { line, form, draw, inside, disc, plate, at, label } = pens;
  const signGreen = c([72, 122, 112], 0.9, 0.7);

  /** The name of a street, on a plate of enamel. */
  const streetSign = (g: Pen, x: number, y: number, words: string) => {
    plate(g, x, y, 35, 10.6, 1, signGreen, 0.6);
    plate(g, x + 1.1, y + 1.1, 32.8, 8.4, 0.6, "rgba(0,0,0,0)", 0.35);
    label(g, words, x + 17.5, y + 5.4, 7, light ? "#ffffff" : tone(0.86, ink.cream), "700 {} ui-sans-serif, system-ui, sans-serif");
  };
  /** The traffic light at the corner. Its middle lamp is a nest now. 98 tall with the street's name on it, 78 without. */
  const trafficLight = (g: Pen, x: number, y: number, s: number, street = "", peeps = 0) =>
    at(g, x, y, s, () => {
      const pole = c(ink.steel, 0.7);
      plate(g, -3.4, -5, 6.8, 5.6, 0.6, pole, 0.55);
      plate(g, -1.5, -88, 3, 84, 0.4, pole, 0.55);
      if (street) streetSign(g, -15.5, -98, street);
      for (const dy of [-80, -60]) plate(g, 0, dy, 5, 1.6, 0.3, pole, 0.45);
      plate(g, 4.4, -84, 11.2, 29, 2, c(ink.steel, 0.78, 0.4), 0.6);
      for (const [dy, glass] of [[-78.4, c(ink.red, 0.5, 0.3)], [-69, dark], [-59.8, c(ink.leaf, 0.46, 0.28)]] as const) {
        disc(g, 10, dy, 3.3, glass, 0.45);
        at(g, 10, dy, 1, () => form(g, "M-4-.4C-4-5.4 4-5.4 4-.4L3-1.4C2.4-4-2.4-4-3-1.4Z", c(ink.steel, 0.9, 0.56), 0.4));
      }
      draw(g, "M8-61.4l2 1.6l-.6 2M10-59.8l2.4-.8", 0.3);
      const feathers = c([150, 128, 104], 0.9, 0.62);
      at(g, 10.4, -69 - peeps, 1, () => {
        form(g, "M-2.8 1.6C-3.4-2.6-2-4.2 0-4C2.2-3.8 2.6-1.6 2.2 1.8Z", feathers, 0.4);
        form(g, "M1.8-2.6L4.4-1.8L2-.8Z", c(ink.sun, 0.9, 0.7), 0.3);
        disc(g, 0.8, -2.2, 0.5, dark, 0);
      });
      const q = seeded(3);
      for (let i = 0; i < 17; i++) {
        const [tx, ty] = [4.6 + q() * 5, -68 + q() * 3.4];
        stem(g, c(i % 3 ? ink.wood : ink.straw, 0.88), 0.6, tx, ty, tx + 3 + q() * 2, ty + 1.4 - q(), tx + 6 + q() * 3, ty + (q() - 0.5) * 3);
      }
      ivy(g, -2.6, 1, 5.2, 56, 4, 3.2, 82, { edge: 0.22, rise: (u) => 0.5 + u * 0.5 });
      fern(g, 7, 1, 10);
      tuft(g, -2, 1, 8, 12, q, 0.8, 7);
    });

  /** Where the shelter's lamp hangs, over its bench. */
  const LAMP = -10;
  /** The bus shelter. Nobody waits here, so it keeps what the garden needs. 106 wide, 58 high. */
  const shelter = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const steel = c(ink.steel, 0.72);
      const q = seeded(31);
      form(g, "M-46-50L46-50L46-5L-46-5Z", light ? "rgba(214,234,234,.55)" : "rgba(120,160,176,.16)", 0.5);
      if (!light) inside(g, "M-46-50L46-50L46 0L-46 0Z", () => {
        glow(g, LAMP, -47, 62, ink.lamp, 0.4);
        haze(g, LAMP, 0, 28, 5, 0, tone(0.7, ink.lamp), 0.4);
      });
      for (const dx of [-15.4, 15.4]) plate(g, dx - 0.7, -50, 1.4, 46, 0, steel, 0.4);
      for (const d of ["M-38-14L-24-42M-34-14L-22-38", "M20-30L28-46"]) draw(g, d, 0.8, light ? "rgba(255,255,255,.95)" : "rgba(200,226,240,.2)");
      draw(g, "M4-48l3 7l-3 5l5 6M7-41l6-2", 0.4);
      board(g, -36, -14, 52, 2.6, 0.74);
      for (const dx of [-32, 10]) plate(g, dx, -11.4, 2, 9.4, 0.2, steel, 0.45);
      for (const dx of [-46, 44]) plate(g, dx, -52, 2.6, 52, 0.3, steel, 0.55);
      form(g, "M-51-52L51-52L53-55.4L50-58L-50-58L-53-55.4Z", c(ink.steel, 0.6), 0.6);
      plate(g, -52, -54.6, 104, 2, 0.4, c(ink.coral, 0.6), 0.45);
      pot(g, -29, -14, 0.9, q, "aloe");
      pot(g, -20.6, -14, 0.8, q, "bush");
      // Tools stand where people used to.
      for (const d of ["M24-5L29-37", "M34-4L33-36"]) (draw(g, d, 1.6, line), draw(g, d, 0.9, c(ink.wood, 0.86)));
      form(g, "M20.6-5.6L21.4-11.6L26.8-10.8L25.6-3.6L22.6-2.4Z", c(ink.steel, 0.8), 0.45);
      draw(g, "M27.4-37.6L30.8-37", 1.4);
      draw(g, "M29.6-7L38.4-7M30-7L30-3.4M32.8-7L32.8-3.4M35.4-7L35.4-3.4M38-7L38-3.4", 0.9, c(ink.steel, 1));
      if (!light) {
        // Its lamp, under the roof, falls on the bench and what stands on it.
        lit(g, LAMP, -13, 34, 0.5, 0.36);
        form(g, `M${LAMP - 7}-52L${LAMP + 7}-52L${LAMP + 5.6}-49.4L${LAMP - 5.6}-49.4Z`, "#ffeec4", 0.4);
      }
      ivy(g, 36, 0, 14, 56, 6, 3.8, 44, { edge: 0.25 });
      const tints = greens(0.8);
      for (let u = -50; u < 52; u += 2.6 + q() * 2) {
        const thick = smooth((u + 60) / 90);
        if (q() < 0.3 + thick) for (const dy of [0, -3]) leaf(g, u, -58 + dy, 3.8, 2, q() * TAU, tints[Math.floor(q() * 4)], 0.25);
        if (q() < 0.2 + thick * 0.6) trail(g, u, -57, 5 + q() * 13 * thick, 3.2, q, 0.8, 0.2);
      }
      fern(g, 57, 1, 13);
    });

  /** A server rack that has become a shelf. One machine in it was never switched off. 20 wide, 62 high with its pots. */
  const rack = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const steel = c(ink.steel, 0.84, 0.44);
      const q = seeded(5);
      plate(g, -10, -50, 20, 50, 0.8, c(ink.steel, 0.46, 0.2), 0.6);
      for (const sy of [-36, -23]) plate(g, -9, sy, 18, 1.4, 0, steel, 0.4);
      for (const [dx, sy, size, kind] of [[-4, -36, 0.86, "bush"], [4.6, -36, 0.8, "aloe"], [-3.6, -23, 0.9, "trailing"], [5, -23, 0.76, "bush"], [-5, -51.4, 1, "trailing"], [4.6, -51.4, 0.94, "aloe"]] as const) pot(g, dx, sy, size, q, kind);
      plate(g, -8.6, -15.4, 17.2, 6, 0.4, steel, 0.45);
      plate(g, -7.6, -14.8, 12.4, 4.8, 0.3, paper, 0.3);
      label(g, "legacy", -1.4, -12.4, 3.4, inkOnPaper);
      disc(g, 6.6, -12.4, 0.8, light ? c(ink.leaf, 0.9) : "#a6ffb0", 0.3);
      if (!light) glow(g, 6.6, -12.4, 9, [130, 255, 160], 0.5);
      plate(g, -8.6, -8, 17.2, 5.4, 0.4, steel, 0.45);
      for (let i = 0; i < 7; i++) draw(g, `M${(-7 + i * 2.2).toFixed(1)} -6.8l0 3`, 0.45);
      for (const dx of [-10, 8.4]) plate(g, dx, -50, 1.8, 50, 0.3, steel, 0.5);
      plate(g, -10.6, -51.4, 21.2, 2.2, 0.5, steel, 0.5);
    });

  /** A telephone box full of books. Anybody may read them, and that is all they may do. 34 wide, 74 high. */
  const bookBox = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const paint = c(ink.sage, 0.94, 0.62);
      const q = seeded(17);
      plate(g, -16, -66, 32, 66, 1, paint, 0.65);
      form(g, "M-18-66L18-66L15-72Q0-76-15-72Z", c(ink.sage, 1, 0.68), 0.6);
      plate(g, -12, -55, 24, 51, 0.4, light ? tone(0.26, ink.stone) : tone(0.24, ink.lamp), 0.5);
      if (!light) haze(g, 0, -30, 13, 26, 0, tone(0.7, ink.lamp), 0.5);
      for (let r = 0; r < 4; r++) {
        const foot = -43 + r * 12.6;
        for (let u = -11.4; u < 10.6;) {
          const [w, h, lean] = [1.6 + q() * 1.6, 7 + q() * 3, q()];
          if (lean < 0.1) (u += 2.4);
          else plate(g, u, foot - h, w, h, 0.2, c([ink.red, ink.blue, ink.cream, ink.sun, ink.plum, ink.leaf][Math.floor(q() * 6)], 0.84, 0.6), 0.3);
          u += w + 0.1;
        }
        plate(g, -12, foot, 24, 1.4, 0, paint, 0.4);
      }
      // The door is off its hinge, and stays open.
      draw(g, "M12-55L20-51L20-2L12-4", 2.4, line);
      draw(g, "M12-55L20-51L20-2L12-4", 1.5, paint);
      draw(g, "M12.8-38L19.6-36M12.8-21L19.6-19", 1, paint);
      ivy(g, -18, 0, 5, 70, 4, 3.4, 12, { edge: 0.22 });
      for (const [dx, l] of [[-13, 9], [-9, 14], [-5, 6], [8, 9], [13, 13]]) trail(g, dx, -71, l * 0.6, 3, q, 0.8, 0.2);
      // The sign comes last, so that no leaf grows over its words.
      plate(g, -13, -64.4, 26, 6.6, 0.5, paper, 0.45);
      label(g, "chmod 444", 0, -61, 4.5, inkOnPaper);
    });

  /** A street clock that has stopped, and does not mind. 74 high. */
  const streetClock = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const iron = c([92, 112, 112], 0.86, 0.56);
      form(g, "M-6 0L-4.6-6L4.6-6L6 0Z", iron, 0.55);
      plate(g, -1.7, -52, 3.4, 47, 0.4, iron, 0.55);
      for (const dy of [-10, -30, -48]) plate(g, -2.8, dy, 5.6, 2, 0.8, iron, 0.45);
      disc(g, 0, -62, 11, iron, 0.6);
      disc(g, 0, -62, 8.8, light ? "#fffaf0" : tone(0.72, ink.cream), 0.45);
      for (let i = 0; i < 12; i++) at(g, 0, -62, 1, () => draw(g, i % 3 ? "M0-7.4L0-6.6" : "M0-7.6L0-5.8", 0.6), (i / 12) * TAU);
      // Six in the morning, when there is water.
      draw(g, "M0-62L0-55.6", 0.8);
      draw(g, "M0-62L0-57.6", 1.4);
      draw(g, "M0-62L0-68.4", 0.9);
      disc(g, 0, -62, 0.9, line, 0);
      form(g, "M-4-72.6Q0-77 4-72.6Z", iron, 0.5);
      ivy(g, -2.6, 0, 5.2, 58, 3, 3.2, 21, { edge: 0.22 });
      const q = seeded(4);
      for (const dx of [-8, -3.6, 5]) trail(g, dx, -72 + Math.abs(dx) * 0.6, 7, 2.8, q, 0.8, 0.2);
    });

  /** A parking meter that nobody has paid for a long time, with a bird on it. 42 high. */
  const meter = (g: Pen, x: number, y: number, s: number, on = 0) =>
    at(g, x, y, s, () => {
      const steel = c(ink.steel, 0.76);
      plate(g, -1.3, -20, 2.6, 20, 0.3, steel, 0.55);
      form(g, "M-6-20L-7-28C-7-36 7-36 7-28L6-20Z", c(ink.blue, 0.8), 0.65);
      form(g, "M-4.6-27.6C-4.6-32.6 4.6-32.6 4.6-27.6Z", light ? "#f2f6f2" : tone(0.6, ink.cream), 0.45);
      draw(g, "M0-27.8L-2.6-30.4", 0.7, c(ink.red, 1));
      plate(g, -3, -25.4, 6, 1.4, 0.5, dark, 0);
      disc(g, 0, -22.4, 1.1, steel, 0.4);
      ivy(g, -1.6, 0, 3.2, 21, 2, 2.8, 6, { edge: 0.2 });
      bird(g, -0.6, -33.6 - Math.abs(Math.sin(on * Math.PI * 2)) * 2.6, 0.86);
      const q = seeded(9);
      tuft(g, 0, 0.6, 7, 9, q, 0.8, 6);
      flower(g, 7, 0.4, 10, "poppy", q);
    });
  /** An old screen with a fern where the glass was. 27 high. */
  const screen = (g: Pen, x: number, y: number, s: number, on = 0) =>
    at(g, x, y, s, () => {
      const shell = c([214, 204, 182], 0.92, 0.56);
      form(g, "M-8 0L-5.6-4L5.6-4L8 0Z", shell, 0.55);
      plate(g, -15, -26, 30, 22.6, 2.4, shell, 0.7);
      plate(g, -12, -23.4, 24, 16, 2, light ? tone(0.62, ink.deep) : tone(0.2, ink.deep), 0.5);
      if (on && !light) glow(g, 0, -15, 14, [170, 240, 160], 0.3 * on);
      g.save();
      g.globalAlpha = 0.35 + 0.65 * on;
      draw(g, "M-9.6-20L-7.4-18.4L-9.6-16.8M-6.4-16.6L-3.4-16.6", 0.9, light ? "#dff2c8" : "#c8f0b4");
      g.restore();
      for (const dx of [7.6, 10.4]) disc(g, dx, -5.4, 0.7, c(ink.stone, 0.9), 0.3);
      fern(g, 4, -8, 13 + on * 1.4, 0.86);
      const q = seeded(2);
      for (const [dx, l] of [[-11, 6], [-7, 10], [9, 8]]) trail(g, dx, -26, l, 2.8, q, 0.82, 0.2);
      for (let i = 0; i < 9; i++) leaf(g, -12 + i * 2.8, -26, 3.4, 1.4, -2.6 + q() * 2, greens(0.82)[i % 4], 0.2);
    });
  /** A hydrant with a shallow bowl of rain on it, where a bird has its bath. 32 high. */
  const hydrant = (g: Pen, x: number, y: number, s: number, on = 0, since = 0) =>
    at(g, x, y, s, () => {
      const paint = c(ink.coral, 0.82, 0.66);
      plate(g, -7, -3, 14, 3.4, 0.8, paint, 0.55);
      form(g, "M-5-3L-5-18C-5-22 5-22 5-18L5-3Z", paint, 0.65);
      plate(g, -6.4, -18.6, 12.8, 2.2, 0.8, paint, 0.5);
      for (const side of [-1, 1]) plate(g, side > 0 ? 4.8 : -8.2, -14.4, 3.4, 5, 0.8, c(ink.steel, 0.7), 0.45);
      disc(g, 0, -11.8, 2.8, c(ink.steel, 0.6), 0.45);
      draw(g, "M-1.4-11.8l2.8 0M0-13.2l0 2.8", 0.5);
      bird(g, 0.6, -23.6, 0.94, Math.sin(since * 22) * 0.14 * on);
      form(g, "M-9-24.6C-8-20.6-4-20.4 0-20.4C4-20.4 8-20.6 9-24.6Z", c(ink.stone, 0.6), 0.5);
      disc(g, 0, -24.6, 9, c(ink.water, 0.5, 0.44), 0.4, 1.4);
      if (on) for (let i = 0; i < 6; i++) {
        const v = (since * 1.7 + i / 6) % 1;
        const way = (i - 2.5) * 4 * v;
        disc(g, way, -27 - Math.sin(v * Math.PI) * 6, 0.6, c(ink.water, 0.9, 0.8), 0);
      }
      const q = seeded(14);
      tuft(g, -7, 0.6, 7, 8, q, 0.8, 5);
      flower(g, 10, 0.4, 9, "daisy", q);
    });
  /** An old street lamp that is a stem for ivy now. 86 high. */
  const lampPost = (g: Pen, x: number, y: number, s: number, seed: number) =>
    at(g, x, y, s, () => {
      const iron = c([92, 112, 112], 0.8, 0.52);
      form(g, "M-4.4 0L-3-8L3-8L4.4 0Z", iron, 0.5);
      plate(g, -1.3, -80, 2.6, 73, 0.3, iron, 0.5);
      draw(g, "M0-79C1-86 9-87 15-84", 2.4, line);
      draw(g, "M0-79C1-86 9-87 15-84", 1.5, iron);
      form(g, "M10-83.4L22-80L20-77.4L10-80Z", iron, 0.5);
      ivy(g, -2.4, 0, 4.8, 74, 3, 3.2, seed, { edge: 0.2 });
      const q = seeded(seed);
      for (const [dx, l] of [[3, 13], [7, 8], [12, 11]]) trail(g, dx, -84, l, 2.8, q, 0.8, 0.2);
      // It still comes on by itself when it is dark.
      if (light) return;
      form(g, "M11.4-79.8L19.6-77.4L18.6-76L12-78Z", "#ffeec4", 0);
      glow(g, 15.4, -75, 34, ink.lamp, 0.32);
    });

  // ── Who lives here ──
  /** A deer a long way off. A tree beside it is four times as tall. */
  const deer = (g: Pen, x: number, y: number, s: number, grazes: boolean) =>
    hasAnimals &&
    at(g, x, y, s, () => {
      const coat = c([170, 132, 100], 0.56, 0.44);
      draw(g, "M-7-9L-7.6-4.6L-7 0M-5-9L-4.4-4L-5 0M5-9L5.4-4.4L5 0M7-9.4L7.4-5L8 0", 1.1, coat);
      form(g, "M-9-13C-9-16-5-16 0-15.4C4-15 8-16.4 9.4-14C10-11 8-8.6 5-8.8C1-9-3-8-7-8.4C-9-9-9.4-11-9-13Z", coat, 0);
      if (grazes) {
        form(g, "M7-15.4C11-14.6 13.6-11 14.4-7.4L12-5.8C11-8.2 9-9.4 6.4-9.6Z", coat, 0);
        // The head hangs forward from the neck, its ears up.
        form(g, "M11.8-6.4C12-8.6 14.6-8.8 15.8-7.4L19.4-2.6C19.8-1.4 18.6-.4 17.4-.8L13-3.8C12-4.4 11.6-5.4 11.8-6.4ZM13-7.6L12.8-11.8L15-8.2ZM14.4-8L16.4-11.6L16.4-7Z", coat, 0);
      }
      else form(g, "M6-14C9-16 10.6-20 11-23L12-26L13.6-23.6L17.4-21.4L16.6-19.8L13.6-20C13.4-15 11-11 7.6-9.4Z", coat, 0);
      form(g, "M-9-14.6L-10.6-11.6L-8.4-11Z", white, 0);
    });
  /** A fox asleep, rolled up in its own tail. 34 wide, 14 high. */
  const fox = (g: Pen, x: number, y: number, s: number) =>
    hasAnimals &&
    at(g, x, y, s, () => {
      const [coat, cheek] = [c(ink.fur, 0.86, 0.66), light ? "#fff4e4" : tone(0.7, ink.cream)];
      form(g, "M-15-4C-16-11-7-15.4 2-14.4C12-13.4 17.4-8 16-3.4C15-.2 11 .4 4 .4L-8 .4C-12 .4-14.6-1-15-4Z", coat, 0.6);
      draw(g, "M8-12.4C12.4-9.4 13-5 10.4-1.6", 0.4);
      form(g, "M15.6-5C17-1 12 1 4 .8C-2 .6-6 0-8.6-1.6C-5-4.6 1-4.2 6-3.6C10-3.2 13-3.4 15.6-5Z", coat, 0.5);
      form(g, "M-8.6-1.6C-6.8-3.4-4.4-4-2-4C-3-2.6-3-1-1.8 .3C-4.6 0-7-.6-8.6-1.6Z", cheek, 0.4);
      at(g, -9, -4.6, 1, () => {
        form(g, "M-5-3.6L-4.4-8.6L-1-5.6ZM2.4-5.4L5.6-8L5.4-2.8Z", coat, 0.45);
        form(g, "M-6 0C-6-4.4-3-6.2 .6-6C4.4-5.8 6-3 5.6 0C5 2.4 2 4 .2 4.6C-2 3.8-5.6 2.4-6 0Z", coat, 0.5);
        form(g, "M-5.8 .4C-4 1-2 .8-.4 2.2C1.2 .8 3.4 .9 5.4 .4C4.6 2.6 2 4 .2 4.6C-2 3.8-5.2 2.4-5.8 .4Z", cheek, 0);
        draw(g, "M-3.8-.8q1.2 1 2.4 0M1.4-.8q1.2 1 2.4 0", 0.5);
        disc(g, 0, 4, 0.8, dark, 0);
      }, -0.1);
    });
  /** A hedgehog on its way somewhere, to the right. 17 wide, 10 high. */
  const hedgehog = (g: Pen, x: number, y: number, s: number) =>
    hasAnimals &&
    at(g, x, y, s, () => {
      const spine = close(light ? [122, 100, 82] : [176, 150, 126], 0.92);
      const cream = close([240, 214, 178], 0.95);
      for (const dx of [-3.6, 3.4]) plate(g, dx - 1.3, -1.8, 2.8, 1.8, 0.8, cream, 0.4);
      form(g, "M1.4-6.4C4.4-6.6 6-4.6 8.4-3.4C8.6-1.8 6.4-1 2-1Z", cream, 0.45);
      // Its back is all points.
      form(g, "M2.6-1L-7-1L-8.6-2.4L-7.2-3.2L-8.4-5L-6.6-5.2L-7-7.4L-5-6.8L-4.6-9.2L-2.8-7.8L-1.6-10L-.2-8L1.6-9.6L2-7.4L4-7.8L3.4-5.6C2-4.4 2-2.4 2.6-1Z", spine, 0.5);
      draw(g, "M-4.6-4.4L-5.6-5.6M-1.8-5L-2.6-6.4M-3.2-2.6L-4.4-3.6M.2-3.4L-.8-4.6M-5.6-2.2L-6.6-3", 0.6, light ? cream : dark);
      disc(g, 8.4, -3, 1, dark, 0);
      disc(g, 4.8, -4.2, 0.8, dark, 0);
    });
  /** Two mushrooms. */
  const mushrooms = (g: Pen, x: number, y: number, s: number, q: Rand) => {
    for (const [dx, h] of [[-3, 9], [3.4, 6 + q()]]) {
      plate(g, x + (dx - 1.1) * s, y - h * 0.7 * s, 2.2 * s, h * 0.7 * s, 0.6, close(ink.cream, 0.9), 0.4);
      at(g, x + dx * s, y - h * 0.62 * s, (s * h) / 9, () => {
        form(g, "M-5 0C-5-5.4 5-5.4 5 0C2 1-2 1-5 0Z", light ? c(ink.brick, 0.86) : close(ink.red, 1), 0.5);
        for (const [a, b] of [[-2.2, -1.8], [1, -2.8], [2.8, -1]]) disc(g, a, b, 0.7, white, 0);
      });
    }
  };

  return { streetSign, trafficLight, shelter, rack, bookBox, streetClock, meter, screen, hydrant, lampPost, deer, fox, hedgehog, mushrooms };
}
export type OvergrownCity = ReturnType<typeof overgrownCity>;
