import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { aloft, type Puff } from "./aloft";

const ROUND = 20;
/** The platform, the board on its rail, and the one who stands there. */
const [FLOOR, RAIL, STANDS, SIZE] = [-8, -28, 36, 1.12];
/** The chin, in the picture. */
const CHIN = FLOOR - 32 * SIZE;
/** Where the hand with the cup is: once it goes up into the white. Then the wind comes, and after that there is more tea. */
const CUP = waypoints([[0, 59, -33.4], [4.2, 59, -33.4], [5.3, 45, -52], [7, 45, -52], [8.2, 59, -33.4], [15.4, 59, -33.4], [16.2, 40.6, -33], [18.2, 40.6, -33], [18.5, 57, -33.4], [19, 57, -33.4], [19.6, 59, -33.4], [ROUND, 59, -33.4]]);
/** The flask stands on the rail. The other hand takes it and pours, and nobody in a cloud sees where to; as soon as one sees something again, the cup is quickly put under it. */
const FLASK = waypoints([[0, 4, RAIL - 0.4], [15.5, 4, RAIL - 0.4], [16.6, 45, -44], [19, 45, -44], [19.8, 4, RAIL - 0.4], [ROUND, 4, RAIL - 0.4]]);
/** From when on tea runs, and until when. */
const [POURS, POURED] = [16.6, 19];
/** Where it lands on the rail. */
const LANDS = 60.4;
/** Half an arm. */
const UPPER = 10.8;
/** From the collar up it is this. */
const HEAD: readonly Puff[] = [[-19, 3, 11, 9.4], [-9, -9, 13, 11], [6, -12, 14.6, 12], [18, -4, 12, 10.6], [24, 4, 9, 7.4], [6, 5, 18, 8.4], [-8, 6, 14, 7], [4, -3, 19, 13]];

