import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { PICTURE_LOOP } from "../../stage";
import { birchWood } from "./birchWood";

const PUP = 74;
/** Where the breath leaves its mouth, and where the moon hangs in the end. */
const [MOUTH, MOON] = [{ x: 47, y: -53 }, { x: 2, y: -60, r: 22 }];
/** The seconds of a minute at which it howls: not quite as long after each other each time. */
const HOWLS = [0, 19, 41];
/** After a howl the breath gathers, and from second to second it becomes the moon. That drifts apart when the next howl begins, and needs so long to be gone. Whoever opens the page finds the moon there. */
const [BECOMES, PARTS, FROM] = [[4, 6.6], 5, 9];
/** The breath: where each wisp of it goes, how large it gets, and how much later than the first it sets out. */
const WISPS = Array.from({ length: 16 }, (_, i) => {
  const [far, round] = [MOON.r * 0.72 * Math.sqrt((i + 0.5) / 16), i * 2.4];
  return { x: far * Math.cos(round), y: far * Math.sin(round), r: 10 + (i % 3) * 1.6, late: i * 0.17 };
});

/** Glossary: it is so cold that one can see what is said. The wolf pup knows one word: its breath gathers and is the moon it howls at. */
export const howledMoon: MakeOwnPage = (look) => {
  const { light } = look;
  const { wood, drift, warm, pick } = birchWood(look);
  const [fur, dark, pale] = [pick("#a39692", "#8d828a"), pick("#857874", "#70666f"), pick("#f3ece6", "#cfc8cc")];
  const ink = pick("#2b2528", "#141015");
  const [breath, shine]: Rgb[] = light ? [[150, 182, 218], [176, 202, 230]] : [[196, 212, 238], [255, 240, 212]];

  /** One howl's breath, so many seconds after it began. It begins to drift apart after `lasts`. */
  const word = (g: Pen, since: number, lasts: number, t: number) => {
    const moon = smooth((since - BECOMES[0]) / (BECOMES[1] - BECOMES[0])) * (1 - smooth((since - lasts) / 2.2));
    const apart = Math.max(0, since - lasts) / PARTS;
    WISPS.forEach(({ x, y, r, late }, i) => {
      const goes = smooth((since - late) / 3);
      const there = smooth((since - late) / 0.5) * (1 - moon) * (1 - smooth(apart * 1.5 - 0.5 - (i % 4) * 0.05));
      if (there < 0.01) return;
      const away = 1 + apart * 1.5;
      const curls = Math.sin(t * 0.9 + i * 1.7) * 1.6;
      glow(g, MOUTH.x + (MOON.x + x * away - apart * 10 - MOUTH.x) * goes, MOUTH.y + (MOON.y + y * away * 0.8 + curls * goes - MOUTH.y) * goes, 2.5 + (r - 0.5) * goes + apart * 4, breath, there * (light ? 0.5 : 0.42));
    });
    if (moon < 0.01) return;
    if (!light) glow(g, MOON.x, MOON.y, 34, warm, 0.5 * moon);
    g.globalAlpha = moon;
    at(g, MOON.x, MOON.y + Math.sin((t / 60) * TAU * 8) * 0.7, 0, 1, () => {
      // Breath has no edge.
      const soft = g.createRadialGradient(0, 0, 0, 0, 0, MOON.r);
      for (const [share, much] of [[0, 1], [0.8, 0.96], [0.92, 0.6], [1, 0]] as const) soft.addColorStop(share, `rgba(${shine},${much})`);
      fill(g, soft, `M${-MOON.r} 0 a${MOON.r} ${MOON.r} 0 1 0 ${2 * MOON.r} 0 a${MOON.r} ${MOON.r} 0 1 0 ${-2 * MOON.r} 0`);
      for (const [x, y, r] of [[-7, -6, 7.4], [7, 6, 8.4], [6, -10, 4.4], [-7, 9, 4]] as const) glow(g, x, y, r, light ? [120, 152, 192] : [206, 178, 146], 0.55 * moon);
    });
    g.globalAlpha = 1;
  };
  /** Sitting, seen from the side, all but its head and its tail. */
  const body = (g: Pen) => {
    fill(g, fur, "M-9 1 C-9 -10 -14 -22 -9 -32 C-3 -38 7 -33 12 -21 C20 -14 21 -4 17 1 Z");
    fill(g, pale, "M-9.6 -6 C-10 -14 -14 -22 -9.4 -32 C-3 -30 -2 -18 -3.4 -4 Z");
    fill(g, dark, "M3 1 C2 -10 8 -16 14 -14 C20 -11 20 -3 17 1 Z");
    fill(g, pale, "M-13 1 C-13 -3.4 -3 -3.6 -3 1 Z M1 1 C1 -3 11 -3 11 1 Z");
  };
  /** Its head from the side, looking left; it is tipped back later. `says` is how far its mouth is open. */
  const head = (g: Pen, says: number) => {
    fill(g, dark, "M3 -6 L15 -13 L11 1 Z");
    fill(g, pale, `M-4 3 L${-14 + 2 * says} ${5 + 3.4 * says} Q${-13 + 2 * says} ${8 + 3 * says} -8 ${8 + 2 * says} Q0 11 4 6 Z`);
    fill(g, pick("#a4564f", "#7d4541"), `M-3 3 L-14 2.4 L${-13 + 2 * says} ${4.6 + 3 * says} Q-8 ${5 + 2.4 * says} -3 6 Z`);
    fill(g, fur, "M-10 -4.6 C-7 -11 2 -12.6 7 -8 C12 -3.6 11 5 5 8.4 C1 10 -2 7 -5 4.4 L-16 3.6 C-19.4 2 -19 -2.6 -16 -3.4 Z");
    fill(g, pale, "M-17 -1 C-11 -1.4 -7 -.6 -4 2 C-1 5 2 6 4 8.6 C0 9.6 -3 6.4 -5 4.4 L-16 3.6 C-18 2.6 -18.4 .4 -17 -1 Z");
    fill(g, ink, "M-19.6 -1.6 a2.7 2.4 0 1 0 5.4 0 a2.7 2.4 0 1 0 -5.4 0");
    line(g, ink, 1.1, "M-7.4 -4 Q-5 -1.8 -2.4 -3.8");
    fill(g, fur, "M4 -5 L12 -18 L13 -2 Z");
    fill(g, pick("#e2bdb4", "#a98a8c"), "M7 -6 L11 -13.6 L11.4 -4 Z");
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [], 2, [128, 150]);
        drift(g, 0, 54, 6);
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        const sways = Math.sin((t / 60) * TAU * 14);
        let says = 0;
        HOWLS.forEach((when, i) => {
          const since = (t - when + PICTURE_LOOP) % PICTURE_LOOP;
          const lasts = ((HOWLS[i + 1] ?? PICTURE_LOOP) - when) - 0.6;
          says = Math.max(says, smooth(since / 0.7) * (1 - smooth((since - 3.4) / 1.2)));
          if (since < lasts + PARTS) word(g, since, lasts, t);
        });
        at(g, PUP, 0, 0, 1, () => {
          at(g, 16, -3, 0.1 * sways, 1, () => {
            line(g, fur, 7, "M0 0 C8 1 14 -3 16 -9");
            line(g, pale, 5, "M16 -8 L16.6 -10.4");
          });
          body(g);
          at(g, -6 + 0.6 * says, -38 - sways * 0.4, 0.5 + 0.28 * says, 1, () => head(g, says));
        });
      },
    },
  };
};
