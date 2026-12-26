import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

/** The middle of the plate, and the table it stands on. */
const [FISH, PLATE, TABLE] = [44, -46, -27];
/** Where the points of the small pair are, second for second: twice in a round they come near, each time from another side, and twice there is a tap. */
const CREEPS = [[0, 65, -64], [2.4, 57, -61], [2.7, 61, -56], [3.6, 101, -76], [6, 101, -74], [8, 96, -55], [12.4, 79, -55.5], [12.7, 82, -50.6], [13.6, 104, -72], [15, 103, -75], [20, 65, -64]] as const;
/** And those of the big pair, which seem to be thinking of something else. */
const WATCHES = [[0, 32, -78], [2.05, 33, -81], [2.5, 70, -66], [2.8, 67, -70], [4.4, 29, -78], [7, 27, -76], [11.4, 36, -78], [12, 38, -81], [12.5, 90, -59.6], [12.8, 87, -64], [15, 30, -78], [20, 32, -78]] as const;
const ROUND = 20;
const placeOf = (way: readonly (readonly [number, number, number])[], s: number): Place => {
  const next = way.findIndex(([when]) => when > s);
  const [[from, x, y], [to, u, v]] = [way[next - 1], way[next]];
  const k = smooth((s - from) / (to - from));
  return [x + (u - x) * k, y + (v - y) * k];
};

/** The middle of the round window, and the bamboo in it: where, how far it leans, how thick. */
const MOON = [-122, -50] as const;
const STEMS = [[-146, -0.06, 3], [-131, 0.05, 3.8], [-101, 0.09, 3.2]] as const;

