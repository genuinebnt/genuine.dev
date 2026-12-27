import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { outThere } from "./outThere";

/** Where the two of them float, how large they are, and how far below their middle that point is round which they turn: hair takes more room than shoes. */
const [ONE, OTHER, HEIGHT, SIZE, PIVOT] = [10, 99, -50, 0.99, 8.6];
/** Fifteen seconds: hello; one of us is upside down; allow me; both turn, and it is wrong again; they hold their stomachs; and one of them points: you stay as you are. */
const [ROUND, OFFERS, TURNS, LONG, LAUGHS, POINTS] = [15, 3.6, 5.4, 2.2, 8, 11.6];
/** The window, and the planet behind it: where its middle is, how large it is, and how many times the same towns come round in one turn of it. */
const [GLASS, PLANET, SAME] = ["M-222 -12C-206 -92 -76 -92 -60 -12Z", { x: -152, y: 80, R: 124 }, 5] as const;

/** Guestbook: two meet in the middle of the ship, and one of them is upside down. Which one? Both are polite, and both turn round at the same moment. */
export const bothTurnRound: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, space, deck, pane, stars, pale, near, hint, behind, brightEdge, skins, head, TAU, ...ink } = outThere(look);
  const towns = hint(ink.amber, light ? 0.72 : 0.6);
  type Clothes = { jumper: string; jumperDark: string; trousers: string; trousersDark: string; socks: string; laces: string };
  type Pose = { late: number; hands: readonly [Place, Place]; legs: number };

  /** Somebody who floats, 72 high with the hair, the middle of the jumper at 0, 0: the hair and the laces come after them a little later than they turn. */
  const floats = (g: Pen, { jumper, jumperDark, trousers, trousersDark, socks, laces }: Clothes, { late, hands, legs }: Pose, drawHair: () => void, face: () => void) => {
    for (const side of [1, -1]) at(g, side * 4, 8, -side * (0.12 + 0.05 * legs), 1, () => {
      line(g, side > 0 ? trousersDark : trousers, 7.4, `M0 0Q${side * 2.4} 9 ${side * 0.6} 17`);
      line(g, socks, 5.4, `M${side * 0.4} 19V21`);
      fill(g, jumperDark, `M${side * -3} 21.4H${side * 3.6}Q${side * 9.6} 22.4 ${side * 9.6} 26.4H${side * -3}Z`);
      // A lace that has come undone.
      line(g, laces, 0.9, `M${side * 4} 22q${side * 3 - 5 * late} -5 ${side * 6 - 11 * late} -3.4M${side * 4} 22q${side * 5 - 5 * late} -1 ${side * 8 - 9 * late} 3`);
    });
    drawHair();
    fill(g, jumper, "M-9.4 9C-10.6 0 -10 -10 -6 -14.6Q0 -16.6 6 -14.6C10 -10 10.6 0 9.4 9Q0 11.6 -9.4 9Z");
    line(g, jumperDark, 1.6, "M-9.2 7.6Q0 10.2 9.2 7.6");
    line(g, jumperDark, 1.4, "M-5 -15Q0 -12.6 5 -15");
    face();
    for (const [i, side] of [-1, 1].entries()) {
      const shoulder: Place = [side * 7, -11];
      const bent = elbow(shoulder, hands[i], 11.6, [side, 0.4]);
      for (const [colour, wide] of [[jumperDark, 6.2], [jumper, 5.2]] as const) line(g, colour, wide, `M${shoulder}L${bent}L${mix(hands[i], bent, 0.24)}`);
    }
  };
  const [her, him]: [Head, Head] = [{ skin: skins.dark, hair: "crop", ink: pick("#3b2c33", "#4e4150") }, { skin: skins.fair, hair: "short", ink: pick("#c9ccd8", "#c3c7d6"), beard: pick("#d9dbe4", "#cfd3e0"), glasses: pick("#4a5270", "#7f8bb0") }];
  const [hers, his]: [Clothes, Clothes] = [
    { jumper: wash(ink.amber, 0.92, 0.86), jumperDark: wash(ink.amber, 1, 0.66), trousers: wash(ink.teal, 0.8, 0.66), trousersDark: wash(ink.teal, 1, 0.52), socks: wash(ink.coral, 0.8, 0.8), laces: pick("#6c7690", "#c8cede") },
    { jumper: wash(ink.blue, 0.78, 0.76), jumperDark: wash(ink.blue, 0.98, 0.58), trousers: wash(ink.coral, 0.76, 0.7), trousersDark: wash(ink.coral, 0.96, 0.54), socks: wash(ink.mint, 0.8, 0.8), laces: pick("#6c7690", "#c8cede") },
  ];

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          line(g, near, 5, GLASS);
          for (const x of [-196, -168, -141, -114, -86]) oval(g, pale, x, -12, 0.8);
        });
        deck(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => pane(g, GLASS, () => {
          const { x, y, R } = PLANET;
          stars(g, [-206, -74], [-76, -30], 26, 9);
          oval(g, space, x, y, R + 2.4);
          oval(g, light ? tone(0.24, ink.blue) : tone(0.24, [70, 84, 160]), x, y, R);
          brightEdge(g, x, y, R, -1.4, -0.7);
          // Its towns, joined by roads, go over the edge one after the other. After a fifth of a turn the next ones are the same.
          for (let i = 0; i < 9; i++) for (let k = -1; k < 2; k++) {
            const a = -TAU / 4 + ((((i * 0.382 + t / 60) % 1) + k) * TAU) / SAME;
            const deep = R - 6 - ((i * 13.7) % 46);
            const [tx, ty] = [x + deep * Math.cos(a), y + deep * Math.sin(a)];
            for (let n = 0; n < 6; n++) oval(g, towns, tx + 5.4 * Math.sin(n * 2.4 + i) * (n / 5), ty + 2.6 * Math.cos(n * 2.4 + i) * (n / 5), n ? 0.7 : 1.3);
          }
        }));

        const s = t % ROUND;
        const turnsAt = (when: number) => Math.PI * (Math.floor(when / ROUND) + smooth(((((when % ROUND) + ROUND) % ROUND) - TURNS) / LONG));
        const [turned, before] = [turnsAt(t), turnsAt(t - 0.45)];
        const waves = momentOf(s, [-0.6], 3, 0.5) + momentOf(s, [ROUND - 0.6], 4, 0.5);
        const offers = momentOf(s, [OFFERS], TURNS - OFFERS, 0.4);
        const surprised = momentOf(s, [TURNS + LONG - 0.3], 1, 0.25);
        const laughs = momentOf(s, [LAUGHS], 5.6, 0.5);
        const points = momentOf(s, [POINTS], 2.6, 0.5);
        const shakes = laughs * Math.sin(s * 9);
        /** Which of them it is, that has the finger out: once the one and once the other. */
        const pointer = t % (2 * ROUND) < ROUND ? 1 : -1;

        for (const [x, side, late] of [[ONE, 1, 0], [OTHER, -1, 2.4]] as const) {
          const a = side > 0 ? turned : Math.PI - turned;
          const drags = side * Math.min(0.9, (turned - before) * 0.55);
          /** What lies in this direction for us, as it is for somebody who has turned. */
          const seen = ([dx, dy]: Place): Place => [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
          // The arm that is nearer to the other one. It changes while they turn, and then both hands are the same.
          const inner = Math.cos(a) * side >= 0 ? 1 : 0;
          const gaze = seen([side, -0.1]);
          const hands = [-1, 1].map((which, i) => {
            const rests: Place = [which * (15.6 + 0.8 * often(12, late + i)), 1 - 1.2 * often(10, late + i * 2)];
            const holds: Place = which < 0 ? [3, 3 + 0.7 * shakes] : [12.6, 10 - 0.9 * shakes];
            const waved: Place = [which * (17.4 + 2.6 * often(76)), -26];
            const lifted: Place = [which * 13, -25];
            const there = seen([side * 20, 1.6 * Math.sin(s * 5)]);
            const isInner = i === inner;
            const doesPoint = isInner && pointer === side ? points : 0;
            return mix(mix(mix(mix(rests, holds, laughs), waved, isInner ? waves : 0), lifted, isInner ? offers : 0), [there[0], there[1] - 5], doesPoint);
          }) as [Place, Place];
          at(g, x + 2 * often(3, late), HEIGHT + 1.8 * often(4, late) + 0.4 * shakes, a + 0.09 * often(5, late), SIZE, () => at(g, 0, PIVOT, 0, 1, () => {
            const [who, clothes] = side > 0 ? [her, hers] as const : [him, his] as const;
            floats(g, clothes, { late: drags, hands, legs: often(8, late) }, () => {
              // Nobody has told the hair which way is down.
              const strands = side > 0 ? 15 : 7;
              for (let i = 0; i < strands; i++) {
                const k = (i / (strands - 1)) * 2 - 1;
                const b = k * (side > 0 ? 2.3 : 1.1) + 0.08 * often(9, i * 1.4);
                const long = side > 0 ? 17 + 2 * Math.sin(i * 2.1) : 11.6;
                const bends = b - 1.5 * drags;
                line(g, who.ink, side > 0 ? 6.4 : 4, `M${7 * Math.sin(b)} ${-25 - 7 * Math.cos(b)}Q${long * 0.7 * Math.sin(b)} ${-25 - long * 0.7 * Math.cos(b)} ${long * Math.sin(bends)} ${-25 - long * Math.cos(bends)}`);
              }
            }, () => at(g, 0, -16.4, 0.06 * shakes, 1, () => head(g, who, { gaze: [0.9 * gaze[0], 0.7 * gaze[1]], open: blinks(t, side > 0 ? 7 : 16.6), brows: 1.6 * surprised + 0.8 * offers, says: 0.7 * surprised, laughs: Math.max(0.8 * laughs, 0.4 * waves), isMerry: laughs > 0.7 })));
            for (const [i, hand] of hands.entries()) {
              oval(g, who.skin.skin, ...hand, 2.9);
              if (i !== inner) continue;
              // "After you", with an open hand; and then the one finger, straight at the other one: "stay".
              if (offers > 0) for (const spread of [-0.5, -0.16, 0.18, 0.54]) line(g, who.skin.skin, 1.6, `M${hand}l${5.6 * offers * Math.sin(spread)} ${-5.6 * offers * Math.cos(spread)}`);
              if (pointer === side && points > 0) {
                const [[fx, fy], [ux, uy]] = [seen([side, 0]), seen([0, -1])];
                line(g, who.skin.skin, 1.9, `M${hand}l${6.4 * points * fx} ${6.4 * points * fy}M${hand}l${(1.6 * fx + 4 * ux) * points} ${(1.6 * fy + 4 * uy) * points}`);
              }
            }
          }));
        }
      },
    },
  };
};
