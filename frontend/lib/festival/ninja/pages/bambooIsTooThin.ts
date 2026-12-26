import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { outOfSight } from "./outOfSight";

/** The stem he stands behind, the stone, and the two jars between which the child looks for everybody. */
const [STEM, STONE, JARS] = [40, 128, [-78, 200]] as const;
/** Three times a minute the child comes by. A page opens when it has just turned round to us. */
const ROUND = 20;
/** Where the child is: at the stone, behind the jar at the right, and from behind the jar at the left all along the lane, and back at the stone. */
const [CHILD, GOES, HIDDEN, COMES] = [waypoints([[2.6, 96, 0], [6.4, 204, 0]]), 6.4, 8.2, waypoints([[8.2, -80, 0], [12.4, 2, 0], [12.9, 2, 0], [16, 96, 0]])];

/** Discover: hide and seek in the village of those who can hide. Nobody is to be seen anywhere, but the cook, and he thinks so too. */
export const bambooIsTooThin: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, wood, woodDark, stone, stoneDark, cloths, red, white, plate, earth, shade, shine, paperLamp, pale, near, behind, mist, skins, head, arm, dark, TAU } = kit;
  const cook: Head = { skin: skins.tan, hair: "crop", ink: pick("#463a40", "#5a4e58") };
  const seeker: Head = { skin: skins.fair, hair: "bob", ink: pick("#4a3a36", "#62504e") };
  const [shirt, shirtDark] = [cloths.rust.cloth, cloths.rust.shade];
  const [clay, clayDark, clayLight] = [wash(ink.wood, 0.78, 0.62), wash(ink.wood, 1, 0.42), wash(ink.gold, 0.5, 0.6)];
  const towel = pick("#c9dce8", white);
  const [cane, caneDark] = [pick("#a9c267", "#93b071"), pick("#6f9040", "#5f7f4b")];

  /** A large jar for pickles, 46 high. */
  const jar = (g: Pen) => {
    fill(g, clay, "M-13 0C-25 -8 -25 -32 -12 -40H12C25 -32 25 -8 13 0Z");
    fill(g, clayDark, "M4 0C17 -8 18 -30 6 -40H12C25 -32 25 -8 13 0Z");
    fill(g, clayLight, "M-22 -22C-14 -17 14 -17 22 -22C22 -27 21 -30 19 -33C9 -29 -9 -29 -19 -33C-21 -30 -22 -27 -22 -22Z");
    fill(g, clayDark, "M-14 -39.4H14V-43.4H-14Z");
    plate(g, wood, "M-17 -43.4H17V-46.6H-17Z", 0.7);
    line(g, woodDark, 2, "M-5 -47.6H5");
  };
  /** The cook, 80 high, his toes together and his hands on the stem: whoever sees nothing is not seen. */
  const theCook = (g: Pen, breath: number, peeps: number) => {
    // On his toes, or his heels would look out.
    for (const side of [-1, 1]) {
      line(g, cloths.indigo.shade, 11, `M${side * 7.6} -20L${side * 6} -9`);
      line(g, skins.tan.skin, 6.4, `M${side * 6} -8L${side * 5.4} -3`);
      fill(g, woodDark, `M${side * 1} 0Q${side * 1} -4.6 ${side * 6} -4.6Q${side * 9.6} -4 ${side * 9.4} 0Z`);
    }
    const b = 1.8 * breath;
    fill(g, shirt, `M-12 -57C-20 -54 ${-31 - b} -44 ${-31 - b} -31C${-30 - b} -18 -16 -14 0 -14C15 -14 ${25 + b * 0.5} -18 ${25 + b * 0.6} -31C${25 + b * 0.6} -43 20 -54 12 -57Z`);
    // An apron that goes nearly all the way round. It is of the same cloth as his trousers: a white one looked like a nappy.
    fill(g, cloths.indigo.cloth, `M-9 -52C-13 -42 ${-27 - b} -40 ${-28.6 - b} -30C${-27 - b} -19.4 -15 -16 -1 -16C12 -16 ${20 + b * 0.5} -20 ${21 + b * 0.5} -30C${20 + b * 0.5} -39 13 -42 9 -52Z`);
    line(g, shirtDark, 1.6, `M${-30.4 - b} -34C-18 -30 12 -30 ${24.4 + b * 0.6} -35`);
    // A ladle in his belt says who he is.
    at(g, 22 + b * 0.5, -33, 0.42, 1, () => {
      line(g, woodDark, 2.2, "M0 12V-15");
      fill(g, wood, "M-6 -15H6C6 -23 -6 -23 -6 -15Z");
    });
    at(g, 0, -55.6, 0, 1.44, () => {
      head(g, cook, { open: 0 });
      // Shut as tight as they go. One of them has to know whether it is over.
      for (const side of [-1, 1]) {
        const open = side > 0 ? peeps : 0;
        oval(g, skins.tan.skin, side * 4.6, -8, 3.4, 3.4);
        if (open > 0.15) at(g, side * 5.6, -8, 0, 1, () => { oval(g, white, 0, 0, 2.5, 2.6 * open); oval(g, dark, 0.7, 0, 1.5, 1.6 * open); });
        else line(g, dark, 1.2, `M${side * 7.6} -9.8L${side * 4} -7.9L${side * 7.6} -6.2`);
        line(g, cook.ink, 1.3, `M${side * 3.4} ${-11.6 - 1.4 * open}L${side * 7.6} ${-12.6 - 1.4 * open}`);
      }
      line(g, towel, 3.4, "M-8.8 -14.6Q0 -17 8.8 -14.6");
      line(g, wash(ink.red, 0.9, 0.8), 0.9, "M-6 -15.8l1.4 1.6M4.6 -15.8l1.4 1.6");
      fill(g, towel, "M8 -15.4L14 -19L13 -14.4L15.6 -11.4L8.4 -13.4Z");
    });
  };
  const stem = (g: Pen, bends: number) => {
    const x = (y: number) => bends * Math.exp(-(((y + 34) / 26) ** 2)) * 2.4 + 0.0005 * y * y;
    const path = `M0 0C0 -14 ${x(-20)} -18 ${x(-34)} -34S${x(-60)} -60 ${x(-104)} -104`;
    line(g, caneDark, 7.6, path);
    line(g, cane, 6.2, path);
    for (const y of [-14, -42, -66, -88]) {
      line(g, caneDark, 1.2, `M${x(y) - 3.3} ${y}q3.3 1.5 6.6 0`);
      line(g, light ? "#dfe9b4" : "#b8cc98", 1.2, `M${x(y) - 1.8} ${y - 4}v-14`);
    }
    for (const [y, side, lean] of [[-92, 1, 0.2], [-92, -1, 0.1]] as const) at(g, x(y) + side * 3, y, side * (0.5 + lean) + 0.02 * bends, 1, () => {
      line(g, caneDark, 1, `M0 0L${side * 9} -5`);
      for (const [turn, long] of [[0.1, 17], [0.75, 14], [-0.5, 13]] as const) at(g, side * 9, -5, side * turn, 1, () => fill(g, cane, `M0 0Q${side * long * 0.4} -3.4 ${side * long} 0Q${side * long * 0.4} 2.6 0 0Z`));
    });
  };
  /** The child, 48 high: `steps` is where its feet are, `turned` which way it goes, and `giggles` how far the hand is before the mouth. */
  const child = (g: Pen, steps: number, walks: number, way: number, stoops: number, giggles: number, open: number) => {
    const swing = Math.sin(steps) * walks;
    for (const side of [-1, 1]) {
      const [x, up] = [side * 3.6 * (1 - walks) + side * swing * 8, Math.max(0, side * Math.cos(steps)) * 4.4 * walks];
      line(g, cloths.pine.shade, 6, `M${side * 2.6} -17L${x} ${-6 - up}`);
      // On tiptoe, of course.
      fill(g, dark, `M${x - way * 3} ${-1.8 - up}L${x - way * 2.4} ${-6.6 - up}H${x + way * 2.4}L${x + way * 6.4} ${-1 - up}Q${x + way * 6.6} ${0.2 - up} ${x + way * 4} ${-up}Z`);
    }
    at(g, 0, -16, 0.42 * stoops * way, 1, () => {
      const far: Place = [-way * 11, -6 + swing];
      arm(g, cloths.pine.shade, 5.4, seeker.skin, [-way * 5, -13], elbow([-way * 5, -13], far, 6.6, [-way, 0.4]), far);
      fill(g, cloths.pine.cloth, "M-6 -15.4C-9.6 -10 -10 -2 -9.4 3H9.4C10 -2 9.6 -10 6 -15.4Z");
      line(g, red, 3, "M-9.4 -2.4H9.4");
      line(g, cloths.pine.shade, 1.1, "M-4 -15L3 -5M4 -15L-1 -8");
      at(g, 0, -14.6, 0, 1, () => {
        head(g, seeker, { gaze: [way * (1 - giggles) * 0.95, 0.3 * stoops], open, isMerry: giggles > 0.6, brows: giggles });
        line(g, red, 2.6, "M-9 -13.6Q0 -15.6 9 -13.6");
      });
      if (giggles > 0.02) {
        const hand: Place = mix([way * 10, -3], [way * 0.8, -17.4], giggles);
        arm(g, cloths.pine.cloth, 5.4, seeker.skin, [way * 6, -12], elbow([way * 6, -12], hand, 7.4, [way, 0.6]), hand);
        for (const dx of [-2.6, 0, 2.4]) line(g, seeker.skin.skin, 2, `M${hand}l${dx - way * 1.6} -2`);
      }
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The lane, between hedges, and the roofs behind them.
          for (const [x, y, w] of [[-206, -40, 44], [-120, -46, 36], [116, -44, 40], [196, -38, 34]] as const) {
            fill(g, pale, `M${x - w} ${y}C${x - w * 0.6} ${y - 6} ${x - w * 0.42} ${y - 22} ${x - w * 0.34} ${y - 26}H${x + w * 0.34}C${x + w * 0.42} ${y - 22} ${x + w * 0.6} ${y - 6} ${x + w} ${y}Z`);
            fill(g, pale, `M${x - w * 0.7} ${y}H${x + w * 0.7}V-10H${x - w * 0.7}Z`);
          }
          fill(g, near, "M-330 0V-26Q-316 -31 -300 -27T-262 -28T-224 -27T-186 -29T-148 -26Q-140 -24 -140 0ZM-104 0V-27Q-88 -31 -70 -27T-30 -28T8 -27T50 -29T92 -27T134 -29T176 -27T230 -28V0Z");
          for (const [x, k] of [[-126, 0.62], [-116, 0.5]] as const) at(g, x, 0, 0, k, () => fill(g, near, "M-13 0C-25 -8 -25 -32 -12 -40H12C25 -32 25 -8 13 0Z"));
          mist(g, 20, -4, 190, 7, 0.55);
        });
        earth(g);
        for (const [x, half] of [[STEM, 34], [STONE + 14, 26], [JARS[0], 28], [JARS[1], 28]] as const) shade(g, x, -0.6, half);
        for (const x of [-52, 76, 168]) line(g, wash(ink.moss, 0.9, 0.66), 1.4, `M${x} -1q-1 -5 -4 -7M${x + 2} -1q0 -6 1 -9M${x + 4} -1q1 -4 4 -6`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // A lid goes up by a finger, and somebody has a look.
          const lifts = smooth((t - 25) / 1.4) * (1 - smooth((t - 33) / 1));
          at(g, -126, -25, 0, 0.62, () => {
            fill(g, near, `M-17 ${-2 - 9 * lifts}H17V${-6 - 9 * lifts}H-17Z`);
            if (lifts > 0.3) for (const dx of [-4.6, 4.6]) oval(g, tone(light ? 0.6 : 0.5, ink.line), dx + 2 * often(9), 1.4 - 5 * lifts, 1.9, 2.4 * lifts);
          });
        });

        const comes = s >= HIDDEN;
        const [x] = comes ? COMES(s) : CHILD(s);
        const isAway = s > GOES && s < HIDDEN + 0.4;
        const peeps = smooth((s - 5) / 0.4) * (1 - smooth((s - 8.6) / 0.3)) + 0.8 * smooth((s - 17) / 0.4) * (1 - smooth((s - 18.6) / 0.2));
        const breath = often(12) * (1 - 0.7 * smooth((s - 10.4) / 0.6) * (1 - smooth((s - 14.6) / 0.6)));
        at(g, STEM, 0, 0, 1, () => {
          theCook(g, breath, peeps);
          stem(g, breath);
          // Both hands hold on to it.
          for (const side of [-1, 1]) {
            const [from, hand]: readonly Place[] = [[side * 15, -50], [side * 3.4 + breath * 1.1, side < 0 ? -45 : -39.6]];
            const bent = elbow(from, hand, 10.4, [side, 0.7]);
            for (const [colour, wide] of [[shirtDark, 9.4], [shirt, 8]] as const) line(g, colour, wide, `M${from}L${bent}L${mix(hand, bent, 0.34)}`);
            for (let i = 0; i < 4; i++) line(g, skins.tan.skin, 2.5, `M${hand[0] + side * 3} ${hand[1] - 3 + i * 2.2}L${hand[0] - side * 4.4} ${hand[1] - 2.6 + i * 2.1}`);
          }
        });

        const speed = Math.min(1, Math.abs((comes ? COMES(s + 0.1)[0] - COMES(s - 0.1 > HIDDEN ? s - 0.1 : HIDDEN)[0] : CHILD(s + 0.1)[0] - CHILD(s - 0.1)[0])) / 1.2);
        const stoops = smooth((s - 16) / 0.5) * (1 - smooth((s - 17.9) / 0.5));
        const giggles = s < 10 ? 1 - smooth((s - 2) / 0.6) : smooth((s - 18.5) / 0.5);
        // Behind a jar the child gets down, and so does the light.
        const ducks = s < HIDDEN ? smooth((s - 5.3) / 0.9) : 1 - smooth((s - HIDDEN - 0.5) / 0.8);
        if (!isAway) at(g, x, -0.6 - 0.8 * Math.abs(often(60)) * giggles, 0, 1 - 0.3 * ducks, () => {
          child(g, x * 0.2, speed, 1, stoops, giggles, blinks(t, 14));
          at(g, -13, -21 + 0.6 * often(15), 0.08 * often(15), 1, () => {
            line(g, woodDark, 1.1, "M0 -2V4");
            at(g, 0, 17, 0, 1, () => paperLamp(g, 10, 13));
          });
        });
        if (!isAway) shine(g, x - 13, -12, 44, 1 - ducks);

        at(g, STONE + 14, -0.4, 0, 1, () => {
          fill(g, stone, "M-24 0C-28 -14 -18 -30 0 -31C15 -32 27 -18 24 0Z");
          fill(g, stoneDark, "M8 0C16 -10 12 -24 2 -31C16 -31 27 -18 24 0Z");
          line(g, wash(ink.moss, 0.86, 0.6), 4, "M-16 -23Q-6 -31 6 -29.6");
        });
        for (const place of JARS) at(g, place, -0.4, 0, 1, () => jar(g));
      },
    },
  };
};
