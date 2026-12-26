import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute it goes and looks behind the mirror. Nobody. And there it is again, and just as glad. */
const [ROUND, BEGINS] = [20, 0.6];
/** The mirror: its left and right edge and its top. Whoever stands in front of it stands as far behind that left edge in the glass. */
const MIRROR = { from: 101, to: 161, top: -83 };
/** How large the cub is, and where, far behind it, its mother picks berries. */
const CUB = 1.3;
const HER = { x: 11, size: 1.18 };
/** In a round: where the cub is. */
const WALKS = waypoints([[6.7, 64, 0], [9.6, 182, 0], [12.4, 182, 0], [15.3, 64, 0]]);
/** In a round: when she looks over to it. It is just then that it hops. */
const LOOKS = 15.4;

/** What the bear cub does just now. All of it from 0 to 1, but `way`, which is 1 when it looks to the right and -1 when it looks to the left. */
type Doing = { way: number; waves: number; swings: number; tilts: number; far: number; walks: number; open: number; laughs: number; hops: number };

/** An outline of the cub, a place and then curves, as numbers: from the front, where both its halves are the same, and half from the side. While it turns round it is something between the two, so it is never turned over in one moment. */
const TRUNK = {
  front: [-11.5, -8.3, -12.7, -17, -8.8, -26.8, 0, -27.2, 8.8, -26.8, 12.7, -17, 11.5, -8.3, 10.9, -4, 6, -3, 0, -3, -6, -3, -10.9, -4, -11.5, -8.3],
  side: [-11, -7, -13, -16, -9.6, -26, -1, -27, 8, -27.6, 12.4, -18, 12, -9.6, 11.8, -4.6, 7, -3, 1, -3, -5, -3, -10, -3.4, -11, -7],
};
const BELLY = {
  front: [0, -24, 6, -23, 8, -14, 6.2, -8, 4.4, -3.6, -4.4, -3.6, -6.2, -8, -8, -14, -6, -23, 0, -24],
  side: [4, -24, 9.6, -21.6, 11.4, -14, 10.4, -9, 9.4, -5, 5, -4.2, 2, -4.8, -1, -10, 0, -20, 4, -24],
};
const FACE = {
  front: [-12, 0, -12.2, -7, -7, -11, 0, -11, 7, -11, 12.2, -7, 12, 0, 11.8, 6.4, 6.6, 9.4, 0, 9.4, -6.6, 9.4, -11.8, 6.4, -12, 0],
  side: [-11.6, 0, -12, -7.4, -6, -11, 1, -11, 8, -11, 12.6, -6.4, 12.4, 0, 12.2, 6.4, 7, 9.4, 0.6, 9.4, -6, 9.4, -11.2, 6.4, -11.6, 0],
};
const outline = ({ front, side }: typeof TRUNK, k: number) => {
  const now = front.map((from, i) => from + (side[i] - from) * k);
  return `M${now[0]} ${now[1]}C${now.slice(2).join(" ")}Z`;
};

/** Something that is there only in part, from 0 to 1. */
const faint = (g: Pen, much: number, draw: () => void) => {
  if (much <= 0) return;
  g.save();
  g.globalAlpha *= much;
  draw();
  g.restore();
};

