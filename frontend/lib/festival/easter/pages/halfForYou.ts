import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { skins } from "../../skins";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { waypoints } from "../../waypoints";
import { faces } from "./faces";
import { quietMeadow } from "./quietMeadow";

const [YOUNG, OLD, BUN, LAMP] = [12, 86, 47, 142];
/** Seconds of every twenty: the bun is in two, each looks at the other's half, they swap and eat, and with empty hands they take the next one out of the bag. */
const [SWAP, EAT, NEXT] = [4.6, 7.4, 15] as const;
const HIGH = -40;
/** How large the bun is as it is drawn, and how far to the left of its middle it breaks. The cross is just there. In their hands it is smaller by `SMALL`. */
const [ROUND, TEAR, SMALL] = [16, 4.5, 0.74];
/** The shoulder on the side of the other one, and how long either half of that arm is. */
const [YOUNG_ARM, OLD_ARM] = [{ from: [YOUNG + 8, -28.6], half: 14, side: 0.6 }, { from: [OLD - 10, -35.4], half: 16, side: -0.6 }] as const;
/** The seconds at which each half is bitten, and where: how far from the torn edge, how far down. What is left at last is what the hand has hold of. */
const BITES = [[8.2, 1, -7], [9.2, 2, 7], [10.1, 7, -2], [11, 12, -9], [11.8, 14, -2], [12.6, 16, 9]] as const;
/**
 * The way of the small half from the left hand to the right one, by its share of the swap: how far from the middle, and how flat it lies. The large one goes the
 * other way. First both turn on their backs, then they stop one over the other, where the hands take hold anew, and then they go apart.
 */
const PASSES = waypoints([[0, -8, 0], [0.24, -12, 1], [0.42, 0, 1], [0.6, 0, 1], [0.78, 12, 1], [1, 8, 0]]);
const SWAPS = 2.4;

/** How far each leans over to reach into the bag. */
const LEANS = [0.06, -0.1] as const;

