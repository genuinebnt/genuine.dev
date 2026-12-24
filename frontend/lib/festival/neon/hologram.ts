import { TAU, glow, seeded, type Look, type Pen } from "../look";
import type { Signs } from "./signs";

/** The sheet a hologram is drawn on, a part of the scene's own. */
const SHEET = { x: 912, y: 0, w: 200, h: 82 };
/** The light it is in: half its width where it is widest, and how high up that is. */
const LIGHT = { half: 91, at: 43, top: 1 };
/** How far apart the lines are that it is made of. */
const ROW = 2;

/** A projector's light over a roof, and what is shown in it: made of lines, a little unsteady, and only there where the light is. */
export function hologram({ light, dpr }: Look, { ink }: Signs) {
  let sheet: HTMLCanvasElement | undefined;

  /** Throws up from `lens` whatever `draw` draws, in the measures of the sheet. `t` counts seconds of a `period`. */
  return (g: Pen, [x, y]: readonly [number, number], t: number, period: number, draw: (g: Pen) => void) => {
    // The light stands still, and what is in it never leaves it: a cone from the lens, with a ring where it is widest.
    const { half, at, top } = LIGHT;
    const cone = g.createLinearGradient(0, y, 0, top);
    cone.addColorStop(0, `rgba(${ink.cyan},.14)`);
    cone.addColorStop(0.3, `rgba(${ink.cyan},${light ? 0.05 : 0.042})`);
    cone.addColorStop(0.75, `rgba(${ink.cyan},${light ? 0.025 : 0.02})`);
    cone.addColorStop(1, `rgba(${ink.cyan},0)`);
    g.fillStyle = cone;
    // One inside the other, so its sides have no hard edge.
    for (const wide of [half - 9, half - 5, half - 1, half + 3]) {
      g.beginPath();
      g.moveTo(x - 3.4, y);
      g.quadraticCurveTo(x - wide * 0.86, y - 16, x - wide, at);
      g.lineTo(x - wide - 7, top);
      g.lineTo(x + wide + 7, top);
      g.lineTo(x + wide, at);
      g.quadraticCurveTo(x + wide * 0.86, y - 16, x + 3.4, y);
      g.fill();
    }
    g.strokeStyle = `rgba(${ink.cyan},${light ? 0.5 : 0.36})`;
    g.lineWidth = 0.6;
    g.beginPath();
    g.ellipse(x, at + 17, half * 0.86, 6, 0, 0, TAU);
    g.stroke();
    if (!light) glow(g, x, 36, 84, ink.cyan, 0.2);

    sheet ??= Object.assign(document.createElement("canvas"), { width: SHEET.w * dpr, height: SHEET.h * dpr });
    const q = sheet.getContext("2d")!;
    q.setTransform(dpr, 0, 0, dpr, 0, 0);
    q.clearRect(0, 0, SHEET.w, SHEET.h);
    q.save();
    q.translate(-SHEET.x, -SHEET.y);
    q.lineCap = q.lineJoin = "round";
    draw(q);
    q.restore();
    // It is made of lines that climb.
    q.globalCompositeOperation = "destination-out";
    q.fillStyle = "#000";
    const climb = ROW - ((t * 1.5) % ROW);
    for (let y = climb - ROW; y < SHEET.h; y += ROW) q.fillRect(0, y, SHEET.w, ROW * 0.33);
    q.globalCompositeOperation = "source-over";

    // It breathes, and now and then the light breaks up for a moment: strips of it slip to one side.
    const breath = 0.91 + Math.sin(t * 5.1) * 0.03 + Math.sin(t * 1.9) * 0.04;
    const spell = Math.floor(t / 0.09);
    const broken = [6.3, 7.1, 19.4, 31.2, 31.9].some((from) => t % period > from && t % period < from + 0.34);
    const r = seeded(spell + 3);
    let down = 0;
    while (down < SHEET.h) {
      const high = broken ? Math.min(SHEET.h - down, 4 + Math.floor(r() * 5) * ROW) : SHEET.h;
      const slip = broken && r() < 0.4 ? (r() - 0.5) * 16 : 0;
      const strip = (dx: number, alpha: number) => {
        g.globalAlpha = alpha * breath * (broken && r() < 0.14 ? 0.3 : 1);
        g.drawImage(sheet!, 0, down * dpr, SHEET.w * dpr, high * dpr, SHEET.x + dx, SHEET.y + down, SHEET.w, high);
      };
      // A second, paler one beside it, as from a lens that is not quite true.
      strip(slip - 1.3, 0.34);
      strip(slip, 1);
      down += high;
    }
    g.globalAlpha = 1;
  };
}
