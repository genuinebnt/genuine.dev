import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** Seconds of every twenty: it sways, it falls on its nose, a hand sets it up again, the other one brings what has come off, and both let go. */
const [SWAYS, FALLS, LIES, UP, BRINGS, LETS_GO] = [5.2, 8.2, 8.8, 11.4, 13.6, 18.2];
/** At the beginning the two hands have just let go. */
const BEGINS = 0.6;
/** It is built as if it looked to the left. On the page it is the other way round, and falls to where there is room: x becomes this much less x. */
const TURNED = 100;
/** The tea light on the table. */
const LIGHT = 204;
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
/** Each time something else comes off: its hat, its head with the hat on it, a hind leg. There it lies, and so far has the rest leaned over: with its head it stands on its nose, without it on its chest. */
const LOST: readonly { is: Part["is"]; index: number; lies: Pose; over: number }[] = [
  { is: "cup", index: 6, lies: [-50, -2.4, 0.3], over: -1.27 },
  { is: "head", index: 5, lies: [-52, -8, -6.5], over: -1.75 },
  { is: "near", index: 4, lies: [-40, -1.4, -1.5], over: -1.27 },
];
/** Where the hat sits, seen from the middle of the head. */
const ON_HEAD = { x: PARTS[6].built[0] - PARTS[5].built[0], y: PARTS[6].built[1] - PARTS[5].built[1], turn: PARTS[6].built[2] };

/** One series: an animal of chestnuts and toothpicks, a hat for it, and it is finished. It stands. It thinks about it. It falls over. */
export const itFallsOver: MakeOwnPage = (look) => {
  const { light, ground, shine: shines, burns, glass, maple, leafInk, sleeve, pick, ink, dark, pale, near, behind, wood, woodDark, skinOf } = quietWood(look);
  const { skin, shade } = skinOf("tan");
  const [nut, nutDark, shine, spot] = [ink(0.94, 0.74, [138, 66, 38]), ink(0.96, 0.6, [98, 44, 28]), ink(0.7, 0.6, [214, 140, 96]), pick("#ecd6b4", "#c9b190")];
  const [pick1, pick2] = [ink(0.9, 0.76, [226, 186, 126]), ink(0.88, 0.56, [186, 142, 88])];
  const [jumper, jumperDark] = [ink(0.94, 0.7, [70, 128, 130]), ink(0.94, 0.56, [46, 94, 98])];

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
  /** A child's hand that holds something between thumb and finger at 0, 0, on an arm that comes up from under the table: from the right, or from the left if `side` is -1. */
  const hand = (g: Pen, side: number, [x, y]: readonly number[], opens: number) => {
    const elbow = x + side * (33 + y * 0.1);
    sleeve(g, jumper, jumperDark, 13, `M${elbow} 14Q${elbow - side * 1} ${y * 0.5 + 6} ${x + side * 23} ${y + 9}`);
    at(g, x, y, 0, 1, () => {
      g.scale(side, 1);
      line(g, jumperDark, 3, "M20.6 1.4L24.6 13.4");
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
          return [x, y - 16 * Math.sin(back * Math.PI) - 4 * Math.sin(rolls * Math.PI), turn];
        };
        g.save();
        g.transform(-1, 0, 0, 1, TURNED, 0);
        for (const part of PARTS) { const [x, y, turn] = place(part); at(g, x, y, turn, 1, () => draws[part.is](g)); }
        // One hand sets it up and holds it; the other one brings what has come off, and holds it until it stays.
        const holds = momentOf(since, [UP], LETS_GO - UP - 0.9, 0.9);
        const [bx, by] = leaning([51, -24, 0]);
        hand(g, 1, mix([84, -12], [bx, by], holds), 1 - momentOf(since, [UP + 0.7], LETS_GO - UP - 1, 0.3));
        const [px, py] = place(PARTS[lost.index]);
        const [dx, dy] = { head: [-9.4, 1], cup: [-7, -1], near: [-1.6, 3], far: [0, 0], belly: [0, 0] }[lost.is];
        hand(g, -1, mix([-58, 26], [px + dx, py + dy], momentOf(since, [BRINGS], LETS_GO - BRINGS - 0.8, 1)), 1 - momentOf(since, [BRINGS + 0.8], LETS_GO - BRINGS - 1, 0.3));
        g.restore();
      },
    },
  };
};
