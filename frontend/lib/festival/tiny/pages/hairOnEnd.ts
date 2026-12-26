import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, stride, type Doing, type Who } from "./onBoard";

/** Three times a minute they slide down. The minute begins when they are at the bottom and their hair stands on end. */
const [ROUND, BEGINS] = [20, 2.9];
/** In a round: when they push off, when they are down, when the spark jumps, when they go up again, and when they are there. */
const [OFF, DOWN, SPARK, GOES, THERE] = [0.3, 2.3, 6, 8, 17.6];
/** The ruler: its near edge from the top to the ground, and how far it goes back. A centimetre is so long here. */
const [HIGH, LOW, BACK, CENTIMETRE]: [Place, Place, Place, number] = [[-168, -64], [58, -1], [15, -9], 76];
const SLOPE = (LOW[1] - HIGH[1]) / (LOW[0] - HIGH[0]);
/** Where the old one of the two stands above and below, and how far before them the little one is. */
const [ABOVE, BELOW, APART] = [-132, 94, 33];
const [OLD, YOUNG] = [0.94, 0.7];
const groundAt = (x: number) => Math.min(FLOOR, HIGH[1] + (x - BACK[0] / 2 - HIGH[0]) * SLOPE + BACK[1] / 2);

/** What of a head stands off: where each hair begins on it, as a share of the way from its left side over the top to the right, and how long it is. */
const hairs = (many: number, long: number, seed: number) => {
  const q = seeded(seed);
  return Array.from({ length: many }, (_, i) => ({ turn: Math.PI * (0.94 + (1.12 * (i + 0.5 + 0.4 * (q() - 0.5))) / many), long: long * (0.8 + 0.4 * q()), late: TAU * q() }));
};
const [FEW, MANY] = [hairs(13, 9, 3), hairs(27, 14, 6)];

