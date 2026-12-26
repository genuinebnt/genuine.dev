import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { aloft, reaches, type Puff } from "./aloft";

/** Three times a minute. */
const ROUND = 20;
/** Seconds of a round: the hand goes to the hook, the cloud is off it, the empty line is down in the clouds, something bites, and it is over him again. */
const [GRASPS, FREE, DOWN, BITES, OVER] = [11.6, 13, 15.4, 17.4, 19.6];
/** How high the edge is on which he sits. */
const EDGE = -21;
/** The cloud, as round as a cloud is that has just been caught. */
const CATCH: readonly Puff[] = [[-15, 1.6, 7, 5.4], [-6.6, -3.4, 9, 7.6], [5.6, -2.6, 9.6, 8], [15.4, 1.8, 6.8, 5], [0, 3.4, 13, 4.4]];
/** Where the end of the rod is, and where the cloud is. */
const TIP = waypoints([[0, -17, -80], [2.2, -17, -80], [4, -38, -66], [5.6, -38, -66], [7.6, -17, -80], [GRASPS, -12, -78], [FREE, 0, -70], [DOWN - 0.6, -22, -70], [BITES, -22, -68], [BITES + 0.4, -23, -60], [BITES + 1, -22, -69], [OVER, -17, -80], [ROUND, -17, -80]]);
const CLOUD = waypoints([[0, 47, -81.6], [2.6, 47, -81.6], [4.6, 3, -70], [5.2, 3, -70], [8, 47, -81.6], [GRASPS - 0.8, 47, -81.6], [FREE - 0.3, 6, -56], [FREE + 0.8, 0, -60], [DOWN + 1.2, -2, 15], [BITES - 0.2, -24, 15], [BITES + 0.5, -24, 10], [BITES + 1.3, -14, -50], [OVER, 47, -81.6], [ROUND, 47, -81.6]]);