/** One topic: the fish of the last evening is not eaten up, so that something is left over every year. A pair of chopsticks comes too near to it and gets a tap. */
export const notTheLastBite: MakeOwnPage = (look) => {
  const { light } = look;
  const { court, pick, dye, red, gold, burns, shed } = quietCourt(look);
  const { skins } = people(pick);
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
    for (const side of [-1, 1]) line(g, tableDark, 5, `M${FISH + side * 49} ${TABLE + 6} C${FISH + side * 55} ${TABLE + 12} ${FISH + side * 46} -8 ${FISH + side * 52} -1.6`);
    fill(g, tableDark, `M${FISH - 54} ${TABLE + 3} h108 v5 C${FISH + 40} ${TABLE + 8} ${FISH + 42} ${TABLE + 14} ${FISH + 30} ${TABLE + 13} Q${FISH} ${TABLE + 7} ${FISH - 30} ${TABLE + 13} C${FISH - 42} ${TABLE + 14} ${FISH - 40} ${TABLE + 8} ${FISH - 54} ${TABLE + 8} Z`);
    fill(g, table, `M${FISH - 60} ${TABLE} h120 v3.6 h-120 Z`);
  };
  /** A hand with its chopsticks. Its sleeve comes from the side, and begins out of nothing there, as the ground does. */
  const eater = (g: Pen, [tx, ty]: Place, side: 1 | -1, slope: number, { ink, cuff, skin, sticks, end }: { ink: string; cuff: string; skin: string; sticks: string; end: string }, size: number) => {
    const [ux, uy] = [side * Math.cos(slope), -Math.sin(slope)];
    const far = (d: number, off = 0): Place => [tx + ux * d - uy * off, ty + uy * d + ux * off];
    line(g, sticks, 1.5, `M${far(1).join(" ")} L${far(33, 1.4).join(" ")} M${far(0, side * 1.8).join(" ")} L${far(33, side * 4.6).join(" ")}`);
    line(g, end, 1.5, `M${far(1).join(" ")} L${far(8, 0.4).join(" ")} M${far(0, side * 1.8).join(" ")} L${far(8, side * 2.5).join(" ")}`);
    const hand = far(27, side * 2);
    const [fromX, fromY] = side > 0 ? [154, -58] : [-44, -88];
    const long = Math.hypot(fromX - hand[0], fromY - hand[1]);
    const [sx, sy] = [(fromX - hand[0]) / long, (fromY - hand[1]) / long];
    const from = (d: number, off: number) => `${hand[0] + sx * d - sy * off} ${hand[1] + sy * d + sx * off}`;
    const cloth = g.createLinearGradient(hand[0], hand[1], fromX, fromY);
    for (const [share, rest] of [[0, "ff"], [1 - 30 / long, "ff"], [1, "00"]] as const) cloth.addColorStop(share, ink + rest);
    fill(g, cloth, `M${from(4 * size, -3.6 * size)} L${from(long, -6.4 * size)} L${from(long, 6.4 * size)} L${from(4 * size, 3.6 * size)} Z`);
    line(g, cuff, 2.2 * size, `M${from(4.4 * size, -3.4 * size)} L${from(4.4 * size, 3.4 * size)}`);
    oval(g, skin, hand[0], hand[1], 4.3 * size, 3.7 * size, side * 0.2);
    line(g, skin, 2.3 * size, `M${hand[0] - side * 1.4 * size} ${hand[1] - 1.8 * size} L${far(20 + 3 * (1 - size), side * 1.2).join(" ")} M${hand[0] - side * size} ${hand[1] + 1.8 * size} L${far(21 + 3 * (1 - size), side * 3.4).join(" ")}`);
  };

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
        stand(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => bamboo(g, beat));
        const s = t % ROUND;
        const flicker = Math.sin(beat * 31) * Math.sin(beat * 11);
        if (light) shed(g, FISH, PLATE + 10, 17, 0.9);
        else shed(g, FISH, PLATE - 2, 48, 0.56 + 0.03 * flicker);
        warmer(g, flicker);
        oval(g, rim, FISH, PLATE + 1.4, 51, 8.6);
        oval(g, china, FISH, PLATE, 51, 8.4);
        oval(g, pick("#a4532a", "#8f4f32"), FISH + 1, PLATE + 0.6, 40, 5.4);
        fish(g);
        for (const [i, x] of [-26, 28].entries()) {
          const rises = (t * 0.2 + i * 0.5) % 1;
          line(g, `rgba(${light ? "150,140,150" : "255,240,220"},${0.34 * Math.sin(rises * Math.PI)})`, 1.5, `M${FISH + x} ${PLATE - 23 - rises * 10} q${2.4 + i} -3 0 -6 q-2.4 -3 0 -5.6`);
        }
        const shiver = 0.5 * Math.sin(beat * 70) * (smooth((s - 7.6) / 0.6) * (1 - smooth((s - 12) / 0.4)) + smooth((s - 15.4) / 1) + (s < 2.4 ? 1 : 0));
        const small = placeOf(CREEPS, s);
        const big = placeOf(WATCHES, s);
        eater(g, [small[0] + shiver * 0.6, small[1] + shiver], 1, 0.46, { ink: pick("#ecb24a", "#d9a551"), cuff: pick("#d1962f", "#bd8a40"), skin: skins.fair.skin, sticks: pick("#4a8fb0", "#5590ad"), end: pick("#f2efe6", "#dcd8ce") }, 0.86);
        // It comes from above, so that the sleeve stays off the fish.
        eater(g, [big[0], big[1] + 0.6 * Math.sin(beat * 14)], -1, 0.2 + 0.56 * smooth((big[0] - 38) / 34), { ink: pick("#8d4766", "#8a4a68"), cuff: dye(gold), skin: skins.warm.skin, sticks: pick("#7a4a35", "#7d5545"), end: pick("#c9ccd4", "#b4b8c4") }, 1);
        // Tap!
        for (const [when, x, y] of [[2.5, 74, -73], [12.5, 94, -66]] as const) {
          const rings = (s - when) / 0.7;
          if (rings > 0 && rings < 1) line(g, pick("#c8963c", "#ffd894"), 1.3 * (1 - rings) + 0.3, [-0.9, 0, 0.9].map((a) => `M${x + Math.sin(a) * (3 + 3 * rings)} ${y - Math.cos(a) * (3 + 3 * rings)} L${x + Math.sin(a) * (6 + 5 * rings)} ${y - Math.cos(a) * (6 + 5 * rings)}`).join(" "));
        }
      },
    },
  };
};
