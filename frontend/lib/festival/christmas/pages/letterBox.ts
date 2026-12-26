import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { PICTURE_LOOP } from "../../stage";
import { RED } from "../trims";
import { yard } from "../yard";
import { quietSnow, type Fir } from "./quietSnow";

const FIRS: readonly Fir[] = [[-104, 72, 0.45], [96, 74, 0.45], [176, 40, 0.5], [-130, 60, 0.85], [-86, 44, 1], [120, 84, 0.85], [144, 56, 1]];
/** Where the lamp stands, and the top of the snow the robin sits on. */
const POST = -46;
const TOP = -65;
/** To which side the robin looks from each second on, from -1 to 1. In between it looks at whoever reads the page. */
const LOOKS = [[0, 0], [7, -0.9], [11, 0], [21, 0.9], [25.4, 0], [33, -0.8], [36, 0], [51, 0.7], [55, 0]] as const;
/** When it hops. The second time the letter falls in, but the box is full, and soon it looks out again. */
const HOPS = [16, 42] as const;
const OUT_AGAIN = 48;
/** How often in a minute the robin breathes, which makes it rounder and lower, then slim and tall. */
const BREATHS = 15;

/** Follow: a red letter box in the snow, a letter half in it, and a robin on top that waits for the next one. */
export const letterBox: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { white, edge, drift, trees, warm } = quietSnow(look);
  const { lamp } = yard(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];
  /** Something round with the lamp at its left. */
  const round = (g: Pen, ink: Rgb, wide: number, least = 0.42) => {
    const G = g.createLinearGradient(-wide, 0, wide, 0);
    const lit = ink.map((v, i) => v + (warm[i] - v) * 0.36);
    for (const [share, k, tint] of light ? ([[0, 0.8, ink], [0.3, 0.74, ink], [1, 0.96, ink]] as const) : ([[0, 0.92, lit], [0.34, 0.8, ink], [1, least, ink]] as const)) G.addColorStop(share, tone(k, tint));
    return G;
  };

  /** 40 wide and 62 high, without its cap of snow. */
  const box = (g: Pen) => {
    fill(g, tone(light ? 0.68 : 0.42, wood), "M-3.4 1 V-22 H3.4 V1 Z");
    fill(g, round(g, RED, 21), "M-20 -20 V-46 C-20 -58 -11 -62 0 -62 C11 -62 20 -58 20 -46 V-20 Z");
    fill(g, tone(light ? 1 : 0.5, RED), "M-21.4 -21.4 H21.4 V-18 H-21.4 Z");
    line(g, light ? "rgba(255,240,236,.6)" : "rgba(255,214,190,.3)", 0.7, "M-14.6 -25.6 V-37 H14.6 V-25.6 Z");
    fill(g, light ? "#d9a441" : "#e6bd6a", "M-1.6 -31.4 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0");
    fill(g, light ? "#5c1c22" : "#1c0c10", "M-14 -43.4 H14 a1.6 1.6 0 0 1 0 3.2 H-14 a1.6 1.6 0 0 1 0 -3.2 Z");
  };
  const cap = (g: Pen) => {
    const lies = "M-23 -49 C-24 -60 -13 -66 0 -66 C13 -66 24 -60 23 -49 C19.6 -46.6 18 -52 13.6 -52.6 C8 -53.4 6 -49.8 1 -50.6 C-5 -51.6 -8 -54.4 -13 -52.4 C-17 -50.8 -18.6 -46 -23 -49 Z";
    const G = g.createLinearGradient(-22, 0, 24, 0);
    G.addColorStop(0, light ? white : "#ffe6b4");
    G.addColorStop(light ? 0.4 : 0.36, white);
    G.addColorStop(1, light ? tone(0.14, [120, 146, 176]) : tone(0.56, [160, 184, 220]));
    fill(g, G, lies);
    line(g, edge, 0.5, lies);
  };
  /** Half of it stands out of the slot, or less: `inside` goes from 0 to 1. */
  const letter = (g: Pen, inside: number) => {
    g.save();
    g.beginPath();
    g.rect(-14, -70, 28, 28.4);
    g.clip();
    at(g, 0.4, -45 + inside * 16, -0.08 * (1 - inside), 1, () => {
      fill(g, light ? "#fffaf0" : "#f0e2c6", "M-10.4 -10.6 H10.4 V6 H-10.4 Z");
      line(g, light ? "rgba(120,90,70,.6)" : "rgba(80,58,44,.7)", 0.6, "M10.4 6 V-10.6 H-10.4 V6 M-10.4 -10.6 L0 -2.8 L10.4 -10.6");
    });
    g.restore();
  };
  /** A round robin that looks at us, 21 high. `looks` is to which side, `shut` whether its eyes are. */
  const robin = (g: Pen, looks: number, shut: number) => {
    const [brown, orange]: Rgb[] = light ? [[142, 112, 88], [226, 108, 54]] : [[150, 120, 96], [232, 120, 64]];
    line(g, tone(light ? 0.8 : 0.6, [120, 84, 60]), 0.9, "M-2.6 -1.6 V1 M2.6 -1.6 V1 M-4 1 H-1.4 M1.4 1 H4");
    fill(g, tone(light ? 0.98 : 0.5, brown), `M${-looks * 6 - 2} -8 L${-looks * 15 - 1} -4.6 L${-looks * 15 + 1} -2.4 L${-looks * 6 + 2} -3.4 Z`);
    const body = new Path2D("M0 -21 C7 -21 11 -16 11 -10 C11 -4 6.6 -.8 0 -.8 C-6.6 -.8 -11 -4 -11 -10 C-11 -16 -7 -21 0 -21 Z");
    g.fillStyle = round(g, brown, 12, 0.6);
    g.fill(body);
    g.save();
    g.clip(body);
    at(g, looks * 2.4, 0, 0, 1, () => {
      fill(g, light ? "#fffaf2" : tone(0.84, [238, 226, 208]), "M-7 -5 C-7 -9 7 -9 7 -5 C7 0 -7 0 -7 -5 Z");
      fill(g, round(g, orange, 10, 0.72), "M0 -18.4 C5.4 -18.8 8.2 -15 7.8 -11 C7.4 -7 4 -4.8 0 -4.8 C-4 -4.8 -7.4 -7 -7.8 -11 C-8.2 -15 -5.4 -18.8 0 -18.4 Z");
    });
    at(g, looks * 4.6, -14, 0, 1, () => {
      const eye = light ? "#2a211e" : "#1a1414";
      for (const x of [-3.9, 3.9]) {
        if (shut > 0.5) line(g, eye, 0.7, `M${x - 1.1} -.2 q1.1 .9 2.2 0`);
        else {
          fill(g, eye, `M${x - 1.3} 0 a1.3 1.4 0 1 0 2.6 0 a1.3 1.4 0 1 0 -2.6 0`);
          fill(g, "#fff", `M${x - 0.7} -.5 a.4 .4 0 1 0 .8 0 a.4 .4 0 1 0 -.8 0`);
        }
      }
      fill(g, light ? "#6d5236" : "#5a4430", `M${looks * 1.6 - 1.5} 1.4 L${looks * 1.6} .5 L${looks * 1.6 + 1.5} 1.4 L${looks * 5.4} 3.9 Z`);
    });
    g.restore();
    line(g, tone(light ? 1 : 0.5, brown.map((v) => v * 0.8)), 0.8, "M-10 -13.4 C-11.6 -8 -9 -4 -6.4 -2.8 M10 -13.4 C11.6 -8 9 -4 6.4 -2.8");
  };

  return {
    beside: {
      view: (g) => {
        trees(g, FIRS);
        if (!light) haze(g, POST + 22, 1, 74, 5, 0, `rgb(${warm})`, 0.44);
        // A little smaller than in the yard, so that its light ends inside the picture.
        at(g, POST, 1.5, 0, 0.92, () => lamp(g, 0, 0));
        if (!light) glow(g, 0, -44, 46, warm, 0.1);
        box(g);
        cap(g);
        for (const [x, w, h] of [[-3, 34, 7], [-52, 22, 4], [66, 26, 6], [-108, 24, 5], [132, 24, 5]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        const looks = LOOKS.reduce((is: number, [when, to]) => is + (to - is) * smooth((t - when) / 0.5), 0);
        const hops = Math.max(...HOPS.map((when) => (t > when && t < when + 0.9 ? Math.abs(Math.sin(((t - when) / 0.9) * TAU)) : 0)));
        const falls = smooth((t - HOPS[1] - 0.45) / 0.5) * (1 - smooth((t - OUT_AGAIN) / 2.4));
        const breath = Math.sin((t / PICTURE_LOOP) * TAU * BREATHS);
        letter(g, falls);
        at(g, 1, TOP - hops * 3.6, 0, 1.12, () => {
          g.scale(1 + 0.05 * breath, 1 - 0.05 * breath);
          robin(g, looks, Number([4, 14, 28.6, 46, 57].some((when) => t > when && t < when + 0.16)));
        });
      },
    },
  };
};