/** Discover: a bite! It is a small cloud, and it is quite offended. */
export const itRainsOnHim: MakeOwnPage = (look) => {
  const { ink, light, tone, pick, wash, rim, plate, cloud, bank, keel, floor, lantern, gull, pale, near, behind, skins, head } = aloft(look);
  const own = skins.warm;
  const [back, front] = [bank(3, 15, false), bank(8, 9, true)];
  const [shirt, shirtDark] = [wash(ink.teal, 0.66, 0.6), wash(ink.teal, 0.86, 0.46)];
  const [trousers, trousersDark] = [wash(ink.line, 0.66, 0.4), wash(ink.line, 0.84, 0.3)];
  const straw = wash(ink.gold, 0.74, 0.7);
  const water = light ? tone(0.86, ink.sky) : tone(0.72, [150, 184, 240]);
  const q = seeded(12);
  /** What is under this place: his hat, the edge, or nothing. */
  const landsAt = (x: number) => (Math.abs(x - 47) < 13.4 ? -62.6 : x > 27 ? EDGE : 4);
  /** `often` is how often a minute one of them falls: less where the way down is long. */
  const drops = Array.from({ length: 22 }, (_, i) => {
    const x = -17 + (i * 34) / 21 + q() * 1.4;
    return { x, late: q(), often: Math.round((102 * (1 + 0.3 * q()) * 24) / Math.max(24, landsAt(47 + x) + 75.6)) };
  });

  /** Rain from under the cloud down to whatever is there: his hat, or the edge, or nothing. */
  const rain = (g: Pen, [cx, cy]: Place, t: number, much: number) => {
    if (much <= 0) return;
    for (const { x, late, often } of drops) {
      const px = cx + x;
      const lands = landsAt(px);
      const from = cy + 6;
      const p = ((t / 60) * often + late) % 1;
      const y = from + p * (lands - from);
      g.globalAlpha = much * Math.min(1, p * 6) * (light ? 0.9 : 0.8);
      line(g, water, 1.1, `M${px} ${y - Math.min(4.6, y - from)}V${y}`);
      // On the hat and on the edge they burst.
      if (p > 0.86 && lands < 0) line(g, water, 0.8, `M${px - 1} ${lands - 1}l${-2.4 * (p - 0.8) * 5} -2M${px + 1} ${lands - 1}l${2.4 * (p - 0.8) * 5} -2`);
    }
    g.globalAlpha = 1;
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A flight of steps that goes down into the white, and nobody has ever counted them.
          let steps = "M-92 -47";
          for (let i = 0; i < 8; i++) steps += `h-9v5.6`;
          fill(g, pale, `${steps}V4H-120Q-96 -20 -80 -24V-47Z`);
          fill(g, near, "M-95 -47H-70V-43H-95Z");
          line(g, near, 1, "M-73 -47V-60M-92 -47V-60M-92 -60H-73M-92 -60L-164 -15.2M-110 -36V-48.8M-128 -24.6V-37.6M-146 -13.4V-26.4M-164 -2.6V-15.2");
        });
        back(g);
        keel(g, `M31 ${EDGE + 3}Q42 -8 66 -6Q110 -2 170 4H236V${EDGE + 3}Z`, EDGE + 7, 50, 236);
        floor(g, 27, 236, EDGE);
        // The ring to which he is tied, for he is a careful man.
        line(g, rim, 1.6, `M88 ${EDGE - 1}a3 3 0 1 1 5 0`);
        lantern(g, 122, EDGE, 0, true, 1.24);
        // A pail for what he had thought he would catch.
        plate(g, wash(ink.coral, 0.76, 0.66), `M143 ${EDGE - 11}H157L155.4 ${EDGE}H144.6Z`);
        line(g, rim, 0.8, `M143.4 ${EDGE - 11}Q150 ${EDGE - 23} 156.6 ${EDGE - 11}`);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        at(g, -83, -47, 0, 0.62, () => {
          const changes = momentOf(t, [8, 28, 48], 1.4, 0.4);
          g.globalAlpha = light ? 0.55 : 0.5;
          gull(g, 0, 1, 0.8 * changes);
          g.globalAlpha = 1;
        });

        const [tx, ty] = TIP(s);
        const [cx, cy] = CLOUD(s);
        const isOn = s < FREE || s > BITES;
        const inTheAir = s < FREE + 1.4 || s > BITES + 1;
        const wet = s < GRASPS ? 1 : Math.max(0, 1 - (s - GRASPS) / 3.4);
        const much = s < GRASPS ? 1 : s < BITES ? Math.max(0, 1 - (s - GRASPS) / 4) * 0.8 : smooth((s - OVER + 0.8) / 0.8);
        // Offended as it is, it cannot keep still.
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        const sulks = often(21) * 0.8 + often(52) * 0.5 * (inTheAir ? 1 : 0);
        const caught: Place = [cx + sulks, cy + often(16) * 0.9];
        const drowns = s >= FREE - 0.3 && s < BITES + 0.7;

        const theCloud = () => {
          rain(g, caught, t, much);
          at(g, ...caught, 0.03 * often(12), 1 + 0.02 * often(21), () => cloud(g, CATCH, 2, 0.9));
        };
        if (drowns) theCloud();

        /** Where his hands hold the rod. The nearer one takes the cloud off the hook. */
        const grip: Place = [27, -42];
        const along = (k: number): Place => mix(grip, [tx, ty], k);
        const leans = 1.4 * momentOf(s, [2.6], 3, 0.9) + 1.2 * smooth((s - BITES) / 0.5) * (1 - smooth((s - OVER) / 0.4));
        const [chest, hip]: readonly Place[] = [[48 + leans, -42.6], [49, EDGE - 5]];

        // The rope round his middle.
        line(g, wash(ink.gold, 1, 0.7), 1.2, `M56 ${EDGE - 7}Q72 ${EDGE + 1.4} 90 ${EDGE - 3.6}`);
        // One leg swings a little over nothing at all.
        const leg = (to: Place, isFar: boolean) => {
          const [knee, foot] = reaches([hip[0] - 2, hip[1] + (isFar ? -0.6 : 1)], to, 16.6, 1);
          line(g, isFar ? trousersDark : trousers, 7.4, `M${hip[0]} ${hip[1] + (isFar ? -0.6 : 1)}L${knee}L${mix(foot, knee, 0.2)}`);
          at(g, ...foot, 0, 1, () => fill(g, isFar ? wash(ink.coral, 1, 0.56) : wash(ink.coral, 0.9, 0.7), "M-3.4 -5.4H3.4V2.4H-7.4Q-8 -1.4 -3.4 -2Z"));
        };
        const swings = often(10) * 1.6;
        leg([25 - swings, -9], true);
        leg([29 + swings, -7.4], false);

        // The arm behind him, the body, and the head under its hat.
        const [farElbow, farHand] = reaches([chest[0] - 4, chest[1] + 1], along(0.13), 11, -1);
        line(g, shirtDark, 5.4, `M${chest[0] - 4} ${chest[1] + 1}L${farElbow}L${mix(farHand, farElbow, 0.24)}`);
        line(g, shirtDark, 16.6, `M${hip[0]} ${hip[1] - 0.6}L${chest}`);
        line(g, shirt, 15.4, `M${hip[0]} ${hip[1] - 0.6}L${chest}`);
        line(g, wash(ink.gold, 1, 0.7), 2, `M41.6 ${EDGE - 9.4}Q49 ${EDGE - 6.6} 56.6 ${EDGE - 9}`);

        // The rod, bent as much as there is on it.
        const heavy = isOn ? 3 + 5 * momentOf(s, [BITES + 0.1], 1.4, 0.3) : 0.6;
        const middle = mix(grip, [tx, ty], 0.6);
        line(g, wash(ink.gold, 1, 0.56), 1.7, `M${mix(grip, [tx, ty], -0.24)}L${grip}Q${middle[0] - heavy * 0.5} ${middle[1] - heavy} ${tx} ${ty}`);
        oval(g, rim, ...along(0.05), 2, 2);
        const hook: Place = isOn ? [caught[0] - 9, caught[1] + (s > BITES && s < OVER ? 0 : 2)] : [tx + 0.4, s < DOWN ? mix([0, cy], [0, 8], smooth((s - FREE) / 1.6))[1] : 8 + 1.6 * momentOf(s, [16.4], 0.2, 0.12)];
        const sag = isOn && inTheAir ? 7 * (1 - smooth(Math.abs(hook[1] - ty) / 40)) + 2 : 0;
        line(g, tone(light ? 0.62 : 0.6, ink.line), 0.7, `M${tx} ${ty}Q${(tx + hook[0]) / 2} ${(ty + hook[1]) / 2 + sag} ${hook}`);
        if (!isOn && s < DOWN) line(g, rim, 1, `M${hook}v2.4a1.8 1.8 0 1 1 -3.4 0`);

        at(g, chest[0] - 1.4 + leans * 0.4, chest[1] - 7, -0.05 - 0.02 * leans, 0.96, () => {
          const waits = smooth((s - FREE - 1) / 0.8) * (1 - smooth((s - BITES) / 0.3));
          const looksUp = momentOf(s, [0, 8.4], 1.8, 0.5) + (s > 18.4 ? smooth((s - 18.4) / 0.6) : 0);
          const gaze: Place = mix(mix([-0.9, 0.5], [-0.8, 1], waits), [-0.15, -1], Math.min(1, looksUp));
          head(g, { skin: own, hair: "short", ink: pick("#b9b2ae", "#a39d9c"), whiskers: pick("#d6d0cb", "#bdb7b4") }, { gaze, open: blinks(t, 6.4), brows: 0.4 + 0.8 * looksUp });
          // It was a hat against the sun.
          fill(g, straw, "M-9.6 -13.4C-9.4 -24.4 9.4 -24.4 9.6 -13.4Z");
          line(g, wash(ink.coral, 0.9, 0.7), 2.4, "M-9 -16.6Q0 -14.6 9 -16.6");
          fill(g, straw, "M-16 -11.2Q-9 -16.4 0 -15.4Q9 -16.4 16 -11.2Q8 -12.4 0 -12Q-8 -12.4 -16 -11.2Z");
          line(g, wash(ink.gold, 1, 0.54), 0.7, "M-16 -11.2Q-8 -12.4 0 -12Q8 -12.4 16 -11.2M-8.4 -18Q0 -16 8.4 -18M-6 -21Q0 -19.4 6 -21");
          for (const [x, late] of [[-15.2, 0], [15.2, 0.45], [-10, 0.7], [11, 0.2]] as const) {
            const p = (t * 0.9 + late) % 1;
            g.globalAlpha = wet * (1 - p * p);
            oval(g, water, x, -10.4 + 22 * p * p, 0.9, 1.4);
          }
          g.globalAlpha = 1;
        });

        const takes = momentOf(s, [GRASPS], FREE - GRASPS + 0.2, 0.7);
        const [elbow, hand] = reaches([chest[0] + 3.4, chest[1] + 1.4], mix(along(0.02), [caught[0] + 17, caught[1] + 5], takes), 12, -1);
        line(g, shirtDark, 6.6, `M${chest[0] + 3.4} ${chest[1] + 1.4}L${elbow}L${mix(hand, elbow, 0.24)}`);
        line(g, shirt, 5.6, `M${chest[0] + 3.4} ${chest[1] + 1.4}L${elbow}L${mix(hand, elbow, 0.24)}`);
        oval(g, own.skin, ...farHand, 2.6);
        oval(g, own.skin, ...hand, 2.8);

        if (!drowns) theCloud();
        front(g, 4 * Math.sin((t / 60) * Math.PI * 2));
      },
    },
  };
};
