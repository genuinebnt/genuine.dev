import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import { mix, people, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { envelopes } from "./envelopes";
import { quietCourt } from "./quietCourt";

/** Where the two women stand, the child between them, and how far to each side of it the envelope gets. */
const [GIVES, CHILD, REFUSES, ASIDE] = [9, 39, 69, 14.5];
/** Half an arm of the two, who are 64 high. */
const HALF_ARM = 14.2;
/** Seconds of one round of to and fro, and where in it the page opens: on the way to the right. */
const [ROUND, OPENS] = [10, 1.9];
type Woman = { coat: string; coatDark: string; sleeve: string; sleeveDark: string; shirt: string; legs: string; hair: string; isQuilted?: boolean; hasBun?: boolean };

/** The middle of the balconies of the block, one over the other, and the floors of the two. */
const [BALCONY, UPPER, LOWER] = [-102, -55, -28];
/** The middle of the open door they have just come out of, and how high it is. */
const [DOOR, TALL] = [-47, -59];

/** Guestbook: "No, no, you really must not!" "But of course, for the little one!" It goes to and fro at least three times, and everybody knows how it ends. */
export const noNoReally: MakeOwnPage = (look) => {
  const kit = quietCourt(look);
  const { court, redPaper, pick, dark, dye, red, deep, gold, lamp, burns, shed } = kit;
  const { skins, head } = people(pick);
  const { pale, near, hint, window, behind } = farAway(look, { day: [112, 118, 128], night: [168, 174, 194] });
  const envelope = envelopes(kit);
  const [skin, neck, mouthInk, cheek] = [pick("#ecc09f", "#d9ad8f"), pick("#d9a583", "#b98f76"), pick("#b2544a", "#93453f"), pick("rgba(226,104,90,.36)", "rgba(214,96,86,.34)")];
  const left: Woman = { coat: pick("#3f8f8c", "#40807f"), coatDark: pick("#2f7371", "#336968"), sleeve: pick("#54a19d", "#4f9290"), sleeveDark: pick("#2f7371", "#336968"), shirt: pick("#fbeed8", "#d9cbb6"), legs: pick("#4a4656", "#4c4a60"), hair: pick("#2f2a34", "#463f4e") };
  const right: Woman = { coat: pick("#d39a3e", "#bd8c45"), coatDark: pick("#b17c2c", "#997038"), sleeve: pick("#55618c", "#5a668f"), sleeveDark: pick("#434d72", "#495475"), shirt: pick("#55618c", "#5a668f"), legs: pick("#5b6f96", "#576788"), hair: pick("#4a3630", "#5a4742"), isQuilted: true, hasBun: true };

  /** A sleeve from her shoulder to the wrist, its elbow down. */
  const sleeve = (g: Pen, ink: string, from: Place, hand: Place, wide = 6) => {
    const bend = elbow(from, hand, HALF_ARM, [-0.3, 1]);
    line(g, ink, wide, `M${from.join(" ")} L${bend.join(" ")} L${mix(hand, bend, 0.22).join(" ")}`);
  };
  /** A hand that `opens` from 0 to 1 and then is up, its palm to the front: no, no. Its thumb is on that `side`. */
  const palm = (g: Pen, [x, y]: Place, turn: number, opens: number, side: 1 | -1) => at(g, x, y, turn, 1, () => {
    const fingers = [[-1.9, 3.4], [-0.64, 4.4], [0.64, 4.2], [1.9, 3.2]].map(([aside, long]) => `M${aside} 0 V${-1 - long * opens}`).join(" ");
    for (const [ink, edge] of [[neck, 1.1 * opens], [skin, 0]] as const) {
      oval(g, ink, 0, 0, 2.8 + edge / 2);
      line(g, ink, 1.5 + edge, `${fingers} M${side} .8 L${side * (1.4 + 2.8 * opens)} ${0.4 - 1.8 * opens}`);
    }
  });

  /** A woman of about forty who looks to the right, 64 high. Her hands are on the envelope at `held`, or up before her when she `declines`, from 0 to 1. */
  const woman = (g: Pen, { coat, coatDark, sleeve: arm, sleeveDark, shirt, legs, hair, isQuilted, hasBun }: Woman, { held, declines, waves, lean, breath, open }: { held: Place; declines: number; waves: number; lean: number; breath: number; open: number }) => {
    fill(g, legs, "M-7.6 -22 H7.4 L6.8 -2 H1 L0 -14 L-1.2 -2 H-7 Z");
    fill(g, dark, "M-7.8 1 v-1.4 q.4 -2.4 3 -2.4 h2 q1.8 .2 2.2 3.8 Z M.4 1 v-1.4 q.4 -2.4 3 -2.4 h2 q3.4 .4 3.8 3.8 Z");
    // It is her hips that bend: her feet stay where they are.
    const turned = ([x, y]: Place, back = 1): Place => [x * Math.cos(lean) - back * (y + 20) * Math.sin(lean), -20 + back * x * Math.sin(lean) + (y + 20) * Math.cos(lean)];
    const on = turned(held, -1);
    const at2 = (up: Place, dx: number, dy: number): Place => [on[0] + dx + (up[0] - on[0] - dx) * declines, on[1] + dy + (up[1] - on[1] - dy) * declines];
    // Side by side, and the thumbs are towards each other.
    const [far, near] = [at2([19.4 + waves, -43.4], 0, -4.4), at2([8.6 - waves, -38], 0.6, 4.6)];
    const opens = smooth((declines - 0.3) / 0.5);
    at(g, 0, -20, lean, 1, () => at(g, 0, 20, 0, 1, () => {
      sleeve(g, sleeveDark, [4, -41], far);
      palm(g, far, 0.16 + 0.12 * waves, opens, -1);
      const torso = `M-9.6 -18 C${-11 - breath * 0.4} -29 -10.4 -42 -4 -45.6 Q0 -47.2 4 -45.6 C9.6 -42 ${11.4 + breath * 0.4} -29 10.2 -18 Q0 -15.4 -9.6 -18 Z`;
      fill(g, coat, torso);
      if (isQuilted) {
        g.save();
        g.clip(new Path2D(torso));
        line(g, coatDark, 0.9, "M-14 -39 Q0 -36.6 14 -39 M-14 -32.6 Q0 -30.2 14 -32.6 M-14 -26.2 Q0 -23.8 14 -26.2 M-14 -20 Q0 -17.6 14 -20");
        g.restore();
        line(g, coatDark, 1, "M5.2 -45 C7 -38 7.4 -28 7 -16.6");
        fill(g, coatDark, "M-4 -47 Q1 -49.4 5.6 -46 L5 -43 Q1 -45.6 -4 -43.6 Z");
      } else {
        fill(g, shirt, "M.6 -46.2 L5 -45 C8.6 -39 10 -29 9.4 -17.4 L6.4 -17 C6.8 -28 5 -38 .6 -46.2 Z");
        line(g, coatDark, 0.9, "M.6 -46 C5 -38 6.8 -28 6.4 -17 M-2 -24 h-5.4");
      }
      at(g, 1.6, -46, 0.05 * waves * declines - lean * 0.5, 1, () => {
        if (hasBun) oval(g, hair, -9.6, -12.6, 4.2, 4);
        else fill(g, hair, "M-9.4 -10 C-10.8 -5 -10 -1 -8.6 1.4 C-5 2.4 -2 1 -1 -1 L2 -14 Z");
        fill(g, neck, "M-3.4 -4 h6 v4.6 q-3 2 -6 0 Z");
        fill(g, skin, "M-8.2 -10 C-8.4 -18.6 8.4 -18.6 8.6 -10.2 C8.6 -4 4.8 -.6 .8 -.6 C-3.6 -.6 -8 -4 -8.2 -10 Z");
        fill(g, hair, hasBun ? "M-8.8 -8 C-11.4 -21.6 9.6 -22.4 9 -11.6 C6.6 -15.6 2 -16.4 -1.6 -15.4 C-4.6 -13.6 -6 -10.6 -8.8 -8 Z" : "M-9.4 -5 C-12 -21.6 10 -22.8 9.2 -10.6 C8 -12.6 6 -14.4 3.6 -14.8 C-1 -13.8 -4.4 -12 -5.4 -9 C-5.6 -6 -6.4 -3 -7.6 -1.4 Z");
        oval(g, cheek, -1.6, -5.4, 2, 1.4);
        oval(g, cheek, 7, -5.6, 1.5, 1.3);
        eyes(g, [[.2, -8.8], [6, -9]], 1.35, open, dark);
        if (hasBun) line(g, pick("#7a4a44", "#6d4a48"), 0.7, "M-2.4 -8.8 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M3.8 -9 a2.3 2.6 0 1 0 4.6 0 a2.3 2.6 0 1 0 -4.6 0 M-2.4 -9 L-6 -9.8");
        const lifts = 0.8 * declines;
        line(g, hair, 0.8, `M-1.4 ${-12.6 - lifts} q1.5 -1 3 -.3 M4.8 ${-12.9 - lifts} q1.4 -.7 2.6 .2`);
        if (declines > 0.5) fill(g, mouthInk, "M1 -4.8 Q3.4 -4.4 5.6 -5 Q5.2 -2.2 3.2 -2.2 Q1.4 -2.4 1 -4.8 Z");
        else line(g, mouthInk, 1, "M.8 -4.6 q2.4 2 4.8 -.3");
      });
      // Its edge is darker, so that one can follow it over her coat.
      sleeve(g, sleeveDark, [-1, -40.4], near, 7.4);
      sleeve(g, arm, [-1, -40.4], near);
      palm(g, near, 0.04 - 0.12 * waves, opens, 1);
    }));
  };
  /** The child from the front, 40 high, with its hands together. It `looks` after the envelope with its whole head, from -1 to 1, or at `us`. */
  const child = (g: Pen, looks: number, us: number, breath: number, open: number) => {
    fill(g, pick("#46598a", "#566798"), "M-6.4 -11 H6.4 V-2 H.8 L0 -6 L-.8 -2 H-6.4 Z");
    fill(g, dark, "M-7.2 1 v-1.6 q.4 -2.4 3.4 -2.4 q3 0 3.4 2.4 v1.6 Z M.4 1 v-1.6 q.4 -2.4 3.4 -2.4 q3 0 3.4 2.4 v1.6 Z");
    fill(g, dye(red), `M-8.8 -7 C${-10.6 - breath * 0.4} -15 -7.6 -22 0 -22.4 C7.6 -22 ${10.6 + breath * 0.4} -15 8.8 -7 Q0 -4.6 -8.8 -7 Z`);
    line(g, dye(deep, 0.9), 1, "M0 -22 V-5.8");
    line(g, dye(gold), 1.7, "M0 -16.4 h.1 M0 -11 h.1");
    for (const side of [-1, 1]) line(g, dye(deep, 0.92), 4.6, `M${side * 7.2} -17 Q${side * 9.6} -12 ${side * 3.6} -11.6`);
    oval(g, skin, 0, -12, 2.9, 2.5);
    at(g, 0, -21.4, 0.24 * looks * (1 - us), 1, () => head(g, { skin: skins.warm, hair: "crop", ink: pick("#4a3a3c", "#5a4a4e") }, { gaze: [looks * (1 - us), -1 + us], open, brows: 0.6 + us, says: 0.5 * (1 - us) * (1 - Math.abs(looks)) }));
  };

  /** The block of flats that the porch belongs to: washing on one balcony, and sausages drying on another. */
  const block = (g: Pen) => {
    fill(g, pale, "M-160 0 V-82 H-56 V0 Z M128 0 V-34 H214 V0 Z");
    fill(g, near, `M-164 -84 H-52 v3.4 H-164 Z M125 -36 H218 v3 H125 Z M-160 ${UPPER} H-56 v1.6 H-160 Z M-160 ${LOWER} H-56 v1.6 H-160 Z`);
    for (const y of [-75, -48.4, -21]) fill(g, near, `M-150 ${y} h14 v13.4 h-14 Z`);
    fill(g, near, "M140 -26 h11 v10 h-11 Z M165 -26 h11 v10 h-11 Z M190 -26 h11 v10 h-11 Z");
    if (burns) fill(g, window(lamp), "M-150 -48.4 h14 v13.4 h-14 Z M165 -26 h11 v10 h-11 Z");
    fill(g, near, "M-250 0 V-11 H-160 V0 Z");
    balcony(g, LOWER);
    line(g, near, 0.8, `M${BALCONY - 24} -49 h48`);
    at(g, BALCONY, -49, 0, 1, () => {
      fill(g, hint([84, 130, 170], 0.36), "M-20 0 h12 l2 3 l-3 1 v6 h-10 v-6 l-3 -1 Z");
      fill(g, hint([200, 150, 90], 0.4), "M-1 0 h7 v9 h-3 v-6 h-1 v6 h-3 Z M10 0 h9 v7 h-9 Z");
    });
  };
  const balcony = (g: Pen, y: number) => {
    fill(g, near, `M${BALCONY - 24} ${y} h48 v2.6 h-48 Z M${BALCONY - 24} ${y - 11} h48 v1.6 h-48 Z`);
    line(g, near, 1, Array.from({ length: 9 }, (_, i) => `M${BALCONY - 23 + i * 5.75} ${y} v-10`).join(" "));
  };
  /** Up there somebody has come home, and later goes to bed; by day a cloth is shaken out over the rail. The sausages hang beside the window. */
  const upperBalcony = (g: Pen, t: number) => {
    const isThere = smooth((t - 8) / 1.6) * (1 - smooth((t - 44) / 1.6));
    const pane = `M${BALCONY - 11} ${UPPER} v-22 h22 v22 Z`;
    fill(g, near, pane);
    if (burns) {
      g.globalAlpha = isThere;
      fill(g, window(lamp, 0.5), pane);
      g.globalAlpha = 1;
    }
    balcony(g, UPPER);
    line(g, near, 0.8, `M${BALCONY - 24} -74 h48`);
    line(g, hint(red, 0.5), 1.9, [-21, -17, -13, 15, 20].map((x, i) => `M${BALCONY + x} -73 v${7 + (i % 2)}`).join(" "));
    if (!burns && isThere) {
      const blows = 2.4 * Math.sin((t / 60) * TAU * 44);
      fill(g, hint([214, 150, 90], 0.5), `M${BALCONY - 8} ${UPPER - 11} h16 Q${BALCONY + 10} ${UPPER - 4} ${BALCONY + 8 + blows} ${UPPER - 11 + 21 * isThere} Q${BALCONY + blows * 0.4} ${UPPER - 11 + 18 * isThere} ${BALCONY - 8 + blows} ${UPPER - 11 + 21 * isThere} Q${BALCONY - 6} ${UPPER - 4} ${BALCONY - 8} ${UPPER - 11} Z`);
    }
  };
  /** The porch of the house they are just leaving, the door that nobody shuts for the cold, and the stairs inside. */
  const porch = (g: Pen) => {
    const [stone, stoneDark] = [pick("#d9cfc4", "#5d5a68"), pick("#bcb0a6", "#4a4856")];
    fill(g, stone, `M${DOOR - 21} 0 V${TALL - 8} H${DOOR + 21} V0 Z`);
    fill(g, stoneDark, `M${DOOR - 27} ${TALL - 8} h54 v-5 h-54 Z`);
    fill(g, burns ? pick("#ffcf74", "#ffd694") : "#efe6da", `M${DOOR - 13} -2 V${TALL} h26 V-2 Z`);
    // The stairs go up in there, and round the corner.
    const inside = burns ? pick("#f0b456", "#e5ae66") : "#ddd0c2";
    fill(g, inside, `M${DOOR + 13} -2 h-20 v-5 h5 v-5 h5 v-5 h5 v-5 h5 Z`);
    line(g, inside, 1.4, `M${DOOR - 7} -8 v-14 L${DOOR + 13} -42`);
    fill(g, stoneDark, `M${DOOR - 17} 1 v-3 h34 v3 Z`);
    // The door itself stands open to the left.
    fill(g, pick("#5a8f8a", "#4f7e7a"), `M${DOOR - 13} -2 V${TALL} l-10 3 V1 Z`);
    line(g, pick("#e9dcc6", "#b9ae9d"), 1.4, `M${DOOR - 21} -27 v4`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => block(g));
        court(g, { end: "open" });
        redPaper(g, 112, 34, 6);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => upperBalcony(g, t));
        const second = (t + OPENS) % ROUND;
        const half = ROUND / 2;
        // Each of them pushes it over with both hands, high over the child, and the other one has it before she knows.
        const over = second < half ? smooth((second - 0.7) / (half - 2)) : 1 - smooth((second - half - 0.7) / (half - 2));
        const [x, y] = [CHILD + (over * 2 - 1) * ASIDE, -45 - 8.6 * Math.sin(over * Math.PI)];
        const lets = (share: number) => smooth((share - 0.58) / 0.3);
        const waves = 1.3 * Math.sin(beat * 66);
        const breath = Math.sin(beat * 15);
        const lean = 0.06 + 0.12 * (over * 2 - 1);
        const us = momentOf(t % 20, [12.5], 2, 0.4);
        const hers = { breath, open: blinks(t, 6) };
        shed(g, DOOR + 2, TALL * 0.55, 44, 0.5);
        porch(g);
        at(g, GIVES, 0, 0, 1, () => woman(g, left, { ...hers, held: [x - 6 - GIVES, y], declines: lets(over), waves, lean }));
        at(g, REFUSES, 0, 0, 1, () => {
          g.scale(-1, 1);
          woman(g, right, { breath: -breath, open: blinks(t, 16), held: [REFUSES - x - 6, y], declines: lets(1 - over), waves, lean: 0.12 - lean });
        });
        at(g, x, y - 8.6, 0.2 * (over * 2 - 1), 1, () => envelope(g, 12, "peony"));
        at(g, CHILD, 0, 0, 1, () => child(g, over * 2 - 1, us, breath, blinks(t, 3.5)));
      },
    },
  };
};
