import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen } from "../../look";
import { phase } from "../../moon";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { waypoints } from "../../waypoints";
import { quietNight } from "./quietNight";

/** The last evenings, each on its own sheet: where it hangs, how round the moon was, how askew it is, and how large. Today's comes last, and is larger. */
const EVENINGS = [[-62, 0.26, -0.05, 0.84], [-36, 0.36, 0.04, 0.84], [-8, 0.46, -0.02, 0.84], [32, 0.58, 0.03, 1.3]] as const;
const TODAY = EVENINGS[3];
const stringAt = (x: number) => -87 + 4 * Math.cos((x + 10) / 60);
/** What lies behind goes on to the right of the window. */
const UP_TO = [-330, 316] as const;
const [LAMP, MOON] = [{ x: 78, y: -38 }, { x: 166, y: -66 }];
const GLASS = "M132 -92H204V-30H132Z";
/** The middle of today's moon. */
const DRAWN = { x: TODAY[0], y: stringAt(TODAY[0]) + 20 };
/** On its lower edge, so that one still sees how round it is. */
const SEAT = { x: DRAWN.x + 6, y: DRAWN.y + 7.4 };
/** A moth takes it for the moon: it sits on it for a while, goes to the lamp, has a look at the other one outside, and comes back. */
const MOTH = waypoints([[0, SEAT.x, SEAT.y], [15, SEAT.x, SEAT.y], [16.6, 58, -72], [18.6, 88, -60], [20, 70, -30], [21.6, 92, -36], [23, 74, -54], [25, 112, -66], [27, 128, -60], [28.6, 124, -70], [30, 128, -62], [32, 104, -48], [34, 62, -38], [36, 50, -56], [37.4, SEAT.x + 8, SEAT.y - 5], [38.6, SEAT.x, SEAT.y], [60, SEAT.x, SEAT.y]]);

