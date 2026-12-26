import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { birchWood } from "./birchWood";

const [BIRCH, SHEEP] = [-44, 84];
/** The way the scarf takes: from the needles up over the branch, down again, and along the snow behind a heap of it. */
const SCARF = "M57 -24 C46 -14 36 -22 30 -44 C26 -60 22 -84 13 -84 C3 -84 3 -66 3 -48 C3 -24 6 -5 -16 -5 H-46";
/** A stripe is so long, and one of them is knitted every twenty seconds. */
const STRIPE = 13;
const WIDE = 11;

/** Changelog: a scarf that gets a little longer all the time, with a stripe of another colour every twenty seconds. The sheep knits it from what it has on. */
export const longScarf: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, drift, lantern, scarf, ice, pick } = birchWood(look);
  const inks = [tone(light ? 0.86 : 0.74, scarf), tone(light ? 0.8 : 0.7, light ? [214, 160, 70] : [224, 176, 102]), tone(light ? 0.7 : 0.62, ice)];
  const [wool, woolShade, skin, face] = [pick("#ece4d8", "#c3bbb2"), pick("#d3c7b6", "#a39a92"), pick("#eec3b4", "#cfa496"), pick("#a88f86", "#8d7a74")];

  const branch = (g: Pen) => {
    const twig = pick("#a59aa0", "#6f6c7a");
    line(g, twig, 3, "M-43 -62 C-30 -76 -8 -83 34 -80");
    line(g, twig, 1.2, "M-14 -79 L-6 -90 M20 -81 L32 -89 M34 -80 L42 -77");
  };
  const curls = (g: Pen, ink: string, places: readonly (readonly [x: number, y: number, r: number])[]) => {
    g.fillStyle = ink;
    g.beginPath();
    for (const [x, y, r] of places) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
    }
    g.fill();
  };
  /** Sitting, 52 high. On its tummy there is no wool any more. */
  const sheep = (g: Pen) => {
    fill(g, face, "M-11 1 V-8 H-5 V1 Z M5 1 V-8 H11 V1 Z");
    curls(g, woolShade, [[14, -8, 8], [18, -18, 8], [13, -28, 8]]);
    curls(g, wool, [[-13, -10, 8], [-15, -20, 8], [-10, -29, 8], [0, -31, 9], [10, -26, 9], [13, -15, 9], [6, -8, 9], [-4, -8, 9], [0, -20, 12]]);
    fill(g, skin, "M-12 -12 C-13 -20 -8 -24 -3 -23 C3 -22 5 -16 3 -10 C1 -5 -11 -5 -12 -12 Z");
    line(g, woolShade, 1, "M-8 -14 h1 M-3 -18 h1 M-3 -11 h1");
  };
  /** It looks down at the needles, or, with `up` at 1, at us. */
  const head = (g: Pen, open: number, up: number) => at(g, -3, -40 + 1.4 * (1 - up), -0.2 + 0.12 * up, 1, () => {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      fill(g, face, "M7 -4 C12 -8 19 -5 19 -1 C16 2.6 10 2.4 7 .6 Z");
      g.restore();
    }
    fill(g, face, "M-8.6 -5 C-8.6 -12 8.6 -12 8.6 -5 C9 2 7.4 11 0 11 C-7.4 11 -9 2 -8.6 -5 Z");
    curls(g, wool, [[-6, -8, 4.6], [0, -10.4, 5.4], [6, -8, 4.6]]);
    fill(g, pick("#c9aea4", "#a9938b"), "M-5 5.6 C-5 2.4 5 2.4 5 5.6 C5 9.4 3 11 0 11 C-3 11 -5 9.4 -5 5.6 Z");
    line(g, pick("#7a615a", "#594843"), 0.9, "M-1.6 5.4 L0 6.6 L1.6 5.4 M0 6.6 V8 M-2.4 9 Q0 10.2 2.4 9");
    eyes(g, [[-6 + 1.4 * up, 0.4 - 2 * up], [3 + 1.6 * up, 0.4 - 2 * up]], 1.8, open * (0.6 + 0.4 * up), pick("#2a1f20", "#141012"));
  });

  return {
    beside: {
      view: (g) => {
        wood(g, [[BIRCH, 88, 1, 0.01]], 2);
        branch(g);
        at(g, 23, 0, 0, 1, () => lantern(g));
        at(g, SHEEP, 0, 0, 1, () => sheep(g));
      },
      moves: (g, t) => {
        g.save();
        const way = new Path2D(SCARF);
        g.lineCap = "butt";
        g.lineJoin = "round";
        g.lineWidth = WIDE;
        g.strokeStyle = inks[0];
        g.stroke(way);
        // The two other colours come after each other from the needles on, and with the minute all of them are where they were.
        g.setLineDash([STRIPE, STRIPE * 2]);
        for (const i of [1, 2]) {
          g.lineDashOffset = -STRIPE * (i + t / 20);
          g.strokeStyle = inks[i];
          g.stroke(way);
        }
        g.restore();
        // How long it is already, only the heap of snow knows.
        drift(g, BIRCH + 6, 44, 15);
        const click = Math.sin((t / 60) * TAU * 40);
        // The thread comes from its own side.
        const [wooden, thread] = [pick("#c08a52", "#a88058"), `M${SHEEP - 6} -9 C${SHEEP - 14} -2 ${SHEEP - 22} -8 ${SHEEP - 24} -22`];
        if (light) line(g, wooden, 2.2, thread);
        line(g, wool, 1.2, thread);
        at(g, 60, -24, 0.5 + click * 0.09, 1, () => line(g, wooden, 1.7, "M-10 0 H7"));
        at(g, 60, -24, -0.62 - click * 0.09, 1, () => line(g, wooden, 1.7, "M-10 0 H14"));
        line(g, wool, 7, `M${SHEEP - 12} -24 L${SHEEP - 16} -19 M${SHEEP - 8} -28 L${SHEEP - 14} -30`);
        fill(g, face, `M${SHEEP - 21} ${-18 + click * 0.5} a3.4 3.2 0 1 0 6.8 0 a3.4 3.2 0 1 0 -6.8 0 M${SHEEP - 20} ${-31 - click * 0.5} a3.4 3.2 0 1 0 6.8 0 a3.4 3.2 0 1 0 -6.8 0`);
        at(g, SHEEP, 0, 0, 1, () => head(g, blinks(t, 6), smooth(((t + 0.7) % 20) / 0.6) * (1 - smooth((((t + 0.7) % 20) - 3.4) / 0.6))));
      },
    },
  };
};
