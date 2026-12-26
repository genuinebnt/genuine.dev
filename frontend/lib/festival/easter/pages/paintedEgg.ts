import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { quietMeadow } from "./quietMeadow";

/** So far to the right everything near stands: a card shows no more than the right half. */
const HERE = 48;
const TABLE = { y: -21, from: 12, to: 111 };
const [CHILD, LIGHT, HOUSE, WHEEL] = [66, 24, -122, -48];
/** The egg that is being painted: its foot, how high it is, and half its width. */
const EGG = { x: 45, y: TABLE.y, h: 23, w: 8.6 };
/** The stripes in the order they are painted: how far up the egg, and how wide. */
const STRIPES = [[0.84, 2.4], [0.7, 3], [0.55, 2.2], [0.41, 3.2], [0.27, 2.4]] as const;
/** Where the brush gets on the painter's face with each of them: nose, cheek, forehead, the other cheek, ear. */
const SPOTS = [[-2.6, 5, 2.2, 1.9], [5.8, 5.6, 2.3, 1.6], [-2.4, -3, 2, 1.4], [-7.8, 6, 1.5, 1.6], [10.2, 1.8, 1.8, 2.3]] as const;
/** The three pots of paint. */
const POTS = [84, 91.6, 99.2];
/** Its shoulders, seen from between its feet; the hip it bends at; and either half of an arm. */
const [LEFT, RIGHT]: readonly [Place, Place] = [[-9.6, -31.6], [9.4, -32.8]];
const [HIP, HALF_ARM] = [-14, 12.9];
/** From the tip of the brush to the hand that has it. */
const HANDLE = 12.6;
/** Seconds from one stripe to the next, for how long it is painted, and when the brush is on the face. */
const [EVERY, PAINTS, TOUCHES] = [9, 4.6, 5.8] as const;
/** From which side the brush comes to each spot: never over an eye. */
const FROM_WHERE = [0.6, 0.5, -0.2, 0.85, 0.5];
/** Second of the round at which the page opens, at which the brush stands in its pot and the hand goes over the face, and at which the egg goes into the basket under the table and a white one comes out of it. */
const [OPENS, WIPES, WIPED, CHANGES] = [29.4, 46.4, 50.4, 51.6];
const BASKET = 34;

/** The tip of the brush, the way its handle points, and to which side the elbow does. */
type Hand = [x: number, y: number, turn: number, toX: number, toY: number];

