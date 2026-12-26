import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { workday, type Place } from "./workday";

/** Where the two of them sit, where the shoes stand, and the well. */
const [HE, SHE, SHOES, WELL] = [-14, 28, 82, 142];
/** Where her hand lies and waits, half way between them, and how long the upper arm of a frog is: as long is the lower one. */
const [WAITS, UPPER]: [Place, number] = [[8.6, -5.6], 8.6];
/** Where they look: at each other, at the shoes, and at each other. -1 is to the left and 1 to the right, and the second number is how far down. */
const HE_LOOKS = waypoints([[0, 1, 0], [3.4, 1, 0], [4, 1, 1], [7.4, 1, 1], [8, 1, 0], [15, 1, 0], [15.6, -0.6, -0.4], [18.4, -0.6, -0.4], [19, 1, 0]]);
const SHE_LOOKS = waypoints([[0, -1, 0], [3, -1, 0], [3.6, 1, 0.9], [7, 1, 0.9], [7.6, -1, 0], [15.2, -1, 0], [15.8, 1, 0.9], [18.6, 1, 0.9], [19.2, -1, 0]]);

/** Changelog: she has kissed the frog. What is new: now there are two of them. She sits in the middle of her long dress, which has become far too large, and her shoes stand beside it, empty. */
export const nowThereAreTwo: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, inked, round, limb, inside, ground, grass, shine, lantern, pale, near, behind } = workday(look);
  const greens = {
    he: [wash([124, 160, 92], 0.96), wash([92, 128, 74], 0.96), wash([226, 224, 168], 0.98)],
    she: [wash([140, 178, 120], 0.96), wash([104, 144, 98], 0.96), wash([240, 226, 186], 0.98)],
  } as const;
  const [silk, silkDark, sash, ivory] = [wash([198, 96, 108], 0.94), wash([160, 70, 88], 0.94), wash(inks.gold, 0.98), wash([246, 236, 214], 0.98)];
  const [stone, stoneDark, wood, woodDark, tile] = [wash([190, 182, 168], 0.92), wash([158, 150, 140], 0.92), wash([170, 128, 88], 0.94), wash([134, 98, 68], 0.94), wash(inks.roof, 0.86)];

  /** A frog that sits and faces us, 34 high. What it does with its eyes says all there is to say. */
  const frog = (g: Pen, [skin, shade, belly]: readonly string[], { looks, down, open, throat, spots, gulp, rests }: { looks: number; down: number; open: number; throat: number; spots: number; gulp: number; rests: 1 | -1 }) => {
    // The legs it could jump with, if it could decide.
    for (const side of [-1, 1]) {
      inked(g, shade, `M${side * 6} -13C${side * 15} -19 ${side * 21} -10 ${side * 16.4} -2.6Q${side * 12} 0 ${side * 6} -1Z`);
      inked(g, skin, `M${side * 8} -2.4Q${side * 15} -4.6 ${side * 21} -1.4Q${side * 23} .6 ${side * 20} .8H${side * 8}Q${side * 5} -.6 ${side * 8} -2.4Z`, 0.8);
      line(g, soft, 0.7, `M${side * 16} .2l${side * 2.6} -1.2M${side * 13} .2l${side * 2.2} -1.6`);
    }
    const body = "M-10.4 -3C-12.6 -12 -10 -20 -7 -24H7C10 -20 12.6 -12 10.4 -3Q0 1 -10.4 -3Z";
    inked(g, skin, body);
    inside(g, body, () => { oval(g, belly, looks * 0.8, -6, 7.4, 13); fill(g, shade, "M9 -24Q9 -12 8 0H14V-24Z"); });
    line(g, edge, 0.9, body);
    // The arm that rests, turned in. The other one is drawn later, for it has something to do.
    limb(g, skin, 3.2, `M${rests * 8} -16Q${rests * 11.4} -8 ${rests * 6} -2.6`);
    for (const spread of [-2.2, 0, 2.2]) limb(g, skin, 1, `M${rests * 6} -2.2l${rests * -1.2 + spread} 2.2`);
    // The throat goes in and out under a very wide mouth.
    at(g, looks * 1.4, -25.4 + down * 0.8 - gulp, 0.03 * looks, 1, () => {
      oval(g, edge, 0, 4.4, 9.2 + 1.2 * throat, 4.2 + 2.2 * throat);
      oval(g, belly, 0, 4.2, 8.4 + 1.2 * throat, 3.6 + 2.2 * throat);
      for (const side of [-1, 1]) round(g, skin, side * 7.6 + looks, -7.4, 5, 5);
      const face = "M-14.6 0C-15 -6 -8 -8.4 0 -8.4C8 -8.4 15 -6 14.6 0C14 5 7 7 0 7C-7 7 -14 5 -14.6 0Z";
      inked(g, skin, face);
      inside(g, face, () => { fill(g, belly, `M-15 ${1.4}Q${looks} 5.4 15 1.4V9H-15Z`); });
      line(g, edge, 0.9, face);
      line(g, dark, 0.9, `M-12.4 .8Q${looks * 2} ${4.6 - 1.4 * gulp} 12.4 .8`);
      for (const side of [-1, 1]) {
        fill(g, skin, `M${side * 7.6 + looks - 4.4} -6.4H${side * 7.6 + looks + 4.4}V-3H${side * 7.6 + looks - 4.4}Z`);
        oval(g, dark, looks * 2.4 + side * 1.2, -3.2, 0.5, 0.7);
        at(g, side * 7.6 + looks * 1.3, -7.6, 0, 1, () => {
          if (open < 0.3) return line(g, dark, 0.9, "M-3 .4q3 1.8 6 0");
          oval(g, light ? "#fdf3d2" : "#d8c994", 0, 0, 3.6, 3.7 * open);
          oval(g, dark, looks * 1.5, down * 1.2, 2.1, 1.7 * open);
          oval(g, "#ffffff", looks * 1.5 - 0.7, down * 1.2 - 0.7, 0.55);
        });
        oval(g, "rgba(214,110,90,.3)", side * 10.6 + looks * 0.6, -0.8, 1.9, 1.1);
      }
      if (spots) for (const [x, y, r] of [[-1, -6.4, 1], [2.6, -5.4, 0.7], [-3.6, -5, 0.6]] as const) oval(g, shade, x, y, r * 1.3, r);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The garden of a castle, where everything has been cut to a shape.
          fill(g, pale, "M-330 0V-26Q-270 -34 -230 -30V-52H-226V-48H-222V-52H-218V-48H-214V-70H-217L-208 -86L-199 -70H-202V-56H-198V-60H-194V-56H-190V-60H-186V-56H-182V-60H-178V-56H-174V-78H-177L-168 -94L-159 -78H-162V-30Q-60 -22 40 -24Q140 -26 230 -22V0Z");
          fill(g, near, "M-330 0V-14H-262V-22H-232V-14H-176V0Z");
          for (const [x, y] of [[-247, -22], [200, -10]] as const) { line(g, near, 1.4, `M${x} ${y}v-12`); oval(g, near, x, y - 18, 8, 7.6); }
          fill(g, near, "M-214 0V-14L-204 -46L-194 -14V0ZM-66 0V-13H-34V0ZM-60 -12L-50 -40L-40 -12ZM176 0V-10H230V0Z");
          fill(g, near, "M-138 0V-8H-78V0ZM-132 -7Q-132 -3 -108 -3Q-84 -3 -84 -7ZM-111 -6V-20H-105V-6ZM-120 -20Q-119 -15.4 -108 -15.4Q-97 -15.4 -96 -20Z");
        });
        ground(g);
        for (const [x, wide, seed] of [[-92, 14, 3], [-50, 9, 8], [186, 16, 5]] as const) grass(g, x, 0.6, wide, seed);

        // The well.
        for (const x of [-15, 15]) inked(g, wood, `M${WELL + x - 2.2} -20V-66H${WELL + x + 2.2}V-20Z`);
        inked(g, tile, `M${WELL - 27} -61L${WELL - 13} -81H${WELL + 13}L${WELL + 27} -61Z`);
        line(g, soft, 0.7, `M${WELL - 22.4} -67.6H${WELL + 22.4}M${WELL - 17.8} -74.2H${WELL + 17.8}M${WELL - 6} -81V-74.2M${WELL + 6} -81V-74.2M${WELL - 12} -74.2V-67.6M${WELL} -74.2V-67.6M${WELL + 12} -74.2V-67.6M${WELL - 18} -67.6V-61M${WELL - 6} -67.6V-61M${WELL + 6} -67.6V-61M${WELL + 18} -67.6V-61`);
        limb(g, woodDark, 3.4, `M${WELL - 18} -50H${WELL + 19}`);
        line(g, edge, 1.2, `M${WELL + 20} -50V-43H${WELL + 24}`);
        line(g, edge, 1, `M${WELL + 4} -49V-25`);
        line(g, soft, 0.9, `M${WELL + 1} -52V-48M${WELL + 3} -52V-48M${WELL + 5} -52V-48M${WELL + 7} -52V-48`);
        const wall = `M${WELL - 23} -22Q${WELL - 22} -8 ${WELL - 21} .8H${WELL + 21}Q${WELL + 22} -8 ${WELL + 23} -22Z`;
        inked(g, stone, wall);
        inside(g, wall, () => {
          fill(g, stoneDark, `M${WELL + 9} -22Q${WELL + 14} -8 ${WELL + 10} 2H${WELL + 26}V-22Z`);
          line(g, soft, 0.7, `M${WELL - 24} -15H${WELL + 24}M${WELL - 24} -7.4H${WELL + 24}M${WELL - 14} -22V-15M${WELL} -22V-15M${WELL + 13} -22V-15M${WELL - 7} -15V-7.4M${WELL + 7} -15V-7.4M${WELL + 17} -15V-7.4M${WELL - 13} -7.4V1M${WELL + 1} -7.4V1M${WELL + 13} -7.4V1`);
        });
        inked(g, stone, `M${WELL - 25} -25.6Q${WELL} -28.4 ${WELL + 25} -25.6V-21.4Q${WELL} -19.4 ${WELL - 25} -21.4Z`);
        shine(g, WELL - 13, -34, 76, 0.4);
        lantern(g, WELL - 13, -25.4);

        // Her shoes stand where she stood.
        for (const x of [SHOES + 3, SHOES + 22]) at(g, x, 0.4, 0, 1.1, () => {
          const shoe = "M-9.4 -.8C-10 -3.4 -7 -4.6 -4 -5.6C-2.4 -3 2 -4 5.6 -10.4Q7.6 -10.6 8 -8.4C8.4 -5.4 7.6 -3 7.4 .4H5.2C5.2 -2.4 4.6 -3.4 3.2 -3.2C1 -2.6 -.6 .4 -4 .5C-6.6 .6 -9 .6 -9.4 -.8Z";
          // One sees a little of its lining on the far side.
          inked(g, ivory, "M-4 -5.4C-2 -7.4 2 -8.4 5.8 -10.4C3 -4.4 -1.6 -3 -4 -5.4Z", 0.7);
          inked(g, silk, shoe, 0.8);
          line(g, silkDark, 1.1, "M7 -4.4L6.4 0");
          round(g, sash, -5.8, -4.6, 1.5, 1.3, 0, 0.6);
        });
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The fountain rises and sinks.
          const high = 19 + 7 * often(5);
          line(g, near, 1.6, `M-108 -20V${-20 - high}`);
          for (const [wide, much] of [[7, 0.98], [13, 0.86]] as const) for (const side of [-1, 1]) line(g, near, 0.9, `M-108 ${-20 - high * much}C${-108 + side * wide * 0.6} ${-24 - high * much} ${-108 + side * wide} ${-20 - high * 0.4} ${-108 + side * wide} -17`);
        });

        // What did it is not quite over: something goes on twinkling round her.
        for (const [x, y, size, late] of [[-15, -52, 2.4, 0], [28, -48, 3, 0.37], [22, -61, 2.2, 0.7]] as const) {
          const k = Math.sin(((t / 4 + late) % 1) * Math.PI) ** 2;
          if (k > 0.04) at(g, SHE + x, y, 0, size * k, () => fill(g, sash, "M0 -1Q.16 -.16 1 0Q.16 .16 0 1Q-.16 .16 -1 0Q-.16 -.16 0 -1Z"));
        }

        const lays = smooth((since - 9.6) / 0.9) * (1 - smooth((since - 13) / 0.5));
        const [heX, heDown] = HE_LOOKS(since);
        const [sheX, sheDown] = SHE_LOOKS(since);
        const throat = (late: number) => Math.max(0, often(66, late)) ** 1.6;
        const gulp = momentOf(since, [2.2, 13.8], 0.24, 0.16);
        at(g, SHE, 0, 0, 1.06, () => frog(g, greens.she, { looks: sheX, down: sheDown, open: blinks(t, 5.4) * blinks(t, 14.2), throat: throat(1.7), spots: 0, gulp: gulp * 0.6, rests: 1 }));
        // Her dress has stayed as large as it was, and she looks out at the top of it.
        at(g, SHE, 0, 0, 1, () => {
          inked(g, silkDark, "M20 -5.6C27 -11 35 -10 41 -5.4L44.6 -1.4L40.4 1L37 -2Q31 -5 22 .4Z", 0.8);
          line(g, ivory, 1.8, "M44 -2L40.6 .4");
          const dress = "M-26 .8C-30 -3 -26 -6.4 -21 -6C-18 -10.6 -13 -10.8 -11 -9.6Q0 -5 11 -10C15 -12.6 21 -11 22 -7.4C28 -8.6 33 -4.6 32 .8Q26 1.6 20 .4Q10 1.8 1 .5Q-10 1.8 -17 .5Q-22 1.4 -26 .8Z";
          inked(g, silk, dress);
          inside(g, dress, () => { fill(g, silkDark, "M-28 2Q-20 -3 -8 -1.4Q8 -3.4 16 -1.6Q26 -4 34 -1V3H-28Z"); line(g, edge, 0.7, "M-21 -6Q-16 -4 -17 .4M-8 -7.6Q-9 -4 -5 -1M6 -7.4Q5 -4 9 -1M22 -7.4Q17 -5 19 .4"); });
          line(g, edge, 3, "M-11.6 -9.4Q0 -4.6 11.4 -9.8");
          line(g, ivory, 1.8, "M-11.6 -9.4Q0 -4.6 11.4 -9.8");
        });
        // What is left of her: it was made for a larger head.
        at(g, SHE + sheX * 1.6 + 9, -41.4 + sheDown * 0.9 - gulp * 0.6, 0.26 + 0.02 * often(9), 1, () => {
          inked(g, sash, "M-6 1.6L-7.4 -6L-3.6 -2.8L0 -8L3.6 -2.8L7.4 -6L6 1.6Q0 3.6 -6 1.6Z", 0.8);
          for (const [x, y] of [[-7.4, -6.4], [0, -8.6], [7.4, -6.4]] as const) oval(g, silk, x, y, 1, 1);
          line(g, soft, 0.7, "M-5.4 -.2Q0 1.6 5.4 -.2");
        });
        at(g, HE, 0, 0, 1.06, () => frog(g, greens.he, { looks: heX, down: heDown, open: blinks(t, 7.8) * blinks(t, 17), throat: throat(0), spots: 1, gulp, rests: -1 }));
        // Her hand lies on the silk half way over to him. He lays his on it, and takes it back.
        const goes = mix([HE + 6.4, -2.6], [WAITS[0] - 0.6, WAITS[1] - 2], lays);
        const hand: Place = [goes[0], goes[1] - 5 * Math.sin(Math.PI * lays)];
        const arm = (skin: string, from: Place, to: Place, bends: Place, fingers: number) => {
          limb(g, skin, 3.4, `M${from}L${elbow(from, to, UPPER, bends)}L${to}`);
          for (const spread of [-2.2, 0, 2.2]) limb(g, skin, 1.1, `M${to}l${fingers + spread} ${2.4 - 0.4 * Math.abs(fingers)}`);
        };
        arm(greens.she[0], [SHE - 8.4, -17], WAITS, [0.6, 1], -1.2);
        arm(greens.he[0], [HE + 8.4, -17], hand, [0.5, 1], 1.6 * lays);
      },
    },
  };
};
