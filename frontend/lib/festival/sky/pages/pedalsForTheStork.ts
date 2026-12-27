import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { aloft, reaches } from "./aloft";

/** Four times a minute they ask each other whether all is well. */
const ROUND = 15;
/** The meadow they are on, the mast on it with its hub, and the bicycle. */
const [MEADOW, MAST, HUB, BIKE] = [-10, 126, -57, 58];
/** The lamp between them, which all of this is for: its foot, and the middle of its globe. */
const [LAMP, GLOBE] = [98, -44];
/** What is made here goes over there: from the box at the back wheel through the grass, and up the post. */
const CABLE = `M${BIKE - 20} ${MEADOW - 11}C${BIKE - 30} ${MEADOW - 10} ${BIKE - 30} ${MEADOW + 1} ${BIKE - 18} ${MEADOW + 1.4}C${BIKE - 2} ${MEADOW + 1.6} ${BIKE + 2} ${MEADOW + 3.4} ${BIKE + 16} ${MEADOW + 2.2}S${LAMP - 2} ${MEADOW + 4} ${LAMP} ${MEADOW - 3}V${GLOBE + 8}`;
const [WHEEL, CRANK] = [9.6, 4.6];
/** On a bicycle that stands on 0: the two hubs, where the pedals go round, the saddle and the handlebar. */
const [REAR, FORE, PEDALS, SADDLE, BAR] = [[-14, -11], [16, -WHEEL], [0, -10], [-6, -26], [10, -31]] as const satisfies readonly Place[];
/** The others, far off: where they stand, how high, how long their blades are, and how often a minute they go round. */
const FAR_WHEELS = [[-214, 62, 21, 7], [-171, 74, 25, 5], [-118, 58, 18, 8], [-78, 68, 22, 6], [184, 72, 21, 7], [210, 57, 17, 9]] as const;

/** The parts of the cloud behind the nest. */
const CLOUDED = [[86, -72, 17, 8], [104, -80, 19, 13], [128, -85, 23, 16], [151, -79, 19, 13], [168, -72, 15, 8], [126, -70, 46, 8]] as const;

