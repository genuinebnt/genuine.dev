import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietNight } from "./quietNight";

const [BED, TABLE] = [6, -58];
/** A lamp on the wall over the pillow, and the end of its cord. Both count from the bed, as the sleeper does. */
const [LAMP, CORD] = [{ x: -27, y: -56 }, { x: -20.4, y: -43 }];
/** Where the arm begins, and where its elbow and its hand are: under the blanket, and at the cord. */
const [SHOULDER, UNDER, OUT] = [[-5, -21], { elbow: [3, -15], hand: [-4, -17] }, { elbow: [-4.6, -35.4], hand: [CORD.x + 1, CORD.y + 1] }] as const;
/** Seconds of every thirty: a hand comes out for the cord of the lamp, the lamp is on, the hand comes once more, and it is off. */
const [REACHES, ON, AGAIN, OFF] = [11.5, 12.4, 18.7, 19.6];
/** So long the arm slides out of the blanket, and so long it stays outside. */
const [SLIDES, STAYS] = [0.42, 1.3];
/** Second at which a real one falls past the window. */
const REAL = 25;
/** What lies behind goes on to the right of the window. */
const UP_TO = [-330, 316] as const;
/** The small ones between the four large ones: where, and how large. */
const SMALL = [[-42, -80, 2.4], [8, -88, 2.1], [46, -58, 2.2], [76, -86, 2.5], [96, -62, 2]] as const;
/** A star with five soft points, 18 across. */
const STAR = Array.from({ length: 10 }, (_, i) => { const [a, r] = [(i / 10) * TAU - Math.PI / 2, i % 2 ? 4.3 : 9]; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`; }).join("L");

/** The panes of the window. */
const GLASS = "M128 -84.4H204V-26H128Z";

/** Topics: the stars that glow in the dark, stuck up over the bed. The lamp goes out, and they are all there. */
export const starsOverTheBed: MakeOwnPage = (look) => {
  const { light, ink, ground, shine, pick, pale, near, dusk, behind, fallingStar, wood, woodDark, dark, lamp } = quietNight(look);
  const { skinOf, hairOf, face } = faces(look, { ink, dark, lamp });
  const GREEN = [190, 242, 128];
  const [dull, dullEdge] = [ink(0.5, 0.26, light ? [206, 222, 176] : [170, 190, 150]), ink(0.6, 0.34, light ? [164, 186, 128] : [150, 172, 132])];
  const [bright, brightEdge] = [light ? "#c9ec5a" : "#d4ff9a", light ? "#8fc02c" : "#a8ec62"];
  const [blanket, blanketDark, blanketLight] = [ink(0.9, 0.62, [92, 104, 186]), ink(0.92, 0.5, [66, 74, 148]), ink(0.8, 0.56, [140, 152, 220])];
  const [linen, linenEdge] = [pick("#eef1f8", "#b9b8c8"), pick("#c3ccdf", "#8c8da2")];
  const own = skinOf("light");
  const hair = hairOf([112, 66, 48]);
  const [sleeve, sleeveDark] = [ink(0.9, 0.66, [240, 200, 128]), ink(0.9, 0.56, [206, 150, 84])];
  const brass = ink(0.88, 0.6, [198, 154, 84]);

  /** One of them on the wall, its edge a little stronger: `on` is how much it glows. */
  const glows = (g: Pen, on: number, draw: (inside: string, edge: string) => void) => {
    draw(dull, dullEdge);
    g.globalAlpha = on;
    draw(bright, brightEdge);
    g.globalAlpha = 1;
  };
  const shape = (g: Pen, path: string) => (inside: string, edge: string) => {
    fill(g, inside, path);
    line(g, edge, 1.5, path);
  };
  const star = (g: Pen, x: number, y: number, turn: number, size: number, on: number) => at(g, x, y, turn, size, () => glows(g, on, shape(g, `M${STAR}Z`)));
  const moon = (g: Pen, on: number) => glows(g, on, shape(g, "M3 -10A10 10 0 1 0 9.6 4A8 8 0 0 1 3 -10Z"));
  const planet = (g: Pen, on: number) => glows(g, on, (inside, edge) => {
    line(g, edge, 2.6, "M-7.4 -3.4C-15 1 -17 5.6 -12 6.4C-5 7.4 12 -1 14.6 -5.6C16.6 -9 11 -8.6 6 -6.6");
    oval(g, edge, 0, 0, 8.4);
    oval(g, inside, 0, 0, 7.2);
    line(g, edge, 1.2, "M-6 -3Q0 -5 5 -4.6M-5.4 4.2Q1 3 6.4 -.4");
    line(g, inside, 1.2, "M-7.4 -3.4C-15 1 -17 5.6 -12 6.4C-5 7.4 12 -1 14.6 -5.6C16.6 -9 11 -8.6 6 -6.6");
    line(g, inside, 1.6, "M-7 6Q2 4.6 8 0");
  });
  const rocket = (g: Pen, on: number) => glows(g, on, (inside, edge) => {
    shape(g, "M0 -14C5 -9 6 -2 4.4 6H-4.4C-6 -2 -5 -9 0 -14ZM-4.8 0L-9 8.6L-4 6.4ZM4.8 0L9 8.6L4 6.4ZM-2 8.4L0 14L2 8.4Z")(inside, edge);
    oval(g, edge, 0, -3.6, 2.3);
  });
  /** The bed from its side, its head at the left. Somebody lies in it with one cheek on the pillow and the face towards us; `out` is how far an arm is out of the blanket. */
  const bed = (g: Pen, breath: number, open: number, out: number, pulls: number) => {
    for (const x of [-36, 48]) line(g, woodDark, 3.4, `M${x} -4V1`);
    fill(g, wood, "M-40 -36Q-40 -39 -37 -39H-35Q-33 -39 -33 -36V-3H-40ZM46 -20Q46 -23 49 -23H50Q53 -23 53 -20V-3H46Z");
    fill(g, wood, "M-36 -12H49V-4.6H-36Z");
    line(g, woodDark, 0.8, "M-32 -8.4H45");
    fill(g, linen, "M-33 -16H46V-11H-33Z");
    fill(g, linen, "M-32.6 -15C-34 -24 -31 -26.6 -22 -24.4C-12 -22 -6 -24.6 -4 -21L-2 -14H-32Z");
    line(g, linenEdge, 0.8, "M-32.6 -16C-34 -24 -31 -26.6 -22 -24.4");
    // The hair lies where it has fallen.
    fill(g, hair, "M-24 -34C-31 -31 -31 -23 -29.6 -18.4Q-28 -14.6 -23 -15.6Q-24.4 -17.4 -24 -19.4Q-20 -15.4 -14.4 -16.4Q-17 -18.6 -17 -21Z");
    at(g, -17.6, -27, -1.36, 0.94, () => {
      oval(g, hair, 0, -2.4, 9.8, 8.8);
      face(g, own, hair, { turn: -0.24, open, lift: open, smile: 1.2, r: 1.5 });
      fill(g, hair, "M-9.4 -1.6C-10.4 -13 10.6 -12.4 9 .6C8.4 -3 6 -5.4 2 -5.8Q-3 -5.6 -6.4 -4.6Q-8.4 -3.6 -9.4 -1.6Z");
      line(g, hair, 1.2, "M-1 -11Q1.6 -14.6 4.6 -13.4");
    });
    const [elbow, hand] = [mix([...UNDER.elbow], [...OUT.elbow], out), mix([...UNDER.hand], [OUT.hand[0], OUT.hand[1] + pulls], out)];
    if (out > 0) {
      const wrist = mix(elbow, hand, 0.8);
      const arm = `M${SHOULDER.join(" ")}L${elbow.join(" ")}L${wrist.join(" ")}`;
      line(g, sleeveDark, 6, arm);
      line(g, sleeve, 5, arm);
      line(g, own.skin, 3, `M${wrist.join(" ")}L${hand.join(" ")}`);
      oval(g, own.skin, hand[0], hand[1], 2.6, 2.3);
      line(g, own.skin, 1.5, `M${hand[0] - 0.6} ${hand[1] - 1}l-1.6 -1.2M${hand[0] - 0.8} ${hand[1] + 0.8}l-1.8 -.2`);
    }
    const top = -29 - 2.6 * breath;
    fill(g, blanket, `M-9 -11C-12.6 -17 -10 -25 -2 ${top + 2}C5 ${top - 1.6} 12 ${top + 3} 18 -23.4C24 -19 31 -20.6 36 -22.2C42 -23.6 46.6 -19.6 46.6 -14V-8.6Q30 -6.6 14 -8.4Q2 -10 -9 -8.4Z`);
    line(g, blanketDark, 0.9, `M0 -10.4Q-2 -19 3 ${top + 5}M18 -22.4Q15 -16.6 19 -10M36 -21.2Q33 -15.6 36.6 -9.4`);
    fill(g, blanketLight, `M-9.4 -8.4C-13 -17 -10.4 -25 -2 ${top + 2}Q1 ${top + 0.6} 3 ${top + 0.6}C-4.6 -24 -7 -17 -4 -9Z`);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, GLASS);
          dusk(g, GLASS, [-84, -26]);
          fill(g, near, "M124 -88H208V-84.4H124ZM124 -26H208V-22H124ZM124 -88H128V-22H124ZM204 -88H208V-22H204ZM164.6 -86H167.4V-24H164.6Z");
          fill(g, near, "M128 -26V-40H138V-47L147 -54L156 -47V-37H170L178 -44H190V-38H204V-26Z");
          line(g, near, 1.1, "M184 -44V-62M178 -60H190M180 -56H188");
        }, UP_TO);
        ground(g, light ? [196, 178, 164] : [104, 88, 88]);
        at(g, TABLE, 0, 0, 1, () => {
          line(g, woodDark, 2.4, "M-9 -18L-10.6 1M9 -18L10.6 1");
          // A glass of water for the night.
          fill(g, pick("#dbe7f4", "#525f7c"), "M6 -21.6L5.4 -29H11.4L10.8 -21.6Z");
          fill(g, wood, "M-12 -21.6H12V-18H-12Z");
          fill(g, ink(0.86, 0.6, [214, 104, 88]), "M-10.6 -24.6H4V-21.6H-10.6Z");
          fill(g, ink(0.86, 0.6, [230, 190, 104]), "M-9 -27H3V-24.6H-9Z");
        });
      },
      moves: (g, t) => {
        const since = t % 30;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        g.save();
        g.clip(new Path2D("M128 -84H164.6V-56H128ZM167.4 -84H204V-56H167.4Z"));
        fallingStar(g, (since - REAL) / 1.3, 206, -82, 62, 0.3);
        g.restore();
        const burns = smooth((since - ON) / 0.6) * (1 - smooth((since - OFF) / 0.6));
        // They are brightest when the lamp has just gone out, and get a little weaker all the time.
        const dark = (since - OFF + 30) % 30;
        const on = (1 - burns) * smooth(dark / 0.9) * (1 - 0.32 * smooth(dark / 24));
        const twinkle = (late: number) => on * (0.94 + 0.06 * often(14, late));
        if (!light && on > 0) for (const [x, y, R] of [[18, -68, 17], [46, -79, 16], [71, -58, 24], [-10, -75, 18]] as const) glow(g, x, y, R, GREEN, 0.26 * on);
        star(g, 18, -68, 0.12, 1, twinkle(0));
        at(g, -10, -75, -0.2, 0.9, () => moon(g, twinkle(1)));
        at(g, 46, -80, 0, 1, () => planet(g, twinkle(2)));
        at(g, 72, -58, 0.62, 0.94, () => rocket(g, twinkle(3)));
        for (const [x, y, size] of SMALL) star(g, x, y, x * 0.2, size / 9 + 0.06, twinkle(x));
        shine(g, BED + LAMP.x, LAMP.y + 9, 48, burns);
        // The lamp and its cord.
        const pulls = 2.2 * momentOf(since, [ON - 0.24, OFF - 0.24], 0.24, 0.24);
        at(g, BED + LAMP.x, LAMP.y, 0, 1, () => {
          oval(g, brass, -11, 5, 1.8, 3.4);
          line(g, brass, 1.6, "M-11 5C-8 5 -8 -11 -3 -11.4Q0 -11.4 0 -7");
          const shade = "M-8 4.6L-4.4 -7H4.4L8 4.6Z";
          fill(g, ink(0.6, 0.4, [232, 206, 176]), shade);
          g.globalAlpha = burns;
          fill(g, light ? "#ffcf74" : "#ffe2a4", shade);
          g.globalAlpha = 1;
          const [cx, cy] = [CORD.x - LAMP.x, CORD.y - LAMP.y + pulls];
          line(g, brass, 0.7, `M${cx} 4.6V${cy}`);
          oval(g, brass, cx, cy, 1.2, 1.5);
        });
        const out = momentOf(since, [REACHES, AGAIN], SLIDES + STAYS, SLIDES);
        // They are still there: one more look when it is dark again, and then the eyes fall shut.
        const looks = momentOf(since, [OFF + 0.9], 3.4, 0.3) * blinks(t, 2.4);
        at(g, BED, 0, 0, 1, () => bed(g, 0.5 + 0.5 * often(16), looks, out, pulls));
      },
    },
  };
};
