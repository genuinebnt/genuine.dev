import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Mood, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { aloft, reaches } from "./aloft";

/** From one meeting to the next, and there and back again with the bowl. */
const [DRIFTS, ROUND] = [15, 30];
/** The middle between the two when they are as close as they get, how high the islands float, and how large the neighbours are. */
const [BETWEEN, LAWN, SIZE] = [32, -21, 0.96];
/** Half an arm of theirs. */
const UPPER = 9.6;
/** From the middle of an island to its neighbour at the rail, and how far each island drifts away from the other. */
const [AT_RAIL, AWAY] = [33, [46, 44] as const];

/** Guestbook: two islands drift past each other, and in passing a bowl of cherries goes over. The next time it comes back, and somebody looks into it. */
export const cherriesInPassing: MakeOwnPage = (look) => {
  const { ink, light, tone, pick, wash, rim, white, shade, plate, bank, turf, stands, shine, glass, pale, near, behind, smoke, skins, head } = aloft(look);
  const [back, front] = [bank(103, 12, false), bank(110, 8, true)];
  const unlit = light ? tone(0.26, ink.teal) : tone(0.2, ink.teal);
  const [red, redDark, gleam, stalk] = [pick("#d8404e", "#c24350"), pick("#ad2c40", "#8e2f3e"), pick("#f7b0ae", "#dc9a9a"), pick("#6f9a4c", "#7fa35e")];
  const [basket, basketDark] = [pick("#d3a468", "#a98457"), pick("#a87a45", "#7d6040")];
  const clothes = [
    { coat: wash(ink.gold, 0.8, 0.66), coatDark: wash(ink.gold, 1, 0.5), legs: wash(ink.line, 0.8, 0.4), shoes: wash(ink.line, 1, 0.58) },
    { coat: wash(ink.teal, 0.74, 0.62), coatDark: wash(ink.teal, 1, 0.46), legs: wash(ink.coral, 0.7, 0.54), shoes: wash(ink.line, 1, 0.58) },
  ] as const;
  const faces: readonly [Head, Head] = [
    { skin: skins.brown, hair: "bald", ink: pick("#4a3b40", "#584850") },
    { skin: skins.fair, hair: "perm", ink: pick("#c9c3cc", "#aca7b4"), glasses: wash(ink.line, 0.9, 0.8) },
  ];

  /** A cherry, its middle at x, y, with its stalk. */
  const cherry = (g: Pen, x: number, y: number, leans: number, size = 1) =>
    at(g, x, y, 0, size, () => {
      line(g, stalk, 0.9, `M0 -2.4Q${leans} -5 ${leans * 2.6} -7.4`);
      oval(g, redDark, 0, 0, 3.3);
      oval(g, red, -0.2, -0.2, 2.8);
      oval(g, gleam, -1.1, -1.2, 0.8, 0.7);
    });
  /** The bowl at 0, 0, with so many cherries in it, from none to more than fit. Its inside is seen as well, so that one sees when there is nothing in it. */
  const bowl = (g: Pen, much: number) => {
    plate(g, tone(light ? 0.62 : 0.5, ink.sky), "M-11 -4A11 2.6 0 0 1 11 -4A11 2.6 0 0 1 -11 -4Z", 0.7);
    for (const [i, [x, y, leans]] of ([[-6.4, -5.2, -1], [6.2, -5.4, 1.2], [0.2, -5.4, 0.4], [-3.4, -8.4, -0.8], [3.4, -8.6, 0.9], [0, -11.8, -0.3]] as const).entries()) {
      const isThere = Math.min(1, Math.max(0, much * 6 - i));
      if (isThere > 0.02) cherry(g, x, y, leans, isThere);
    }
    plate(g, wash(ink.sky, 0.96, 0.8), "M-11 -4A11 2.6 0 0 0 11 -4Q10 4.4 4 6H-4Q-10 4.4 -11 -4Z", 0.8);
    line(g, white, 1.6, "M-9.8 .6Q0 3.8 9.8 .6");
  };
  /** Her basket, as full as it can be, its foot at 0, 0. */
  const picked = (g: Pen) => {
    for (const [x, y, leans] of [[-6, -13.4, -1], [6, -13.4, 1], [0, -13.6, 0.5], [-3.2, -16.6, -0.6], [3.4, -16.8, 0.8], [0.2, -19.8, 0.3]] as const) cherry(g, x, y, leans);
    plate(g, basket, "M-10.6 -13H10.6L8.4 0H-8.4Z", 0.8);
    line(g, basketDark, 0.8, "M-9.8 -8.6H9.8M-9 -4.4H9M-5.4 -12.6L-4.4 -.4M0 -12.6V-.4M5.4 -12.6L4.4 -.4");
    plate(g, basket, "M-11.6 -14.4H11.6V-11.6H-11.6Z", 0.7);
  };
  /** An island from its middle: `to` is the side on which the other one goes by, 1 or -1. What it looks like is up to those who live on it. */
  const island = (g: Pen, to: 1 | -1) => {
    const q = seeded(to + 60);
    plate(g, shade, "M-41 1.6Q-34 9 -24 10.4Q-18 17 -7 18Q-2 26 5 17.6Q18 16 24 10Q35 8 41 1.6Z", 0.7);
    line(g, wash(ink.teal, 0.8, 0.8), 0.9, "M-30 6.6H30");
    let roots = "";
    for (let i = 0; i < 7; i++) roots += `M${-26 + i * 8.6} ${8 + 5 * Math.sin((i / 6) * Math.PI)}q${q() * 3 - 1.5} 2.6 0 ${3 + 3 * q()}`;
    line(g, wash(ink.leaf, 0.9, 0.56), 1, roots);
    turf(g, -43, 43, 0.4, to + 8);
    const x = -to * 13;
    if (to > 0) {
      // A house with a pointed roof, and a pear tree against its wall.
      plate(g, wash(ink.coral, 0.5, 0.46), `M${x - 13} -32V-46H${x - 7}V-32Z`, 0.6);
      plate(g, white, `M${x - 17} 0V-29H${x + 17}V0Z`);
      plate(g, wash(ink.coral, 0.8, 0.64), `M${x - 21} -28L${x} -47L${x + 21} -28Z`);
      plate(g, unlit, `M${x - 4.6} 0V-13Q${x - 4.6} -18 ${x} -18Q${x + 4.6} -18 ${x + 4.6} -13V0Z`, 0.6);
      plate(g, unlit, `M${x + 8} -11H${x + 14}V-19H${x + 8}ZM${x - 14} -11H${x - 8}V-19H${x - 14}Z`, 0.6);
      line(g, rim, 0.5, `M${x + 11} -11V-19M${x - 11} -11V-19`);
    } else {
      // And a round one, with its door open, for there somebody has just come out.
      plate(g, wash(ink.teal, 0.5, 0.46), `M${x + 8} -36V-47H${x + 14}V-34Z`, 0.6);
      plate(g, white, `M${x - 18} 0V-22C${x - 18} -46 ${x + 18} -46 ${x + 18} -22V0Z`);
      plate(g, wash(ink.teal, 0.7, 0.58), `M${x - 20} -21C${x - 20} -48 ${x + 20} -48 ${x + 20} -21Q${x + 10} -25.6 ${x} -25.6Q${x - 10} -25.6 ${x - 20} -21Z`);
      plate(g, glass(unlit, `rgb(${ink.lamp})`), `M${x - 5} 0V-13Q${x - 5} -18.4 ${x} -18.4Q${x + 5} -18.4 ${x + 5} -13V0Z`, 0.6);
      plate(g, unlit, `M${x + 9} -9a3.4 3.4 0 1 1 .1 0Z`, 0.6);
    }
  };
  const rails = (g: Pen, to: 1 | -1) => {
    line(g, rim, 1, `M${to * 25} 0V-15.4M${to * 33.4} 0V-15.4M${to * 41} 0V-15.4`);
    line(g, rim, 1.8, `M${to * 23} -15.6H${to * 41.6}`);
    line(g, rim, 0.6, `M${to * 25} -8H${to * 41}`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, y, w] of [[-196, -44, 24], [-146, -24, 17], [-121, -72, 14]] as const) {
            fill(g, pale, `M${x - w} ${y}Q${x - w * 0.5} ${y + w * 0.34} ${x - w * 0.1} ${y + w * 0.6}Q${x + w * 0.5} ${y + w * 0.36} ${x + w} ${y}Z`);
            fill(g, near, `M${x - w * 0.55} ${y}V${y - w * 0.42}L${x - w * 0.2} ${y - w * 0.78}L${x + w * 0.16} ${y - w * 0.42}V${y}Z`);
            // Each lies at anchor, or it would not be there tomorrow.
            let chain = "";
            for (let v = y + w * 0.6; v < 0; v += 3.4) chain += `M${x - w * 0.1} ${v}v1.7`;
            line(g, near, 1.2, chain);
          }
          fill(g, near, "M-205.6 -52V-64H-202V-54Z");
        });
        back(g);
      },
      moves: (g, t) => {
        // The first thing one sees is the bowl full of cherries on its way over: that is the second meeting of a round.
        const s = (t + DRIFTS) % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => smoke(g, -203.8, -64, t, 26), [-330, -120]);

        const apart = 0.5 - 0.5 * Math.cos((t / DRIFTS) * TAU);
        /** From -1 to 1, before and after the nearest meeting: which of the two begins to stretch out an arm, and for how long. */
        const near15 = ((t + DRIFTS / 2) % DRIFTS) - DRIFTS / 2;
        const meets = smooth((near15 + 2.6) / 1.7) * (1 - smooth((near15 - 0.9) / 1.5));
        const isThere = s >= DRIFTS;
        /** The bowl is on the right after the first meeting of a round, and on the left after the second. */
        const holder = isThere ? 0 : 1;
        const u = s % DRIFTS;
        const much = isThere ? 1 - smooth((u - 2.6) / 7.6) : smooth((u - 8.4) / 0.7);
        const meeting: Place = [BETWEEN, LAWN - 27 + 0.6 * often(5)];
        const places = ([1, -1] as const).map((to, i): Place => [BETWEEN - to * (AT_RAIL + 29 + AWAY[i] * apart), LAWN + 1.7 * often(i ? 5 : 4, i * 2 + 0.6)]);
        const [handOf, moods]: [Place[], Mood[]] = [[], []];

        // On the left somebody likes them very much, and has them in his cheeks until long after the bowl has gone back.
        const eats = isThere ? momentOf(u, [2.6], 7.8, 0.4) : 0;
        const cheeks = isThere ? smooth((u - 3.2) / 1.6) : 1 - smooth((u - 5.4) / 1);
        // On the right she looks into it, and turns it over, to be quite sure; and then there is her basket.
        const wonders = isThere ? 0 : momentOf(u, [1.7], 4, 0.4);
        const upsideDown = isThere ? 0 : momentOf(u, [2.5], 1.5, 0.45);
        const dips = isThere ? 0 : momentOf(u, [7.4], 1.6, 0.6);
        for (const [i, to] of ([1, -1] as const).entries()) {
          const [x, y] = places[i];
          at(g, x, y, 0, 1, () => {
            island(g, to);
            if (i) {
              at(g, -15.4, 0, 0, 1, () => picked(g));
              shine(g, 13, -8, 30);
            }
          });
          // Neither of them turns away before the other is quite small.
          const looks = Math.min(1, apart * 1.4);
          const rests: Place = [x + to * (AT_RAIL + (holder === i ? 12 : 8)), y - (holder === i ? 19 : 17.4)];
          const has = holder === i;
          const before: Place = [x + to * (AT_RAIL + 11), y - 23 - 1.4 * upsideDown * Math.abs(Math.sin(u * 9))];
          const own: Place = has && wonders > 0 ? mix(rests, before, wonders) : has ? mix(mix(rests, [x + to * (AT_RAIL + 11.4), y - 20 + 1.2 * Math.sin(u * 5) * eats], eats), [x + to * (AT_RAIL - 16), y - 16.4], dips) : rests;
          handOf.push(mix(own, [meeting[0] - to * 10, meeting[1]], meets));
          const isHers = i === 1;
          const surprised = isHers ? wonders : 0;
          // He looks at the sky, as if there were a bird.
          const innocent = isHers || isThere ? 0 : momentOf(u, [1.6], 4, 0.5);
          moods.push({
            // What is left of his hair stands beside his eyes, and he does not turn them so far that it hides them.
            gaze: mix(mix(mix([to * (isHers ? 0.95 : 0.5), 0.1], [to * (isHers ? 0.9 : 0.45), -0.2], looks), [to * (dips > 0 ? -0.8 : 0.5), 0.9], has ? Math.max(eats * 0.7, dips, surprised * (1 - smooth((u - 4.4) / 0.4))) : 0), [-0.4, -0.7], innocent),
            open: blinks(t + i * 6, 8.4) * (1 + 0.16 * surprised),
            laughs: 0.6 * momentOf(near15, [-1.6], 3, 0.4) * (isHers || cheeks < 0.1 ? 1 - surprised : 0),
            isMerry: !isHers && eats > 0.5 && u % 2.6 > 1.2,
            says: 0.8 * surprised,
            brows: 2 * surprised + 0.8 * innocent,
          });
        }
        const drawn = ([1, -1] as const).map((to, i) => {
          const [x, y] = places[i];
          const leans = 0.16 * meets * to;
          const base: Place = [x + to * AT_RAIL, y];
          const turned = (dx: number, up: number): Place => [base[0] + SIZE * (dx * Math.cos(leans) + up * Math.sin(leans)), base[1] + SIZE * (dx * Math.sin(leans) - up * Math.cos(leans))];
          return { to, i, x, y, base, leans, front: turned(to * 6.6, 27.4), behind: turned(-to * 7, 27) };
        });
        const arm = (i: number, from: Place, [joint, hand]: readonly [joint: Place, hand: Place]) => {
          line(g, clothes[i].coatDark, 6.2, `M${from}L${joint}L${mix(hand, joint, 0.24)}`);
          line(g, clothes[i].coat, 5.2, `M${from}L${joint}L${mix(hand, joint, 0.24)}`);
          oval(g, faces[i].skin.skin, ...hand, 2.7);
        };
        for (const { to, i, x, y, base, leans, behind: shoulder } of drawn) {
          at(g, ...base, leans, SIZE, () => {
            stands(g, clothes[i], i ? -7 : -13);
            at(g, 0, -32.4, 0.4 * leans, 1, () => {
              head(g, faces[i], moods[i]);
              if (i || cheeks < 0.02) return;
              // Three in each of them, at least, and a stalk still looks out between his lips.
              const [gx, gy] = [3 * (moods[0].gaze?.[0] ?? 0), 1.7 * (moods[0].gaze?.[1] ?? 0)];
              const chews = 0.3 * Math.sin(u * 7) * eats;
              const { skin, shade: fold, blush } = faces[0].skin;
              for (const side of [-1, 1]) {
                const [cx, cy] = [side * (5.2 + 1.3 * cheeks) + 0.4 * gx, gy - 4.6 + 1.6 * cheeks + chews * side * cheeks];
                oval(g, skin, cx, cy, 2.6 + 1.3 * cheeks, 2.2 + 1.3 * cheeks);
                oval(g, blush, cx + side * 0.8 * cheeks, cy - 0.3 * cheeks, 2 + 0.3 * cheeks, 1.4 + 0.3 * cheeks);
                line(g, fold, 0.6 * cheeks, `M${cx - side * 2.9} ${cy - 2}q${-side * 1.3} 2.1 ${side * 0.4} 4.2`);
              }
              line(g, stalk, 0.85 * Math.min(1, 2 * cheeks), `M${gx + 0.6} ${gy - 2.7}q${2.4 * cheeks} ${0.2 * cheeks} ${(3.4 + 2 * chews) * cheeks} ${4.2 * cheeks}l${0.5 * cheeks} ${0.1 * cheeks}`);
            });
          });
          at(g, x, y, 0, 1, () => rails(g, to));
          arm(i, shoulder, reaches(shoulder, [x + to * (AT_RAIL - 7.6), y - 17.2], UPPER, to));
        }
        const hands = drawn.map(({ i, to, front: shoulder }) => ({ i, to, shoulder }));
        const held = reaches(hands[holder].shoulder, handOf[holder], UPPER, 1)[1];
        // It stands on the hand of whoever has it, and only while it is handed over do both of them hold it by its rim.
        const bowlAt: Place = [held[0] + hands[holder].to * (7 + 3 * meets + wonders), held[1] - 4 + 3 * meets + 6 * wonders];
        const dipped = dips > 0.5 && bowlAt[1] > places[1][1] - 18;
        at(g, ...bowlAt, 0.5 * dips + Math.PI * upsideDown, 1, () => bowl(g, dipped ? 0 : much));
        // One stalk is all that comes out of it.
        const falls = isThere ? 0 : (u - 3) / 1.1;
        if (falls > 0 && falls < 1) at(g, bowlAt[0] - 3, bowlAt[1] + 5 + 24 * falls ** 1.6, 4 * falls, 1, () => line(g, stalk, 1.1, "M-2 -3Q1 -1 1.4 3"));
        for (const { i, to, shoulder } of hands) {
          const [joint, hand] = reaches(shoulder, handOf[i], UPPER, to);
          // An elbow is at the hip under a bowl, and points away from the coat when the hand only lies on the rail.
          arm(i, shoulder, [i === holder ? joint : elbow(shoulder, hand, UPPER, mix([to, 0], [0, 1], meets)), hand]);
        }
        front(g, 5 * often(1));
      },
    },
  };
};
