import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietNight } from "./quietNight";

/** The child and how large it is, a candle in a jam jar, and what has been left lying from the day. */
const [CHILD, SIZE, JAR, BUCKET] = [44, 1.32, 150, 184];
/** Half a minute: nine fingers have a star. Every three seconds one more falls: the first comes to rest on the last finger, and the next eight on a toe each. */
const [ROUND, FIRST, EVERY, FALLS] = [30, 0.6, 2.8, 1.7];
const SINGLE = [[222, -91], [208, -92], [226, -86], [214, -92], [220, -88], [206, -91], [226, -92], [212, -87], [222, -90]].map(([x, y], i) => ({ when: FIRST + i * EVERY, x, y }));
/** And then there are so many at once that both the toes that were left get theirs, and nobody can count the rest. */
const SHOWER = [[212, -92], [228, -88], [178, -90], [224, -74], [192, -84]].map(([x, y], i) => ({ when: FIRST + 9 * EVERY - 0.5 + i * 0.3, x, y }));
const STARS = [...SINGLE, ...SHOWER];
/** All twenty shine; then they fly off, all at once, and nine new ones are there. */
const [OFF, AGAIN] = [28, 29];
/** So far the counting has come at the beginning: a star is on its way to the third toe. */
const COUNTED = FIRST + 3 * EVERY + 1.05;
/** The toes of a foot from the large one outwards: where each begins, how thick it is, and which way it goes. All five are there all the time, side by side. */
const TOES = [[-2.7, -16.4, 6, -0.06], [1.5, -17.2, 3.7, 0.08], [4.2, -16.2, 3.4, 0.2], [6.5, -14.6, 3.1, 0.34], [8.3, -12.4, 2.8, 0.52]] as const;
/** The two feet, seen from the child: where each is, which side its large toe is on, how it leans, and where its knee is. */
const FEET = [{ x: 38, side: -1, lean: 0.06, knee: [17, -14.6] }, { x: 59, side: 1, lean: 0.2, knee: [28, -9] }] as const;
const FOOT = 1.12;
/** The fingers of a hand, the thumb first: where each begins, how long it is, and which way it goes. They are spread, so that there is room for a star on each. */
const HAND = [[-1.7, -2.6, 5.4, -1.12], [-2, -4.6, 6.8, -0.42], [-0.5, -5, 7.6, -0.08], [1.2, -4.7, 7, 0.26], [2.6, -3.7, 5.8, 0.64]] as const;
/** Where the tip of the toe `nth` of a foot is in the picture. */
const toeTip = (foot: number, nth: number) => {
  const [{ x, side, lean }, [tx, ty, wide, turn]] = [FEET[foot], TOES[nth]];
  const [px, py] = [side * (tx + (1.2 + wide * 0.5) * Math.sin(turn)), ty - (1.2 + wide * 0.5) * Math.cos(turn)];
  return [CHILD + SIZE * (x + FOOT * (px * Math.cos(lean) - py * Math.sin(lean))), SIZE * (-0.4 + FOOT * (px * Math.sin(lean) + py * Math.cos(lean)))];
};
/** Where the star `nth` comes to rest: on the little finger that was left, or on a toe. */
const restOf = (nth: number) => (nth ? toeTip(nth > TOES.length ? 1 : 0, (nth - 1) % TOES.length) : [CHILD + SIZE * 32.4, SIZE * -48.4]);

