import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes } from "../../small";
import { mossGarden } from "./mossGarden";

/** The pole, where the house begins, and the ridge of its roof from its left to its right end, counted from there. */
const [POLE, HOUSE] = [24, 14];
const [RIDGE, RIDGE_FROM, RIDGE_TO] = [-41, 48, 118];
/** The three on the pole: how high each hangs, how long and how thick it is, and how much it swims up and down. The smallest one hangs alone, as high as the cat sits. */
const CARP = [[-84, 56, 15, 2.2], [-66, 34, 11, 1.8], [-47.4, 30.6, 8.6, 2]] as const;
/** Where the cat sits, at the end of the ridge, and one round of what it tries. */
const [CAT, ROUND] = [HOUSE + RIDGE_FROM + 21, 20];
/** How long each half of its foreleg is, and how far it creeps forward for more than that. */
const [LEG, CREEPS] = [7.6, 9.8] as const;
const between = (s: number, from: number, to: number, slow = 0.4) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Series: a large carp, a middle one and a small one swim in the wind over the house, one for each who lives in it. The cat has counted too, and begins with the smallest. */
export const threeCarp: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm, petals } = mossGarden(look);
  const { burns, shed, glass } = lamplight(look, warm);
  const { pale, near, behind } = farAway(look, { day: [104, 118, 146], night: [150, 166, 208] });
  const dark = pick("#33282c", "#211a20");
  const inks = [
    [pick("#4a5a7c", "#576789"), pick("#38466a", "#45547a"), pick("#c9d3e2", "#a2aec4")],
    [pick("#d8584a", "#c25549"), pick("#b8443a", "#a3463d"), pick("#f7cfc0", "#d6a89a")],
    [pick("#5fa7a0", "#558f8b"), pick("#468a84", "#447672"), pick("#d6eee6", "#a9c7c0")],
  ] as const;

  /** Fields in steps up to the hills, and the mountain that is still white at the top. */
  const country = (g: Pen) => {
    fill(g, pale, "M-262 0 C-216 -22 -186 -66 -166 -91 Q-160 -95 -152 -92 Q-146 -95 -140 -91 C-118 -64 -84 -20 -30 0 Z");
    fill(g, light ? "#f4f5f9" : near, "M-178 -76 C-172 -83 -169 -88 -166 -91 Q-160 -95 -152 -92 Q-146 -95 -140 -91 C-136 -87 -132 -81 -127 -75 L-134 -78 L-140 -70 L-148 -77 L-156 -68 L-163 -77 L-170 -71 Z");
    for (const [from, to, y] of [[-330, -196, -27], [-320, -150, -18], [-300, -108, -9]] as const) {
      fill(g, pale, `M${from} 0 V${y} C${from + 40} ${y - 4} ${to - 50} ${y + 3} ${to - 14} ${y} Q${to} ${y + 1} ${to + 6} 0 Z`);
      line(g, near, 1.7, `M${from} ${y} C${from + 40} ${y - 4} ${to - 50} ${y + 3} ${to - 14} ${y} Q${to} ${y + 1} ${to + 4} ${y + 6}`);
    }
    for (const [from, to, y] of [[160, 250, -20], [138, 250, -11]] as const) {
      fill(g, pale, `M${to} 0 V${y} C${to - 30} ${y - 3} ${from + 40} ${y + 2} ${from + 12} ${y} Q${from} ${y + 1} ${from - 6} 0 Z`);
      line(g, near, 1.7, `M${to} ${y} C${to - 30} ${y - 3} ${from + 40} ${y + 2} ${from + 12} ${y} Q${from} ${y + 1} ${from - 4} ${y + 6}`);
    }
  };
  const clouds = (g: Pen, beat: number) => {
    for (const [x, y, size, goes] of [[-214, -62, 1, 0], [-104, -48, 1.2, 2]] as const) at(g, x + 22 * Math.sin(beat + goes), y, 0, size, () => {
      oval(g, light ? "#eef0f5" : near, 0, 0, 22, 3.6);
      oval(g, light ? "#eef0f5" : near, -5, -3, 11, 4);
    });
  };

  const house = (g: Pen) => at(g, HOUSE, 0, 0, 1, () => {
    const [plaster, beam] = [pick("#f4ead9", "#9b9187"), pick("#8a6450", "#5f4a42")];
    fill(g, plaster, "M42 0 V-25 H124 V0 Z");
    // The paper of the doors: by night one sees who is in.
    fill(g, glass("#fffaf0", "#ffcf8c"), "M56 -1 V-23 H110 V-1 Z");
    if (burns) {
      const who = "#c98548";
      for (const [x, size] of [[68, 1], [83, 0.84], [97, 0.6]] as const) at(g, x, -1, 0, size, () => fill(g, who, "M-6 0 C-6.6 -8 -4 -11 -1.6 -11.6 C-5.6 -14 -4 -20 0 -20 C4 -20 5.6 -14 1.6 -11.6 C4 -11 6.6 -8 6 0 Z"));
    }
    line(g, beam, 1.1, "M65 -23 V-1 M74 -23 V-1 M92 -23 V-1 M101 -23 V-1 M56 -15.6 H110 M56 -8.4 H110");
    line(g, beam, 2.4, "M43 0 V-25 M55.6 0 V-25 M83 0 V-23 M110.4 0 V-25 M123 0 V-25 M42 -1 H124");
    // The roof.
    const [tiles, tilesDark] = [pick("#76859c", "#525f75"), pick("#5f6d84", "#434f63")];
    fill(g, tiles, `M26 -23 C36 -25 44 -31 ${RIDGE_FROM} ${RIDGE} H${RIDGE_TO} C122 -31 130 -25 140 -23 L138 -20 H28 Z`);
    line(g, tilesDark, 1, Array.from({ length: 11 }, (_, i) => `M${RIDGE_FROM + 6 + i * 5.9} ${RIDGE + 2} L${36 + i * 9.4} -21.6`).join(" "));
    line(g, tilesDark, 3.4, `M${RIDGE_FROM - 2} ${RIDGE} H${RIDGE_TO + 2}`);
    line(g, tilesDark, 2.4, "M28 -21 H138");
  });

  /** One carp of cloth, its open mouth at 0, 0. The wind goes through it, so that every part of it does a little later what the part before has done. */
  const carp = (g: Pen, long: number, high: number, [ink, inkDark, belly]: readonly [string, string, string], swims: (share: number) => number) => {
    const half = (s: number) => high * 0.5 * (s < 0.14 ? 0.78 + s * 1.7 : s < 0.5 ? 1.02 : s < 0.82 ? 1.02 - (s - 0.5) * 2.1 : 0.35 + (s - 0.82) * 3.4);
    const steps = Array.from({ length: 25 }, (_, i) => i / 24);
    const on = (s: number, side: number): Place => [s * long, swims(s) + side * half(s)];
    const edge = (side: number, from = steps) => from.map((s) => on(s, side).join(" ")).join(" L");
    fill(g, ink, `M${edge(-1)} L${on(0.88, 0).join(" ")} L${edge(1, [...steps].reverse())} Z`);
    fill(g, belly, `M${edge(1, steps.filter((s) => s < 0.76))} L${steps.filter((s) => s < 0.7).reverse().map((s) => on(s, 0.4).join(" ")).join(" L")} Z`);
    // Scales, a fin, stripes on the tail.
    for (const s of [0.32, 0.42, 0.52, 0.62]) {
      const [x, y] = on(s, 0);
      const r = half(s);
      line(g, inkDark, 0.9, `M${x} ${y - r * 0.86} q${r * 0.5} ${r * 0.32} 0 ${r * 0.62} q${r * 0.5} ${r * 0.32} 0 ${r * 0.62}`);
    }
    line(g, inkDark, 0.9, [0.88, 0.94].map((s) => `M${on(s, -0.8).join(" ")} L${on(s - 0.03, -0.25).join(" ")} M${on(s, 0.8).join(" ")} L${on(s - 0.03, 0.25).join(" ")}`).join(" "));
    line(g, belly, high * 0.12, `M${on(0.012, -0.94).join(" ")} L${on(0.012, 0.94).join(" ")}`);
    line(g, inkDark, 1, `M${on(0.235, -0.9).join(" ")} Q${on(0.3, 0).join(" ")} ${on(0.235, 0.8).join(" ")}`);
    const eye = on(0.13, -0.24);
    oval(g, pick("#fffaf0", "#e6dfd5"), ...eye, high * 0.22);
    oval(g, dark, eye[0] + high * 0.03, eye[1], high * 0.12);
  };

  /** The cat on the ridge, 20 high, that looks to the left. `reaches` is how far it leans out over the end of the ridge, `licks` how busy it is with its paw, as if nothing had been. */
  const cat = (g: Pen, reaches: number, slips: number, licks: number, gaze: Place, open: number, tail: number, paw: Place) => {
    const [fur, furDark, white] = [pick("#e79a4c", "#c9884b"), pick("#c97a30", "#a96c38"), pick("#fdf6ea", "#dcd2c4")];
    line(g, fur, 3.4, `M8 -1.6 C15 0 19 5 ${17 + tail} 11`);
    const leans = -0.26 * reaches + 0.3 * slips;
    at(g, 6, 0, leans, 1, () => {
      fill(g, fur, `M3 0 C5.6 -7 0 -14 -6 -15 L-12 -13 C-14 -8 -13.4 -3 -12 0 Z`);
      fill(g, white, "M-12 0 C-13.6 -4 -14 -9 -11.6 -13 C-8.6 -10 -8.4 -4 -9 0 Z");
      line(g, furDark, 1.2, "M-1.4 -11 q-1.6 1.6 -1.4 4 M1.6 -7.6 q-1.6 1.2 -1.6 3.4");
      line(g, white, 2.6, `M-10.8 -5 V-1`);
      at(g, -10, -15 + 1.6 * licks, 0.2 * reaches + 0.24 * licks, 1, () => {
        const [x, y] = [1.6 * gaze[0], 1.2 * gaze[1]];
        for (const side of [-1, 1]) fill(g, fur, `M${side * 6.4} -5 L${side * 6} -12.6 L${side * 1.4} -9 Z`);
        oval(g, fur, 0, -5, 7.4, 6.2);
        line(g, furDark, 1.1, "M0 -11 v2.4 M-2.6 -10.6 l.4 2 M2.6 -10.6 l-.4 2");
        oval(g, white, x, -2.2, 3.8, 2.8);
        if (licks > 0.5) line(g, dark, 1, `M${x - 4.6} -5.4 q1.3 -1.5 2.6 0 M${x + 2} -5.4 q1.3 -1.5 2.6 0`);
        else eyes(g, [[x - 3.3, y - 5.4], [x + 3.3, y - 5.4]], 1.3, open, dark, pick("#8cc152", "#83b25a"));
        fill(g, pick("#d9777a", "#b9686b"), `M${x - 1} -3.6 h2 l-1 1.2 Z`);
        line(g, dark, 0.7, `M${x - 1.6} -1.6 q.8 .9 1.6 0 q.8 .9 1.6 0`);
        if (licks > 0.3) oval(g, pick("#e2737a", "#cc6a72"), x - 1.4, -0.4, 1.1, 1.2 * licks);
      });
    });
    // The leg is the colour of the cat, and only its paw is white.
    // It begins at the shoulder, behind the white of the chest, and the shoulder goes with the body when that leans over.
    const [sx, sy] = [-8.2, -9.4];
    const from: Place = [6 + sx * Math.cos(leans) - sy * Math.sin(leans), sx * Math.sin(leans) + sy * Math.cos(leans)];
    // When the cat licks its paw, the elbow is below, or the leg would cover its face.
    const bends = elbow(from, paw, LEG, mix([1, 0.4], [-0.6, 1], licks));
    line(g, fur, 3, `M${from}L${bends}L${paw}`);
    line(g, white, 3, `M${mix(bends, paw, 0.6)}L${paw}`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => country(g));
        garden(g);
        petals(g, -6, 30, 5);
        // The pole with its golden ball.
        line(g, pick("#c9b193", "#8d7b69"), 2.6, `M${POLE} 1 V-92`);
        oval(g, pick("#e4b44e", "#c29a4c"), POLE, -92, 2.6);
        house(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => clouds(g, beat));
        shed(g, HOUSE + 83, -13, 46, 0.4);
        // The wind: the shorter, the quicker it follows. When the paw comes, there is a gust, and the smallest one swings away behind the pole.
        const gust = between(s, 2.3, 4.2, 0.4) + between(s, 10.1, 13, 0.5);
        const swims = (i: number) => (share: number) =>
          share * share * CARP[i][3] * Math.sin(beat * 26 - share * 5 - i * 1.4) + share * Math.sin(beat * 43 - share * 8) + share * share * (0.8 * Math.sin(beat * 7 + i) + (i === 2 ? 3.4 * gust : 0));
        CARP.forEach(([y, long, high], i) => {
          line(g, pick("#8a7a6c", "#6b6058"), 0.7, `M${POLE} ${y - high * 0.6} L${POLE + 4} ${y - high * 0.36} M${POLE} ${y + high * 0.6} L${POLE + 4} ${y + high * 0.36}`);
          at(g, POLE + 4, y, 0, 1, () => carp(g, long * (i === 2 ? 1 - 0.34 * gust : 1), high, inks[i], swims(i)));
        });
        const [y, long] = CARP[2];
        const reaches = between(s, 1.6, 4, 0.35) + between(s, 9.4, 12.2, 0.45);
        const slips = between(s, 4.1, 5, 0.3);
        const licks = between(s, 14, 17.4, 0.5);
        const rest: Place = [-4.6, -1.2];
        // The paw goes to where its tail has just been, and a little further.
        const tail: Place = [POLE + 4 + long * (1 - 0.1 * gust) - CAT + CREEPS + 1.6 * Math.sin(s * 11), y - RIDGE + 1.4 + (1 + 2 * gust) * Math.sin(s * 11)];
        const paw = mix(mix(rest, tail, Math.min(1, reaches)), [-8, -13 + Math.sin(s * 7)], licks);
        const wiggles = Math.sin(s * 16) * between(s, 0.2, 1.5, 0.3) + Math.sin(s * 16) * between(s, 7.6, 9.2, 0.4);
        at(g, CAT + 0.5 * wiggles - CREEPS * Math.min(1, reaches), RIDGE - 1.4, 0, 1, () => cat(g, Math.min(1, reaches), slips, licks, [-(1 - licks), 0.3 * (1 - licks)], blinks(t, 6.6), 3 * Math.sin(beat * 17), paw));
      },
    },
  };
};
