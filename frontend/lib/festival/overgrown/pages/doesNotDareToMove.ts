import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, grownOver, type Robot } from "./grownOver";

/** Three times a minute the other hand sets out to drive the fly away. The minute begins with that hand in the air. */
const ROUND = 20;
/** In a round: when the hand gives up, when the fly goes for a turn and is back, when the hand sets out again, and when the bird stirs. */
const [GIVES_UP, FLIES, BACK, RISES, STIRS] = [6, 9.4, 12.6, 13.6, 16.7];
/** Where the robot sits, how large it is, how far it leans back, and where its hip is. */
const SITS = { x: 152, size: 1.74, tip: -0.26, hip: [0, -14] as Place };
/** The hand with the bird on it, counted like all of the robot from the ground under it, and how far out on its finger the bird sits. */
const OPEN_HAND: Place = [19.4, -15.4];
const PERCH = 5.4;
/** Where the fly sits, counted from the middle of the lens: on that side of it where the free hand is. */
const SITS_AT: Place = [5.2, -4.4];
/** The fly in the air, counted from the same place. */
const TURN = waypoints([[FLIES, ...SITS_AT], [FLIES + 0.7, 26, -20], [FLIES + 1.4, -4, -32], [FLIES + 2.1, -36, -24], [FLIES + 2.7, -12, -20], [BACK, ...SITS_AT]]);

