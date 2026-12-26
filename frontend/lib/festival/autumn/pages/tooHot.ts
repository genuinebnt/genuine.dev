import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** Who has bought a chestnut, and the stove it comes from. */
const [BUYER, STOVE] = [2, 70];
/** One throw from hand to hand, in seconds, and how long of every twenty the hands are on their way like that. */
const THROW = 0.5;
/** Where the buyer's two arms begin, and where their hands throw and catch: both stretched out to the right, the far one above the near one, so that one sees either of them all along. */
const NEAR: { shoulder: Place; hand: Place } = { shoulder: [-6.4, -40.4], hand: [10.6, -28.6] };
const FAR: { shoulder: Place; hand: Place } = { shoulder: [8, -42], hand: [28, -37] };
/** Where both hands come together before the mouth. */
const MOUTH = { x: 15.6, y: -51.4 };
/** How long each half of their arms is. */
const ARMS = { buyer: 11.2, seller: 9.4 };
const [COOL, AGAIN] = [12, 16];

/** Guestbook: roast chestnuts from the stove in the street. The first one is always eaten too soon, so it goes from hand to hand. */
export const tooHot: MakeOwnPage = (look) => {
  const { light } = look;
  const { ground, leavesLie, shine, sleeve, warmEdge, pick, ink, dark, pale, near, behind, skinOf, hairOf, face } = quietWood(look);
  const [own, seller] = [skinOf("fair"), skinOf("dark")];
  const [ginger, black] = [ink(0.9, 0.7, [186, 94, 48]), hairOf([44, 36, 42])];
  const [embers, flame] = [light ? "#ec7e3a" : "#d9803c", light ? "#ffd27a" : "#fff0c8"];
  // Both arms are in front of the coat, and one often in front of the other: the near sleeve is the lightest, the coat the darkest.
  const [nearSleeve, farSleeve, coat] = [ink(0.94, 0.72, [84, 142, 146]), ink(0.94, 0.62, [66, 118, 124]), ink(0.94, 0.56, [50, 94, 101])];
  const [coatDark, scarf, scarfDark] = [ink(0.94, 0.42, [32, 68, 76]), ink(0.96, 0.8, [234, 168, 62]), ink(0.96, 0.66, [196, 128, 44])];
  const [dress, dressDark, apron, wrap, wrapDark] = [ink(0.92, 0.62, [146, 74, 84]), ink(0.92, 0.5, [112, 52, 64]), pick("#f0e4cc", "#b3a893"), ink(0.94, 0.72, [206, 80, 62]), ink(0.94, 0.58, [160, 54, 46])];
  const [iron, ironLight, ironDark] = [pick("#565260", "#4a4656"), pick("#767282", "#625e70"), pick("#3c3944", "#322f3c")];
  const [nut, nutLight, split, paper, paperDark] = [ink(0.98, 0.84, [132, 70, 44]), ink(0.98, 0.84, [188, 122, 82]), ink(0.98, 0.94, [246, 214, 142]), pick("#ead8b4", "#b5a486"), pick("#c9b189", "#8f7f64")];
  const [trousers, shoe] = [ink(0.92, 0.58, [92, 84, 104]), ink(0.94, 0.5, [84, 58, 52])];

  const chestnut = (g: Pen, x: number, y: number, turn: number, wide = 1) =>
    at(g, x, y, turn, wide, () => {
      fill(g, nut, "M-3.2 1Q-3.4 -2 0 -3.4Q3.4 -2 3.2 1Q2.6 2.6 0 2.6Q-2.6 2.6 -3.2 1Z");
      fill(g, nutLight, "M-2.9 1.4Q0 .4 2.9 1.4Q2.2 2.6 0 2.6Q-2.2 2.6 -2.9 1.4Z");
      line(g, split, 0.9, "M-1.3 -1.4L1.1 .2M1 -1.6L-.9 .2");
    });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The avenue: bare crowns, the trunks, and the rails on the other side of it.
          for (const [x, high] of [[-222, 60], [-156, 66], [-92, 58], [134, 62], [196, 68]] as const) {
            oval(g, pale, x, -high + 4, 23, 26);
            line(g, near, 3.4, `M${x} 0V${-high + 14}M${x} ${-high + 26}L${x + 9} ${-high + 10}M${x} ${-high + 30}L${x - 8} ${-high + 16}`);
          }
        });
        ground(g, light ? [196, 180, 166] : [92, 82, 80]);
        shine(g, STOVE, -24, 80);
        leavesLie(g, -150, -40, 7);
        leavesLie(g, 112, 170, 4);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The tram goes past, once a minute.
          const x = -300 + ((t + 34) % 60) * 9.4;
          for (const from of [0, -62]) fill(g, near, `M${x + from} -6V-38Q${x + from} -43 ${x + from + 5} -43H${x + from + 53}Q${x + from + 58} -43 ${x + from + 58} -38V-6Z`);
          line(g, near, 1.2, `M${x + 24} -43L${x + 30} -49L${x + 25} -55M${x + 19} -55H${x + 31}`);
          for (const from of [-54, -36, -18, 8, 26, 44]) fill(g, light ? "rgba(255,255,255,0.55)" : pick("#fff", "rgba(252,210,140,0.34)"), `M${x + from} -34h11v12h-11Z`);
        });
        // She stands behind the stove and turns the chestnuts in the pan.
        const stirs = Math.sin((t / 60) * TAU * 20);
        at(g, STOVE + 6, 0, 0.012 * often(9), 1, () => {
          fill(g, dressDark, "M-11 0L-9.6 -30H9.6L11 0Z");
          fill(g, dress, "M-12.6 -14C-13 -34 -10.4 -45 -6 -47.4H6C10.4 -45 13 -34 12.6 -14Z");
          fill(g, apron, "M-7 -40H7L7 -8H-7Z");
        });
        const [hx, hy] = [STOVE + 2 + 5 * stirs, -36.4 - 1.2 * Math.cos((t / 60) * TAU * 20)];
        const laughs = momentOf(since, [2.2, 17], 2.6, 0.4);
        at(g, STOVE + 6, -56.6 + 0.3 * often(18), 0.03 * often(9) - 0.05 * laughs, 1, () => {
          const turn = -0.85;
          oval(g, wrapDark, 7.6, 2.8, 3.6, 3);
          line(g, wrapDark, 2.6, `M8.6 4Q12 ${7 + often(14)} 11.4 ${12 + 1.4 * often(14, 1)}`);
          oval(g, black, 1.4, -0.8, 9.6, 9.4);
          face(g, seller, black, { turn, down: 0.5 - 0.7 * laughs, open: blinks(t, 5.4) * (1 - 0.7 * laughs), smile: 1.3 + 0.6 * laughs, lift: 0.3 + 0.4 * laughs, r: 1.6 });
          fill(g, wrap, "M-8.8 -3.2C-9.6 -9 -5.4 -11.8 .6 -11.8C7.6 -11.8 11.4 -7.4 10.6 -1C10.2 2.6 9 4.6 7.4 5.6Q7.6 0 5 -3.2Q-1 -6.6 -8.8 -3.2Z");
          warmEdge(g, -1, 9.4, 9.2, -1.4);
        });
        // Her elbow is behind the stove, as all of her is.
        sleeve(g, dress, dressDark, 5.6, `M${STOVE + 13} -43.6L${elbow([STOVE + 13, -43.6], [hx, hy], ARMS.seller, [0.2, 1])}L${hx + 0.6} ${hy - 0.6}`);
        // The stove: a drum on three legs, with a fire in it and a pan on it.
        line(g, ironDark, 3, `M${STOVE - 11} -10L${STOVE - 14} 0M${STOVE + 11} -10L${STOVE + 14} 0M${STOVE} -8V0`);
        line(g, ironDark, 4.4, `M${STOVE + 22} -22V-60`);
        line(g, ironDark, 4.4, `M${STOVE + 14} -18H${STOVE + 22}V-24`);
        fill(g, ironLight, `M${STOVE + 17} -60L${STOVE + 22} -66L${STOVE + 27} -60Z`);
        fill(g, iron, `M${STOVE - 16} -29H${STOVE + 16}L${STOVE + 14} -8Q${STOVE} -5 ${STOVE - 14} -8Z`);
        line(g, ironLight, 1.4, `M${STOVE - 15.4} -24H${STOVE + 15.4}`);
        const glows = 0.86 + 0.08 * often(31) + 0.06 * often(47, 1);
        fill(g, ironDark, `M${STOVE - 9} -20H${STOVE + 9}V-11Q${STOVE} -9 ${STOVE - 9} -11Z`);
        g.globalAlpha = glows;
        fill(g, embers, `M${STOVE - 7.6} -18.6H${STOVE + 7.6}V-12Q${STOVE} -10.2 ${STOVE - 7.6} -12Z`);
        fill(g, flame, `M${STOVE - 7} -11.8Q${STOVE - 5} ${-16 - 2 * often(26)} ${STOVE - 3.6} -13.4Q${STOVE - 1} ${-18.4 - 1.4 * often(37, 2)} ${STOVE + 1.4} -13.4Q${STOVE + 4} ${-16.6 + 1.6 * often(29, 1)} ${STOVE + 7} -11.8Q${STOVE} -10.2 ${STOVE - 7} -11.8Z`);
        g.globalAlpha = 1;
        line(g, ironDark, 1.5, `M${STOVE - 3} -19V-10.6M${STOVE + 3} -19V-10.6`);
        [[-11, 0.3], [-5.4, -0.4], [0.6, 0.2], [6.4, -0.2], [11.4, 0.5]].forEach(([x, turn], i) => {
          const pushed = Math.max(0, 1 - Math.abs(hx - STOVE - 4 - x) / 5);
          chestnut(g, STOVE + x, -33.4 - 1.8 * pushed, turn + 0.5 * pushed * (i % 2 ? 1 : -1));
        });
        fill(g, ironDark, `M${STOVE - 18} -33.6H${STOVE + 18}L${STOVE + 15.6} -28.6H${STOVE - 15.6}Z`);
        // Her hand goes over the pan with the slice.
        line(g, ironLight, 1.6, `M${hx} ${hy}L${hx - 6} -33.6`);
        oval(g, seller.skin, hx, hy, 2.9);

        // Whoever has bought: it is far too hot, it goes from hand to hand, one blows, one tries again.
        const cool = smooth((since - COOL) / 0.4) * (1 - smooth((since - AGAIN) / 0.4));
        const k = (t % THROW) / THROW;
        const round = Math.floor(t / THROW) % 2;
        /** Where the chestnut is between the left hand (-1) and the right one (1). */
        const side = (round ? 1 : -1) * (1 - 2 * k) * (1 - cool);
        const high = 4 * k * (1 - k) * (1 - cool);
        const bobs = Math.abs(Math.sin((t / THROW) * Math.PI)) * (1 - cool);
        const nibbles = momentOf(since, [14.2], 0.7, 0.25);
        const blows = momentOf(since, [12.5], 1.5, 0.2);
        const steps = Math.sin((t / (2 * THROW)) * TAU) * (1 - cool);
        at(g, BUYER, 0, 0, 1, () => {
          for (const [x, s] of [[-5, -1], [5, 1]] as const) {
            const up = 2.6 * Math.max(0, s * steps);
            line(g, trousers, 6, `M${x} -20V${-4 - up}`);
            fill(g, shoe, `M${x - 3.4} ${-4.6 - up}H${x + 3.2}Q${x + 7.4} ${-3.4 - up} ${x + 7.4} ${0.4 - up}H${x - 3.4}Z`);
          }
          at(g, 0, -bobs * 0.8, 0.02 * steps, 1, () => {
            fill(g, coat, "M-12 -14C-12.4 -32 -10.4 -43 -6 -45.4H6C10.4 -43 12.4 -32 12 -14Q0 -11 -12 -14Z");
            line(g, coatDark, 1, "M1 -40V-13.4");
            for (const y of [-34, -26, -19]) oval(g, coatDark, 3.6, y, 1);
            // The bag is under the arm.
            fill(g, paperDark, "M-16.6 -36L-9 -34.6L-11.4 -22Z");
            fill(g, paper, "M-16.6 -36L-10.4 -35L-11.4 -22Z");
            chestnut(g, -14.4, -37, 0.4, 0.8);
            chestnut(g, -11, -36.4, -0.5, 0.8);
            at(g, 1, -54.6 + 0.4 * bobs, 0.05 * steps * (1 - cool), 1, () => {
              const turn = 0.55;
              oval(g, ginger, -1.8, -1.2, 10, 9.8);
              const { x, mouth, wide } = face(g, own, ginger, { turn, down: 1.6 - 0.8 * cool, open: nibbles > 0.4 ? 0 : blinks(t, 9), lift: 0.9 - 0.4 * cool, smile: 1.2 - 1.3 * blows, blush: 0.6, r: 1.6 });
              // "Oh, oh, oh", and then one blows.
              const oh = Math.max(blows * 0.6, 1 - cool);
              if (oh > 0.1) {
                fill(g, own.skin, `M${x - 3.4 * wide} ${mouth - 0.8}H${x + 3.5 * wide}L${x + 1.6 * wide} ${mouth + 2.4}H${x - 3 * wide}Z`);
                oval(g, dark, x, mouth + 0.4, 1.7 * oh * wide, (1.6 + 0.5 * bobs) * oh);
              }
              fill(g, ginger, "M-9 3C-12.4 -6 -8.4 -12.4 0 -12.2C6.6 -12.2 10.4 -8.6 9.2 -2.6Q6.4 -4.4 5.4 -7Q0 -3.4 -5 -4.2Q-7.4 -1 -9 3Z");
              oval(g, scarfDark, -5.4, -11.8, 3.2);
              warmEdge(g, 1, 9.4, 9.2, -1.4);
            });
            line(g, scarfDark, 6.4, "M-6 -44Q0 -41.4 6.4 -44");
            line(g, scarf, 5, "M-6 -44.6Q0 -42 6.4 -44.6");
            line(g, scarf, 5, `M-6 -43Q-9 -36 ${-8 + 1.4 * often(20)} -29`);
            // The arms: the one that catches gives way a little.
            const lifted = MOUTH.y + 9.6 - 5.4 * nibbles;
            for (const [s, { shoulder, hand }] of [[1, FAR], [-1, NEAR]] as const) {
              const has = Math.max(0, 1 - Math.abs(side - s) * 1.4);
              const [x, y] = mix([hand[0], hand[1] + 2.2 * has - 2.4 * (1 - has)], [MOUTH.x + 1.8 * s, lifted + (s > 0 ? 0 : 1)], cool);
              sleeve(g, s > 0 ? farSleeve : nearSleeve, coatDark, 5.6, `M${shoulder}L${elbow(shoulder, [x, y + 0.6], ARMS.buyer, [0.2, 1])}L${x} ${y + 0.6}`);
              oval(g, own.skin, x, y, 2.9);
            }
            const thrown = mix(NEAR.hand, FAR.hand, (side + 1) / 2);
            const nutAt = mix([thrown[0], thrown[1] - 3 - 11 * high], [MOUTH.x, lifted - 3.4], cool);
            chestnut(g, nutAt[0], nutAt[1] + 0.6, (t / THROW) * Math.PI * (1 - cool), 1.28);
          });
        });
        // Steam from the pan, and from the one that is too hot.
        const steam = light ? "rgb(196,196,204)" : "rgb(196,186,180)";
        for (const [x, y, late, much] of [[STOVE - 16, -36, 0, 0.3], [STOVE - 15, -36, 0.25, 0.3], [STOVE - 16, -36, 0.5, 0.3], [STOVE - 15, -36, 0.75, 0.3], [BUYER + 22, -43, 0.1, 0.2], [BUYER + 22, -43, 0.43, 0.2], [BUYER + 22, -43, 0.76, 0.2]] as const) {
          const up = (t / 4 + late) % 1;
          haze(g, x - 7 * up + 2.4 * Math.sin(up * 5 + t * 0.2 * Math.PI), y - 30 * up, 3.4 + 6 * up, 6 + 8 * up, 0.3 * Math.sin(up * 5), steam, much * Math.sin(up * Math.PI));
        }
      },
    },
  };
};
