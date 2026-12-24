import { TAU, glow, haze, type Look, type Pen, type Rgb } from "../look";
import { neonInks } from "./inks";

export type Sign = {
  /** The middle of the sign. */
  x: number;
  y: number;
  /** `tall` has its characters one under the other, `flat` side by side, `round` in a ring, `bare` has no box. */
  kind: "tall" | "flat" | "round" | "bare";
  says: string;
  ink: "pink" | "cyan" | "amber" | "lime" | "violet";
  /** Height of a character. */
  size: number;
};

/** Neon tubes. What the signs say is code, so nothing here is anybody's shop or brand. */
export function signs(look: Look) {
  const { light, tone, ground, isLit } = look;
  const ink = neonInks(look);
  const box = light ? tone(0.86, [44, 42, 70]) : tone(0.05, ink.wall);

  /** Draws a stroke, or text, the way a tube looks: its light, its colour, and white where it is hottest. */
  const tube = (g: Pen, colour: Rgb, on: number, width: number, draw: () => void) => {
    g.lineCap = g.lineJoin = "round";
    if (on > 0) {
      g.globalAlpha = on;
      g.strokeStyle = `rgba(${colour},${light ? 0.16 : 0.26})`;
      g.lineWidth = width * 4.6;
      draw();
      g.strokeStyle = `rgb(${colour})`;
      g.lineWidth = width * 1.5;
      draw();
      g.strokeStyle = light ? `rgba(255,255,255,.55)` : `rgba(255,255,255,.82)`;
      g.lineWidth = width * 0.55;
      draw();
      g.globalAlpha = 1;
    }
    if (on < 1) {
      g.globalAlpha = 1 - on;
      g.strokeStyle = tone(light ? 0.42 : 0.3, ink.wall);
      g.lineWidth = width;
      draw();
      g.globalAlpha = 1;
    }
  };

  /** On a dark box they are pale with their light round them; straight on a pale wall they are plain ink. */
  const letters = (g: Pen, says: string, x: number, y: number, size: number, colour: Rgb, on: number, behind: "box" | "wall" = "box") => {
    const isPlain = light && behind === "wall";
    g.font = `700 ${size}px ui-monospace, "SF Mono", Menlo, monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (on > 0) {
      g.globalAlpha = on;
      g.lineJoin = "round";
      g.strokeStyle = `rgba(${colour},${light ? 0.2 : 0.3})`;
      g.lineWidth = size * 0.34;
      if (!isPlain) g.strokeText(says, x, y);
      g.fillStyle = isPlain ? `rgb(${colour})` : light ? `rgb(${colour.map((v) => Math.round(v + (255 - v) * 0.42))})` : `rgb(${colour.map((v) => Math.round(v + (255 - v) * 0.5))})`;
      g.fillText(says, x, y);
    }
    if (on < 1) {
      g.globalAlpha = 1 - on;
      g.fillStyle = tone(light ? 0.5 : 0.34, ink.wall);
      g.fillText(says, x, y);
    }
    g.globalAlpha = 1;
  };

  /** One sign; `on` from 0 to 1 is how brightly it burns. */
  const sign = (g: Pen, { x, y, kind, says, ink: name, size }: Sign, on: number) => {
    const colour = ink[name];
    const count = says.length;
    const w = kind === "tall" ? size * 1.36 : kind === "round" ? size * 2.1 : count * size * 0.62 + size * 0.8;
    const h = kind === "tall" ? count * size * 1.02 + size * 0.6 : kind === "round" ? w : size * 1.5;
    if (on && isLit(x)) {
      // By day's look the light keeps close to the sign: spread over pale houses it is a stain.
      if (light) haze(g, x, y, w * 0.55 + 3, h * 0.55 + 3, 0, `rgb(${colour.join()})`, 0.3 * on);
      else glow(g, x, y, Math.max(w, h) * 1.25, colour, 0.34 * on);
    }
    const outline = () => {
      g.beginPath();
      if (kind === "round") g.arc(x, y, w / 2 - 0.7, 0, TAU);
      else g.roundRect(x - w / 2 + 0.7, y - h / 2 + 0.7, w - 1.4, h - 1.4, 1.1);
      g.stroke();
    };
    if (kind !== "bare") {
      g.fillStyle = box;
      g.beginPath();
      if (kind === "round") g.arc(x, y, w / 2, 0, TAU);
      else g.roundRect(x - w / 2, y - h / 2, w, h, 1.4);
      g.fill();
      tube(g, colour, on, 0.55, outline);
    }
    if (kind === "tall") [...says].forEach((letter, i) => letters(g, letter, x, y + (i - (count - 1) / 2) * size * 1.02, size, colour, on));
    else letters(g, says, x, y + size * 0.04, size, colour, on, kind === "bare" ? "wall" : "box");
  };

  return { ink, tube, letters, sign, box, ground };
}
export type Signs = ReturnType<typeof signs>;
