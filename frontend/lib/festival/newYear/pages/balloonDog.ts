import { TAU, type Look, type Pen, type Rgb } from "../../look";
import { at, dayOrNight, fill, line } from "../../pen";
import { eyes } from "../../small";

/** The shapes the balloons have, each about 28 wide round its middle. */
export const SHAPES = {
  star: "M0 -15.4 Q1.8 -15.4 2.8 -13 L4.8 -7.4 Q5.4 -5.8 7.2 -5.8 L12.8 -5.4 Q16.8 -4.8 13.8 -1.8 L9.4 2 Q8.2 3 8.6 4.6 L10.2 10.6 Q10.6 14.4 7 12.6 L1.8 9.2 Q0 8.2 -1.8 9.2 L-7 12.6 Q-10.6 14.4 -10.2 10.6 L-8.6 4.6 Q-8.2 3 -9.4 2 L-13.8 -1.8 Q-16.8 -4.8 -12.8 -5.4 L-7.2 -5.8 Q-5.4 -5.8 -4.8 -7.4 L-2.8 -13 Q-1.8 -15.4 0 -15.4 Z",
  moon: "M3.4 -13.6 C-6 -15 -13.4 -8.4 -13.4 0 C-13.4 9 -5.4 15 4 13.2 C7.6 12.4 9.6 10.4 11 8.2 C11.8 6.6 10.6 5.8 9 6.2 C2.4 7.8 -2.8 4.6 -2.8 -1 C-2.8 -5 -.2 -8 4.2 -9.8 C6.6 -11 6.4 -13.2 3.4 -13.6 Z",
  heart: "M0 12.8 C-3 10.4 -14 3.6 -14 -4.6 C-14 -13 -3.6 -14.6 0 -7.2 C3.6 -14.6 14 -13 14 -4.6 C14 3.6 3 10.4 0 12.8 Z",
  fish: "M-16 .4 C-11 -9.6 1 -10.6 7.4 -2 L14 -8.4 Q16.6 -9.6 16 -6.6 L14.4 .4 L16 7.4 Q16.6 10.4 14 9.2 L7.4 2.8 C1 11.4 -11 10.4 -16 .4 Z",
} as const;

/** What the balloons' two pictures have in common: the balloons, and the small dog that looks up at them. */
export function balloonDog(look: Look) {
  const { light, tone } = look;
  const pick = dayOrNight(look);
  const [coat, patch, dark] = [pick("#f1e4d3", "#cfc5b8"), pick("#b9805a", "#94664a"), pick("#33303a", "#1a1920")];
  const shade = pick("#dcc8b1", "#a89f98");

  /** A foil balloon of that shape round 0, 0, tied where its string begins at 0, `low`. */
  const foil = (g: Pen, shape: keyof typeof SHAPES, ink: Rgb, low: number) => {
    const outline = new Path2D(SHAPES[shape]);
    fill(g, tone(light ? 0.98 : 0.5, ink), `M-2 ${low + 2.6} L0 ${low - 1} L2 ${low + 2.6} Z`);
    g.fillStyle = tone(light ? 0.8 : 0.78, ink);
    g.fill(outline);
    g.save();
    g.clip(outline);
    fill(g, pick("rgba(60,40,70,.13)", "rgba(8,10,24,.26)"), "M20 -20 C10 -6 8 8 -16 11 V20 H20 Z");
    line(g, pick("rgba(255,255,255,.75)", "rgba(255,255,255,.4)"), 2, shape === "fish" ? "M-10 -2.6 Q-6.4 -5.6 -2 -5.4" : shape === "moon" ? "M-9.8 -3 Q-8.4 -8 -4 -10" : shape === "star" ? "M-3 -6.4 L-1.4 -10" : "M-10 -5 Q-9.6 -8.4 -6.4 -9");
    g.restore();
    g.strokeStyle = tone(light ? 0.98 : 0.52, ink);
    g.lineWidth = 0.7;
    g.stroke(outline);
    if (shape === "fish") {
      fill(g, dark, "M-11.4 -1 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0");
      line(g, tone(light ? 0.98 : 0.52, ink), 0.7, "M-5.4 -4.4 Q-2.6 0 -5.4 5");
    }
  };

  /** Its head round 0, 0, seen from the left and turned by `up`: at 0 it looks straight ahead. `ear` lets the ear fly. */
  const head = (g: Pen, up: number, open: number, ear = 0) => at(g, 0, 0, up, 1, () => {
    fill(g, coat, "M8.6 -2 C9 -9 3 -12 -3 -11 C-6.6 -10.4 -8.4 -7.4 -9.4 -4 C-12.4 -3.8 -17.4 -3.4 -18 0 C-18.4 3.4 -14 5.6 -9.4 5.8 C-4 8.6 8 7.6 8.6 -2 Z");
    fill(g, patch, "M8.6 -2 C9 -9 3 -12 -3 -11 C-3.4 -7 -1.6 -3.4 2 -2 C4.6 -1 7.4 -.6 8.6 -2 Z");
    line(g, dark, 0.8, "M-15.6 3.4 Q-11 5 -7.4 1.8");
    fill(g, dark, "M-19.6 -2 a2.5 2.1 0 1 0 5 0 a2.5 2.1 0 1 0 -5 0");
    eyes(g, [[-5.4, -4.4]], 1.7, open, dark);
    at(g, 3.4, -7.4, -0.12 - ear, 1, () => fill(g, pick("#9a6644", "#76503a"), "M-3.4 -1 C-1 -3.4 5.4 -2.6 7.6 3 C9.4 8 8.4 14 5.4 14.4 C1.6 14.6 -2.6 6 -3.4 -1 Z"));
  });
  /** A wagging tail whose root is at 0, 0. */
  const tail = (g: Pen, wag: number) => at(g, 0, 0, wag, 1, () => line(g, coat, 4, "M0 0 C5 -1 8 -5 7.4 -11"));
  const collar = (g: Pen, ink: Rgb, path: string) => line(g, tone(light ? 0.88 : 0.78, ink), 2.6, path);
  const string = (g: Pen, path: string) => line(g, pick("#8f8a9c", "#8d8a9c"), 0.6, path);
  return { foil, head, tail, collar, string, coat, shade, patch };
}

/** How far something sways that goes to and fro `rounds` times a minute. */
export const sways = (t: number, rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
