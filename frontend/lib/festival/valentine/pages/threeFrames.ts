import type { MakeOwnPage } from "../../costume";
import { faces, type Mood } from "../../faces";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

/** Where the three hang, from the oldest to the newest, and how much askew. */
const FRAMES = [[-27, 0.03], [22, -0.02], [71, 0.03]] as const;
const [MIDDLE, CHEST] = [22, -17];
/** Seconds of every twenty at which there is some life in each of them. What he did in the first one, their daughter does in the last. */
const [YOUNG, WITH_BABY, GREY] = [13, 6.4, -1.4];
/** Second at which a car goes by outside, and how long its light takes along the wall. */
const [CAR, PASSES] = [26, 9];

type Hair = "young" | "short" | "grey";

/** Changelog: what is new, three times. It is the same two in all of them. */
export const threeFrames: MakeOwnPage = (look) => {
  const { light } = look;
  const kit = quietPark(look);
  const { ground, shed, glass, lamp, ink, pick, edge, wood, woodDark, dark } = kit;
  const { skinOf, hairOf, face } = faces(look, kit);
  const { pale, near, dusk, behind } = smallTown(look);
  const [his, other, small] = [skinOf("dark"), skinOf("light"), skinOf("tan")];
  const [black, brown, blond] = [hairOf([48, 42, 48]), hairOf([70, 48, 46]), hairOf([212, 162, 98])];
  const [grey, white] = [ink(0.72, 0.66, light ? [138, 134, 144] : [182, 178, 188]), pick("#e9e6e6", "#d6d1d2")];
  const brass = ink(0.88, 0.66, [198, 154, 84]);
  const mats = [pick("#dfe8e6", "#5d6c72"), pick("#f6e6d2", "#78685a"), pick("#eadfe8", "#6d6072")];
  // Each of them has kept his colour.
  const [teal, orange, sky] = [ink(0.96, 0.76, [0, 128, 138]), ink(0.96, 0.78, [240, 118, 44]), ink(0.92, 0.72, [112, 170, 220])];

  const shoulders = (g: Pen, colour: string) => fill(g, colour, "M-13 28C-14 14 -9 10.4 0 10.4C9 10.4 14 14 13 28Z");
  /** A hand that somebody holds up behind a head, with two fingers for ears: the middle of the fist is at x, y when it is all the way `up`. */
  const rabbitEars = (g: Pen, { skin, shade }: { skin: string; shade: string }, x: number, y: number, up: number, wags: number) => {
    if (up > 0) at(g, x, y + 9 * (1 - up), 0.1 * wags, 1, () => {
      line(g, skin, 2, "M-1 -1L-2.2 -6.4M1 -1L2.4 -6.2");
      oval(g, skin, 0, 0, 2.9, 2.7);
      line(g, shade, 0.6, "M-1.8 -.4Q0 .6 1.6 -.6");
    });
  };
  /** The one with the round black hair, which gets shorter, and then grey; he has a beard from the baby on. */
  const heDark = (g: Pen, hair: Hair, mood: Mood) => {
    const [colour, turn] = [hair === "grey" ? grey : black, mood.turn ?? 0];
    if (hair === "young") oval(g, colour, -turn * 1.6, -4.4, 13, 11.6);
    else oval(g, colour, -turn * 1.6, -2.6, 9.6, 8.8);
    const { x, wide, mouth } = face(g, his, colour, mood);
    at(g, -turn * 1.7, 0, 0, 1, () => fill(g, colour, hair === "young" ? "M-9.4 -.6C-11.4 -15 11.4 -15 9.4 -.6C7.4 -6 -7.4 -6 -9.4 -.6Z" : "M-9 -1.6C-10 -13 10 -13 9 -1.6C8 -6.4 4 -7 0 -7C-4 -7 -8 -6.4 -9 -1.6Z"));
    if (hair === "young") return;
    fill(g, colour, `M${x * 0.2 - 8.4} 1.6C${x * 0.2 - 8.4} 7.4 ${x * 0.6 - 4.4} 10.4 ${x * 0.6} 10.4C${x * 0.6 + 4.4} 10.4 ${x * 0.2 + 8.2} 7.4 ${x * 0.2 + 8.2} 1.6C7 4 ${x + 4} 3.4 ${x + 2.8} ${mouth - 1.4}Q${x} ${mouth - 2.4} ${x - 2.8} ${mouth - 1.4}C${x - 4} 3.4 -7 4 ${x * 0.2 - 8.4} 1.6Z`);
    line(g, pick("#fbe9e2", "#e4d2ca"), 1, `M${x - 2 * wide} ${mouth + 0.8}Q${x} ${mouth + 1 + 1.6 * (mood.smile ?? 1)} ${x + 2 * wide} ${mouth + 0.8}`);
  };
  /** And the fair one: a lot of hair once, then less and less of it, and glasses. The moustache stays. */
  const heFair = (g: Pen, hair: Hair, mood: Mood) => {
    const [colour, turn] = [hair === "grey" ? white : blond, mood.turn ?? 0];
    if (hair === "grey") oval(g, colour, -turn * 2.4, 0.8, 9.9, 6.8);
    else oval(g, colour, -turn * 1.8, -2.6, hair === "young" ? 10.6 : 9.4, hair === "young" ? 10 : 8.6);
    const { x, wide, mouth, sights, y } = face(g, other, hair === "grey" ? grey : colour, mood);
    line(g, hair === "grey" ? grey : colour, 1.9, `M${x - 3 * wide} ${mouth - 0.6}Q${x - 1.2} ${mouth - 2.2} ${x} ${mouth - 1.4}Q${x + 1.2} ${mouth - 2.2} ${x + 3 * wide} ${mouth - 0.6}`);
    at(g, -turn * 1.7, 0, 0, 1, () => {
      if (hair === "young") for (const [cx, cy, r] of [[-8.4, -4, 3.4], [-6, -9, 4.2], [-0.6, -10.8, 4.6], [5.4, -9.6, 4.2], [8.4, -4.6, 3.4]] as const) oval(g, colour, cx, cy, r);
      if (hair === "short") fill(g, colour, "M-9 -1C-10 -9 -5 -12.6 1 -12.2C7 -12 10 -8 9 -1L7.4 -5.4Q0 -8.4 -6 -5.6Z");
    });
    if (hair !== "young") for (const eye of sights) {
      g.strokeStyle = pick("#5a4a54", "#2c242c");
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(eye.x, y, 2.9 * eye.wide, 2.9, 0, 0, TAU);
      g.stroke();
    }
  };
  const baby = (g: Pen, grabs: number) => {
    fill(g, sky, "M-7 18C-8 8 -5 5 0 5C5 5 8 8 7 18Z");
    oval(g, small.skin, 0, 0, 6.2, 5.8);
    line(g, brown, 0.9, "M-1 -5.6Q-1 -8.4 1.4 -7.6M1 -5.6Q3 -7 3.4 -5.4");
    for (const x of [-3, 1.6]) oval(g, dark, x, 0, 0.9, 1.1);
    line(g, dark, 0.8, `M-2.2 2.6Q-.6 ${3.8 + grabs} 1 2.6`);
    // It has found out what a beard is for.
    line(g, sky, 3, `M-4.4 9.4Q-8 7 ${-8 - 1.4 * grabs} ${3.4 - 3 * grabs}`);
    oval(g, small.skin, -8.2 - 1.4 * grabs, 2.6 - 3.2 * grabs, 1.7);
  };
  /** The same child, twenty-five years later, with the same curl. */
  const daughter = (g: Pen, mood: Mood) => {
    const turn = mood.turn ?? 0;
    oval(g, brown, -turn * 1.6, 1, 10.4, 11.6);
    // She stands behind the two, and goes on down to the lower edge.
    fill(g, sky, "M-13 40V28C-14 14 -9 10.4 0 10.4C9 10.4 14 14 13 28V40Z");
    line(g, small.shade, 4.4, "M0 8V11");
    face(g, small, brown, mood);
    at(g, -turn * 1.7, 0, 0, 1, () => fill(g, brown, "M-9.2 2C-11 -9 -5 -12 0 -12C5 -12 11 -9 9.2 2C8.4 -3 5 -6 .6 -7.4C-2 -4.4 -7.4 -4 -9.2 2Z"));
    line(g, brown, 1, "M-.6 -11.6Q-.8 -15 1.8 -14.2M1.4 -11.6Q3.6 -13.4 4.2 -11.6");
  };
  /** One frame, 43 by 42, hung up by a thread. `inside` is who is in it. */
  const frame = (g: Pen, mat: string, moulding: string, inside: () => void) => {
    line(g, edge, 0.6, "M-13 7L0 0L13 7");
    oval(g, brass, 0, 0, 1);
    g.translate(0, 27.6);
    fill(g, moulding, "M-21.5 -21H21.5V21H-21.5Z");
    fill(g, mat, "M-18.5 -18H18.5V18H-18.5Z");
    g.save();
    g.clip(new Path2D("M-18.5 -18H18.5V18H-18.5Z"));
    inside();
    g.restore();
  };
  /** The low chest under them, with one long drawer, and on it a small lamp that shines up at all three: the one light. */
  const chest = (g: Pen) => {
    for (const x of [-56, 56]) line(g, woodDark, 2.6, `M${x} -4V1`);
    fill(g, wood, `M-62 ${CHEST}H62V-3.4H-62Z`);
    fill(g, woodDark, `M-64 ${CHEST - 1.6}H64V${CHEST + 0.8}H-64Z`);
    line(g, woodDark, 0.7, "M-56 -13.6H56V-5.6H-56Z");
    for (const x of [-26, 26]) oval(g, brass, x, -9.6, 1.2);
    fill(g, brass, `M-3.4 ${CHEST - 1.6}L-1.4 ${CHEST - 4}H1.4L3.4 ${CHEST - 1.6}ZM-5.4 ${CHEST - 7.4}H5.4L2 ${CHEST - 3.4}H-2Z`);
    fill(g, glass("#fbf0d4", "#ffe6b2"), `M-5.4 ${CHEST - 7.4}Q0 ${CHEST - 10} 5.4 ${CHEST - 7.4}Z`);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The edge of a window with its curtain; the rest of the wall is page.
          fill(g, near, "M136 -92C146 -70 146 -40 140 -10H156V-92ZM132 -94H230V-91.4H132Z");
          fill(g, pale, "M156 -91V-26H230V-91Z");
          dusk(g, "M156 -91V-26H230V-91Z", [-91, -26]);
          line(g, near, 2, "M156 -58H230M194 -91V-26");
          fill(g, near, "M150 -27H230V-23.6H150Z");
        });
        ground(g);
        shed(g, MIDDLE, CHEST - 9, 66, 0.34);
        at(g, MIDDLE, 0, 0, 1, () => chest(g));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        // Outside a car goes by, and the light of its lamps goes along the wall.
        const passes = (t - CAR) / PASSES;
        if (passes > 0 && passes < 1) haze(g, 120 - 300 * passes, -62, 17, 17, 0.2, `rgb(${light ? "255,206,120" : "255,214,150"})`, (light ? 0.22 : 0.1) * smooth(passes / 0.2) * (1 - smooth((passes - 0.75) / 0.25)));
        const [teases, grabs, again] = [momentOf(since, [YOUNG], 3.8, 0.4), momentOf(since, [WITH_BABY], 4, 0.4), momentOf(since, [GREY, GREY + 20], 5, 0.4)];
        const tug = grabs * (0.6 + 0.4 * Math.sin(since * TAU * 0.8));
        const breath = 0.45 * often(18);
        const inside = [
          () => {
            rabbitEars(g, other, -7.4, -10.4, teases, often(100));
            at(g, -7.8, 3 + breath, -0.06, 0.8, () => { shoulders(g, teal); heDark(g, "young", { turn: 0.12, smile: 1.6, lift: 0.5, open: blinks(t, 3) }); });
            at(g, 9.4, 2.6 - breath - 1.4 * teases, 0.08 + 0.04 * often(12), 0.8, () => { shoulders(g, orange); heFair(g, "young", { turn: -0.75 * teases, smile: 1.3 + 0.6 * teases, open: blinks(t, 12), lift: teases }); });
          },
          () => {
            at(g, -9.4, 0.6 + 0.6 * tug + breath, 0.1 * tug, 0.8, () => { shoulders(g, teal); heDark(g, "short", { turn: 0.55, down: 1, open: 1 - 0.5 * grabs, lift: grabs, smile: 1.2 }); });
            at(g, 9.6, -0.2 - breath, 0.05 + 0.05 * often(9), 0.8, () => { shoulders(g, orange); heFair(g, "short", { turn: -0.6, down: 1.2, smile: 1 + 0.6 * grabs, open: blinks(t, 14) }); });
            at(g, 1.4, 10.4, 0.12 * often(15), 0.74, () => baby(g, Math.max(tug, 0.1)));
          },
          () => {
            at(g, 1.2, -7.4 - 0.5 * breath, -0.05 + 0.03 * often(9), 0.68, () => daughter(g, { turn: 0.5 * again, smile: 1.4 + 0.5 * again, lift: again, open: blinks(t, 9) }));
            // Her arm goes over there from her shoulder.
            line(g, small.shade, 2.6, `M-9.6 ${1.6 - 3.4 * again}L-10.8 ${1.6 - 5.2 * again}`);
            line(g, sky, 3.6, `M-5.6 1.6L-9.4 ${2.4 - 4 * again}`);
            rabbitEars(g, small, -11, -4.6, again, often(100));
            at(g, -9.4, 5.6 - breath, -0.05, 0.78, () => { shoulders(g, teal); heDark(g, "grey", { turn: 0.12, open: blinks(t, 8), smile: 1.3 }); });
            at(g, 10.4, 5.4 + breath, 0.05 + 0.03 * often(12) + 0.05 * again, 0.78, () => { shoulders(g, orange); heFair(g, "grey", { turn: -0.1 - 0.65 * again, down: -0.8 * again, open: blinks(t, 15), smile: 1.2 + 0.6 * again }); });
          },
        ];
        /** When there is laughing in one of them, it swings on its nail for a while. */
        const swings = (begins: number) => { const ago = (since - begins + 20) % 20; return 0.034 * Math.sin(ago * TAU * 0.7) * Math.exp(-ago / 2.6); };
        const begun = [YOUNG, WITH_BABY, GREY + 20];
        FRAMES.forEach(([x, askew], i) => at(g, x, -76, askew + swings(begun[i]), 1, () => frame(g, mats[i], [woodDark, brass, wood][i], inside[i])));
        // The lamp stands before them, so its light lies on them.
        if (!light) haze(g, MIDDLE, CHEST - 18, 66, 26, 0, `rgb(${lamp})`, 0.12);
      },
    },
  };
};
