import { kit } from "../kit";
import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import type { OnCards, Standing } from "../standing";
import type { camp } from "./camp";
import { nightInks } from "./inks";
import type { stars } from "./stars";

const BRASS: Rgb = [206, 164, 88];
const FOX: Rgb = [214, 122, 66];
const ENAMEL: Rgb = [92, 122, 178];
const HULL: Rgb = [84, 92, 116];
const SEA: Rgb = [70, 100, 164];

type Drawn = { sky: ReturnType<typeof stars>; site: ReturnType<typeof camp> };

/**
 * What stands on a card here and there on a clear night: a telescope, a fox that looks up, a globe of the stars, a tent, a camp lantern, a chart
 * with its pencil and a small fire with a kettle. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { sky: { spark }, site: { telescope, tent, hearth, flame } }: Drawn) {
  const { light, tone } = look;
  const { blue, gold, lamp } = nightInks(look);
  const { wash, form, draw, inside, disc, plate, at } = kit(look, light ? [60, 70, 108] : [190, 202, 232]);
  const white = light ? "#fffdf8" : tone(0.88, [240, 240, 248]);
  const star = light ? tone(0.8, gold) : `rgb(${gold})`;

  /** The telescope. It finds something. */
  const glassUp: Standing = (g, x, on, since) =>
    at(g, x + 2, 0, 0.5, () => {
      telescope(g);
      if (on) spark(g, -29.6, -54.4, 7 + Math.sin(since * 6) * 2.4, light ? star : "#fff", on);
    });

  /** A fox sitting with its tail round its feet. It lifts its nose to the sky. */
  const fox: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const coat = wash(FOX, 0.88);
      const socks = tone(light ? 0.8 : 0.4, [70, 54, 58]);
      form(g, "M5 -.2 C13 -.6 17.4 -5.6 14.4 -11.4 C13.8 -7.6 10.4 -5.6 5.6 -5 Z", coat, 0.45);
      form(g, "M16 -6.4 C16.4 -8.4 15.8 -10 14.4 -11.4 C14.2 -9.4 13.4 -8 12.2 -7 Q14 -7.4 16 -6.4 Z", white, 0.35);
      form(g, "M-4.4 0 C-5 -5 -5 -10 -2.4 -14.4 H3.4 C8.4 -10 9.4 -4 7.4 0 Z", coat, 0.5);
      form(g, "M-4.4 -3 C-5 -7 -4.6 -11 -2.6 -13.8 C-.6 -11 -1 -6 -2.6 -3 Z", white, 0);
      draw(g, "M2 0 C.6 -4 3.4 -7 6.4 -5.4", 0.45);
      form(g, "M-4.6 0 L-4.2 -4 H-1.8 L-1.6 0 Z", socks, 0.35);
      at(g, 0, -15, 1, () => {
        form(g, "M1 -5.4 L3 -11.8 L5.2 -4.4 Z", coat, 0.45);
        form(g, "M-3.4 -5.4 L-2.6 -11.8 L1 -5.8 Z", coat, 0.45);
        form(g, "M-2.6 -6.2 L-2.3 -9.6 L-.4 -6.4 Z", socks, 0);
        form(g, "M-10.4 .4 C-7.6 -1.6 -6 -6.4 -1 -6.6 C3.6 -6.8 6 -3.4 5 .2 C3.6 3 -1 3.4 -4 2 C-6.4 2 -9 1.6 -10.4 .4 Z", coat, 0.5);
        form(g, "M-10.2 .4 C-7.6 -.6 -4.6 -1.4 -2.4 1 Q-1.4 2.4 -1.8 2.8 C-5.4 2.8 -8.4 1.8 -10.2 .4 Z", white, 0);
        disc(g, -10.2, 0.2, 0.9, "#221c22", 0);
        if (on && since % 1.9 < 0.13) draw(g, "M-4.8 -2 q1 .8 2 0", 0.6, "#221c22");
        else disc(g, -3.8, -2.2, 0.75, "#221c22", 0);
      }, on * (0.34 + Math.sin(since * 2) * 0.05));
    });

  /** A globe with the stars on it. It turns. */
  const globe: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const brass = wash(BRASS, 0.95);
      form(g, "M-7 0 Q-7 -2 -3 -2.4 L-1 -4.6 H1 L3 -2.4 Q7 -2 7 0 Z", brass, 0.45);
      draw(g, "M0 -4.6 V-6", 1.6, brass);
      at(g, 0, -16.6, 1, () => {
        const R = 9;
        if (!light) glow(g, 0, 0, 20, SEA, 0.3 + on * 0.2);
        disc(g, 0, 0, R, wash(SEA, light ? 0.72 : 0.7), 0.5);
        g.save();
        g.beginPath();
        g.arc(0, 0, R - 0.3, 0, TAU);
        g.clip();
        for (const y of [-4.6, 0, 4.6]) draw(g, `M-9 ${y} Q0 ${y + 3.4} 9 ${y}`, 0.35, "rgba(220,230,255,.4)");
        // The stars go round it: those that are on its far side are not drawn.
        const spots = [[0.2, -4.2, 1.7], [0.8, -1.4, 1.2], [1.3, -4.8, 1.3], [1.9, 1.4, 1.7], [2.7, 3.6, 1.2], [3.4, -3, 1.6], [4.2, 0.6, 1.2], [4.9, 4.4, 1.5], [5.6, 2, 1.7]];
        g.strokeStyle = "rgba(240,232,200,.6)";
        g.lineWidth = 0.45;
        g.beginPath();
        let joined = false;
        for (const [a, y] of spots) {
          const turn = a + since * on * 1.4;
          const isNear = Math.cos(turn) > 0.1;
          if (isNear && joined) g.lineTo(Math.sin(turn) * Math.sqrt(R * R - y * y), y);
          else if (isNear) g.moveTo(Math.sin(turn) * Math.sqrt(R * R - y * y), y);
          joined = isNear;
        }
        g.stroke();
        for (const [a, y, size] of spots) {
          const turn = a + since * on * 1.4;
          if (Math.cos(turn) > 0.1) spark(g, Math.sin(turn) * Math.sqrt(R * R - y * y), y, size * 1.25, "#fff6da");
        }
        g.restore();
        draw(g, "M-4.6 -10.2 A11.2 11.2 0 0 0 4.4 10.4", 1.3, brass);
        draw(g, "M-4.6 -10.2 L-4 -8.4 M4.4 10.4 L3.8 8.4", 1, brass);
        disc(g, -4.8, -10.8, 1, brass, 0.35);
      });
    });

  /** Somebody's tent. The lamp in it comes on. */
  const shelter: Standing = (g, x, on) =>
    at(g, x - 1, 0, 0.46, () => {
      tent(g);
      if (!on) return;
      g.globalAlpha = on;
      glow(g, -8, -10, 30, lamp, light ? 0.55 : 0.3);
      if (light) form(g, "M-8 -32 L-17 0 H2 Z", "#ffdf9c", 0);
      g.globalAlpha = 1;
    });

  /** A lantern with a glass, and an enamel mug beside it. By day it is lit when a reader comes near. */
  const campLight: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const lit = light ? on : 0.75 + on * 0.25;
      const tin = wash(HULL, light ? 0.8 : 0.72);
      if (lit) glow(g, -4, -10, 30, lamp, lit * 0.45);
      draw(g, "M-9.4 -17 C-12 -30 4 -30 1.4 -17", 0.8);
      const chimney = "M-7.6 -16 C-10.4 -12 -10.4 -8 -8 -5 H0 C2.4 -8 2.4 -12 -.4 -16 Z";
      form(g, chimney, lit ? `rgba(255,222,150,${0.35 + lit * 0.45})` : tone(0.1, [120, 150, 190]), 0.5);
      if (lit) {
        const lean = Math.sin(since * 7) * 0.4 * on;
        g.fillStyle = light ? "#ec9438" : "#fff2cc";
        g.fill(new Path2D(`M-4 -5.4 C-6 -7.4 -5 -10.4 ${-4 + lean} -13 C-3 -10.4 -2 -7.4 -4 -5.4 Z`));
      }
      draw(g, "M-10.6 -10.4 H2.6 M-7.6 -16 C-10.4 -12 -10.4 -8 -8 -5 M-.4 -16 C2.4 -12 2.4 -8 0 -5", 0.45);
      form(g, "M-9.4 -16 L-6.8 -19.6 H-1.2 L1.4 -16 Z M-6 -19.6 V-21.6 H-2 V-19.6 Z", tin, 0.45);
      form(g, "M-9 -5 H1 L2.4 0 H-10.4 Z", tin, 0.45);
      at(g, 10.4, 0, 1, () => {
        draw(g, "M4 -6.4 q3.4 -.2 3.2 2.2 q-.2 2.2 -3.4 2", 1.1, wash(ENAMEL, 0.95));
        plate(g, -4.4, -8.4, 8.8, 8.4, 1, wash(ENAMEL, 0.8), 0.45);
        for (const [dx, y] of [[-2.4, -5.6], [1.6, -6], [-0.4, -3], [2.6, -2.6], [-2.8, -1.8]]) disc(g, dx, y, 0.45, white, 0);
        disc(g, 0, -8.4, 4.4, white, 0.4, 1);
      });
    });

  /** A chart of the sky, partly rolled, and a pencil. A line is drawn on it. */
  const chart: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const sheet = "M-13 -3 L-10.6 -20.6 L11.4 -20.6 L13 -3 Z";
      form(g, sheet, light ? tone(0.72, SEA) : tone(0.42, SEA), 0.5);
      inside(g, sheet, () => {
        draw(g, "M0 -11.6 m-7.6 0 a7.6 7 0 1 0 15.2 0 a7.6 7 0 1 0 -15.2 0 M0 -11.6 m-4 0 a4 3.6 0 1 0 8 0 a4 3.6 0 1 0 -8 0 M-13 -11.6 H13 M0 -21 V-3", 0.35, "rgba(214,226,255,.5)");
        const dots = [[-6.6, -8], [-3.4, -13.4], [0.6, -15.6], [3.4, -12], [7, -14.6]];
        const along = on ? Math.min(1, since / 1.6) * (dots.length - 1) : 1;
        g.strokeStyle = "#ffe9ac";
        g.lineWidth = 0.7;
        g.beginPath();
        dots.forEach(([dx, y], i) => {
          if (i <= along) return void g.lineTo(dx, y);
          const from = dots[i - 1];
          const part = Math.max(0, along - (i - 1));
          if (part > 0) g.lineTo(from[0] + (dx - from[0]) * part, from[1] + (y - from[1]) * part);
        });
        g.stroke();
        for (const [dx, y] of dots) spark(g, dx, y, 2.4, "#fff6da");
      });
      plate(g, -12.4, -23.2, 25, 3.4, 1.7, light ? tone(0.5, SEA) : tone(0.6, SEA), 0.45);
      disc(g, 11, -21.5, 1.7, white, 0.4);
      plate(g, -15, -3.4, 30, 3.4, 1.7, light ? tone(0.5, SEA) : tone(0.6, SEA), 0.45);
      disc(g, 13.4, -1.7, 1.7, white, 0.4);
    });

  /** A fire with a kettle over it. By day it is lit when a reader comes near. */
  const fire: Standing = (g, x, on, since) =>
    at(g, x, 0, 0.84, () => {
      const burning = light ? on : 0.8 + on * 0.2;
      draw(g, "M-15 0 L1.4 -31 M15 0 L-1.4 -31", 1.7, wash([128, 98, 80], 0.9));
      if (burning) {
        g.globalAlpha = burning;
        at(g, 0, 0, 0.62, () => flame(g, on ? since * 0.9 : 0.2));
        g.globalAlpha = 1;
      }
      hearth(g);
      draw(g, "M0 -28.6 V-24.6", 0.7);
      draw(g, "M-4.4 -19 C-4.4 -26 4.4 -26 4.4 -19", 0.8);
      form(g, "M4.6 -16.6 L9 -19.6 L9.6 -18.6 L5.4 -14.4 Z", wash(ENAMEL, 0.8), 0.4);
      form(g, "M-4.4 -19.4 H4.4 L6 -14.4 Q6 -13.4 5 -13.4 H-5 Q-6 -13.4 -6 -14.4 Z", wash(ENAMEL, 0.8), 0.5);
      disc(g, 0, -20, 0.9, wash(BRASS, 1), 0.3);
    });

  /** On what is too small to hold more: a star that has come down, or a pair of field glasses. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      if (i % 2) {
        const tube = light ? wash(HULL, 0.8) : tone(0.86, [132, 146, 186]);
        for (const side of [-1, 1])
          at(g, side * 3, 0, 1, () => {
            form(g, "M-2.6 0 V-4.6 L-1.8 -7.6 H1.8 L2.6 -4.6 V0 Z", tube, 0.45);
            plate(g, -1.9, -9, 3.8, 1.6, 0.4, wash(BRASS, 0.95), 0.35);
            draw(g, "M-2.6 -1.6 H2.6", 0.8, wash(BRASS, 0.95));
            draw(g, "M-1.2 -2.8 V-4.8 L-.8 -6.8", 0.6, "rgba(255,255,255,.55)");
          });
        plate(g, -1.2, -6.2, 2.4, 2.4, 0.4, tube, 0.4);
        draw(g, "M4.8 -6.8 C11 -8.4 12.6 -1 7 -.6 C4 -.4 10 .2 12.6 -.4", 0.8, wash(BRASS, 1));
        return;
      }
      if (!light) glow(g, 0, -5, 11, gold, 0.42);
      at(g, 0, -5, 0.88, () => {
        const arms = "M0 -5.6 L1.6 -1.8 L5.6 -1.5 L2.6 1.1 L3.5 5 L0 2.9 L-3.5 5 L-2.6 1.1 L-5.6 -1.5 L-1.6 -1.8 Z";
        g.lineJoin = "round";
        draw(g, arms, 1.6, star);
        form(g, arms, star, 0);
        draw(g, "M-2.6 -.8 L-.8 -1.2 L0 -3", 0.6, light ? "rgba(255,250,230,.9)" : "rgba(255,255,255,.7)");
      }, 0.3);
      draw(g, "M8 -1.4 h.1 M-8.6 -2.4 h.1", 1.1, light ? tone(0.6, blue) : "#dfe8ff");
    });

  const onCards: OnCards = { things: [glassUp, fox, campLight, globe, shelter, fire, chart], half: 17, tall: 31, trifle };
  return { onCards, trifle };
}
