import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietEve } from "./quietEve";

const X = 34;
/** How long each half of an arm of the upper one is, and how far the lower one can reach: they are of the same age. */
const [ARM, REACH] = [10.3, 20] as const;
/** Between which two buttons somebody looks out. */
const GAP = -36;
/** Seconds of every twenty: the lower one opens the coat, takes a sweet, and eats it; then the moustache of the upper one begins to slip. */
const [LOOKS, TAKES, EATS, SLIPS] = [1.2, 3.6, 6.4, 11] as const;
/** The lamps of the avenue, the nearest first: how far to the left, and how high. */
const LAMPS = [[-104, 74], [-164, 52], [-204, 37], [-231, 27], [-249, 20]] as const;

/** Discover: a very tall gentleman with a very long coat, who would like some sweets. And between the buttons there is somebody else, who would like some too. */
export const twoInOneCoat: MakeOwnPage = (look) => {
  const { light } = look;
  const { eve, leaf, flying, pick, ink, lamp, burns, shine, dark } = quietEve(look);
  const { skins, head } = people(pick);
  const { pale, near, window, behind } = farAway(look, { day: [98, 100, 124], night: [146, 150, 186] });
  const [cloth, clothDark, clothLight] = [pick("#c3a27c", "#8d745c"), pick("#a28261", "#6e5a4b"), pick("#dcc19d", "#a98d72")];
  const [felt, feltLight, band, jumper] = [pick("#4d4359", "#4d4568"), pick("#6b5f7b", "#676088"), ink(0.92, 0.78, [206, 70, 74]), ink(0.92, 0.74, [96, 142, 84])];
  const [bucket, bucketDark] = [ink(0.94, 0.84, [232, 134, 58]), ink(0.94, 0.72, [198, 102, 42])];
  const inside = pick("#443642", "#2b2129");
  const [hair, tash] = [pick("#8a5a3c", "#8a6248"), pick("#3f3038", "#594a58")];

  /** The avenue, with its lamps smaller and smaller. */
  const avenue = (g: Pen) => {
    fill(g, pale, "M-330 1V-14Q-290 -18 -250 -16L-60 -2V1Z");
    for (const [x, h] of [...LAMPS].reverse()) {
      const s = h / 74;
      line(g, near, 2.6 * s, `M${x} ${-2 - 10 * (1 - s)}V${-h}`);
      line(g, near, 1.6 * s, `M${x} ${-h}Q${x} ${-h - 9 * s} ${x + 9 * s} ${-h - 9 * s}`);
      fill(g, burns ? window([255, 200, 120], 0.4) : near, `M${x + 5 * s} ${-h - 9 * s}h${8 * s}l${1.6 * s} ${5 * s}h${-11 * s}Z`);
    }
    for (const [x, h, r] of [[-134, 66, 21], [-186, 45, 14], [-219, 33, 10], [-241, 25, 7]] as const) {
      line(g, near, r * 0.13, `M${x} ${-3 - (66 - h) * 0.22}V${-h * 0.8}M${x} ${-h * 0.5}L${x - r * 0.6} ${-h * 0.86}M${x} ${-h * 0.44}L${x + r * 0.6} ${-h * 0.84}`);
      line(g, near, r * 0.06, `M${x - r * 0.6} ${-h * 0.86}L${x - r} ${-h}M${x - r * 0.5} ${-h * 0.8}L${x - r * 0.4} ${-h * 1.06}M${x} ${-h * 0.8}L${x + r * 0.2} ${-h * 1.12}M${x + r * 0.6} ${-h * 0.84}L${x + r} ${-h}`);
    }
  };
  /** Mist lies between the trunks, and goes from one side to the other within a minute. */
  const mist = (g: Pen, t: number) => {
    for (const [i, y, wide] of [[0, -12, 46], [1, -22, 34], [2, -7, 56]] as const) {
      const share = (t / 60 + i * 0.37) % 1;
      const thin = Math.min(1, share * 5, (1 - share) * 5);
      haze(g, -290 + 220 * share, y, wide, 5, 0, light ? "rgb(214,216,228)" : "rgb(96,100,130)", (light ? 0.8 : 0.5) * thin);
    }
  };

  /** Four shoes would give it away: there are two, and they are rather small. */
  const feet = (g: Pen) => {
    for (const x of [-6, 6]) {
      line(g, jumper, 4.6, `M${x} -8V-3`);
      fill(g, band, `M${x - 4.4} 1Q${x - 4.6} -4 ${x} -4T${x + 5.6} 1Z`);
    }
  };
  /** Where the coat stands open, round whoever looks out. */
  const gap = (half: number) => `M0 ${GAP - 12}C${half} ${GAP - 9.6} ${half} ${GAP + 9} 0 ${GAP + 11.6}C${-half} ${GAP + 9} ${-half} ${GAP - 9.6} 0 ${GAP - 12}Z`;
  /** The coat, from the shoulders down to the ankles. */
  const coat = (g: Pen, sways: number) => {
    fill(g, cloth, `M-8 -64C-15 -62 -15 -52 -15 -44C-16 -28 -18 -16 ${-20 + sways} -6Q${sways} -3 ${20 + sways} -6C18 -16 16 -28 15 -44C15 -52 15 -62 8 -64Z`);
    fill(g, clothDark, `M8 -64C15 -62 15 -52 15 -44C16 -28 18 -16 ${20 + sways} -6L${11 + sways} -4.8C11 -20 10 -40 8 -64Z`);
    line(g, clothDark, 0.9, `M0 -58V${GAP - 11}M0 ${GAP + 11}L${sways * 0.7} -4.4`);
    for (const y of [-54, -22, -12]) oval(g, clothLight, -3.4 + (y > -20 ? sways * 0.5 : 0), y, 1.6);
    // A collar turned up, and lapels.
    fill(g, clothLight, "M-9.6 -65L0 -57L-4.4 -52.6L-12.4 -60ZM9.6 -65L0 -57L4.4 -52.6L12.4 -60Z");
  };
  /** Whoever is below has a torch, a red cap and a collar as green as its jumper. `ducks` is how far it has gone down behind the cloth, `looks` where it turns to, `wants` how much it hopes for something. */
  const lower = (g: Pen, half: number, ducks: number, looks: number, open: number, wants: number) => {
    fill(g, inside, gap(half));
    g.save();
    g.clip(new Path2D(gap(half)));
    g.translate(0, 26 * ducks);
    fill(g, jumper, `M-9 ${GAP + 12}Q-7 ${GAP + 6.6} 0 ${GAP + 6.6}T9 ${GAP + 12}Z`);
    at(g, 0, GAP + 6.6, 0, 0.8, () => {
      if (burns) haze(g, 0, -4, 15, 13, 0, `rgb(${lamp})`, 0.5);
      head(g, { skin: skins.dark, hair: "fringe", ink: dark }, { gaze: [looks, -0.5 * wants], open, laughs: 0.7 * wants, brows: wants });
      const x = 3 * looks;
      oval(g, skins.dark.shade, x * 1.2, -5.4 - 0.8 * wants, 1.3, 1);
      fill(g, band, "M-9.6 -12.4C-10 -24 10 -24 9.6 -12.4Q0 -15.6 -9.6 -12.4Z");
      fill(g, pick("#a8343c", "#8c2f36"), `M${-6.6 + x} -13.4Q${x} -16.4 ${6.6 + x} -13.4Q${8 + x} -11 ${6 + x} -10.8Q${x} -13 ${-6 + x} -10.8Q${-8 + x} -11 ${-6.6 + x} -13.4Z`);
    });
    // The torch, held under the chin as one does tonight.
    fill(g, pick("#5d6472", "#6a6f80"), `M-1.7 ${GAP + 14}V${GAP + 10.8}L-2.5 ${GAP + 9.2}H2.5L1.7 ${GAP + 10.8}V${GAP + 14}Z`);
    oval(g, burns ? "#fff0c4" : pick("#a9b2c0", "#fff0c4"), 0, GAP + 9.1, 2.5, 0.9);
    g.restore();
    line(g, clothDark, 0.9, gap(half));
  };
  const sweet = (g: Pen, x: number, y: number, colour: string) => {
    fill(g, colour, `M${x - 2.4} ${y}L${x - 5} ${y - 1.8}V${y + 1.8}ZM${x + 2.4} ${y}L${x + 5} ${y - 1.8}V${y + 1.8}Z`);
    oval(g, colour, x, y, 2.6, 2.2);
  };
  const pail = (g: Pen, isFront: boolean) => {
    if (!isFront) {
      line(g, dark, 1, "M-9 -13C-9 -25 9 -25 9 -13");
      fill(g, bucketDark, "M-9.6 -13H9.6L8 -8H-8Z");
      for (const [x, y, colour] of [[-4.6, -13.6, pick("#7fae6c", "#779f66")], [3.6, -14.4, pick("#a184c8", "#8a70b0")], [-0.6, -12.4, band]] as const) sweet(g, x, y, colour);
      return;
    }
    fill(g, bucket, "M-9.8 -12H9.8L7.6 1H-7.6Z");
    line(g, bucketDark, 1.2, "M-9.8 -12H9.8M-9 -7H9");
  };
  /** The upper one wears the hat, and a moustache out of the box of costumes. `slips` is how far that has come down on one side. */
  const upper = (g: Pen, gaze: readonly [number, number], open: number, slips: number, brows: number) => {
    head(g, { skin: skins.warm, hair: "fringe", ink: hair }, { gaze, open, brows });
    const x = 3 * gaze[0];
    at(g, x + 0.2, -4.4 + 1.7 * gaze[1] + 1.6 * slips, 0.5 * slips, 1, () => fill(g, tash, "M0 -.8C2 -3 5 -2.6 6 -1.2Q7.4 .2 9 -1.2C8.4 1.8 5.6 2.6 3.4 2C1.6 1.6 .6 .8 0 .4C-.6 .8 -1.6 1.6 -3.4 2C-5.6 2.6 -8.4 1.8 -9 -1.2Q-7.4 .2 -6 -1.2C-5 -2.6 -2 -3 0 -.8Z"));
    at(g, -0.3 * x, -13.6, -0.06, 1, () => {
      fill(g, felt, "M-8.8 0C-9.4 -9 -7.6 -11.4 -4.6 -11.2Q0 -9 4.6 -11.2C7.6 -11.4 9.4 -9 8.8 0Z");
      fill(g, band, "M-9 -.6Q0 1.6 9 -.6L9 -4.2Q0 -2 -9 -4.2Z");
      fill(g, felt, "M-15 -.8Q0 3 15 -.8Q13.6 2.8 0 3.2T-15 -.8Z");
      line(g, feltLight, 0.8, "M-14 0Q0 3 14 0");
    });
  };
  const sleeve = (g: Pen, way: string) => {
    line(g, clothDark, 9, way);
    line(g, cloth, 7.6, way);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => avenue(g));
        eve(g, [], [], [-120, 210, 24]);
        leaf(g, 96, -0.6, 3);
      },
      moves: (g, seconds) => {
        behind(g, () => {
          flying(g, seconds, [[0, -140, -84, 6.8, 1], [0.05, -150, -72, 5, 1], [0.55, -120, -80, 5.8, -1]]);
          mist(g, seconds);
        });
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        const parts = 0.8 + 0.2 * momentOf(t, [LOOKS], EATS - LOOKS, 0.5) - 0.8 * momentOf(t, [SLIPS - 1.3], 3.2, 0.4);
        // It goes down first, and only then is the coat closed: a face in a narrow slit would be no nice sight.
        const ducks = momentOf(t, [SLIPS - 1.6], 3.9, 0.35);
        // Somebody on somebody's shoulders is never quite still.
        const totters = 0.022 * often(13) + 0.05 * momentOf(t, [EATS + 0.6], 1.8, 0.5) * often(48);
        const munches = momentOf(t, [EATS + 0.4], 3, 0.3) * often(170);
        shine(g, X, GAP, 40 + 6 * parts, 0.7 + 0.4 * parts);
        /** The hand from below: out of the coat, over the rim, and back with something. */
        const takes = smooth((t - TAKES) / 0.9) * (1 - smooth((t - TAKES - 1.5) / 0.9));
        const has = t > TAKES + 1.2;
        const slips = smooth((t - SLIPS) / 0.8) * (1 - smooth((t - SLIPS - 3.4) / 0.3));
        const fixes = momentOf(t, [SLIPS + 2.6], 1.3, 0.45);
        const sways = 0.8 * often(11);
        const notMe = momentOf(t, [EATS + 0.6], 3, 0.4);
        at(g, X, 0, 0, 1, () => {
          feet(g);
          at(g, 0, 0, totters, 1, () => {
            coat(g, sways);
            lower(g, 14 * parts, ducks, 0.9 * momentOf(t, [LOOKS + 0.6], 7, 0.3) - 0.8 * momentOf(t, [14.6], 2.4, 0.3), blinks(t, 13), momentOf(t, [LOOKS + 0.4], TAKES - LOOKS + 0.4, 0.4));
            at(g, 0, -63.4 + 0.4 * munches, -0.5 * totters, 1, () => upper(g, [0.75 * (1 - fixes) - 0.4 * notMe, 0.5 * notMe], blinks(t, 9.4), slips, 0.9 * Math.max(slips, notMe)));
            // One arm hangs down, and comes up when the moustache has to be put straight.
            const hand = mix([-17.4, -38.6], [-7.4, -66], fixes);
            const bent = elbow([-11, -58], hand, ARM, [-1, 0]);
            sleeve(g, `M-11 -58L${bent}L${mix(bent, hand, 0.54)}`);
            oval(g, skins.warm.skin, ...hand, 2.9);
            // The other one holds the bucket out.
            sleeve(g, `M11 -58L${elbow([11, -58], [25.4, -44], ARM, [1, -0.6])}L23.4 -46.4`);
            oval(g, skins.warm.skin, 25.4, -44, 2.7);
            at(g, 26.4, -22.4 + 0.3 * often(19), 0.04 * often(17), 1, () => {
              pail(g, false);
              if (takes > 0.01) {
                // It comes out of the coat as far as it goes over the rim. What is not out yet nobody sees.
                const [x, y] = [-23 + 18.4 * takes, -4.4 - 9 * takes - 9 * takes * (1 - takes)];
                const [toX, toY] = [-24.4 - x, -4.2 - y];
                const out = Math.min(1, REACH / (Math.hypot(toX, toY) || 1));
                line(g, jumper, 3.8, `M${x + toX * out} ${y + toY * out}L${x} ${y}`);
                if (has) sweet(g, x + 2.6, y + 2.4, pick("#7fae6c", "#779f66"));
                oval(g, skins.dark.skin, x, y, 2.7);
              }
              pail(g, true);
            });
          });
        });
      },
    },
  };
};
