import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { outThere } from "./outThere";
import { robotOf } from "./robot";

/** Where the sleeping bag hangs, and how far beside it the robot stands, now on the one side and now on the other. */
const [BAG, BESIDE] = [98, 55];
/** Both are larger than they are written here. */
const [SLEEPER, ROBOT] = [1.16, 1.12];
/**
 * Twenty seconds. The left arm goes in, and it runs over to the other side; the right one goes in, and the left one comes up; back again; that
 * one goes in too, and it has both. Then the chin comes up, and when that is down again, so are both arms: up.
 */
const [ROUND, LEFT, RIGHT, LEFT_AGAIN, BOTH, CHIN, PRESSES, DOWN] = [20, 0.4, 5, 9.6, 11.6, 12.6, 15.2, 17];
/** So long it takes to put one of them in, and so long it is under way to the other side. */
const [PUTS, RUNS] = [1.7, 1.9];
/** Two round windows, and through them the other wing: how far apart its own windows are. */
const [GLASS, NEXT] = ["M-198 -54a25 25 0 1 0 50 0a25 25 0 1 0 -50 0ZM-132 -54a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z", 17];

/** Status: night in the station. The one in the sleeping bag is asleep, and the arms float up. The robot tucks one in, runs to the other side and tucks that one in, and the first one comes up. */
export const armsFloatUp: MakeOwnPage = (look) => {
  const kit = outThere(look);
  const { light, glass, tone, pick, wash, rim, steel, steelDark, plate, deck, stars, pane, pale, near, window, behind, shine, skins, head, TAU, ...ink } = kit;
  const { rail, robot } = robotOf(kit);
  const own = skins.brown;
  const [bag, bagDark, lining] = [wash(ink.coral, 0.84, 0.74), wash(ink.coral, 1, 0.58), wash(ink.amber, 0.74, 0.72)];
  const [pyjamas, pyjamasDark] = [wash(ink.blue, 0.46, 0.62), wash(ink.blue, 0.72, 0.46)];
  const hair = pick("#40303a", "#54465a");

  /** What is of the bag behind the one who sleeps in it: it hangs on two hooks, like a coat. */
  const back = (g: Pen) => {
    plate(g, steel, "M-22 -80H22V-76.6H-22Z", 0.7);
    for (const side of [-1, 1]) {
      line(g, steelDark, 1.6, `M${side * 14} -76V-73.6q0 2.4 ${side * 2.4} 2.4`);
      line(g, bagDark, 2, `M${side * 15} -71.6L${side * 13} -53`);
    }
    fill(g, lining, "M-17 -47C-17 -55 -13 -57.6 -8 -57.6H8C13 -57.6 17 -55 17 -47L16 -38H-16Z");
  };
  /** And what is before it. With each breath it gets a little wider. */
  const front = (g: Pen, breath: number) => {
    const w = 17 + 0.8 * breath;
    // It is filled with down, so that each part of it is round for itself: how wide it is at each seam, and how high that is.
    const seams = [[w, -48], [w + 1, -37], [w - 0.6, -26], [w - 3.6, -15], [w - 8, -4]];
    const down = seams.slice(1).map(([x, y], i) => `Q${Math.max(x, seams[i][0]) + 2.6} ${(y + seams[i][1]) / 2} ${x} ${y}`).join("");
    const up = [...seams].reverse().slice(1).map(([x, y], i, all) => { const [ox, oy] = i ? all[i - 1] : seams[4]; return `Q${-Math.max(x, ox) - 2.6} ${(y + oy) / 2} ${-x} ${y}`; }).join("");
    fill(g, bag, `M${w} -48${down}Q0 0 ${-seams[4][0]} -4${up}Q-9 -43.4 0 -43.4Q9 -43.4 ${w} -48Z`);
    line(g, lining, 2.4, `M${-w} -48Q-9 -43.4 0 -43.4Q9 -43.4 ${w} -48`);
    line(g, bagDark, 1, seams.slice(1, 4).map(([x, y]) => `M${-x} ${y}Q0 ${y + 4.4} ${x} ${y}`).join(""));
    line(g, bagDark, 1.2, "M0 -42.6V-24");
    oval(g, steel, 0, -23, 1.3);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          line(g, near, 5, GLASS);
          for (const x of [-173, -107]) for (let i = 0; i < 6; i++) oval(g, pale, x + 25 * Math.cos((i / 6) * TAU), -54 + 25 * Math.sin((i / 6) * TAU), 0.8);
        });
        deck(g);
        at(g, 0, 0, 0, ROBOT, () => rail(g, 8, 178));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => pane(g, GLASS, () => {
          stars(g, [-204, -88], [-72, -20], 34, 17);
          // The other wing: a long tube, cabin after cabin, and a wing for its power at the end.
          fill(g, near, "M-214 -44H-112Q-100 -44 -100 -52T-112 -62H-214Z");
          line(g, near, 1.6, "M-101 -53H-92");
          fill(g, near, "M-94 -78H-84V-56H-94ZM-94 -50H-84V-28H-94Z");
          for (let i = 0; i < 6; i++) {
            // One goes dark, and after a while somebody there cannot sleep either.
            const on = i === 0 ? 1 - smooth((t - 9) / 1.4) * (1 - smooth((t - 43) / 1.4)) : i === 1 ? 0 : 1;
            const [x, y] = [-122 - i * NEXT, -53];
            // Never round: a warm round light in a window would be a sun.
            const cabin = `M${x - 2.6} ${y - 3.4}h5.2q1.4 0 1.4 1.4v4q0 1.4 -1.4 1.4h-5.2q-1.4 0 -1.4 -1.4v-4q0 -1.4 1.4 -1.4Z`;
            fill(g, pale, cabin);
            g.globalAlpha = on;
            fill(g, light ? glass(tone(0.36, ink.blue), "#ffdf9e") : window(ink.amber, 0.7), cabin);
            g.globalAlpha = 1;
          }
        }));

        const s = t % ROUND;
        const goesIn = (when: number) => smooth((s - when - 0.3) / (PUTS - 0.3));
        const comesUp = (when: number, long = 2) => smooth((s - when) / long);
        /** How far each arm is up, from 0 to 1. */
        const ups = [
          1 - goesIn(LEFT) + comesUp(RIGHT + 0.6) - goesIn(LEFT_AGAIN) + comesUp(DOWN - 0.7, 2.4),
          1 - goesIn(RIGHT) + comesUp(DOWN - 0.3, 2.4),
        ];
        const chin = comesUp(CHIN, 1.8) * (1 - smooth((s - PRESSES - 0.6) / 1.4));
        const breath = often(15);
        const headAt: Place = [0, -56 - 2.6 * chin + 0.3 * breath];
        const shoulder = (side: number): Place => [side * 10.4, -50];
        const handAt = (i: number): Place => {
          const side = i ? 1 : -1;
          const up: Place = [side * (25 + 1.2 * often(9, i * 2)), -66 + 1.8 * often(12, i * 1.6)];
          return mix([side * 7, -34], up, ups[i]);
        };
        const inRoom = ([x, y]: Place): Place => [BAG + x * SLEEPER, y * SLEEPER];

        // Where the robot is: beside the one arm, and beside the other one. It goes round behind the bag.
        const goes = (from: number, long: number) => smooth((s - from) / long);
        const over = goes(LEFT + PUTS + 0.3, RUNS) - goes(RIGHT + PUTS + 0.3, RUNS);
        const nearer = goes(PRESSES - 1, 1.2) * (1 - goes(DOWN - 0.1, 0.7));
        const x = BAG - BESIDE + 2 * BESIDE * over + 15 * nearer;
        const isBehind = over > 0.13 && over < 0.87;
        const inward = 1 - 2 * over;

        /** Its hand is laid on an arm from above and goes down with it, and at the end it is on the head. Between that it is up, as one carries a tray. The hand under it is still to be seen: two hands, not one large one. */
        const above = (i: number): Place => { const [ax, ay] = inRoom(handAt(i)); return [ax + (i ? 8 : -8), ay - 10.4]; };
        const carried: Place = [x + 3 * inward, -80 + 1.4 * often(10)];
        const [atLeft, atRight, onHead] = [above(0), above(1), inRoom([headAt[0] - 2, headAt[1] - 24])];
        let to = mix(carried, atLeft, Math.max(1 - goes(LEFT + PUTS, 0.6), goes(LEFT_AGAIN - 0.6, 0.6) * (1 - goes(BOTH - 0.2, 0.7)), goes(DOWN + 0.9, 1.6)));
        to = mix(to, atRight, goes(RIGHT - 0.6, 0.6) * (1 - goes(RIGHT + PUTS, 0.6)));
        const higher: Place = [BAG - 26, -100];
        to = mix(to, higher, goes(PRESSES - 1.7, 0.9) * (1 - goes(DOWN + 0.5, 1)));
        to = mix(to, onHead, goes(PRESSES - 0.8, 1) * (1 - goes(DOWN - 0.1, 0.7)));
        const pleased = goes(BOTH, 0.6) * (1 - goes(CHIN + 0.4, 0.4));
        const amazed = goes(CHIN + 0.5, 0.4) * (1 - goes(PRESSES + 0.8, 0.6)) + goes(DOWN + 0.4, 0.4) * (1 - goes(ROUND - 0.7, 0.6));
        const looksTo: Place = [to[0] - x, to[1] + 34];
        const far = Math.hypot(...looksTo) || 1;
        /** Its lamp goes behind the bag with it, and what it gives goes softly from the one side of the sleeper to the other. */
        const hidden = smooth(over / 0.13) * smooth((1 - over) / 0.13);
        const gives = (much: number) => shine(g, x - 9.6 * ROBOT, -46 * ROBOT, 48, much);
        const itself = () => {
          const small = ([px, py]: Place): Place => [px / ROBOT, py / ROBOT];
          at(g, 0, 0, 0, ROBOT, () => robot(g, x / ROBOT, {
            to: small(to), gaze: mix([0.9 * (looksTo[0] / far), 0.9 * (looksTo[1] / far)], [0.8, -0.8], Math.max(amazed, 0)), open: blinks(t, 4.2) * (1 - 0.86 * pleased), lids: 0.5 * (1 - amazed) * (1 - pleased),
            // Its elbow is always up and outside: so the hand comes from above, and nobody is seized.
            bendsTo: [-0.9 * inward, -0.7], half: 30, lit: 1, mitten: { wool: wash(ink.amber, 0.8, 0.8), cuff: wash(ink.sand, 0.5, 0.86), thumb: inward > 0 ? 1 : -1 },
            shows: () => {
              // A moon and two hills: the sign for "asleep".
              oval(g, wash(ink.lamp, 0.9, 0.9), 0, -0.4, 3);
              oval(g, light ? tone(0.84, ink.line) : tone(0.1, ink.hull), 1.5, -1.2, 2.6);
            },
          }));
        };
        gives(hidden);
        if (isBehind) itself();

        at(g, BAG, 0, 0.012 * often(6), SLEEPER, () => {
          back(g);
          for (const [i, side] of [-1, 1].entries()) {
            const [from, to] = [shoulder(side), handAt(i)];
            const bent = elbow(from, to, 12.4, [side * 0.7, 0.8]);
            for (const [colour, wide] of [[pyjamasDark, 6.8], [pyjamas, 5.8]] as const) line(g, colour, wide, `M${from}L${bent}L${mix(to, bent, 0.24)}`);
            oval(g, own.skin, ...to, 3);
            // What hangs from the wrist, if there were a down.
            for (const k of [-1, 0, 1]) line(g, own.skin, 1.5, `M${to}l${side * (3.6 - Math.abs(k)) * 0.9} ${k * 1.5 - 1.4 * ups[i]}`);
          }
          line(g, own.shade, 6, `M0 -50L${headAt[0]} ${headAt[1] - 2}`);
          fill(g, pyjamas, "M-11 -40C-12.6 -50 -9 -54.6 -5 -55H5C9 -54.6 12.6 -50 11 -40Z");
          line(g, pyjamasDark, 1.2, "M-4.6 -54.6L0 -50L4.6 -54.6");
          at(g, ...headAt, 0.05 * often(5) * (1 - chin), 1, () => {
            for (let i = 0; i < 9; i++) {
              const a = (i / 8 - 0.5) * 3.1 + 0.1 * often(8, i * 1.6);
              line(g, hair, 3.6, `M${6 * Math.sin(a)} ${-10 - 6 * Math.cos(a)}Q${11 * Math.sin(a)} ${-10 - 11 * Math.cos(a)} ${14 * Math.sin(a + 0.16)} ${-10 - 14 * Math.cos(a + 0.16)}`);
            }
            head(g, { skin: own, hair: "short", ink: hair, whiskers: hair }, { gaze: [0, 0.8 - 2.6 * chin], open: 0, says: 0.35 + 0.3 * breath + 0.4 * chin });
          });
          front(g, breath);
        });

        gives(1 - hidden);
        if (!isBehind) itself();
      },
    },
  };
};
