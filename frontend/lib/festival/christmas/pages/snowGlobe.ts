import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, seeded, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietSnow, type Fir } from "./quietSnow";

const [GLOBE, BEAR] = [10, 56];
/** The glass: how high its middle is, and how large it is. */
const [MIDDLE, R] = [-39, 29];
const WOOD: readonly Fir[] = [[GLOBE - 92, 62, 0.85], [GLOBE - 68, 38, 1]];
const flake = seeded(5);
/** The flakes in the glass: where each falls, how often in a minute, how large it is and when it began. */
const FLAKES = Array.from({ length: 22 }, () => ({ x: (flake() - 0.5) * 50, rounds: 4 + Math.floor(flake() * 3), r: 0.6 + flake() * 0.6, late: flake() }));

/** TIL: a small world under glass, and somebody small who has just found it. */
export const snowGlobe: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { white, edge, drift, trees, warm } = quietSnow(look);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const pane = lamplight(look, warm).glass("#e6edf5", `rgb(${warm})`);
  const dark = light ? "#2c3040" : "#20242f";
  const fur = ink(0.84, 0.66, [158, 108, 74]);
  const pale = ink(0.94, 0.8, [240, 214, 180]);
  const ball = new Path2D(`M${-R} ${MIDDLE}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`);

  /** A house on a hill of snow, under glass. */
  const world = (g: Pen) => {
    g.fillStyle = ink(0.16, 0.2, [120, 160, 206]);
    g.fill(ball);
    g.save();
    g.clip(ball);
    if (!light) glow(g, 0, -30, 44, warm, 0.5);
    at(g, 6, 2, 0, 1.12, () => {
      fill(g, ink(0.78, 0.56, [178, 78, 70]), "M-16 -20V-33H1V-20Z");
      fill(g, pane, "M-12 -23V-29H-7V-23Z");
      fill(g, ink(0.8, 0.5, [118, 84, 58]), "M-4.6 -18V-29H-.6V-18Z");
      fill(g, white, "M-19 -31.6Q-13 -43 -7.4 -43.6Q-2 -43 4 -31.6Q-7.4 -34.4 -19 -31.6Z");
      line(g, edge, 0.5, "M-19 -31.6Q-13 -43 -7.4 -43.6Q-2 -43 4 -31.6");
    });
    fill(g, white, "M-32 -18C-18 -25 -4 -20 6 -22C16 -24 24 -21 32 -17V-4H-32Z");
    line(g, edge, 0.5, "M-32 -18C-18 -25 -4 -20 6 -22C16 -24 24 -21 32 -17");
    g.restore();
  };
  const foot = (g: Pen) => {
    fill(g, ink(0.84, 0.56, [178, 58, 60]), "M-23 1L-19 -13H19L23 1Z");
    line(g, light ? "#d9a441" : "#d2a85c", 1.2, "M-18.6 -12.6H18.6M-21.6 -3.4H21.6");
  };
  const glass = (g: Pen) => {
    g.strokeStyle = ink(0.6, 0.6, light ? [130, 156, 188] : [150, 172, 206]);
    g.lineWidth = 0.9;
    g.stroke(ball);
    line(g, light ? "#ffffff" : "rgba(255,255,255,.4)", 2, "M-22.6 -46C-21 -53 -16.4 -58 -10.6 -60.6");
  };

  /** Sitting, 50 high with its ears, both paws and the tip of its nose at the glass. Its eyes are drawn as time goes by. */
  const bear = (g: Pen) => {
    fill(g, fur, "M-11 0C-15 -8 -12 -22 -2 -27C10 -28 17 -16 15.6 -5Q15 0 11 1H-9Z");
    fill(g, ink(0.9, 0.72, [196, 148, 108]), "M-11.4 -3C-13.4 -10 -10 -19 -4 -22C1 -17 1 -7 -2 -1Q-8 0 -11.4 -3Z");
    line(g, fur, 6.4, "M-12 -2.4H-6M4 -2.4H10");
    fill(g, pale, "M-17 -3a2.4 3 0 1 0 4.8 0a2.4 3 0 1 0 -4.8 0");
    for (const x of [-9, 9.4]) {
      fill(g, fur, `M${x - 5} -45a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`);
      fill(g, pale, `M${x - 2.7} -44.6a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0`);
    }
    fill(g, fur, "M-13.4 -34C-13.4 -43 -7 -47.4 .6 -47.4C8.4 -47.4 14 -42 14 -34.4C14 -26.6 8 -22.6 0 -22.6C-7.6 -22.6 -13.4 -26.4 -13.4 -34Z");
    fill(g, pale, "M-16.4 -31C-16.4 -35.6 -11.4 -36.6 -7.4 -36.2C-3 -35.8 -.6 -33.4 -.8 -30.2C-1 -26.6 -5 -24.6 -9 -24.8C-13.4 -25 -16.4 -27 -16.4 -31Z");
    // The nose is a little flat.
    fill(g, dark, "M-17 -32.6C-17 -35.4 -13 -35.4 -12.4 -33.4C-12 -31.4 -14 -29.8 -15.4 -29.8C-16.6 -29.8 -17 -31 -17 -32.6Z");
    line(g, dark, 0.7, "M-13.6 -28.4Q-11 -25.8 -7.4 -27.6");
    fill(g, "rgba(224,110,100,.42)", "M-1 -31.6a2.3 1.8 0 1 0 4.6 0a2.3 1.8 0 1 0 -4.6 0");
    line(g, ink(0.9, 0.78, [226, 178, 84]), 4, "M-8 -22.4Q1 -19.4 10 -23M7.6 -22Q12 -17.4 10.6 -12");
    line(g, fur, 5.6, "M-4 -16Q-13 -13 -20.4 -20.6");
    fill(g, ink(0.9, 0.7, [126, 84, 56]), "M-23.4 -21.6a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0");
  };

  return {
    // Here it snows in the glass, and nowhere else.
    nothingFalls: true,
    beside: {
      view: (g) => {
        trees(g, WOOD);
        if (!light) {
          haze(g, GLOBE + 14, 1, 72, 5, 0, `rgb(${warm})`, 0.32);
          glow(g, GLOBE, MIDDLE, 55, warm, 0.3);
        }
        at(g, GLOBE, 0, 0, 1, () => {
          world(g);
          foot(g);
        });
        at(g, BEAR, 0, 0, 1, () => bear(g));
        for (const [x, w, h] of [[GLOBE - 26, 24, 5], [GLOBE + 22, 18, 3.6], [BEAR + 18, 24, 5]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        at(g, GLOBE, 0, 0, 1, () => {
          g.save();
          g.clip(ball);
          g.fillStyle = light ? "#a3bfdd" : "#ffffff";
          for (const { x, rounds, r, late } of FLAKES) {
            const way = ((t / 60) * rounds + late) % 1;
            g.globalAlpha = Math.sin(way * Math.PI) ** 0.6 * 0.9;
            g.beginPath();
            g.arc(x + Math.sin(way * TAU + late * 9) * 3, MIDDLE - R + way * 48, r, 0, TAU);
            g.fill();
          }
          g.globalAlpha = 1;
          // Now and then its breath is on the glass.
          haze(g, 25, MIDDLE + 5, 4.6, 6.4, 0, light ? "rgb(150,176,208)" : "rgb(220,230,246)", (light ? 0.6 : 0.4) * momentOf(t, [14, 34, 54], 1.6, 1.4));
          g.restore();
          glass(g);
        });
        at(g, BEAR, 0, 0, 1, () => eyes(g, [[-10.6, -37.2], [-1.8, -37.6]], 1.75, blinks(t, 5), dark));
      },
    },
  };
};
