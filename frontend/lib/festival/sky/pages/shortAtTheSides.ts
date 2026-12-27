import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { aloft, reaches } from "./aloft";

const ROUND = 20;
/** The three strands of a round, each with its second, and from when to when what was cut grows again. */
const SNIPS = [[25, 1.7], [17.6, 4.7], [10.4, 7.7]] as const;
const GROWS = [10.6, 18.6] as const;
/** The rim of the island, where the roots begin, and how long they are where they have been cut. */
const [RIM, FROM, SHORT] = [-90, -80, 19];
/** So much of a will of its own is left to a root that has been cut: it lies as hair does, and not like a fence. */
const COMBED = 0.34;
/** Where it hangs: beside its work, and far enough back to see the whole of it. */
const HANGS = waypoints([[0, 51, -40], [2.4, 51, -40], [3.8, 45, -40], [5.4, 45, -40], [6.8, 39, -40], [8.8, 39, -40], [10.8, 78, -44], [15.8, 78, -44], [18.4, 51, -40], [ROUND, 51, -40]]);

/** Under which strand the shears are, and how low. */
const CUTS = waypoints([[2.2, SNIPS[0][0] + 3.4, FROM + SHORT + 7.6], [3.6, SNIPS[1][0] + 3.4, FROM + SHORT + 7.6], [5.2, SNIPS[1][0] + 3.4, FROM + SHORT + 7.6], [6.6, SNIPS[2][0] + 3.4, FROM + SHORT + 7.6], [11, SNIPS[2][0] + 3.4, FROM + SHORT + 7.6], [16, SNIPS[0][0] + 3.4, FROM + SHORT + 7.6]]);