/** Guestbook: half for you and half for me. The halves of a hot cross bun are never quite the same, and one of the two has seen it. */
export const halfForYou: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, shine, ink, pick, wood, woodDark } = quietMeadow(look);
  const { dark, fair } = skins(look);
  const face = faces(look);
  const { pale, near, hint, behind } = farAway(look, { day: [150, 124, 100], night: [186, 164, 142] });
  const [coat, coatDark] = [ink(0.9, 0.76, paints.y), ink(0.92, 0.64, paints.y.map((v) => v * 0.82))];
  const [jacket, jacketDark] = [ink(0.84, 0.66, light ? [92, 118, 158] : [112, 138, 180]), ink(0.88, 0.56, light ? [70, 92, 130] : [88, 110, 150])];
  const [curls, white] = [ink(0.92, 0.7, light ? [70, 50, 50] : [100, 78, 76]), pick("#dfe0e6", "#c9cad2")];
  const [crust, crustDark, crustLight, crumb] = [ink(0.96, 0.84, [198, 108, 44]), ink(0.98, 0.72, [150, 74, 32]), ink(0.96, 0.88, [232, 162, 92]), pick("#fdeccb", "#ead5b0")];
  const icing = pick("#fffdf8", "#f0e9e0");
  const [paper, paperDark] = [ink(0.86, 0.72, [214, 180, 136]), ink(0.88, 0.6, [176, 140, 98])];

  /** The baker's shop on the other side of the street, with its awning and all that is still in the window. */
  const bakery = (g: Pen) => {
    fill(g, pale, "M-252 1V-44H-108V1Z");
    fill(g, near, "M-260 -42L-242 -60H-118L-100 -42ZM-140 -58V-69H-129V-58Z");
    fill(g, burns ? hint([255, 200, 118], 0.42) : near, "M-240 -8V-28H-166V-8Z");
    fill(g, near, "M-146 1V-30H-122V1Z");
    for (let i = 0; i < 8; i++) fill(g, i % 2 ? hint(paints.p, 0.4) : near, `M${-244 + i * 10.4} -36H${-233.6 + i * 10.4}L${-234.6 + i * 10.8} -26Q${-240 + i * 10.8} -23 ${-245.4 + i * 10.8} -26Z`);
    for (const [x, w] of [[-232, 14], [-212, 12], [-194, 16]]) oval(g, burns ? near : pale, x + w / 2 - 4, -11, w / 2, 3.4);
    line(g, near, 1.6, "M-108 -48H-74M-108 -40L-94 -48");
  };
  /** The sign over the door: a loaf of iron, as it hangs before every baker's. */
  const sign = (g: Pen, t: number) => at(g, -84, -48, 0.13 * Math.sin((t / 60) * TAU * 14), 1, () => {
    line(g, near, 1, "M-7 0V5M7 0V5");
    fill(g, near, "M-13 17V11C-17 9 -16 4 -10 4.4H10C16 4 17 9 13 11V17Z");
    line(g, pale, 1.4, "M-7 8.4L-4 12M-1.6 8.4L1.4 12M3.8 8.4L6.8 12");
  });
  const pavement = (g: Pen) => {
    const across = g.createLinearGradient(-330, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.8], [0.86, 0.9], [1, 0.3]] as const) across.addColorStop(share, `rgba(${light ? "196,186,180" : "84,80,92"},${much})`);
    fill(g, across, `M-330 1V-1.6H${RIGHT}V1Z`);
  };
  const streetLamp = (g: Pen) => at(g, 0, 14, 0, 1, () => {
    const iron = ink(0.8, 0.62, light ? [92, 98, 112] : [122, 128, 144]);
    line(g, iron, 2.6, `M${LAMP} -14V-66`);
    fill(g, iron, `M${LAMP - 6} -13L${LAMP - 3} -24H${LAMP + 3}L${LAMP + 6} -13ZM${LAMP - 5} -65H${LAMP + 5}V-68H${LAMP - 5}Z`);
    fill(g, lit("#eaf0f2", "#f8cc7e"), `M${LAMP - 5} -68L${LAMP - 8} -84H${LAMP + 8}L${LAMP + 5} -68Z`);
    if (burns) oval(g, "#fff0c4", LAMP, -76, 3.4, 5);
    line(g, iron, 1.2, `M${LAMP - 5} -68L${LAMP - 8} -84M${LAMP + 5} -68L${LAMP + 8} -84`);
    fill(g, iron, `M${LAMP - 10} -84H${LAMP + 10}L${LAMP + 3} -91H${LAMP - 3}Z`);
  });

  const bench = (g: Pen) => {
    line(g, woodDark, 3, "M-8 1V-21M106 1V-21M49 1V-21");
    for (const y of [-20, -13, -6]) {
      fill(g, wood, `M-15 ${y - 2.4}H113V${y + 2.4}H-15Z`);
      line(g, woodDark, 0.7, `M-15 ${y + 2.4}H113`);
    }
  };
  const bag = (g: Pen, rustles: number) => at(g, BUN, -7, 0.05 * rustles, 0.86, () => {
    fill(g, paper, "M-11 0L-12 -23L-8 -21L-4 -24L0 -21.4L5 -24L8 -21.4L12 -23L11 0Z");
    fill(g, paperDark, "M4 0L5 -24L8 -21.4L12 -23L11 0Z");
  });
  /** Seen from behind: a back above the bench. */
  const back = (g: Pen, wide: number, high: number, own: string, seam: string) => {
    fill(g, own, `M${-wide} -6C${-wide - 1} ${high * 0.7} ${-wide * 0.8} ${high + 3} ${-wide * 0.3} ${high}H${wide * 0.3}C${wide * 0.8} ${high + 3} ${wide + 1} ${high * 0.7} ${wide} -6Z`);
    line(g, seam, 1, `M0 ${high + 4}V-7`);
  };

  /** All that is left of a half after so many `bites`, as the way round them. */
  const eaten = (g: Pen, bites: number, edge: number) => {
    for (const [i, [, x, y]] of BITES.entries()) {
      const much = Math.min(1, bites - i);
      if (much <= 0) return;
      const hole = new Path2D("M-40 -40H40V40H-40Z");
      hole.ellipse(edge + x, y, 8.6 * much, 8.6 * much, 0, 0, TAU);
      g.clip(hole, "evenodd");
    }
  };
  /** The left part of the bun, which is the small one, or the right one. Its torn edge is at 0, and the arms of the cross begin there. */
  const half = (g: Pen, side: -1 | 1, bites: number, isBroken: boolean) => {
    const part = new Path2D(side < 0 ? "M-40 -40H0L-1.6 -12L.8 -7L-1.4 -2L1 3L-1 8L.6 13L0 40H-40Z" : "M40 -40H0L-1.6 -12L.8 -7L-1.4 -2L1 3L-1 8L.6 13L0 40H40Z");
    g.save();
    if (side < 0) {
      g.scale(-1, 1);
      eaten(g, bites, -2);
      g.scale(-1, 1);
    } else eaten(g, bites, 0);
    g.save();
    g.clip(part);
    const round = new Path2D();
    round.ellipse(TEAR, 0.4, ROUND, ROUND * 0.94, 0, 0, TAU);
    g.clip(round);
    fill(g, crustDark, "M-40 -40H40V40H-40Z");
    oval(g, crust, TEAR, -0.6, ROUND * 0.97, ROUND * 0.85);
    line(g, crustLight, 2, `M${TEAR - 11} -6Q${TEAR - 6} -12 ${TEAR + 1} -12.6`);
    line(g, crustLight, 1.6, `M${TEAR + 13} -3Q${TEAR + 13.6} 1 ${TEAR + 12} 4`);
    line(g, icing, 4.2, "M-16 -14.4L16 14.4M-16 14.4L16 -14.4");
    g.restore();
    // What was inside shows along the tear.
    if (isBroken) line(g, crumb, 2.6, side < 0 ? "M-1.6 -11.4L-.6 -7L-2.4 -2L-.4 3L-2 8L-1.4 11" : "M.4 -12.4L1.6 -7L0 -2L1.8 3L.4 8L1.4 12");
    g.restore();
  };
  /** What rises from something warm at 0, 0: two thin ribbons that get lost on their way up. */
  const steam = (g: Pen, much: number, t: number) => {
    if (much < 0.02) return;
    const thins = g.createLinearGradient(0, -4, 0, -34);
    const colour = light ? "168,160,158" : "236,230,224";
    for (const [share, alpha] of [[0, 0], [0.25, 0.7], [1, 0]] as const) thins.addColorStop(share, `rgba(${colour},${alpha * much})`);
    for (const [i, x] of [-4, 3].entries()) {
      const at = (up: number) => `${x + (1 + up * 3.4) * Math.sin(up * 5 - (t / 60) * TAU * 26 + i * 2)} ${-4 - up * (24 + i * 4)}`;
      line(g, thins as unknown as string, 1.7, `M${Array.from({ length: 21 }, (_, k) => at(k / 20)).join("L")}`);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => bakery(g));
        pavement(g);
        shine(g, LAMP, -62, 35, 1.2);
        streetLamp(g);
      },
      moves: (g, seconds) => {
        behind(g, () => sign(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = (seconds + 0.5) % 20;
        const bites = BITES.reduce((sum, [when]) => sum + smooth((t - when) / 0.18), 0);
        const isNew = t > NEXT + 1;
        const apart = isNew ? smooth((t - 19.4) / 0.6) * 0.5 : 0.5 + 0.5 * smooth(t / 0.6);
        /** How far the swap has got, and which hand holds which half by now. */
        const swaps = isNew ? 0 : Math.max(0, Math.min(1, (t - SWAP) / SWAPS));
        const [aside, flat] = PASSES(swaps);
        const changed = smooth((swaps - 0.43) / 0.16);
        /** Each hand goes to the mouth, bite by bite, and then, empty, down into the bag. */
        const eats = smooth((t - EAT) / 0.7) * (1 - smooth((t - 13.2) / 0.7));
        const down = smooth((t - 13.6) / 1.1) * (1 - smooth((t - NEXT - 1.4) / 1.2));
        const chews = eats * often(150);
        const places = ([-1, 1] as const).map((side) => {
          const mouth = side < 0 ? [YOUNG + 11, -36] : [OLD - 12, -45];
          const [x, y] = [BUN + side * (1.4 + 6.6 * apart), HIGH + 19 * down + 0.5 * often(19, side) * Math.min(1, apart * 2)];
          return [x + (mouth[0] - x) * eats, y + (mouth[1] - y) * eats] as const;
        });
        // First the young one has the small half. That does not last long.
        const turnsRound = Math.PI * ((swaps > 0.5 ? 1 - flat / 2 : flat / 2) + (t < 14 ? eats : 0));
        /** Before it is broken the cross stands upright. */
        const upright = (Math.PI / 4) * (1 - Math.min(1, apart * 2));
        const isSwapping = swaps > 0 && swaps < 1;
        const between = (a: readonly [number, number], b: readonly [number, number], k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] as const;
        const passing = (i: 0 | 1) => [BUN + (i ? -aside : aside), between(places[i], places[1 - i], swaps)[1] + (i ? -8 : 4) * flat] as const;
        const [small, large] = isSwapping ? [passing(0), passing(1)] : swaps ? [places[1], places[0]] : places;
        /** Where the left hand and the right hand hold a half: by its crust, and from below when it lies on its back. */
        const holds = (side: -1 | 1, [x, y]: readonly [number, number]) => [x + side * (6 + 4 * flat), y + 4 - 5 * flat] as const;
        const grips = [between(holds(-1, small), holds(-1, large), changed), between(holds(1, large), holds(1, small), changed)] as const;
        const looks = momentOf(t, [2.4, 6], 1.5, 0.3);
        const breath = 0.4 * often(17);
        /** A hand holds from below, and the elbow hangs down behind the bench, also while one eats; into the bag the arm goes from above, over the rim. */
        const arm = (g: Pen, { from: [fromX, fromY], half, side }: typeof YOUNG_ARM | typeof OLD_ARM, sits: number, lean: number, to: Place, own: string, body: string, skin: string) => {
          const from: Place = [sits + (fromX - sits) * Math.cos(lean) - (fromY + 8) * Math.sin(lean), -8 + (fromX - sits) * Math.sin(lean) + (fromY + 8) * Math.cos(lean)];
          const [x, y] = elbow(from, to, half, [side * (1 - down), 1 - 1.7 * down]);
          const forearm = `M${x} ${y}L${x + (to[0] - x) * 0.84} ${y + (to[1] - y) * 0.84}`;
          line(g, own, 6.4, `M${from.join(" ")}L${x} ${y}`);
          // Close to the mouth both halves lie next to each other, and one has to see which is which.
          line(g, body, 7.4, forearm);
          line(g, own, 6.4, forearm);
          oval(g, skin, ...to, 3.2, 3.4);
        };
        const halves = () => {
          if (bites >= BITES.length && !isNew) return;
          const left = isNew ? 0 : bites;
          const whole = isNew ? 1 - apart * 2 : 0;
          // Out of the bag it comes as wide as the bag is, and it has its full size when it is over the rim.
          const size = SMALL * (isNew ? 1 - 0.3 * smooth(down * 1.7) : 1);
          for (const [side, [x, y]] of [[-1, small], [1, large]] as const) at(g, x - whole * side * 1.4 - side * 1.4 * left * eats, y, 0, size, () => {
            g.rotate(turnsRound * (side < 0 ? 1 : -1) + upright + (side * 0.1 * apart + 0.04 * often(13, side)) * (1 - eats) * (1 - whole) * (1 - flat));
            // The small one is gone sooner.
            half(g, side, side < 0 ? Math.min(BITES.length, left * 1.3) : left, whole < 0.9);
          });
          for (const [x, y] of [small, large]) at(g, x, y - 4, 0, 1, () => steam(g, (1 - eats) * (1 - whole) * (1 - down) * (1 - flat) * (bites ? 0 : 1), seconds));
        };
        const hands = () => {
          // What is left of a half goes nearer to the mouth with every bite, and the hand with it.
          const holding = eats * (14 - 1.1 * bites);
          arm(g, YOUNG_ARM, YOUNG, LEANS[0] * down, [grips[0][0] + holding + (BUN - 5 - grips[0][0]) * down, grips[0][1] + eats], coatDark, coat, dark.skin);
          arm(g, OLD_ARM, OLD, LEANS[1] * down, [grips[1][0] - holding + (BUN + 5 - grips[1][0]) * down, grips[1][1] + 2.4 * eats], jacketDark, jacket, fair.skin);
        };
        at(g, YOUNG, -8, LEANS[0] * down, 1, () => {
          g.translate(0, 8);
          back(g, 14, -31, coat, coatDark);
          at(g, 0, -42 + breath + 0.5 * chews, 0.06 - 0.12 * looks, 1, () => {
            face(g, { ...dark, hair: curls }, 10.4, 0.92, { open: Math.min(blinks(t, 9.6), 1 - 0.9 * momentOf(t, [EAT + 1.4], 3.6, 0.3)), smile: 1, says: 0.8 * eats * (0.5 + 0.5 * often(150)) });
            for (const [x, y] of [[-10, -4], [-9, -9.4], [-4, -12.4], [2, -12.4], [6.4, -9.6], [-10.6, 1.6], [-8.4, 6]]) oval(g, curls, x, y, 4);
          });
        });
        at(g, OLD, -8, LEANS[1] * down, 1, () => {
          g.translate(0, 8);
          back(g, 17, -38, jacket, jacketDark);
          at(g, 0, -51 + breath, -0.04 + 0.1 * looks, 1, () => {
            face(g, { ...fair, hair: white }, 11.4, -0.92, { open: Math.min(blinks(t, 12.6), 1 - 0.9 * momentOf(t, [EAT + 1.8], 3.4, 0.3)), smile: 1, brows: 1, says: 0.8 * eats * (0.5 + 0.5 * often(150)) });
            // A beard, and the cap that goes with it.
            fill(g, white, "M-11 6.4Q-8 8.6 -4.6 5.4Q-1 5 1.4 1L4 2C4 10 -1 15 -7 14.4C-11 14 -12.4 10 -11 6.4Z");
            fill(g, jacketDark, "M-15.4 -5C-15 -7 -11 -7.4 -9.6 -8C-9 -15.4 10 -17 12.4 -6.4Q12.6 -3.6 10.4 -3.4Q0 -7 -9.6 -4.4Q-15 -3 -15.4 -5Z");
          });
        });
        halves();
        hands();
        bag(g, momentOf(t, [NEXT - 0.4], 2, 0.3) * often(190));
        bench(g);
      },
    },
  };
};
