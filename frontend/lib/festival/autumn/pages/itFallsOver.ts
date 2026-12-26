import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** Seconds of every twenty: it sways, it falls on its nose, somebody sets it up again with a hand under its neck, brings with the other what has come off, and lets go. */
const [SWAYS, FALLS, LIES, UP, BRINGS, LETS_GO] = [5.2, 8.2, 8.8, 11.4, 13.6, 18.2];
/** At the beginning both hands have just let go. */
const BEGINS = 0.6;
/** It is built as if it looked to the left. On the page it is the other way round, and falls to where there is room: x becomes this much less x. */
const TURNED = 94;
/** The tea light on the table. */
const LIGHT = 204;
/** The child behind the table: where its head is, how large that is, how far apart and how high its shoulders are, how long each half of an arm is, and how large a hand. */
const [CHILD, LARGE, SHOULDERS, ARM, HAND] = [123, 2, { x: 17, y: -42 }, 14, 0.75] as const;
/** All of them are drawn this large, seen from between the two. */
const SIZE = 0.92;
/** It falls over its front feet. */
const FOOT = { x: 23, y: 0 };

type Pose = readonly [x: number, y: number, turn: number];
type Part = { is: "far" | "near" | "belly" | "head" | "cup"; built: Pose };
/** Its parts, the furthest first, and where each belongs. */
const PARTS: readonly Part[] = [
  { is: "far", built: [30, -18, 0.18] },
  { is: "far", built: [43, -18, -0.16] },
  { is: "belly", built: [36, -25, 0] },
  { is: "near", built: [27, -16, 0.3] },
  { is: "near", built: [46, -16, -0.28] },
  { is: "head", built: [17, -44, 0] },
  { is: "cup", built: [16.4, -51, -0.16] },
];
/** Each time something else comes off: its hat, its head with the hat on it, and its hat again. There it lies, and so far has the rest leaned over: with its head it stands on its nose, without it on its chest. */
const LOST: readonly { is: Part["is"]; index: number; lies: Pose; over: number }[] = [
  { is: "cup", index: 6, lies: [-57, -2.4, 0.3], over: -1.27 },
  { is: "head", index: 5, lies: [-59, -8, -6.5], over: -1.75 },
  { is: "cup", index: 6, lies: [-57, -2.4, 0.3], over: -1.27 },
];
/** Where the hat sits, seen from the middle of the head. */
const ON_HEAD = { x: PARTS[6].built[0] - PARTS[5].built[0], y: PARTS[6].built[1] - PARTS[5].built[1], turn: PARTS[6].built[2] };

