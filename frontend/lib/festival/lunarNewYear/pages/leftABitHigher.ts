import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { elbow } from "../../joints";
import { people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";
import { shapesOf, type Sign } from "./signs";

const [FATHER, LEFT, RIGHT, DAUGHTER, STOOL] = [14, 36, 112, 76, 18];
/** Half an arm of the father, who is 66 high, and of the daughter, who is 48. */
const HALF = { father: 12.8, daughter: 10.4 } as const;
/** Where the daughter has her torch, from her own feet, and which way it points: at the paper. */
const [TORCH, POINTS]: [Place, number] = [[-6, -16], 0.86];
/** The strips of paper: how high their upper edge is, how wide and how long they are. The first line of the couplet hangs at the right, for one reads from there. */
const [EDGE, WIDE, LONG] = [-79, 11.4, 56];
const [FIRST, SECOND] = [["one", "first", "again", "begins"], ["myriad", "shapes", "changes", "fresh"]] as const;
/** How far the left corner is up at a second of the round: too low, too high, a little too low, right. Then the paste gives way, and all begins again. */
const TILTS = [[0, -0.15], [2.6, -0.15], [4, 0.1], [7.2, 0.1], [8.4, -0.045], [9.8, -0.045], [10.6, 0], [15.8, 0], [16.2, -0.18], [16.5, -0.13], [16.8, -0.15], [20, -0.15]] as const;
const ROUND = 20;
/** The neighbours' houses along the lane, each a little further off: its middle, its size, and whether one sees its gate or its gable. */
const LANE = [[178, 1.06, "gate"], [-44, 0.94, "gate"], [-103, 0.8, "gable"], [-151, 0.68, "gate"], [-194, 0.57, "gate"], [-231, 0.48, "gable"], [-262, 0.4, "gate"], [-288, 0.33, "gate"]] as const;
/** The hook on the gable of the neighbours, and the lantern that sways on it. */
const HOOK = [-85, -44] as const;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Changelog: the couplet for the new year is pasted up beside the door. "Left a bit higher. No, too high! Yes. Now!" Then the paste gives way. */
export const leftABitHigher: MakeOwnPage = (look) => {
  const { light } = look;
  const { court, pick, dye, red, gold, lamp, burns, shed, wood } = quietCourt(look);
  const { skins, head, arm, dark } = people(pick);
  const post = pick("#dccfc4", "#4a4043");
  const [leaf, leafDark] = [pick("#4d7f80", "#3c6467"), pick("#3a6769", "#2f5154")];

  const { pale, near, hint, window, behind } = farAway(look, { day: [96, 104, 132], night: [150, 168, 212] });
  /** The lane goes on behind: gate after gate, smaller and smaller, each with its red paper up already. */
  const lane = (g: Pen) => {
    for (const [x, size, kind] of [...LANE].reverse()) at(g, x, 0, 0, size, () => {
      if (kind === "gable") {
        fill(g, pale, "M-30 0 V-50 h9 v-8 h11 v-8 h20 v8 h11 v8 h9 V0 Z");
        fill(g, near, "M-32 -50 h13 v3 h-13 Z M-22 -58 h13 v3 h-13 Z M-12 -66 h24 v3 h-24 Z M9 -58 h13 v3 h-13 Z M19 -50 h13 v3 h-13 Z M-5 -40 h10 v11 h-10 Z");
        if (burns) fill(g, window(lamp, 0.42), "M-5 -40 h10 v11 h-10 Z");
        return;
      }
      fill(g, pale, "M-32 0 V-42 H32 V0 Z");
      fill(g, near, "M-40 -45 C-30 -46 -24 -49 -20 -56 H20 C24 -49 30 -46 40 -45 L38 -40 H-38 Z M-22 -57.4 h44 v2.6 h-44 Z M-10 0 V-30 H10 V0 Z");
      fill(g, hint(red, 0.36), "M-15.6 -28 h3.6 v20 h-3.6 Z M12 -28 h3.6 v20 h-3.6 Z M-8 -34.6 h16 v3 h-16 Z");
    });
  };

  const paper = (g: Pen, signs: readonly Sign[]) => {
    fill(g, dye(red), `M0 0 h${-WIDE} v${LONG} h${WIDE} Z`);
    signs.forEach((sign, i) => at(g, -WIDE / 2, 8 + i * 13.3, 0, 0.09, () => {
      for (const path of shapesOf(sign)) fill(g, dye(gold), path);
    }));
  };
  /** The animal of the year, cut out of red paper. */
  const goat = (g: Pen) => {
    line(g, dye(red), 1.3, "M-9.6 0 a9.6 9.6 0 1 0 19.2 0 a9.6 9.6 0 1 0 -19.2 0");
    fill(g, dye(red), "M-6 6 C-6.6 2.6 -6.4 -.4 -3.6 -1 C-1.6 -1.4 .4 -1 1.6 -1.6 C2.4 -3 2.6 -4.4 3.2 -5 C4.4 -5.6 5.4 -4.6 7.4 -2.6 C7.4 -1.8 6.6 -1.4 5.6 -1.6 L5.2 1.6 L4 -.8 C4.4 1.6 4.2 3.6 4.2 6 H2.8 L2.2 2.6 C.6 3.2 -1.4 3.2 -2.8 2.6 L-4.4 6 Z");
    line(g, dye(red), 1.4, "M3.6 -4.8 C2.8 -8 -1.4 -8.4 -2.8 -4.6 M-5.8 .4 l-1.2 -1.8");
  };
  const door = (g: Pen) => {
    fill(g, leaf, `M${LEFT} 0 V-83 H${RIGHT} V0 Z`);
    const middle = (LEFT + RIGHT) / 2;
    line(g, leafDark, 1.2, `M${middle} 0 V-83`);
    for (const side of [-1, 1]) {
      line(g, leafDark, 1, `M${middle + side * 6} -8 h${side * 21} v-28 h${side * -21} Z`);
      line(g, dye(gold), 1.3, `M${middle + side * 4} -52 m-2.2 0 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0`);
      at(g, middle + side * 17, -66, 0, 1, () => {
        g.scale(-side, 1);
        goat(g);
      });
    }
    fill(g, post, `M${LEFT - 5} 1 V-85 h9 V1 Z M${RIGHT - 4} 1 V-85 h9 V1 Z M${LEFT - 11} -89 H${RIGHT + 11} v6 H${LEFT - 11} Z`);
    // Good fortune over the door has its place already.
    at(g, middle, -82.4, 0, 1, () => {
      fill(g, dye(red), "M0 -11.4 L11.4 0 L0 11.4 L-11.4 0 Z");
      line(g, dye(gold), 0.7, "M0 -9.6 L9.6 0 L0 9.6 L-9.6 0 Z");
      at(g, 0, 0, 0, 0.1, () => {
        for (const path of shapesOf("luck")) fill(g, dye(gold), path);
      });
    });
    at(g, RIGHT + 0.5 + WIDE / 2, EDGE, 0, 1, () => paper(g, FIRST));
  };
  const stool = (g: Pen) => {
    line(g, wood, 2.2, `M${FATHER - 9} 0 L${FATHER - 6} ${-STOOL + 2} M${FATHER + 9} 0 L${FATHER + 6} ${-STOOL + 2} M${FATHER - 7} -7 H${FATHER + 7}`);
    line(g, pick("#a9744a", "#836253"), 3.4, `M${FATHER - 10} ${-STOOL + 1.4} H${FATHER + 10}`);
  };
  /** The father, 66 high, turned to the right. His hands lie flat on the paper, which leans by `tilt`, one at the top of its edge and one lower down; or they are on his hips when he is `proud`. */
  const father = (g: Pen, hands: readonly [Place, Place], tilt: number, proud: number, stretches: number, gaze: Place, laughs: number, says: number, open: number, breath: number) => {
    const [knit, knitDark] = [pick("#c07a3e", "#ab7145"), pick("#9c5f2d", "#895735")];
    fill(g, dark, "M-7 0 v-1.6 q.4 -2.4 3.4 -2.4 h2 q3 .2 3.4 4 Z M.6 0 v-1.6 q.4 -2.4 3.4 -2.4 h2 q3 .2 3.4 4 Z");
    at(g, 0, -1.6 * stretches, 0, 1, () => {
      fill(g, pick("#4a5f8c", "#54678f"), `M-7.4 -25 H7.8 L7 ${-2 + stretches} H1.4 L.2 -16 L-.8 ${-2 + stretches} H-6.4 Z`);
      const hold = (hand: Place, hip: Place): Place => [hand[0] + (hip[0] - hand[0]) * proud, hand[1] + (hip[1] - hand[1]) * proud];
      // Between his hip and the paper the far arm swings out until it is straight: then nobody sees on which side its elbow is.
      const swings = 66 * proud * (1 - proud);
      const [[farX, farY], near] = [hold(hands[0], [11, -25]), hold(hands[1], [-8, -25])];
      const far: Place = [farX + swings, farY];
      const flat = ([x, y]: Place) => oval(g, skins.warm.skin, x, y, 2.7 - 0.2 * (1 - proud), 2.7 + 1.1 * (1 - proud), tilt * (1 - proud));
      arm(g, knitDark, 6.4, skins.warm, [5.4, -42.6], elbow([5.4, -42.6], far, HALF.father, [1, 0]), far);
      flat(far);
      fill(g, knit, `M-9.6 -22 C${-11.2 - breath * 0.4} -32 -10.6 -43 -4 -46 Q0 -47.6 4.4 -46 C10 -43 ${11.4 + breath * 0.4} -32 10 -22 Q0 -19.6 -9.6 -22 Z`);
      line(g, knitDark, 1.6, "M-9 -22 Q0 -19.8 9.4 -22");
      at(g, 1.8 * proud - 0.8, -46.6, 0, 1, () => head(g, { skin: skins.warm, hair: "short", ink: pick("#3a3038", "#4a4250"), glasses: pick("#5a4a50", "#5b4c54") }, { gaze, laughs, says, open, brows: says }));
      // Its edge is darker, so that one can follow it over the jumper.
      const shoulder: Place = [-1.6 - 3.2 * proud, -41];
      const joint = elbow(shoulder, near, HALF.father, [-0.6 * proud, 1 - 0.8 * proud]);
      arm(g, knitDark, 8, skins.warm, shoulder, joint, near);
      arm(g, pick("#d08c4d", "#ba8054"), 6.4, skins.warm, shoulder, joint, near);
      flat(near);
    });
  };
  /** The daughter, 48 high, who looks up to the left; her `shows` is how high her hand is. */
  const daughter = (g: Pen, shows: Place, gaze: Place, laughs: number, open: number, hops: number, breath: number) => {
    const [down, downDark] = [pick("#e0708c", "#c76880"), pick("#c25673", "#a9536a")];
    at(g, 0, -hops, 0, 1, () => {
      fill(g, pick("#4a4656", "#5a5870"), "M-6.4 -13 H6.4 V-2 H1 L0 -8 L-1 -2 H-6.4 Z");
      fill(g, pick("#f1e6d2", "#cfc3ae"), "M-8 1 v-1.6 q.4 -2.6 3.6 -2.6 q3.4 0 3.6 2.6 v1.6 Z M0 1 v-1.6 q.4 -2.6 3.6 -2.6 q3 0 3.4 2.6 v1.6 Z");
      arm(g, downDark, 6, skins.warm, [-4, -25], elbow([-4, -25], [shows[0], -24 + shows[1]], HALF.daughter, [-0.8, 1]), [shows[0], -24 + shows[1]]);
      fill(g, down, `M-9 -10 C${-11 - breath * 0.4} -18 -9 -27 -3 -28.4 H3.4 C9 -27 ${11 + breath * 0.4} -18 9.4 -10 Q0 -7 -9 -10 Z`);
      line(g, downDark, 0.9, "M-9.8 -21 Q0 -18.4 10 -21 M-10 -15 Q0 -12.4 10 -15");
      at(g, -0.6, -28.6, 0, 1, () => head(g, { skin: skins.warm, hair: "tail", ink: pick("#3a3038", "#4a4250") }, { gaze, laughs, open }));
      const other = burns ? TORCH : ([6.4, -11.4] as const);
      const otherJoint = elbow([6, -24], other, HALF.daughter, burns ? [0.4, 1] : [1, 0]);
      arm(g, downDark, 7.2, skins.warm, [6, -24], otherJoint, other);
      arm(g, pick("#ea8ba3", "#d57f95"), 5.8, skins.warm, [6, -24], otherJoint, other);
      if (burns) {
        at(g, ...TORCH, POINTS, 1, () => {
          line(g, pick("#6d7386", "#8f93a4"), 3, "M-1 0 H-5");
          oval(g, pick("#ffcf74", "#fff3d0"), -7, 0, 1.2, 2.2);
        });
      }
    });
  };

  /** Where her torch shines: a round spot on the paper, and on its way there hardly anything. */
  const patch = (g: Pen) => {
    const spot = g.createRadialGradient(-WIDE / 2, 26, 2, -WIDE / 2, 26, 27);
    for (const [share, alpha] of [[0, 0.5], [0.5, 0.34], [1, 0]] as const) spot.addColorStop(share, `rgba(255,226,160,${alpha})`);
    g.fillStyle = spot;
    g.fillRect(-WIDE, 0, WIDE, LONG);
  };
  /** The light comes out of the front of the torch, also while she hops. */
  const ray = (g: Pen, wide: number, hops: number) => {
    const [x, y] = [DAUGHTER + TORCH[0] - 7 * Math.cos(POINTS), TORCH[1] - 7 * Math.sin(POINTS) - hops];
    const [px, py] = [2 * Math.sin(POINTS), -2 * Math.cos(POINTS)];
    const thins = g.createLinearGradient(x, y, LEFT + 6, -48);
    thins.addColorStop(0, `rgba(${lamp},.12)`);
    thins.addColorStop(1, `rgba(${lamp},0)`);
    fill(g, thins, `M${x + px} ${y + py} L${LEFT + 4 + 11 * wide} ${-50 - 17 * wide} L${LEFT + 4 - 11 * wide} ${-50 + 17 * wide} L${x - px} ${y - py} Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => lane(g));
        court(g, { end: "open" });
        door(g);
        stool(g);
        // The pot of paste.
        fill(g, pick("#e9e4da", "#b9b3aa"), "M29 1 L27.8 -7 H38.2 L37 1 Z");
        line(g, wood, 1.5, "M35 -7 L39 -14");
        line(g, pick("#c9c2b4", "#99938b"), 1, "M27.8 -7 H38.2");
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        const next = TILTS.findIndex(([when]) => when > s);
        const [[from, a], [to, b]] = [TILTS[next - 1], TILTS[next]];
        const tilt = a + (b - a) * smooth((s - from) / (to - from));
        const breath = Math.sin(beat * 15);
        const proud = between(s, 11, 16.9, 0.8);
        const isRight = between(s, 10.8, 15.8, 0.4);
        const slips = between(s, 15.9, 17.6, 0.2);
        const corner = LEFT + WIDE / 2 - 0.4;
        /** A place on the paper, so `far` below its upper edge and `aside` from its left one, seen from the stool. */
        const onPaper = (far: number, aside: number): Place => [corner - Math.cos(tilt) * (WIDE - aside) - Math.sin(tilt) * far - FATHER, EDGE - Math.sin(tilt) * (WIDE - aside) + Math.cos(tilt) * far + STOOL];
        line(g, near, 1.2, `M${HOOK[0] - 2} ${HOOK[1]} h11`);
        at(g, HOOK[0] + 8, HOOK[1], 0.16 * Math.sin(beat * 9), 1, () => {
          line(g, near, 0.8, "M0 0 v5 M0 13 v5");
          oval(g, burns ? window(lamp, 0.4) : hint(red, 0.36), 0, 9.4, 4.6, 4.2);
        });
        if (!light) shed(g, LEFT, -53, 40, 0.5 + 0.02 * breath);
        at(g, corner, EDGE, tilt, 1, () => {
          paper(g, SECOND);
          if (!light) patch(g);
        });
        const asks = between(s, 4.6, 6.6, 0.5) + between(s, 9, 10, 0.4);
        at(g, FATHER, -STOOL, 0, 1, () => father(g, [onPaper(2.8, 4.6), onPaper(24, 1.4)], tilt, proud, Math.max(0, between(s, 2.4, 5, 0.8)), [1 - 0.1 * asks, -0.7 + 1.7 * Math.min(1, asks) + 0.7 * isRight + 0.4 * proud - 1 * slips], isRight * 0.8, slips, blinks(t, 7), breath));
        // Up with it; down with it; so it is right!
        const up = between(s, -1, 3.4) + smooth((s - 18.6) / 0.8);
        const down = between(s, 4.6, 8, 0.6);
        const waves = Math.sin((s / ROUND) * 16 * TAU);
        const shows: Place = [-14.6 - 2.4 * up + 3 * isRight, -11 * up + (up * 4 + down * 2.6) * waves + -6 * (1 - up) - 14 * isRight];
        const hops = 2.4 * isRight * Math.abs(Math.sin((s - 11) * 4)) * between(s, 11, 14.4, 0.4);
        // Behind her raised arm, which would turn red in it.
        if (!light) for (const wide of [0.25, 0.5, 0.75, 1]) ray(g, wide, hops);
        at(g, DAUGHTER, 0, 0, 1, () => daughter(g, shows, [-1, -0.9 + 0.3 * isRight], Math.max(isRight, 0.6 * slips, 0.35 * (up + down)), blinks(t, 14), hops, breath));
        if (light) shed(g, DAUGHTER - 14, -20 - hops, 12, 0.9);
      },
    },
  };
};