/** Guestbook: in the high grass stands the mirror of a wardrobe. The bear cub has found somebody in it and waves, and the other one waves too. */
export const theOtherOneWavesToo: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, black, plate, shade, meadow, grass, fern, trail, flower, leaf, farTree, fireflies, eye, often, near, pale, hint, behind } = grownOver(look);
  const [fur, furDark, furLight] = [wash([170, 118, 80], 0.95, 0.76), wash([134, 90, 62], 0.95, 0.68), wash([232, 204, 166], 0.96, 0.82)];
  // Its mother is far away: she has its colour, but only a breath of it.
  const [mother, motherLight, motherDark, berry] = [hint([146, 98, 64], light ? 0.56 : 0.4), hint([196, 156, 118], light ? 0.36 : 0.5), hint([84, 62, 54], light ? 0.75 : 0.9), hint([206, 74, 84], 0.5)];
  const [wood, woodDark, glass] = [wash([242, 228, 196], 0.97, 0.76), wash([206, 176, 122], 0.95, 0.66), wash([196, 222, 230], 0.9, 0.36)];

  /** The bear cub, upright, its feet at 0, 0. */
  const cub = (g: Pen, { way, waves, swings, tilts, far, walks, open, laughs, hops }: Doing) => {
    /** From 0, as one sees it from the front, to 1, from the side. */
    const k = Math.abs(way);
    g.save();
    g.scale(way < 0 ? -1 : 1, 1);
    const turn = far / 5.4;
    const bob = -1.1 * walks * Math.abs(Math.sin(turn)) - 3.4 * hops;
    oval(g, furDark, -11.6 * k, -7.6 + bob, 3, 2.7);
    for (const [x, late, isFar] of [[5.3 + 0.7 * k, Math.PI, true], [-5.3 + 0.7 * k, 0, false]] as const) {
      const [step, lift] = [3.6 * Math.cos(turn + late) * walks * k, 2.4 * Math.max(0, Math.sin(turn + late)) * walks * k + 3.4 * hops];
      const leg = `M${x - 4.4 - 0.2 * k + step * 0.4} ${-8 + bob}L${x - 5.4 + 0.4 * k + step} ${0.4 - lift}H${x + 5.4 + 0.2 * k + step}Q${x + 5.4 + 1.2 * k + step} ${-3.6 - lift} ${x + 4.4 - k + step} ${-4 - lift}L${x + 4.4 - 0.4 * k + step * 0.4} ${-8 + bob}Z`;
      plate(g, fur, leg, 0.8);
      if (isFar) faint(g, k, () => plate(g, furDark, leg, 0.8));
    }
    at(g, 0, bob, 0.05 * Math.sin(turn) * walks * k, 1, () => {
      /** An arm that hangs, swings while it walks, or waves. */
      const arm = (from: Place, hand: Place, bend: Place, colour: string) => {
        const joint = elbow(from, hand, 8.4, bend);
        line(g, rim, 7.6, `M${from}L${joint}L${hand}`);
        line(g, colour, 6, `M${from}L${joint}L${hand}`);
        oval(g, rim, ...hand, 4.1);
        oval(g, colour, ...hand, 3.4);
      };
      const hang: Place = [11.4 - 3 * Math.cos(turn) * walks, -9.8 - 0.2 * k];
      const up: Place = [20 + 2.6 * swings, -33 + 1.8 * Math.abs(swings)];
      const farArm = (colour: string) => arm([9, -21 - 0.4 * k], mix(hang, up, waves), [1, 0.55 - 0.05 * k], colour);
      farArm(furDark);
      plate(g, fur, outline(TRUNK, k), 0.9);
      fill(g, furLight, outline(BELLY, k));
      at(g, 2.4 * k, -34, 0.26 * tilts * k, 1, () => {
        for (const [x, y] of [[-6.8 - 0.8 * k, -9 + 0.6 * k], [6.8 - 0.8 * k, -9 - 0.6 * k]]) {
          oval(g, rim, x, y, 4.9);
          oval(g, fur, x, y, 4.2);
          oval(g, furLight, x + 0.4 * k, y + 0.6, 2.3);
        }
        plate(g, fur, outline(FACE, k), 0.9);
        oval(g, furLight, 6.6 * k, 3.2, 6, 4.8);
        const blush = wash([240, 150, 126], 0.6, 0.4);
        oval(g, blush, -8 + 4.2 * k, 3, 2.2, 1.5);
        faint(g, 1 - k, () => oval(g, blush, 8, 3, 2.2, 1.5));
        for (const side of [-1, 1]) eye(g, 4.5 * k + 4.3 * side, -2.6, 1.7, open, [0.3 * k, -0.4]);
        oval(g, black, 8.4 * k, 0.8, 2.2, 1.6);
        at(g, 7 * k, 4, 0, 1, () => {
          if (laughs > 0.1) {
            plate(g, wash([150, 60, 56], 0.95, 0.7), `M-3.8 ${0.2 * k}Q0 1.4 3.6 ${-0.2 * k}Q3.4 ${1 + 3.6 * laughs} 0 ${1.2 + 3.4 * laughs}Q-3.2 ${1 + 3 * laughs} -3.8 ${0.2 * k}Z`, 0.7);
          } else line(g, black, 0.9, `M-3.2 ${0.2 + 0.2 * k}Q0 2.4 3.2 ${0.2 - 0.2 * k}`);
        });
      });
      arm([-9 + 4 * k, -21 + 0.4 * k], [-11.4 + 2 * k + 3 * Math.cos(turn) * walks, -9.8 + 0.2 * k - 2 * hops], [-1, 0.55 + 0.05 * k], fur);
      // From the front the further arm is no longer behind it.
      faint(g, 1 - smooth(k / 0.6), () => farArm(fur));
    });
    g.restore();
  };

  /** The bush she picks from, and what hangs on it, counted like all of her from her feet. */
  const BERRIES: readonly Place[] = [[-24, -27], [-31, -32], [-38, -26], [-28, -19], [-36, -15], [-45, -19], [-22, -12], [-42, -8], [-30, -8]];
  const bush = (g: Pen) => {
    for (const [x, y, rx, ry] of [[-46, -12, 11, 11], [-34, -22, 15, 15], [-24, -14, 11, 12], [-36, -9, 17, 9]]) oval(g, pale, x, y, rx, ry);
    for (const [x, y] of BERRIES) leaf(g, x + 1, y - 1, 5, 2.6, x * 0.7, near);
    for (const [x, y] of BERRIES.slice(1)) oval(g, berry, x, y, 1.5);
  };
  /** Its mother, on her hind legs before the bush. `picks` from 0, with her paw at the bush, to 1, with her paw at her mouth; `looks` from 0 to 1, when she looks over to the cub. */
  const picker = (g: Pen, picks: number, looks: number, chews: number) => {
    oval(g, mother, 13.4, -11, 2.8);
    for (const x of [-9, 3]) fill(g, mother, `M${x} -10H${x + 10}L${x + 10.6} 0H${x - 3.4}Q${x - 3.6} -3.4 ${x} -4Z`);
    fill(g, mother, "M-9 -4C-14.6 -13 -13 -30 -4 -36C6 -38.6 13 -30 14.4 -18C15.4 -8 12 -3.4 7 -3.4Z");
    fill(g, motherLight, "M-10.6 -9C-12.6 -17 -11 -26 -6.4 -30C-3 -24 -2.6 -12 -5.4 -6.4Z");
    at(g, -4, -42, 0, 1, () => {
      const way = 1 - 2 * looks;
      for (const x of [-5, 5]) {
        oval(g, mother, x, -8.4, 3.6);
        oval(g, motherLight, x, -8, 1.8);
      }
      oval(g, mother, 0, 0, 10, 9.4);
      oval(g, motherLight, -8 * way, 3 + 0.3 * chews, 5.6, 4 + 0.4 * chews);
      oval(g, motherDark, -12.4 * way, 1.2, 1.8, 1.4);
      // From the side one sees one eye, and from the front both.
      for (const side of [-1, 1]) oval(g, motherDark, -4 * way + 4 * side * (1 - Math.abs(way)), -2, 1.3, 1.4);
    });
    const paw = mix(BERRIES[0], [-15.4, -36.4], picks);
    const joint = elbow([-2, -29], paw, 12.6, [0.2, 1]);
    line(g, motherLight, 8.4, `M-2 -29L${joint}L${paw}`);
    line(g, mother, 7, `M-2 -29L${joint}L${paw}`);
    if (picks < 0.96) oval(g, berry, paw[0] - 3, paw[1] - 1, 1.7);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A garden that has become a meadow: the house, its hedge, a table with two chairs.
          for (const [x, high, isNear] of [[-312, 60, true], [-222, 54, false]] as const) farTree(g, x, -4, high, isNear ? near : pale, 5);
          fill(g, pale, "M-200 -4V-46H-128V-4Z");
          fill(g, near, "M-206 -45L-188 -68H-140L-122 -45Z");
          fill(g, near, "M-190 -20V-36h14v16ZM-152 -4V-34h14v30Z");
          line(g, near, 2, "M-98 -4V-24M-110 -24H-86M-78 -4V-16M-66 -4V-34M-78 -16H-66");
          at(g, HER.x, FLOOR, 0, HER.size, () => bush(g));
        });
        meadow(g, 83, 24);
        grass(g, [[-168, 13], [-140, 11], [-28, 8], [40, 9], [96, 8], [166, 14], [190, 9], [218, 12]], 17);
        fern(g, 208, FLOOR + 1, 15, 0.9);
        flower(g, -64, FLOOR + 1, 17, "daisy", () => 0.5, 0.9);
        flower(g, 197, FLOOR + 1, 17, "bell", () => 0.6, 0.9);
        shade(g, (MIRROR.from + MIRROR.to) / 2, 34);
      },
      moves: (g, t) => {
        const u = (t + BEGINS) % ROUND;
        behind(g, () => {
          // The parasol over the table leans a little with the wind.
          at(g, -98, -24, 0.05 * often(t, 6), 1, () => {
            line(g, near, 1.8, "M0 0V-28");
            fill(g, near, "M-22 -24Q-14 -40 0 -41Q14 -40 22 -24Q18.4 -27 14.8 -24Q11 -27 7.4 -24Q3.6 -27 0 -24Q-3.6 -27 -7.4 -24Q-11 -27 -14.8 -24Q-18.4 -27 -22 -24Z");
          });
          // One berry after the other, and now and then a look at the little one.
          const k = (u % 5) / 5;
          const picks = smooth((k - 0.3) / 0.2) * (1 - smooth((k - 0.62) / 0.24));
          at(g, HER.x, FLOOR, 0.012 * often(t, 12), HER.size, () => picker(g, picks, momentOf(u, [LOOKS], 2.4, 0.3), often(t, 96) * smooth((k - 0.55) / 0.1) * (1 - smooth((k - 0.9) / 0.1))));
        });
        const x = WALKS(u)[0];
        const moves = Math.min(1, Math.abs(WALKS(u + 0.06)[0] - WALKS(u - 0.06)[0]) / 1.4);
        // Behind the mirror it turns round, and in front of it again.
        const way = 1 - 2 * smooth((u - 11.9) / 0.4) * (1 - smooth((u - 15.3) / 0.4)) - 2 * momentOf(u, [10.4], 0.7, 0.2);
        const waves = Math.max(1 - smooth((u - 5.6) / 0.5), smooth((u - 16) / 0.4));
        const doing: Doing = {
          way: Math.max(-1, way), waves, swings: waves * often(t, 54), tilts: momentOf(u, [2.4, 18], 1.6, 0.4) - momentOf(u, [5.4], 1.1, 0.35) + 0.8 * momentOf(u, [10.4], 0.7, 0.2),
          far: (x - WALKS(0)[0]) / CUB, walks: moves, open: blinks(t, 9.4), laughs: waves * (0.7 + 0.3 * often(t, 27)), hops: momentOf(u, [15.9, 16.6], 0.1, 0.2),
        };
        shade(g, x, 19);
        at(g, x, FLOOR, 0, CUB, () => cub(g, doing));

        // The mirror. Whoever goes behind it is gone; whoever stands in front of it is there twice.
        const { from, to, top } = MIRROR;
        const middle = (from + to) / 2;
        for (const side of [from + 3, to - 3]) plate(g, woodDark, `M${side - 5} ${FLOOR + 1.6}L${side - 2.6} ${FLOOR - 6}H${side + 2.6}L${side + 5} ${FLOOR + 1.6}Z`, 0.8);
        plate(g, wood, `M${from} ${FLOOR - 4}V${top}Q${middle - 14} ${top - 1} ${middle - 10} ${top - 5}Q${middle} ${top - 12} ${middle + 10} ${top - 5}Q${middle + 14} ${top - 1} ${to} ${top}V${FLOOR - 4}Z`, 1);
        oval(g, woodDark, middle, top - 3.4, 3.4, 2);
        const pane = `M${from + 4.6} ${FLOOR - 9}V${top + 5}H${to - 4.6}V${FLOOR - 9}Z`;
        fill(g, glass, pane);
        g.save();
        g.clip(new Path2D(pane));
        // The meadow is in it too.
        g.fillStyle = tone(light ? 0.55 : 0.44, ink.leaf);
        g.fillRect(from, FLOOR - 2.6 - 9, to - from, 12);
        at(g, 2 * from - x + 1, FLOOR - 5, 0, 0.96 * CUB, () => {
          g.scale(-1, 1);
          if (x < from + 4) cub(g, doing);
        });
        fill(g, light ? "rgba(196,226,238,.26)" : "rgba(60,92,112,.3)", pane);
        fill(g, `rgba(255,255,255,${light ? 0.4 : 0.1})`, `M${from + 4} ${top + 34}L${from + 32} ${top + 5}H${from + 39}L${from + 4} ${top + 42}ZM${from + 4} ${top + 50}L${from + 42} ${top + 10}V${top + 13}L${from + 4} ${top + 53}Z`);
        g.restore();
        line(g, rim, 0.9, pane);
        trail(g, to - 2, top - 1, 32, 5, seeded(7), 0.95, 0.3);
        if (!light) fireflies(g, [[-74, -52, 1], [198, -56, 0.9]], t / 60);
      },
    },
  };
};
