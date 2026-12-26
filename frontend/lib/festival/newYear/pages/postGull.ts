import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { quietQuay } from "./quietQuay";

const BOLLARD = { x: 18, high: 25 };
/** Seconds at which the gull looks round, and at which it looks to the front again. */
const TURNS = [8, 13, 28, 33, 48, 53] as const;

/** Follow: the post has come over the water. It stands on a bollard and looks round for somebody who gets this letter. */
export const postGull: MakeOwnPage = (look) => {
  const { light } = look;
  const { quay, litter, pick, rope, gold, rose, blue } = quietQuay(look);
  const [white, edge] = [pick("#ffffff", "#dfe3ea"), pick("rgba(84,104,140,.65)", "rgba(20,26,44,.4)")];
  const orange = pick("#e0954a", "#cc8a4c");
  const solid = (ink: Rgb) => `rgb(${ink.map((v) => Math.round(v * (light ? 1 : 0.92)))})`;
  const outlined = (g: Pen, ink: string, path: string) => {
    fill(g, ink, path);
    if (light) line(g, edge, 0.6, path);
  };

  const largeBollard = (g: Pen) => {
    fill(g, pick("#5f6a80", "#4a5265"), "M-12 1 L-10.6 -13 C-11 -16 -17 -16 -17 -20 C-17 -24.4 -8 -25.4 0 -25.4 C8 -25.4 17 -24.4 17 -20 C17 -16 11 -16 10.6 -13 L12 1 Z");
    fill(g, pick("#4c566b", "#383f50"), "M3 1 L3.4 -14 C4 -17 8 -20 15 -23 C16.4 -22.2 17 -21.2 17 -20 C17 -16 11 -16 10.6 -13 L12 1 Z");
    line(g, rope, 2.4, "M-11.4 -9.4 Q0 -6 11.4 -9.4 M-11.6 -6 Q0 -2.6 11.6 -6");
  };
  const envelope = (g: Pen) => {
    fill(g, pick("#fffaf0", "#eadfca"), "M-8 -5.4 H8 V5.4 H-8 Z");
    line(g, pick(edge, "rgba(80,66,62,.6)"), 0.6, "M-8 -5.4 H8 V5.4 H-8 Z");
    line(g, pick("rgba(120,96,84,.75)", "rgba(80,66,62,.75)"), 0.6, "M-8 -5.4 L0 1 L8 -5.4");
  };
  const sack = (g: Pen) => {
    for (const [x, y, turn] of [[-6.6, -28, -0.34], [6, -28.6, 0.3], [0, -31.6, 0.04]] as const) at(g, x, y, turn, 1, () => envelope(g));
    fill(g, pick("#d8c3a0", "#a49275"), "M-15 .8 C-21.4 -8 -17.4 -19 -9.4 -25 Q0 -21.6 9.4 -25 C17.4 -19 21.4 -8 15 .8 Z");
    line(g, pick("#b69a70", "#7d6e58"), 0.8, "M-9.4 -25 Q0 -21.6 9.4 -25 M-7 -20 C-9 -14 -9.6 -8 -8 -4 M7.6 -20 C10 -14 10.4 -9 9 -5");
    line(g, solid(blue), 2.4, "M-13.4 -19.6 Q0 -14.6 13.4 -19.6");
  };
  /** The gull's head with its cap. It is as round from the front as from the side: what goes round it is the beak, the letter, the peak and the eyes. */
  const head = (g: Pen, looks: number, open: number) => {
    const [way, front, x] = [Math.acos(looks), 1 - Math.abs(looks), looks * 2];
    outlined(g, white, `M-7.8 -28 C-7.4 -32 ${x - 9.2} -34.6 ${x - 9.4} -39.4 C${x - 9.6} -45.4 ${x - 5} -49.4 ${x} -49.4 C${x + 5} -49.4 ${x + 9.6} -45.4 ${x + 9.4} -39.4 C${x + 9.2} -34.6 7.2 -32 7.4 -28`);
    at(g, x, 0, 0, 1, () => {
      for (const side of [-1, 1]) {
        const near = Math.sin(way + side * 1.1);
        if (near > 0) eyes(g, [[Math.cos(way + side * 1.1) * 8.4, -41]], 1.7 * Math.min(1, near * 1.8), open * smooth((Math.abs(looks) - 0.3) / 0.4), "#2a2e3c");
      }
      at(g, looks * 20.4, -31.4 + front * 1.6, looks * 0.22, 1, () => envelope(g));
      const yellow = pick("#eeb43e", "#dba949");
      const [low, high] = [looks * 7 - front * 3.4, looks * 7 + front * 3.4];
      fill(g, yellow, `M${low} -39.6 Q${looks * 7} -44 ${high} -39.6 L${looks * 9} -34.4 Z`);
      at(g, 0, 0, 0, 1, () => {
        g.scale(looks || 0.01, 1);
        fill(g, yellow, "M6 -42.2 C10 -42 14.4 -41.4 17.4 -40 C19.6 -38.8 19.6 -36.4 18.6 -34.6 C17.4 -36 15.6 -36.2 13.4 -36 L6 -35.6 Z");
        fill(g, solid(rose), "M13 -37.6 a1.4 1.2 0 1 0 2.8 0 a1.4 1.2 0 1 0 -2.8 0");
      });
      fill(g, pick("#41587f", "#51699a"), "M-9.6 -44.4 C-10.4 -52 -5.4 -55.6 0 -55.6 C5.4 -55.6 10.4 -52 9.6 -44.4 Q0 -48 -9.6 -44.4 Z");
      line(g, solid(gold), 1.3, "M-9.2 -46 Q0 -49.4 9.2 -46");
      fill(g, solid(gold), `M${looks * 5.4 - 1.7} -51 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0`);
      const peak = looks * 9.4;
      fill(g, pick("#2f4262", "#36486c"), `M${peak - 7.4} -45.8 C${peak - 4} ${-48.4 + front} ${peak + 4} ${-48.4 + front} ${peak + 7.4} -45.8 C${peak + 5} ${-43.6 + front} ${peak - 5} ${-43.6 + front} ${peak - 7.4} -45.8 Z`);
    });
  };
  /** A gull whose body looks to the right, 50 high with its cap. `looks` goes from 1 to -1 when it turns its head, `leans` from one foot to the other. */
  const gull = (g: Pen, looks: number, leans: number, open: number) => {
    for (const [x, lifted] of [[-2.6, Math.max(0, leans) * 2.4], [4.6, Math.max(0, -leans) * 2.4]]) {
      line(g, orange, 1.7, `M${x} -9 V${-0.8 - lifted}`);
      fill(g, orange, `M${x - 1.8} ${0.4 - lifted} L${x} ${-2 - lifted} L${x + 6} ${0.4 - lifted} Z`);
    }
    at(g, 1, 0, leans * 0.035, 1, () => {
      outlined(g, white, "M-25 -13 C-15 -21 -6 -26 1 -27 C5 -30 4.4 -34 5 -37 L18 -37 C18.4 -32 20 -28 19 -21 C17.6 -12 10 -7.6 2 -7.6 C-7 -7.6 -14 -9 -25 -13 Z");
      fill(g, pick("#46505f", "#343c50"), "M-32 -9.6 L-12 -19 L-8 -11 Z");
      fill(g, pick("#a9b7c9", "#8492ab"), "M-23 -13.6 C-15 -21 -5 -25.4 4 -23.6 C11 -22 11.4 -15.6 6 -12.4 C-1 -8.6 -11 -10.4 -23 -13.6 Z");
      line(g, white, 1, "M-17 -13.4 C-9 -11.4 -2 -11.2 5 -13.6");
      at(g, 11.5, 0, 0, 1, () => head(g, looks, open));
    });
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[-84, 1]], { lit: [128, 1], end: 2 });
        litter(g, -46, 50, 7);
        at(g, BOLLARD.x + 47, 0, 0, 1, () => sack(g));
        at(g, BOLLARD.x, 0, 0, 1, () => largeBollard(g));
      },
      moves: (g, t) => {
        const looks = TURNS.reduce((way, when) => way * Math.cos(smooth((t - when) / 0.7) * Math.PI), 1);
        at(g, BOLLARD.x - 2, -BOLLARD.high, 0, 1, () => gull(g, looks, Math.sin((t / 60) * TAU * 9) ** 3, blinks(t, 5)));
      },
    },
  };
};