/** Glossary: what it means when somebody has their head in the clouds. */
export const headInTheClouds: MakeOwnPage = (look) => {
  const { ink, light, tone, pick, wash, rim, white, plate, cloud, bank, keel, floor, stands, pale, near, behind, skins, head } = aloft(look);
  const [back, front] = [bank(81, 13, false), bank(92, 7, true)];
  const own = skins.dark;
  const clothes = { coat: wash(ink.leaf, 0.82, 0.62), coatDark: wash(ink.leaf, 1, 0.46), legs: wash(ink.line, 0.8, 0.4), shoes: wash(ink.line, 1, 0.58) };
  const tea = wash([206, 128, 56], 0.92, 0.84);

  /** The glass at 0, 0, with so much tea in it. */
  const mug = (g: Pen, much: number, t: number) => {
    const top = 4.4 - 9 * much;
    fill(g, light ? "rgba(214,234,244,.75)" : "rgba(160,190,226,.34)", "M-4.6 -6.4H4.6L4 5H-4Z");
    if (much > 0.03) fill(g, tea, `M${-4 - 0.05 * (4.4 - top)} ${top}H${4 + 0.05 * (4.4 - top)}L3.6 4.4H-3.6Z`);
    line(g, rim, 0.8, "M-4.6 -6.4L-4 5H4L4.6 -6.4M4.6 -4.4C9 -4.6 8.6 2.4 4.2 2");
    // It is still hot.
    for (const [i, x] of [-1.6, 1.8].entries()) {
      const p = ((t / 60) * 13 + i / 2) % 1;
      g.globalAlpha = 0.55 * Math.sin(p * Math.PI) * Math.min(1, much * 3);
      line(g, light ? tone(0.62, ink.shell) : tone(0.7, ink.shell), 1, `M${x} ${-7.4 - 5 * p}q${1.6 * Math.sin(p * 6)} -2.2 0 -4.4`);
    }
    g.globalAlpha = 1;
  };
  const flask = (g: Pen, tips: number) => at(g, 0, 0, tips, 1, () => {
    plate(g, wash(ink.coral, 0.84, 0.7), "M-3.7 0V-12.4Q-3.7 -14 -2.4 -14.6H2.4Q3.7 -14 3.7 -12.4V0Z", 0.7);
    plate(g, white, "M-3.7 -8.6H3.7V-5.8H-3.7Z", 0.5);
    plate(g, tone(light ? 0.4 : 0.5, ink.shell), "M-2.2 -14.6V-17.4H2.2V-14.6Z", 0.6);
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Other roofs, and on every one of them somebody could stand and look.
          for (const [x, high, w] of [[-206, 30, 34], [-164, 44, 30], [-112, 24, 40]] as const) {
            fill(g, pale, `M${x} 4V${-high}H${x + w}V4Z`);
            fill(g, near, `M${x - 3} ${-high - 2.4}H${x + w + 3}V${-high}H${x - 3}Z`);
            let posts = `M${x - 2} ${-high - 9}H${x + w + 2}`;
            for (let i = 0; i <= 4; i++) posts += `M${x - 1 + ((w + 2) * i) / 4} ${-high - 9}V${-high - 2}`;
            line(g, near, 0.8, posts);
          }
          line(g, near, 1.2, "M-149 -46V-76");
        });
        back(g);
        keel(g, `M-22 ${FLOOR + 3}Q0 0 40 2H236V${FLOOR + 3}Z`, FLOOR + 6, 4, 236);
        floor(g, -30, 236, FLOOR);
        // A plant that looks at the view as well.
        plate(g, wash(ink.gold, 0.5, 0.5), `M150 ${FLOOR - 10}H166L164 ${FLOOR}H152Z`);
        for (const [x, y, r] of [[153, -14, 4.6], [163, -14.4, 5], [158, -19, 5.6]] as const) oval(g, wash(ink.leaf, 0.8 + (x % 3) * 0.06, 0.6 + (x % 3) * 0.05), x, FLOOR + y + 1, r);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // The one flag: it has known for a while that wind is coming.
        const wind = momentOf(s, [10], 5.4, 1);
        const waves = (x: number) => (1.4 + 1.2 * wind) * Math.sin(x * 0.42 - (t / 60) * TAU * 50) * (x / 16);
        let [upper, lower] = ["M-149 -76", ""];
        for (let x = 0; x <= 18; x += 3) {
          upper += `L${-149 + x} ${-76 + waves(x) + x * 0.05}`;
          lower = `L${-149 + x} ${-66.4 + waves(x) - x * 0.16}${lower}`;
        }
        fill(g, near, `${upper}${lower}Z`);

        at(g, STANDS, FLOOR, 0, SIZE, () => {
          stands(g, clothes);
          // A collar and a tie: nothing about this person is out of order as far as one can see.
          fill(g, white, "M-3.6 -31.8H3.6L0 -24.4Z");
          fill(g, wash(ink.coral, 1, 0.76), "M-1.4 -30.6H1.4L2.2 -20L0 -17.4L-2.2 -20Z");
          line(g, clothes.coatDark, 0.8, "M-4.4 -31.8L0 -23.4L4.4 -31.8M0 -17V-13.4");
        });
        // How far it has been taken aside, and how thin it is: now and then somebody can be made out in there.
        const aside = smooth((s - 10.4) / 1.3) * (1 - smooth((s - 14) / 1.4));
        const thins = 1 - smooth((s - 2) / 1.2) * (1 - smooth((s - 18) / 0.6));
        const farOff = mix(mix([0.5, 0.2], [0.75, -0.7], aside), [0.6, 0.9], smooth((s - 17.9) / 0.4) * (1 - smooth((s - 19.3) / 0.5)));
        at(g, STANDS, CHIN, 0.05 + 0.015 * often(6), 1.04, () => {
          head(g, { skin: own, hair: "crop", ink: pick("#8b8792", "#8a8794"), glasses: wash(ink.gold, 1, 0.86), whiskers: pick("#f1ece2", "#cfc9c2") }, { gaze: farOff, open: blinks(t, 13.4), brows: 1.2 * aside });
        });

        const [hx, hy] = CUP(s);
        const pouring = smooth((s - POURS + 0.3) / 0.4) * (1 - smooth((s - POURED) / 0.4));
        const much = 0.92 - 0.7 * smooth((s - 5.5) / 1.3) * (1 - smooth((s - 18.5) / 0.5));
        const lifts = momentOf(s, [5], 2, 0.5);
        const shoulder: Place = [STANDS + 8 * SIZE, FLOOR - 28 * SIZE];
        const hand = reachOf(shoulder, [hx, hy], 1.98 * UPPER);
        const sleeve = (from: Place, joint: Place, to: Place) => {
          line(g, clothes.coatDark, 7, `M${from}L${joint}L${mix(to, joint, 0.26)}`);
          line(g, clothes.coat, 5.9, `M${from}L${joint}L${mix(to, joint, 0.26)}`);
        };
        // Out there it is held from the left, and before the tie by its handle: the elbow stays on its own side of the coat.
        const drawnIn = smooth((s - 15.4) / 0.8) * (1 - smooth((s - 18.2) / 0.3));
        at(g, hand[0] + 3 - 6 * lifts - 8 * drawnIn, hand[1] - 1.4, -0.42 * lifts, 1, () => {
          mug(g, much, t);
        });
        sleeve(shoulder, elbow(shoulder, hand, UPPER, [0.6, 0.8]), hand);
        oval(g, own.skin, ...hand, 3, 2.8);

        // And the cloud, as large as a head that has a great deal in it. The wind takes it a little to pieces.
        const parts = HEAD.map(([x, y, w, h = w], i): Puff => {
          const late = smooth((s - 10.4 - i * 0.07) / 1.2) * (1 - smooth((s - 14 - i * 0.07) / 1.4));
          return [x * (1 + 0.16 * aside) - (50 + 2 * i) * late, y - 4 * late + 0.6 * often(7, i * 1.9) + 1.2 * Math.sin(late * Math.PI), w * (1 + 0.03 * often(5, i * 2.6)) - 1.6 * late, h * (1 + 0.03 * often(6, i)) - 1.6 * late];
        });
        g.globalAlpha = 1 - 0.85 * thins;
        at(g, STANDS + 1.4 * often(3), CHIN - 14.2, 0, 1.06, () => cloud(g, parts));
        g.globalAlpha = 1;

        // The rail, and on it the other hand, or the flask.
        const [fx, fy] = FLASK(s);
        const holds = smooth((s - 14.8) / 0.6) * (1 - smooth((s - 19.7) / 0.3));
        plate(g, white, `M-26 ${RAIL}H236V${RAIL + 2.6}H-26Z`, 0.7);
        let posts = "";
        for (let x = -22; x < 236; x += 23) posts += `M${x} ${RAIL + 2.6}V${FLOOR}`;
        line(g, rim, 1.1, posts);
        line(g, rim, 0.6, `M-22 ${RAIL + 11}H236`);
        const other: Place = [STANDS - 8 * SIZE, FLOOR - 28 * SIZE];
        const tips = 1.95 * pouring;
        const holding = reachOf(other, mix([19, RAIL - 1.6], [fx + 2.6 * (1 - pouring), fy - 7], holds), 1.98 * UPPER);
        // It runs beside the cup, along the rail and down from it, and only at last into the cup.
        const falls = fx + 15.4;
        const isBeside = falls > hand[0] + 9;
        if (pouring > 0.6) {
          const lands = isBeside ? RAIL : hand[1] + 1;
          line(g, tea, 1.9, `M${fx + 10} ${fy - 3.4}Q${falls} ${fy - 2.4} ${falls} ${fy + 4}V${lands}`);
          if (isBeside) for (let i = 0; i < 4; i++) {
            const p = (s * 2.6 + i / 4) % 1;
            oval(g, tea, falls + (i % 2 ? 1 : -1) * (2 + 5 * p), RAIL - 5 * Math.sin(p * Math.PI) - 0.6, 0.9);
          }
        }
        const spilt = smooth((s - POURS) / 0.5) * (1 - smooth((s - 19) / 1));
        if (spilt > 0) {
          fill(g, tea, `M${LANDS - 8 * spilt} ${RAIL + 0.6}Q${LANDS} ${RAIL - 1.6} ${LANDS + 9 * spilt} ${RAIL + 0.6}Z`);
          for (const [dx, late] of [[-3.4, 0], [2.6, 0.45], [6.4, 0.8]] as const) {
            const p = (s * 1.5 + late) % 1;
            if (s > POURS + 0.4 + late && s < 19.4) oval(g, tea, LANDS + dx, RAIL + 3 + (FLOOR - RAIL - 3) * p * p, 0.9, 1.4);
          }
        }
        at(g, fx, fy, 0, 1, () => at(g, 0, -7 * holds, 0, 1, () => {
          at(g, 0, 0, tips, 1, () => at(g, 0, 7 * holds, 0, 1, () => flask(g, 0)));
        }));
        sleeve(other, elbow(other, holding, UPPER, mix([-1, 0], [-0.7, 0.7], holds)), holding);
        oval(g, own.skin, ...holding, 3, 2.7);
        front(g, 5 * often(1));
      },
    },
  };
};
