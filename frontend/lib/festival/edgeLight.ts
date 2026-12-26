import type { Pen, Rgb } from "./look";

/** The light somebody stands in: `lamp` is on the edge that looks to it, `dark` lies on the other side. It comes from the right, or from the left with `side` -1. */
export type EdgeLight = { lamp: Rgb; dark: Rgb; side?: 1 | -1; /** How wide the lit edge is, in units. */ wide?: number; /** How strong the edge, the dark side and the light over all of it are. */ edge?: number; shade?: number; wash?: number };

const rgba = (colour: Rgb, alpha: number) => `rgba(${colour.map(Math.round)},${alpha})`;

/**
 * Lets things stand in a light: `content` is drawn on a sheet of its own first, because only there it has an edge. The box is what it needs of
 * the picture, in units. Whoever draws a picture makes this once and keeps it, for its two sheets are used again and again.
 */
export function edgeLight() {
  const sheets = [0, 1].map(() => document.createElement("canvas"));
  return (g: Pen, [x, y, w, h]: readonly [x: number, y: number, w: number, h: number], content: (g: Pen) => void, { lamp, dark, side = 1, wide = 1, edge = 0.95, shade = 0.5, wash = 0.22 }: EdgeLight) => {
    const { a, d, e, f } = g.getTransform();
    const [left, top] = [Math.floor(x * a + e), Math.floor(y * d + f)];
    const [across, down] = [Math.ceil(w * a) + 1, Math.ceil(h * d) + 1];
    const [figure, rim] = sheets.map((sheet) => {
      if (sheet.width !== across || sheet.height !== down) Object.assign(sheet, { width: across, height: down });
      const pen = sheet.getContext("2d")!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = "source-over";
      pen.clearRect(0, 0, across, down);
      return pen;
    });
    figure.lineCap = figure.lineJoin = "round";
    figure.setTransform(a, 0, 0, d, e - left, f - top);
    content(figure);
    figure.setTransform(1, 0, 0, 1, 0, 0);
    // What is left of it when it is cut out of itself, a little to the side, is its edge.
    rim.drawImage(sheets[0], 0, 0);
    rim.globalCompositeOperation = "destination-out";
    rim.drawImage(sheets[0], -side * wide * a, wide * 0.5 * a);
    rim.globalCompositeOperation = "source-in";
    rim.fillStyle = rgba(lamp, edge);
    rim.fillRect(0, 0, across, down);
    const G = figure.createLinearGradient(side > 0 ? 0 : across, 0, side > 0 ? across : 0, 0);
    G.addColorStop(0, rgba(dark, shade));
    G.addColorStop(0.55, rgba(dark, shade * 0.4));
    G.addColorStop(1, rgba(lamp, wash));
    figure.globalCompositeOperation = "source-atop";
    figure.fillStyle = G;
    figure.fillRect(0, 0, across, down);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const sheet of sheets) g.drawImage(sheet, left, top);
    g.restore();
  };
}
