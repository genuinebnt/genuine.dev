import type { Kit } from "../kit";
import { TAU, type Pen, type Rgb } from "../look";
import { BLUED, BRASS, ENAMEL, IRON, RUBY, SERIF, SLATE, STONE, VERDIGRIS, WOOD, n, type ClockThings } from "./things";

/** How a tram is drawn: which side of the air it is on, what it is called, where it goes, and how far it has rolled, in its own pixels. */
export type Tram = { k: Kit; away?: number; paint?: Rgb; name?: string; to?: string; rolled?: number };

const MONO = "700 {} ui-monospace, monospace";

/** The trams run on a spring. Ten pixels to a metre, the rail at y 0, and they go to the left. */
export function clockTrams(things: ClockThings) {
  const { light, pick, hue, lit, glass, metal, shine, wheel, jewel, windingKey } = things;
  /** Coach paint is kept clean, so it takes more of the lamplight. */
  const coach = (paint: Rgb, away: number) => hue(light ? paint : paint.map((v) => Math.min(255, v * 1.3)), away, 0.06);

  const roadWheel = (g: Pen, { k, away = 0, rolled = 0 }: Tram, x: number, r: number) => {
    k.disc(g, x, -r, r, hue(IRON, away), 0.45);
    k.disc(g, x, -r, r * 0.7, hue(STONE, away, 0.1), 0.3);
    k.at(g, x, -r, r * 0.7, () => k.draw(g, "M-1 0L1 0M0-1L0 1M-.7-.7L.7 .7M-.7 .7L.7-.7", 0.13), -rolled / r);
  };
  /** The car with the mainspring: the reader sees it unwind, and the key on the roof goes round. 48 long, 34 high without the key. */
  const springCar = (g: Pen, tram: Tram) => {
    const { k, away = 0, paint = RUBY, rolled = 0 } = tram;
    const colour = coach(paint, away);
    const [iron, brass] = [hue(IRON, away), away ? hue(BRASS, away) : metal.brass];
    for (const x of [-16, 16]) roadWheel(g, tram, x, 4.2);
    // The cog between them holds on to the rack in the road.
    wheel(g, k, 0, -3.4, { teeth: 10, m: 0.7, turn: -rolled / 3.5, colour: brass, width: 0.35 });
    k.plate(g, -24, -11.4, 47, 3.4, 0.5, colour, 0.5);
    k.plate(g, -26, -11.2, 2.2, 3.4, 0.5, iron, 0.4);
    k.form(g, "M-23.4-8L-25.6-2.6L-22.2-2.6L-20-8Z", iron, 0.4);
    if (away < 0.5) windingKey(g, k, -8, -30.6, 0.86, rolled / 26);
    k.form(g, "M-23-11.4L-23-20C-23-27-19-31-13-31L6-31L6-11.4Z", colour, 0.55);
    k.form(g, "M-24-19.4C-24-27.6-19.6-32-13-32L6-32L6-30L-13-30C-18.4-30-22-26.4-22-19.4Z", hue(ENAMEL, away), 0.4);
    // The spring in its barrel, behind glass.
    k.disc(g, -8, -20.6, 8.2, brass, 0.45);
    k.disc(g, -8, -20.6, 7, pick(hue(ENAMEL, away, 0.04), "rgb(86,66,48)"), 0.3);
    k.at(g, -8, -20.6, 1, () => {
      wheel(g, k, 0, 0, { teeth: 22, m: 0.52, arms: 0, colour: brass, width: 0.25 });
      k.disc(g, 0, 0, 4.4, pick(hue(ENAMEL, away, 0.1), "rgb(104,80,56)"), 0.25);
      g.beginPath();
      for (let a = 0; a < TAU * 3.4; a += 0.3) g.lineTo(Math.cos(a) * (0.9 + a * 0.15), Math.sin(a) * (0.9 + a * 0.15));
      g.strokeStyle = hue(BLUED, away);
      g.lineWidth = 0.6;
      g.stroke();
    }, -rolled / 60);
    jewel(g, k, -8, -20.6, 1.5, away ? hue(RUBY, away) : metal.ruby);
    // The cab, open at the side.
    k.plate(g, 7, -31, 14.4, 12, 0.4, glass(0, hue(SLATE, away, 0.2), lit(0.6), away), 0.45);
    if (away < 0.2) {
      k.form(g, "M11-19.6C11-24.6 12.4-25.6 14.4-25.6C16.4-25.6 17.6-24.6 17.6-19.6Z", hue(SLATE, away, 0.4), 0.35);
      k.disc(g, 14, -27.6, 1.9, pick("rgb(226,186,162)", "rgb(170,128,100)"), 0.35);
      k.form(g, "M11.4-28.2C11.8-30.2 15.8-30.6 16.2-28.4Z", hue(IRON, away, 0.2), 0.3);
    }
    k.plate(g, 6, -20, 16, 12, 0.6, colour, 0.5);
    k.plate(g, 8, -18.2, 12, 7.6, 0.5, "rgba(0,0,0,0)", 0.35);
    for (const x of [6, 20.4]) k.plate(g, x, -32, 1.6, 13, 0.2, colour, 0.35);
    k.form(g, "M3.6-31.6C6-34 22-34 24.6-31.6Z", hue(SLATE, away), 0.5);
    k.disc(g, -23.6, -15, 1.6, glass(0, hue(ENAMEL, away), lit(1)), 0.35);
    shine(g, -26, -15, 20, 0.4 * (1 - away), 0);
  };
  /** The carriage behind it, 86 long and 37 high. */
  const carriage = (g: Pen, tram: Tram) => {
    const { k, away = 0, paint = RUBY, name, to } = tram;
    const colour = coach(paint, away);
    const [iron, brass] = [hue(IRON, away), hue(BRASS, away)];
    for (const x of [-25, -17, 17, 25]) roadWheel(g, tram, x, 3.4);
    for (const s of [-1, 1]) {
      k.plate(g, s * 21 - 6, -5.6, 12, 2, 0.4, iron, 0.35);
      k.plate(g, s * 38 - 2.4, -4, 4.8, 1, 0.2, hue(WOOD, away), 0.35);
      k.draw(g, `M${s * 38} -8l0 4`, 0.6);
    }
    k.plate(g, -41, -8.4, 82, 2.2, 0.4, iron, 0.4);
    k.plate(g, -33.6, -30, 67.2, 22, 0.8, hue(ENAMEL, away), 0.55);
    k.plate(g, -33.6, -18, 67.2, 9.8, 0.4, colour, 0.45);
    k.draw(g, "M-32-16.6L32-16.6M-32-9.8L32-9.8", 0.4, light ? "rgba(255,240,206,.75)" : brass);
    for (let i = 0; i < 6; i++) {
      const x = -31.4 + i * 10.6;
      k.plate(g, x, -28.2, 9.4, 8.8, 1, glass(i * 34, hue(SLATE, away, 0.02), lit(0.92 - away * 0.3), away), 0.45);
      if (away < 0.2 && (i === 1 || i > 3)) {
        // Three who have a seat.
        const who = pick(hue(IRON, 0.1, 0.1), "rgb(98,70,52)");
        k.form(g, `M${n(x + 1.8)}-19.6C${n(x + 1.8)}-22.6 ${n(x + 7)}-22.6 ${n(x + 7)}-19.6Z`, who, 0);
        k.disc(g, x + (i === 4 ? 5 : 4.4), -23.8, 1.5, who, 0);
      } else if (light) k.draw(g, `M${n(x + 2)}-20.4l3-4.6`, 0.5, "rgba(255,255,255,.5)");
      k.draw(g, `M${n(x)}-25.8l9.4 0`, 0.35, hue(ENAMEL, away));
    }
    for (const s of [-1, 1]) {
      k.draw(g, `M${s * 40.4} -8L${s * 40.4} -30.4`, 0.8, brass);
      k.draw(g, `M${s * 34} -17.6L${s * 40.4} -17.6M${s * 36} -17.4l0 9M${s * 38.2} -17.4l0 9`, 0.45);
    }
    k.form(g, "M-43-30C-42-32.6-38-33-34-33L34-33C38-33 42-32.6 43-30Z", hue(SLATE, away), 0.55);
    k.form(g, "M-27-33L-26-35.6L26-35.6L27-33Z", hue(ENAMEL, away, 0.1), 0.4);
    k.plate(g, -28, -36.8, 56, 1.6, 0.8, hue(SLATE, away), 0.4);
    if (to) {
      k.draw(g, "M-9-36.6l0-2M9-36.6l0-2", 0.7);
      k.plate(g, -12.5, -46, 25, 8, 0.6, pick(hue(BLUED, away, 0.1), "rgb(26,30,42)"), 0.5);
      k.label(g, to, 0, -41.8, 6.4, pick("#fff6dc", "rgb(255,220,150)"), MONO);
    }
    if (name) k.label(g, name, 0, -13.2, 6, pick("#fffdf4", "rgb(244,232,206)"), SERIF);
  };
  /** Both together, 140 long, with the middle of the coupling at 0. */
  const tram = (g: Pen, how: Tram) => {
    how.k.draw(g, "M-6-7.4L10-7.4", 1.2, hue(IRON, how.away));
    how.k.at(g, -28, 0, 1, () => springCar(g, how));
    how.k.at(g, 43, 0, 1, () => carriage(g, how));
  };

  /** The stop: a board that says to the second when the tram leaves, and a bench below it. From -26 to 26, 55 high. */
  const stop = (g: Pen, k: Kit) => {
    const iron = hue(IRON);
    for (const x of [-25, 25]) {
      k.plate(g, x - 1.1, -52, 2.2, 52, 0.4, iron, 0.4);
      k.plate(g, x - 2.4, -2, 4.8, 2, 0.4, iron, 0.4);
      k.disc(g, x, -53.4, 1.6, metal.brass, 0.4);
    }
    shine(g, 0, -37, 34, 0.24);
    k.plate(g, -23.9, -50.4, 47.8, 7.4, 0.3, hue(VERDIGRIS, 0, 0.18), 0.45);
    k.label(g, "tock → UTC", 0, -46.6, 5.4, pick("#fbf5e2", "rgb(240,224,184)"), "600 {} ui-monospace, monospace");
    k.plate(g, -23.9, -43, 47.8, 13.6, 0.3, pick("rgb(66,76,98)", "rgb(22,26,38)"), 0.5);
    [..."23:59:60"].forEach((sign, i) => {
      const x = (i - 3.5) * 5.5;
      if (sign !== ":") k.plate(g, x - 2.5, -41.4, 5, 10.4, 0.5, pick("rgb(84,95,120)", "rgb(38,43,58)"), 0.25);
      k.label(g, sign, x, -36.2, 8.2, pick("#fffbea", "rgb(255,224,160)"), MONO);
      if (sign !== ":") k.draw(g, `M${n(x - 2.5)}-36.2l5 0`, 0.3, pick("rgb(66,76,98)", "rgb(22,26,38)"));
    });
    for (const x of [-14, 14]) k.draw(g, `M${x}-7L${x - 1} 0M${x + 4}-7L${x + 5} 0M${n(x - 0.6)}-7L${n(x - 1.6)}-15`, 0.9, iron);
    k.plate(g, -18, -8.4, 38, 1.7, 0.3, hue(WOOD), 0.4);
    for (const y of [-15, -12.2]) k.plate(g, -18, y, 38, 1.7, 0.3, hue(WOOD), 0.4);
    k.plate(g, 8, -14.6, 9, 6.2, 0.7, pick(hue(WOOD, 0, 0.22), "rgb(108,78,58)"), 0.4);
    k.draw(g, "M9.6-14.6l0 6.2M15.4-14.6l0 6.2M11-14.6C11-16.6 14-16.6 14-14.6", 0.5);
  };
  return { springCar, tram, stop };
}
export type ClockTrams = ReturnType<typeof clockTrams>;
