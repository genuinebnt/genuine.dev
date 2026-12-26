import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

/** Who sits there, and the small lamp on the front of the chair, seen from there. */
const SOMEBODY = 26;
const LAMP = { x: 24, y: -17.6 };
/** Seconds of every twenty: his hand finds something in the pocket, he reads it, looks one way, the other way, and then for a long time at whoever is there. At last it goes back where it was. */
const [FINDS, LEFT, RIGHT, YOU, AWAY] = [1.4, 5, 7, 9, 15];
/** The swan far away: how far it comes in a minute, there and back. */
const SWIMS = 16;
/** How long each half of an arm is. */
const ARM = 9.8;
/** The shoulder of the arm that has the card; which way its lower half points at the pocket, when he reads, and on his knee; and where the other hand is. */
const SHOULDER: Place = [6.4, -35];
const [IN_POCKET, READING, ON_KNEE] = [-2.55, -0.58, 0.2];
const ON_WHEEL: Place = [-14.2, -20];
/** Where half an arm ends that begins there and points that way. */
const turnedFrom = ([x, y]: Place, way: number): Place => [x + ARM * Math.cos(way), y + ARM * Math.sin(way)];

/** Discover: a card in the coat pocket that was not there this morning. There is no name on it. */
export const cardInThePocket: MakeOwnPage = (look) => {
  const kit = quietPark(look);
  const { ground, shed, glass, ink, pick, edge } = kit;
  const { skinOf, hairOf, warmEdge, face } = faces(look, kit);
  const { near, behind, bareTree } = smallTown(look);
  const his = skinOf("fair");
  const hair = hairOf([196, 96, 48]);
  const [coat, coatDark] = [ink(0.94, 0.68, [34, 128, 92]), ink(0.94, 0.56, [20, 96, 68])];
  const [trousers, trousersDark] = [ink(0.84, 0.54, [82, 94, 134]), ink(0.88, 0.46, [62, 72, 110])];
  const [metal, tyre] = [ink(0.62, 0.6, [126, 138, 156]), ink(0.78, 0.5, [84, 88, 104])];
  const scarf = ink(0.9, 0.7, [236, 184, 104]);
  const red = ink(0.98, 0.88, [214, 30, 58]);

  const farWheel = (g: Pen) => {
    line(g, metal, 2, "M-12 -34L-10 -17");
    line(g, metal, 1.6, "M-10 -19H14L20 -6");
    line(g, ink(0.44, 0.4, [126, 138, 156]), 1.8, "M-12 -13a13 13 0 1 0 26 0a13 13 0 1 0 -26 0");
  };
  /** The large wheel, its ring, and the small one in front. */
  const wheels = (g: Pen, turn: number) => {
    line(g, metal, 2, "M12 -18L20 -8.4M19 -3H28");
    line(g, tyre, 1.8, "M15.4 -4a3.8 3.8 0 1 0 7.6 0a3.8 3.8 0 1 0 -7.6 0");
    at(g, -2, -13.6, turn, 1, () => {
      for (let i = 0; i < 5; i++) line(g, metal, 0.7, `M0 0L${Math.cos((i / 5) * TAU) * 12.6} ${Math.sin((i / 5) * TAU) * 12.6}`);
      line(g, tyre, 2.4, "M-13.4 0a13.4 13.4 0 1 0 26.8 0a13.4 13.4 0 1 0 -26.8 0");
      line(g, metal, 0.9, "M-10.4 0a10.4 10.4 0 1 0 20.8 0a10.4 10.4 0 1 0 -20.8 0");
      oval(g, metal, 0, 0, 1.8);
    });
  };
  const body = (g: Pen, up: number) => {
    // Legs, to the foot rest.
    line(g, trousersDark, 6.4, "M0 -21L18 -20.4L23.4 -8");
    line(g, trousers, 6.4, "M-2 -20L15 -19.4L20.6 -7");
    for (const x of [24.8, 22]) fill(g, ink(0.88, 0.46, [112, 78, 66]), `M${x - 3.6} -3V-7Q${x - 1} -8.4 ${x + 1} -6.8Q${x + 5} -6.4 ${x + 5} -3Z`);
    fill(g, coat, `M-10 -17C${-11.6 - up} -26 -11 -36 -6 -39.4Q0 -41.4 5.4 -39.4C${10.4 + up} -35 9.6 -27 10 -23L9 -16.4Q0 -14 -10 -17Z`);
  };
  const sleeve = (g: Pen, shoulder: Place, bends: Place, hand: Place) => {
    for (const [colour, wide] of [[coatDark, 6], [coat, 5]] as const) line(g, colour, wide, `M${shoulder}L${bends}L${bends[0] + 0.8 * (hand[0] - bends[0])} ${bends[1] + 0.8 * (hand[1] - bends[1])}`);
    oval(g, his.skin, ...hand, 2.7, 2.5);
  };
  /** A lamp such as a bicycle has, on a bent stalk. It shines up at whatever he reads: the one light. */
  const chairLamp = (g: Pen) => {
    line(g, metal, 1.3, "M19.4 -8Q26 -9 25 -15");
    at(g, LAMP.x, LAMP.y, -0.5, 1, () => {
      fill(g, tyre, "M-3.4 0L-2 4.6H2L3.4 0Z");
      oval(g, glass("#e6edf5", "#ffe9b8"), 0, 0, 3.4, 1.7);
    });
  };
  const head = (g: Pen, turn: number, down: number, blush: number, open: number, smile: number, lift: number) => {
    at(g, -turn * 1.6, 0, 0, 1, () => fill(g, hair, "M-9 2C-11 -8 -7 -12.2 0 -12.2C7 -12.2 11 -8 9 2Q0 8 -9 2Z"));
    face(g, his, hair, { turn, down, open, lift, smile, blush });
    at(g, -turn * 1.7, 0, 0, 1, () => {
      fill(g, hair, "M-9 -1.4C-10.4 -9 -6 -13 .6 -12.8C8 -12.8 10.4 -8 9 -1.4C8.6 -4.6 7.6 -5.8 6.6 -6.6Q3 -4.8 .4 -7Q-3 -5 -6.4 -7C-7.8 -5.6 -8.6 -3.6 -9 -1.4Z");
      for (const x of [-4.8, 0, 4.6]) oval(g, hair, x, -11, 3.6, 2.8);
    });
    warmEdge(g, 1, 10.8, 12, -2.4);
  };
  /** The card, 12 high. Who has written it has signed it as one does on that day. */
  const card = (g: Pen) => {
    // Everything here is seen in a mirror, and what is written must not be.
    g.scale(-1, 1);
    const sheet = "M-4.6 -6H4.6V6H-4.6Z";
    fill(g, pick("#fff6ec", "#ecdfd4"), sheet);
    line(g, edge, 0.6, sheet);
    line(g, red, 1.7, "M-2.3 -2C-2.3 -5 2.5 -5 2.5 -2C2.5 -.4 .1 -.2 .1 1.6");
    oval(g, red, 0.1, 4, 1);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The park: water, trees that wait for the spring, and the stand where a band plays in summer, open on all sides.
          fill(g, near, "M-330 1V-3Q-240 -6 -170 -4T-40 1Z");
          for (const [x, high, seed] of [[-206, 60, 3], [-136, 74, 4]] as const) bareTree(g, x, high, seed);
          at(g, 134, 0, 0, 1, () => {
            fill(g, near, "M-39 -44Q-22 -47 -12 -56Q-4 -59 -2 -64H2Q4 -59 12 -56Q22 -47 39 -44V-41H-39ZM-1 -64V-69H1V-64ZM-35 -9H35V1H-35Z");
            oval(g, near, 0, -70, 1.8);
            for (const x of [-31, -11, 11, 31]) line(g, near, 2, `M${x} -9V-42`);
            for (const [from, to] of [[-31, -11], [11, 31]] as const) line(g, near, 1, `M${from} -19H${to}M${from} -19L${to} -10M${to} -19L${from} -10`);
            fill(g, near, "M-13 1V-3H-11V-6H11V-3H13V1Z");
          });
        });
        ground(g);
        shed(g, SOMEBODY - LAMP.x, LAMP.y, 47, 0.42);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        // The swan swims there and back. While it turns round, one sees it from its front.
        const heads = Math.max(-1, Math.min(1, 9 * Math.cos((t / 60) * TAU)));
        at(g, -88 + SWIMS * Math.sin((t / 60) * TAU), -5, 0, 1, () => {
          oval(g, near, 0, -2.8, 4, 2.8);
          line(g, near, 2.6, `M${4 * heads} -3V-5L${4.8 * heads} -10`);
          g.scale(heads || 0.01, 1);
          fill(g, near, "M-9 0C-10 -4 -6 -6 -1 -5.4C2 -5 3.4 -6 3 -9C2.6 -12 6.4 -13 7 -10.4L8.6 -9.4L6.6 -9C5 -9.4 5.6 -7 6 -4.6C6.4 -1.4 4 0 1 0Z");
        });
        const out = smooth((since - FINDS) / 1.1) * (1 - smooth((since - AWAY) / 1.2));
        const [left, right, you] = [momentOf(since, [LEFT], 1.6, 0.35), momentOf(since, [RIGHT], 1.6, 0.35), momentOf(since, [YOU], 5.4, 0.5)];
        // He goes red as soon as he has read it, and it takes a while.
        const blush = smooth((since - FINDS - 1.6) / 2) * (1 - smooth((since - AWAY - 1) / 3.6));
        const rests = 1 - out;
        const breathes = 0.5 + 0.5 * often(15);
        const reads = Math.max(0, out - left - right - you);
        // When the card is back, his hand lies on his knee for a while, and then finds the pocket again.
        const there = 1 - smooth((since - AWAY - 1.3) / 0.9) * (1 - smooth((since - 18.3) / 0.9));
        // He is drawn from the other side: his face, his card and his lamp look to the left.
        at(g, SOMEBODY, 0, 0, 1, () => {
          g.scale(-1, 1);
          farWheel(g);
          body(g, 0.6 * breathes);
          at(g, 0.4, -48.6 - 0.5 * breathes, 0.05 * (right - left) + 0.06 * you, 1, () => head(g, 0.45 * rests + 0.75 * reads + 0.9 * right - 0.9 * left + 0.06 * you, 2 * rests * there + 1 * reads - 0.2 * you, blush, blinks(t, 12.4), 0.7 + 0.6 * you + 0.3 * rests * (1 - there) - 0.5 * reads, 0.4 + 1.2 * Math.max(reads, you)));
          fill(g, scarf, "M-7.4 -40.6Q0 -36.4 7.4 -40.8Q9 -37.6 7 -35.6Q0 -32.4 -7 -35.4Q-9 -38 -7.4 -40.6Z");
          // The pocket on his chest: the card stands in it behind its edge.
          // His elbow stays at his side, and hardly more than the lower half of the arm goes from the pocket to where he reads; on the way it is a little out, so that the card does not pass before his face.
          const bent = turnedFrom(SHOULDER, Math.PI / 2 - 0.3 * out - 0.45 * Math.sin(Math.PI * out));
          const carries = IN_POCKET + (READING - IN_POCKET + 0.03 * often(14)) * out;
          const [x, y] = turnedFrom(bent, carries);
          const showCard = () => at(g, x + 0.7 + 2.1 * out ** 2, y - 0.7 - 6.1 * out ** 2, 0.08 + 0.06 * out, 1, () => card(g));
          if (out < 0.45) showCard();
          const pocket = "M-6.6 -31.6L4 -30.8L3.6 -24.4Q-1.4 -21.6 -6.4 -24.6Z";
          if (out < 0.45) fill(g, coat, pocket);
          line(g, coatDark, 0.9, pocket);
          if (out >= 0.45) showCard();
          const hand = turnedFrom(bent, ON_KNEE + (carries - ON_KNEE) * there);
          sleeve(g, SHOULDER, bent, hand);
          wheels(g, 0.05 * often(9));
          chairLamp(g);
          // The other hand lies on the wheel all the time.
          sleeve(g, [-7.4, -34.6], elbow([-7.4, -34.6], ON_WHEEL, ARM, [-1, 0.2]), ON_WHEEL);
        });
      },
    },
  };
};