/** One series: an animal of chestnuts and toothpicks, a hat for it, and it is finished. It stands. Nobody breathes. It falls over. */
export const itFallsOver: MakeOwnPage = (look) => {
  const { light, ground, shine: shines, burns, glass, maple, leafInk, sleeve, pick, ink, dark, pale, near, behind, wood, woodDark, skinOf, hairOf, face, warmEdge } = quietWood(look);
  const own = skinOf("tan");
  const { skin, shade } = own;
  const [hair, wool, woolDark] = [hairOf([84, 56, 46]), ink(0.94, 0.78, [236, 172, 70]), ink(0.94, 0.64, [204, 130, 48])];
  const [nut, nutDark, shine, spot] = [ink(0.94, 0.74, [138, 66, 38]), ink(0.96, 0.6, [98, 44, 28]), ink(0.7, 0.6, [214, 140, 96]), pick("#ecd6b4", "#c9b190")];
  const [pick1, pick2] = [ink(0.9, 0.76, [226, 186, 126]), ink(0.88, 0.56, [186, 142, 88])];
  const [jumper, jumperDark] = [ink(0.94, 0.7, [78, 140, 142]), ink(0.94, 0.5, [36, 78, 82])];
  // The arms lie in front of the chest, and in one colour with it nobody could tell where they begin.
  const chest = ink(0.94, 0.58, [54, 106, 110]);

  const draws: Record<Part["is"], (g: Pen) => void> = {
    far: (g) => line(g, pick2, 2, "M0 -8V18"),
    near: (g) => line(g, pick1, 2.2, "M0 -8V16"),
    belly: (g) => {
      oval(g, nut, 0, 0, 15, 12);
      fill(g, nutDark, "M-14 4Q-8 12 2 12Q12 11 15 0Q8 7 0 7.4Q-9 7.6 -14 4Z");
      oval(g, shine, -5, -6.6, 4.6, 1.9, -0.3);
    },
    // The pale patch every chestnut has is its face.
    head: (g) => {
      line(g, pick1, 2, "M5 6L12 14");
      oval(g, nut, 0, 0, 9.6, 8.6);
      oval(g, spot, -3.4, 1.2, 5.6, 5);
      oval(g, dark, -5.6, 0.2, 1.3, 1.5);
      oval(g, dark, -1.6, 0.2, 1.3, 1.5);
      line(g, dark, 0.8, "M-5 3.6q1.4 .9 2.8 0");
      oval(g, shine, 3, -5.4, 2.6, 1.1, 0.4);
    },
    cup: (g) => {
      fill(g, woodDark, "M-7.4 1.6C-8 -6 8 -6 7.4 1.6Q0 3.8 -7.4 1.6Z");
      line(g, woodDark, 1.6, "M0 -4Q.4 -7 2.6 -8");
      line(g, wood, 0.6, "M-4.6 -1.4l1.8 1.8M-1 -2.4l1.8 1.8M2.6 -2l1.8 1.8");
    },
  };
  /** As large as a chestnut is beside it. */
  const teaLight = (g: Pen) => {
    fill(g, pick("#b9bec6", "#6d6a70"), "M-12 0L-12.6 -9.4H12.6L12 0Q0 1.6 -12 0Z");
    line(g, pick("#979da7", "#4e4b52"), 0.6, "M-8.4 -8V.4M-4 -8V.8M.4 -8V1M4.8 -8V.8M9 -8V.4");
    oval(g, pick("#d4d8de", "#8b868a"), 0, -9.4, 12.8, 2.6);
    oval(g, glass("#f6f1e6", "#ffe2a4"), 0, -9.2, 11, 1.9);
    line(g, dark, 0.9, "M0 -9Q.2 -11 -.2 -12.6");
    if (!burns) return;
    fill(g, "#f7a64a", "M-3 -12.8C-3.4 -17 -.6 -19 .2 -24C1.6 -19 3.6 -17 3 -12.8Q0 -9.6 -3 -12.8Z");
    fill(g, "#fff0c0", "M-1.7 -12.6C-1.8 -15.4 -.4 -16.6 .1 -19.4C1 -16.6 1.9 -15.4 1.7 -12.6Q0 -10.8 -1.7 -12.6Z");
  };
  type Child = { leans: Place; tilts: number; turn: number; down: number; open: number; lift: number; smile: number; holdsBreath: number };
  /** The child, as far as it is to be seen behind the table: its jumper and its face. */
  const child = (g: Pen, { leans: [lx, ly], tilts, turn, down, open, lift, smile, holdsBreath }: Child) => {
    const top = SHOULDERS.y + ly;
    fill(g, chest, `M${CHILD - 25 + lx * 0.4} 0C${CHILD - 27 + lx * 0.7} ${top + 22} ${CHILD - 25 + lx} ${top + 4} ${CHILD - 14 + lx} ${top - 5}H${CHILD + 14 + lx}C${CHILD + 25 + lx} ${top + 4} ${CHILD + 27 + lx * 0.7} ${top + 22} ${CHILD + 25 + lx * 0.4} 0Z`);
    fill(g, shade, `M${CHILD - 7 + lx} ${top - 12}H${CHILD + 7 + lx}V${top - 3}Q${CHILD + lx} ${top + 3} ${CHILD - 7 + lx} ${top - 3}Z`);
    line(g, jumperDark, 3.6, `M${CHILD - 9 + lx} ${top - 4.4}Q${CHILD + lx} ${top + 3.6} ${CHILD + 9 + lx} ${top - 4.4}`);
    at(g, CHILD + 1.2 * lx, top - 25 + ly * 0.2, tilts, LARGE, () => {
      oval(g, hair, -turn * 1.8, -1, 10, 9.6);
      const { x, mouth, wide } = face(g, own, hair, { turn, down, open, lift, smile, blush: 0.7 * holdsBreath, r: 1.5 });
      if (holdsBreath > 0.1) {
        // As long as it stands: two full cheeks and a very small mouth.
        g.save();
        g.clip(new Path2D("M-8.6 0A8.6 8.9 0 0 0 8.6 0A8.6 8.9 0 0 0 -8.6 0Z"));
        oval(g, skin, x, mouth + 0.4, 3.8 * wide, 1.7);
        g.restore();
        oval(g, dark, x, mouth + 0.2, 1.1 * wide, 0.8);
      }
      fill(g, hair, "M-9 1C-9.8 -4 -8.6 -7 -7.6 -7.8L8 -7.8C8.8 -6 9.6 -3 9 1Q8.2 -2 6.6 -4.6Q0 -3 -6.4 -4.6Q-8.2 -2 -9 1Z");
      fill(g, wool, "M-10 -4.4C-11 -15.4 11 -15.4 10 -4.4Q0 -8 -10 -4.4Z");
      line(g, woolDark, 2.6, "M-9.8 -4.8Q0 -8.4 9.8 -4.8");
      oval(g, woolDark, 0, -13, 2.6);
      warmEdge(g, 1, 9.8, 9.4, -1.6);
    });
  };
  /** Where a hand is: what it holds is at x, y, and its wrist lies in that direction from there. */
  type Grip = readonly [x: number, y: number, wrist: number];
  /** An arm from its shoulder over its elbow to the wrist of a hand. */
  const arm = (g: Pen, shoulder: Place, [x, y, wrist]: Grip, bends: Place, hand: () => void) => {
    const end: Place = [x + 23.8 * HAND * Math.cos(wrist), y + 23.8 * HAND * Math.sin(wrist)];
    sleeve(g, jumper, jumperDark, 10.4, `M${shoulder}L${elbow(shoulder, end, ARM, bends)}L${end}`);
    at(g, x, y, wrist, HAND, () => {
      line(g, jumperDark, 3, "M23.4 -6.6V6.6");
      hand();
    });
  };
  /** The open hand that comes from below and carries: its palm up, the four fingers side by side, and the thumb away from them. */
  const palm = (g: Pen) => {
    line(g, skin, 8.4, "M20 0H14");
    line(g, shade, 5.4, "M12 1.6Q4 4 -3.4 .6");
    line(g, skin, 5, "M12 0Q4 2.4 -4.4 -1.4");
    oval(g, skin, 12.6, 0.4, 7, 5.6);
    line(g, skin, 4.4, "M13 -2.6Q9.4 -6 8.6 -10.4");
  };
  /** The hand that holds something between thumb and finger. */
  const tweezes = (g: Pen, opens: number) => {
    at(g, 0, 0, -0.32, 1, () => {
      oval(g, skin, 14, 5.6, 7.4, 6.6, 0.5);
      for (const [fx, fy] of [[7.4, 8.4], [9.6, 11], [12.8, 12.6]] as const) { oval(g, shade, fx - 0.5, fy + 0.5, 3, 2.6); oval(g, skin, fx, fy, 3, 2.6); }
      line(g, skin, 4.6, `M11.4 6.4Q6 7.4 ${2.2 + opens} ${2.4 + 2.6 * opens}`);
      line(g, skin, 4.6, `M12 1.6Q6.4 -5.6 ${2 + opens} ${-1.8 - 3.4 * opens}`);
      line(g, shade, 0.6, `M9.4 7.8Q6 8.6 ${3.4 + opens} ${5 + 2.6 * opens}`);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The yard of the school, and the chestnut tree in the middle of it.
          fill(g, pale, "M-300 0V-34H-246V-46H-240V-34H-206L-198 -50L-190 -34H-156V0ZM-201 -50V-62L-198 -67L-195 -62V-50Z");
          for (const x of [-290, -274, -258, -232, -216, -178, -164]) fill(g, near, `M${x} -26h7v11h-7Z`);
          fill(g, near, "M-106 0L-103 -34H-94L-91 0Z");
          fill(g, near, "M-146 -44C-150 -62 -130 -70 -122 -68C-116 -84 -84 -86 -76 -70C-60 -72 -50 -56 -56 -44C-62 -32 -84 -36 -98 -33C-114 -30 -142 -28 -146 -44Z");
          for (const [x, high] of [[142, 13], [158, 13], [174, 13], [190, 13], [206, 13]] as const) fill(g, pale, `M${x} 0V${-high}h2.4V0Z`);
          fill(g, pale, "M136 -11.4H222V-9.4H136Z");
        });
        ground(g, light ? [190, 146, 104] : [104, 78, 58]);
        maple(g, -6, -2, 0.4, 10, leafInk(() => 0.5), 0.6);
        // One is still at home.
        at(g, -36, -7, 0, 1.5, () => {
          line(g, ink(0.86, 0.6, [132, 150, 74]), 1, "M-6.6 -3L-10 -6M-3 -6L-4.6 -10M2.6 -6L4 -10M6.4 -3L10 -5.6M-7.4 1L-11 1M7.4 1L11 1");
          oval(g, ink(0.86, 0.6, [150, 164, 84]), 0, 0, 7.6, 6.4);
          fill(g, pick("#f1ead2", "#b9b094"), "M-5 -1.4Q0 -6 5 -1.4Q4 3.6 0 3.6Q-4 3.6 -5 -1.4Z");
          oval(g, nut, 0, 0, 4.2, 3.3);
        });
        shines(g, LIGHT, -16, 66);
        at(g, LIGHT, 0, 0, 1, () => teaLight(g));
      },
      moves: (g, t) => {
        behind(g, () => {
          // The tree lets go of a leaf now and then.
          for (const [late, x] of [[0, -118], [21, -74], [40, -132]] as const) {
            const k = ((t + late) % 60) / 12;
            if (k < 1) at(g, x + 9 * Math.sin(k * 9), -40 + 40 * k, 6 * k, 1, () => fill(g, near, "M0 -3.6L3 0L0 3.6L-3 0Z"));
          }
        });
        const now = (t + BEGINS) % 60;
        const since = now % 20;
        const lost = LOST[Math.floor(now / 20)];
        const wobbles = smooth((since - SWAYS) / 2.6) * (1 - smooth((since - FALLS) / 0.2));
        const falls = Math.min(1, Math.max(0, (since - FALLS) / (LIES - FALLS))) ** 2;
        const rises = smooth((since - UP - 1) / 1.4);
        const down = falls * (1 - rises);
        const tips = 0.012 * Math.sin(now * 5) * (1 - smooth((since - SWAYS) / 1)) + wobbles * (0.07 * Math.sin((since - SWAYS) * 3.4) - 0.05) + lost.over * down;
        /** Where something that belongs at x, y is when all of it leans over its front feet. */
        const leaning = ([x, y, turn]: Pose): Pose => {
          const [dx, dy] = [x - FOOT.x, y - FOOT.y];
          return [FOOT.x + dx * Math.cos(tips) - dy * Math.sin(tips), FOOT.y - 5 * down + dx * Math.sin(tips) + dy * Math.cos(tips), turn + tips];
        };
        const rolls = smooth((since - LIES + 0.1) / 1.1);
        const back = smooth((since - BRINGS - 1.2) / 1.9);
        /** Where a part is now: in the animal, on the table, or in the hand that brings it back. */
        const place = (part: Part): Pose => {
          const inIt = leaning(part.built);
          if (part.is === "cup" && lost.is === "head") {
            const [x, y, turn] = place(PARTS[lost.index]);
            return [x + ON_HEAD.x * Math.cos(turn) - ON_HEAD.y * Math.sin(turn), y + ON_HEAD.x * Math.sin(turn) + ON_HEAD.y * Math.cos(turn), turn + ON_HEAD.turn];
          }
          if (PARTS[lost.index] !== part) return inIt;
          const [x, y, turn] = mix(mix(inIt, lost.lies, rolls), inIt, back);
          return [x, y - 3 * Math.sin(back * Math.PI) - 4 * Math.sin(rolls * Math.PI), turn];
        };
        // One hand sets it up and holds it; the other one brings what has come off, and holds it until it stays. Until then both are under the table.
        const holds = momentOf(since, [UP], LETS_GO - UP - 0.9, 0.9);
        const brings = momentOf(since, [BRINGS], LETS_GO - BRINGS - 0.8, 1);
        const leans: Place = [-11 * brings * back + 3 * brings * (1 - back) - 2 * wobbles, 2 * wobbles];
        const shoulderOf = (side: number): Place => [CHILD + side * SHOULDERS.x + leans[0], SHOULDERS.y + leans[1]];
        const under = (side: number): Grip => [CHILD + side * 19, 3.4, -Math.PI / 2];
        const [bx, by] = leaning([20, -30, 0]);
        const holding: Grip = [TURNED - bx, Math.min(-12, by + 5), 0.2 * rises - 0.5 * (1 - rises)];
        const [px, py] = place(PARTS[lost.index]);
        const [dx, dy] = lost.is === "head" ? [9.4, 1] : [7, -1];
        // On its way past the chest the hand is ahead of the elbow, else the arm would have to fold up.
        const bringing: Grip = [TURNED - px + dx, Math.min(-3, py + dy), -1.5 + 1.7 * back + 1.1 * Math.sin(back * Math.PI)];
        const waits = smooth((since - 1.6) / 1) * (1 - smooth((since - FALLS - 0.2) / 0.2));
        const oh = momentOf(since, [FALLS + 0.2], UP - FALLS - 0.4, 0.25);
        const works = Math.max(holds, brings);
        const glad = Math.max(0, 1 - waits - oh - works);
        at(g, TURNED / 2 + 30, 0, 0, SIZE, () => {
          g.translate(-TURNED / 2 - 30, 0);
          g.beginPath();
          g.rect(-60, -130, 300, 130);
          g.clip();
          child(g, {
            leans, tilts: -0.1 * waits + 0.1 * glad * Math.sin((t / 60) * TAU * 27) - 0.05 * brings * back,
            turn: -0.75 * (waits + glad) - 0.1 * oh - (0.7 * back - 0.5 * brings * (1 - back)) * works, down: 0.6 + 0.8 * works + 1.4 * oh - 0.3 * glad,
            open: blinks(t, 8.6) * (1 + 0.2 * waits), lift: 0.3 + 0.8 * waits + 1.2 * oh, smile: 1.7 * glad + 0.8 * works - 0.5 * oh, holdsBreath: waits,
          });
          // This arm is behind the animal, so that one sees all of what it sets up.
          arm(g, shoulderOf(-1), mix([...under(-1)], [...holding], holds) as unknown as Grip, [1.6 * rises - 1, rises], () => palm(g));
          g.save();
          g.transform(-1, 0, 0, 1, TURNED, 0);
          for (const part of PARTS) { const [x, y, turn] = place(part); at(g, x, y, turn, 1, () => draws[part.is](g)); }
          g.restore();
          arm(g, shoulderOf(1), mix([...under(1)], [...bringing], brings) as unknown as Grip, [1, 0.6], () => tweezes(g, 1 - momentOf(since, [BRINGS + 0.8], LETS_GO - BRINGS - 1, 0.3)));
        });
      },
    },
  };
};
