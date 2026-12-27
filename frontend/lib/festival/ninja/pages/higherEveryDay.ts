import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { outOfSight } from "./outOfSight";

/** One bamboo for each day: where it stands, and how high it is by now, up to the ankle, the knee, the thigh and the belt. */
const DAYS = [{ x: 52, high: 7 }, { x: 82, high: 15 }, { x: 114, high: 23 }, { x: 148, high: 31 }] as const;
/** And one that nobody has looked after. */
const [LAST, TOP] = [189, 136];
/** Twice a minute she goes along the whole row. A page opens when she has just cleared the last one she can do, and is not right above it: nobody shall be afraid for her. */
const ROUND = 30;
/** When she is over each of them, how long she is in the air then, and the places between them where she comes down. */
const JUMPS = [{ over: 23.6, long: 0.8 }, { over: 25.4, long: 1 }, { over: 27.4, long: 1.2 }, { over: 29.72, long: 1.4 }] as const;
const LANDS = [38, 67, 98, 131, 171] as const;
/** Before the last one she looks up for a while. She jumps all the same, holds on to it as high as she has got, and comes down it slowly. */
const [LOOKS_UP, HANGS] = [[1, 4], { jumps: 4.5, holds: 4.95, slides: 5.8, isDown: 9.2, letsGo: 9.9, high: 36, x: LAST - 10 }] as const;
/** Then she goes round it, as if that had been the plan, and behind the row all the way back. */
const [LEAVES, TURNS, IS_BACK] = [11, 12.2, 21.2] as const;
const WALKS = waypoints([[LEAVES, HANGS.x, 0], [TURNS, 206, 0], [20.6, 24, 0], [IS_BACK, 24, 0], [22, LANDS[0], 0]]);
/** Where her feet are in one of the jumps, `u` of the way: she has a lot of air under her. */
const leap = (i: number, u: number): Place => [LANDS[i] + (LANDS[i + 1] - LANDS[i]) * u, -(DAYS[i].high + 13 - 1.6 * i) * 4 * u * (1 - u)];
/** How far her legs are thrown apart in each of them. */
const wide = (i: number) => 0.55 + 0.15 * i;

