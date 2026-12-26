import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { elbow } from "../../joints";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Who } from "./onBoard";

/** One comes every five seconds, but every fourth one stays away. The minute begins when the first of them is right behind the barrier. */
const [ROUND, EVERY, BEGINS] = [20, 5, 3.7];
/** How fast they walk, and where they come from and go to. The first one of a round has been on its way so long when the round begins. */
const [PACE, FROM, TO, ON_ITS_WAY] = [44, -430, 262, 6.6];
/** The barrier: where it turns, how high up, and how far to the right it reaches. */
const [HINGE, BAR, REACHES] = [-58, FLOOR - 17, 142];
/** In a round: the last one is past the barrier, and the next one comes round the corner. */
const [CLEAR, NEXT] = [16.9, 20.6];
const SIZE = 0.9;
/** Where the postman waits, and the parcel behind him that has to go across as well. */
const WAITS = 157;
const PARCEL = { from: 131, to: 189, top: -61 };

/** Follow: the barrier is down, for an ant goes by, as high as a horse, with a grain of sugar. And there is another one. And another one. */
export const andAnotherOne: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, person, faces, often, pale, near, behind, paper, white, pick } = onBoard(look);
  const postman: Who = { size: SIZE, head: faces.grey, coat: ink.blue, legs: ink.slate };
  const [body, bodyDark, bodyLight, eye] = [pick("#9c5a46", "#a26a56"), pick("#74402f", "#754a3c"), pick("#c98a70", "#c69078"), pick("#2c2024", "#15131a")];
  const [sugar, sugarDark, sugarRim] = [pick("#ffffff", "#d3d9de"), pick("#dfe8ee", "#a4b0ba"), pick("#9fb2c0", "#77848f")];
  const [yellow, cotton] = [wash([240, 196, 80], 0.95, 0.8), pick("#ffffff", "#d5d4d0")];
  const [card, cardDark] = [wash([214, 174, 126], 0.95, 0.72), wash([188, 146, 100], 0.95, 0.6)];

  /** A grain of sugar, `s` large: clear, with corners. */
  const grain = (g: Pen, s: number, turn: number) => at(g, 0, 0, turn, s, () => {
    plate(g, sugar, "M-9 -5L-2 -10L9 -7L10 4L3 10L-8 7Z", 0.1);
    fill(g, sugarDark, "M-9 -5L-1 -2L1 10L3 10L-8 7ZM9 -7L10 4L3 10L1 10L-1 -2Z");
    fill(g, sugar, "M9 -7L10 4L4 8L-1 -2Z");
    line(g, sugarRim, 0.9, "M-9 -5L-2 -10L9 -7L10 4L3 10L-8 7ZM-9 -5L-1 -2L9 -7M-1 -2L1.6 9.6");
    line(g, light ? "#ffffff" : "rgba(255,255,255,.7)", 1, "M-5.4 -5.4L-2 -7.8");
  });

  /** An ant that walks to the left, its middle at 0, 0; the pen is turned round for one that goes to the right. `far` is how far it has gone. */
  const ant = (g: Pen, far: number, load: number) => {
    const bobs = 0.5 * Math.sin((far / 8) * TAU);
    const ground = 18.4;
    const leg = (i: number, isNear: boolean) => {
      const turn = (far / 16) * TAU + (i % 2 ? Math.PI : 0) + (isNear ? 0 : Math.PI);
      const root: Place = [-4 + 5 * i, 2 + bobs];
      const foot: Place = [-15 + 14 * i - 4 * Math.cos(turn), ground - 4 * Math.max(0, Math.sin(turn)) - (isNear ? 0 : 1.6)];
      const knee = elbow(root, foot, 12.4, [i ? 0.7 : -1, -1]);
      line(g, isNear ? body : bodyDark, 2.3, `M${root}L${knee}L${foot}`);
      line(g, isNear ? body : bodyDark, 1.9, `M${foot}l-3.4 .6`);
    };
    for (const i of [0, 1, 2]) leg(i, false);
    g.save();
    g.translate(0, bobs);
    // From behind to the front: what it ate, its waist, its chest and its head.
    plate(g, body, "M10 -1C11 -9 22 -13 30 -8C37 -3 36 6 28 8.4C20 10.6 11 7 10 -1Z", 0.8);
    line(g, bodyDark, 1, "M18.6 -9.6Q15.6 -1 18.6 7.6M25.6 -10Q23.6 -1 25.6 8.8");
    line(g, bodyLight, 1.7, "M27.4 -6.6Q31.4 -4.4 32 -1");
    oval(g, bodyDark, 8.6, 0.4, 2.8, 3);
    plate(g, body, "M-8 -1C-8 -6 -2 -7.6 3 -5.6C8 -3.6 8 3.4 3 4.8C-3 6 -8 4 -8 -1Z", 0.8);
    line(g, bodyLight, 1.3, "M-3 -3.8Q0 -4.6 3 -3");
    for (const side of [0, 1]) line(g, side ? body : bodyDark, 1.4, `M-17 -10L${-21 - side * 2} ${-19 + 1.2 * Math.sin((far / 22) * TAU + side)}L${-31 + side * 2} ${-19 + side * 2 + 1.6 * Math.sin((far / 22) * TAU + side)}`);
    at(g, -24, -17.6 - 6.4 * load, 0, 1, () => grain(g, load, 0.1 * Math.sin((far / 32) * TAU)));
    plate(g, body, "M-26.6 -3C-27 -9.6 -21 -13 -15 -11.6C-9 -10 -7.4 -4 -10 0C-13 4 -24 5 -26.6 -3Z", 0.8);
    line(g, bodyDark, 1.7, "M-25 -8Q-30.4 -10 -29.6 -14.4M-24 -9Q-26 -11 -25 -14");
    oval(g, white, -20, -5.6, 3, 3.3);
    oval(g, eye, -20.8, -5.6, 1.9, 2.3);
    oval(g, "#ffffff", -20.2, -6.6, 0.7);
    line(g, eye, 0.8, "M-24 -.6q2.4 2 5 .8");
    g.restore();
    for (const i of [0, 1, 2]) leg(i, true);
  };
  const LUMPS = "M-292 -5V-58Q-292 -63 -287 -64L-262 -78Q-258 -80 -254 -78L-190 -66Q-185 -65 -185 -60V-5Z";

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // White mountains: two lumps of sugar, and a line of ants that comes down from them.
          fill(g, pale, LUMPS);
          fill(g, near, "M-292 -58Q-292 -63 -287 -64L-215 -52Q-210 -51 -210 -46V-5H-292Z");
          fill(g, pale, "M-166 -5V-36Q-166 -40 -162 -41L-140 -52Q-137 -53 -133 -52L-112 -47L-104 -38L-94 -34V-5Z");
          fill(g, near, "M-166 -36Q-166 -40 -162 -41L-122 -34L-118 -28V-5H-166Z");
          for (const [x, y] of [[-278, -46], [-262, -30], [-240, -44], [-226, -22], [-272, -14], [-246, -12], [-152, -28], [-138, -16], [-128, -26]] as const) fill(g, pale, `M${x} ${y}l4 -3l4 2l-1 4l-5 1Z`);
          fill(g, pale, "M-62 -5l3 -9l12 -3l7 6l-2 6ZM176 -5l4 -14l15 -5l12 8l-1 11Z");
          rays(g, [[-130, 21], [36, 14], [170, 17]]);
        });
        board(g, 37);
      },
      moves: (g, t) => {
        behind(g, () => {
          // They go all the way up there, and all the way down again.
          g.save();
          g.lineCap = "round";
          g.setLineDash([1.6, 5.4]);
          g.lineDashOffset = -7 * ((t * 0.7) % 1);
          line(g, tone(light ? 0.44 : 0.36, light ? [92, 62, 56] : [190, 150, 136]), 2, "M-226 -73C-236 -60 -214 -56 -218 -44S-232 -26 -204 -18S-178 -6 -158 -7H-70");
          g.restore();
        });

        const u = (t + BEGINS) % ROUND;
        // The ants, on the far side of the barrier.
        for (let i = -4; i < 16; i++) {
          const slot = ((i % 4) + 4) % 4;
          const x = FROM + PACE * (t + BEGINS + ON_ITS_WAY - i * EVERY);
          if (slot === 3 || x < FROM || x > TO) continue;
          g.globalAlpha = smooth((x - FROM) / 70);
          const s = [1, 0.94, 0.84][slot];
          oval(g, tone(light ? 0.14 : 0.45, light ? ink.slate : [6, 9, 12]), x - 4, FLOOR - 3.6, 26 * s, 1.9);
          at(g, x, FLOOR - 4 - 18.4 * s, 0, s, () => {
            g.scale(-1, 1);
            ant(g, (x - FROM) / s, [0.86, 0.7, 1.1][slot]);
          });
          g.globalAlpha = 1;
        }

        // A gap: the barrier goes up by the breadth of a hand, and comes down.
        const opens = smooth((u - CLEAR - 0.3) / 1.1) * (1 - smooth((u - NEXT + 0.5) / 0.6)) + (u < 1 ? 1 - smooth((u + ROUND - NEXT + 0.5) / 0.6) : 0);
        const lift = -0.075 * opens - 0.006 * momentOf(u, [0.4], 0.2, 0.15) * often(t, 200);
        for (const x of [HINGE, REACHES - 40]) {
          plate(g, wash(ink.slate, 0.9, 0.76), `M${x - 3} ${FLOOR + 2}V${BAR - 5}H${x + 3}V${FLOOR + 2}Z`, 0.7);
          plate(g, wash(ink.slate, 0.9, 0.76), `M${x - 6} ${FLOOR + 3.4}h12v-2.6h-12Z`, 0.7);
        }
        line(g, wash(ink.slate, 1, 0.76), 1.6, `M${REACHES - 43} ${BAR - 5}v3.4M${REACHES - 37} ${BAR - 5}v3.4`);
        at(g, HINGE, BAR, lift, 1, () => {
          const long = REACHES - 32 - HINGE;
          rod(g, wash(ink.sky, 0.95, 0.9), 3.4, `M-24 0H${long}`);
          for (let x = 14; x < long - 20; x += 30) fill(g, wash(ink.red, 0.9, 0.8), `M${x} -1.7h13v3.4h-13Z`);
          for (const [x, side] of [[-22, -1], [long - 4, 1]] as const) at(g, x, 0, 0, 1, () => {
            g.scale(side, 1);
            plate(g, cotton, "M-7 -2.4Q0 -6.6 10 -6.4Q20 -6 21 0Q20 6 10 6.4Q0 6.6 -7 2.4Z", 0.8);
            line(g, sugarRim, 0.7, "M-1 -2.6Q5 -4.8 11 -3.8M2 .8Q9 -.6 16 .6M-2 3Q4 4.8 10 4M14 -3.4l3 1M12 3l4 -.6");
          });
          oval(g, rim, 0, 0, 2.6);
        });
        // Its lamp says the same.
        const [lx, ly] = [REACHES - 40, BAR - 12];
        shine(g, lx, ly - 4, 40, 1, FLOOR);
        rod(g, wash(ink.slate, 0.9, 0.76), 1.4, `M${lx} ${BAR - 5}V${ly}`);
        plate(g, glass(tone(0.24, ink.yellow), `rgb(${ink.lamp})`), `M${lx - 4} ${ly}V${ly - 6}Q${lx - 4} ${ly - 10.4} ${lx} ${ly - 10.4}Q${lx + 4} ${ly - 10.4} ${lx + 4} ${ly - 6}V${ly}Z`, 0.8);
        rod(g, wash(ink.slate, 0.9, 0.76), 1.2, `M${lx - 4.4} ${ly}H${lx + 4.4}`);

        // A parcel, larger than he is: the ants go by behind it.
        const { from: left, to: right, top } = PARCEL;
        oval(g, tone(light ? 0.14 : 0.45, light ? ink.slate : [6, 9, 12]), (left + right) / 2, FLOOR + 1.4, 34, 2);
        plate(g, card, `M${left} ${top}H${right}V${FLOOR + 1}H${left}Z`, 0.9);
        fill(g, cardDark, `M${left + 0.5} ${top + 0.5}H${right - 0.5}V${top + 5}H${left + 0.5}Z`);
        rod(g, wash(ink.red, 0.9, 0.8), 1.4, `M${left} ${top + 12}H${right}M${right - 15} ${top}V${FLOOR + 1}`);
        rod(g, wash(ink.red, 0.9, 0.8), 1.4, `M${right - 15} ${top - 0.6}q-9 -8 -10 -2.4t10 2.4q9 -8 10 -2.4t-10 2.4`);
        plate(g, paper, `M${left + 7} ${top + 17}h15v10h-15Z`, 0.6);
        line(g, rim, 0.7, `M${left + 9.4} ${top + 20.4}h6M${left + 9.4} ${top + 23.4}h4`);
        fill(g, wash(ink.red, 0.9, 0.8), `M${left + 17.6} ${top + 18.6}h3v3.6h-3Z`);

        // Who has to go on, and cannot. He has unpacked his bread.
        const v = u < 4 ? u + ROUND : u;
        const stands = smooth((v - CLEAR - 0.5) / 0.7) * (1 - smooth((v - NEXT - 1) / 0.8));
        const sighs = momentOf(v, [NEXT], 1.5, 0.3);
        const bites = momentOf(u, [3.4, 7.4, 11.4, 14.9], 0.7, 0.35) * (1 - stands);
        const chews = momentOf(u, [4.4, 8.4, 12.4], 2, 0.2) * Math.abs(often(t, 90)) * (1 - stands);
        /** Where he looks: after them, and whether there is another one. */
        const looks = -0.8 + 1.6 * momentOf(v, [CLEAR - 0.8], 2.4, 0.4);
        const packed = smooth((v - CLEAR - 0.1) / 0.5) * (1 - smooth((v - NEXT - 1.9) / 0.5));
        const hips: Place = mix([0, -15.6], [-2, -14], stands);
        const bagAt = mix([WAITS + 3, FLOOR + 0.6], [WAITS + 16, FLOOR - 9], stands);
        const [lean, tilt] = [-0.04 - 0.05 * bites + 0.05 * sighs, 0.08 * sighs];
        // He sits on his bag, and there are letters in it.
        if (stands > 0.02) line(g, wash([190, 146, 52], 0.95, 0.7), 1.6, `M${bagAt[0] - 11} ${bagAt[1] - 12}Q${WAITS + 9} ${FLOOR - 26} ${WAITS + 4} ${FLOOR - 26 * SIZE - 3 * stands}M${bagAt[0] + 11} ${bagAt[1] - 12}Q${WAITS + 13} ${FLOOR - 26} ${WAITS + 4} ${FLOOR - 26 * SIZE - 3 * stands}`);
        plate(g, yellow, `M${bagAt[0] - 14} ${bagAt[1]}Q${bagAt[0] - 16} ${bagAt[1] - 11} ${bagAt[0] - 12} ${bagAt[1] - 13}H${bagAt[0] + 12}Q${bagAt[0] + 16} ${bagAt[1] - 11} ${bagAt[0] + 14} ${bagAt[1]}Z`, 0.8);
        plate(g, paper, `M${bagAt[0] + 5} ${bagAt[1] - 12}l2 -7l9 2.4l-1.6 6.6Z`, 0.6);
        const legs: readonly [Place, Place] = [mix([-10, 0], [-5.6, 0], stands), mix([-7, 0], [1.6, 0], stands)];
        person(g, WAITS, FLOOR, postman, {
          hips, feet: legs, knees: [-1, -0.4 + 0.4 * stands], way: -1, lean, tilt,
          hands: [mix(mix([-10.4, -21], [-4.6, -33.4], bites), [-9.6, -15], stands), mix([-2, -20], [14.4, -19], stands)], elbows: [[-0.4, 1], [1, 0.4]],
          mood: {
            gaze: [looks, -0.3 * bites], open: blinks(t, 2) * (1 - 0.8 * sighs), laughs: 0.4 * stands * (1 - sighs), says: 0.7 * bites,
            fullCheek: 1.4 * chews, brows: 0.8 * stands,
          },
        }, ([hand]) => {
          // Bread with cheese between.
          if (packed > 0.97) return;
          at(g, hand[0] - 1.6, hand[1] - 1.4, -0.3, 1 - packed, () => {
            plate(g, wash([222, 172, 108], 0.96, 0.8), "M-5.4 -.8Q-5 -4 0 -4T5.4 -.8Z", 0.7);
            fill(g, wash(ink.yellow, 1, 0.84), "M-6 -.8H6V.6H-6Z");
            plate(g, wash([222, 172, 108], 0.96, 0.8), "M-5.4 .6H5.4V2.8H-5.4Z", 0.7);
          });
        });
        plate(g, white, `M${bagAt[0] - 1} ${bagAt[1] - 9.4}h10v6.4h-10Z`, 0.6);
        line(g, rim, 0.6, `M${bagAt[0] - 1} ${bagAt[1] - 9.4}l5 3.6l5 -3.6`);
        // His cap.
        at(g, WAITS + SIZE * (hips[0] + 18.2 * Math.sin(lean)), FLOOR + SIZE * (hips[1] - 18.2 * Math.cos(lean)), lean + tilt, SIZE, () => {
          const x = 2.4 * looks;
          plate(g, wash(ink.blue, 1, 0.8), `M-9.4 -14.6Q-12 -21 -5 -22.6Q0 -24 5 -22.6Q12 -21 9.4 -14.6Q0 -17.4 -9.4 -14.6Z`, 0.7);
          fill(g, wash(ink.slate, 1, 0.9), `M${x - 7.4} -14.6Q${x} -17.6 ${x + 7.4} -14.6Q${x + 6} -11.6 ${x} -12Q${x - 6} -11.6 ${x - 7.4} -14.6Z`);
          oval(g, yellow, x * 0.8, -18.6, 1.7);
        });
      },
    },
  };
};
