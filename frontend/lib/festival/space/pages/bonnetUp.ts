import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outThere } from "./outThere";

/** Where the driver stands, where the engine is, and where the smoke comes out of it. */
const [DRIVER, ENGINE] = [-9, { x: 33, y: -25 }];
/** Once in twenty seconds a nut comes off and sets out for the stars. As it goes by, the hand at the head stops scratching, has it, and puts it back. */
const [ROUND, OFF, CATCHES, BACK, SCRATCHES] = [20, 3.4, 7.6, 10.4, 12];
const NUT = waypoints([[OFF, 21, -31], [CATCHES, 7, -54], [CATCHES + 0.3, 7, -54], [BACK, 21, -31]]);
/** When a page is turned, and when the next ball of smoke comes out. */
const [TURNS, PUFFS] = [[1.6, 13.6, 17.4], 14.6] as const;
/** Where the balls of smoke stay, one over the other, and how large each is there. */
const SMOKE = [[28, -28, 0], [22, -44, 4.4], [15, -56, 6], [23, -70, 7.4], [12, -82, 8.4]] as const;

/** Wiki: a breakdown on a small moon. One hand for the manual, and one to scratch one's head. */
export const bonnetUp: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, plate, dust, stars, dayStars, dayPlanet, pale, near, hint, behind, sign, burns, shine, dark, TAU, ...ink } = outThere(look);
  const [skin, skinDark] = [wash(ink.violet, 0.6, 0.78), wash(ink.violet, 0.84, 0.6)];
  const [overall, overallDark, shirt] = [wash(ink.teal, 0.84, 0.72), wash(ink.teal, 1, 0.56), wash(ink.sand, 0.72, 0.8)];
  const paper = pick("#fffdf6", "#e6e2da");

  /** A one-seater with a round nose, on three legs. */
  const ship = (g: Pen) => {
    line(g, rim, 2.6, "M36 -12L30 -1M94 -12L101 -1M66 -10V-1");
    line(g, steelDark, 3.4, "M26 -.8H34M97 -.8H105M62 -.8H70");
    plate(g, wash(ink.coral, 0.92, 0.76), "M96 -30L116 -52H124L116 -22Z");
    // What is behind the driver's seat, and the seat under its glass.
    fill(g, light ? tone(0.3, ink.blue) : tone(0.32, ink.blue), "M56 -36C57 -53 88 -54 92 -35Z");
    fill(g, wash(ink.coral, 0.7, 0.56), "M76 -35V-45Q76 -49 80 -49Q84 -49 84 -45V-35Z");
    line(g, light ? "#ffffff" : tone(0.62, ink.blue), 1.3, "M62 -40Q64 -46 70 -48");
    line(g, rim, 0.9, "M56 -36C57 -53 88 -54 92 -35");
    plate(g, shell, "M15 -20C15 -30 22 -35 30 -36H94C108 -35 118 -29 120 -22C116 -12 100 -8 80 -8H34C22 -8 15 -12 15 -20Z");
    fill(g, shellDark, "M16 -17C22 -13 30 -12.6 40 -12.6H90C104 -12.6 114 -16 119.4 -20C115 -12 100 -8.4 80 -8.4H34C23 -8.4 16.4 -12 16 -17Z");
    line(g, wash(ink.coral, 0.92, 0.8), 2.2, "M54 -23H117");
    line(g, rim, 0.8, "M52 -35.6V-8.4M100 -33V-11");
    plate(g, steel, "M119 -27H125V-16H117Z");
  };
  /** Where the bonnet was: pipes, a coil, and one that is not where it should be. */
  const engine = (g: Pen) => {
    plate(g, light ? tone(0.5, ink.hull) : tone(0.2, ink.hull), "M20 -33Q30 -37 49 -36V-20H20Q17 -26 20 -33Z");
    line(g, wash(ink.amber, 0.9, 0.95), 2, "M24 -23H30V-30H36");
    line(g, wash(ink.teal, 0.7, 0.9), 1.8, "M46 -23H40V-32");
    for (const x of [34, 37, 40]) line(g, pick("#f0f3f8", "#cdd6e6"), 1.4, `M${x} -22.6v-4`);
    // The bonnet, on its hinge and a thin stick.
    line(g, rim, 1.1, "M30 -34L43 -62");
    at(g, 50, -36, 1.32, 1.1, () => {
      plate(g, shell, "M0 0C-8 -5.6 -24 -7 -34 4.6Q-35.6 8.8 -31 8.6Q-18 1 0 3Z");
      fill(g, wash(ink.coral, 0.92, 0.8), "M-6 -2.7Q-19 -6.4 -31.6 2L-30.4 3.6Q-18 -3.6 -6 -.4Z");
    });
  };
  const nut = (g: Pen) => {
    g.fillStyle = pick("#5f6c88", "#dbe4f6");
    // Six corners, and a hole in the middle.
    g.fill(new Path2D("M4.2 0L2.1 3.64L-2.1 3.64L-4.2 0L-2.1 -3.64L2.1 -3.64ZM1.7 0A1.7 1.7 0 1 0 -1.7 0A1.7 1.7 0 1 0 1.7 0Z"), "evenodd");
  };
  /** The driver, 58 high and seen from the side, with a small round nose. `turn` is where the eyes go. */
  const driver = (g: Pen, turn: Place, open: number, breath: number) => {
    for (const x of [-5, 5]) {
      line(g, overallDark, 6.4, `M${x} -18V-4`);
      fill(g, steelDark, `M${x - 4} .6V-4H${x + 2}Q${x + 7} -3.6 ${x + 7} .6Z`);
    }
    fill(g, shirt, `M-10 -14C${-12 - breath * 0.4} -26 -9 -35 -5 -37H6C10 -34 ${11 + breath * 0.4} -26 10 -14Z`);
    fill(g, overall, `M-10.4 -13C${-11.6 - breath * 0.4} -20 -11 -24 -9 -27H9.4C11 -24 ${11.4 + breath * 0.4} -20 10.4 -13Q0 -11 -10.4 -13Z`);
    line(g, overall, 2.4, "M-7 -26L-5 -36M6 -26L6 -36");
    line(g, overallDark, 0.9, "M-3 -23H4V-18H-3Z");
    at(g, 1, -37, 0.05 * turn[0], 1, () => {
      line(g, wash(ink.coral, 0.9, 0.8), 2.2, "M-3 -18Q-7 -24 -4 -27M0 -19Q0 -26 3.4 -28M3 -18Q7 -22 8.4 -24");
      fill(g, skin, "M-11 -8C-11.6 -17 -6 -20 0 -20C7 -20 11 -16 10.6 -8C10 0 6 1.6 0 1.6C-6 1.6 -10.6 0 -11 -8Z");
      fill(g, skinDark, "M-11 -9Q-14.4 -11 -14 -7.4Q-13.6 -4 -10.4 -5Z");
      const [x, y] = [2 + 2.6 * turn[0], -9.4 + 1.8 * turn[1]];
      eyes(g, [[x - 3.6, y], [x + 4, y]], 1.7, open, dark);
      line(g, skinDark, 1.1, `M${x - 5.6} ${y - 4}q2 -1.4 4 -.2M${x + 2} ${y - 4.4}q2 -1.2 4 .4`);
      oval(g, skinDark, x + 1.4, y + 4, 1.8, 1.7);
      line(g, dark, 0.9, `M${x - 3} ${y + 9}q3.4 -1 6 .2`);
    });
  };
  const upperArm = (g: Pen, from: Place, hand: Place, half: number, to: Place, colour = shirt) => {
    const bent = elbow(from, hand, half, to);
    line(g, colour, 4.6, `M${from}L${bent}`);
    line(g, skin, 3.6, `M${bent}L${hand}`);
    line(g, colour, 4.6, `M${mix(from, bent, 0.6)}L${bent}`);
  };
  /** The manual, wide open: on both of its pages the same ship, with arrows. `flips` goes from 0 to 1 while a page goes over from the right to the left. */
  const manual = (g: Pen, flips: number) => {
    plate(g, wash(ink.coral, 0.92, 0.76), "M-15 -10.6L0 -8.6L15 -10.6V7.6L0 9.6L-15 7.6Z");
    fill(g, paper, "M-14 -11.4Q-6 -13 0 -9.4Q6 -13 14 -11.4V6Q6 4.4 0 8Q-6 4.4 -14 6Z");
    line(g, pick("#b9c1d2", "#a9b0c0"), 0.7, "M0 -9.4V8M-11 -7.4H-4M-11 -5H-6");
    line(g, wash(ink.blue, 0.9, 0.7), 0.9, "M-11.6 1.6Q-7 -4 -3 1.6ZM3 -2.6Q8 -8.4 12 -2.6Z");
    line(g, wash(ink.coral, 1, 0.8), 0.9, "M-9.6 -1.4l2 1.6M5 1.8H11M5 -8.4l2.4 2.4");
    if (flips > 0 && flips < 1) {
      const over = Math.cos(flips * Math.PI);
      const lifts = 5 * Math.sin(flips * Math.PI);
      fill(g, pick("#f1eee4", "#d6d2ca"), `M0 -9.4Q${7 * over} ${-12 - lifts} ${14 * over} ${-11.4 - lifts}V${6 - lifts}Q${7 * over} ${5 - lifts} 0 8Z`);
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The rim of a crater, and a road along it.
          fill(g, pale, "M-330 0V-16C-280 -22 -262 -36 -226 -38C-190 -39 -176 -30 -140 -26C-90 -21 -40 -24 10 -18C90 -10 150 -14 176 -24C196 -31 214 -28 230 -26V0Z");
          fill(g, near, "M-330 0V-6C-270 -8 -220 -16 -176 -15C-120 -14 -80 -7 -20 -8C60 -9 140 -4 230 -9V0Z");
          for (const [x, y] of [[-252, -31], [-226, -38], [-198, -37.6], [-172, -32.4], [-144, -26.6], [-114, -23.6], [-82, -22.4]] as const) {
            line(g, near, 1, `M${x} ${y + 1}v-6`);
            oval(g, burns ? hint(ink.lamp, 0.62) : near, x, y - 5.6, 1.5);
          }
        });
        if (!light) stars(g, [-190, -96], [220, -40], 34, 12);
        dayPlanet(g, 172, -68, 12);
        dayStars(g, [[-150, -60, 2.4], [-118, -84, 3], [-72, -66, 2], [78, -80, 2.6], [128, -84, 2], [206, -48, 2.8]]);
        dust(g, [[-84, 9], [4, 5], [142, 8], [-150, 5]]);
        ship(g);
        shine(g, ENGINE.x, ENGINE.y - 2, 40);
        engine(g);
        // What he has taken out already.
        plate(g, wash(ink.amber, 0.9, 0.8), "M-66 0V-10H-46V0Z");
        line(g, rim, 1.2, "M-61 -10V-13.4H-51V-10M-66 -6H-46");
        oval(g, steel, -40, -1.6, 2.8, 1.4);
        line(g, pick("#7f8ba6", "#b9c5dc"), 2, "M-34 -1.2H-24M-20.6 -3.6q-3.4 .2 -3.4 2.4q.4 1.6 3.4 1.8");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // Somebody else goes by, and does not stop.
          at(g, -345 + (590 * t) / 60, -70 + 5 * often(1), 0, 1, () => {
            fill(g, near, "M-13 0Q-12 -5.6 2 -5.6Q13 -5 16 -1Q12 3 0 3H-10Q-13 3 -13 0ZM-13 -1L-19 -8H-14L-5 -4Z");
            fill(g, burns ? hint(ink.lamp, 0.6) : pale, "M3 -3.4H9L11.4 -1H3Z");
          });
        });
        // It comes out in balls, and they stay where they are.
        const rises = t / ROUND - (PUFFS / ROUND);
        const step = Math.floor(rises) + smooth((rises - Math.floor(rises)) * 8);
        SMOKE.forEach((_, i) => {
          const place = ((i + step) % SMOKE.length + SMOKE.length) % SMOKE.length;
          const [from, k] = [Math.floor(place), place % 1];
          const [a, b] = [SMOKE[from], SMOKE[from + 1] ?? [18, -90, 7]];
          const [x, y, r] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 0.7 * often(5, i * 2), a[2] + (b[2] - a[2]) * k];
          g.globalAlpha = from + 1 < SMOKE.length ? 1 : 1 - k;
          for (const [dx, dy, share] of [[0, 0, 1], [-0.62, 0.34, 0.62], [0.66, 0.26, 0.6], [0.1, -0.5, 0.7]] as const) oval(g, tone(light ? 0.17 : 0.24, ink.hull), x + dx * r, y + dy * r, r * share);
          g.globalAlpha = 1;
        });
        sign(g, ink.coral, 47.4, -33, 1.3, 0.5 + 0.5 * often(20));

        const flips = Math.max(...TURNS.map((when) => (s > when && s < when + 1.2 ? smooth((s - when) / 1.2) : 0)));
        const [nutX, nutY] = NUT(s);
        const isOut = momentOf(s, [OFF], BACK - OFF, 0.3);
        const looksAt: Place = [(nutX - DRIVER - 4) / 40, (nutY + 46) / 26];
        const reads: Place = [0.7, 0.9 + 0.1 * often(25)];
        const glances = momentOf(s, [16], 1.6, 0.4);
        const turn = mix(mix(reads, [1, 0.2], glances), [Math.max(-0.6, Math.min(1, looksAt[0])), Math.max(-1, Math.min(1, looksAt[1]))], isOut);
        const scratching = 1 - smooth((s - OFF - 1.6) / 1) + smooth((s - SCRATCHES + 0.9) / 0.9);
        const scratches: Place = [13.6 + 1.3 * Math.sin(s * 9) * Math.min(1, scratching), -54 + 1.2 * Math.cos(s * 9) * Math.min(1, scratching)];
        /** The hand that is at the head, or where the nut is or will be. */
        const goesAfter = smooth((s - OFF - 2.4) / 1.4) * (1 - smooth((s - BACK - 0.1) / 0.8));
        const after: Place = s < CATCHES ? [NUT(CATCHES)[0], NUT(CATCHES)[1]] : [nutX, nutY];
        const hand = mix(scratches, [after[0] - DRIVER - 1, after[1] + 1.8], goesAfter);
        at(g, DRIVER, 0, 0, 1, () => {
          driver(g, turn, blinks(t, 14), often(15));
          // The manual lies on the edge of the ship with its other side, so that one hand is enough for it.
          at(g, 13, -21.4 + 0.5 * often(12), -0.08, 0.92, () => manual(g, flips));
          upperArm(g, [-7.6, -33], [-1, -16.6], 11.6, [-0.4, 1]);
          oval(g, skin, -0.6, -16.6, 2.7);
          upperArm(g, [8, -33.6], hand, 12, [0.8, 0.6]);
          oval(g, skin, ...hand, 2.8);
        });
        if (isOut > 0) at(g, nutX, nutY, (s - OFF) * 1.6 * (s < CATCHES ? 1 : 0) + (s >= CATCHES ? (CATCHES - OFF) * 1.6 : 0), Math.min(1, isOut * 1.4), () => nut(g));
      },
    },
  };
};