/** Changelog: the island is having its roots cut. One half is short at the sides already. */
export const shortAtTheSides: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, shade, plate, bank, pale, near, behind, turf } = aloft(look);
  const [back, front] = [bank(121, 13, false), bank(131, 9, true)];
  const [root, rootDark, rootLight] = [wash([204, 164, 112], 0.8, 0.68), wash([172, 128, 80], 0.94, 0.52), wash([226, 192, 144], 0.8, 0.8)];
  const [steel, steelDark] = [tone(light ? 0.42 : 0.62, ink.shell), tone(light ? 0.9 : 0.4, ink.shell)];
  const q = seeded(140);
  /** Every lock of roots: where it hangs, how long it is where nobody has cut it, and how it is bent. The last ones hang behind. */
  const strands = Array.from({ length: 52 }, (_, i) => {
    const isBehind = i < 26;
    const x = 25 + ((i % 26) - 11 + (isBehind ? 0.5 : 0)) * 7.3;
    const cutAt = SNIPS.findIndex(([place]) => (isBehind ? Math.abs(place - 3.6 - x) : Math.abs(place - x)) < 3);
    const outer = smooth((-22 - x) / 32);
    return { x: x + (cutAt < 0 && x < 27 ? 1.8 : 0) * (q() - 0.5), long: 43 + 13 * q() - 20 * outer - (isBehind ? 5 : 0), bends: (q() - 0.5) * 13, curls: (q() < 0.5 ? -1 : 1) * (5 + 5 * q()), late: q() * TAU, cutAt, isShort: x > 27, isBehind, short: SHORT + 1.6 * Math.sin(x * 0.09) + 1.8 * (q() - 0.5) + (isBehind ? 1.6 : 0) };
  }).filter(({ x }) => x > -49 && x < 113);
  type Strand = (typeof strands)[number];

  /** One root from its beginning down to `long`, or only what of it is below `cut`. A cut one ends straight. */
  const strand = (g: Pen, { x, bends, curls, late, isBehind }: Strand, long: number, wild: number, t: number, cut = 0) => {
    const sways = 1.8 * wild * Math.sin((t / 60) * TAU * 7 + late);
    const lineAt = (k: number): Place => [x + wild * (bends * Math.sin(k * 3.6) * k + curls * k ** 4 + sways * k * k), FROM + long * k - wild * 5 * smooth((k - 0.8) / 0.4)];
    const wide = (k: number) => 3.6 - 3.3 * wild * k ** 2.2;
    const [left, right]: [string[], string[]] = [[], []];
    for (let i = 0; i <= 12; i++) {
      const k = cut / long + (1 - cut / long) * (i / 12);
      const [px, py] = lineAt(k);
      left.push(`${px - wide(k)} ${py}`);
      right.unshift(`${px + wide(k)} ${py}`);
    }
    fill(g, isBehind ? rootDark : root, `M${left.join("L")}L${right.join("L")}Z`);
    if (isBehind) return;
    // Two hairs of every lock, one in the light and one not.
    for (const [ink, share] of [[rootLight, -0.42], [rootDark, 0.3]] as const) {
      const hair = Array.from({ length: 11 }, (_, i) => {
        const k = cut / long + (0.97 - cut / long) * (i / 10);
        const [px, py] = lineAt(k);
        return `${px + share * wide(k)} ${py}`;
      });
      line(g, ink, 0.6, `M${hair.join("L")}`);
    }
  };
  /** The shears, their point up at 0, -14, open so much. */
  const shears = (g: Pen, open: number) => {
    for (const k of [-1, 1]) at(g, 0, 0, k * (0.06 + 0.42 * open), 1, () => {
      plate(g, k > 0 ? steel : steelDark, `M${k * -0.4} 1.4L${k * 1.8} -3L${k * 0.2} -15Z`, 0.5);
      line(g, wash(ink.coral, 0.96, 0.76), 1.5, `M0 1L${k * -2.6} 5a2.5 2.5 0 1 0 ${k * -0.1} .1`);
    });
    oval(g, rim, 0, 0, 0.9);
  };
  const comb = (g: Pen) => {
    let teeth = "";
    for (let i = 0; i < 8; i++) teeth += `M${-7 + i * 2} 0V-4.4`;
    line(g, wash(ink.teal, 1, 0.76), 0.95, teeth);
    line(g, wash(ink.teal, 1, 0.66), 2, "M-7.6 .6H11");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The others, from below. None of them has been to the barber's yet.
          for (const [x, y, w, deep] of [[-206, -80, 38, 34], [-126, -88, 30, 24], [184, -92, 32, 30]] as const) {
            fill(g, pale, `M${x - w} ${y}Q${x - w * 0.7} ${y + deep * 0.5} ${x - w * 0.3} ${y + deep * 0.56}L${x} ${y + deep}L${x + w * 0.26} ${y + deep * 0.5}Q${x + w * 0.8} ${y + deep * 0.4} ${x + w} ${y}Z`);
            fill(g, near, `M${x - w - 2} ${y - 2.6}H${x + w + 2}V${y + 1}H${x - w - 2}Z`);
          }
        });
        back(g);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // From one of them falls a little water, and the wind has it before it is anywhere.
        const blown = 9 + 5 * often(4);
        const thins = g.createLinearGradient(0, -78, 0, -20);
        for (const [share, much] of [[0, 0.95], [0.5, 0.6], [1, 0]] as const) thins.addColorStop(share, `rgba(${near.slice(4, -1)},${much})`);
        fill(g, thins, `M-181 -78H-177Q-176 -52 ${-176 + blown * 2.2} -20H${-190 + blown}Q-181 -52 -181 -78Z`);

        /** How long a root is at this moment, and how much of its own mind it has. */
        const lengthOf = ({ long, cutAt, isShort, short }: Strand): readonly [long: number, wild: number] => {
          if (isShort) return [short, COMBED];
          if (cutAt < 0) return [long, 1];
          if (s < SNIPS[cutAt][1]) return [long, 1];
          const k = smooth((s - GROWS[0] - cutAt * 0.3) / (GROWS[1] - GROWS[0]));
          return [short + (long - short) * k, COMBED + (1 - COMBED) * k];
        };
        // What was cut sinks into the clouds, turning a little.
        for (const one of strands) {
          if (one.cutAt < 0) continue;
          const age = s - SNIPS[one.cutAt][1];
          if (age < 0 || age > 3.6) continue;
          const falls = 6 * age + 7 * age * age;
          const middle: Place = [one.x, FROM + (SHORT + one.long) / 2];
          at(g, middle[0] + 3 * Math.sin(age * 2.4), middle[1] + falls, 0.5 * Math.sin(age * 1.7), 1, () => at(g, -middle[0], -middle[1], 0, 1, () => strand(g, one, one.long, 1, SNIPS[one.cutAt][1] + Math.floor(t / ROUND) * ROUND, SHORT)));
        }
        for (const one of strands) strand(g, one, ...lengthOf(one), t);

        // The island itself, over its beard.
        plate(g, shade, `M-60 ${RIM + 3}Q-52 ${RIM + 13} -34 ${RIM + 13.4}Q-6 ${RIM + 17} 22 ${RIM + 13}Q60 ${RIM + 17.6} 96 ${RIM + 13}Q118 ${RIM + 13} 128 ${RIM + 3}Z`, 0.7);
        line(g, wash(ink.teal, 0.8, 0.8), 0.9, `M-42 ${RIM + 8}H110`);
        turf(g, -66, 134, RIM + 1, 143);

        // It hangs on two ropes from a small carriage that runs along the island, straight down and always level: so its shears never come near them.
        const [hx, hy] = HANGS(s);
        const [px, py] = [hx + 0.7 * often(9), hy + 0.6 * often(13)];
        line(g, wash(ink.gold, 1, 0.66), 1.2, `M${px - 5} ${RIM + 9}V${py - 11}M${px + 5} ${RIM + 9}V${py - 11}`);
        plate(g, wash(ink.coral, 0.86, 0.7), `M${px - 8.6} ${RIM + 9.6}H${px + 8.6}V${RIM + 13}Q${px} ${RIM + 14.4} ${px - 8.6} ${RIM + 13}Z`, 0.6);
        for (const k of [-1, 1]) {
          plate(g, white, `M${px + k * 5} ${RIM + 5.6}a2.6 2.6 0 1 1 -.01 0Z`, 0.7);
          line(g, rim, 0.6, `M${px + k * 5 - 1.8 * Math.cos(px / 2.6)} ${RIM + 8.2 - 1.8 * Math.sin(px / 2.6)}L${px + k * 5 + 1.8 * Math.cos(px / 2.6)} ${RIM + 8.2 + 1.8 * Math.sin(px / 2.6)}`);
        }
        const looks = smooth((s - 10.6) / 0.8) * (1 - smooth((s - 16) / 0.8));
        const doubts = momentOf(s, [11.6], 3.6, 0.5);
        const snips = Math.max(...SNIPS.map(([, when]) => momentOf(s, [when - 0.12], 0.14, 0.12)), 0.8 * momentOf(s, [13, 13.6], 0.08, 0.14));
        const opens = 1 - snips;
        const waits: Place = [px - 24, py - 1];
        const atWork = smooth((s < 9 ? 9.2 - s : s - 18.2) / 0.9);
        const [elbowL, handL] = reaches([px - 12.4, py + 1.6], mix(waits, CUTS(s), atWork), 13, -1);
        const combs = 2.4 * Math.sin((s / ROUND) * TAU * 10) * (1 - looks) * atWork;
        const [elbowR, handR] = reaches([px + 12.4, py + 1.6], mix([px + 18 + combs, py - 19.6], [px + 22, py - 9], looks), 12, 1);
        const limb = (from: Place, joint: Place, to: Place) => {
          line(g, rim, 3.6, `M${from}L${joint}L${to}`);
          line(g, white, 2.3, `M${from}L${joint}L${to}`);
          oval(g, wash(ink.teal, 0.8, 0.7), ...joint, 1.9);
        };
        at(g, ...handR, 0.3 * looks, 1, () => comb(g));
        limb([px + 12.4, py + 1.6], elbowR, handR);
        oval(g, steelDark, ...handR, 2.3);

        at(g, px, py, 0, 1, () => {
          // Round, with a small garden of its own on its head, which is quite neat.
          plate(g, steel, "M-6 10.4H6L4.4 14.6H-4.4Z", 0.7);
          plate(g, white, "M0 -14.4C9.6 -14.4 13.4 -7.6 13.4 -1C13.4 7.6 7.4 12 0 12C-7.4 12 -13.4 7.6 -13.4 -1C-13.4 -7.6 -9.6 -14.4 0 -14.4Z", 0.8);
          fill(g, shade, "M7.4 -12C12 -9 13 -4 13 -1C13 7 7.4 11.6 .6 11.6C8 9 10.6 0 7.4 -12Z");
          for (const k of [-1, 1]) oval(g, steelDark, k * 11.4, -7, 1.9);
          line(g, wash(ink.teal, 0.9, 0.86), 1, "M-6.4 7.4Q0 9.4 6.4 7.4");
          for (const [x, y, r] of [[-3.4, -15, 2.7], [0.2, -16.4, 3.2], [3.6, -15, 2.6]] as const) oval(g, wash(ink.leaf, 0.86, 0.62), x, y, r);
          plate(g, light ? tone(0.86, ink.line) : "#0e1626", "M-8.4 -9.4H8.4Q10.4 -9.4 10.4 -5.4Q10.4 -.6 8.4 -.6H-8.4Q-10.4 -.6 -10.4 -5.4Q-10.4 -9.4 -8.4 -9.4Z", 0.6);
          // One eye, that does all of it.
          const [ex, ey] = mix([-4.4, -5.8], [-3.4, -5.2], looks);
          const open = Math.min(1 - momentOf(s, [6.2, 17.4], 0.1, 0.1), 1 - 0.62 * doubts);
          oval(g, light ? "#8cf0e8" : wash(ink.teal, 1, 0.94), ex, ey, 3.2, 3.2 * Math.max(0.12, open));
          oval(g, "#0e2a33", ex - 0.8, ey, 1.3, Math.min(1.3, 3 * open));
        });
        limb([px - 12.4, py + 1.6], elbowL, handL);
        const aims = mix([-0.5, 0], [-0.12, 0], atWork)[0];
        at(g, handL[0], handL[1] - 3, aims, 1, () => shears(g, 0.75 * opens));
        oval(g, steelDark, ...handL, 2.3);
        front(g, 5 * often(1));
      },
    },
  };
};