/** TIL: who slides down a ruler in their socks has their hair on end below, and there is a small spark if they touch. She has fetched her grandfather. */
export const hairOnEnd: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, board, rays, shine, printed, person, faces, often, hint, behind, white, pick } = onBoard(look);
  const old: Who = { size: OLD, head: faces.grey, coat: ink.dimm, legs: ink.slate, shoes: ink.orange };
  const young: Who = { size: YOUNG, head: { ...faces.child, hair: "short" }, coat: ink.red, legs: ink.denim, shoes: ink.leaf };
  const [silver, brown] = [pick("#b4aca8", "#bdb6b4"), faces.child.ink];
  const clear = tone(light ? 0.42 : 0.34, [150, 196, 216]);
  /** What is printed on the ruler: by night it is lighter than the ruler is, or nobody could read it. */
  const marks = light ? tone(0.86, ink.slate) : tone(0.8, [204, 226, 236]);

  /** The hair of somebody who stands at x, y, behind their head: it hangs, or with `charge` 1 it stands on end. */
  const standOff = (g: Pen, [x, y]: Place, size: number, lean: number, charge: number, t: number, which: typeof FEW, colour: string, hangs: number) =>
    at(g, x + Math.sin(lean) * 26 * size, y - (14 + 18.2 * Math.cos(lean) + 9.4) * size, lean * 0.5, size, () => {
      let path = "";
      for (const { turn, long, late } of which) {
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const wave = 0.8 * charge * often(t, 90, late);
        const ends = mix([Math.sign(c) * (8.4 + 1.6 * Math.abs(c)), hangs], [c * (8 + long) - s * wave, s * (8 + long) + c * wave], charge);
        path += `M${c * 7.6} ${s * 7.6}Q${mix([c * 11, s * 11 + 1], [c * (8 + long / 2) + s * wave, s * (8 + long / 2) - c * wave], charge)} ${ends}`;
      }
      line(g, colour, which === MANY ? 1.5 : 1.1, path);
    });

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A ribbon of cables comes down from high up and lies over the ground.
          for (let i = 0; i < 11; i++) {
            g.strokeStyle = i === 10 ? hint(ink.red, light ? 0.34 : 0.26) : hint(ink.slate, (i % 2 ? 0.13 : 0.2) * (light ? 1 : 1.5));
            g.lineWidth = 5.6;
            g.stroke(ribbon(i));
          }
          rays(g, [[-230, 15], [-74, 20], [106, 14]]);
        });
        board(g, 62);
        // An eraser, and against it a ruler. Its numbers say how large everybody is here.
        plate(g, wash(ink.dimm, 0.8, 0.7), `M-232 ${FLOOR}V-54Q-232 -58 -228 -58H-190V${FLOOR}Z`, 0.8);
        plate(g, wash([228, 132, 120], 0.8, 0.7), `M-190 ${FLOOR}V-58H-152Q-147 -58 -147 -53V${FLOOR - 4}Q-147 ${FLOOR} -152 ${FLOOR}Z`, 0.8);
        fill(g, wash([190, 96, 90], 0.7, 0.6), `M-190 ${FLOOR - 0.4}V${FLOOR - 9}H-147.4V${FLOOR - 4}Q-147.4 ${FLOOR - 0.4} -152 ${FLOOR - 0.4}Z`);
        g.save();
        g.transform(1, SLOPE, BACK[0], BACK[1], ...HIGH);
        const long = LOW[0] - HIGH[0];
        fill(g, clear, `M0 0H${long}V1H0Z`);
        const steps = CENTIMETRE / 10 / Math.hypot(1, SLOPE);
        g.fillStyle = marks;
        for (let i = 1; i * steps < long - 4; i++) g.fillRect(i * steps, 0.06, 0.9, i % 10 ? (i % 5 ? 0.24 : 0.36) : 0.48);
        g.restore();
        for (let i = 1; i * CENTIMETRE < 230; i++) {
          const x = HIGH[0] + (i * CENTIMETRE) / Math.hypot(1, SLOPE);
          g.save();
          g.transform(1, SLOPE, -0.86, 0.6, x + BACK[0] * 0.72, HIGH[1] + (x - HIGH[0]) * SLOPE + BACK[1] * 0.72);
          printed(g, `${i}`, 0, 0, 9.4, marks);
          g.restore();
        }
        // It is clear, and whatever light there is comes out at its edge.
        plate(g, light ? tone(0.6, [128, 176, 200]) : tone(0.86, [176, 224, 240]), `M${HIGH}L${LOW}l-.6 2.2L${HIGH[0] - 0.6} ${HIGH[1] + 2.4}Z`, 0.6);
        line(g, rim, 0.8, `M${HIGH}l${BACK}L${LOW[0] + BACK[0]} ${LOW[1] + BACK[1]}L${LOW}`);
        line(g, light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.34)", 1.6, `M${HIGH[0] + 24} ${HIGH[1] + 24 * SLOPE - 1.4}l${BACK[0] * 0.8} ${BACK[1] * 0.8}M${HIGH[0] + 29} ${HIGH[1] + 29 * SLOPE - 1.4}l${BACK[0] * 0.8} ${BACK[1] * 0.8}`);
      },
      moves: (g, t) => {
        // Something is on its way through one of them.
        behind(g, () => {
          g.save();
          g.lineCap = "round";
          g.setLineDash([16, 900]);
          for (const [i, late] of [[3, 0], [7, 0.55]] as const) {
            g.lineDashOffset = -760 * ((t / 20 + late) % 1) + 16;
            g.strokeStyle = hint(ink.gold, light ? 0.8 : 0.5);
            g.lineWidth = 3.2;
            g.stroke(ribbon(i));
          }
          g.restore();
        });

        const u = (t + BEGINS) % ROUND;
        /** 1 while they climb up again, with a little time to turn round. */
        const climbs = smooth((u - GOES + 0.3) / 0.45) * (1 - smooth((u - THERE + 0.1) / 0.45));
        const slides = Math.min(1, Math.max(0, (u - OFF) / (DOWN - OFF)));
        const down = u < GOES ? 1 - (1 - slides) ** 1.4 * (1 - 0.3 * slides) : 1 - smooth((u - GOES) / (THERE - GOES));
        const x = ABOVE + (BELOW - ABOVE) * (u < GOES ? down * down * (3 - 2 * down) * 0.5 + 0.5 * down : down);
        const rides = smooth((u - OFF + 0.2) / 0.4) * (1 - smooth((u - DOWN + 0.1) / 0.5));
        const charge = smooth((u - OFF - 0.5) / 1.5) * (1 - smooth((u - SPARK - 0.04) / 0.45));
        const reach = smooth((u - SPARK + 1.7) / 1.5) * (1 - smooth((u - SPARK - 0.25) / 0.6));
        const holds = 1 - smooth((u - DOWN - 0.3) / 0.6) + smooth((u - THERE - 0.5) / 0.6);
        const jumps = momentOf(u, [SPARK + 0.02], 0.3, 0.14);
        const laughs = smooth((u - SPARK - 0.3) / 0.4) * (1 - smooth((u - GOES + 0.3) / 0.6));

        const places = [[x, groundAt(x)], [x + APART, groundAt(x + APART)]] as const satisfies readonly [Place, Place];
        const [a, b] = places;
        /** Where their hands meet. */
        const meet: Place = [x + 20.4, (a[1] + b[1]) / 2 - 24.6 - 1.6 * reach];
        const pose = ([px, py]: Place, size: number, side: 1 | -1): Doing => {
          const inHand: Place = [(meet[0] - px - side * 1.1 * reach) / size, (meet[1] - py) / size];
          const rest: Place = [side * 9.4, -15];
          const outside = mix(mix([-side * 9.4, -15], [-side * 16, -31], rides), [-side * 11, -19], reach + laughs * 0.5);
          const inside = mix(rest, inHand, Math.max(holds, reach));
          const walks = stride(px, size, -1);
          const pushes = side < 0 ? climbs : 0;
          const [left, right] = side > 0 ? [outside, inside] : [inside, outside];
          return {
            feet: [mix([-3.8 - 1.8 * rides, 0], walks.feet[0], climbs), mix([3.8 + 2 * rides, 0], walks.feet[1], climbs)],
            hips: mix([-1.4 * rides, -14 + 2.6 * rides], walks.hips, climbs),
            ...(climbs < 0.5 ? { knees: [1, 0] } : {}),
            way: 0.8 * smooth((rides - 0.2) / 0.4) - climbs,
            lean: -0.14 * rides - 0.03 * side * jumps - 0.12 * climbs,
            hands: [mix(left, [-15, -28], pushes), mix(right, [-11, -22], pushes)],
            elbows: [[-0.6, 1], [0.6, 1]],
            mood: {
              gaze: mix(mix([0.8 * side, rides > 0.5 ? 0.1 : side > 0 ? 0.3 : -0.5], [side * 0.7, 0.8], reach), [-0.8, -0.2], climbs), open: blinks(t + side * 2, 14) * (1 - 0.6 * jumps),
              laughs: 0.2 + 0.7 * Math.max(rides, laughs), brows: 1.1 * charge + 0.8 * jumps, says: 0.8 * jumps,
            },
          };
        };
        const [his, hers] = [pose(a, OLD, 1), pose(b, YOUNG, -1)];
        standOff(g, a, OLD, his.lean ?? 0, charge, t, FEW, silver, -3);
        person(g, ...a, old, his);
        standOff(g, b, YOUNG, hers.lean ?? 0, charge, t + 9, MANY, brown, 10);
        person(g, ...b, young, hers);

        // The spark, no larger than it has to be.
        if (jumps > 0.02) at(g, ...meet, 0, 1, () => {
          shine(g, 0, 0, 44, jumps, FLOOR - meet[1]);
          g.globalAlpha = jumps;
          line(g, wash(ink.orange, 1, 0.9), 2, "M-3.4 .8L-.6 -1.4L.4 1L3.4 -1");
          line(g, white, 0.8, "M-3.4 .8L-.6 -1.4L.4 1L3.4 -1");
          line(g, wash(ink.orange, 1, 0.9), 1, "M0 -5V-8M-4 -4L-6 -6M4 -4L6 -6M0 5V7.4");
          g.globalAlpha = 1;
        });
        if (rides > 0.1 && x < 40) for (const i of [0, 1, 2]) {
          g.globalAlpha = 0.5 * rides;
          line(g, pick("#8fb2c4", "#5f7d8d"), 1, `M${x - 13 - 5 * i} ${groundAt(x - 13 - 5 * i) - 9 - 9 * i}l${-14} ${-14 * SLOPE}`);
          g.globalAlpha = 1;
        }
        if (charge > 0.4) for (let i = 0; i < 5; i++) {
          const k = (t * 0.5 + i * 0.37) % 1;
          g.globalAlpha = (charge - 0.4) * Math.sin(Math.PI * k);
          oval(g, wash(ink.dust, 0.8, 0.8), x + [-24, -15, 14, 44, 58][i] * (1.1 - 0.3 * k), FLOOR - 30 - [8, 20, 26, 14, 2][i], 0.9);
          g.globalAlpha = 1;
        }
      },
    },
  };

  /** One of the cables in the ribbon, counted from below. */
  function ribbon(i: number) {
    const o = i * 6.2;
    return new Path2D(`M-340 ${-9 - o * 0.42}C-160 ${-11 - o * 0.5} -60 ${-22 - o * 0.7} ${20 - o * 0.4} ${-46 - o * 0.72}S${150 - o} ${-92 - o} ${236 - o * 0.5} ${-100 - o}`);
  }
};
