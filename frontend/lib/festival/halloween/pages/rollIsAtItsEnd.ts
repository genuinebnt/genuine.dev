import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Mood, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { quietEve } from "./quietEve";

const [MUMMY, WRAPPER, BASKET, TABLE] = [66, 112, 131, 171];
/** How long each half of an arm is. */
const ARM = 9.6;
/** How high the paper comes when the roll is at its end: up to the nose. */
const NOSE = 36;
/** Seconds of the minute: it looks through the empty tube, somebody has to sneeze, and it takes a new roll out of the basket. */
const [SPIES, SNEEZES, FETCHES] = [1.3, 5.2, 9.2] as const;
/** From when to when it winds. In between the one who is turned round and round gets dizzy. */
const WINDS = [[12, 26], [29.4, 42], [45, 56]] as const;
/** So many times each: at the end of it one sees its face again. */
const TURNS = [4, 4, 3] as const;
const ALL = TURNS.reduce((sum, times) => sum + times, 0);

/** One series: a mummy is being made of toilet paper, from the feet upwards, and at the nose the roll is at its end. */
export const rollIsAtItsEnd: MakeOwnPage = (look) => {
  const { light } = look;
  const { floor, pick, ink, burns, glass, shine } = quietEve(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, behind } = farAway(look, { day: [122, 108, 122], night: [160, 150, 176] });
  const [paper, paperShade, edge] = [pick("#fbf8f4", "#e0dad8"), pick("#dcd6da", "#a9a1ac"), pick("#c4bcc4", "#8d8594")];
  const [card, cardDark] = [ink(0.9, 0.7, [190, 150, 110]), ink(0.9, 0.5, [140, 100, 74])];
  const [green, greenDark] = [ink(0.86, 0.72, [112, 158, 96]), ink(0.9, 0.58, [84, 126, 74])];
  const [cape, capeInside, capeDark] = [pick("#5d4f7c", "#5b5080"), pick("#d9606a", "#b24f5a"), pick("#463b62", "#413862")];
  const [wood, woodDark] = [ink(0.8, 0.6, [158, 116, 88]), ink(0.86, 0.5, [122, 86, 66])];
  const [black, ginger] = [pick("#3a3038", "#544a58"), pick("#c8764a", "#a8623f")];

  /** The hall: a board with hooks, a coat, a hat, and a broom that is not only for sweeping today. */
  const hall = (g: Pen) => {
    fill(g, near, "M-250 -74H-86V-69H-250Z");
    fill(g, pale, "M-236 -68C-246 -60 -248 -44 -246 -22H-212C-210 -44 -212 -60 -222 -68Z");
    line(g, near, 1.2, "M-229 -64V-24M-190 -69V-64M-160 -69V-64M-129 -69V-64");
    fill(g, near, "M-104 -28L-113 -2H-91L-98 -28Z");
    line(g, near, 2.4, "M-101 -27L-97 -68");
    fill(g, pale, "M-180 -26H-140V-22H-180Z");
    line(g, pale, 2.4, "M-175 -24V0M-145 -24V0");
  };
  /** A pointed hat hangs from the middle hook and sways, for somebody runs up and down here all day. */
  const hat = (g: Pen, t: number) => at(g, -160, -66, 0.12 * Math.sin((t / 60) * TAU * 14), 1, () => {
    fill(g, near, "M-3 0C-8 8 -9 14 -10 19H10C9 12 6 3 2 0Z");
    oval(g, near, 0, 19.6, 17, 3.2);
  });

  const lampTable = (g: Pen) => {
    line(g, woodDark, 2.6, `M${TABLE - 11} -24L${TABLE - 13} 0M${TABLE + 11} -24L${TABLE + 13} 0`);
    fill(g, wood, `M${TABLE - 16} -28H${TABLE + 16}V-23.6H${TABLE - 16}Z`);
    fill(g, ink(0.86, 0.6, [120, 150, 150]), `M${TABLE - 5} -28C${TABLE - 9} -33 ${TABLE - 6} -38 ${TABLE - 1.4} -39.6H${TABLE + 1.4}C${TABLE + 6} -38 ${TABLE + 9} -33 ${TABLE + 5} -28Z`);
    fill(g, glass("#efd2a2", "#f9c878"), `M${TABLE - 8} -58H${TABLE + 8}L${TABLE + 14} -40H${TABLE - 14}Z`);
    if (burns) fill(g, "#ffe9b8", `M${TABLE - 4} -53H${TABLE + 4}L${TABLE + 8} -40H${TABLE - 8}Z`);
    line(g, ink(0.7, 0.6, [206, 140, 84]), 1.2, `M${TABLE - 8} -58H${TABLE + 8}M${TABLE - 14} -40H${TABLE + 14}`);
  };
  /** A roll that stands upright, 0, 0 its middle and `r` thick. The last there is of it is the tube. */
  const roll = (g: Pen, r: number) => {
    if (r > 2.6) {
      fill(g, paper, `M${-r} -5H${r}V5Q0 ${5 + r * 0.5} ${-r} 5Z`);
      line(g, edge, 0.6, `M${-r} -5V5Q0 ${5 + r * 0.5} ${r} 5V-5`);
      oval(g, edge, 0, -5, r + 0.3, r * 0.3 + 0.3);
      oval(g, paper, 0, -5, r - 0.3, r * 0.3 - 0.2);
      oval(g, card, 0, -5, 2.4, 0.9);
      oval(g, cardDark, 0, -5, 1.6, 0.5);
      return;
    }
    // One last scrap is still stuck to it.
    fill(g, paper, "M-2 -4.4L-7.4 -3L-6 -1L-8 1L-5.6 2.4L-6.4 5L-2 4.6Z");
    line(g, edge, 0.6, "M-2 -4.4L-7.4 -3L-6 -1L-8 1L-5.6 2.4L-6.4 5L-2 4.6");
    fill(g, card, "M-2.7 -5.4H2.7V5.4Q0 6.6 -2.7 5.4Z");
    oval(g, cardDark, 0, -5.4, 2.7, 0.9);
    line(g, cardDark, 0.5, "M-2.4 -1L2.4 -3M-2.4 3L2.4 1");
  };
  const basket = (g: Pen, isFront: boolean) => at(g, BASKET, 0, 0, 1, () => {
    if (!isFront) {
      fill(g, woodDark, "M-12 -12H12L10 -6H-10Z");
      for (const [x, y] of [[-6.4, -11], [6, -10.6]]) at(g, x, y, 0, 1, () => roll(g, 5));
      return;
    }
    fill(g, wood, "M-12.6 -10H12.6L10 1H-10Z");
    line(g, woodDark, 0.8, "M-12 -6.4Q-9 -4.6 -6 -6.4T0 -6.4T6 -6.4T12 -6.4M-11 -2.6Q-8.2 -1 -5.5 -2.6T0 -2.6T5.5 -2.6T11 -2.6");
    line(g, woodDark, 1.6, "M-12.6 -10H12.6");
  });

  /** A head that is turned right round: the face goes to one side and out of sight, and comes back from the other. */
  const turned = (g: Pen, angle: number, mood: Mood) => {
    const [side, ahead] = [Math.sin(angle) < 0 ? -1 : 1, Math.cos(angle)];
    const face = () => head(g, { skin: skins.brown, hair: "bob", ink: black }, mood);
    if (ahead > 0.999) return face();
    const back = "M-10.6 -9C-12.2 -22.6 12.2 -22.6 10.6 -9L11 -1.4Q8 1.4 5.6 .4H-5.6Q-8 1.4 -11 -1.4Z";
    fill(g, skins.brown.shade, "M-3 -3h6v5q-3 2 -6 0Z");
    fill(g, black, back);
    // The strands of the back go round with it.
    line(g, pick("#544650", "#6a5e6e"), 0.7, [-0.5, 0, 0.5].map((k) => Math.cos(angle + Math.PI + k) > 0.1 ? 10 * Math.sin(angle + Math.PI + k) : 0).filter(Boolean).map((x) => `M${x * 0.6} -18Q${x * 1.05} -10 ${x} -2`).join(""));
    if (ahead < -0.72) return;
    g.save();
    g.clip(new Path2D(back));
    at(g, side * (ahead > 0 ? 9.6 * Math.sqrt(1 - ahead * ahead) : 9.6 - 8 * ahead), 0, 0, 1, () => {
      g.scale(0.44 + 0.56 * Math.max(0, ahead), 1);
      face();
    });
    g.restore();
  };
  /** The one that stands still, or nearly. `angle` is how far it has been turned round, `level` how far up the paper comes. */
  const mummy = (g: Pen, angle: number, level: number, mood: Mood) => {
    g.scale(0.84 + 0.16 * Math.abs(Math.cos(angle)), 1);
    line(g, green, 6.4, "M-4 -14V-3M4 -14V-3");
    for (const side of [-1, 1]) fill(g, paperShade, `M${side * 4 - 3.6} 1Q${side * 4 - 4} -3.6 ${side * 4} -3.6T${side * 4 + 3.6} 1Z`);
    line(g, greenDark, 5, "M-7.6 -25Q-12 -20 -11 -13M7.6 -25Q12 -20 11 -13");
    fill(g, green, "M-9 -11C-10.4 -21 -9 -28.6 -4.6 -29.6H4.6C9 -28.6 10.4 -21 9 -11Z");
    at(g, 0, -29.4, 0, 1, () => turned(g, angle, mood));
    if (level < 1) return;
    const top = -level;
    g.save();
    g.beginPath();
    g.moveTo(-20, 2);
    g.lineTo(-20, top + 1.8);
    g.quadraticCurveTo(0, top + 4.4, 20, top - 1.4);
    g.lineTo(20, 2);
    g.clip();
    const wound = "M-9 1C-9.6 -8 -14 -13 -13 -22C-12.6 -27 -9.4 -28.4 -10 -31C-11.2 -34 -11 -38 -10.6 -42H10.6C11 -38 11.2 -34 10 -31C9.4 -28.4 12.6 -27 13 -22C14 -13 9.6 -8 9 1Z";
    fill(g, paper, wound);
    g.clip(new Path2D(wound));
    fill(g, paperShade, "M4 2Q9 -20 4 -44H16V2Z");
    // Nobody has ever wound a straight one.
    line(g, edge, 0.8, [2, 6.4, 11, 15, 19.6, 24, 28.4, 32.6, 37].map((y, i) => `M-15 ${-y}Q${3 * Math.cos(angle + i * 2.5)} ${-y + 4.4} 15 ${-y - (i % 3) * 1.1}`).join(""));
    line(g, edge, 1.6, wound);
    line(g, edge, 0.8, `M-20 ${top + 1.8}Q0 ${top + 4.4} 20 ${top - 1.4}`);
    g.restore();
  };
  /** What came down when somebody sneezed. */
  const heap = (g: Pen, high: number) => {
    if (high < 0.03) return;
    at(g, MUMMY, 1, 0, 1, () => {
      g.scale(0.7 + 0.3 * high, high);
      const shape = "M-26 0C-28 -5 -21 -8 -17 -6C-16 -11 -8 -12 -5 -8.6C-1 -13 7 -12.4 8.6 -8C13 -11.4 20 -9 19.6 -5C25 -6 28 -2 26 0Z";
      fill(g, paper, shape);
      line(g, edge, 0.8, `${shape}M-17 -6Q-13 -7 -12 -3.4M-5 -8.6Q-1 -8 -1.4 -4M8.6 -8Q12 -7 11 -3.4M-22 -2q3 -2.4 6 0M2 -2q4 -2.4 7 0M15 -3q3 -1.6 5 .6`);
    });
  };
  /** The other one has its cape on already. `at` is where it holds the roll, seen from its feet; `leans` how far it bends to the basket. */
  const wrapper = (g: Pen, [x, y]: Place, leans: number, spies: number, mood: Mood, draw: () => void) => {
    line(g, black, 5.4, "M-3.6 -13V-3M4 -13V-3");
    fill(g, black, "M-8 1Q-8 -3.4 -4 -3.4H-1V1ZM0 1Q0 -3.4 4 -3.4H7V1Z");
    at(g, 0, -12, 0.42 * leans, 1, () => {
      fill(g, cape, "M-6 -17C-9 -10 -10 0 -12 7Q-2 10 13 7C13 -2 10 -12 6 -17Z");
      fill(g, capeInside, "M-6 -17C-8 -10 -7.4 -2 -6.6 6.4L4 6.6C5 -2 4 -12 3 -17Z");
      fill(g, pick("#f3efe8", "#cfc7c4"), "M-4.8 -17C-6 -10 -5.4 -4 -5 0H2.6C3.4 -6 3 -12 2 -17Z");
      // The collar stands up behind the ears.
      fill(g, cape, "M-7 -16L-11.4 -24.6L-1 -18.6L9.6 -25L7 -16Q0 -13.4 -7 -16Z");
      at(g, 0, -17.6, -0.3 * leans, 1, () => {
        head(g, { skin: skins.fair, hair: "fringe", ink: ginger }, mood);
      });
    });
    const [shoulder, hand]: readonly Place[] = [[-4 + 9 * leans, -26 + 3 * leans], [x + 2.4, y + 2.4 - 2 * spies]];
    draw();
    arm(g, capeDark, 5, skins.fair, shoulder, elbow(shoulder, hand, ARM, [-0.4, 1]), hand);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => hall(g));
        floor(g, [-330, RIGHT + 60], light ? [176, 150, 140] : [92, 80, 96]);
        shine(g, TABLE, -47, 48, 1.1);
        lampTable(g);
      },
      moves: (g, t) => {
        behind(g, () => hat(g, t));
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const wound = WINDS.reduce((sum, [from, to], i) => sum + smooth((t - from) / (to - from)) * TURNS[i], 0) / ALL;
        const isWound = t < SNEEZES + 1.4;
        const falls = smooth((t - SNEEZES - 0.7) / 0.5);
        const level = isWound ? NOSE * (1 - falls) : NOSE * wound;
        const isEmpty = t < FETCHES + 1.3 || t > 55.4;
        const dizzy = momentOf(t, [WINDS[0][1], WINDS[1][1]], 2.4, 0.4);
        const spies = momentOf(t, [SPIES], 2.7, 0.5);
        const laughs = momentOf(t, [SNEEZES + 1], 2.8, 0.3);
        const fetches = momentOf(t, [FETCHES], 1.5, 0.6);
        const sneeze = momentOf(t, [SNEEZES - 0.5], 0.8, 0.4);
        const jolts = momentOf(t, [SNEEZES + 0.55], 0.2, 0.12);
        const winds = t > WINDS[0][0] && t < WINDS[2][1] && dizzy < 0.5;

        heap(g, smooth((t - SNEEZES - 0.9) / 0.5) * (1 - smooth((t - 16) / 24)));
        basket(g, false);
        const thick = isEmpty ? 0 : 6.8 - 4.2 * wound;
        const [hold, spy, inside]: Place[] = [[-19, -24 - 5 * wound * (1 - smooth((t - 56.4) / 1.4)) + 0.6 * (winds ? often(ALL * 4) : 0)], [-12.4, -38.4], [15, -11.4]];
        const place = mix(mix(hold, spy, spies), inside, fetches);
        // The strip goes from the back of the one to the roll of the other.
        const strip = smooth((t - WINDS[0][0] + 0.8) / 0.8) * (1 - smooth((t - 55.8) / 0.4));
        if (strip > 0.02) {
          const [from, to] = [[MUMMY + 6, -Math.max(2, level) + 2], [WRAPPER + place[0], place[1]]];
          const [x, y] = [from[0] + (to[0] - from[0]) * (1 - strip), from[1] + (to[1] - from[1]) * (1 - strip)];
          const sag = 3 + 1.4 * often(ALL * 2);
          line(g, edge, 6.6, `M${x} ${y}Q${(x + to[0]) / 2} ${(y + to[1]) / 2 + sag} ${to[0]} ${to[1]}`);
          line(g, paper, 5.6, `M${x} ${y}Q${(x + to[0]) / 2} ${(y + to[1]) / 2 + sag} ${to[0]} ${to[1]}`);
        }
        at(g, MUMMY, 0, 0.03 * dizzy * often(40) + 0.05 * jolts, 1, () =>
          mummy(g, wound * TAU * ALL, level, {
            gaze: [isEmpty ? 0.9 * (1 - spies * 0.2) : 0, isEmpty ? 0.3 - 0.8 * sneeze : 0],
            open: (1 - sneeze) * (1 - dizzy) * blinks(t, 17), laughs: 0.9 * laughs, says: 0.7 * dizzy, brows: 1.2 * smooth((t - 56.4) / 0.4) + (t < SNEEZES ? 1.2 * (1 - sneeze) : 0),
          }));
        at(g, WRAPPER, 0, 0, 1, () => wrapper(g, place, fetches, spies, {
          gaze: [-0.9 + 1.8 * fetches, 0.1 + 0.5 * fetches + 0.4 * (t > 56 ? 1 : 0)], open: blinks(t, 13), laughs: 0.9 * laughs, brows: spies + (t > 56 ? 1 : 0),
        }, () => at(g, place[0], place[1], -1.5 * spies, 1, () => roll(g, thick))));
        basket(g, true);
      },
    },
  };
};
