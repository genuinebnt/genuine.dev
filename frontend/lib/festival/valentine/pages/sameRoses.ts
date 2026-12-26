import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown, type House } from "./smallTown";

const [MAN, WOMAN, BOY, SIGN] = [24, 72, 109, 134];
/** Each of the two holds the same three roses, in the same paper, and there they are side by side. */
const BOUQUETS = [39.6, 56.4] as const;
/** Seconds of every twenty: the two have looked at each other's roses, and now they look at what the boy has. One of them is a little ashamed; the boy notices, and nobody has looked. */
const [CACTUS, ASHAMED, CAUGHT] = [3, 8.4, 11.8];
/** Shops and houses, and between two of them another street. Behind those who wait there is nothing. */
const HOUSES: readonly House[] = [[-262, 36, 54, 0, 2], [-178, 42, 46, 16, 2], [-96, 48, 62, 20, 0], [-46, 44, 35, 0, 0], [164, 40, 38, 15, 2]];
const AT_HOME = [[0], [0, 3], [], [], [1]];
/** How long each half of an arm is: his, hers, and that of the boy. */
const ARMS = [9.8, 8, 11.6] as const;
/** The bus is seen in the other street for a while. It goes past there, and it does not come here. */
const BUS = { from: -134, to: -96, comes: 24, goes: 40 };

type Clothes = { coat: string; coatDark: string; trousers: string; shoe: string; tall: number; hem: number };

