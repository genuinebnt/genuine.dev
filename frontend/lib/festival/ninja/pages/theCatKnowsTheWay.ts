import type { MakeOwnPage } from "../../costume";
import { GROUND_ENDS } from "../../ground";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place, type Skin } from "../../people";
import { blinks } from "../../small";
import { RIGHT } from "../../vista";
import { outOfSight, type Cloth } from "./outOfSight";

/** Where the cat goes on the ridge, and the three behind it. */
const [CAT, THREE] = [154, [88, 35, -18]] as const;
/** How high the ridge is, and how broad one row of tiles. */
const [RIDGE, TILES] = [-23, 13];
/** Three times a minute: four steps, and then the cat sits down and washes. A page opens in the middle of the first step. */
const [ROUND, FIRST, STEP, SITS, STANDS] = [20, -1.8, 2.8, 9.7, 16.4];
/** How far each step takes them: two rows of tiles, and the roof goes by under them. */
const FAR = TILES * 2;

/** The back, the chest and the belly of the cat, on its feet and when it sits: the same four curves, so that one becomes the other. */
const STANDING = [-20, -21, -8, -25, 4, -20, 14, -23, 21, -16, 18, -9, 11, -8, 3.7, -9.3, -5, -9.3, -15, -8, -23, -9, -24, -17, -20, -21];
const SITTING = [-16, -11, -13.6, -16.5, -7.4, -22, 1, -25, 15, -25, 13, -6, 8, -1, 0, -1, -7, -1, -15, -1, -17.4, -3.8, -17.6, -7.4, -16, -11];