/** Changelog: every evening the moon is drawn as it is tonight, and today's hangs beside yesterday's and is a little rounder. */
export const moonOfTonight: MakeOwnPage = (look) => {
  const { light, ink, ground, shine, glass, pick, tone, moonlight, pale, near, dusk, behind, wood, woodDark } = { ...quietNight(look), tone: look.tone };
  const [paper, paperEdge] = [ink(0.94, 0.66, light ? [52, 70, 140] : [66, 86, 158]), pick("#ffffff", "#c9c8d6")];
  const [drawn, shade] = [light ? "#fff4d2" : "#fff0c6", ink(0.88, 0.58, light ? [74, 94, 168] : [84, 106, 180])];
  const [tin, tinDark] = [ink(0.9, 0.62, [232, 170, 74]), ink(0.9, 0.52, [184, 126, 46])];

  /** A sheet by its two pegs, its string at 0, 0: a moon in chalk on blue paper. */
  const sheet = (g: Pen, round: number) => {
    fill(g, paperEdge, "M-10.6 .6H10.6V31H-10.6Z");
    fill(g, paper, "M-9.6 1.6H9.6V30H-9.6Z");
    phase(g, 0, 15, 7.2, round, drawn, shade);
    for (const [x, y] of [[-6.4, 5], [6.6, 25.6], [5.8, 4.6]] as const) oval(g, drawn, x, y, 0.5);
    for (const x of [-7, 7]) line(g, wood, 1.8, `M${x} -2.4V3`);
  };
  const moth = (g: Pen, beats: number) => {
    const [wing, wingDark] = [ink(0.7, 0.72, [186, 160, 132]), ink(0.86, 0.6, [136, 104, 86])];
    for (const side of [-1, 1]) at(g, 0, 0, 0, 1, () => {
      g.scale(side * (0.3 + 0.7 * beats), 1);
      fill(g, wingDark, "M0 1Q6 2 5.6 6Q2 7.4 0 3Z");
      fill(g, wing, "M0 -1.6Q6 -6 9.4 -4Q9 2.4 0 2.6Z");
      oval(g, wingDark, 6, -1.8, 1);
    });
    line(g, ink(0.9, 0.5, [92, 70, 66]), 1.9, "M0 -1.6V4.4");
    line(g, ink(0.9, 0.5, [92, 70, 66]), 0.6, "M-.4 -2.4L-2.6 -5M.4 -2.4L2.6 -5");
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The window of the attic, and the roofs of the others.
          fill(g, pale, GLASS);
          dusk(g, GLASS, [-92, -30]);
          fill(g, near, "M132 -30V-40L144 -49L156 -40V-36H172V-44H176V-38L188 -46L204 -36V-30Z");
          fill(g, near, "M128 -95H208V-92H128ZM128 -30H208V-26H128ZM128 -95H132V-26H128ZM204 -95H208V-26H204ZM128 -61.6H134V-59H128Z");
        }, UP_TO);
        ground(g, light ? [196, 178, 164] : [104, 88, 88]);
        shine(g, LAMP.x, LAMP.y, 56, 1);
        // The table on which they are drawn: a board with the next sheet, and chalks.
        for (const x of [16, 100]) line(g, woodDark, 2.8, `M${x} -24V1`);
        fill(g, wood, "M8 -27.4H108V-23.4H8Z");
        fill(g, pick("#cfd6e6", "#59617c"), "M14 -30H50V-27.4H14Z");
        fill(g, paper, "M18 -31H46V-30H18Z");
        for (const [x, lean, colour] of [[59, -0.2, [240, 224, 180]], [62, 0.05, [214, 104, 88]], [65, 0.26, [120, 150, 214]]] as const) at(g, x, -34, lean, 1, () => line(g, ink(0.9, 0.7, colour), 2, "M0 0V-8"));
        fill(g, pick("#e9edf5", "#8d92a8"), "M57 -36H67V-27.4H57Z");
        line(g, pick("#b9c2d6", "#6c7188"), 0.7, "M57 -36H67V-27.4H57Z");
        // The lamp bends over it.
        line(g, tinDark, 1.8, "M98 -28L104 -46L86 -56.4");
        fill(g, tinDark, "M92 -29.6H104V-27.4H92Z");
        fill(g, glass("#fbeccb", "#ffe6b2"), "M72 -43.6Q76 -37.6 84.6 -40Z");
        fill(g, tin, "M71 -42.6C70 -50 76 -57 83 -56.6C89.6 -56 90 -48 87 -38.6Z");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The real one, with the same light side, and a cloud that goes by before it.
          g.save();
          g.clip(new Path2D(GLASS));
          phase(g, MOON.x, MOON.y, 10, TODAY[1], light ? tone(0.56, [128, 148, 206]) : tone(0.62, moonlight), near);
          haze(g, MOON.x - 30 * often(1), MOON.y + 7, 16, 3.4, 0, near, 0.9);
          g.restore();
        }, UP_TO);
        line(g, pick("#9aa2b8", "#6a7188"), 0.8, `M${Array.from({ length: 16 }, (_, i) => -86 + i * 10).map((x) => `${x} ${stringAt(x).toFixed(1)}`).join("L")}`);
        for (const end of [-86, 64]) oval(g, woodDark, end, stringAt(end), 1.7);
        const [x, y] = MOTH(t);
        const sits = 1 - smooth((t - 15) / 0.5) + smooth((t - 38.1) / 0.5);
        // Today's sheet swings when it has sat down on it, and when it goes.
        const swings = [15, 38.6].reduce((sum, when) => { const ago = t - when; return ago > 0 && ago < 8 ? sum + 0.09 * Math.sin(ago * 3.4) * Math.exp(-ago / 2.4) : sum; }, 0);
        EVENINGS.forEach(([sx, round, askew, size], i) => at(g, sx, stringAt(sx), askew + 0.016 * often(11, i * 1.4) + (i === 3 ? swings : 0), size, () => sheet(g, round)));
        const flutters = 0.5 + 0.5 * (sits * Math.max(0, often(21)) + (1 - sits) * often(420));
        at(g, x + 1.6 * often(64) * (1 - sits), y + 2 * often(97) * (1 - sits), 0.5 * sits + 0.3 * often(33) * (1 - sits), 1.05, () => moth(g, flutters));
      },
    },
  };
};
