import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, haze, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks, eyes } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** The house from side to side, its windows with their sills, and where the cat sits. */
const [LEFT, SIDE, CAT] = [-4, 106, -36];
/** How long each half of the arm is. */
const ARM = 9.2;
const UPPER = { y: -45, high: 26, at: [16, 51] } as const;
const LOWER = { y: -10, high: 22, at: [86] } as const;
/** Where the dust goes: as far as the nose of the cat. */
const NOSE: Place = [CAT + 10, -25];
/** The rug is beaten in the first window. In every round it gets so many blows, and then the cat has had enough. */
const RUG = UPPER.at[0];
const [ROUND, SNEEZES, AGAIN] = [20, 7.4, 13.4];
const BLOWS = [0.7, 2.1, 3.5, 4.9, 14.7, 16.1, 17.5, 18.9] as const;
/** The cherry trees of the lane. */
const TREES: readonly FarTree[] = [[-236, 0.92], [-150, 1.16], [206, 0.96]];
/** So long a cloud of dust is in the air, and of so many puffs it is made. */
const [DUST, PUFFS] = [4.2, 5];
const between = (s: number, from: number, to: number, slow = 0.4) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Changelog: spring cleaning. The whole house stands open, the bedding hangs over the rail, the rug is beaten, and what was in it is now in the cat's nose. */
export const allWindowsOpen: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm, petals, blossom } = mossGarden(look);
  const { burns, shed, glass } = lamplight(look, warm);
  const { skins, head, arm, dark } = people(pick);
  const far = farAway(look, { day: [134, 122, 126], night: [180, 170, 180] });
  const { pale, near, window, behind } = far;
  const { trunks, crowns, roof, wood, woodDark, plaster, tiles, tilesLight } = inJapan(look, far);
  const inside = pick("#a7b3c2", "#34333d");

  /** The lane goes on between white walls with tiles on them, and over the walls lean the cherry trees. */
  const lane = (g: Pen) => {
    trunks(g, TREES);
    fill(g, pale, "M-330 0 V-15 H-104 V0 Z M124 0 V-15 H230 V0 Z M130 -15 V-36 H184 V-15 Z");
    fill(g, near, "M-332 -14 L-328 -18.6 H-104 L-100 -14 Z M120 -14 L124 -18.6 H232 V-14 Z M140 -30 h10 v10 h-10 Z M163 -30 h10 v10 h-10 Z M-330 -4 H-104 V0 H-330 Z M124 -4 H230 V0 H124 Z");
    roof(g, near, 157, -36, 37, 15);
    if (burns) fill(g, window(warm), "M140 -30 h10 v10 h-10 Z");
  };

  /** A window that is pushed open, with what is inside. */
  const opening = (g: Pen, x: number, { y, high }: { y: number; high: number }, isLit = false) => {
    fill(g, isLit ? glass("#fbe3ae", "#f7c47e") : inside, `M${x - 12} ${y} V${y - high} H${x + 12} V${y} Z`);
    line(g, woodDark, 1.8, `M${x - 12} ${y} V${y - high} H${x + 12} V${y} Z`);
  };
  const curtain = (g: Pen, x: number, { y, high }: { y: number; high: number }, blows: number) =>
    fill(g, pick("rgba(255,255,255,.86)", "rgba(226,222,216,.62)"), `M${x - 10} ${y - high + 1.4} H${x - 1} C${x + blows * 0.4} ${y - high * 0.5} ${x - 5 + blows} ${y - high * 0.3} ${x - 6 + blows} ${y - 1} Q${x - 8 + blows * 0.7} ${y - 2.4} ${x - 10 + blows * 0.5} ${y - 0.6} Z`);
  /** An old house of wood and white walls, two floors high, a roof over each. */
  const house = (g: Pen) => {
    fill(g, plaster, `M${LEFT} 1 V-77 H${SIDE} V1 Z`);
    fill(g, wood, `M${LEFT} -4 V-12 H${SIDE} V-4 Z`);
    fill(g, pick("#b9bfc0", "#626b75"), `M${LEFT - 1} 1 V-4 H${SIDE + 1} V1 Z`);
    for (const x of UPPER.at) opening(g, x, UPPER, x === RUG);
    for (const x of LOWER.at) opening(g, x, LOWER);
    line(g, woodDark, 2.6, `M${LEFT + 1} -4 V-77 M34 -4 V-77 M68 -4 V-77 M${SIDE - 1} -4 V-77`);
    // The door of slats is pushed open as well.
    fill(g, inside, "M37 1 V-28 H65 V1 Z");
    fill(g, wood, "M50 1 V-28 H65 V1 Z");
    line(g, woodDark, 1, "M53.6 -1 V-26 M57.5 -1 V-26 M61.4 -1 V-26 M50 -14 H65");
    line(g, woodDark, 1.6, "M37 1 V-28 H65 V1");
    // The roof between the floors, and the rail before the upper windows.
    fill(g, tiles, `M${LEFT - 9} -31 Q${LEFT - 3} -33 ${LEFT} -39 H${SIDE} Q${SIDE + 3} -33 ${SIDE + 9} -31 L${SIDE + 8} -29 H${LEFT - 8} Z`);
    line(g, tilesLight, 0.8, Array.from({ length: 13 }, (_, i) => `M${LEFT + 3 + i * 8.7} -38 v7`).join(" "));
    line(g, wood, 1, Array.from({ length: 23 }, (_, i) => `M${LEFT + i * 5} -39 V${UPPER.y}`).join(" "));
    line(g, woodDark, 2, `M${LEFT - 3} ${UPPER.y} H${SIDE + 3}`);
    roof(g, tiles, (LEFT + SIDE) / 2, -76, 68, 15, 0.72);
    line(g, tilesLight, 0.8, Array.from({ length: 13 }, (_, i) => `M${LEFT + 7 + i * 8} -90 L${LEFT + 1.6 + i * 8.9} -76`).join(" "));
  };
  /** The bedding, thick and white inside its cover with flowers, over the rail. */
  const bedding = (g: Pen, sways: number) => at(g, UPPER.at[1], UPPER.y - 1, 0, 1, () => {
    const low = 21;
    fill(g, pick("#7fa6cc", "#6d8fb0"), `M-13 -1 Q-14.6 9 ${-13 + sways} ${low} Q${sways} ${low + 3} ${13 + sways} ${low} Q14.6 9 13 -1 Z`);
    fill(g, pick("#fffdf8", "#dcd6cc"), `M-13 -1 Q-14.2 2 -13.6 5 Q0 7.6 13.6 5 Q14.2 2 13 -1 Q0 -3 -13 -1 Z`);
    for (const [x, y, r] of [[-7, 11, 3], [5, 10, 2.6], [-1, 16.4, 2.8], [9, 17, 2.4]] as const) blossom(g, x + sways * y * 0.045, y, r, x);
  });
  const rug = (g: Pen, hit: number) => at(g, RUG, UPPER.y - 1, 0, 1, () => {
    const bend = 3.4 * hit;
    fill(g, pick("#b5474a", "#8f4145"), `M-9.6 0 H9.6 C${9.6 - bend} 8 ${9.6 + bend} 16 9.6 25 H-9.6 C${-9.6 + bend} 16 ${-9.6 - bend} 8 -9.6 0 Z`);
    line(g, pick("#efc987", "#c3a06c"), 1.5, `M-7 1 C${-7 + bend * 0.4} 8 ${-7 - bend * 0.4} 16 -7 22.4 H7 C${7 - bend * 0.4} 16 ${7 + bend * 0.4} 8 7 1`);
    line(g, pick("#efc987", "#c3a06c"), 1.1, "M-8.4 25 v2.6 M-5 25 v2.6 M-1.7 25 v2.6 M1.7 25 v2.6 M5 25 v2.6 M8.4 25 v2.6");
  });
  /** Whoever is at it: a cloth round the hair, sleeves rolled up. */
  const cleaner = (g: Pen, gaze: Place, says: number, laughs: number, open: number) => at(g, RUG, UPPER.y, 0, 1, () => {
    g.save();
    g.beginPath();
    g.rect(-60, -UPPER.high + 1, 70.4, UPPER.high - 1);
    g.clip();
    fill(g, pick("#6f8fc0", "#6680aa"), "M-9.4 1 C-10 -4 -7 -7 -3.4 -7.4 H3.4 C7 -7 10 -4 9.4 1 Z");
    at(g, 1, -6.4, 0.04 * gaze[0], 0.94, () => head(g, { skin: skins.tan, hair: "kerchief", ink: pick("#fbf4e4", "#d8d0c2") }, { gaze, says, laughs, open, brows: says }));
    g.restore();
  });
  /** The arm that beats, over the rail and past the rug, with the beater in its fist. `up` is how far it is lifted: it swings round the shoulder, and the beater goes further than the arm. */
  const beater = (g: Pen, up: number) => at(g, RUG, UPPER.y, 0, 1, () => {
    const [shoulder, swings, long]: [Place, number, number] = [[-6.4, -4], 2.24 + 1.84 * up, 15.4 + 1.8 * up];
    const hand: Place = [shoulder[0] + long * Math.cos(swings), shoulder[1] + long * Math.sin(swings)];
    at(g, hand[0], hand[1], 1.36 + 2.74 * up, 1, () => {
      const cane = pick("#c98f4e", "#a97b4a");
      line(g, cane, 1.6, "M-3.4 0 H12");
      line(g, cane, 1.4, "M10 0 C13 -7 22 -6 18 0 C22 6 13 7 10 0 M18 0 C23 -3.4 23 3.4 18 0");
    });
    arm(g, pick("#5b7bac", "#587198"), 5, skins.tan, shoulder, elbow(shoulder, hand, ARM, [-1, 0]), hand);
  });
  /** The cat, 33 high, that sits there because it has always sat there. `winds` is how far its head goes back before a sneeze, `bursts` the sneeze itself. */
  const cat = (g: Pen, winds: number, bursts: number, gaze: Place, open: number, cross: number, tail: number, breath: number) => {
    const [fur, furDark, white] = [pick("#8b93a3", "#7b8393"), pick("#6f7787", "#626a7a"), pick("#fbfaf7", "#d8d6d2")];
    line(g, fur, 4.6, `M-8 -2.4 C-17 -1 -21 -5 ${-20 + tail} -11`);
    line(g, white, 4.4, `M${-20.2 + tail} -10.4 L${-20 + tail} -11.4`);
    fill(g, fur, `M-10 0 C${-12.4 - breath * 0.3} -9 -8 -19 -2 -20.6 H4 C8.6 -16 9 -8 8.6 0 Z`);
    fill(g, white, "M2 -19 C7.6 -17 8.6 -8 7.4 0 H1.4 C-1 -6 -1 -14 2 -19 Z");
    line(g, white, 4, "M1.6 -8 V-1.6 M6.6 -8 V-1.6");
    line(g, furDark, 1.4, "M-7.6 -13 q2 1.4 4.4 1 M-9 -8.6 q2 1.4 4.6 1");
    at(g, 2.4 - 2.4 * winds + 4.4 * bursts, -21 - 1.4 * winds + 3 * bursts, -0.24 * winds + 0.3 * bursts, 1, () => {
      const [x, y] = [1.8 * gaze[0], 1.4 * gaze[1]];
      for (const side of [-1, 1]) at(g, side * 6, -9.6, side * (0.1 + 0.7 * Math.max(bursts, cross * 0.5)), 1, () => {
        fill(g, fur, "M-4 2 L0 -7 L4 2 Z");
        fill(g, pick("#e7a9a6", "#b98a89"), "M-1.8 1 L0 -3.8 L1.8 1 Z");
      });
      oval(g, fur, 0, -5.6, 10, 8.2);
      fill(g, white, `M${x - 5.4} -2.4 C${x - 5} -5 ${x - 1.6} -5.4 ${x} -8.6 C${x + 1.6} -5.4 ${x + 5} -5 ${x + 5.4} -2.4 C${x + 4.6} 2.6 ${x - 4.6} 2.6 ${x - 5.4} -2.4 Z`);
      if (winds > 0.5 || bursts > 0.2) line(g, dark, 1.2, `M${x - 6} -6.4 l3.4 1.2 l-3.4 1.2 M${x + 6} -6.4 l-3.4 1.2 l3.4 1.2`);
      else eyes(g, [[x - 4.4, y - 6], [x + 4.4, y - 6]], 1.6, open * (1 - 0.4 * cross), dark, pick("#d9c04f", "#c9b14e"));
      if (cross > 0.3) line(g, dark, 0.9, `M${x - 7} ${y - 8.6} l4.4 .9 M${x + 7} ${y - 8.6} l-4.4 .9`);
      fill(g, pick("#e08a8c", "#b97275"), `M${x - 1.5} ${y - 3.6} h3 l-1.5 1.8 Z`);
      if (bursts > 0.2 || winds > 0.4) oval(g, pick("#a94f4a", "#86433f"), x, y - 0.1, 1.6 + 0.6 * bursts, 1 + 1.6 * Math.max(bursts, winds * 0.7));
      else line(g, dark, 0.8, cross > 0.3 ? `M${x - 2.2} ${y - 0.2} q2.2 -1.8 4.4 0` : `M${x - 2.4} ${y - 1} q1.2 1.4 2.4 0 q1.2 1.4 2.4 0`);
      line(g, pick("rgba(120,120,132,.6)", "rgba(230,230,236,.5)"), 0.5, `M${x - 5} -2.4 l-6 -.8 M${x - 5} -1.2 l-6 1 M${x + 5} -2.4 l6 -.8 M${x + 5} -1.2 l6 1`);
    });
  };

  const q = seeded(8);
  const puffs = Array.from({ length: BLOWS.length * PUFFS }, () => [q(), q(), q()] as const);
  const dust = (g: Pen, s: number) => {
    BLOWS.forEach((when, n) => {
      for (const age of [s - when, s - when + ROUND]) if (age > 0 && age < DUST) for (let i = 0; i < PUFFS; i++) {
        const [a, b, c] = puffs[n * PUFFS + i];
        const goes = age / DUST;
        // Out of the rug, and all of it to the one nose there is; the sneeze sends back what is still on its way.
        const blown = when < SNEEZES ? 26 * smooth((s - SNEEZES) / 0.6) : 0;
        const [x, y] = mix([RUG - 9 + (a - 0.4) * 12, -33 + (c - 0.5) * 18], NOSE, smooth(goes) * (0.72 + 0.28 * b));
        const r = 3 + 7 * Math.sin(Math.PI * goes) * (0.6 + 0.5 * c);
        haze(g, x + blown, y - 9 * Math.sin(Math.PI * goes) * (a - 0.3), r * 1.5, r * 1.2, 0, light ? "rgb(214,200,176)" : "rgb(214,200,180)", (light ? 0.3 : 0.17) * smooth(age / 0.3) * (1 - smooth((goes - 0.55) / 0.45)));
      }
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => lane(g));
        garden(g);
        petals(g, -96, 60, 7);
        house(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => crowns(g, beat, TREES));
        const breath = Math.sin(beat * 15);
        const hit = Math.max(...BLOWS.map((when) => Math.max(0, 1 - Math.abs(s - when - 0.08) / 0.22)));
        const beats = 1 - between(s, 5.6, AGAIN, 0.8);
        // Up slowly and down fast, and in between it rests at the top.
        const up = beats * (1 - Math.max(...BLOWS.map((when) => between(s, when - 0.28, when + 0.1, 0.36))));
        const winds = between(s, 5.6, SNEEZES - 0.1, 0.9);
        const bursts = smooth((s - SNEEZES) / 0.26) * (1 - smooth((s - SNEEZES - 0.5) / 0.7));
        const cross = between(s, SNEEZES + 1.2, 12.6, 0.4);
        const sorry = between(s, SNEEZES + 0.3, 12.6, 0.4);

        const wind = Math.sin(beat * 11);
        for (const [i, x] of UPPER.at.entries()) if (x !== RUG) curtain(g, x, UPPER, 3 + 2.6 * Math.sin(beat * 11 - i));
        for (const [i, x] of LOWER.at.entries()) curtain(g, x, LOWER, 3 + 2.6 * Math.sin(beat * 11 - i - 1.5));
        shed(g, RUG, UPPER.y - 12, 36, 0.5);
        bedding(g, 1.2 * wind);
        cleaner(g, mix([-0.5, 0.6 - 0.5 * hit], [-0.9, 0.9], sorry), between(s, SNEEZES + 0.3, 9.4, 0.3), 0.5 * between(s, 9.8, 12.6, 0.5), blinks(t, 15.6));
        rug(g, hit);
        beater(g, up);
        const itches = 0.4 * Math.sin(beat * 180) * between(s, 3.6, 6, 0.8);
        at(g, CAT + itches * 0.6, 0, 0, 1, () => cat(g, winds, bursts, mix([0.8, -0.6], [0.7, -0.9], cross), blinks(t, 4), cross, 2 * Math.sin(beat * 13) + 3 * bursts, breath));
        dust(g, s);
      },
    },
  };
};