/** Follow: whoever wants to walk without a sound follows the cat. */
export const theCatKnowsTheWay: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, pick, wash, rim, cloths, red, hood, ends, pale, near, behind, mist, window: farLamp, hint, burns, skins, dark, TAU } = kit;
  const three: readonly (Cloth & { skin: Skin; band?: string })[] = [{ ...cloths.indigo, skin: skins.warm, band: red }, { ...cloths.plum, skin: skins.brown }, { ...cloths.pine, skin: skins.fair, band: wash(ink.gold, 0.84, 0.78) }];
  /** The cat has three colours, as those have that bring luck: cream, and patches of rust and of black. */
  const [fur, furDark, furWhite, rust, black] = [pick("#f1e2ca", "#d8cab5"), pick("#d6c0a2", "#a8967f"), pick("#fffaf0", "#ece4d8"), pick("#cf8145", "#b87a4a"), pick("#4b4350", "#5d5564")];
  const [tile, tileDark, tileLight] = [wash(ink.roof, 0.62, 0.5), wash(ink.roof, 0.92, 0.32), wash(ink.roof, 0.42, 0.66)];

  /** The roof under them, `gone` so far. */
  const roof = (g: Pen, gone: number) => {
    fill(g, tile, `M${GROUND_ENDS} 1V${RIDGE + 5}H${RIGHT}V1Z`);
    const first = GROUND_ENDS - (gone % TILES);
    for (let x = first; x < RIGHT + TILES; x += TILES) {
      line(g, tileDark, 1.6, `M${x} ${RIDGE + 5}V1`);
      line(g, tileLight, 1.2, `M${x + 3} ${RIDGE + 7}V1`);
      for (const y of [-12.6, -5]) line(g, tileDark, 1, `M${x + 1} ${y}q${TILES / 2 - 1} 2.6 ${TILES - 2} 0`);
    }
    // The ridge itself: round tiles, one after the other.
    fill(g, tileDark, `M${GROUND_ENDS} ${RIDGE + 6}V${RIDGE}H${RIGHT}V${RIDGE + 6}Z`);
    for (let x = GROUND_ENDS - (gone % (TILES * 2)); x < RIGHT + TILES * 2; x += TILES * 2) line(g, tileLight, 1.1, `M${x} ${RIDGE + 0.6}q3 2.6 0 5.2`);
    line(g, rim, 0.8, `M${GROUND_ENDS} ${RIDGE}H${RIGHT}`);
  };
  /** The cat, 46 long and 34 high with its tail, on its way to the right. `paw` is how high one of its paws is, `odd` which one, and `sits` how far it sits. */
  const cat = (g: Pen, paw: number, reach: number, odd: boolean, sits: number, licks: number, tail: number, open: number) => {
    const hip: Place = mix([-15, -15], [-9, -8], sits);
    const chest: Place = mix([12, -16], [7, -19], sits);
    line(g, black, 5, `M${hip[0] - 4} ${hip[1] - 2}C${-30} ${-14 + 8 * sits} ${-30 + 4 * tail} ${-34 + 26 * sits} ${-22 + 6 * tail - 6 * sits} ${-37 + 34 * sits}`);
    const leg = (x: number, up: number, colour: string, from: Place) => {
      const foot: Place = [x + 6 * up, -11 * up];
      line(g, colour, 5, `M${from}Q${x - 1 + 4 * up} ${-8 - 4 * up} ${foot[0]} ${foot[1] - 2.4}`);
      oval(g, furWhite, foot[0] + 1.4, foot[1] - 1.9, 3.2, 2.1);
    };
    // Those on the far side first.
    leg(-12 + 3 * reach, odd ? 0 : 0.35 * paw * (1 - sits), furDark, [hip[0] + 2, hip[1]]);
    leg(mix([15, 0], [9, 0], sits)[0], odd ? paw * (1 - sits) : 0, furDark, chest);
    const shape = STANDING.map((from, n) => from + (SITTING[n] - from) * sits);
    fill(g, fur, `M${shape.slice(0, 2)}C${shape.slice(2)}Z`);
    // The patches stay where they are on it when it sits down.
    g.save();
    g.clip(new Path2D(`M${shape.slice(0, 2)}C${shape.slice(2)}Z`));
    for (const [colour, a, b, rx, ry] of [[black, [-17, -20], [-15, -9], 8, 7], [rust, [-1, -20], [-3, -21], 8.6, 5.4], [black, [13, -21], [6, -25], 5, 4]] as const) oval(g, colour, ...mix(a, b, sits), rx, ry, 0.3);
    g.restore();
    leg(mix([-18, 0], [-6, 0], sits)[0], odd ? 0.35 * paw * (1 - sits) : 0, fur, [hip[0] - 1, hip[1]]);
    const face: Place = [chest[0] + 10 - 3 * sits, chest[1] - 13 + 1.6 * licks];
    const washes: Place = [face[0] + 6, face[1] + 4 - 5 * licks];
    if (sits > 0.02) {
      const hand = mix([11, -2], washes, sits);
      line(g, fur, 5, `M${chest[0] + 1} ${chest[1] + 1}Q${hand[0] + 5} ${hand[1] + 8} ${hand}`);
    } else leg(12, odd ? 0 : paw, fur, [chest[0] - 1, chest[1]]);
    at(g, ...face, 0.12 * licks * sits, 1, () => {
      for (const side of [-1, 1]) {
        fill(g, side < 0 ? black : rust, `M${side * 2.4} -7L${side * 8.4} -14.6L${side * 9.6} -4Z`);
        fill(g, pick("#f3b7a2", "#cf9786"), `M${side * 4.6} -7.4L${side * 7.8} -11.6L${side * 8.2} -5.6Z`);
      }
      oval(g, fur, 0, 0, 10.4, 9);
      // One eye looks out of black, and the other one of rust.
      g.save();
      g.beginPath();
      g.ellipse(0, 0, 10.4, 9, 0, 0, TAU);
      g.clip();
      fill(g, black, "M-12 -11H-.6Q-1.4 -5.6 -4.4 -3.4Q-8 -1 -12 -1.6Z");
      fill(g, rust, "M12 -11H3.4Q3.8 -5.6 7 -4Q9.6 -2.8 12 -3.4Z");
      g.restore();
      fill(g, furWhite, "M1 -1C6 -1 9 2.4 7.4 5.4Q3 9.4 -2.4 7C-5 4 -3 -1 1 -1Z");
      const shut = Math.max(sits * 0.95, 1 - open);
      for (const x of [-2.6, 5.6]) {
        if (shut > 0.6) line(g, dark, 1.1, `M${x - 2} -1.6q2 1.8 4 0`);
        else {
          oval(g, pick("#f7e58a", "#f2dd86"), x, -1.8, 2.3, 2.5 * (1 - shut));
          oval(g, dark, x + 0.6, -1.8, light ? 0.8 : 1.4, 2.2 * (1 - shut));
        }
      }
      fill(g, pick("#c86a5c", "#b26257"), "M1.6 1.6H4.4L3 3.2Z");
      line(g, dark, 0.6, "M3 3.2q-1.6 1.8 -3.2 .8M3 3.2q1.6 1.8 3 .6M8 2.6l5 -.8M8 4l5 .8");
    });
    if (sits > 0.02) {
      g.save();
      g.globalAlpha *= smooth(sits * 2);
      oval(g, furWhite, ...mix([11, -2], washes, sits), 3.6, 2.8, -0.4);
      g.restore();
    }
  };
  /** One of the three, 64 high, with the back and the step of a cat. `unsure` is how far the hand is before the mouth. */
  const follower = (g: Pen, who: (typeof three)[number], paw: number, odd: boolean, unsure: number, gaze: Place, open: number, sway: number) => {
    const hip: Place = [-5, -22];
    const legs = [{ x: -13, up: odd ? 0.3 * paw : 0, near: false }, { x: 6, up: odd ? 0 : paw, near: true }];
    for (const { x, up, near: isNear } of legs) {
      const foot: Place = [x + 5 * up, -10 * up];
      const knee = elbow(hip, [foot[0], foot[1] - 3], 12, [1, -0.2]);
      line(g, isNear ? who.cloth : who.shade, 9, `M${hip}L${knee}`);
      line(g, isNear ? who.cloth : who.shade, 7, `M${knee}L${foot[0]} ${foot[1] - 4}`);
      at(g, ...foot, 0.5 * up, 1, () => fill(g, dark, "M-3.4 0V-3.6Q0 -6 3 -3.8Q8.4 -3 8 0Z"));
    }
    // Bent like a cat's back.
    const neck: Place = [9, -39];
    const thin = (side: number, colour: string, hand: Place) => {
      const from: Place = [side > 0 ? 6 : 4, -36];
      const bent = elbow(from, hand, 11.6, mix([-0.3, 1], [0.1, 1], unsure));
      line(g, who.shade, 7.6, `M${from}L${bent}L${mix(hand, bent, 0.2)}`);
      line(g, colour, 6.2, `M${from}L${bent}L${mix(hand, bent, 0.2)}`);
      oval(g, who.skin.skin, ...hand, 3.2);
    };
    thin(-1, who.shade, [22, -22 - 4 * (odd ? paw : 0)]);
    fill(g, who.cloth, "M-12 -17C-16 -30 -8 -42 6 -44C17 -45 20 -35 13 -28C7 -22 4 -18 3 -15Z");
    line(g, who.shade, 1.4, "M8 -42Q2 -34 -1 -24");
    line(g, who.band ?? who.shade, 3.4, "M-13 -21Q-5 -17 4 -19");
    const head: Place = [neck[0] + 5, neck[1]];
    if (who.band) at(g, ...head, 0, 1, () => ends(g, who.band!, -1, sway));
    at(g, ...head, 0.06 * unsure, 1.06, () => hood(g, who, { gaze, open, brows: 1.5 * unsure }));
    // One hand in the air, as it does; and when it washes, what then?
    const raised: Place = [27, -35 - 5 * paw * (odd ? 0 : 1)];
    const hand = mix(raised, [head[0] + 6, head[1] - 1.6], unsure);
    thin(1, who.cloth, hand);
  };
  /** A house of the town, `floors` high. */
  const farHouse = (g: Pen, colour: string, x: number, y: number, wide: number, floors: number) => {
    for (let i = 0; i < floors; i++) {
      const [w, top] = [wide * (1 - 0.2 * i), y - i * 13];
      fill(g, colour, `M${x - w * 0.36} ${top}V${top - 9}H${x + w * 0.36}V${top}ZM${x - w * 0.62} ${top - 8}Q${x - w * 0.4} ${top - 10} ${x - w * 0.28} ${top - 15}H${x + w * 0.28}Q${x + w * 0.4} ${top - 10} ${x + w * 0.62} ${top - 8}Z`);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          farHouse(g, pale, -100, -34, 62, 4);
          fill(g, pale, "M-136 -20L-128 -36H-72L-64 -20Z");
          for (const [x, y, w] of [[-300, -21, 60], [-250, -23, 50], [-196, -20, 56], [-150, -22, 40], [-54, -22, 44], [-6, -21, 56], [56, -23, 48], [108, -21, 56], [166, -23, 46], [214, -21, 50]] as const) farHouse(g, near, x, y, w, 1);
          fill(g, near, "M-330 -20V-29.6H230V-20Z");
          mist(g, -100, -34, 60, 5, 0.6);
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND > ROUND + FIRST ? (t % ROUND) - ROUND : t % ROUND;
        behind(g, () => {
          // Somebody else is out as well, and does not know that he is being seen.
          const x = -205 + 330 * (t / 60);
          const much = smooth((x + 205) / 20) * (1 - smooth((x - 105) / 20));
          g.save();
          g.globalAlpha = much;
          // By day it is an umbrella.
          if (burns) oval(g, farLamp(ink.lamp, 0.8), x, -33 + 0.8 * often(30), 2, 2.8);
          else fill(g, hint(ink.red, 0.6), `M${x - 6} ${-32 + 0.6 * often(30)}q6 -9 12 0Z`);
          g.restore();
        });

        const step = Math.floor((s - FIRST) / STEP);
        const u = step < 4 ? (s - FIRST) / STEP - step : 0;
        const paw = smooth(u / 0.3) * (1 - smooth((u - 0.72) / 0.28));
        const moved = Math.min(4, step) + smooth((u - 0.5) / 0.5);
        // It has no end at the left: it comes out of the page there.
        behind(g, () => roof(g, moved * FAR + 4 * FAR * Math.floor((t - FIRST) / ROUND)), [GROUND_ENDS, 2 * RIGHT]);
        const odd = step % 2 === 1 && step < 4;
        const sits = smooth((s - SITS) / 0.7) * (1 - smooth((s - STANDS) / 0.7));
        const licks = sits * (0.5 + 0.5 * Math.sin((t / 60) * TAU * 48));

        for (const [i, who] of [...three.entries()].reverse()) {
          // The first of them knows least of all, for the others look at him.
          const unsure = smooth((s - SITS - 1.1 - 0.7 * i) / 0.7) * (1 - smooth((s - STANDS - 0.1 - 0.15 * i) / 0.6));
          const asks = i === 0 ? 0.8 * Math.sin((s - SITS) * 1.4) : 1;
          at(g, THREE[i], RIDGE - 0.4 * paw, 0, 1, () => follower(g, who, paw, odd, unsure, mix([0.95, 0.15], [i === 0 ? 0.2 + asks * 0.6 : asks, i === 0 ? 0.6 : 0], unsure), blinks(t + i * 5, 6), often(12, i)));
        }
        at(g, CAT, RIDGE, 0, 1.12, () => cat(g, paw, 0, odd, sits, licks, 0.5 * often(8), blinks(t, 4)));
      },
    },
  };
};