/** Series: one after the other at the bus stop, on the evening of the 14th. Two have had the same idea, and one a better one. */
export const sameRoses: MakeOwnPage = (look) => {
  const { light } = look;
  const kit = quietPark(look);
  const { ground, burns, shine, shed, glass, rose, ink, pick, edge } = kit;
  const { skinOf, hairOf, warmEdge, face } = faces(look, kit);
  const { near, lit, awake, behind, houses } = smallTown(look);
  const [his, hers, theirs] = [skinOf("brown"), skinOf("fair"), skinOf("light")];
  const white = pick("#ffffff", "#dcd6d8");
  const grey = ink(0.72, 0.66, light ? [132, 126, 136] : [178, 174, 186]);
  const [blond, black] = [hairOf([214, 164, 96]), hairOf([50, 46, 58])];
  const suit: Clothes = { coat: ink(0.86, 0.6, [98, 112, 146]), coatDark: ink(0.9, 0.5, [74, 86, 118]), trousers: ink(0.84, 0.44, [84, 82, 98]), shoe: ink(0.88, 0.4, [80, 60, 58]), tall: 54, hem: -11 };
  const windbreaker: Clothes = { coat: ink(0.88, 0.62, [84, 158, 152]), coatDark: ink(0.9, 0.52, [60, 126, 122]), trousers: ink(0.8, 0.46, [84, 92, 120]), shoe: ink(0.88, 0.6, [232, 150, 112]), tall: 50, hem: -17 };
  const hoodie: Clothes = { coat: ink(0.9, 0.64, [240, 182, 84]), coatDark: ink(0.92, 0.54, [212, 146, 54]), trousers: ink(0.76, 0.46, [104, 112, 136]), shoe: ink(0.88, 0.6, [126, 164, 140]), tall: 59, hem: -20 };
  const [helmet, bow] = [ink(0.88, 0.7, [246, 240, 232].map((v) => v * (light ? 0.9 : 1))), ink(0.96, 0.78, [214, 36, 62])];
  const [green, terracotta] = [ink(0.9, 0.62, [66, 146, 88]), ink(0.88, 0.62, [204, 124, 88])];
  const music = ink(0.84, 0.6, [110, 150, 176]);

  /** Legs and body. The shoulders are 18 under the top of the head. */
  const body = (g: Pen, { coat, coatDark, trousers, shoe, tall, hem }: Clothes) => {
    for (const side of [-1, 1]) {
      line(g, trousers, 5, `M${side * 3.4} ${hem - 1}V-3.6`);
      fill(g, shoe, `M${side * 3.8 - 3.6} 1V-1.6Q${side * 3.8} -4.4 ${side * 3.8 + 3.8} -1.4V1Z`);
    }
    const top = -tall + 18;
    fill(g, coat, `M-7.8 ${hem}L-7.6 ${top + 4.6}Q-7.2 ${top} 0 ${top - 1.4}Q7.2 ${top} 7.6 ${top + 4.6}L7.8 ${hem}Q0 ${hem + 1.4} -7.8 ${hem}Z`);
    line(g, coatDark, 0.8, `M0 ${top}V${hem}`);
  };
  /** From the shoulder over the elbow to the hand. */
  const arm = (g: Pen, { coat, coatDark }: Clothes, skin: string, [sx, sy]: readonly [number, number], [ex, ey]: readonly [number, number], [hx, hy]: readonly [number, number]) => {
    for (const [colour, wide] of [[coatDark, 5.4], [coat, 4.5]] as const) line(g, colour, wide, `M${sx} ${sy}L${ex} ${ey}L${hx} ${hy}`);
    oval(g, skin, hx + (hx - ex) * 0.12, hy + (hy - ey) * 0.12, 2.3, 2.3);
  };
  /** Three roses in white paper, as they are sold at the station. */
  const roses = (g: Pen) => {
    for (const [i, [x, y]] of ([[-4, -8.8], [4, -8.8], [0, -13]] as const).entries()) rose(g, x, y, 4.5, i * 1.3);
    const paper = "M-2 8L-8 -7Q-4 -4.6 0 -7Q4 -4.6 8 -7L2 8Z";
    fill(g, pick("#fff8ee", "#d8cac2"), paper);
    line(g, edge, 0.5, paper);
    line(g, edge, 0.5, "M-1.4 6L-3.4 -4.6M1.4 6L3.4 -4.6");
  };
  /** Its pot stands on 0, 0. */
  const cactus = (g: Pen) => {
    fill(g, green, "M-5.6 -9C-7.8 -17 -5 -22.6 0 -22.6C5 -22.6 7.8 -17 5.6 -9Z");
    line(g, ink(0.86, 0.5, [74, 118, 82]), 0.7, "M-2.4 -10C-3.8 -15 -2.8 -20 -1.4 -22M2.4 -10C3.8 -15 2.8 -20 1.4 -22");
    for (const [x, y] of [[-6.4, -16], [6.4, -16], [-5, -20.4], [5, -20.4], [0, -16]] as const) line(g, white, 0.6, `M${x - 0.9} ${y - 0.8}l1.8 1.4M${x + 0.9} ${y - 0.8}l-1.8 1.4`);
    fill(g, terracotta, "M-5.4 -9H5.4L4.2 0H-4.2ZM-6.4 -10.4H6.4V-7.4H-6.4Z");
    // It had to have a bow.
    fill(g, bow, "M0 -23.4L-5.4 -26.8V-20.6ZM0 -23.4L5.4 -26.8V-20.6ZM-1.4 -24.8H1.4V-22H-1.4Z");
  };
  /** The sign of the stop, with a bus on it: the one light. */
  const sign = (g: Pen) => {
    line(g, pick("#6b7284", "#555d70"), 1.8, "M0 1V-44");
    fill(g, pick("#6b7284", "#555d70"), "M-5 1Q-4 -2 0 -2Q4 -2 5 1Z");
    const plate = glass("#5f93a6", "#ffdf9e");
    fill(g, plate, "M-9 -65Q-9 -67 -7 -67H7Q9 -67 9 -65V-46Q9 -44 7 -44H-7Q-9 -44 -9 -46Z");
    fill(g, burns ? "#5b4a42" : "#ffffff", "M-5.4 -61.4Q-5.4 -63 -4 -63H4Q5.4 -63 5.4 -61.4V-50.6H-5.4ZM-4.4 -50.6H-2V-48.4H-4.4ZM2 -50.6H4.4V-48.4H2Z");
    fill(g, plate, "M-4 -61H4V-55.6H-4Z");
    for (const x of [-3.2, 3.2]) oval(g, plate, x, -53, 0.9);
  };
  /** One of the windows of the tall house is a large one, and there two dance with a baby. */
  const dancers = (g: Pen, sways: number) => at(g, -73, -31, 0, 1, () => {
    fill(g, awake, "M-6 0V-13H6V0Z");
    at(g, 0, 0, 0.07 * sways, 1, () => fill(g, pick("rgba(96,78,110,.36)", "rgba(24,20,34,.62)"), "M-3.6 0C-4 -4 -3.6 -6.4 -2 -7C-3.6 -8.4 -2.6 -10.6 -1.2 -10.4C.2 -10.2 .2 -8.6 -.2 -7.6L.6 -7.2C.2 -8.6 1.4 -9.6 2.4 -9C3.6 -8.4 3.2 -7 2.6 -6.4C4 -5.6 4 -3 3.6 0Z"));
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          houses(g, HOUSES, AT_HOME);
          for (const [x, y] of [[-88, -55], [-60, -55], [-58, -34]] as const) fill(g, near, `M${x} ${y}h4.8v6.8h-4.8Z`);
          // The shops: a door, a large window, and one has its awning out.
          fill(g, near, "M-40 -5V-19h21V-5ZM-14 0V-19h7V0ZM-90 0V-19h8V0ZM-78 -5V-19h22V-5Z");
          fill(g, near, `M-46 -30H-2L2 -21${Array.from({ length: 6 }, () => "a4.33 3 0 0 1 -8.66 0").join("")}Z`);
        });
        ground(g);
        shine(g, SIGN, -46, 48, 1.15);
        shed(g, SIGN, -55, 20, 0.24);
        at(g, SIGN, 0, 0, 1, () => sign(g));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        dancers(g, often(12));
        // Far away the bus, with its lights on.
        const { from, to, comes, goes } = BUS;
        if (t > comes && t < goes + 6) {
          g.save();
          g.clip(new Path2D(`M${from} -40H${to}V1H${from}Z`));
          at(g, from - 28 + 34 * smooth((t - comes) / 6) + 34 * smooth((t - goes) / 6), 0, 0, 1, () => {
            fill(g, near, "M0 -2V-13Q0 -14.6 1.6 -14.6H24Q26 -14.6 26 -12V-2Z");
            for (const x of [2.4, 8, 13.6]) fill(g, lit, `M${x} -12.4h4.2v4.6h-4.2Z`);
            fill(g, lit, "M19.4 -12.4H24V-7.4H19.4ZM24 -5h2v1.8h-2Z");
            for (const x of [6, 20]) oval(g, near, x, -1.6, 2.2);
          });
          g.restore();
        }
        const [cactusSeen, ashamed, caught] = [momentOf(since, [CACTUS], 5, 0.4), momentOf(since, [ASHAMED], 3, 0.4), momentOf(since, [CAUGHT], 3.6, 0.35)];
        const each = Math.max(0, 1 - cactusSeen - ashamed - caught);
        const beat = Math.max(0, often(60)) * (1 - caught);
        at(g, MAN, 0, 0, 1, () => {
          body(g, suit);
          fill(g, white, "M-3.4 -37L0 -28L3.4 -37Z");
          fill(g, ink(0.88, 0.56, [120, 146, 122]), "M-1.3 -36H1.3L1.7 -29L0 -26.6L-1.7 -29Z");
          arm(g, suit, his.skin, [-6.4, -32], [-10, -25], [-9 + 1.4 * ashamed, -17]);
          at(g, 0, -45.4, 0.05 * cactusSeen, 1, () => {
            const turn = 0.9 * each + 0.95 * cactusSeen - 0.6 * ashamed - 0.8 * caught;
            oval(g, grey, -turn * 1.6, -1.8, 9.2, 8.8);
            const { x, wide, mouth } = face(g, his, grey, { turn, down: 1.2 * each + 0.9 * cactusSeen + 2.2 * ashamed - 1.8 * caught, open: blinks(t, 14), lift: 1.4 * Math.max(cactusSeen, caught), smile: 0.5 + 0.3 * each - 0.7 * ashamed });
            line(g, grey, 1.8, `M${x - 3 * wide} ${mouth - 0.6}Q${x} ${mouth - 2.4} ${x + 3 * wide} ${mouth - 0.6}`);
            at(g, -turn * 1.9, 0, 0, 1, () => fill(g, grey, "M-8.8 -.6C-9.8 -8 -5 -10.9 0 -10.9C5 -10.9 9.8 -8 8.8 -.6C8.2 -4.6 5.6 -6.4 0 -6.6C-5.6 -6.4 -8.2 -4.6 -8.8 -.6Z"));
            warmEdge(g, 1, 9.6, 9.4);
          });
          // His own he would rather not have with him just now.
          const [hx, hy] = [BOUQUETS[0] - MAN - 2 * ashamed, -19 + 5 * ashamed];
          at(g, hx, hy, 0.03 * often(9) - 0.3 * ashamed, 1, () => { g.translate(0, -5); roses(g); });
          const holds: Place = [hx - 1.4, hy + 0.4];
          arm(g, suit, his.skin, [6.4, -32], elbow([6.4, -32], holds, ARMS[0], [-0.2, 1]), holds);
        });
        at(g, WOMAN, 0, 0, 1, () => {
          const turn = -0.9 * each + 0.95 * (cactusSeen + ashamed) - 0.85 * caught;
          at(g, -turn * 7.6, -36, 0.1 * turn, 1, () => line(g, blond, 4.2, `M0 0Q${-turn * 3} 4 ${-turn * 2 + 0.6 * often(14)} 11`));
          body(g, windbreaker);
          arm(g, windbreaker, hers.skin, [6.4, -28], [9.8, -21], [8.6, -14.6]);
          at(g, 0, -41.4, 0.05 * cactusSeen, 1, () => {
            oval(g, blond, -turn * 1.4, 0, 9.2, 9);
            face(g, hers, blond, { turn, down: 1.2 * each + 0.7 * (cactusSeen + ashamed) - 1.6 * caught, open: blinks(t, 17), lift: 1.3 * Math.max(cactusSeen, caught), smile: 0.7 + 0.6 * ashamed });
            // The helmet, and its strap under the chin.
            line(g, windbreaker.coatDark, 1, `M${-turn * 8.4} 2.6Q${-turn * 5.6} 9 ${turn * 1.2} 9.4`);
            at(g, -turn * 1.4, 0, 0, 1, () => {
              fill(g, helmet, "M-10.2 -3.6C-11 -11 -6 -14 0 -14C6 -14 11 -11 10.2 -3.6Q0 -6.6 -10.2 -3.6Z");
              line(g, windbreaker.coatDark, 1.1, "M-5.6 -6.2Q-5.6 -10.4 -3.6 -12.4M0 -6.8V-13M5.6 -6.2Q5.6 -10.4 3.6 -12.4");
            });
          });
          const hx = BOUQUETS[1] - WOMAN;
          at(g, hx, -19 + 0.3 * often(13), 0.03 * often(9, 1), 1, () => { g.translate(0, -5); roses(g); });
          arm(g, windbreaker, hers.skin, [-6.4, -28], elbow([-6.4, -28], [hx + 1.4, -18.6], ARMS[1], [0, 1]), [hx + 1.4, -18.6]);
        });
        at(g, BOY, 0, 0, 1, () => {
          body(g, hoodie);
          // One hand is warm in the pocket.
          for (const [colour, wide] of [[hoodie.coatDark, 5.4], [hoodie.coat, 4.5]] as const) line(g, colour, wide, "M6.6 -36.6Q12.6 -29 5 -25.4");
          fill(g, hoodie.coatDark, "M-5.6 -28H5.6L6.8 -21.4H-6.8Z");
          fill(g, hoodie.coatDark, "M-7.4 -39.6Q0 -34.6 7.4 -39.6Q6.6 -43 0 -43Q-6.6 -43 -7.4 -39.6Z");
          at(g, 0, -50.6 + 1.1 * beat, 0.05 * often(30) * (1 - caught), 1, () => {
            const turn = 0.45 - 1.35 * caught;
            // He hears music: over his hair goes the band, from one ear to the other.
            if (Math.abs(turn) < 0.5) for (const side of [-1, 1]) oval(g, music, side * 9.4 - turn * 2, 1.2, 2, 3.2);
            oval(g, black, -turn * 1.6, -2.2, 9.4, 8.8);
            const { back } = face(g, theirs, black, { turn, down: 0.8 * (1 - caught), open: caught > 0.3 ? caught : 0, smile: 1.1 + 0.4 * caught, lift: 0.8 * caught + 0.5 * beat });
            at(g, -turn * 2, 0, 0, 1, () => fill(g, black, "M-9.2 -.6C-10.4 -8 -6 -11.4 0 -11.4C6 -11.4 10.4 -8 9.2 -.6L7 -4L5.6 -2.6L2.4 -5.4L.4 -3.4L-2.6 -5.6L-5 -2.6L-7 -4.4Z"));
            warmEdge(g, 1);
            const side = turn > 0 ? -1 : 1;
            line(g, music, 1.7, `M${side * back} -1C${side * (back + 1.4)} -9 ${side * 6 - turn * 2} -12.2 ${-turn * 2} -12.2S${-side * 9.4 - turn * 2} -8 ${-side * 9.2 - turn} -3`);
            oval(g, music, side * back, 1.2, 2.7, 3.5);
          });
          // And on the other one stands what he brings.
          const [hx, hy] = [-16.4, -21.4 - 1.6 * caught + 0.3 * often(15)];
          arm(g, hoodie, theirs.skin, [-6.6, -36.6], elbow([-6.6, -36.6], [hx + 1, hy], ARMS[2], [0.6, 1]), [hx + 1, hy]);
          oval(g, theirs.skin, hx - 1, hy - 0.4, 4.2, 1.6);
          at(g, hx - 1, hy - 1.4, 0.03 * often(11) - 0.05 * caught, 1, () => cactus(g));
        });
      },
    },
  };
};
