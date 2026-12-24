import { TAU, seeded, smooth, type Look, type Pen, type Rgb } from "./look";

/**
 * The scene at the top right of Home is drawn on a sheet 1440 wide and set against the window's right edge. Only this
 * part of the sheet has a canvas; left of it stands the headline.
 */
export const SCENE = { sheet: 1440, left: 700, width: 740, height: 300 } as const;

/** What the scenes share: a sheet of their own to draw on, and the sky. */
export function backdrop(look: Look) {
  const { light, tone, ground, dpr, hour } = look;

  /** Draws on a sheet of its own, for a part that is faded or cut before it goes into the scene. */
  const aside = (draw: (g: Pen) => void): HTMLCanvasElement => {
    const sheet = document.createElement("canvas");
    sheet.width = SCENE.width * dpr;
    sheet.height = SCENE.height * dpr;
    const g = sheet.getContext("2d")!;
    g.scale(dpr, dpr);
    g.translate(-SCENE.left, 0);
    g.lineCap = g.lineJoin = "round";
    draw(g);
    return sheet;
  };
  const stamp = (g: Pen, sheet: HTMLCanvasElement) => g.drawImage(sheet, SCENE.left, 0, SCENE.width, SCENE.height);

  /** Everything already on `g` fades out towards the headline, from `to` leftwards to `from`. */
  const fadeLeft = (g: Pen, from: number, to: number) => {
    g.globalCompositeOperation = "destination-in";
    const mask = g.createLinearGradient(from, 0, to, 0);
    for (let i = 0; i <= 10; i++) mask.addColorStop(i / 10, `rgba(0,0,0,${smooth(i / 10)})`);
    g.fillStyle = mask;
    g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
    g.globalCompositeOperation = "source-over";
  };

  /** A daytime sky: strongest at the top, gone before it reaches the headline. */
  const sky = (ink: Rgb, amount: number) =>
    aside((g) => {
      const wash = g.createLinearGradient(0, 0, 0, 215);
      wash.addColorStop(0, tone(amount, ink));
      wash.addColorStop(0.55, tone(amount * 0.55, ink));
      wash.addColorStop(1, ground);
      g.fillStyle = wash;
      g.fillRect(SCENE.left, 0, SCENE.width, 215);
      fadeLeft(g, 740, 1080);
    });

  const cloud = (g: Pen, x: number, y: number, w: number, alpha = 0.85) => {
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    for (const [a, b, R] of [
      [0, 0, 0.2],
      [0.2, -0.1, 0.26],
      [0.46, -0.05, 0.22],
      [0.68, 0.02, 0.16],
      [-0.2, 0.05, 0.13],
    ]) {
      g.beginPath();
      g.ellipse(x + a * w, y + b * w, R * w, R * w * 0.52, 0, 0, TAU);
      g.fill();
    }
  };

  const stars = (g: Pen, count: number) => {
    const rnd = seeded(71);
    // A coloured sky is too bright for most of them.
    const out = Math.round(count * (1 - 0.7 * hour.warm));
    for (let i = 0; i < out; i++) {
      const x = 790 + rnd() * 620;
      const y = 4 + rnd() * 96;
      g.fillStyle = tone(0.6);
      g.globalAlpha = 0.2 + rnd() * 0.5;
      g.beginPath();
      g.arc(x, y, 0.4 + rnd() * 0.45, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** Daytime haze by day, night mist by night, in a level band around `y`. */
  const mist = (g: Pen, y: number, h: number, alpha: number) => {
    const ink = light ? "240,245,250" : "16,22,34";
    const band = g.createLinearGradient(0, y - h, 0, y + h);
    band.addColorStop(0, `rgba(${ink},0)`);
    band.addColorStop(0.5, `rgba(${ink},${alpha})`);
    band.addColorStop(1, `rgba(${ink},0)`);
    g.fillStyle = band;
    g.fillRect(760, y - h, SCENE.sheet, h * 2);
  };

  return { aside, stamp, fadeLeft, sky, cloud, stars, mist };
}
