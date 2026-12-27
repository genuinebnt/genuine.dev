import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import { mix, people, type Mood, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietCourt } from "./quietCourt";

/** The middle of the plate, and the table it stands on. What is drawn for a large table is `DISH` as large here, so that two can sit at it. */
const [FISH, PLATE, TABLE, DISH] = [74, -46, -27, 0.6];
/** The seats of the two, the hip each of them leans from, and how long half an arm of theirs is. The uncle would stand 81 high, the girl 61. */
const GIRL = { x: 25, hip: -26, shoulder: [3, -17], half: 13.6 } as const;
const UNCLE = { x: 125, hip: -20, shoulder: [-8, -25], half: 17.4 } as const;
/** From the tips of a pair of chopsticks to the hand. */
const HOLDS = 21;
/** Where the tips of his chopsticks are, second for second, and how steeply he holds them: twice in a round they come near the fish, and twice there is a tap. The hand is always lower than the tips, so that nothing points at his face. */
const CREEPS = [[0, 80, -60.4, -0.5], [2.4, 75, -56.4, -0.42], [2.75, 77.4, -53.4, -0.5], [3.7, 87, -66, -0.9], [7.6, 87, -65, -0.9], [8.8, 83, -62, -0.64], [12.4, 76, -56.6, -0.44], [12.75, 78, -53.4, -0.52], [13.8, 87, -66, -0.9], [16.4, 87, -65, -0.9], [20, 80, -60.4, -0.5]] as const;
/** And those of her pair: they wait in the air, and come down on his. */
const GUARDS = [[0, 60, -64, -0.8], [2, 61, -68, -0.7], [2.5, 77, -57, -0.4], [2.8, 75.6, -60, -0.46], [4.4, 58, -62.6, -0.9], [11.5, 59, -63, -0.9], [12, 61, -68, -0.7], [12.5, 77.6, -57, -0.4], [12.8, 75.6, -60, -0.46], [14.6, 58, -62.6, -0.9], [20, 60, -64, -0.8]] as const;
type Way = readonly (readonly [when: number, x: number, y: number, slope: number])[];
const ROUND = 20;
const wayOf = (way: Way, s: number): readonly [tip: Place, slope: number] => {
  const next = way.findIndex(([when]) => when > s);
  const [[from, x, y, slope], [to, u, v, turn]] = [way[next - 1], way[next]];
  const k = smooth((s - from) / (to - from));
  return [mix([x, y], [u, v], k), slope + (turn - slope) * k];
};

/** The middle of the round window, and the bamboo in it: where, how far it leans, how thick. */
const MOON = [-122, -50] as const;
const STEMS = [[-146, -0.06, 3], [-131, 0.05, 3.8], [-101, 0.09, 3.2]] as const;

