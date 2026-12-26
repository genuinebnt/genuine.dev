import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

const [CHILD, TABLE] = [10, 60];
/** Seconds of every twenty: until the first one it is held out, then the child lets go of it, shakes its hand twice, and holds it out again. */
const [KEEPS, OPENS, SHAKES, AGAIN] = [4.4, 4.9, [8, 11.8], 15.4] as const;
/** How long each half of an arm is. */
const ARM = 7.7;
/** The string on the wall with what has been painted lately: where each picture hangs, and what is on it. */
const PICTURES = [[-132, "M-5 5V-1L0 -5L5 -1V5ZM2 -4V-6.4H4V-2Z"], [-88, "M-5 2Q0 -4 4 0L7 -3V5L4 2Q0 6 -5 2Z"], [70, "M-1 6V0H1V6ZM0 -7a4 4 0 1 0 .1 0Z"], [98, "M-6 3H6L4 6H-4ZM-.6 2V-6L5 1.4Z"], [152, "M0 6V0M0 0a2.6 2.6 0 1 1 .1 0M-1 5Q-5 4 -5 1Q-1 1 -1 5Z"]] as const;
/** How the string hangs. */
const stringAt = (x: number) => -87 + 5 * Math.cos((x - 20) / 74);

/** Guestbook: a greeting. This one is for you, whoever you are; careful, it is not quite dry. */
export const paperHeart: MakeOwnPage = (look) => {
  const kit = quietPark(look);
  const { ground, shine, glass, ink, pick, edge, wood, woodDark } = kit;
  const { skinOf, hairOf, warmEdge, face } = faces(look, kit);
  const { pale, near, behind } = smallTown(look);
  const small = skinOf("light");
  const hair = hairOf([58, 46, 50]);
  const [red, redDark] = [ink(0.98, 0.84, [222, 34, 62]), ink(0.96, 0.66, [164, 14, 42])];
  const [jumper, jumperDark] = [ink(0.88, 0.68, [242, 204, 118]), ink(0.92, 0.56, [222, 174, 84])];
  const [overalls, overallsDark] = [ink(0.8, 0.58, [104, 128, 162]), ink(0.86, 0.48, [80, 104, 140])];
  const [glue, glueEdge] = [pick("#ffffff", "#e6e2e4"), pick("rgba(128,150,178,.95)", "rgba(120,124,140,.9)")];

  /** A heart cut out by somebody of four, 26 wide: one half is larger, and it has corners. */
  const HEART = "M-.6 12.6L-7.6 6.6L-13.4 -1.4L-13 -8L-8.6 -12L-3.4 -10.8L-.2 -6.4L3.4 -11.4L8.4 -11.8L12 -7.6L11.4 -.6L6.6 6.4Z";
  const blob = (g: Pen, x: number, y: number, rx: number, ry = rx) => {
    oval(g, glueEdge, x, y, rx + 0.4, ry + 0.4);
    oval(g, glue, x, y, rx, ry);
  };
  /** The heart, with a smaller one on it, and glue wherever there was room. */
  const paper = (g: Pen) => {
    fill(g, red, HEART);
    line(g, redDark, 0.6, HEART);
    at(g, 0.4, -1.4, 0.24, 0.52, () => {
      for (const [x, y, r] of [[-11, 3, 3], [9.6, 4, 3.4], [2, -9, 3], [0, 12, 2.6]] as const) blob(g, x, y, r);
      fill(g, ink(0.96, 0.76, [246, 168, 176]), HEART);
    });
    blob(g, -9.6, -6.6, 1.3);
  };
  /** The low table, with the lamp and the bottle that ran out. */
  const table = (g: Pen) => {
    for (const x of [-20, 20]) line(g, woodDark, 2.6, `M${x} -20V1`);
    fill(g, wood, "M-24 -22.6H24V-19H-24Z");
    // The bottle lies on its side, and a puddle has come out of it.
    fill(g, glueEdge, "M-3 -22.6Q-1 -24 4 -23.6V-22.6Z");
    fill(g, pick("#e9eef4", "#c2c4cc"), "M4 -29.4H15V-22.6H4Z");
    line(g, edge, 0.5, "M4 -29.4H15V-22.6H4Z");
    fill(g, ink(0.9, 0.7, [240, 166, 80]), "M4 -28L-.6 -26V-25L4 -24Z");
    // The one light.
    const [tin, tinDark] = [ink(0.84, 0.64, [112, 156, 168]), ink(0.8, 0.6, [112, 156, 168])];
    line(g, tinDark, 1.8, "M-11 -23V-38Q-11 -45 -17 -45");
    fill(g, tinDark, "M-15 -24.8H-7V-22.6H-15Z");
    fill(g, glass("#fdeecb", "#ffe0a2"), "M-22.6 -38.6Q-18 -34.6 -12.4 -38.6Z");
    fill(g, tin, "M-24 -38.4C-24 -45 -20.4 -48 -17 -48C-13.4 -48 -11 -45 -11 -38.4Z");
  };
  /** 48 high, and four years old. */
  const child = (g: Pen, toes: number, turn: number, down: number, open: number, hopes: number) => {
    for (const side of [-1, 1]) {
      line(g, overallsDark, 6, `M${side * 4.4} -14V${-4 - toes}`);
      fill(g, ink(0.88, 0.6, [126, 164, 140]), `M${side * 4.6 - 4} 1Q${side * 4.6 - 4.4} -4.6 ${side * 4.6} ${-4.8 - toes}Q${side * 4.6 + 4.4} -4.6 ${side * 4.6 + 4} 1Z`);
    }
    at(g, 0, -toes, 0, 1, () => {
      fill(g, jumper, "M-9.6 -14C-10.6 -22 -11 -27 -6.6 -29.6Q0 -31.6 6.6 -29.6C11 -27 10.6 -22 9.6 -14Z");
      fill(g, overalls, "M-10.2 -9.6C-11 -15 -11.2 -20 -10.8 -22.4H10.8C11.2 -20 11 -15 10.2 -9.6Q0 -7.6 -10.2 -9.6Z");
      line(g, overalls, 2.4, "M-6.4 -22L-5.4 -30M6.4 -22L5.4 -30");
      at(g, 0, -38.8, 0.07 * hopes, 1, () => {
        oval(g, hair, -turn * 1.6, -1.8, 10.2, 9.6);
        const { x } = face(g, small, hair, { turn, open, r: 1.6, lift: 0.5 + hopes, smile: 1.4 * hopes + 0.1, down });
        at(g, -turn * 1.7, 0, 0, 1, () => fill(g, hair, "M-9.4 .6C-10.4 -8 -6 -11 0 -11C6 -11 10.4 -8 9.4 .6C8.8 -2.4 8 -3.6 7 -4.6L-7 -4.6C-8 -3.6 -8.8 -2.4 -9.4 .6Z"));
        warmEdge(g, 1, 10.2, 10, -1.6);
        // It has got everywhere.
        blob(g, x * 1.1 + 1.2, 1.6 + down * 0.5, 1.2, 0.9);
      });
    });
  };
  /** An arm, or only as much of it, from the hand on, as `seen` says from 0 to 1. */
  const arm = (g: Pen, side: number, up: number, bends: Place, hand: Place, seen = 1) => {
    const shoulder: Place = [side * 8.4, -26.6 - up];
    const bent = elbow(shoulder, hand, ARM, bends);
    const way = seen > 0.5 ? [mix(bent, shoulder, seen * 2 - 1), bent, hand] : [mix(hand, bent, seen * 2), hand];
    for (const [colour, wide] of [[jumperDark, 6], [jumper, 5]] as const) line(g, colour, wide, `M${way.join("L")}`);
  };
  /** An open hand with its five fingers, which point up. */
  const openHand = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
    oval(g, small.skin, 0, 0, 2.9, 2.7);
    for (const angle of [-1.2, -0.55, -0.1, 0.35, 0.8]) line(g, small.skin, 1.5, `M0 0L${5 * Math.sin(angle)} ${-5.2 * Math.cos(angle)}`);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        ground(g);
        shine(g, TABLE - 17, -41, 46, 1.25);
        at(g, TABLE, 0, 0, 1, () => table(g));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          line(g, near, 0.8, `M${Array.from({ length: 36 }, (_, i) => -330 + i * 16).map((x) => `${x} ${stringAt(x).toFixed(1)}`).join("L")}`);
          // Somebody opens the door now and then, and they all lift a little, one after the other.
          PICTURES.forEach(([x, motif], i) => at(g, x, stringAt(x), 0.02 * often(6, i) + 0.16 * momentOf((t + 60 - i * 0.35) % 30, [12], 1, 1), 1, () => {
            fill(g, pale, "M-10 1H10V24H-10Z");
            fill(g, near, "M-7 -1.6h1.8v5h-1.8ZM5.2 -1.6h1.8v5h-1.8Z");
            at(g, 0, 13, 0, 1, () => { fill(g, near, motif); line(g, near, 1, motif); });
          }));
        });
        const stuck = smooth((since - KEEPS) / 1.1) * (1 - smooth((since - AGAIN) / 1.2));
        const out = 1 - stuck;
        const shakes = momentOf(since, SHAKES, 1.7, 0.25);
        const asks = momentOf(since, [SHAKES[0] + 2], 1.5, 0.3);
        const lets = smooth((since - OPENS) / 0.7) * (1 - smooth((since - AGAIN) / 0.9));
        const [toes, flaps] = [1.6 * out, Math.sin(since * TAU * 2.6) * shakes];
        at(g, CHILD, 0, 0, 1, () => {
          child(g, toes, -0.85 * stuck * (1 - asks), 0.7 + 0.5 * stuck * (1 - asks), blinks(t, 3), out + 0.2 * asks);
          const [x, y] = mix([0.6 + 0.4 * often(9), -17.4 - toes + 0.4 * often(15)], [-27 + 2 * flaps, -21.4 + 1.4 * Math.abs(flaps)], stuck);
          const size = 1.3 + 0.014 * often(15);
          const left = mix([0.6 - 13 * size, -16.6 - toes], [-20 + 1.4 * flaps, -28.6], stuck);
          const right = mix([x + 12 * size, y + 0.8], [18, -31 + 0.6 * often(13)], lets);
          const turned = 0.06 + 0.03 * often(9) + 0.5 * flaps;
          // The heart goes aside from behind the hand: at first only the hand is on this side of it, and in the end the whole arm.
          const leftArm = (seen = 1) => arm(g, -1, toes, [stuck - 1, 1.3 * stuck - 0.3], [left[0], left[1]], seen);
          const rightArm = () => arm(g, 1, toes, [1 - 0.7 * lets, 1.3 * lets - 0.3], [right[0], right[1]]);
          leftArm();
          if (lets <= 0.5) rightArm();
          at(g, x, y, turned, size, () => paper(g));
          if (stuck > 0.5) {
            leftArm(2 * stuck - 1);
            openHand(g, left[0], left[1], -0.5 + 0.3 * flaps);
          } else oval(g, small.skin, left[0], left[1], 2.9, 2.7);
          if (lets > 0.5) {
            rightArm();
            // A thread of glue hangs from it for a while, longer and longer.
            const hangs = smooth((since - OPENS - 0.3) / 0.5) * (1 - smooth((since - OPENS - 7.5) / 1.4));
            const [ends, long] = [1.4 * Math.sin(since * 4.4) * Math.exp((OPENS - since) / 1.6), hangs * (5 + 1.5 * Math.min(6, since - OPENS))];
            if (hangs > 0) {
              line(g, glueEdge, 0.7 * hangs, `M${right[0] + 3} ${right[1] - 0.4}q${ends * 0.3} ${long * 0.6} ${ends} ${long}`);
              blob(g, right[0] + 3 + ends, right[1] - 0.4 + long, 1.1 * hangs, 1.5 * hangs);
            }
            openHand(g, right[0], right[1], 0.24);
          } else oval(g, small.skin, right[0], right[1], 2.9, 2.7);
        });
      },
    },
  };
};
