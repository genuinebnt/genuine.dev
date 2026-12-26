import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { diverOf } from "./diver";
import { seabed } from "./seabed";

/** Where the great sleeper stands and the small one beside it, and how much smaller that is. */
const [SLEEPS, CALF, SMALL] = [112, 62, 0.5];
/** The watch goes round both of them: the middle of its way, how far out it goes, and how large it is beside a whale. */
const ROUND = { x: 90, wide: 74, size: 0.54 };
/** Four breaths in twenty seconds. At the height of the second one the bubble bursts, and the watch stands still, on one leg, until all is quiet. */
const [BREATH, BURSTS, WAITS] = [5, 7.5, 2.8];
/** How many times each foot is put down on the way round. */
const STEPS = 16;

/** Status: whales sleep standing up in the water. These two have a sleeping mask on, and with each breath a bubble grows out of their nose. The night watch goes round them on tiptoe. */
export const asleepStandingUp: MakeOwnPage = (look) => {
  const kit = seabed(look);
  const { light, wash, rim, soft, outlined, ball, within, sea, bed, pebbles, bubble, shed, pale, near, behind, skins, ...ink } = kit;
  const { leg, trunk, arm, head, metal } = diverOf(kit, skins.warm, wash(ink.line, 0.94, 0.82), [[238, 150, 84], [204, 112, 58]]);
  const [hide, hideDark, belly] = [wash([92, 146, 190], 0.84, 0.68), wash([64, 112, 158], 0.86, 0.54), wash([228, 240, 242], 0.98, 0.78)];
  const [mask, maskDark, stitches] = [wash(ink.coral, 0.92, 0.84), wash(ink.coral, 1, 0.6), kit.white];

  /** A sleeping whale seen from the front, its nose upwards, 80 high and its tail at 0, 0. */
  const BODY = "M0 -80C11 -80 17.6 -72 18.4 -58C19 -44 13.6 -28 6.6 -12L4 -3H-4L-6.6 -12C-13.6 -28 -19 -44 -18.4 -58C-17.6 -72 -11 -80 0 -80Z";
  const FLUKES = "M0 -6C-6 -9 -15 -8 -24 -1C-27.4 2 -26 5.6 -21.6 4.8C-14 2.8 -6 2.2 0 6.4C6 2.2 14 2.8 21.6 4.8C26 5.6 27.4 2 24 -1C15 -8 6 -9 0 -6Z";
  const FLIPPER = "M2 -2C-5 1 -10.4 9 -11 17.4C-10.6 20.8 -7.4 20.4 -5.4 17C-2.4 12 2.6 7 3.4 1Z";
  /** What is moved in its sleep: `breathes` lifts both flippers a little, and `wags` is its tail. */
  const parts = (g: Pen, wags: number, breathes: number, draw: { flukes: () => void; body: () => void; flipper: () => void }) => {
    at(g, 0, -8, wags, 1, () => at(g, 0, 8, 0, 1, draw.flukes));
    draw.body();
    for (const side of [-1, 1]) at(g, side * 15.4, -43, side * (-0.1 - 0.1 * breathes), 1, () => { g.scale(side < 0 ? 1 : -1, 1); draw.flipper(); });
  };
  const whale = (g: Pen, wags: number, breathes: number) => parts(g, wags, breathes, {
    flukes: () => { outlined(g, hideDark, FLUKES); line(g, soft, 0.8, "M-4 -4Q-12 -3.6 -18 .6M4 -4Q12 -3.6 18 .6"); },
    body: () => {
      outlined(g, hide, BODY, 1);
      within(g, BODY, () => {
        fill(g, hideDark, "M8 -84C15 -66 14 -40 3 -2H24V-84Z");
        fill(g, belly, "M-13.4 -52C-14.4 -38 -9 -22 0 -13C9 -22 14.4 -38 13.4 -52Q0 -41.6 -13.4 -52Z");
        line(g, soft, 0.8, "M-8.4 -44Q-7.6 -32 -3.6 -23M-3 -42Q-3 -30 -1.2 -20M3 -42Q3 -30 1.2 -20M8.4 -44Q7.6 -32 3.6 -23");
        // The strap goes round behind.
        line(g, maskDark, 3.8, "M-20 -65.4L-13 -63M20 -65.4L13 -63");
      });
      line(g, rim, 1, BODY);
      for (const side of [-1, 1]) oval(g, `rgba(${ink.coral},.4)`, side * 12.4, -53, 2.6, 1.7);
      line(g, rim, 1.4, `M-12.6 -51.4Q0 ${-41.6 + 0.8 * breathes} 12.6 -51.4`);
      outlined(g, mask, "M-7.4 -69.4H7.4C12.6 -69.4 14.4 -66 14.4 -62.4C14.4 -58 11 -55.2 7.4 -55.2C3.6 -55.2 2.4 -58.4 0 -58.4S-3.6 -55.2 -7.4 -55.2C-11 -55.2 -14.4 -58 -14.4 -62.4C-14.4 -66 -12.6 -69.4 -7.4 -69.4Z", 0.9);
      // Two eyes are sewn on it, and those are shut as well.
      for (const x of [-7.2, 7.2]) line(g, stitches, 1.3, `M${x - 3.8} -62.8Q${x} -59 ${x + 3.8} -62.8M${x - 2.6} -61.2l-1 1.7M${x} -60.6v2M${x + 2.6} -61.2l1 1.7`);
      oval(g, rim, 0, -79.4, 3, 0.9);
    },
    flipper: () => outlined(g, hide, FLIPPER, 0.9),
  });

  /** The watch on tiptoe, its middle at 0, 0 and the ground 30.6 below that. It looks to the right as far as `aside` says: 1 is from the side, 0 from the front. `goes` is where it is between two steps. */
  const watch = (g: Pen, { aside, goes, open, looksUp }: Record<"aside" | "goes" | "open" | "looksUp", number>) => {
    const front = 1 - aside;
    for (const side of [1, -1] as const) {
      // One foot is on the ground and goes back with it, the other one comes past it, high up.
      const phase = goes + (side > 0 ? 0 : Math.PI);
      // To turn round, both feet stand and the knees are straight.
      const [x, up] = [9 * Math.cos(phase), 11 * aside * Math.max(0, -Math.sin(phase))];
      leg(g, [side * -3, -2], [(x - 2.2) * aside + side * -4 * front, 18.6 + 3.6 * front - up], 0.74 - 0.3 * (up / 11) + 0.5 * front, -1, side > 0);
    }
    trunk(g, aside);
    arm(g, [6, -23], [19.4 * aside, -5 + 3 * front], 1, true);
    // The lamp, held low so that nobody wakes up.
    at(g, 20.4 * aside, -4 + 3 * front, 0.08 * Math.sin(goes), 1, () => {
      line(g, rim, 1.1, "M0 0V3.4M-4.4 6Q0 -.4 4.4 6");
      outlined(g, metal, "M-6 5.4H6L4.4 8.4H-4.4ZM-5 19.4H5V22.4H-5Z", 1.2);
      outlined(g, kit.glass(light ? "#fdfcf4" : wash(ink.water, 1, 0.3), "#ffe2a0"), "M-4.4 8.4Q-6.6 14 -4.4 19.4H4.4Q6.6 14 4.4 8.4Z", 1.2);
    });
    let mouth: Place = [0, 0];
    at(g, 2 * aside, -37, (0.1 - 0.2 * looksUp) * aside, 1, () => { mouth = head(g, { turn: 0.8 * aside, down: 0.5 - 1.6 * looksUp, open, smile: 0.5, says: 0.3, brows: 1.4 * looksUp }); });
    // A hand before the mouth, all the way. Hush.
    arm(g, [-3 - 3 * front, -23], [mouth[0] + 2 * aside - 1.6, -36 + mouth[1] + 2], 1);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-132, 34], [36, 26], [190, 34]]);
          fill(g, pale, "M-345 0V-6Q-120 -12 40 -7T276 -8V0Z");
        });
        bed(g, 14);
        pebbles(g, 176, 0.6, 50, 13);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // A page opens in the middle of a breath.
        const s = (t + 2.3) % 20;
        behind(g, () => {
          // All the others, and each of them leans to its own side.
          for (const [x, y, size, turn, colour, late] of [[-122, -24, 0.56, 0.2, pale, 1.7], [-72, -13, 0.8, -0.17, near, 3.6], [-18, -30, 0.44, 0.15, pale, 0.4], [204, -30, 0.5, -0.2, pale, 5]] as const) {
            at(g, x, y + 2.6 * often(6, late), turn + 0.06 * often(4, late), size, () => parts(g, 0.12 * often(6, late + 1), often(12, late), {
              flukes: () => fill(g, colour, FLUKES), body: () => fill(g, colour, BODY), flipper: () => fill(g, colour, FLIPPER),
            }));
          }
        });

        // Everybody stands still when it bursts.
        const gone = s < BURSTS ? s : s < BURSTS + WAITS ? BURSTS : s - WAITS;
        const a = Math.PI * 0.72 - (gone / (20 - WAITS)) * TAU;
        const [wx, depth] = [ROUND.x + ROUND.wide * Math.cos(a), Math.sin(a)];
        const isBehind = depth < 0;
        const waits = momentOf(s, [BURSTS], WAITS - 0.3, 0.2);
        // It goes to the right before the whales and to the left behind them.
        const faces = Math.max(-1, Math.min(1, depth * 5));
        const size = ROUND.size * (1 + 0.08 * depth);
        const goes = (gone / (20 - WAITS)) * TAU * STEPS;
        const wy = 2.4 * depth - 33 * size - 0.5 * Math.abs(Math.sin(goes));
        const walks = () => {
          if (!light) shed(g, wx + 12 * faces, wy + 4, 30, 0.5);
          at(g, wx, wy - 3.6 * (1 - Math.abs(faces)) * size, 0, size, () => {
            g.scale(faces < 0 ? -1 : 1, 1);
            watch(g, { aside: Math.abs(faces), goes, open: blinks(t, 5), looksUp: waits });
          });
        };
        /** A bubble at a nose, as large as the breath behind it; `bursts` is how long ago that happened. */
        const snore = (r: number, bursts = -1) => {
          if (bursts > 0.5) return;
          if (bursts > 0) {
            for (let i = 0; i < 9; i++) { const b = -Math.PI * (i / 8); line(g, wash(ink.water, 1, 0.9), 1.1 * (1 - bursts * 2), `M${(r + 6 * bursts) * Math.cos(b)} ${-r + (r + 6 * bursts) * Math.sin(b)}l${2.4 * Math.cos(b)} ${2.4 * Math.sin(b)}`); }
          }
          bubble(g, 0, -r - 0.4, r, 1 - smooth(bursts / 0.12));
        };
        const swells = (when: number) => 0.5 - 0.5 * Math.cos((when / BREATH) * TAU);
        const isLarge = s > BREATH && s < 2 * BREATH;
        const twitches = s > BURSTS ? 0.05 * Math.exp(-2 * (s - BURSTS)) * Math.sin(9 * (s - BURSTS)) : 0;

        if (isBehind) walks();
        const sleeper = (x: number, y: number, turn: number, large: number, late: number, bubbles: () => void) => at(g, x, y, turn, large, () => {
          whale(g, 0.1 * often(6, late), Math.cos(((s + late) / BREATH) * TAU) * -1);
          at(g, 0, -79.6, -turn, 1, bubbles);
        });
        sleeper(SLEEPS, -13 + 1.8 * often(6), 0.08 + 0.04 * often(4) + twitches, 0.9, 0, () => snore(1 + (isLarge ? 6 : 4.4) * swells(s), isLarge && s > BURSTS ? s - BURSTS : -1));
        sleeper(CALF, -12 + 1.6 * often(6, 2), -0.16 + 0.04 * often(4, 1), SMALL, 2.5, () => snore(1.4 + 6.4 * swells(s + 2.5)));
        if (!isBehind) walks();
      },
    },
  };
};