/** Status: it has only sat down for a moment. Then a small bird has gone to sleep on its open hand, and now there is a fly on its lens and it does not dare to move. */
export const doesNotDareToMove: MakeOwnPage = (look) => {
  const { wash, rim, white, black, steel, steelDark, plate, rod, shade, meadow, grass, fern, flower, farTree, robot, often, near, pale, behind } = grownOver(look);
  const [stone, stoneDark, moss] = [wash([176, 182, 176], 0.95, 0.62), wash([138, 146, 144], 0.95, 0.54), wash([138, 164, 92], 0.95, 0.72)];
  const bottle = wash([52, 122, 108], 0.98, 0.9);
  const [blue, blueDark, yellow, yellowLight, cheek, beak] = [wash([92, 142, 200], 0.96, 0.88), wash([58, 98, 156], 0.96, 0.8), wash([246, 206, 92], 0.97, 0.92), wash([254, 236, 170], 0.97, 0.92), wash([255, 253, 248], 1, 0.94), wash([70, 72, 84], 0.96, 0.8)];

  /**
   * A blue tit, fast asleep: all its feathers fluffed up, until it is a ball, and its head drawn in. It sits on a finger that goes along under 0, 0.
   * `breath` from -1 to 1, `stirs` from 0 to 1.
   */
  const bird = (g: Pen, breath: number, stirs: number) => {
    const [wide, high] = [1 + 0.03 * breath, 1 + 0.045 * breath];
    // Its tail is behind it, and most of it is hidden.
    plate(g, blueDark, "M5 -7.4L17.6 -4.4Q18.6 -2.4 16.8 -.8L4 -2Z", 0.6);
    line(g, blue, 0.9, "M9 -4.4L16.6 -2.8");
    at(g, 0, 0, 0.05 * stirs, 1, () => {
      g.scale(wide, high);
      const ball = "M0 .6C-7.4 .6 -10.8 -4 -10.4 -9.4C-10 -15.8 -5.4 -19.6 .2 -19.6C6 -19.6 10.6 -15.2 10.6 -8.8C10.6 -3.2 7 .6 0 .6Z";
      plate(g, yellow, ball, 0.7);
      g.save();
      g.clip(new Path2D(ball));
      oval(g, yellowLight, -4.4, -1.4, 5.6, 3.6);
      // The tips of its feathers, that stand away from it.
      line(g, wash([214, 164, 58], 0.9, 0.7), 0.7, "M-6.4 -3.2q1 1.2 2.2 .8M-2.6 -4.2q1 1.2 2.2 .8M-2.4 -1.4q1 1.2 2.2 .8");
      at(g, 0, -stirs, -0.06 * stirs, 1, () => {
        // A blue cap, down to its neck, and under it one round white cheek with nothing in it but the closed eye.
        fill(g, blue, "M-12 -14.6C-8 -17.4 -2 -17.4 1.6 -14.8C3.6 -13 4 -10.6 3.2 -8.2C6 -8.6 9 -10.4 12 -13V-24H-12Z");
        plate(g, cheek, "M-12 -13.6C-8.4 -17 -2.4 -17.2 1 -14.4C3.8 -12 3.4 -8.4 .2 -7C-3.4 -5.6 -8.4 -6 -12 -8.6Z", 0.5);
      });
      g.restore();
      line(g, rim, 0.7, ball);
      // Its wing lies along its side.
      plate(g, blue, "M10.4 -8.8C10.4 -4.6 8 -1.8 4.4 -1.6C2 -3.2 1.8 -6.4 4 -8.2C6 -9.6 8.8 -9.8 10.4 -8.8Z", 0.6);
      line(g, cheek, 0.9, "M3.2 -5.4Q6 -3.8 9 -5.4");
      at(g, 0, -stirs, -0.06 * stirs, 1, () => {
        line(g, black, 1.35, "M-7 -11.8q2.8 3 5.8 .2");
        line(g, black, 0.7, "M-6.2 -10.5l-.9 1.1M-4 -9.9l-.1 1.4M-2 -10.5l.8 1.1");
        plate(g, beak, "M-9.8 -12.4L-13 -10.4L-9.8 -9.2Z", 0.4);
      });
    });
    // Two small feet, and their toes go round the finger.
    for (const x of [-3.4, 1.6]) for (const toe of [-1.3, 0, 1.3]) line(g, beak, 0.95, `M${x} -.2Q${x + toe * 1.5} .4 ${x + toe * 1.3} 3`);
  };
  /** Two letters z that rise from whoever sleeps, one after the other, and thin out. */
  const snores = (g: Pen, x: number, y: number, t: number) => {
    for (const late of [0, 0.5]) {
      const k = (t / 5 + late) % 1;
      g.globalAlpha = 0.9 * smooth(k / 0.15) * (1 - smooth((k - 0.6) / 0.4));
      at(g, x - 7 * k + 1.4 * Math.sin(k * 7), y - 17 * k, -0.12, 0.6 + 0.6 * k, () => line(g, steel, 1.5, "M-2.6 -3H2.6L-2.6 3H2.6"));
      g.globalAlpha = 1;
    }
  };
  /** A fly, not a small one: `flies` from 0, where it sits and rubs its hands, to 1. */
  const fly = (g: Pen, x: number, y: number, flies: number, t: number) => at(g, x, y, 0.3, 1.6, () => {
    const beats = flies * Math.sin(t * 60);
    for (const side of [-1, 1]) at(g, 0.4 * side, -0.8, side * (0.5 + 0.4 * flies + 0.4 * beats), 1, () => {
      oval(g, rim, 0, -2.8, 1.5, 2.7);
      oval(g, white, 0, -2.8, 1.1, 2.3);
    });
    // A pale edge all round it, for by day its place is dark, and by night it is.
    oval(g, white, 0, 0.1, 2.3, 2.7);
    oval(g, white, 0, 2.2, 2.1);
    oval(g, bottle, 0, 0, 1.7, 2.1);
    oval(g, black, 0, 2.2, 1.5);
    // Dark eyes: red ones on a lens would be drops of blood.
    for (const side of [-1, 1]) oval(g, wash([92, 104, 122], 1, 1), side * 0.95, 2.5, 0.7);
    line(g, black, 0.5, `M-1.2 .6l-1.6 1M1.2 .6l1.6 1M-.6 3l${0.5 + 0.3 * often(t, 84)} 1.5M.6 3l${-0.5 - 0.3 * often(t, 84)} 1.5`);
  });

  const hill = "M-330 -4V-52C-270 -66 -200 -64 -140 -48C-90 -34 -30 -18 34 -4Z";
  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A slope of old solar panels; between them everything has grown.
          fill(g, pale, hill);
          for (const [first, y, many] of [[-322, -47, 3], [-296, -31, 4], [-318, -14, 6]] as const) for (let i = 0; i < many; i++) {
            const x = first + i * 53;
            const down = y + 0.05 * i * i;
            line(g, near, 1.4, `M${x + 6} ${down}v6M${x + 24} ${down}v6`);
            fill(g, near, `M${x} ${down}L${x + 5} ${down - 10}H${x + 35}L${x + 30} ${down}Z`);
            line(g, pale, 0.9, `M${x + 2.5} ${down - 5}H${x + 32.5}M${x + 10} ${down}l5 -10M${x + 20} ${down}l5 -10`);
          }
          farTree(g, 208, -4, 62, pale, 4);
        });
        meadow(g, 61, 20);
        // The stone it sits on, with moss on it.
        shade(g, 154, 38);
        plate(g, stone, `M126 ${FLOOR + 1.6}C122 -14 128 -22 138 -24.4C150 -26.4 168 -25 178 -20C186 -15 188 -8 186 ${FLOOR + 1.6}Z`, 1);
        fill(g, stoneDark, `M126.4 ${FLOOR + 1}C124 -8 125 -12 127 -15C134 -7 160 -5 186 -8.6L185.6 ${FLOOR + 1}Z`);
        fill(g, moss, "M134 -23.4C150 -27 170 -25.4 180 -18.4C178 -15 174 -19 170 -18C166 -15 162 -20 156 -19C150 -17 146 -21 140 -20.4C137 -19.6 134 -20.6 134 -23.4Z");
        grass(g, [[-60, 9], [58, 10], [72, 8], [120, 8], [190, 14], [200, 9], [212, 11]], 19);
        fern(g, 194, FLOOR + 1, 16, 0.9);
        flower(g, 64, FLOOR + 1, 17, "daisy", () => 0.5, 0.9);
        flower(g, 205, FLOOR + 1, 19, "buttercup", () => 0.4, 0.9);
      },
      moves: (g, t) => {
        behind(g, () => {
          // The shadow of a cloud goes over the slope.
          const k = ((t / 60) * 2) % 1;
          g.save();
          g.clip(new Path2D(hill));
          g.globalAlpha = 0.5;
          const x = -400 + 500 * k;
          for (const [dx, dy, wide, high] of [[0, 0, 46, 16], [34, 6, 34, 12], [-34, 7, 30, 11]]) oval(g, near, x + dx, -34 + dy, wide, high);
          g.globalAlpha = 1;
          g.restore();
        });
        const u = t % ROUND;
        const breath = Math.sin((t / 60) * TAU * 14);
        const stirs = momentOf(u, [STIRS], 0.3, 0.14) + 0.6 * momentOf(u, [STIRS + 0.7], 0.2, 0.12);
        // Slowly the other hand goes up, and there it stays.
        const up = 1 - smooth((u - GIVES_UP) / 2.6) + smooth((u - RISES) / (STIRS - RISES)) ** 1.4;
        const afraid = 1 - smooth((u - 3.4) / 0.8) + smooth((u - STIRS) / 0.18);
        const isAway = smooth((u - FLIES) / 0.2) * (1 - smooth((u - BACK) / 0.2));
        const { x, size, tip, hip } = SITS;
        const round = TURN(u);
        const gaze = mix(mix([0.7, -0.8], [Math.max(-1, Math.min(1, -round[0] / 20)), Math.max(-1, round[1] / 20)], isAway), [1, 0.9], afraid);
        const shivers = 0.45 * often(t, 252) * up;
        const doing: Robot = {
          size, way: -1, hip, tip: tip + 0.006 * often(t, 14), gaze,
          lid: Math.max(0.3 * (1 - isAway) * (1 - afraid), momentOf(u, [BACK + 0.1, 4.6], 0.2, 0.12)),
          feet: [[16.6, -1.2], [2, 0], [10.4, 0]],
          knees: [[1, -0.6], [1, -0.6], [1, -0.6]],
          hands: [OPEN_HAND, mix([-17, -13], [-14.6 + shivers, -28.4], up)],
          elbows: [[0, 1], [-1, 0.4]],
          glows: 0.75,
        };
        robot(g, x, FLOOR + 0.6, doing, ([[ox, oy], free]) => {
          // One hand is a bed: a long finger to sit on, and two that are bent under it. The other hand was about to drive the fly away.
          for (const [long, down] of [[3, 1.7], [4.6, 0.9]]) rod(g, steelDark, 1.2, `M${ox + 1} ${oy + 0.8}Q${ox + long} ${oy + down * 0.6} ${ox + long - 0.6} ${oy + down + 1}`, 0.9);
          rod(g, steel, 1.5, `M${ox + 1} ${oy - 0.6}Q${ox + 6} ${oy - 0.4} ${ox + 11.6} ${oy - 1.4}`, 0.9);
          at(g, ox + PERCH, oy - 1.9, 0, 0.8, () => {
            // The bird looks the same way as the robot does.
            g.scale(-1, 1);
            bird(g, breath, stirs);
          });
          // Two fingers are ready to flick: the thumb still holds the other one back.
          at(g, ...free, 0.1, 1, () => {
            const far = 1 + 4 * up;
            for (const y of [1.8, 3.4]) rod(g, steelDark, 1.2, `M-.6 ${y * 0.5}Q${2 * up} ${y} ${1 + 0.6 * up} ${y + 0.2}`, 0.9);
            rod(g, steel, 1.3, `M1 .6L${far + 0.6} ${1.2 * up}`, 0.9);
            rod(g, steel, 1.3, `M.6 -1.6Q${far * 0.8} ${-1.6 - 3.4 * up} ${far + 0.8} ${-0.6 * up}`, 0.9);
          });
        });
        snores(g, x - size * (OPEN_HAND[0] + PERCH) - 14, FLOOR + size * OPEN_HAND[1] - 31, t);
        // Where its lens is.
        const lens: Place = [x - size * (hip[0] + 2.4 * Math.cos(tip) + 12.2 * Math.sin(tip)), FLOOR + size * (hip[1] + 2.4 * Math.sin(tip) - 12.2 * Math.cos(tip))];
        const sits = isAway > 0 ? round : [SITS_AT[0] - 0.5 * momentOf(u, [2, 7.4, 14.6], 0.4, 0.2), SITS_AT[1]];
        fly(g, lens[0] + sits[0] + isAway * Math.sin(t * 13), lens[1] + sits[1] + isAway * Math.cos(t * 11), isAway, t);
      },
    },
  };
};
