import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietEve } from "./quietEve";

const [BONES, DOG, LIGHT] = [30, 99, -30];
const SEAT = -23;
/** Seconds of every twenty at which the dog looks up into the sky, and at which it looks round after all. */
const [INNOCENT, GLANCES] = [[2.2, 13], 8.6] as const;

/** Graph: the skeleton for the front garden is one arm short. The dog knows nothing about it. */
export const whoHasTheArm: MakeOwnPage = (look) => {
  const { light } = look;
  const { eve, leaf, pick, ink, glass, burns, shine, dark } = quietEve(look);
  const { pale, near, hint, behind } = farAway(look, { day: [106, 100, 124], night: [152, 148, 182] });
  const [bone, boneDark, hollow] = [pick("#f6efe2", "#dcd3c6"), pick("#cdbfae", "#9c9190"), pick("#4a4252", "#1b1722")];
  const [scarf, scarfDark] = [ink(0.94, 0.8, [226, 122, 58]), ink(0.94, 0.68, [186, 88, 40])];
  const [felt, band] = [pick("#5d4f7c", "#5b5080"), ink(0.9, 0.76, [112, 158, 96])];
  const [fur, furDark, furLight] = [ink(0.92, 0.74, [150, 100, 72]), ink(0.94, 0.62, [112, 72, 54]), ink(0.86, 0.76, [206, 164, 130])];
  const [wood, woodDark] = [ink(0.8, 0.6, [158, 116, 88]), ink(0.86, 0.5, [122, 86, 66])];

  /** The front garden: a fence that wants painting, a gate, and a tree with its last leaves. */
  const garden = (g: Pen) => {
    let pickets = "";
    for (let i = 0; i < 30; i++) {
      const [x, high] = [-326 + i * 12.4, 24 + (i % 3) * 1.6 - (i === 9 ? 7 : 0)];
      if (x > -132 && x < -100) continue;
      pickets += `M${x} 1L${x + (i === 14 ? 3 : 0)} ${-high}L${x + 3 + (i === 14 ? 3 : 0)} ${-high - 4}L${x + 6 + (i === 14 ? 3 : 0)} ${-high}L${x + 6} 1Z`;
    }
    line(g, pale, 2.6, "M-326 -19H-134M-326 -8H-134M-98 -19H46M-98 -8H46");
    fill(g, pale, pickets);
    // Two posts, and the gate between them stands open.
    fill(g, near, "M-138 1V-34L-134 -38L-130 -34V1ZM-104 1V-34L-100 -38L-96 -34V1Z");
    line(g, near, 1.8, "M-130 -26L-117 -23M-130 -8L-117 -4M-128 -27V-7M-123 -26V-5.4M-118 -25V-3");
    line(g, near, 7, "M-206 1Q-203 -26 -208 -46");
    line(g, near, 3.6, "M-207 -40Q-216 -56 -232 -64M-207 -44Q-202 -60 -190 -72");
    line(g, near, 1.8, "M-222 -59Q-226 -70 -224 -78M-198 -63Q-186 -66 -176 -62M-194 -69Q-196 -78 -192 -86M-232 -64Q-240 -64 -246 -60");
  };
  /** The leaves that are still on it. */
  const last = (g: Pen, t: number) => {
    const q = seeded(5);
    for (const [x, y] of [[-224, -78], [-176, -62], [-192, -86], [-246, -60], [-232, -64], [-188, -72]]) {
      const late = q() * 6;
      at(g, x, y, 0.9 + 0.5 * Math.sin((t / 60) * TAU * 21 + late), 1, () => fill(g, hint([214, 126, 66], light ? 0.42 : 0.4), "M0 0Q3.4 -3.4 8 0Q3.4 3.4 0 0Z"));
    }
  };

  const bench = (g: Pen) => {
    line(g, woodDark, 3, "M-20 -50V0M88 -50V0");
    for (const y of [-49, -40]) fill(g, wood, `M-26 ${y}H94V${y + 5}H-26Z`);
    fill(g, wood, `M-27 ${SEAT}H95V${SEAT + 4.4}H-27Z`);
    line(g, woodDark, 0.7, "M-18 -46.4H12M40 -47H78M-10 -37.4H22M52 -37H88M-14 -21H30M50 -20.6H86");
  };
  /** A bag of paper with a candle in it: the light to find the door by. */
  const paperBag = (g: Pen, flickers: number) => at(g, LIGHT, 0, 0, 1, () => {
    fill(g, glass("#f1dcc0", "#f3b75e"), "M-9 1L-10 -22L-7 -24L-4 -21.6L0 -24L4 -21.6L7 -24L10 -22L9 1Z");
    if (burns) oval(g, "#ffe3a2", 0, -7, 6, 7.4);
    line(g, ink(0.7, 0.7, [206, 160, 112]), 0.6, "M-9 1L-10 -22L-7 -24L-4 -21.6L0 -24L4 -21.6L7 -24L10 -22L9 1");
    // Somebody has cut a bat out of it.
    at(g, 0, -13, 0, 1, () => fill(g, burns ? "#fffbe2" : pick("#fffdf6", "#fffbe2"), "M0 3C-1.4 0 -4 .4 -7 -2C-4.6 -2.4 -3.6 -3 -3 -4.6Q-2 -3 -1.4 -3.4L-1 -5L0 -4L1 -5L1.4 -3.4Q2 -3 3 -4.6C3.6 -3 4.6 -2.4 7 -2C4 .4 1.4 0 0 3Z"));
    if (burns) at(g, 0, -1.6, 0.1 * flickers, 1, () => fill(g, "#ee8a30", "M0 0C-1.6 -.6 -1.6 -2.6 0 -5C1.6 -2.6 1.6 -.6 0 0Z"));
  });

  /** Bones, with a thin line round them, or nobody would see them on a white page. */
  const bones = (draw: (colour: string, more: number) => void) => {
    draw(boneDark, 1.3);
    draw(bone, 0);
  };
  /** An arm of bones that hangs from 0, 0: `elbow` bends it, and the hand has all its fingers. */
  const armBones = (g: Pen, elbow: number, waves = 0) => bones((colour, more) => {
    line(g, colour, 2.6 + more, "M0 0V12");
    for (const y of [0, 12]) for (const x of [-1.2, 1.2]) oval(g, colour, x, y, 1.7 + more / 2);
    at(g, 0, 14, elbow, 1, () => {
      line(g, colour, 1.5 + more, "M-1.2 0V11M1.4 0V11");
      oval(g, colour, 0, 0, 2.2 + more / 2, 1.6 + more / 2);
      at(g, 0, 12.4, waves, 1, () => {
        oval(g, colour, 0, 0, 2.6 + more / 2, 2 + more / 2);
        line(g, colour, 1.4 + more, "M-2 1L-3.4 7M-.6 1.6L-1 8.4M.8 1.6L1.4 8.2M2 .8L3.8 6.6M-2.4 -.4L-5.4 2.6");
      });
    });
  });
  /** It sits on the bench as somebody has put it there: friendly, with a hat, and with one arm over the back. `turn` goes from the front, 0, to the dog, 1. */
  const skeleton = (g: Pen, turn: number, tilt: number, sways: number) => at(g, BONES, SEAT, 0, 1, () => {
    bones((colour, more) => {
      // Legs, bent at the edge of the seat.
      line(g, colour, 2.6 + more, "M-5 -3L-9 1V14M5 -3L8 1V14");
      for (const x of [-9, 8]) {
        oval(g, colour, x, 1, 2.4 + more / 2);
        oval(g, colour, x, 14, 2 + more / 2);
        line(g, colour, 2.8 + more, `M${x} 20.6H${x + 6}M${x} 15V20`);
      }
      const hip = "M-8.4 -7Q-9.4 -1 -3.4 -.6Q0 -2.4 3.4 -.6Q9.4 -1 8.4 -7Q3 -5 0 -6.4Q-3 -5 -8.4 -7Z";
      fill(g, colour, hip);
      if (more) line(g, colour, more, hip);
      line(g, colour, 2.6 + more, "M0 -5V-29");
      for (const [y, half] of [[-24, 8.4], [-19.4, 8.8], [-14.8, 7.4]] as const) line(g, colour, 2 + more, `M${-half} ${y + 1.6}Q${-half * 0.7} ${y - 2} 0 ${y}Q${half * 0.7} ${y - 2} ${half} ${y + 1.6}`);
      line(g, colour, 2.4 + more, "M-10 -27.4Q0 -30 10 -27.4");
    });
    // This arm lies over the back of the bench.
    at(g, -10.4, -27, 1.05, 1, () => armBones(g, -0.9));
    // And here there should be another one: only the round end of the shoulder.
    oval(g, bone, 10.6, -27, 2.4);
    oval(g, boneDark, 11.2, -26.8, 1.2);
    // A scarf against the cold.
    line(g, scarf, 5, "M-5.6 -29.4Q0 -26 5.6 -29.4");
    line(g, scarfDark, 4.4, `M-3.4 -27.4Q-5.6 -20 ${-4.6 + sways} -13`);
    at(g, 0, -33, tilt, 1, () => {
      const x = 4 * turn;
      const skull = "M-9.6 -9C-10.6 -20 10.6 -20 9.6 -9C9.4 -5.6 7.4 -4.6 6.4 -3.8L5.6 1Q0 3 -5.6 1L-6.4 -3.8C-7.4 -4.6 -9.4 -5.6 -9.6 -9Z";
      line(g, boneDark, 1.3, skull);
      fill(g, bone, skull);
      for (const side of [-1, 1]) {
        const wide = 1 - 0.3 * Math.max(0, side * turn);
        oval(g, hollow, side * 4 * (1 - 0.12 * turn) + x, -9, 2.9 * wide, 3.2);
        oval(g, bone, side * 4 * (1 - 0.12 * turn) + x + 0.9 * turn + 0.7, -10, 0.9);
      }
      fill(g, hollow, `M${x * 1.2 - 1.2} -4.4L${x * 1.2} -6.6L${x * 1.2 + 1.2} -4.4Z`);
      line(g, hollow, 0.9, `M${-4 + x * 0.7} -1.8Q${x * 0.8} .4 ${4 + x * 0.6} -1.8M${-1.4 + x * 0.8} -1.8V.2M${1.4 + x * 0.8} -1.8V.2`);
      at(g, -0.6, -15, -0.12, 1, () => {
        fill(g, felt, "M-8 0V-10Q0 -12.4 8 -10V0Z");
        fill(g, band, "M-8 0V-3.6Q0 -2 8 -3.6V0Z");
        fill(g, felt, "M-14 .4Q0 -2.8 14 .4Q0 4 -14 .4Z");
      });
    });
  });

  /** It sits beside the bench, lean and long, and looks towards us. `up` is how far it studies the sky, `glances` how far its eyes go to the bench. */
  const dog = (g: Pen, up: number, glances: number, wags: number, open: number, brow: number) => at(g, DOG, 0, 0, 1, () => {
    line(g, fur, 3.6, `M14 -4Q${25 + 2 * wags} -5 ${28 + 5 * wags} ${-16 - 2 * Math.abs(wags)}`);
    fill(g, fur, "M-9 1C-10 -14 -8 -26 -4 -33H7C13 -26 17 -10 16 1Z");
    oval(g, fur, 12, -7, 8, 8.4);
    line(g, furDark, 0.9, "M5 -10Q4 -3 9 -.6");
    fill(g, furLight, "M-5 -30C-8 -20 -7 -12 -3.4 -8C0 -12 1 -22 1 -30Z");
    for (const x of [-6, 2.4]) {
      line(g, fur, 5, `M${x} -20V-2`);
      oval(g, furLight, x - 1, -1, 4, 2.2);
    }
    line(g, band, 3.2, "M-6 -31.6Q1 -28 8 -31.6");
    at(g, 0, -38, 0.06 * wags - 0.05 * up, 1, () => {
      // The long ears hang down at the sides, and it holds what it has across its mouth.
      fill(g, fur, "M-10 -6C-10 -16 11 -16 11 -6C11 2 7 6 .4 6S-10 2 -10 -6Z");
      const [x, y] = [-1.6 * glances, -3 * up];
      oval(g, furLight, x * 1.2, 1 + y, 7.2, 5.6);
      fill(g, dark, `M${x * 1.4 - 3.2} ${-2.6 + y}Q${x * 1.4} ${-4.6 + y} ${x * 1.4 + 3.2} ${-2.6 + y}Q${x * 1.4 + 1.4} ${0.4 + y} ${x * 1.4} .4Q${x * 1.4 - 1.4} ${0.4 + y} ${x * 1.4 - 3.2} ${-2.6 + y}Z`);
      for (const side of [-1, 1]) {
        const [ex, ey] = [side * 5 + x * 0.6, -6.6 + 0.6 * y];
        oval(g, "#fbf5ea", ex, ey, 2.4, 2.6 * open);
        if (open > 0.3) oval(g, dark, ex - 1.3 * glances + 0.6 * up, ey - 1.1 * up, 1.3, 1.4);
        line(g, furDark, 1.1, `M${ex - 2.4} ${ey - 3.4 - brow}q2.4 -1.6 4.8 ${side * -0.4}`);
      }
      for (const side of [-1, 1]) at(g, side * 9 + 0.6, -9, side * -(0.1 + 0.05 * wags), 1, () => fill(g, furDark, `M0 -1C${side * 7} -2 ${side * 8} 8 ${side * 5.4} 17Q${side * 2} 20 ${side * -0.4} 14Q${side * -1.4} 6 0 -1Z`));
      at(g, x, 4.6 + 0.8 * y, 0.05 + 0.14 * wags, 1, () => {
        // An arm, held in its middle. The hand hangs down and waves whenever the tail wags.
        at(g, -13, 0.6, -Math.PI / 2 + 0.06, 1, () => armBones(g, 0.36, 0.5 * wags));
        line(g, furLight, 4.4, "M-4.6 -1.6Q0 1.4 4.6 -1.6");
        line(g, furDark, 0.8, "M-5 -.4Q0 2.6 5 -.4");
      });
    });
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => garden(g));
        eve(g, [], [], [-150, 210, 22]);
        shine(g, LIGHT, -10, 52, 1.2);
        at(g, 34, 0, 0, 1, () => at(g, -14, 0, 0, 0.92, () => bench(g)));
        leaf(g, 66, SEAT + 0.4, 2);
      },
      moves: (g, seconds) => {
        behind(g, () => last(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        paperBag(g, often(29));
        const up = momentOf(t, INNOCENT, 4.6, 0.4);
        const glances = momentOf(t, [GLANCES], 2.2, 0.2) + momentOf(t, [-1, 19], 2.4, 0.25);
        // It turns its head only while nobody looks. Caught, it looks to the front again.
        const turn = Math.max(smooth((t - INNOCENT[0] - 0.8) / 1.6) * (1 - smooth((t - GLANCES - 0.15) / 0.16)), smooth((t - INNOCENT[1] - 0.8) / 1.6) * (1 - smooth((t - 19) / 0.16)));
        skeleton(g, turn, 0.1 * turn + 0.015 * often(11), 0.8 * often(19));
        dog(g, up, glances, momentOf(t, [0.2, 9.4], 2, 0.3) * often(150) + 0.12 * often(23), blinks(t, 11.6), 0.4 * up + 0.8 * glances);
      },
    },
  };
};
