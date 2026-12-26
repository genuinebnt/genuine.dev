import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { outThere } from "./outThere";

/** Where the cat is, and how it lies in the air when a page opens: on its back, as it seems. */
const [CAT, LIES] = [{ x: 76, y: -48 }, 2.55];
/** Once round forwards in half a minute, and then back over its shoulder: when either begins, and how long it takes. */
const [FORWARDS, BACK, LONG] = [3, 33, 24];
/** Seconds of every twenty at which all four feet reach for something at once, and at which it washes a paw as if that had been the plan. */
const [REACHES, WASHES] = [[0.2, 16.6], [6.6]] as const;
/** The three windows, and when some of the stars that go past are in them, from 0 to 1 of a minute. */
const [WINDOWS, SMALL] = [[-156, -108, -60], 17] as const;

/** One topic: a cat always lands on its feet. This one has been looking for the ground for some time. */
export const whereIsDown: MakeOwnPage = (look) => {
  const { light, pick, wash, deck, pane, starInk, pale, near, behind, TAU, ...ink } = outThere(look);
  const [fur, furDark, white] = [pick("#5a607e", "#7c84a6"), pick("#474c68", "#646b8c"), pick("#fffdf9", "#e4e4ea")];
  const [nose, dark] = [wash(ink.coral, 0.8, 0.8), pick("#262838", "#171926")];

  /** One leg with a white sock, from where it begins to its paw, with its claws `out`. */
  const leg = (g: Pen, from: Place, to: Place, bendsTo: Place, colour: string, out: number) => {
    const bent = elbow(from, to, 12.8, bendsTo);
    line(g, colour, 7, `M${from}L${bent}L${mix(bent, to, 0.6)}`);
    line(g, furDark, 7, `M${mix(bent, to, 0.6)}L${to}`);
    line(g, white, 5.8, `M${mix(bent, to, 0.6)}L${to}`);
    const turn = Math.atan2(to[1] - bent[1], to[0] - bent[0]);
    at(g, ...to, turn, 1, () => {
      oval(g, furDark, 1, 0, 4.8, 4.6 + 0.6 * out);
      oval(g, white, 1, 0, 4.2, 4 + 0.6 * out);
      if (out > 0.05) line(g, furDark, 0.8, [-2.8, 0, 2.8].map((y) => `M4.4 ${y}l${2.6 * out} ${y * 0.24}`).join(""));
      line(g, furDark, 0.5, "M3.4 -1.3h1.4M3.4 1.3h1.4");
    });
  };
  /** The cat from its side, 60 long, its belly down and its head to the right. */
  const cat = (g: Pen, { reaches, washes, steers, open, licks, breath }: { reaches: number; washes: number; steers: number; open: number; licks: number; breath: number }) => {
    // Its tail is its rudder.
    line(g, fur, 5.4, `M-17 -3C-28 ${-6 - 4 * steers} ${-32} ${-14 - 5 * steers} ${-29 - 5 * steers} ${-27 - 2 * steers}`);
    line(g, white, 5, `M${-30.4 - 4.4 * steers} ${-23.4 - 2.4 * steers}L${-29 - 5 * steers} ${-27 - 2 * steers}`);
    const far = 3.4 * reaches;
    leg(g, [-13, 5], [-21 - far, 24 + far], [-1, 0], furDark, reaches);
    leg(g, [13, 5], [26 + far, 20.6 + far], [1, 0], furDark, reaches);
    fill(g, fur, `M-20 0C-20 -10 -10 ${-13.4 - breath * 0.4} 2 -13C14 -12.6 21 -8 20 0C19 8 10 ${9 + breath * 0.5} 0 8.6C-10 8.4 -20 9 -20 0Z`);
    fill(g, white, `M20 -2C20 7 12 ${9.2 + breath * 0.5} 4 8.8C9 6 13 2 14 -5Z`);
    leg(g, [-15, 4], [-31 - far, 16 + far], [-0.8, -0.7], fur, reaches);
    const paw = mix([33 + far, 9 + far], [27, -5 + 1.6 * licks], washes);
    if (washes < 0.5) leg(g, [14, 3], paw, [0.4, 1], fur, reaches);
    at(g, 24, -12 + 0.8 * washes, 0.2 * washes + 0.1 * licks * washes, 1, () => {
      // Its head, and two ears that listen for the ground.
      const back = 0.2 * reaches;
      for (const side of [-1, 1]) at(g, side * 6.4, -7, side * (0.3 + back), 1, () => {
        fill(g, fur, "M-4.6 1.4L0 -8.4L4.6 1.4Z");
        fill(g, pick("#e8a9a4", "#b98a94"), "M-2.2 .4L0 -5.4L2.2 .4Z");
      });
      oval(g, fur, 0, 0, 11.4, 9.8);
      fill(g, white, "M0 -5C2.4 -1 8.6 .6 7.6 4.6C6 9 3 9.8 0 9.8C-3 9.8 -6 9 -7.6 4.6C-8.6 .6 -2.4 -1 0 -5Z");
      const wide = 2.2 + 0.5 * reaches;
      if (washes > 0.6 || open < 0.2) line(g, dark, 1.1, "M-6.4 -1.2q2 1.6 4 0M2.4 -1.2q2 1.6 4 0");
      else {
        for (const x of [-4.4, 4.4]) oval(g, wash(ink.amber, 0.9, 0.96), x, -1.6, wide + 0.5, (wide + 0.5) * open);
        eyes(g, [[-4.4 + 0.5 * steers, -1.4], [4.4 + 0.5 * steers, -1.4]], wide * 0.66, open, dark);
      }
      fill(g, nose, "M-1.6 2H1.6L0 3.8Z");
      line(g, furDark, 0.7, "M0 3.8V5M0 5q-1.8 1.6 -3.2 .4M0 5q1.8 1.6 3.2 .4");
      line(g, furDark, 0.45, "M-7 3.6L-14 2.4M-7 5L-13.6 6.4M7 3.6L14 2.4M7 5L13.6 6.4");
      if (washes > 0.6) oval(g, nose, 2, 6.6 + 0.8 * licks, 1.7, 1.9);
    });
    if (washes >= 0.5) leg(g, [14, 3], paw, [0.4, 1], fur, reaches);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => WINDOWS.forEach((x) => {
          oval(g, near, x, -50, SMALL + 4.4);
          for (let i = 0; i < 8; i++) oval(g, pale, x + (SMALL + 2.2) * Math.cos((i / 8) * TAU + 0.4), -50 + (SMALL + 2.2) * Math.sin((i / 8) * TAU + 0.4), 0.9);
        }));
        deck(g);
        // A bar to hold on to runs along the wall. It is too far away.
        line(g, near, 2.4, "M-26 -20H196");
        line(g, near, 1.6, "M-14 -20V-14M86 -20V-14M184 -20V-14");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => WINDOWS.forEach((x) => pane(g, `M${x - SMALL} -50a${SMALL} ${SMALL} 0 1 0 ${2 * SMALL} 0a${SMALL} ${SMALL} 0 1 0 ${-2 * SMALL} 0`, () => {
          // The same stars, in one window after the other.
          for (let i = 0; i < 34; i++) {
            const from = ((i * 0.618 + t / 60) % 1) * 200 - 210;
            oval(g, starInk, from, -66 + ((i * 7.3) % 32), 0.5 + 0.5 * ((i * 0.43) % 1));
          }
        })));
        const s = t % 20;
        const reaches = Math.max(...REACHES.map((when) => momentOf(s, [when], 1.5, 0.35)));
        const washes = momentOf(s, WASHES, 4.6, 0.9);
        const turned = TAU * (smooth((t - FORWARDS) / LONG) - smooth((t - BACK) / LONG));
        at(g, CAT.x + 3 * often(3), CAT.y + 2 * often(4), LIES + turned + 0.05 * often(5), 1.2, () => cat(g, { reaches, washes, steers: often(12) * (1 - washes), open: blinks(t, 13), licks: Math.sin(s * 7), breath: often(20) }));
      },
    },
  };
};
