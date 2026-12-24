import { firs } from "../firs";
import { kit } from "../kit";
import { TAU, seeded, type Look, type Pen, type Rgb } from "../look";
import { steam, type OnCards, type Standing } from "../standing";
import { winterInks } from "./inks";

const WOOD: Rgb = [170, 124, 84];
const COAL: Rgb = [64, 70, 90];
const CARROT: Rgb = [226, 130, 58];
const STEEL: Rgb = [120, 140, 170];
const YELLOW: Rgb = [232, 190, 82];
const TEAL: Rgb = [72, 138, 150];
const LAMP: Rgb = [255, 198, 120];
/** How thick the ice on the edge of a card is. */
const ON_ICE = 1.6;

/**
 * What stands on a frozen card here and there: a snowman, a thermos with a cup poured, skates somebody took off, a feeder with a tit on it, a
 * lantern made of ice, a white hare and a sledge with a blanket for the way home. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, skates: (g: Pen) => void) {
  const { light, tone } = look;
  const { ice, snow, scarf } = winterInks(look);
  const { wash, form, draw, disc, plate, at, lamp } = kit(look, light ? [62, 78, 108] : [186, 200, 224]);
  const { fir } = firs(look);
  const white = light ? "#ffffff" : tone(0.86, snow);
  const rim = light ? tone(0.5, ice) : tone(0.62, [150, 176, 214]);
  const steel = wash(STEEL, 1);

  /** Snow gathered where something stands. */
  const heap = (g: Pen, wide: number) => {
    form(g, `M${-wide} .4 C${-wide * 0.6} -3 ${-wide * 0.2} -2.6 0 -2.2 C${wide * 0.3} -1.8 ${wide * 0.6} -3.4 ${wide} .4 Z`, white, 0);
    draw(g, `M${-wide} .4 C${-wide * 0.6} -3 ${-wide * 0.2} -2.6 0 -2.2 C${wide * 0.3} -1.8 ${wide * 0.6} -3.4 ${wide} .4`, 0.4, rim);
  };
  const ball = (g: Pen, y: number, r: number) => {
    disc(g, 0, y, r, white, 0);
    g.strokeStyle = rim;
    g.lineWidth = 0.6;
    g.stroke();
  };

  /** A snowman, who lifts his hat. */
  const snowman: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const lift = on * (0.6 + 0.4 * Math.sin(since * 4));
      ball(g, -6.6, 6.6);
      ball(g, -14.4, 4.6);
      ball(g, -20.8, 3.5);
      const twig = tone(light ? 0.85 : 0.75, [112, 82, 62]);
      draw(g, "M-4 -15.4 L-9.6 -18.6 M-8 -17.8 L-8.6 -20.4", 0.8, twig);
      g.strokeStyle = twig;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(4, -15.4);
      g.lineTo(8.6, -17 - lift * 5);
      g.lineTo(5.4 + (1 - lift) * 4.6, -20 - lift * 5);
      g.stroke();
      for (const y of [-16.2, -13.4]) disc(g, 0.6, y, 0.6, wash(COAL, 1), 0);
      form(g, "M-3.6 -18.4 Q0 -16.6 3.6 -18.4 L3.4 -16.6 Q0 -15 -3.4 -16.6 Z", wash(scarf, 0.92), 0.4);
      form(g, "M-2.6 -16.8 L-4.4 -11.6 L-2.2 -11.2 L-.8 -16.2 Z", wash(scarf, 0.86), 0.4);
      for (const X of [-0.4, 2]) disc(g, X, -21.8, 0.5, wash(COAL, 1), 0);
      form(g, "M1 -20.9 L5.4 -20 L1 -19.8 Z", wash(CARROT, 0.95), 0.3);
      at(g, lift * 2.4, -23.6 - lift * 3.4, 1, () => {
        plate(g, -4.6, -1.2, 9.2, 1.6, 0.7, wash(COAL, 0.92), 0.4);
        plate(g, -2.8, -6, 5.6, 5.2, 0.6, wash(COAL, 0.92), 0.4);
        plate(g, -2.8, -2.6, 5.6, 1.4, 0, wash(scarf, 0.92), 0);
      }, lift * 0.3);
    });

  /** A thermos and its cup, poured out and steaming. */
  const thermos: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      heap(g, 14);
      plate(g, -8, -20, 8, 19.4, 1.4, wash(TEAL, 0.84), 0.5);
      plate(g, -8, -16.6, 8, 1.6, 0, wash([240, 232, 216], light ? 1 : 0.9), 0);
      plate(g, -8, -4.4, 8, 1.6, 0, wash([240, 232, 216], light ? 1 : 0.9), 0);
      plate(g, -6.8, -22.6, 5.6, 2.8, 0.8, steel, 0.45);
      draw(g, "M-6.4 -13.6 V-6.4", 0.9, light ? "rgba(255,255,255,.8)" : "rgba(255,255,255,.4)");
      draw(g, "M9.2 -5 q2.8 -.4 2.6 1.6 q-.2 1.6 -2.8 1.4", 0.9, wash(TEAL, 0.95));
      form(g, "M3 -7 H9.6 L9 -.6 H3.6 Z", wash(TEAL, 0.84), 0.45);
      disc(g, 6.3, -7, 3.3, wash([150, 98, 62], 0.8), 0.4, 0.9);
      steam(g, [5, 7.4], -9, tone(light ? 0.4 : 0.6), on, since);
    });

  /** A pair of skates that somebody took off. Their blades catch the light. */
  const pairOfSkates: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      heap(g, 14);
      at(g, -1, -3.4, 1.36, () => skates(g));
      if (!on) return;
      const p = (since * 0.8) % 1;
      g.globalAlpha = on * Math.sin(p * Math.PI);
      const X = -7 + p * 18;
      draw(g, `M${X - 3} -2.6 h6 M${X} -5.6 v6`, 0.7, light ? tone(0.8, ice) : "#fff");
      g.globalAlpha = 1;
    });

  /** A blue tit, its feet at 0, 0, facing right. 8 high. */
  const tit = (g: Pen, peck: number) =>
    at(g, 0, 0, 0.8, () => {
      const blue = wash([78, 128, 186], 0.92);
      form(g, "M-3.6 -3.6 L-9.4 -1.6 L-8.8 -.4 L-3 -1.6 Z", blue, 0.35);
      form(g, "M-4.6 -3.8 C-4.6 -7 -1.4 -8.4 1.4 -7.8 C4.6 -7 4.8 -2.6 2 -.9 C-.8 .4 -4.4 -.8 -4.6 -3.8 Z", wash(YELLOW, 0.94), 0.4);
      form(g, "M-4.6 -3.8 C-4.6 -7 -1.8 -8.2 .4 -7.8 C1 -5.4 -1.6 -3.2 -4.6 -2.8 Z", blue, 0.35);
      at(g, 2.4, -7.2, 1, () => {
        disc(g, 0, -1.4, 3, white, 0.4);
        form(g, "M-2.8 -2.4 C-2.2 -5.2 2.4 -5.2 2.8 -2.2 Q0 -3.2 -2.8 -2.4 Z", blue, 0.3);
        draw(g, "M-2.8 -1.4 H2.8", 0.7, tone(0.95, [40, 50, 74]));
        form(g, "M2.8 -1.6 L5.2 -.8 L2.6 -.2 Z", tone(0.95, [48, 52, 70]), 0);
        disc(g, 1, -1.4, 0.6, "#1c2234", 0);
      }, peck * 0.9);
    });
  /** A feeder on its post with a snowy roof, and a tit that pecks. */
  const feeder: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      plate(g, -1.1, -12, 2.2, 12, 0, wash(WOOD, 0.8), 0.45);
      heap(g, 9);
      draw(g, "M-6.4 -13 V-20 M6.4 -13 V-20", 1, wash(WOOD, 1));
      form(g, "M-3 -13.4 Q0 -16.2 3 -13.4 Z", wash([206, 170, 104], 0.9), 0.35);
      at(g, -1.6, -13.6, 1, () => tit(g, on * Math.max(0, Math.sin(since * 9))));
      plate(g, -8.4, -13.6, 16.8, 2, 0.6, wash(WOOD, 0.95), 0.45);
      form(g, "M-9.4 -19.4 L0 -26.6 L9.4 -19.4 Z", wash(WOOD, 0.86), 0.45);
      form(g, "M-10.6 -19.2 C-8 -23 -3.4 -28.6 0 -28.8 C3.4 -28.6 8 -23 10.6 -19.2 C7.4 -19.8 4 -23.6 0 -25.6 C-4 -23.6 -7.4 -19.8 -10.6 -19.2 Z", white, 0);
      draw(g, "M-10.6 -19.2 C-8 -23 -3.4 -28.6 0 -28.8 C3.4 -28.6 8 -23 10.6 -19.2", 0.4, rim);
    });

  /** A lantern frozen in a bucket, with fir round it. By day it is lit when a reader comes near. */
  const iceLantern: Standing = (g, x, on) =>
    at(g, x, 0, 1, () => {
      const lit = light ? on : 0.75 + on * 0.25;
      heap(g, 13);
      if (lit) lamp(g, 0, -8, 0.4, LAMP, lit, 24);
      const body = g.createLinearGradient(0, -17, 0, 0);
      body.addColorStop(0, light ? tone(0.26, ice) : "rgba(214,230,250,.6)");
      body.addColorStop(0.55, lit ? `rgba(255,214,140,${0.5 + lit * 0.5})` : light ? "#ffffff" : tone(0.6, snow));
      body.addColorStop(1, light ? tone(0.32, ice) : "rgba(196,212,238,.7)");
      form(g, "M-6.2 -.6 L-7.2 -16 Q0 -18.6 7.2 -16 L6.2 -.6 Q0 1.4 -6.2 -.6 Z", body, 0.55);
      disc(g, 0, -16.2, 7, light ? tone(0.16, ice) : tone(0.6, snow), 0.5, 1.7);
      disc(g, 0, -16, 4.6, light ? tone(0.4, ice) : tone(0.4, ice), 0.35, 1);
      draw(g, "M-4.6 -13 L-3.4 -8.6 L-4.4 -4 M4.4 -12 L3 -7", 0.5, light ? "#fff" : "rgba(255,255,255,.6)");
      form(g, "M-8 -15.6 C-7.6 -18 -5.4 -17.6 -4 -18.4 C-1.6 -19.6 1.4 -18.6 3.4 -18.8 C5.6 -19 7.6 -17.6 8 -15.4 C6 -14 4.4 -15.4 2.4 -14.6 C.4 -13.8 -1.4 -15.2 -3.4 -14.6 C-5.4 -14 -6.8 -14.2 -8 -15.6 Z", white, 0.4);
      form(g, "M-1.3 -2.4 V-7.4 H1.3 V-2.4 Z", light ? "#fffaf0" : "#fff3d8", 0.3);
      if (lit) form(g, "M0 -7.6 C-1.4 -9 -.6 -10.2 0 -11.4 C.6 -10.2 1.4 -9 0 -7.6 Z", light ? "#f08a24" : "#fff8e4", 0);
      for (const [dx, h] of [[-10, 8.6], [9.8, 6.6]]) fir(g, seeded(6 + h), dx, 0, h, light ? 0.8 : 0.6);
    });

  /** A white hare, sitting up. Its ears turn. */
  const hare: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const turn = on * Math.sin(since * 5) * 0.2;
      const pink = tone(light ? 0.5 : 0.7, [226, 158, 158]);
      const coat = (d: string) => {
        form(g, d, light ? tone(0.07, ice) : white, 0);
        draw(g, d, 0.8, light ? tone(0.92, [128, 150, 186]) : rim);
      };
      for (const [dx, lean] of [[1.4, -0.22 + turn], [4, 0.1 - turn * 0.6]])
        at(g, dx, -16.6, 1, () => {
          coat("M-1.4 0 C-2.4 -4 -1.8 -8.6 0 -10 C1.8 -8.6 2.4 -4 1.4 0 Z");
          form(g, "M-.6 -1 C-1 -4 -.8 -7 0 -8 C.8 -7 1 -4 .6 -1 Z", pink, 0);
          disc(g, 0, -9.2, 0.8, wash(COAL, 0.9), 0);
        }, lean);
      disc(g, -8.4, -3, 2.3, white, 0);
      draw(g, "M-7.4 -5 a2.4 2.4 0 1 0 .4 3.8", 0.5, rim);
      coat("M-7.4 0 C-10 -4.4 -7.4 -10.4 -2 -11 C1 -11.4 4 -9.4 4.6 -6 L5 0 Z");
      coat("M-1.2 -14.6 C-1.4 -18.4 5 -19.4 7 -15.8 C8.4 -13.4 7 -11.2 4 -10.8 C1 -10.4 -1 -11.6 -1.2 -14.6 Z");
      draw(g, "M-6 -.6 C-6.4 -4.4 -2.6 -6 -.4 -3.6 M3.4 -6 V-.4", 0.5, rim);
      coat("M-3 0 Q-3 -1.8 -.8 -1.8 H1 Q2 -1.8 2 0 Z");
      disc(g, 4, -15.4, 0.75, "#2a2b3c", 0);
      disc(g, 7.2, -13.8, 0.6, pink, 0);
      draw(g, "M6.4 -12.8 L9.6 -12.2 M6.4 -13.2 L9.8 -13.4", 0.3, rim);
    });

  /** A wooden sledge left on its runners, a rolled blanket on it for the way home. Its rope stirs. */
  const sledge: Standing = (g, x, on, since) =>
    at(g, x - 1, -1, 1.12, () => {
      const sway = Math.sin(since * 3) * on * 1.6;
      heap(g, 13);
      draw(g, "M-13 -.6 H8.6 C13.6 -.6 15.6 -3.6 14.6 -7.4 Q14 -9.4 12.2 -8.4 L10.8 -6.8", 1.3, steel);
      draw(g, "M-8.6 -1 V-6 M4.8 -1 V-6", 1.4, wash(WOOD, 1));
      plate(g, -13.6, -7.6, 26, 2, 0.8, wash(WOOD, 0.9), 0.45);
      plate(g, -10, -14, 16, 6.4, 3, wash(scarf, 0.9), 0.45);
      disc(g, 3, -10.8, 3.1, wash(scarf, 0.74), 0.45);
      draw(g, "M4.4 -10.8 a1.5 1.5 0 1 0 -1.4 1.5", 0.5);
      for (const X of [-7.6, -1.6]) plate(g, X, -14.4, 1.5, 7.2, 0.5, wash(YELLOW, 0.9), 0.35);
      draw(g, `M14.4 -7.6 C${17 + sway} -5 ${13.4 + sway} -2.4 ${17.4 + sway * 0.5} -.6`, 0.8, wash(scarf, 1));
    });

  /** On what is too small to hold more: a fir twig with a cone on it, or a snowflake that has not melted, on two of its six arms. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y - ON_ICE, size, () => {
      heap(g, 8);
      if (i % 2) {
        at(g, 0, -5, 0.78, () => {
          const arm = "M0 0 V-6 M-1.9 -5.4 L0 -3.6 L1.9 -5.4";
          for (let k = 0; k < 6; k++) at(g, 0, 0, 1, () => draw(g, arm, 1.1, light ? tone(0.95, [92, 140, 200]) : tone(0.9, [206, 226, 250])), ((k + 0.5) * TAU) / 6);
        });
        return;
      }
      const green = wash([66, 116, 92], 0.96);
      at(g, 0, -2.4, 1, () => {
        draw(g, "M-9 .4 Q0 -1.6 9 -2.6", 0.9, wash(WOOD, 1));
        let needles = "";
        for (let X = -8; X < 9; X += 1.5) {
          const Y = -1.2 - X * 0.16;
          needles += `M${X} ${Y} l3 -3 M${X} ${Y} l3.6 1.4 `;
        }
        draw(g, needles, 0.95, green);
      });
      at(g, 0.4, -3.4, 1, () => {
        form(g, "M-3.4 .6 C-3.6 -1.6 -1.6 -3 .6 -2.6 C2.6 -2.2 3.8 -.6 4 .6 C3 2.2 1 3 -1 2.7 C-2.6 2.4 -3.4 1.6 -3.4 .6 Z", wash([156, 106, 70], 0.94), 0.45);
        draw(g, "M-2.8 -.6 l1.5 1 l1.3 -1.6 l1.4 1.4 l1.2 -.8 M-2.8 1.4 l1.5 -.8 l1.2 1.4 l1.4 -1.2 l1.3 .7", 0.5, wash([92, 58, 38], light ? 0.9 : 0.8));
      });
    });
  /** By day white snow on a white card cannot be seen, so what stands in it is sunk to the ice itself, though never through it: the ice is clear. */
  const sunk = (thing: Standing): Standing => (light ? (g, x, on, since) => at(g, x, 0.5, 1, () => thing(g, 0, on, since)) : thing);
  const onCards: OnCards = { things: [snowman, thermos, pairOfSkates, feeder, iceLantern, hare, sledge].map(sunk), half: 15, tall: 30, trifle };
  return { onCards, trifle };
}
