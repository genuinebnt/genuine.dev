import type { Alive } from "../alive";
import { TAU, glow, type Look, type Pen } from "../look";
import { megacityIcon } from "./icon";
import type { Town } from "./town";

/** On the roof of the living block, where nobody parks. */
const YARD = { x: 1352, y: 122.4 };
/** The window of the secret: one home on the front of the low wing. */
const WINDOW = { x: 1219.6, y: 130.6, w: 18.2, h: 10.2 };

/** Somebody builds a rocket on the roof out of what the city throws away, a piece a week. And behind one dark window a cursor blinks. */
export function megaAlive({ look, light, ink, c, box, shine, people, homes, pens }: Town): Alive {
  const { isLit }: Look = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const white = c(ink.cloth, 0.98, 0.84);
  const iron = c(ink.line, 0.8, 0.6);

  /** As much of the rocket as there is by then: 27 high when it is finished, on legs of its own. */
  const rocket = (g: Pen, chapter: number) => {
    const isPainted = chapter > 7;
    const hull = (n: number) => (isPainted ? white : c([ink.steel, ink.rust, ink.cyan, ink.steel][n], 0.8, 0.6));
    form(g, "M-2.2-2.4L2.2-2.4L3-.4L-3-.4Z", c(ink.line, 0.86, 0.36), 0.35);
    if (chapter > 2) for (const side of [-1, 1]) form(g, `M${side * 3.4}-8L${side * 6.8}-1L${side * 6.4} 0L${side * 3.4}-2.6Z`, isPainted ? c(ink.red, 0.92, 0.8) : c(ink.rust, 0.8, 0.6), 0.35);
    if (chapter > 1) box(g, -3.6, -8.4, 7.2, 6, hull(0));
    if (chapter > 3) box(g, -3.6, -14.2, 7.2, 5.6, hull(1));
    if (chapter > 4) box(g, -3.6, -19.8, 7.2, 5.4, hull(2));
    if (chapter > 5) form(g, "M-3.6-20C-3.4-24-1.6-26.6 0-27.6C1.6-26.6 3.4-24 3.6-20Z", isPainted ? c(ink.red, 0.92, 0.8) : hull(3), 0.35);
    if (chapter > 1) draw(g, `M-3.6-2.4L-3.6-${[0, 0, 8.4, 8.4, 14.2, 19.8][Math.min(5, chapter)]}M3.6-2.4L3.6-${[0, 0, 8.4, 8.4, 14.2, 19.8][Math.min(5, chapter)]}`, 0.4);
    if (chapter > 6) {
      disc(g, 0, -16.6, 1.7, light || !isLit(5) ? c(ink.cyan, 0.9, 0.6) : `rgb(${ink.lamp})`, 0.4);
      if (!light && isLit(5)) glow(g, 0, -16.6, 7, ink.lamp, 0.6);
    }
    if (isPainted) box(g, -3.6, -11, 7.2, 1.5, c(ink.red, 0.92, 0.8));
  };
  const launch: Alive["tale"]["draw"] = (g, chapter) => at(g, YARD.x, YARD.y, 1, () => {
    const isGone = chapter > 10;
    disc(g, 0, 0, 9, shine(isGone ? [20, 14, 16] : ink.line, isGone ? 0.5 : 0.24), 0, 1.3);
    /** Fire lights the floor under it, and no wall that stands below that. */
    const onFloor = (r: number, tint: readonly [number, number, number], k: number) => {
      g.save();
      g.beginPath();
      g.rect(-r, -r, 2 * r, r + 1.6);
      g.clip();
      g.scale(1, 0.36);
      glow(g, 0, -2, r, tint, k);
      g.restore();
    };
    if (isGone) {
      // It flew. The trail it left goes up past everybody's windows, already bent by the wind, and it is still seen at the end of it.
      const up = YARD.y - 15;
      const way = (u: number) => [Math.sin(u * 2.3) * 9 - u * u * 3, -2 - (up - 2) * u] as const;
      const trail = g.createLinearGradient(0, -up, 0, 2);
      const [thin, thick] = light ? [[250, 252, 255], [204, 216, 232]] : [[255, 226, 196], [150, 140, 168]];
      trail.addColorStop(0, `rgba(${thin},.95)`);
      trail.addColorStop(0.5, `rgba(${thin.map((v, i) => Math.round((v + thick[i]) / 2))},.8)`);
      trail.addColorStop(1, `rgba(${thick},.9)`);
      g.fillStyle = trail;
      g.beginPath();
      for (let i = 0; i <= 46; i++) {
        const u = i / 46;
        const [x, y] = way(u);
        const r = 0.7 + (1 - u) ** 1.6 * 4.4 * (0.8 + 0.2 * Math.sin(i * 2.6));
        const aside = Math.sin(i * 1.7) * (1 - u) * 1.6;
        g.moveTo(x + aside + r, y);
        g.arc(x + aside, y, r, 0, TAU);
      }
      // What came down first rolls away over the roof.
      for (const [x, r] of [[-17, 1.6], [-13.4, 2.5], [-9, 3.2], [-4.4, 3.8], [0, 4], [4.6, 3.7], [9, 3.1], [13, 2.4], [16.4, 1.5]]) (g.moveTo(x + r, -r * 0.6), g.arc(x, -r * 0.6, r, 0, TAU));
      g.fill();
      const core = g.createLinearGradient(0, -up, 0, -up * 0.45);
      core.addColorStop(0, "rgba(255,196,96,1)");
      core.addColorStop(1, "rgba(255,150,70,0)");
      const pts = Array.from({ length: 12 }, (_, i) => way(1 - i * 0.045).map((v) => v.toFixed(1)).join(" "));
      draw(g, `M${pts.join("L")}`, 0.9, core);
      const [rx, ry] = way(1);
      glow(g, rx, ry, light ? 8 : 15, [255, 206, 120], 0.95);
      form(g, `M${rx - 0.9} ${ry}L${rx - 0.9} ${ry - 3}Q${rx} ${ry - 5.4} ${rx + 0.9} ${ry - 3}L${rx + 0.9} ${ry}Z`, white, 0.3);
      box(g, rx - 0.5, ry, 1, 1.8, light ? `rgb(${ink.glare})` : "#fff2c8");
      if (!light) onFloor(24, [255, 150, 80], 0.5);
    } else rocket(g, chapter);
    if (chapter > 1 && chapter < 10) {
      // The scaffold is as high as the work.
      const top = [0, 0, 9, 12, 16, 21, 27, 27, 27, 27][chapter];
      let d = `M6 0L6-${top}M10.4 0L10.4-${top}`;
      for (let y = 3.4; y < top; y += 4.4) d += `M4.4-${y}L10.4-${y}M6-${y}L10.4-${Math.min(top, y + 4.4)}`;
      draw(g, d, 0.5, c(ink.sign, 0.9, 0.74));
      somebody(g, 8.2, -Math.max(0, Math.floor((top - 6) / 4.4) * 4.4 + 3.4), -6.4, { coat: ink.red, legs: ink.steel, hat: "helmet" }, { near: 1.2 });
    } else if (!isGone) somebody(g, chapter > 9 ? 25.8 : 8.6, 0, -6.4, { coat: ink.red, legs: ink.steel, hat: "helmet" }, { near: chapter === 1 ? 0.2 : 1 });
    if (chapter < 9) for (const [x, w, h, tint] of [[-13, 4.4, 3, ink.rust], [-9.6, 3, 2, ink.steel], [-12.4, 3, 5, ink.cyan]] as const) box(g, x, -h, w, Math.min(h, 2.6), c(tint, 0.84, 0.6));
    if (chapter === 0) form(g, "M3.4-5L6.4-5.6L6.8-2.8L3.8-2.2Z", c(ink.cyan, 0.7, 0.7), 0.3);
    // In the end the whole block has come up to see it.
    if (chapter > 8) for (const [x, s, coat] of [[-19, 6, ink.sign], [-16, 6.4, ink.violet], [-22.6, 5, ink.green], [16, -6, ink.cyan], [19.4, -5, ink.sign], [22.4, -6.4, ink.rust]] as const) somebody(g, x, 0.4, s, { coat, legs: ink.steel }, { near: isGone ? 1.9 : 0.3, far: isGone ? 1.7 : 0.1 });
    if (isGone) {
      somebody(g, 25.8, 0.4, -6.4, { coat: ink.red, legs: ink.steel }, { near: 2.3, far: 2.1 });
      // Caps go up with it, and one helmet.
      for (const [x, y, tint, turn] of [[-20.6, -12.4, ink.violet, 0.2], [-15, -14.6, ink.sign, -0.3], [18.4, -13, ink.cyan, 0.3], [25, -15.4, ink.sign, -0.2]] as const) at(g, x, y, 1, () => form(g, "M-1.5 0C-1.4-1.7 1.2-1.7 1.3 0L2.4.3L-1.5.3Z", c(tint, 0.95, 0.86), 0.2), turn);
    }
    if (chapter === 10) {
      // The engine is lit: one low cloud, and everybody has stepped back from it.
      g.fillStyle = light ? "rgba(226,234,244,.95)" : "rgba(176,164,186,.8)";
      g.beginPath();
      for (const [x, r] of [[-12, 1.5], [-9, 2.4], [-5.4, 3], [5.4, 3], [9, 2.4], [12, 1.5], [0, 2]]) (g.moveTo(x + r, -r * 0.6), g.arc(x, -r * 0.6, r, 0, TAU));
      g.fill();
      onFloor(13, [255, 176, 90], 0.9);
    }
  });

  const window: Alive["secret"]["draw"] = (g, found) => {
    const { x, y, w, h } = WINDOW;
    const night = "rgb(8,12,20)";
    if (!found) {
      // The only home with its lamps off and something on.
      box(g, x, y, w, h, light ? c(ink.line, 0.92) : night);
      if (!light) {
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        glow(g, x + 6, y + 3.6, 8, ink.green, 0.6);
        g.restore();
      }
      draw(g, `M${x + 3} ${y + 1.8}l2 1.6l-2 1.6`, 0.8, `rgb(${light ? [96, 220, 140] : ink.green})`);
      box(g, x + 6.4, y + 4.3, 3.4, 1, `rgb(${light ? [96, 220, 140] : ink.green})`);
      return rail(g);
    }
    box(g, x, y, w, h, light ? "rgb(196,236,240)" : "rgb(22,66,80)");
    if (!light) glow(g, x + w / 2, y + 5, 22, ink.cyan, 0.7);
    for (const [dx, dy, sw, sh, tint] of [[1.2, 1.2, 4.6, 3, ink.cyan], [6.4, 0.9, 5, 3.4, ink.sign], [12.4, 1.2, 4.4, 3, ink.red]] as const) {
      box(g, x + dx - 0.4, y + dy - 0.4, sw + 0.8, sh + 0.8, night);
      for (let v = 0.4; v < sh - 0.4; v += 1) box(g, x + dx + 0.4, y + dy + v, (sw - 1) * (0.4 + ((v * 7 + dx) % 5) / 9), 0.6, light ? `rgb(${tint.map((k) => Math.round(k + (255 - k) * 0.3))})` : `rgb(${tint})`);
    }
    if (found === 1) {
      // Somebody has logged in, and has no time to look round.
      // They are seen from behind: hair, and a band over it with its light on.
      disc(g, x + 9, y + 6, 1.6, c(ink.line, 0.95, 0.24), 0.25);
      draw(g, `M${x + 7.2} ${y + 6.2}A1.8 1.8 0 0 1 ${x + 10.8} ${y + 6.2}`, 0.6, `rgb(${ink.cyan})`);
      form(g, `M${x + 6.6} ${y + h}L${x + 7} ${y + 8}Q${x + 9} ${y + 6.8} ${x + 11} ${y + 8}L${x + 11.4} ${y + h}Z`, c(ink.sign, 0.95, 0.9), 0.25);
      return rail(g);
    }
    // The next day they live there: they come out and wave, with plants and a light of their own.
    somebody(g, x + 9, y + h, 8.4, { coat: ink.sign, legs: ink.line, hat: "visor" }, { near: 2, far: 0.2 });
    homes.plant(g, x + 2.6, y + h, 5.4, leaves(0));
    homes.plant(g, x + 15.8, y + h, 4.6, leaves(3));
    rail(g);
    draw(g, `M${x} ${y - 0.2}Q${x + w * 0.25} ${y + 1.6} ${x + w / 2} ${y + 0.2}Q${x + w * 0.75} ${y + 1.6} ${x + w} ${y - 0.2}`, 0.25);
    for (const [i, dy] of [0.5, 1, 0.8, 0.4, 0.9, 1, 0.5].entries()) lamp(g, x + 1.4 + i * 2.56, y + dy + 0.2, 0.6, i % 2 ? ink.sign : ink.red, 1, 4);
  };
  /** Their leaves point a different way each. */
  const leaves = (n: number) => () => ((n = (n * 5 + 3) % 11) / 11);
  const rail = (g: Pen) => {
    const { x, y, w, h } = WINDOW;
    box(g, x, y + h * 0.62, w, 0.4, iron);
    for (let u = 0; u <= w; u += 1.8) box(g, x + u, y + h * 0.62, 0.3, h * 0.38, iron);
  };

  return {
    icon: megacityIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 236, y: h - 20, size: 0.84 } : { x: w - 700, y: h - 37, size: 1.3 }),
      board: (g) => {
        // A board of small lamps, as the city puts beside its roads when something is up.
        draw(g, "M-13 0L-9-14M13 0L9-14M-17 0L17 0", 2, c(ink.steel, 0.94, 0.56));
        plate(g, -21, -53, 42, 41, 3, light ? "rgb(38,44,62)" : "rgb(24,28,42)", 0.9);
        plate(g, -18, -50, 36, 35, 1.6, "rgb(14,16,24)", 0);
        for (const side of [-1, 1]) (plate(g, side * 14 - 2, -55, 4, 2.6, 0.5, c(ink.steel, 0.94, 0.56), 0.5), lamp(g, side * 14, -56.8, 2.4, ink.sign, 1, 13));
        for (let i = 0; i < 5; i++) form(g, `M${-20 + i * 8.4}-12L${-16 + i * 8.4}-12L${-13 + i * 8.4}-14.6L${-17 + i * 8.4}-14.6Z`, `rgb(${ink.sign})`, 0);
      },
      face: { up: 32.5, size: 1.5, ink: "#fce03c" },
    },
    tale: { chapters: 12, draw: launch },
    // Its press stays on the living block, over the boxes with numbers.
    secret: { spot: { x: 1207, y: 114, w: 44, h: 44 }, draw: window },
  };
}