/** One series: the old exercise. Plant bamboo, and jump over it every day. It grows a little, and so does the jump. */
export const higherEveryDay: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, cloths, red, earth, shade, pale, near, behind, mist, skins, head, dark, TAU } = kit;
  const hair: Head = { skin: skins.warm, hair: "tail", ink: pick("#4a3440", "#6b5468") };
  const [coat, coatDark] = [cloths.plum.cloth, cloths.plum.shade];
  const [trousers, trousersDark] = [cloths.indigo.cloth, cloths.indigo.shade];
  const [cane, caneDark] = [pick("#a9c267", "#8fae70"), pick("#6f9040", "#5b7a4a")];

  const leaf = (g: Pen, x: number, y: number, turn: number, long: number) => at(g, x, y, turn, 1, () => fill(g, cane, `M0 0Q${long * 0.4} -${long * 0.2} ${long} 0Q${long * 0.4} ${long * 0.16} 0 0Z`));
  /** A bamboo `high` tall, that `sways` a little. */
  const bamboo = (g: Pen, x: number, high: number, wide: number, sways: number) => {
    const tip = x + sways;
    const path = `M${x} -.6Q${x} ${-high * 0.6} ${tip} ${-high}`;
    line(g, caneDark, wide + 1.4, path);
    line(g, cane, wide, path);
    for (let y = 9; y < high - 3; y += 11 + wide) line(g, caneDark, 1, `M${x - wide / 2 + (sways * (y / high) ** 2)} ${-y}h${wide}`);
    if (high < 60) {
      const place = (u: number): Place => [x + sways * u * u, -high * u];
      // A shoot at the top, and small twigs at the joints: more of them on what is older.
      leaf(g, ...place(0.98), -1.75 + sways * 0.05, 8 + high * 0.04);
      leaf(g, ...place(0.98), -1.1 + sways * 0.05, 7 + high * 0.03);
      for (const [i, u] of [0.86, 0.6, 0.36].entries()) {
        if (high * u < 12 && i) continue;
        const side = i % 2 ? 1 : -1;
        const [jx, jy] = place(u);
        line(g, caneDark, 0.9, `M${jx} ${jy}l${side * 4} -3.4`);
        for (const [turn, long] of [[-0.5, 9], [0.12, 10], [0.7, 8]] as const) leaf(g, jx + side * 4, jy - 3.4, side > 0 ? turn : Math.PI - turn, long * (0.7 + high * 0.01));
      }
    } else for (const [y, side] of [[84, 1], [96, -1], [106, 1], [122, -1]] as const) {
      line(g, caneDark, 1, `M${x + sways * (y / high) ** 2} ${-y}l${side * 7} -5`);
      for (const [turn, long] of [[0.2, 14], [0.9, 12], [-0.4, 11]] as const) leaf(g, x + sways * (y / high) ** 2 + side * 7, -y - 5, side > 0 ? turn : Math.PI - turn, long);
    }
  };

  /** Her, 60 high, her feet at 0, 0, on her way to the right. `leaps` is how far her legs are thrown apart, `clings` how far her arms and legs are round the stem before her, `back` how far her hands are behind her, `up` how far her head is back, `down` how much she looks where she is going to land, and `bends` how deep she is before a jump and after it. The stem comes between her far side and the near one. */
  const she = (g: Pen, part: "far" | "near", { steps, walks, leaps, clings, back, up, down, bends, open, laughs }: Record<"steps" | "walks" | "leaps" | "clings" | "back" | "up" | "down" | "bends" | "open" | "laughs", number>) => {
    const swing = Math.sin(steps) * walks;
    const hip = mix([-3 * bends, -24 + 7 * bends - 2 * leaps], [-3, -15], clings);
    const leg = (side: number) => {
      const stands: Place = [side * 3.2 * (1 - walks) + side * swing * 10, -Math.max(0, side * Math.cos(steps)) * 5 * walks];
      const foot = mix(mix(stands, side < 0 ? [-17, -17] : [15, -11], leaps), side < 0 ? [9, -4] : [12, 0], clings);
      const knee = elbow([side * 2 + hip[0], hip[1]], [foot[0], foot[1] - 3], 12.2, mix(mix([1, 0], side < 0 ? [0.5, 1] : [1, -1], leaps), [1, -0.6], clings));
      const ink = side < 0 ? trousersDark : trousers;
      line(g, ink, 8.6, `M${side * 2 + hip[0]} ${hip[1]}L${knee}`);
      line(g, ink, 6.6, `M${knee}L${foot[0]} ${foot[1] - 4}`);
      at(g, ...foot, leaps * (side < 0 ? 0.9 : -0.3) - 0.3 * clings, 1, () => fill(g, dark, "M-3.2 0V-3.6Q0 -6 3 -3.8Q7.6 -3.2 7.4 0Z"));
    };
    leg(part === "far" ? -1 : 1);
    at(g, hip[0], hip[1] + 1, 0.16 * leaps + 0.4 * bends - 0.1 * up + 0.04 * walks + 0.1 * clings, 1, () => {
      /** Up in the air her arms are thrown forwards and back. Afterwards they are where nobody can see that anything went wrong. */
      const sleeve = (side: number) => {
        const swings: Place = [side * 9 - side * swing * 6, -5];
        const thrown: Place = side > 0 ? [18, -27] : [-19, -24];
        const [from, hand]: readonly Place[] = [[side * 5, -19], mix(mix(mix(swings, thrown, leaps), [-10.4, -4 + side], back), side > 0 ? [13.6, -20] : [14, -27], clings)];
        const bent = elbow(from, hand, 11.1, mix(mix([-0.7, 0.7], [-1, 0.3], back), [0.2, 1], clings));
        const path = `M${from}L${bent}L${mix(hand, bent, 0.2)}`;
        line(g, coatDark, 6.4, path);
        line(g, side > 0 ? coat : coatDark, 5, path);
        oval(g, hair.skin.skin, ...hand, 2.7);
      };
      if (part === "far") return sleeve(-1);
      fill(g, coat, "M-6 -23C-9.4 -18 -9 -8 -8.6 4H8.8C9 -8 9.4 -18 6 -23Z");
      line(g, red, 3.4, "M-8.4 -4H8.6");
      line(g, coatDark, 1.2, "M-4 -23L4 -8M4 -23L0 -15");
      sleeve(1);
      at(g, 0.6 - 1.4 * clings, -22, -0.42 * up, 1.06, () => {
        head(g, hair, { gaze: mix([0.9 - 0.3 * up, -1 * up + 0.2 * bends], [0.3, 1], down), open, brows: 1.6 * Math.max(up, clings), laughs });
        line(g, red, 2.8, "M-9 -13.4Q0 -15.6 9 -13.4");
        fill(g, red, "M-8 -14.6Q-15 -18 -20 -13L-18 -10.6Q-13 -14 -8 -12Z");
      });
    });
  };
  /** A cedar, `high` tall. */
  const cedar = (g: Pen, colour: string, x: number, y: number, high: number) =>
    fill(g, colour, `M${x} ${y - high}L${x + high * 0.13} ${y - high * 0.66}H${x + high * 0.08}L${x + high * 0.2} ${y - high * 0.34}H${x + high * 0.13}L${x + high * 0.26} ${y}H${x - high * 0.26}L${x - high * 0.13} ${y - high * 0.34}H${x - high * 0.2}L${x - high * 0.08} ${y - high * 0.66}H${x - high * 0.13}Z`);

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          const slope = (x: number) => -50 + 0.16 * (x + 60) + 5 * Math.sin(x / 34);
          fill(g, pale, `M-330 0V${slope(-330)}${Array.from({ length: 58 }, (_, i) => `L${-330 + i * 10} ${slope(-330 + i * 10)}`).join("")}V0Z`);
          for (const [x, high] of [[-262, 34], [-240, 42], [-206, 36], [-172, 44], [-150, 34], [-118, 42], [-92, 36], [-60, 40], [-30, 34], [6, 38], [36, 32], [92, 34], [122, 30], [170, 32]] as const) cedar(g, pale, x, slope(x) + 5, high);
          // The path that everybody has come up at some time, to learn it.
          line(g, near, 3, "M-150 0C-120 -16 -60 -10 -40 -20S-90 -34 -60 -40S30 -30 64 -24");
          for (const [x, high] of [[-226, 46], [-138, 50], [-76, 44], [-6, 46], [64, 40]] as const) cedar(g, near, x, slope(x) + 22, high);
          mist(g, -20, -8, 200, 9, 0.7);
        });
        earth(g);
        for (const { x, high } of DAYS) shade(g, x, -0.8, 6 + high * 0.1);
        shade(g, LAST, -0.8, 14);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // It comes down between the trees, and there is always more of it.
          for (const i of [0, 1, 2]) {
            const u = (t / 60 + i / 3) % 1;
            mist(g, -190 + i * 110 + 40 * u, -58 + 44 * u, 70, 8, 0.85 * Math.sin(Math.PI * u));
          }
        });
        const s = t % ROUND;
        /** The jump she is in, and how far she is in it, from 0 to 1. The last one goes over the end of a round. */
        const jumps = JUMPS.map(({ over, long }, i) => ({ i, u: ((s < 1 && i === 3 ? s + ROUND : s) - over) / long + 0.5 }));
        const inAir = jumps.find(({ u }) => u >= 0 && u <= 1);
        const done = s < 20 ? 4 : jumps.filter(({ u }) => u > 1).length;
        const isOnFoot = s > LEAVES && s < JUMPS[0].over - 0.4;
        /** How far she is up the last one: quickly up, and then her weight takes her down again. */
        const reaches = Math.max(0, Math.min(1, (s - HANGS.jumps) / (HANGS.holds - HANGS.jumps)));
        const hangs = s < HANGS.slides ? 1 - (1 - reaches) ** 2 : 1 - smooth((s - HANGS.slides) / (HANGS.isDown - HANGS.slides));
        const clings = smooth((reaches - 0.3) / 0.7) * (1 - smooth((s - HANGS.isDown) / (HANGS.letsGo - HANGS.isDown)));
        const isAtLast = s > HANGS.jumps && s <= LEAVES;
        const [x, y]: Place = inAir ? leap(inAir.i, inAir.u) : isAtLast ? [LANDS[4] + (HANGS.x - LANDS[4]) * reaches, -HANGS.high * hangs] : isOnFoot ? WALKS(s) : [LANDS[done], 0];
        const leaps = inAir ? smooth(3.4 * inAir.u) * smooth(3.4 * (1 - inAir.u)) * wide(inAir.i) : 0;
        // She goes down into her knees before each jump, and after it.
        const bends = Math.max(s < HANGS.jumps ? 1 - smooth((HANGS.jumps - s) / 0.32) : 1 - smooth(reaches * 2), ...jumps.map(({ u }, i) => {
          const [before, after] = [-u * JUMPS[i].long, (u - 1) * JUMPS[i].long];
          return before >= 0 ? 1 - smooth(before / 0.32) : after >= 0 ? 0.8 * (1 - smooth(after / 0.34)) : 0;
        }));
        const speed = isOnFoot ? Math.min(1, Math.abs(WALKS(s + 0.1)[0] - WALKS(s - 0.1)[0]) / 2) : 0;
        const up = smooth((s - LOOKS_UP[0]) / 0.7) * (1 - smooth((s - LOOKS_UP[1]) / 0.5));
        const back = smooth((s - HANGS.letsGo - 0.3) / 0.6) * (1 - smooth((s - IS_BACK + 0.5) / 0.5));
        const isBehind = s > TURNS && s < IS_BACK;
        const turned = 1 - 2 * smooth((s - TURNS + 0.2) / 0.4) * (1 - smooth((s - IS_BACK + 0.2) / 0.4));
        const down = smooth((s - HANGS.slides + 0.5) / 0.4) * (1 - smooth((s - HANGS.isDown) / 0.6));
        const eyes = blinks(t, 9.6) * (1 - 0.9 * back * smooth((s - 14) / 0.5) * (1 - smooth((s - 19) / 0.5)));
        const her = (part: "far" | "near") => at(g, x, -0.8 + y, 0, 0.92, () => {
          g.scale(turned || 0.01, 1);
          she(g, part, { steps: x * 0.2, walks: speed, leaps, clings, back, up, down, bends, open: eyes, laughs: inAir ? 0.7 : 0 });
        });
        shade(g, x, -0.8, 13, 1 + y / 80);
        // The way she has come through the air, for a moment.
        for (const { i, u } of jumps) if (u > 0.1 && u < 1.6) {
          const [from, to] = [0.06, Math.min(0.94, u - 0.1)];
          g.save();
          g.globalAlpha = smooth((u - 0.1) / 0.3) * (1 - smooth((u - 1) / 0.6));
          g.setLineDash([0.1, 4.6]);
          line(g, tone(light ? 0.5 : 0.6, ink.line), 1.7, `M${Array.from({ length: 21 }, (_, k) => leap(i, from + (to - from) * (k / 20))).map(([px, py]) => `${px} ${py - 9}`).join("L")}`);
          g.restore();
        }
        const sways = (i: number) => 1.1 * often(9 + i, i * 1.7) + (inAir?.i === i ? 1.6 * Math.sin(inAir.u * 9) : 0);
        if (isBehind) for (const part of ["far", "near"] as const) her(part);
        for (const [i, { x: place, high }] of DAYS.entries()) bamboo(g, place, high, 2.6 + 0.35 * i, sways(i));
        if (!isBehind) her("far");
        bamboo(g, LAST, TOP, 5, 1.6 * often(6) - 5 * clings * hangs + 3 * Math.exp(-1.6 * Math.max(0, s - HANGS.holds)) * Math.sin(s * 11) * (s > HANGS.holds ? 1 : 0));
        if (!isBehind) her("near");
      },
    },
  };
};