/** One topic: the fish of the last evening is not eaten up, so that something is left over every year. Uncle knows that. His chopsticks come too near to it all the same, and get a tap: his niece need not even look. */
export const notTheLastBite: MakeOwnPage = (look) => {
  const { light } = look;
  const { court, pick, dye, red, deep, gold, burns, shed } = quietCourt(look);
  const { skins, head } = people(pick);
  const { pale, near, hint, dusk, behind } = farAway(look, { day: [98, 126, 106], night: [156, 186, 166] });
  const [china, rim] = [pick("#fffdf8", "#e8e2d8"), pick("#4a78a8", "#5d86ad")];
  const [table, tableDark] = [pick("#8a4a3a", "#6e443c"), pick("#6f382c", "#57352f")];

  const fish = (g: Pen) => at(g, FISH, PLATE - 9, 0, 1, () => {
    const [skin, back, bone] = [pick("#d9853f", "#c97f45"), pick("#b0602a", "#a05c34"), pick("#f7ead0", "#e2d3b6")];
    fill(g, skin, "M-41 2 C-37 -9 -24 -14.6 -9 -14.6 C9 -14.6 22 -9 31 -2.6 L44 -13 C42.6 -5 42.8 3 46 9.6 L31.6 3.4 C21 9.4 5 11.6 -10 11.6 C-25 11.6 -37 8.6 -41 2 Z");
    fill(g, back, "M-38.6 -3 C-32 -11 -21 -14.6 -9 -14.6 C-2 -14.6 5 -13.8 11 -12.2 C-4 -11.8 -24 -9.6 -38.6 -3 Z M31 -2.6 L44 -13 C43.4 -9.6 43 -6.4 43 -3 L33 .4 Z M-8 -14.4 C-4 -19.6 4 -20 10 -17 L12 -12 Z");
    // What has been eaten of it: one sees its bones there.
    fill(g, bone, "M-6 -14.8 C-3 -10 -7.4 -6 -4.6 -1.6 C-6 2 -2 5 2 4.6 C8 6.4 15 5 19 2.8 C17 -1 21.4 -3.6 18.6 -9.4 C11 -13.4 2 -15 -6 -14.8 Z");
    line(g, pick("#d3b27e", "#b69a70"), 1.4, "M-5.4 -4 C2 -5.4 11 -4.8 19 -2.4 M-1 -4.6 l-1.6 -7 M3.4 -5 l-1 -7.4 M7.8 -4.8 l-.2 -7 M12 -4.2 l.8 -6 M1 -4.4 l-.4 6 M6 -4.4 l.2 7 M11 -3.8 l.8 6");
    line(g, back, 1.5, "M-25 -11 C-20.6 -5 -20.6 3 -25 9 M-15.6 -8.6 L-12 -2 M-14.6 0 L-11.4 6 M25 -4.4 L23 1.6");
    oval(g, china, -33, -2.4, 2.8, 2.6);
    oval(g, pick("#3a2c30", "#2a2026"), -33.2, -2.4, 1.2);
    line(g, back, 1.3, "M-40.4 2.6 Q-36.6 4.8 -33.6 3.6");
    line(g, pick("#5fa04e", "#5b9455"), 1.7, "M-20 -12.4 q5 -3.6 9 .6 M-21 -8 q3 -5 8.6 -3.6 M22 -7.6 q4 -3.4 7 -.4 M-17 -14 q1 -4.4 5 -4.4");
    line(g, dye(red), 1.8, "M-16 -10.6 l5.6 1.6 M25.6 -8 l3.6 2.8");
  });
  /** Under the plate is a warmer of brass; its light comes through holes that are cut like old coins. */
  const warmer = (g: Pen, flicker: number) => {
    fill(g, pick("#c8963c", "#a57f49"), `M${FISH - 33} ${PLATE + 3} H${FISH + 33} L${FISH + 29} ${TABLE - 2} H${FISH - 29} Z`);
    fill(g, pick("#a87a2c", "#86673f"), `M${FISH - 32} ${TABLE - 3} h64 l2 3 h-68 Z`);
    for (const x of [-20, 0, 20]) {
      oval(g, burns ? "#ffcf7e" : "#7f5a24", FISH + x, PLATE + 11.4, 4.2);
      fill(g, pick("#c8963c", "#a57f49"), `M${FISH + x - 1.5} ${PLATE + 9.9} h3 v3 h-3 Z`);
      if (!burns) oval(g, "#f0b04a", FISH + x, PLATE + 14.4 - 0.2 * flicker, 1.6, 0.9);
    }
  };
  const stand = (g: Pen) => {
    for (const side of [-1, 1]) line(g, tableDark, 3.8, `M${FISH + side * 31} ${TABLE + 5} C${FISH + side * 35} ${TABLE + 11} ${FISH + side * 29} -8 ${FISH + side * 33} -1.4`);
    fill(g, tableDark, `M${FISH - 34} ${TABLE + 3} h68 v4 C${FISH + 25} ${TABLE + 7} ${FISH + 26} ${TABLE + 11} ${FISH + 18} ${TABLE + 10} Q${FISH} ${TABLE + 6} ${FISH - 18} ${TABLE + 10} C${FISH - 26} ${TABLE + 11} ${FISH - 25} ${TABLE + 7} ${FISH - 34} ${TABLE + 7} Z`);
    fill(g, table, `M${FISH - 38} ${TABLE} h76 v3.4 h-76 Z`);
  };
  const stool = (g: Pen, x: number, seat: number) => {
    line(g, tableDark, 2.4, `M${x - 7} ${seat + 2} L${x - 9} 0 M${x + 7} ${seat + 2} L${x + 9} 0`);
    line(g, tableDark, 1.4, `M${x - 8} -6 H${x + 8}`);
    fill(g, table, `M${x - 11} ${seat} h22 q1.4 0 1.4 1.5 q0 1.5 -1.4 1.5 h-22 q-1.4 0 -1.4 -1.5 q0 -1.5 1.4 -1.5 Z`);
  };
  const [plum, plumDark] = [pick("#8d4766", "#8a4a68"), pick("#74384f", "#6d3a52")];
  const [wool, woolDark] = [pick("#ecb24a", "#d9a551"), pick("#d1962f", "#bd8a40")];
  const [cloth, clothDark] = [pick("#5a6280", "#5b6484"), pick("#474e69", "#4a5270")];
  /** What of them stays where it is: hers is the high stool, to be tall enough, and he has his feet on the ground. */
  const seats = (g: Pen) => {
    stool(g, GIRL.x - 3, -21);
    stool(g, UNCLE.x + 2, -16);
    line(g, clothDark, 7.4, `M${UNCLE.x} -19 L${UNCLE.x - 13} -18 L${UNCLE.x - 11} -4`);
    line(g, cloth, 7.8, `M${UNCLE.x + 3} -19.4 L${UNCLE.x - 9} -18.6 L${UNCLE.x - 5} -4`);
    for (const x of [-16, -10]) fill(g, pick("#3f3a46", "#38343f"), `M${UNCLE.x + x + 8} 0 v-4.6 h-7 q-5.4 .6 -5.8 4.6 Z`);
  };
  /** A shoulder of somebody who leans over the table by `lean`; it can be a little `aside` on the body, and `lower`. */
  const shoulderOf = ({ x, hip, shoulder: [dx, dy] }: typeof GIRL | typeof UNCLE, lean: number, aside = 0, lower = 0): Place => [x + (dx + aside) * Math.cos(lean) - (dy + lower) * Math.sin(lean), hip + (dx + aside) * Math.sin(lean) + (dy + lower) * Math.cos(lean)];
  /** A sleeve from a shoulder to a hand, over an elbow. */
  const sleeve = (g: Pen, ink: string, wide: number, from: Place, hand: Place, half: number, to: Place) => {
    const [ex, ey] = elbow(from, hand, half, to);
    const [hx, hy] = mix(hand, [ex, ey], 3.4 / half);
    line(g, ink, wide, `M${from.join(" ")} L${ex} ${ey} L${hx} ${hy}`);
  };
  /** Chopsticks, and the hand that has them. `side` is where the hand is, seen from their tips. */
  const pair = (g: Pen, [tx, ty]: Place, side: 1 | -1, slope: number, { skin, sticks, end }: { skin: string; sticks: string; end: string }, size: number) => {
    const [ux, uy] = [side * Math.cos(slope), -Math.sin(slope)];
    const far = (d: number, off = 0) => `${tx + ux * d - uy * off} ${ty + uy * d + ux * off}`;
    line(g, sticks, 1.4, `M${far(1)} L${far(HOLDS + 6, 1.2)} M${far(0, side * 1.6)} L${far(HOLDS + 6, side * 4)}`);
    line(g, end, 1.4, `M${far(1)} L${far(6.4, 0.3)} M${far(0, side * 1.6)} L${far(6.4, side * 2.2)}`);
    const [hx, hy] = handOf([tx, ty], side, slope);
    oval(g, skin, hx, hy, 3.9 * size, 3.4 * size, side * 0.2);
    line(g, skin, 2.1 * size, `M${hx - side * 1.2} ${hy - 1.6} L${far(HOLDS - 5.4 * size, side * 1)} M${hx - side} ${hy + 1.6} L${far(HOLDS - 4.8 * size, side * 3)}`);
  };
  const handOf = ([tx, ty]: Place, side: 1 | -1, slope: number): Place => [tx + side * HOLDS * Math.cos(slope) + 1.6 * Math.sin(slope), ty - HOLDS * Math.sin(slope) + 1.6 * Math.cos(slope)];

  /** One of her legs, which does not reach the ground: from the hip over the knee, and from there it hangs and swings. */
  const leg = (g: Pen, ink: string, shoe: string, hip: Place, knee: Place, swings: number) => {
    line(g, ink, 6, `M${hip.join(" ")} L${knee.join(" ")}`);
    at(g, knee[0], knee[1], swings, 1, () => {
      line(g, ink, 5.4, "M0 0 V9.4");
      fill(g, pick("#f2efe6", "#dcd8ce"), "M-2.4 10.6 h4.8 v3.4 h-4.8 Z");
      fill(g, shoe, "M-3 13 h5.4 q4.8 .6 5 4 h-10.4 Z");
      line(g, pick("#f2efe6", "#dcd8ce"), 1, "M-2.8 17.2 H7.2");
    });
  };
  /** The niece in her quilted waistcoat, from her hip up. When she `reaches` over the table, she holds her head up. */
  const girl = (g: Pen, lean: number, reaches: number, breath: number, mood: Mood) => at(g, GIRL.x, GIRL.hip, lean, 1, () => {
    fill(g, pick("#fbeed8", "#d9cbb6"), `M-4 -18 h8 v${-4 - 2 * reaches} h-8 Z`);
    fill(g, plum, `M-9.6 2 C${-11 - breath * 0.4} -8 -9.4 -16.6 -4 -18.6 Q0 -19.8 4 -18.6 C9 -16.6 ${10.6 + breath * 0.4} -8 9.4 2 Q0 4.4 -9.6 2 Z`);
    line(g, plumDark, 0.8, "M-9.8 -9.6 Q0 -7.4 9.6 -9.6 M-10 -3.6 Q0 -1.4 9.8 -3.6");
    line(g, dye(gold), 1.6, "M5 -14 h.1 M5.6 -8 h.1 M5.6 -2.4 h.1");
    at(g, 1, -19.4 - 2.2 * reaches, -lean * 0.7, 1.1, () => {
      head(g, { skin: skins.fair, hair: "bob", ink: pick("#3a3038", "#4a4250") }, mood);
      line(g, dye(red), 2.2, "M5.6 -16.4 l2.6 2.6");
    });
  });
  /** The uncle in his cardigan. */
  const uncle = (g: Pen, lean: number, breath: number, mood: Mood) => at(g, UNCLE.x, UNCLE.hip, lean, 1, () => {
    fill(g, wool, `M-13.6 3 C${-16.4 - breath * 0.5} -9 -13.6 -23 -6 -26.4 Q0 -28 6 -26.4 C13 -23 ${15.4 + breath * 0.5} -9 13.4 3 Z`);
    fill(g, pick("#fbf3e4", "#d6cbbb"), `M-9.4 -25 L-1.4 -27 L-7 -12 Q-11 -6 -9.4 3 H-13.6 C${-16.4 - breath * 0.5} -9 -13.6 -20 -9.4 -25 Z`);
    line(g, woolDark, 1.1, "M-1.4 -27 L-7 -12 Q-11 -6 -9.4 3");
    line(g, woolDark, 1.7, "M-5.4 -9 h.1 M-7 -2.6 h.1");
    at(g, -3, -27.4, -lean * 0.7, 1.24, () => head(g, { skin: skins.tan, hair: "crop", ink: pick("#77727c", "#8b8590"), whiskers: pick("#6b6670", "#827c88") }, mood));
  });

  /** There is a round window towards the garden. */
  const windows = (g: Pen) => {
    oval(g, near, MOON[0], MOON[1], 41);
    oval(g, pale, MOON[0], MOON[1], 37.6);
    dusk(g, `M${MOON[0] - 37.6} ${MOON[1]} a37.6 37.6 0 1 1 75.2 0 a37.6 37.6 0 1 1 -75.2 0 Z`, [MOON[1] - 37.6, MOON[1] + 37.6]);
    // An orchid on its high stand.
    fill(g, near, "M-238 -33 h32 v3 h-32 Z M-234 -30 h3 L-233 0 h-3 Z M-213 -30 h3 l2 30 h-3 Z M-232 -10 h20 v2 h-20 Z M-230 -33 l-2.6 -11 h21 l-2.6 11 Z");
    line(g, near, 1.7, "M-222 -44 Q-226 -60 -243 -62 M-222 -44 Q-222 -64 -210 -72 M-221 -44 Q-214 -56 -200 -56 M-223 -44 Q-231 -50 -241 -48");
    for (const [x, y] of [[-216, -67], [-210, -73], [-203, -76]] as const) oval(g, hint([214, 110, 128], 0.36), x, y, 3, 2.2, -0.4);
  };
  const bamboo = (g: Pen, beat: number) => {
    g.save();
    g.beginPath();
    g.arc(MOON[0], MOON[1], 37.6, 0, TAU);
    g.clip();
    for (const [i, [x, lean, w]] of STEMS.entries()) at(g, x, -8, lean + 0.022 * Math.sin(beat * 8 - i * 0.9), 1, () => {
      line(g, near, w, "M0 0 V-23 M0 -24.4 V-48 M0 -49.4 V-90");
      for (const [y, side] of [[-26, 1], [-49, -1], [-62, 1]] as const) at(g, 0, y, 0.05 * Math.sin(beat * 13 + y + i), 1, () => {
        for (const turn of [0.5, 1, 1.6]) at(g, side * 3, -2, side * turn, 1, () => fill(g, near, "M0 0 C-2.6 -5 -2 -11 0 -16 C2 -11 2.6 -5 0 0 Z"));
      });
    });
    g.restore();
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => windows(g));
        court(g, { end: "open" });
        seats(g);
        stand(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => bamboo(g, beat));
        const s = t % ROUND;
        const flicker = Math.sin(beat * 31) * Math.sin(beat * 11);
        const breath = Math.sin(beat * 15);
        /** On the smaller table all that was drawn for the large one is smaller too, and stands on the same boards. */
        const dish = (draw: () => void) => at(g, FISH * (1 - DISH), TABLE * (1 - DISH), 0, DISH, draw);
        dish(() => {
          if (light) shed(g, FISH, PLATE + 10, 17, 0.9);
          else shed(g, FISH, PLATE - 2, 62, 0.56 + 0.03 * flicker);
          warmer(g, flicker);
          oval(g, rim, FISH, PLATE + 1.4, 51, 8.6);
          oval(g, china, FISH, PLATE, 51, 8.4);
          oval(g, pick("#a4532a", "#8f4f32"), FISH + 1, PLATE + 0.6, 40, 5.4);
          fish(g);
          for (const [i, x] of [-26, 28].entries()) {
            const rises = (t * 0.2 + i * 0.5) % 1;
            line(g, `rgba(${light ? "150,140,150" : "255,240,220"},${0.34 * Math.sin(rises * Math.PI)})`, 1.5, `M${FISH + x} ${PLATE - 23 - rises * 10} q${2.4 + i} -3 0 -6 q-2.4 -3 0 -5.6`);
          }
        });

        /** How far each is over the table, from 0 to 1. */
        const creeps = s < 7 ? 1 - smooth((s - 2.5) / 1.6) : momentOf(s, [8.8], 3.6, 1.8) + smooth((s - 16.4) / 3.6);
        const taps = momentOf(s, [2, 12], 1, 0.5);
        const caught = momentOf(s, [2.55, 12.55], 1, 0.16);
        /** He laughs because he has been seen, the second time he cannot believe it. She laughs after that. */
        const [heLaughs, hers] = [momentOf(s, [3.7], 3, 0.5), momentOf(s, [3.8, 13.6], 2.6, 0.5)];
        /** Is that somebody at the window? He says so, and she really looks there, and goes on looking there while she taps. */
        const [says, looksAway] = [momentOf(s, [7.8], 1.5, 0.4), momentOf(s, [8.6], 4.4, 0.6)];
        const whistles = Math.max(momentOf(s, [16.6], 3.4, 0.5), s < 3 ? 1 - smooth((s - 2.3) / 0.2) : 0);
        const shakes = 0.7 * Math.abs(Math.sin(beat * 50)) * Math.max(heLaughs, hers * 0.7);

        const [hisTip, hisSlope] = wayOf(CREEPS, s);
        const [herTip, herSlope] = wayOf(GUARDS, s);
        const shiver = 0.4 * Math.sin(beat * 70) * creeps;
        const tip: Place = [hisTip[0] + shiver * 0.5, hisTip[1] + shiver];
        const [hisLean, herLean] = [-0.05 - 0.16 * creeps, 0.1 + 0.52 * taps];
        const [his, herHand] = [handOf(tip, 1, hisSlope), handOf(herTip, -1, herSlope)];

        sleeve(g, plumDark, 5.6, shoulderOf(GIRL, herLean, 3), [FISH - 33, TABLE - 1], GIRL.half, [-0.6, 0.8]);
        oval(g, skins.fair.skin, FISH - 32.4, TABLE - 1.4, 3, 2);
        leg(g, clothDark, dye(deep), [GIRL.x + 2, -24], [GIRL.x + 14.6, -23.4], -0.2 + 0.13 * Math.sin(beat * 24 + 1.4));
        fill(g, cloth, `M${GIRL.x - 9} -27 h16 v6 h-14 q-3 -1 -2 -6 Z`);
        girl(g, herLean, taps, breath, {
          gaze: mix([0.9 - 1.9 * looksAway, 0.35 - 0.5 * looksAway], [0.1, 0], hers),
          open: Math.min(blinks(t, 7), 1 - 0.36 * creeps * (1 - looksAway)),
          laughs: 0.8 * hers,
          brows: 0.6 * looksAway - 1.4 * creeps * (1 - looksAway) * (1 - hers),
        });
        leg(g, cloth, dye(red), [GIRL.x - 3, -23.8], [GIRL.x + 7.4, -23], 0.04 + 0.14 * Math.sin(beat * 24));
        // His right arm is the far one: it comes out from behind him, over the table.
        sleeve(g, woolDark, 7.4, shoulderOf(UNCLE, hisLean), his, UNCLE.half, [0.2, 1]);
        pair(g, tip, 1, hisSlope, { skin: skins.tan.skin, sticks: pick("#4a8fb0", "#5590ad"), end: pick("#d9dde4", "#b4b8c4") }, 1.1);
        at(g, 0, -shakes, 0, 1, () => {
          uncle(g, hisLean, -breath, {
            gaze: mix(mix(mix([-0.8, 0.7], [0.5, -1], whistles), [-1, -0.5], says), [-0.5, 0.2], Math.max(caught, heLaughs)),
            says: Math.max(0.35 * whistles * (1 - caught), 0.9 * says, 0.8 * caught),
            laughs: 0.9 * heLaughs,
            isMerry: heLaughs > 0.5,
            open: blinks(t, 17.4),
            brows: Math.max(1.4 * caught, says, 0.8 * whistles),
          });
        });
        // The near one lies on his knee and has nothing to do with it. Its edge is darker, so that one sees whose hand that is.
        sleeve(g, woolDark, 9.4, shoulderOf(UNCLE, hisLean, 13), [UNCLE.x - 5, -23.4], UNCLE.half, [1, 0.3]);
        sleeve(g, wool, 7.8, shoulderOf(UNCLE, hisLean, 13), [UNCLE.x - 5, -23.4], UNCLE.half, [1, 0.3]);
        oval(g, skins.tan.skin, UNCLE.x - 6, -23, 3.8, 3.2, 0.2);
        // While she leans over, this arm is under her chin and not before it.
        const herShoulder = shoulderOf(GIRL, herLean, -4, 3 * taps);
        sleeve(g, plumDark, 7.4, herShoulder, herHand, GIRL.half, [-0.3, 1]);
        sleeve(g, plum, 6, herShoulder, herHand, GIRL.half, [-0.3, 1]);
        pair(g, herTip, -1, herSlope, { skin: skins.fair.skin, sticks: pick("#7a4a35", "#7d5545"), end: pick("#c9ccd4", "#b4b8c4") }, 0.92);
        // Tap!
        for (const [when, x, y] of [[2.5, 78, -59], [12.5, 78.6, -59]] as const) {
          const rings = (s - when) / 0.7;
          if (rings > 0 && rings < 1) line(g, pick("#c8963c", "#ffd894"), 1.3 * (1 - rings) + 0.3, [-0.9, 0, 0.9].map((a) => `M${x + Math.sin(a) * (3 + 3 * rings)} ${y - Math.cos(a) * (3 + 3 * rings)} L${x + Math.sin(a) * (6 + 5 * rings)} ${y - Math.cos(a) * (6 + 5 * rings)}`).join(" "));
        }
      },
    },
  };
};