/** Status: a stork nests on the wind wheel. So that one cannot turn, and the lamp gets its light from somebody who pedals. */
export const pedalsForTheStork: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, shade, plate, bank, keel, turf, pale, near, behind, shine, falls, pick, skins, head } = aloft(look);
  const [back, front] = [bank(171, 13, false), bank(183, 9, true)];
  const [twig, twigDark, twigLight] = [wash([190, 160, 112], 0.84, 0.66), wash([150, 120, 80], 0.94, 0.52), wash([216, 192, 146], 0.84, 0.76)];
  const [quill, bill] = [tone(light ? 0.92 : 0.46, [74, 78, 104]), wash([226, 92, 62], 0.94, 0.78)];
  const [frame, tyre] = [wash(ink.teal, 1, 0.7), tone(light ? 0.86 : 0.56, ink.line)];
  const [jersey, jerseyDark] = [wash(ink.coral, 0.86, 0.72), wash(ink.coral, 1, 0.54)];
  const [trousers, trousersDark, shoe] = [tone(light ? 0.8 : 0.62, [92, 112, 158]), tone(light ? 1 : 0.46, [84, 100, 142]), tone(light ? 0.94 : 0.8, light ? [84, 62, 70] : [176, 150, 140])];
  const dark = "#2b2430";
  const down = light ? "#ffffff" : tone(0.86, [214, 220, 236]);
  const q = seeded(61);
  /** What sticks out of the nest on all sides, as it does with storks. */
  const sticks = Array.from({ length: 26 }, (_, i) => {
    const [x, y, turn, long] = [-12 + 24 * q(), -1.4 - 6.6 * q(), (q() - 0.5) * 0.8, 5 + 6 * q()];
    return [i % 3, `M${x - long * Math.cos(turn)} ${y - long * Math.sin(turn)}L${x + long * Math.cos(turn)} ${y + long * Math.sin(turn)}`] as const;
  });
  const blade = (g: Pen, colour: string, width: number, long: number, turn: number) =>
    at(g, 0, 0, turn, 1, () => {
      const path = `M${-long * 0.03} 0C${-long * 0.15} ${-long * 0.18} ${-long * 0.09} ${-long * 0.62} 0 ${-long}C${long * 0.05} ${-long * 0.6} ${long * 0.08} ${-long * 0.2} ${long * 0.04} 0Z`;
      if (width) plate(g, colour, path, width);
      else fill(g, colour, path);
    });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, high, long] of FAR_WHEELS) fill(g, long > 17 ? near : pale, `M${x - 1.6} 0L${x - 0.7} ${-high}H${x + 0.7}L${x + 1.6} 0Z`);
          // A cloud goes by behind the nest: white on a white page would be a stork that is not there.
          const passing = new Path2D();
          for (const [x, y, wide, high] of CLOUDED) {
            passing.moveTo(x + wide, y);
            passing.ellipse(x, y, wide, high, 0, 0, TAU);
          }
          g.fillStyle = near;
          g.fill(passing);
        });
        back(g);
        // A piece of meadow, large enough for the two of them.
        keel(g, `M22 ${MEADOW + 1}Q34 ${MEADOW + 9} 66 ${MEADOW + 10}L84 ${MEADOW + 20}H108L122 ${MEADOW + 11}Q152 ${MEADOW + 10} 166 ${MEADOW + 1}Z`, MEADOW + 5.4, 36, 154);
        turf(g, 20, 168, MEADOW + 0.6, 177);
        // The mast. Its wheel is tied to it with a ribbon, so that nothing happens.
        plate(g, shade, `M${MAST - 3.4} ${MEADOW}L${MAST - 1.9} ${HUB}H${MAST + 1.9}L${MAST + 3.4} ${MEADOW}Z`, 0.7);
        plate(g, shade, `M${MAST - 7} ${MEADOW + 0.4}V${MEADOW - 3}H${MAST + 7}V${MEADOW + 0.4}Z`, 0.7);
        at(g, MAST, HUB, 0, 1, () => {
          for (const turn of [-TAU / 6, TAU / 6, TAU / 2]) blade(g, white, 0.7, 41, turn);
          plate(g, wash(ink.coral, 0.86, 0.7), "M0 -4a4 4 0 1 1 -.01 0Z", 0.7);
        });
        line(g, wash(ink.coral, 0.9, 0.72), 1.8, `M${MAST - 3.6} ${HUB + 27}H${MAST + 3.4}`);
        line(g, wash(ink.coral, 0.9, 0.72), 1.1, `M${MAST + 3.4} ${HUB + 27}Q${MAST + 9} ${HUB + 23} ${MAST + 8.4} ${HUB + 27}Q${MAST + 8} ${HUB + 29.6} ${MAST + 3.4} ${HUB + 27}L${MAST + 7} ${HUB + 33}`);
        plate(g, white, `M${LAMP - 2.8} ${MEADOW}V${GLOBE + 6}H${LAMP + 2.8}V${MEADOW}Z`, 0.7);
        plate(g, shade, `M${LAMP - 6} ${MEADOW + 0.4}V${MEADOW - 2.6}H${LAMP + 6}V${MEADOW + 0.4}Z`, 0.7);
        line(g, wash(ink.coral, 1, 0.6), 3, CABLE);
        line(g, wash(ink.coral, 0.8, 0.78), 2, CABLE);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // The other wheels, and every one of them turns.
        behind(g, () => {
          for (const [x, high, long, times] of FAR_WHEELS) at(g, x, -high, (t / 60) * TAU * times + x, 1, () => {
            for (let i = 0; i < 3; i++) blade(g, long > 17 ? near : pale, 0, long, (i * TAU) / 3);
          });
        });

        /** Seconds before or after the moment when both of them nod. */
        const about = ((s + ROUND / 2) % ROUND) - ROUND / 2;
        const bends = smooth((about + 2.2) / 1.5) * (1 - smooth((about - 2.8) / 1.5));
        const nodAt = (from: number) => (about > from && about < from + 1.6 ? Math.sin(((about - from) / 1.6) * Math.PI) * Math.abs(Math.sin(((about - from) / 0.8) * Math.PI)) : 0);
        const [birdNods, nods] = [nodAt(-0.6), nodAt(0.9)];

        // The stork on its nest, on the wheel, which holds it as two arms would.
        at(g, MAST, HUB - 5.4, 0, 1, () => {
          at(g, 3, -10.6, 0.02 * often(7), 1, () => {
            fill(g, quill, "M8 -3L21 .6L19.4 2.4L20 4.4L15 4.6L4 5.4Z");
            plate(g, down, "M-11 1C-11 -6 -4 -8.6 3 -7.4C9 -6.4 14 -2.6 15 1C12 6 -10 7 -11 1Z", 0.6);
            fill(g, quill, "M1 1C6 -2.4 12 -1 18 1.6L16 3.6L17 5.4L11 5.6C6 5.6 2 4 1 1Z");
          });
          // It sits in the middle of it, and not on top.
          fill(g, twigDark, "M-16 -9.6Q0 -6.4 16 -9.6Q15 -1 8 .8H-8Q-15 -1 -16 -9.6Z");
          for (const [i, path] of sticks) line(g, [twig, twigDark, twigLight][i], 1.1, path);
          const from: Place = [-4, -13.4];
          const to = mix([-10, -27.4 + 0.5 * often(9)], [-22, -9.4 + 2.6 * birdNods], bends);
          const throat = mix([from[0] - 9, from[1] - 5], [from[0] - 6, from[1] - 11], bends);
          const nape = mix([to[0] + 5, to[1] + 8], [to[0] + 7, to[1] - 8.4], bends);
          const neck = `M${from}C${throat} ${nape} ${to}`;
          line(g, rim, 5.4, neck);
          line(g, down, 4.1, neck);
          oval(g, down, from[0] + 2, from[1] + 1.2, 4.2, 3.2);
          at(g, ...to, mix([0.08, 0], [-0.86, 0], bends)[0] - 0.34 * birdNods, 1, () => {
            fill(g, bill, "M-2.4 -1.6L-16.4 1.2L-2.2 1.9Z");
            line(g, light ? "#ffffff" : wash([226, 92, 62], 1, 0.5), 0.4, "M-3 .5L-13 1");
            plate(g, down, "M-3.2 -1.6A3.6 3.4 0 1 1 -2.4 2.2Z", 0.6);
            
            oval(g, dark, -0.5, -0.8, 0.9, 0.9 * blinks(t, 5.4));
          });
        });

        /** How fast somebody pedals, from 0 to 1: fastest when it is known that all is well. */
        const eager = 0.5 + 0.5 * Math.cos(((s - 4.6) / ROUND) * TAU);
        const round = ((13 * s) / ROUND) * TAU + 5 * Math.sin(((s - 4.6) / ROUND) * TAU);
        // The faster, the brighter: one sees it in the cable, and then in the lamp.
        const bright = 0.42 + 0.58 * eager;
        g.save();
        g.setLineDash([3, 13]);
        g.lineDashOffset = (-round / TAU) * 16;
        line(g, light ? `rgba(255,240,176,${0.4 + 0.6 * bright})` : `rgba(${ink.lamp},${0.3 + 0.7 * bright})`, 1.5, CABLE);
        g.restore();
        shine(g, LAMP, GLOBE, 34 + 12 * eager, bright);
        falls(g, LAMP, [GLOBE - 0.8, 10], MEADOW, bright);
        oval(g, light ? tone(0.2, ink.gold) : tone(0.4, ink.shell), LAMP, GLOBE, 6.2);
        g.globalAlpha = bright;
        oval(g, light ? "#ffd766" : `rgb(${ink.lamp})`, LAMP, GLOBE, 6.2);
        g.globalAlpha = 1;
        line(g, rim, 0.8, `M${LAMP} ${GLOBE - 6.2}a6.2 6.2 0 1 1 -.01 0Z`);
        plate(g, wash(ink.teal, 0.8, 0.66), `M${LAMP - 3.6} ${GLOBE + 5.2}H${LAMP + 3.6}L${LAMP + 2.4} ${GLOBE + 8.6}H${LAMP - 2.4}Z`, 0.6);
        // Its rays go down and to the sides, and over them is a shade: a naked bulb with rays all round it would be a sun.
        let rays = "";
        for (const a of [0.3, 0.86, Math.PI - 0.86, Math.PI - 0.3]) rays += `M${LAMP + 9.4 * Math.cos(a)} ${GLOBE + 9.4 * Math.sin(a)}L${LAMP + (10.4 + 3.6 * eager) * Math.cos(a)} ${GLOBE + (10.4 + 3.6 * eager) * Math.sin(a)}`;
        g.globalAlpha = smooth((eager - 0.1) / 0.4);
        line(g, light ? wash(ink.gold) : `rgb(${ink.lamp})`, 1.2, rays);
        g.globalAlpha = 1;
        plate(g, wash(ink.teal, 0.8, 0.66), `M${LAMP - 12} ${GLOBE - 0.8}Q${LAMP - 10.4} ${GLOBE - 11.6} ${LAMP} ${GLOBE - 12}Q${LAMP + 10.4} ${GLOBE - 11.6} ${LAMP + 12} ${GLOBE - 0.8}Z`, 0.7);
        at(g, BIKE, MEADOW, 0, 1, () => {
          const pedal = (k: number): Place => [PEDALS[0] + CRANK * Math.cos(round + k * Math.PI), PEDALS[1] + CRANK * Math.sin(round + k * Math.PI)];
          const leg = (k: 0 | 1) => {
            const foot = pedal(k);
            const ankle: Place = [foot[0] - 1.6, foot[1] - 2.6];
            const [knee, heel] = reaches([SADDLE[0] + 1.6, SADDLE[1] - 3], ankle, 12, -1);
            line(g, k ? trousersDark : trousers, 5, `M${SADDLE[0] + 1.6} ${SADDLE[1] - 3}L${knee}L${heel}`);
            fill(g, shoe, `M${heel[0] - 2.4} ${heel[1] - 0.4}H${heel[0] + 2}Q${heel[0] + 5.6} ${heel[1] + 0.8} ${heel[0] + 5.6} ${heel[1] + 2.8}H${heel[0] - 2.4}Z`);
          };
          leg(1);
          line(g, tyre, 1.1, `M${PEDALS}L${pedal(1)}`);
          // It stands on its stand: the wheel at the back turns, the one in front has nothing to do.
          line(g, tyre, 1.4, `M${REAR}L${REAR[0] - 5} -.4M${REAR}L${REAR[0] + 5} -.4M${REAR[0] - 7} -.2H${REAR[0] + 7}`);
          for (const [[x, y], turn] of [[REAR, round * 2], [FORE, 0.2]] as const) {
            let spokes = "";
            for (let i = 0; i < 8; i++) spokes += `M${x} ${y}L${x + (WHEEL - 1) * Math.cos(turn + (i * TAU) / 8)} ${y + (WHEEL - 1) * Math.sin(turn + (i * TAU) / 8)}`;
            line(g, tone(light ? 0.44 : 0.4, ink.line), 0.45, spokes);
            line(g, tyre, 1.7, `M${x} ${y - WHEEL + 0.8}a${WHEEL - 0.8} ${WHEEL - 0.8} 0 1 1 -.01 0Z`);
          }
          line(g, tyre, 1.1, `M${BAR[0] - 1.6} ${BAR[1]}H${BAR[0] + 2.4}L${BAR[0] + 1.6} ${BAR[1] + 5}`);
          line(g, frame, 1.8, `M${REAR}L${PEDALS}L${SADDLE[0] + 0.8} ${SADDLE[1] + 1}ZM${SADDLE[0] + 1.6} ${SADDLE[1] + 4}L${BAR[0] + 1.6} ${BAR[1] + 5}L${PEDALS}M${BAR[0] + 1.6} ${BAR[1] + 4}L${FORE}`);
          line(g, shoe, 2.2, `M${SADDLE[0] - 4} ${SADDLE[1]}H${SADDLE[0] + 4}`);
          plate(g, white, `M${PEDALS[0]} ${PEDALS[1] - 2.6}a2.6 2.6 0 1 1 -.01 0Z`, 0.7);
          // The box in which turning becomes light.
          plate(g, wash(ink.gold, 0.9, 0.76), `M${REAR[0] - 8.6} ${REAR[1] - 3.6}H${REAR[0] + 2.4}V${REAR[1] + 3.6}H${REAR[0] - 8.6}Z`, 0.7);
          oval(g, white, REAR[0] - 0.4, REAR[1], 1.8);
          line(g, rim, 0.7, `M${REAR[0] - 0.4} ${REAR[1]}L${REAR[0] - 0.4 + 1.6 * Math.cos(round * 2)} ${REAR[1] + 1.6 * Math.sin(round * 2)}M${REAR[0] - 7} ${REAR[1] - 1.4}H${REAR[0] - 3.6}M${REAR[0] - 7} ${REAR[1] + 1.2}H${REAR[0] - 3.6}`);

          // Somebody who has time, and good legs.
          const works = 0.5 * Math.sin(round * 2);
          const hips: Place = [SADDLE[0], SADDLE[1] - 1.4];
          const chest: Place = [SADDLE[0] + 6.4, SADDLE[1] - 17.4 + 0.5 * works];
          const [farJoint, farHand] = reaches([chest[0] + 1.6, chest[1] + 2], [BAR[0] + 0.6, BAR[1] - 0.6], 9.2, 1);
          line(g, jerseyDark, 4, `M${chest[0] + 1.6} ${chest[1] + 2}L${farJoint}L${farHand}`);
          leg(0);
          line(g, tyre, 1.1, `M${PEDALS}L${pedal(0)}`);
          const torso = `M${hips[0] - 5} ${hips[1] + 1}C${hips[0] - 7} ${hips[1] - 8} ${chest[0] - 9} ${chest[1] + 4} ${chest[0] - 4} ${chest[1] - 0.4}H${chest[0] + 2.6}C${chest[0] + 6.6} ${chest[1] + 3} ${chest[0] + 3} ${chest[1] + 11} ${hips[0] + 5.4} ${hips[1] + 1.4}Q${hips[0]} ${hips[1] + 3} ${hips[0] - 5} ${hips[1] + 1}Z`;
          fill(g, jersey, torso);
          line(g, jerseyDark, 0.7, torso);
          const [joint, hand] = reaches([chest[0] - 1, chest[1] + 3.6], [BAR[0] - 1, BAR[1] - 0.6], 9.6, 1);
          for (const [colour, wide] of [[jerseyDark, 5.2], [jersey, 4.1]] as const) line(g, colour, wide, `M${chest[0] - 1} ${chest[1] + 3.6}L${joint}L${mix(hand, joint, 0.2)}`);
          oval(g, skins.brown.skin, ...hand, 2.5);
          at(g, chest[0] + 0.6, chest[1] - 1.4 + 1.2 * nods, 0.1 + 0.26 * nods - 0.14 * bends, 0.94, () =>
            head(g, { skin: skins.brown, hair: "tail", ink: pick("#4a3038", "#6a4a52") }, { gaze: [0.9, -1 + 0.9 * nods], open: blinks(t, 11), laughs: 0.7 * bends * (1 - nods), brows: 0.7 }));
        });
        front(g, 5 * often(1));
      },
    },
  };
};