/** Series: each star that falls comes to rest on a finger. The fingers are used up, and now it is the toes' turn. */
export const nowTheToes: MakeOwnPage = (look) => {
  const { light, ink, ground, shine, glass, pick, fallingStar, glint, lamp, pale, near, behind, dark, wood } = quietNight(look);
  const { skinOf, hairOf, face } = faces(look, { ink, dark, lamp });
  const own = skinOf("dark");
  const sole = skinOf([206, 150, 124]);
  const hair = hairOf([52, 44, 50]);
  const [jumper, stripe, jumperDark] = [ink(0.96, 0.76, [250, 196, 62]), ink(0.96, 0.62, light ? [255, 250, 238] : [220, 208, 184]), ink(0.96, 0.62, [214, 146, 30])];
  const [jeans, hem] = [ink(0.84, 0.52, [82, 104, 152]), ink(0.6, 0.6, [150, 172, 210])];
  const [bucket, bucketDark] = [ink(0.9, 0.62, [214, 92, 80]), ink(0.92, 0.5, [170, 62, 58])];

  /** A bare foot that stands on its heel, 21 high, seen a little from the side: its narrow heel, its arch, and five short round toes in a row, the large one on the one `side`. */
  const foot = (g: Pen, side: number, wiggle: (nth: number) => number) => {
    const shape = "M-3.2 -.6C-4.8 -4.6 -2.6 -8.4 -5.2 -13C-6 -18.4 7 -19 8.4 -12.4C8.6 -8.6 3.8 -7 3.6 -3C3.2 .6 -2 1 -3.2 -.6Z";
    // The back of the foot is as brown as the leg.
    at(g, -2, 0, 0, 1, () => { g.scale(side, 1); fill(g, own.skin, shape); });
    g.scale(side, 1);
    line(g, own.skin, 1.2, shape);
    TOES.forEach(([x, y, wide, lean], i) => {
      const turn = lean + wiggle(i);
      const path = `M${x} ${y}l${1.2 * Math.sin(turn)} ${-1.2 * Math.cos(turn)}`;
      line(g, own.skin, wide + 1.1, path);
      line(g, sole.skin, wide, path);
    });
    fill(g, sole.skin, shape);
    // The hollow of the arch is on the side of the large toe.
    line(g, sole.shade, 0.9, "M-3.2 -11.6Q-1.2 -8 -2 -4.4");
  };
  /** An open hand, its wrist at 0, 0, with a star on each finger as far as it is there, from 0 to 1. */
  const hand = (g: Pen, side: number, star: (nth: number) => number, flies: number) => {
    g.scale(side, 1);
    oval(g, own.skin, 0, -3, 3.6, 3.8);
    const tips = HAND.map(([x, y, long, lean]) => [x + long * Math.sin(lean), y - long * Math.cos(lean), lean]);
    HAND.forEach(([x, y], i) => line(g, own.skin, i ? 1.9 : 2.2, `M${x} ${y}L${tips[i][0]} ${tips[i][1]}`));
    tips.forEach(([x, y, lean], i) => {
      const out = 1.2 + 26 * flies * (0.5 + flies);
      glint(g, x + out * Math.sin(lean), y - out * Math.cos(lean), 2.6, star(i) * (1 - flies));
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-16Q-270 -44 -206 -24Q-168 -14 -120 -13H30Q90 -10 126 -20Q170 -36 230 -20V0Z");
          // A hut for the beach, on its poles, with its few steps.
          fill(g, near, "M-124 -13V-46L-105 -62L-86 -46V-13H-89V-20H-121V-13ZM-86 -20L-74 0H-77.6L-88 -16Z");
          fill(g, pale, "M-110 -20V-39H-100V-20Z");
          line(g, near, 1.4, "M-128 -44.6L-105 -64L-82 -44.6M-105 -62V-74");
        });
        ground(g, light ? [226, 206, 170] : [116, 104, 92]);
        // A bucket and its spade.
        at(g, BUCKET, 0, 0.06, 1, () => {
          line(g, wood, 2, "M2 -13L9 -30");
          line(g, wood, 2.2, "M6.4 -31.2L11.8 -29");
          line(g, pick("#a9b4ca", "#7e88a2"), 1.1, "M-9 -15Q0 -27 9 -15");
          fill(g, bucketDark, "M-9 -16H9L6.6 0H-6.6Z");
          fill(g, bucket, "M-9 -16H3Q3.6 -6 1.4 0H-6.6Z");
          line(g, bucketDark, 2, "M-9.4 -15.6H9.4");
        });
        shine(g, JAR, -9, 62, 0.95);
        // A candle in a jam jar.
        at(g, JAR, 0, 0, SIZE, () => {
          fill(g, pick("rgba(196,214,232,.6)", "rgba(150,170,196,.3)"), "M-6 0V-12.6Q-6 -14 -4.6 -14H4.6Q6 -14 6 -12.6V0Z");
          fill(g, glass("#f6efe0", "#fff0cc"), "M-3 -.6V-6H3V-.6Z");
          line(g, pick("#93a6c4", "#7f8dac"), 0.9, "M-6 0V-12.6Q-6 -14 -4.6 -14H4.6Q6 -14 6 -12.6V0ZM-5 -14V-15.6H5V-14");
        });
      },
      moves: (g, t) => {
        const now = (t + COUNTED) % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The pennant on the hut, and grass on the dune.
          fill(g, near, `M-105 -74Q-98 ${-76 + 1.4 * often(19)} -91 ${-71.6 + 1.8 * often(19, 1)}L-105 -68Z`);
          for (const [x, high] of [[-172, 16], [-166, 21], [-160, 15], [204, 14], [210, 20], [217, 13]] as const) line(g, near, 1.2, `M${x} -18Q${x} ${-18 - high * 0.6} ${x + 5 + 1.6 * often(13, x)} ${-18 - high}`);
        });
        const flies = now < AGAIN ? Math.max(0, (now - OFF) / (AGAIN - OFF)) : 0;
        const landed = (nth: number) => (now < AGAIN ? smooth((now - STARS[nth].when - FALLS + 0.18) / 0.25) : 0);
        /** The nine that are there at the beginning of each round come one quickly after the other. */
        const isBack = (nth: number) => (now < AGAIN ? 1 : smooth((now - AGAIN - nth * 0.07) / 0.35));
        const amazed = momentOf(now, [SHOWER[0].when + 0.4], AGAIN - SHOWER[0].when - 0.3, 0.35);
        // The eyes go with the star, from up there to where it comes down.
        const follows = STARS.map(({ when }) => Math.min(1, Math.max(0, (now - when) / FALLS)));
        const looksUp = Math.max(...STARS.map(({ when }) => smooth((now - when + 0.1) / 0.25) * (1 - smooth((now - when - 0.9) / 0.5))));
        const atToes = Math.max(...SINGLE.slice(1).map(({ when }) => smooth((now - when - 1.2) / 0.4) * (1 - smooth((now - when - FALLS - 1) / 0.3))));
        const breath = 0.4 * often(15);
        at(g, CHILD, 0, 0, SIZE, () => {
          for (const { x, knee: [kx, ky] } of [...FEET].reverse()) {
            const ankle = [x - 2, -4.4];
            const [ends, hems] = [0.44, 0.5].map((k) => mix([kx, ky], ankle, k));
            const far = Math.hypot(ankle[0] - kx, ankle[1] - ky);
            const [across, along] = [(kx - ankle[0]) / far, (ankle[1] - ky) / far];
            line(g, own.skin, 5, `M${kx} ${ky}L${ankle}`);
            line(g, jeans, 8.4, `M2 -5.4Q${kx - 7} ${ky - 1} ${kx} ${ky}L${ends}`);
            // Rolled up as far as it goes.
            line(g, hem, 3, `M${hems[0] - 4.4 * along} ${hems[1] - 4.4 * across}L${hems[0] + 4.4 * along} ${hems[1] + 4.4 * across}`);
          }
          for (const side of [-1, 1]) {
            const [hx, hy] = [side * 24.6, -40 + breath * side];
            // They begin behind the shoulders.
            for (const [colour, wide] of [[jumperDark, 6], [jumper, 5]] as const) line(g, colour, wide, `M${side * 6.6} -29.4Q${side * 19} -25 ${hx - side * 0.4} ${hy + 1.4}`);
            at(g, hx, hy, side * 0.16 + 0.03 * often(17, side) + 0.08 * amazed * often(150), 1, () => hand(g, side, (nth) => (side > 0 && nth === 4 ? landed(0) : isBack(side > 0 ? 5 + nth : nth)) * (0.86 + 0.14 * often(40, nth * 2 + side)), flies));
          }
          fill(g, jeans, "M-9.6 -9H9.6V-3Q9 .4 5 .4H-6Q-10.4 .4 -10.2 -4Z");
          const body = "M-10.4 -6C-11.4 -18 -11 -29 -6.4 -33.4Q0 -35.8 6.4 -33.4C11 -29 11.4 -18 10.4 -6Q0 -3.4 -10.4 -6Z";
          fill(g, jumper, body);
          g.save();
          g.clip(new Path2D(body));
          for (const y of [-29.4, -24.4, -19.4, -14.4]) line(g, stripe, 2, `M-12 ${y}Q0 ${y + 2} 12 ${y}`);
          g.restore();
          const turn = 0.4 + 0.4 * looksUp * (1 - atToes) + 0.3 * atToes;
          at(g, 0, -44 - breath, 0.1 * atToes - 0.08 * looksUp, 1, () => {
            for (const side of [-1, 1]) oval(g, hair, side * 9.6 - turn * 2, -8.6, 5.4, 5.2);
            oval(g, hair, -turn * 1.6, -2.2, 9.8, 9.2);
            const { x, mouth } = face(g, own, hair, { turn, down: -1.5 * looksUp * (1 - atToes) + 1.6 * atToes, open: blinks(t, 6.2), lift: Math.max(looksUp, amazed), smile: 1.5, r: 1.6 });
            if (amazed > 0) fill(g, "#a8483f", `M${x - 3} ${mouth - 0.6}Q${x} ${mouth + 0.2} ${x + 3} ${mouth - 0.6}Q${x + 2.6} ${mouth + 4 * amazed} ${x} ${mouth + 4 * amazed}Q${x - 2.6} ${mouth + 4 * amazed} ${x - 3} ${mouth - 0.6}Z`);
            at(g, -turn * 1.7, 0, 0, 1, () => fill(g, hair, "M-9.2 -.6C-10.6 -8.6 -6 -11.4 0 -11.4C6 -11.4 10.6 -8.6 9.2 -.6C7.6 -5 4 -6.8 0 -6.8C-4 -6.8 -7.6 -5 -9.2 -.6Z"));
          });
          FEET.forEach(({ x, side, lean }, i) => at(g, x, -0.4, lean, FOOT, () => foot(g, side, (nth) => {
            // The toe that has just got its star wiggles, and its neighbours with it.
            const near = TOES.reduce((most, _, other) => Math.max(most, momentOf(now, [STARS[1 + i * TOES.length + other].when + FALLS], 1, 0.25) * Math.max(0, 1 - 0.4 * Math.abs(other - nth))), 0);
            return 0.2 * Math.max(near, amazed) * Math.sin(t * TAU * 2 + nth);
          })));
        });
        for (let nth = 1; nth <= 2 * TOES.length; nth++) {
          const [x, y] = restOf(nth);
          const out = 34 * flies * (0.5 + flies);
          glint(g, x + out * Math.sin((x - 118) / 16), y - out, 3.5, landed(nth) * (1 - flies) * (0.86 + 0.14 * often(40, nth * 2)));
        }
        STARS.forEach(({ x, y }, i) => {
          // The last ones find no toe any more, and fall past.
          const [tx, ty] = i <= 2 * TOES.length ? restOf(i) : [x - 96, y + 40];
          const [dx, dy] = [x - tx, ty - y];
          at(g, x, y, 0, 1.5, () => fallingStar(g, follows[i], 0, 0, Math.hypot(dx, dy) / 1.5, Math.atan2(dy, dx)));
        });
      },
    },
  };
};
