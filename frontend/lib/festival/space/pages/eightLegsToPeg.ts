import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { outThere } from "./outThere";

/** The two poles, and how high the line is over the dust at `x`: it runs under her chin. */
const [LEFT_POLE, RIGHT_POLE] = [-70, 148];
const lineAt = (x: number) => -50 - 5 * ((x - 39) / 109) ** 2;
/** The pair with eight legs: its middle, half its width, and how far from the middle its two last pegs are. */
const [PAIR, HALF, PEG] = [84, 32, 28.5];
/** Ten seconds from peg to peg. One is on; the one at the other end comes off; there it goes, a foot has it and tosses it up, a hand has it, and that is on too. */
const [HALF_ROUND, OFF, DOWN, SETS_OUT, ARRIVES, FOOT, TOSSES, HAND, ON] = [10, 2, 5.4, 3.4, 6.4, 6.9, 7.5, 8.3, 9.2];
/** How far from her middle a hand lies on the line, and half an arm. */
const [HOLDS, UPPER] = [19, 14.4];
/** It turns over in its flight, and lies flat in the dust. */
const TUMBLES = -2.5 * Math.PI;

/** Topics: washing day on the moon. A peg for each leg, and there is always one too few on the line. */
export const eightLegsToPeg: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, plate, dust, stars, dayStars, dayPlanet, pale, near, behind, brightEdge, shine, glass, TAU, ...ink } = outThere(look);
  const [skin, skinDark, blush] = [pick("#ee9f92", "#d08a84"), pick("#d9806f", "#ad6b68"), pick("rgba(196,60,70,.34)", "rgba(200,70,80,.34)")];
  const dark = pick("#3a2c30", "#211a20");
  const wood = wash(ink.amber, 0.9, 0.9);

  const peg = (g: Pen, [x, y]: Place, turn = 0) => at(g, x, y, turn, 1, () => {
    line(g, pick("#a8701f", "#7a5a2c"), 3, "M0 -3.6V3.4");
    line(g, wood, 2, "M0 -3.6V3.4");
  });
  /** A hand with an edge, or one would not see it before her chest. */
  const palm = (g: Pen, hand: Place) => {
    oval(g, skinDark, ...hand, 3.9, 3.5);
    oval(g, skin, ...hand, 3.4, 3);
  };
  /** Long underpants from the line down, `from` one end `to` the other. `top` is how high their edge is at an x, and each leg swings by itself. */
  const pants = (g: Pen, [from, to]: Place, legs: number, long: number, colour: string, shade: string, swings: (i: number) => number, top = lineAt) => {
    const wide = (to - from) / legs;
    for (let i = 0; i < legs; i++) {
      const x = from + (i + 0.5) * wide;
      at(g, x, top(x) + 7, swings(i), 1, () => {
        const [half, hem] = [wide / 2 + 0.3, wide * 0.36];
        fill(g, i % 2 ? shade : colour, `M${-half} -3L${-hem} ${long - 10}H${hem}L${half} -3Z`);
        plate(g, shell, `M${-hem - 0.3} ${long - 11}H${hem + 0.3}V${long - 7}H${-hem - 0.3}Z`, 0.6);
      });
    }
    const edge = Array.from({ length: 13 }, (_, i) => from + ((to - from) * i) / 12);
    fill(g, colour, `M${edge.map((x) => `${x} ${top(x)}`).join("L")}L${[...edge].reverse().map((x) => `${x} ${top(x) + 8}`).join("L")}Z`);
    line(g, shade, 1.2, `M${edge.map((x) => `${x} ${top(x) + 2.6}`).join("L")}`);
  };
  /** What the line carries besides, and who wears it is not here. */
  const others = (g: Pen, swings: (i: number) => number) => {
    pants(g, [-62.4, -43.6], 2, 33, wash(ink.blue, 0.8, 0.72), wash(ink.blue, 0.96, 0.58), (i) => swings(i));
    pants(g, [-34, -8], 3, 31, wash(ink.leaf, 0.8, 0.72), wash(ink.leaf, 0.98, 0.58), (i) => swings(i + 3));
    // The third pair has a sleeve for a tail.
    const sways = 60 * swings(8);
    line(g, wash(ink.teal, 1, 0.58), 4.4, `M12 ${lineAt(12) + 9}C${12 + sways * 0.3} -31 ${17 + sways} -27 ${16 + sways} -16Q${15.6 + sways} -11 ${20 + sways} -11`);
    pants(g, [2.6, 21.4], 2, 32, wash(ink.teal, 0.78, 0.76), wash(ink.teal, 0.96, 0.62), (i) => swings(i + 6));
    for (const x of [-61, -45, -32.6, -21, -9.4, 4, 20]) peg(g, [x, lineAt(x)]);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        if (!light) stars(g, [-250, -96], [224, -12], 56, 23);
        dayPlanet(g, 194, -72, 10);
        dayStars(g, [[-176, -64, 2.4], [-148, -86, 3], [-92, -72, 2], [-40, -84, 2.8], [14, -76, 2], [164, -88, 2.4], [212, -44, 2.6]]);
        behind(g, () => {
          for (const [x, R] of [[-196, 20], [-160, 27], [-88, 15]] as const) {
            fill(g, pale, `M${x - R} 0A${R} ${R} 0 0 1 ${x + R} 0Z`);
            line(g, near, 1, `M${x - R} -.6H${x + R}M${x - R * 0.86} ${-R * 0.5}Q${x} ${-R * 0.62} ${x + R * 0.86} ${-R * 0.5}M${x} ${-R}Q${x - R * 0.7} ${-R * 0.7} ${x - R * 0.6} 0M${x} ${-R}Q${x + R * 0.7} ${-R * 0.7} ${x + R * 0.6} 0`);
            brightEdge(g, x, 0, R, -1.3, -0.24);
          }
          // The mast, with a landing at its top.
          line(g, near, 1, "M-126 0L-122.6 -84H-117.4L-114 0M-125.6 -10L-115 -24M-114.4 -10L-125 -24M-125 -24L-115.6 -40M-115 -24L-124.4 -40M-124.4 -40L-116.2 -56M-115.6 -40L-123.8 -56M-123.8 -56L-117 -72M-116.2 -56L-123 -72");
          fill(g, near, "M-129 -84H-111L-114 -80H-126Z");
        });
        dust(g, [[-104, 6], [4, 7], [186, 8], [-30, 4]]);
        shine(g, RIGHT_POLE + 13, -13, 66);
        for (const x of [LEFT_POLE, RIGHT_POLE]) {
          line(g, rim, 3.6, `M${x} -1.6V${lineAt(x) - 5}`);
          line(g, steel, 2.2, `M${x} -1.6V${lineAt(x) - 5}`);
          plate(g, steelDark, `M${x - 6} -.6L${x - 3} -4.6H${x + 3}L${x + 6} -.6Z`, 0.6);
        }
        // The lamp at its foot.
        plate(g, steelDark, `M${RIGHT_POLE + 8} -.6V-3.4H${RIGHT_POLE + 18}V-.6Z`, 0.6);
        plate(g, glass(tone(0.2, ink.hull), "#ffe3ad"), `M${RIGHT_POLE + 9} -3.4V-11Q${RIGHT_POLE + 9} -15 ${RIGHT_POLE + 13} -15Q${RIGHT_POLE + 17} -15 ${RIGHT_POLE + 17} -11V-3.4Z`, 0.6);
        line(g, steelDark, 1.2, `M${RIGHT_POLE + 10} -14Q${RIGHT_POLE + 13} -21 ${RIGHT_POLE + 16} -14`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          const up = smooth((t - 1) / 27) * (1 - smooth((t - 31) / 27));
          fill(g, near, `M-123.4 ${-3 - 68 * up}h6.8v-8h-6.8Z`);
          line(g, pale, 1, `M-122 ${-7.6 - 68 * up}h4`);
        });

        // The second half of a round is the first one in the mirror.
        const s = t % (2 * HALF_ROUND);
        const [k, side] = [s % HALF_ROUND, s < HALF_ROUND ? 1 : -1];
        const walked = smooth((k - SETS_OUT) / (ARRIVES - SETS_OUT));
        const speed = 4 * walked * (1 - walked);
        const x = PAIR + side * 33 * (1 - 2 * walked);
        const goes = walked * 5 * TAU * 0.5;
        const hangs = smooth((k - OFF) / 0.5) * (1 - smooth((k - HAND - 0.3) / (ON - HAND - 0.2)));
        /** It hangs by all the other pegs, and only its last corner comes down. */
        const edge = (px: number) => lineAt(px) + 15 * hangs * Math.max(0, 1 - (HALF + side * (px - PAIR)) / 13) ** 1.4;
        const pegAt = (which: number): Place => [PAIR + which * PEG, lineAt(PAIR + which * PEG)];

        const gone = pegAt(-side);
        // Where the peg is that came off: it flies clear of her towel, it lies there, the foot has it and then the hand.
        const flies = Math.min(1, Math.max(0, (k - OFF) / (DOWN - OFF)));
        const lies: Place = [gone[0] - side * 28, -2.6];
        const thrown: Place = [gone[0] + (lies[0] - gone[0]) * flies, gone[1] + (lies[1] - gone[1]) * flies - 100 * flies * (1 - flies)];
        // It is tossed up from down there, slowly, as things go here, and the hand waits for it far above the foot.
        const caught: Place = [lies[0] - side, -43];
        const rises = Math.min(1, Math.max(0, (k - TOSSES) / (HAND - TOSSES)));
        const shocked = momentOf(t % HALF_ROUND, [OFF + 0.4], 1.5, 0.3);
        const pleased = 1 - smooth((k - 1.4) / 0.5) + smooth((k - ON + 0.1) / 0.4);
        const looksAt: Place = mix(mix([side * 0.8, 0.5], [-side, 0.1], smooth((k - OFF - 0.3) / 0.4)), mix([-side * 0.7, 1], [-side * 0.8, 0.5], smooth((k - HAND - 0.2) / 0.5)), smooth((k - ARRIVES) / 0.5));

        // The hand that has just put on a peg goes to her hip and stays there until it has to hold the line at the other end. On the way the other one is lifted over the pegs.
        const holds = (which: number): Place => [x + which * HOLDS, lineAt(x + which * HOLDS) - 0.6 - 5 * speed];
        const atHip = (which: number): Place => [x + which * 15.6, -31];
        const hands = [-1, 1].map((which) => {
          if (which === side) {
            // It comes up behind the washing, and over the line down on it.
            const [takes, lays] = [smooth((k - FOOT) / 0.8), smooth((k - FOOT - 0.8) / 0.3)];
            const [hx, hy] = mix(atHip(which), holds(which), takes);
            return { hand: [hx, hy - 5 * takes * (1 - lays)] as Place, bends: mix([which, 0], [which * 0.4, 1], takes), isBefore: takes === 1 };
          }
          const [gets, pegs, done] = [smooth((k - FOOT - 0.3) / 1), smooth((k - HAND) / (ON - HAND)), smooth((k - ON - 0.1) / 0.6)];
          return { hand: mix(mix(mix(holds(which), caught, gets), gone, pegs), atHip(which), done), bends: mix([which * 0.4, 1], [which, 0], done), isBefore: true };
        });

        // On all eight legs, one after the other. The last one on either side is one of those in front.
        const isBehind = (i: number) => (i < 4 ? i : 7 - i) % 2 > 0;
        const legs = Array.from({ length: 8 }, (_, i) => i).sort((a, b) => Number(isBehind(b)) - Number(isBehind(a)));
        const lifts = side > 0 ? 0 : 7;
        let foot: Place = lies;
        for (const i of legs) {
          const from = -15.4 + i * 4.4;
          const phase = goes * 2 + i * 1.9;
          let to: Place = [x + from * 1.1 + 3 * Math.sin(phase) * speed, -1.6 - 3 * Math.max(0, Math.cos(phase)) * speed];
          let half = 8;
          if (i === lifts) {
            // One of the eight has it before the hands have.
            const [bends, sinks] = [smooth((k - ARRIVES + 0.2) / 0.6), smooth((k - TOSSES - 0.3) / 0.9)];
            foot = [lies[0], lies[1] - 7 * smooth((k - TOSSES + 0.35) / 0.35)];
            to = mix(to, foot, bends * (1 - sinks));
            half += 2 * bends * (1 - sinks);
          }
          const hip: Place = [x + from * 0.92, -17];
          const bent = elbow(hip, to, half, [Math.sign(from), -0.2]);
          const colour = isBehind(i) ? skinDark : skin;
          line(g, colour, 4.4, `M${hip}Q${bent} ${to}`);
          oval(g, colour, to[0] + 0.7 * Math.sign(from), to[1] - 0.2, 3.2, 2);
        }
        at(g, x, 0, 0, 1, () => {
          fill(g, skin, "M-14 -44C-14 -52 -9 -56 0 -56C9 -56 14 -52 14 -44L17 -16H-17Z");
          // Only a towel.
          plate(g, shell, "M-15.4 -41Q0 -36.6 15.4 -41L18.4 -13.6Q0 -10 -18.4 -13.6Z", 0.8);
          line(g, wash(ink.teal, 0.7, 0.7), 1.8, "M-18 -17.4Q0 -13.8 18 -17.4M-17.6 -21Q0 -17.4 17.6 -21");
          line(g, shellDark, 1, "M5 -38.4Q8 -28 6.6 -12.4");
          at(g, 0, -57 + 0.6 * often(15), 0.05 * often(6) - 0.08 * side * shocked, 1, () => {
            oval(g, skin, 0, -11, 14.4, 12.8);
            const [gx, gy] = [3.4 * looksAt[0], 1.8 * looksAt[1]];
            for (const dx of [-1, 1]) oval(g, blush, dx * 9 + gx, -6.4 + gy, 2.6, 1.8);
            for (const [dx, dy, r] of [[-10.6, -13, 1.2], [11, -11, 1.4], [-12, -8.6, 0.9]] as const) oval(g, skinDark, dx, dy, r);
            const opened = Math.min(blinks(t, 5.3), 1 - 0.92 * Math.max(0, pleased - 0.1));
            if (opened > 0.2) for (const dx of [-1, 1]) oval(g, pick("#fffaf4", "#ece6e2"), dx * 5.8 + gx, -11.6 + gy, 3.8, 4.1 * smooth((opened - 0.12) / 0.6));
            eyes(g, [-1, 1].map((dx) => [dx * 5.8 + 1.7 * gx, -11.4 + 1.5 * gy] as const), 2, opened, dark);
            if (shocked > 0.1) oval(g, dark, gx, -4 + gy, 1.6, 0.6 + 1.7 * shocked);
            else line(g, dark, 1.1, `M${gx - 3.4} ${-4.6 + gy}q3.4 ${2.4 + pleased} 6.8 0`);
            // And another one round its head.
            plate(g, shell, "M-14.6 -15C-16 -28 -6 -34 3 -33C12 -32 16 -25 14.4 -15C8 -19.4 -8 -19.4 -14.6 -15Z", 0.8);
            line(g, wash(ink.teal, 0.7, 0.7), 1.6, "M-13.8 -21Q-2 -27 8 -32M-9 -17.6Q4 -21 14.4 -25");
            plate(g, shell, "M-1 -20.6C-5 -24 0 -28 4 -25C7 -22.4 4 -18.4 -1 -20.6Z", 0.7);
          });
          for (const which of [-1, 1]) {
            const { hand: [hx, hy], bends } = hands[which < 0 ? 0 : 1];
            const hand: Place = [hx - x, hy];
            const shoulder: Place = [which * 13, -48];
            const bent = elbow(shoulder, hand, UPPER, bends);
            if (which < 0) line(g, skinDark, 6.4, `M${shoulder}L${bent}L${hand}`);
            line(g, which > 0 ? skinDark : skin, 5.4, `M${shoulder}L${bent}L${hand}`);
            palm(g, hand);
          }
        });

        const sway = (i: number) => 0.07 * often(15, i * 0.7) + 0.05 * often(9, i * 1.3);
        const swings = 0.5 + 1.7 * smooth((k - OFF) / 0.6) * (1 - smooth((k - OFF - 1) / 7));
        line(g, light ? tone(0.8, ink.line) : tone(0.66, ink.line), 1.1, `M${LEFT_POLE} ${lineAt(LEFT_POLE)}Q39 ${lineAt(39) * 2 - lineAt(LEFT_POLE)} ${RIGHT_POLE} ${lineAt(RIGHT_POLE)}`);
        others(g, sway);
        pants(g, [PAIR - HALF, PAIR + HALF], 8, 31, wash(ink.violet, 0.72, 0.74), wash(ink.violet, 0.9, 0.58), (i) => swings * sway(i) - side * 0.3 * hangs * Math.max(0, 1 - (side > 0 ? i : 7 - i) / 2), edge);
        for (let i = 1; i < 7; i++) peg(g, [PAIR - PEG + (i / 7) * 2 * PEG, lineAt(PAIR - PEG + (i / 7) * 2 * PEG)]);
        peg(g, pegAt(side));
        const held = k < TOSSES ? foot : k < HAND ? mix(foot, caught, 1 - (1 - rises) ** 2) : hands[side > 0 ? 0 : 1].hand;
        if (k < OFF || k > ON) peg(g, gone);
        else if (k < FOOT) peg(g, thrown, side * TUMBLES * flies);
        else peg(g, held, side * TUMBLES * (1 - smooth(rises)));
        for (const { hand, isBefore } of hands) if (isBefore) palm(g, hand);
      },
    },
  };
};