/** One series: an egg is painted, and with every stripe on the egg there is one more spot on the painter. */
export const paintedEgg: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, grassland, daisies, shine, ink, pick, edge, wood, woodDark, dark } = quietMeadow(look);
  const { pale, near, hint, behind } = farAway(look, { day: [148, 104, 92], night: [192, 152, 140] });
  const paint = (colour: Rgb) => ink(0.94, 0.8, colour);
  const colours = [paints.b, paints.p, paints.o].map(paint);
  const [skin, shade] = [ink(0.9, 0.74, [156, 104, 74]), ink(0.92, 0.6, [130, 84, 60])];
  const hair = ink(0.92, 0.66, light ? [58, 44, 48] : [92, 70, 70]);
  const [shirt, shirtDark] = [ink(0.88, 0.7, [240, 204, 108]), ink(0.92, 0.58, [218, 174, 80])];

  /** Behind the garden fence stands a small house of glass, for what is still too young for the garden. */
  const garden = (g: Pen) => {
    fill(g, pale, "M-330 1V-6Q-230 -12 -110 -9T230 -8V1Z");
    at(g, HOUSE, 0, 0, 1, () => {
      fill(g, pale, "M-40 -4V-38L-24 -60H30L46 -38V-4Z");
      fill(g, near, "M-42 1V-11H48V1Z");
      line(g, near, 1.7, "M-40 -8V-38L-24 -60H30L46 -38V-8M-42 -38H48M-26 -60H32");
      line(g, near, 1, "M-26 -11V-38L-13 -60M-12 -11V-38L-2 -60M18 -11V-38L9 -60M32 -11V-38L20 -60M-40 -25H-12M18 -25H46");
      line(g, near, 1.7, "M-12 -1V-34H18V-1");
      // The young plants in it, and one window in the roof is open.
      for (const [x, h] of [[-33, 7], [-19, 10], [25, 9], [39, 6]] as const) fill(g, near, `M${x} -11Q${x - 6} ${-12 - h * 0.6} ${x - 5} ${-12 - h}Q${x} ${-12 - h * 0.7} ${x} ${-11 - h * 0.4}Q${x} ${-13 - h * 0.8} ${x + 5} ${-13 - h}Q${x + 6} ${-12 - h * 0.5} ${x} -11Z`);
      line(g, near, 1.7, "M-13 -60L-31 -53");
    });
    let pickets = "";
    for (let x = -326; x < 0; x += 8) pickets += `M${x} 1V-14L${x + 2} -16.6L${x + 4} -14V1Z`;
    fill(g, near, pickets);
    line(g, near, 1.5, "M-326 -10.6H-2M-326 -4.6H-2");
    line(g, near, 1.8, `M${WHEEL} 1V-42`);
  };
  /** A wheel of paper on a stick, for the wind: once faster, once slower. */
  const paperWheel = (g: Pen, t: number) => at(g, WHEEL, -42, (t / 60) * TAU * 9 + 1.1 * Math.sin((t / 60) * TAU * 4), 1, () => {
    for (let i = 0; i < 4; i++) at(g, 0, 0, (i * TAU) / 4, 1, () => fill(g, i % 2 ? near : hint(paints.p, 0.34), "M0 0V-13Q8 -11 9 -4Z"));
    oval(g, near, 0, 0, 1.7);
  });
  /** An old lamp for oil: somebody would like to paint until bedtime. */
  const oilLamp = (g: Pen, flickers: number) => {
    const brass = ink(0.9, 0.74, [198, 152, 78]);
    fill(g, brass, "M-6.6 0H6.6L4 -2.4H-4ZM-7 -7.6Q-7 -2.4 0 -2.4T7 -7.6ZM-4.4 -7.4H4.4V-9.8H-4.4Z");
    const glass = "M-3.6 -9.8C-7.4 -13 -6.4 -17.6 -2.8 -20.4V-27H2.8V-20.4C6.4 -17.6 7.4 -13 3.6 -9.8Z";
    fill(g, lit("#e4eef2", "#f2c069"), glass);
    if (burns) at(g, 0, -10, 0.06 * flickers, 1, () => fill(g, "#fff0c4", "M0 0C-3.4 -1 -3 -5 0 -9C3 -5 3.4 -1 0 0Z"));
    line(g, ink(0.42, 0.7, burns ? [214, 160, 96] : [120, 140, 156]), 0.6, glass);
  };

  const table = (g: Pen) => {
    for (const x of [TABLE.from + 9, TABLE.to - 9]) line(g, woodDark, 3.2, `M${x} ${TABLE.y + 3}V1`);
    fill(g, wood, `M${TABLE.from} ${TABLE.y - 0.6}H${TABLE.to}V${TABLE.y + 3.6}H${TABLE.from}Z`);
  };
  const pots = (g: Pen) => {
    for (const [i, x] of POTS.entries()) {
      fill(g, pick("#eef2f5", "#5a6070"), `M${x - 3.8} ${TABLE.y - 7.6}H${x + 3.8}L${x + 3.2} ${TABLE.y - 0.6}H${x - 3.2}Z`);
      fill(g, colours[i], `M${x - 3.5} ${TABLE.y - 4.6}H${x + 3.5}L${x + 3.2} ${TABLE.y - 0.6}H${x - 3.2}Z`);
      line(g, edge, 0.5, `M${x - 3.2} ${TABLE.y - 0.8}L${x - 3.8} ${TABLE.y - 7.6}H${x + 3.8}L${x + 3.2} ${TABLE.y - 0.8}`);
      oval(g, colours[i], x + 2.4, TABLE.y - 5.2, 1, 1.7);
    }
  };
  /** A point of stripe `i`, `round` from the left edge of the egg (-1) to the right one (1). A child's hand is not a ruler. */
  const onStripe = (i: number, round: number) => {
    const up = STRIPES[i][0];
    const wide = EGG.w * (1 - 0.9 * Math.abs(up - 0.42) ** 1.7);
    return [Math.sin((round * Math.PI) / 2) * wide, -EGG.h * up + 1.7 * Math.cos((round * Math.PI) / 2) + 0.45 * Math.sin(round * 5 + i * 2)];
  };
  /** The shell, with as much of each stripe as `far` says (0 to 1), `dx` and `dy` from where it is painted. */
  const painted = (g: Pen, far: (i: number) => number, dx: number, dy: number) => at(g, EGG.x + dx, EGG.y + dy, -0.07, 1, () => {
    const { h, w } = EGG;
    const shell = `M0 0C${w * 0.95} 0 ${w * 1.12} ${-h * 0.3} ${w * 0.98} ${-h * 0.46}C${w * 0.84} ${-h * 0.78} ${w * 0.42} ${-h} 0 ${-h}C${-w * 0.42} ${-h} ${-w * 0.84} ${-h * 0.78} ${-w * 0.98} ${-h * 0.46}C${-w * 1.12} ${-h * 0.3} ${-w * 0.95} 0 0 0Z`;
    fill(g, pick("#fffaf0", "#e2d8c6"), shell);
    g.save();
    g.clip(new Path2D(shell));
    STRIPES.forEach(([, wide], i) => {
      const [from, to] = [-1.1, -1.1 + 2.2 * far(i)];
      if (to - from < 0.01) return;
      const points = Array.from({ length: 17 }, (_, n) => onStripe(i, from + ((to - from) * n) / 16));
      line(g, colours[i % 3], wide, `M${points.map(([x, y]) => `${x} ${y}`).join("L")}`);
    });
    g.restore();
    line(g, edge, 0.6, shell);
  });

  /** Under the table stands the basket with those that are done, and with the white ones. */
  const basket = (g: Pen, isFront: boolean) => at(g, BASKET, 0, 0, 1, () => {
    if (!isFront) {
      fill(g, woodDark, "M-13 -11H13L11 -6H-11Z");
      oval(g, edge, 7.6, -10.4, 4, 5.3);
      oval(g, pick("#fffaf0", "#e2d8c6"), 7.6, -10.4, 3.6, 4.9);
      for (const [x, colour, stripe] of [[-7.4, colours[2], shirt], [0.4, colours[0], colours[1]]] as const) {
        oval(g, colour, x, -10.4, 3.7, 5);
        line(g, stripe, 1.2, `M${x - 3} -12.4q3 1.4 6 0`);
      }
      return;
    }
    fill(g, ink(0.84, 0.62, [206, 164, 108]), "M-13.6 -9.6H13.6L10.6 1H-10.6Z");
    line(g, woodDark, 0.8, "M-12.6 -6Q-9.4 -4.4 -6.3 -6T0 -6T6.3 -6T12.6 -6M-11.6 -2.4Q-8.7 -.8 -5.8 -2.4T0 -2.4T5.8 -2.4T11.6 -2.4");
    line(g, woodDark, 1.6, "M-13.6 -9.6H13.6");
  });

  const legs = (g: Pen) => {
    line(g, ink(0.76, 0.5, [112, 130, 160]), 6, "M-5 -14V-3M5 -14V-3");
    for (const x of [-6, 6]) oval(g, ink(0.9, 0.5, [206, 104, 84]), x, -1, 5, 2.4);
  };
  /** It stands at the table, bent over the egg. `spotted` is how much of each spot is there. */
  const child = (g: Pen, nods: number, open: number, glad: number, spotted: (i: number) => number) => {
    line(g, shade, 6, "M-2 -32L-3 -40");
    fill(g, shirt, "M-11 -10C-13.6 -20 -14.6 -31 -11.4 -34.4Q-8 -36.4 -5 -36.8Q-1.6 -34.6 3 -36.8Q9 -36.8 11.6 -34.6C14.4 -31 13.6 -20 12 -10Z");
    at(g, -4, -47.6 + nods, -0.2 + 0.14 * glad, 1, () => {
      for (const side of [-1, 1]) {
        oval(g, hair, side * 9.4, -9, 5.6, 5.4);
        oval(g, shirt, side * 6.8, -7.4, 1.5, 2.2, side * -0.7);
      }
      oval(g, hair, 0, -1.4, 11, 10.6);
      oval(g, shade, 10, 1.6, 2, 2.6);
      oval(g, skin, -0.8, 0.8, 10, 9.8);
      fill(g, hair, "M-10.6 -1.4C-9 -5 -4 -6 0 -5.6C4 -5.6 8 -4 9.4 0C10.8 -6 6 -11.4 0 -11.4C-6 -11.4 -10.6 -7 -10.6 -1.4Z");
      SPOTS.forEach(([x, y, rx, ry], i) => {
        const much = spotted(i);
        if (much > 0) oval(g, colours[i % 3], x, y, rx * much, ry * much, 0.3 * (i % 2 ? -1 : 1));
      });
      // The eyes go down to the egg; when a stripe has turned out well, they come up.
      eyes(g, [[-7.4 + 3 * glad, 3.4 - 2.6 * glad], [0.2 + 3.4 * glad, 3.4 - 2.6 * glad]], 1.7, open, dark);
      line(g, hair, 0.8, `M${-9.2 + 2.6 * glad} ${0.2 - 2 * glad}q2 -1.4 4 -.6M${-1.6 + 3 * glad} ${-0.2 - 2 * glad}q2 -.8 4 .6`);
      line(g, dark, 0.8, `M${-5.4 + 2 * glad} ${8 - 0.4 * glad}q2.4 ${1.2 + 1.4 * glad} 5.2 -.2`);
      // The tongue helps.
      if (glad < 1) at(g, -1.4, 8.2, 0, 1 - glad, () => fill(g, ink(0.94, 0.76, [232, 122, 128]), "M-1.2 .3C-1.4 2.8 1.4 2.8 1.4 -.3Z"));
    });
  };

  const atEgg = (i: number, round: number): Hand => {
    const [x, y] = onStripe(i, round);
    // The higher the stripe, the further down the hand hangs: it does not get before the eyes.
    return [EGG.x + x + 0.07 * y + 0.8, EGG.y + y, 1.5 * STRIPES[i][0] - 0.5, 0.7, 1];
  };
  const atFace = (i: number): Hand => [CHILD - 3.4 + SPOTS[i][0], -47.4 + SPOTS[i][1], FROM_WHERE[i], 1, 0.3];
  const atPot = (i: number, deep: number): Hand => [POTS[i % 3], TABLE.y - 10 + 5.6 * deep, -1.9, 0.3, 0.6];
  const resting: Hand = [CHILD + 4, -25, -0.9, 0.7, 0.6];
  /** The hand without its brush, whose back rubs the cheek on its own side: that way the arm crosses neither the face nor the chest. */
  const wiping = (handX: number, handY: number): Hand => {
    const [, , turn] = atPot(0, 1);
    return [handX - Math.cos(turn) * HANDLE, handY - Math.sin(turn) * HANDLE, turn, 1, 0.3];
  };
  /** What the hand does in the minute: a stripe, the face, the next pot, five times over; then the brush stands in the first pot while the hand wipes the face. */
  const does: [second: number, Hand][] = [
    ...STRIPES.flatMap((_, i): [number, Hand][] => [
      [i * EVERY + PAINTS, atEgg(i, 1)], [i * EVERY + TOUCHES - 0.1, atFace(i)], [i * EVERY + TOUCHES + 0.5, atFace(i)],
      ...(i < 4 ? [[i * EVERY + 7.2, atPot(i + 1, 0)], [i * EVERY + 7.6, atPot(i + 1, 1)], [i * EVERY + 8, atPot(i + 1, 0)], [i * EVERY + EVERY, atEgg(i + 1, -1)]] as [number, Hand][] : []),
    ]),
    [43.6, resting], [WIPES - 1.4, resting], [WIPES - 0.4, atPot(0, 0)], [WIPES, atPot(0, 1)], [WIPES + 0.8, wiping(CHILD + 5, -40)], [WIPES + 1.3, wiping(CHILD + 2.6, -42)], [WIPES + 1.8, wiping(CHILD + 5.4, -39.6)],
    [WIPES + 2.3, wiping(CHILD + 2.6, -42)], [WIPES + 2.8, wiping(CHILD + 5.4, -39.6)], [WIPES + 3.3, wiping(CHILD + 3.4, -41.6)], [WIPED, atPot(0, 1)], [WIPED + 0.4, atPot(0, 0)], [WIPED + 1.4, resting],
    [56.6, resting], [57.6, atPot(0, 0)], [58.1, atPot(0, 1)], [58.6, atPot(0, 0)], [60, atEgg(0, -1)],
  ];
  /** Its upper half goes along when it bends down to the basket: where a place on it is then. */
  const turned = ([x, y]: Place, bends: number): Place => [CHILD - 3 * bends + x * Math.cos(0.28 * bends) + (y - HIP) * Math.sin(0.28 * bends), HIP - x * Math.sin(0.28 * bends) + (y - HIP) * Math.cos(0.28 * bends)];
  /** The way of a sleeve: an elbow is round. */
  const sleeve = ([x, y]: Place, [ex, ey]: Place, [hx, hy]: Place) => {
    const near = (px: number, py: number) => {
      const share = Math.min(0.5, 7 / (Math.hypot(px - ex, py - ey) || 1));
      return `${ex + (px - ex) * share} ${ey + (py - ey) * share}`;
    };
    return `M${x} ${y}L${near(x, y)}Q${ex} ${ey} ${near(hx, hy)}L${hx} ${hy}`;
  };
  const handAt = (clock: number): Hand => {
    const step = Math.floor(clock / EVERY);
    if (step < 5 && clock % EVERY < PAINTS) return atEgg(step, -1 + 2 * smooth(clock % EVERY / PAINTS));
    const next = does.findIndex(([second]) => second > clock);
    const [[since, from], [until, to]] = [does[next - 1], does[next]];
    return mix(from, to, smooth((clock - since) / (until - since))) as Hand;
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => garden(g));
        grassland(g);
        shine(g, LIGHT + HERE, TABLE.y - 15, 54);
        daisies(g, -40, 34, 4);
      },
      moves: (g, t) => {
        behind(g, () => paperWheel(g, t));
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        const clock = (t + OPENS) % 60;
        /** The left hand lifts the egg off the table, down behind it into the basket, and comes up with a white one. */
        const lifts = momentOf(clock, [CHANGES], 3.4, 0.5);
        const down = momentOf(clock, [CHANGES + 0.6], 1.6, 0.9);
        const [dx, dy] = [(BASKET - EGG.x + 2) * down, -7 * lifts + 41 * down];
        const isUnder = clock > CHANGES + 0.55 && clock < CHANGES + 3.3;
        const wiped = smooth((clock - WIPES - 0.8) / 2.2);
        const wipes = momentOf(clock, [WIPES + 0.3], 2.7, 0.5);
        const glad = Math.max(momentOf(clock, [43.4], 2.6, 0.5), momentOf(clock % EVERY, [7], 1.2, 0.4) * (clock < 36 ? 0.8 : 0));
        const far = (i: number) => smooth((clock - i * EVERY) / PAINTS);
        const spotted = (i: number) => smooth((clock - i * EVERY - TOUCHES) / 0.35) * (1 - wiped);
        const [x, y, turn, ...to] = handAt(clock);
        const sway = 0.2 * often(29);
        const [wristX, wristY] = [x + Math.cos(turn) * HANDLE, y + Math.sin(turn) * HANDLE + sway];
        // For the far edge of a stripe it bends over the table a little.
        const bends = Math.max(down, 0.36 * smooth((CHILD - 5 - wristX) / 10) * (1 - wipes));
        const shoulder = turned(RIGHT, bends);
        const [elbowX, elbowY] = elbow(shoulder, [wristX, wristY], HALF_ARM, to);
        /** What has come off the face is on the sleeve now, and is dry and gone long after. */
        const smeared = clock > WIPES ? wiped : 1 - smooth((clock - 2) / 34);
        const holding = () => {
          // Down there it has the egg by its upper end.
          const [handX, handY] = [EGG.x - 3 + dx + 3 * down, TABLE.y - 2.6 + dy - 14 * down];
          const from = turned(LEFT, bends);
          const bend = elbow(from, [handX + 2, handY - 2 * down], HALF_ARM, [-0.1, 0.35 * (1 - down)]);
          g.save();
          g.beginPath();
          g.rect(-60, -99, 200, 100);
          g.clip();
          painted(g, clock > CHANGES + 2 ? () => 0 : far, dx, dy);
          // It stands behind the table: of an elbow that hangs lower than the edge one sees only what is over it.
          g.save();
          g.beginPath();
          g.rect(-60, -99, 200, 100);
          if (!isUnder) g.rect(TABLE.from, TABLE.y - 0.6, TABLE.to - TABLE.from, 9);
          g.clip("evenodd");
          for (const [colour, wide] of [[shirtDark, 6.4], [shirt, 5.2]] as const) line(g, colour, wide, `M${from.join(" ")}Q${bend.join(" ")} ${handX + 4 - 2 * down} ${handY + 0.6 - 4 * down}`);
          g.restore();
          oval(g, skin, handX, handY, 3.4, 2.4, 0.2);
          for (const d of [-1.6, 0.6]) line(g, shade, 0.5, `M${handX - 1 + d} ${handY - 1.2}l-1.4 1.2`);
          g.restore();
        };
        at(g, HERE, 0, 0, 1, () => {
          at(g, CHILD - 3 * bends, 0, 0, 1, () => legs(g));
          at(g, CHILD - 3 * bends, HIP, -0.28 * bends, 1, () => at(g, 0, -HIP, 0, 1, () => child(g, 0.5 * often(12) + 1.4 * down, blinks(t, 9) * (1 - wipes), glad, spotted)));
          basket(g, false);
          if (isUnder) holding();
          basket(g, true);
          table(g);
          pots(g);
          at(g, LIGHT, TABLE.y - 0.6, 0, 1, () => oilLamp(g, often(23)));
          if (!isUnder) holding();
          const [tipX, tipY, points] = clock > WIPES && clock < WIPED ? atPot(0, 1) : [x, y + sway, turn];
          at(g, tipX, tipY, points, 1, () => {
            line(g, pick("#b98a5c", "#9a7a58"), 1.3, "M1.6 0H17");
            line(g, colours[clock > WIPES ? 0 : Math.min(4, Math.floor((clock + EVERY - 7.4) / EVERY)) % 3], 2, "M0 0H2");
          });
          for (const [colour, wide] of [[shirtDark, 6.4], [shirt, 5.2]] as const) line(g, colour, wide, sleeve(shoulder, [elbowX, elbowY], [wristX, wristY]));
          if (smeared > 0.01) {
            g.globalAlpha = smeared;
            const [alongX, alongY] = [wristX - elbowX, wristY - elbowY];
            const long = Math.hypot(alongX, alongY);
            for (const [i, share] of [0.42, 0.58, 0.74].entries()) {
              const [mx, my] = [elbowX + alongX * share, elbowY + alongY * share];
              const [ax, ay] = [(-alongY / long) * 1.7, (alongX / long) * 1.7];
              line(g, colours[i], 1.5, `M${mx - ax + 0.6} ${my - ay}L${mx + ax - 0.6} ${my + ay}`);
            }
            g.globalAlpha = 1;
          }
          oval(g, skin, wristX, wristY, 3, 2.6);
          // Without the brush one sees the back of the hand, with its fingers bent.
          if (wipes > 0.02) at(g, wristX, wristY, Math.atan2(wristY - elbowY, wristX - elbowX), 1, () => {
            oval(g, skin, 1.4, 0, 3.1, 2.9);
            g.globalAlpha = wipes;
            line(g, shade, 0.5, "M1.6 -1.4H4M1.8 .1H4.4M1.6 1.6H4");
            g.globalAlpha = 1;
          });
        });
      },
    },
  };
};
