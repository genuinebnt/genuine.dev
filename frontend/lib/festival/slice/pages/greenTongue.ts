import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { bodies, type Build } from "./bodies";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** The three before the stand: where they are, what they have had, and when each of them shows it alone. */
type Child = Build & { x: number; syrup: string; alone: number; blinksAt: number };
/** The upper edge of the counter, and where the wheel of the machine is. */
const [COUNTER, WHEEL] = [-37, [190, -65] as const];

/** Topics: shaved ice at the stand, three kinds. A red tongue, a blue one, a yellow one, and the old woman who sells it shows hers: green. */
export const greenTongue: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, inside, arm, ground, shine, glass, white, paper, skins, pick, pale, near, hint, behind } = kit;
  const { front } = neighbours(kit);
  const { stands, hand } = bodies(kit);
  const syrups = { red: pick("#ee4f58", "#f0626a"), blue: pick("#3f9be0", "#5fb1ee"), yellow: pick("#f6c02f", "#f8cd55"), green: pick("#52b45a", "#6cc873") };
  const black = pick("#3b3846", "#5a5670");
  const children: readonly Child[] = [
    { x: 17, who: { skin: skins.fair, hair: "bunches", ink: pick("#6b4a3a", "#7f665e") }, shirt: white, low: wash([92, 128, 176]), shoe: wash(ink.wood), isSkirt: true, legs: 18, trunk: 17, arm: 8, head: 1.16, wide: 7.6, syrup: syrups.red, alone: 5.4, blinksAt: 7.8 },
    { x: 55, who: { skin: skins.tan, hair: "crop", ink: black }, shirt: wash([238, 226, 200], 1, 0.7), low: wash([98, 112, 134]), shoe: white, legs: 20, trunk: 18, arm: 8.4, head: 1.16, wide: 8.2, syrup: syrups.blue, alone: 7.2, blinksAt: 12.4 },
    { x: 90, who: { skin: skins.warm, hair: "bowl", ink: black }, shirt: wash([214, 218, 226], 1, 0.7), low: wash([150, 128, 104]), shoe: wash(ink.teal), legs: 13, trunk: 14, arm: 7.2, head: 1.12, wide: 7.2, syrup: syrups.yellow, alone: 9, blinksAt: 3.8 },
  ];

  /** A glass on a foot, full of ice. `full` is how high it is heaped, `syrup` what is over it. */
  const ice = (g: Pen, x: number, y: number, size: number, full: number, syrup: string, much = 1) => at(g, x, y, 0, size, () => {
    if (full > 0.05) {
      const heap = `M-6.4 -9Q-7 ${-10 - 6 * full} -2.6 ${-11 - 7 * full}Q0 ${-13 - 8 * full} 2.6 ${-11 - 7 * full}Q7 ${-10 - 6 * full} 6.4 -9Z`;
      inked(g, pick("#f4fbff", "#dfe6f4"), heap, 0.7);
      if (much > 0.02) inside(g, heap, () => { g.globalAlpha = much; fill(g, syrup, `M-5 ${-13 - 5 * full}Q-3 ${-9 - 3 * full} -1 -${11 + 2 * full}Q1 ${-7 - 3 * full} 2.4 ${-11 - 3 * full}Q5 ${-9 - 3 * full} 6 ${-13 - 4 * full}L0 -26Z`); g.globalAlpha = 1; });
      line(g, rim, 0.7, heap);
    }
    inked(g, light ? "rgba(214,238,246,.86)" : "rgba(150,178,220,.5)", "M-6.8 -9.4H6.8Q6.4 -4 1.4 -2.8V-1.2H4V.4H-4V-1.2H-1.4V-2.8Q-6.4 -4 -6.8 -9.4Z", 0.8);
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The beach, the sea, and a few parasols.
          fill(g, pale, "M-330 -26H230V-8H-330Z");
          fill(g, near, "M-330 -8Q-200 -13 -90 -8T230 -10V0H-330Z");
          for (const [x, size, colour] of [[-206, 1, ink.red], [-160, 0.86, ink.yellow], [-58, 0.92, ink.sky]] as const) at(g, x, -4, 0.06, size, () => {
            line(g, near, 1.4, "M0 0V-34");
            fill(g, hint(colour, light ? 0.3 : 0.26), "M-19 -28Q-15 -41 0 -42Q15 -41 19 -28q-3.8 -3 -7.6 0q-3.8 -3 -7.6 0q-3.8 -3 -7.6 0q-3.8 -3 -7.6 0q-3.8 -3 -7.6 0Z");
          });
        });
        ground(g, "sand", 3);
        // The stand: two posts, a striped roof, a counter, and the bottles.
        shine(g, 160, -76, 66, -4, [-72, 3.4]);
        for (const x of [116, 214]) inked(g, wash(ink.wood, 0.8, 0.66), `M${x} 0V-84H${x + 4}V0Z`, 0.8);
        inked(g, wash(ink.wood, 0.5, 0.5), `M113 ${COUNTER}H224V0H113Z`, 0.9);
        line(g, soft, 0.6, "M113 -25H224M113 -13H224");
        // A cloth with waves, as every stand has one that sells ice.
        inked(g, white, "M126 -30H164V-3H126Z", 0.8);
        inside(g, "M126 -30H164V-3H126Z", () => {
          for (const [y, much] of [[-11, 0.5], [-7, 0.8]] as const) fill(g, wash(ink.sky, much, much * 0.8), `M120 0V${y}q4 -5 8 0t8 0t8 0t8 0t8 0t8 0V0Z`);
          ice(g, 145, -12, 0.74, 0.8, syrups.red);
        });
        line(g, rim, 0.8, "M126 -30H164V-3H126Z");
        inked(g, wash(ink.wood, 0.86, 0.7), `M109 ${COUNTER - 4}H228V${COUNTER}H109Z`, 0.9);
        for (const [x, colour] of [[118, syrups.red], [126, syrups.blue], [134, syrups.yellow], [142, syrups.green]] as const) {
          inked(g, colour, `M${x - 3} ${COUNTER - 4}V${COUNTER - 13}Q${x - 3} ${COUNTER - 15} ${x - 1.2} ${COUNTER - 16.4}V${COUNTER - 19}H${x + 1.2}V${COUNTER - 16.4}Q${x + 3} ${COUNTER - 15} ${x + 3} ${COUNTER - 13}V${COUNTER - 4}Z`, 0.7);
          inked(g, white, `M${x - 1.6} ${COUNTER - 21.4}H${x + 1.6}V${COUNTER - 18.8}H${x - 1.6}Z`, 0.6);
        }
        const roof = "M104 -83L112 -97H222L234 -83Z";
        inked(g, white, roof, 0.9);
        inside(g, roof, () => { for (let i = 0; i < 6; i++) { const [a, b] = [104 + i * 22, 112 + i * 18.6]; fill(g, wash(ink.teal, 0.76, 0.66), `M${a} -83L${b} -97H${b + 9.3}L${a + 11} -83Z`); } });
        line(g, rim, 0.9, roof);
        for (let i = 0; i < 12; i++) inked(g, i % 2 ? white : wash(ink.teal, 0.76, 0.66), `M${104 + i * 11} -83V-79.6Q${109.5 + i * 11} -75.4 ${115 + i * 11} -79.6V-83Z`, 0.7);
        inked(g, glass("#fffbe8", "#ffe9b4"), "M154.6 -76.4Q154.6 -70.6 158.6 -70.6Q162.6 -70.6 162.6 -76.4Z", 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The raft, on which somebody sits.
          at(g, -118 + 5 * often(2), -19 + 0.7 * often(9), 0.03 * often(7), 1, () => { fill(g, near, "M-17 0H17L14 4H-14ZM-17 0V-8H-15.4V0Z"); fill(g, near, "M-8 .4Q-9 -8 -5.4 -9.6Q-2.6 -9 -3.4 -3L2 -6.4L5.4 -.4V2H3.4L1.6 -3L-2 .4Z"); oval(g, near, -5, -12, 2.5, 2.5); });
        });

        // All of them at once, then one after the other, and at the end once more the four together.
        const all = Math.max(1 - smooth((s - 3.6) / 0.4), smooth((s - 17.9) / 0.4));
        const cranks = smooth((s - 4.6) / 0.5) * (1 - smooth((s - 16.8) / 0.6));
        const looksAtHisOwn = momentOf(s, [13.6], 3.2, 0.5);

        // She, behind the counter, between the machine and the bottles.
        const turn = cranks > 0 ? Math.floor(t / 20) * 4 * TAU + 4 * TAU * smooth((s - 4.6) / 12.6) : 0;
        const breath = 0.4 * often(17);
        const [cx, cy] = WHEEL;
        at(g, 164, -46, 0, 1, () => {
          const apron = "M-13 7L-12 -6Q-11.6 -13 -4 -13.6H4Q11.6 -13 12 -6L13 7Z";
          inked(g, wash([178, 160, 200]), apron);
          inked(g, white, "M-7.4 7L-6.6 -3H6.6L7.4 7Z", 0.8);
          line(g, rim, 2.6, "M-6 -3L-5 -12.8M6 -3L5 -12.8"); line(g, white, 1.2, "M-6 -3L-5 -12.8M6 -3L5 -12.8");
          inked(g, skins.warm.shade, "M-3 -16H3V-12.6Q0 -10 -3 -12.6Z", 0);
          const own = Math.max(all, 0);
          at(g, 0, -25.6 + breath, 0.05 * often(8) - 0.05 * all, 1.06, () => front(g, { skin: skins.warm, hair: "bun", ink: pick("#cfd2da", "#b0b4c6"), glasses: true }, { turn: -0.55 * (1 - cranks) + 0.6 * cranks * (1 - momentOf(s, [6, 8.2], 0.8)), open: blinks(t, 6.2), isMerry: own > 0.3, out: own, aside: 1, laughs: 0.4 + 0.5 * own, tongue: syrups.green, brows: 0.8 * own }));
        });
        // The machine: a wheel with a crank, a block of ice, and what comes down from it.
        inked(g, wash([72, 110, 164], 0.9, 0.74), `M184 ${COUNTER - 4}V${COUNTER - 8}H190V-66H188V-71H214V-66H212V${COUNTER - 8}H218V${COUNTER - 4}Z`, 0.9);
        fill(g, pick("#f7fbff", "#2a3458"), `M193 -60.4H209V${COUNTER - 8}H193Z`);
        line(g, rim, 0.8, `M193 -60.4H209V${COUNTER - 8}H193Z`);
        inked(g, light ? "rgba(206,236,246,.95)" : "rgba(168,200,236,.8)", "M195 -66H207V-60.4H195Z", 0.8);
        const falls = cranks * smooth((s - 5.6) / 1);
        // The full one is hers, and when it is empty the next one is made.
        const full = Math.max(1 - smooth((s - 3) / 2.4), smooth((s - 6) / 10));
        ice(g, 201, COUNTER - 8, 0.62, full, syrups.green, s < 5.6 ? 1 : smooth((s - 16.8) / 0.8));
        if (falls > 0) for (let i = 0; i < 9; i++) { const down = (s * 1.6 + i / 9) % 1; g.globalAlpha = falls; oval(g, pick("#bfe2f2", "#e8f0fb"), 201 + 4 * Math.sin(i * 2.4), -60 + down * (8 - 3 * full), 0.9, 0.9); g.globalAlpha = 1; }
        // The big wheel stands beside it and shows us its edge; the handle goes round before it.
        const [hx, hy] = [cx + 5 * Math.cos(turn + 2.4), cy + 5 * Math.sin(turn + 2.4)];
        round(g, wash([72, 110, 164], 0.9, 0.74), cx, cy, 8.4, 8.4, 0, 0.9);
        round(g, wash([110, 148, 198], 0.9, 0.6), cx, cy, 6, 6, 0, 0.7);
        for (const a of [0, 1.047, 2.094]) line(g, rim, 0.8, `M${cx + 6 * Math.cos(turn + a)} ${cy + 6 * Math.sin(turn + a)}L${cx - 6 * Math.cos(turn + a)} ${cy - 6 * Math.sin(turn + a)}`);
        round(g, wash(ink.wood), hx, hy, 2.4, 2.4, 0, 0.8);
        const sleeve = { colour: wash([178, 160, 200]), share: 0.9, wide: 6.4 };
        arm(g, { from: [174, -54], to: [hx - 1.6, hy + 0.6], half: 13, bends: [0.2, 1] }, skins.warm.skin, sleeve, hand(skins.warm.skin), 4);
        arm(g, { from: [154, -54], to: [149 + 0.6 * often(11), COUNTER - 4.6], half: 11.4, bends: [-1, 0.2] }, skins.warm.skin, sleeve, hand(skins.warm.skin), 4);
        inked(g, wash(ink.wood, 0.86, 0.7), `M144 ${COUNTER - 4}H180V${COUNTER}H144Z`, 0);
        line(g, rim, 0.9, `M144 ${COUNTER - 4}H180M144 ${COUNTER}H180`);

        for (const [i, one] of children.entries()) at(g, one.x, 0, 0, 1, () => {
          const { who, arm: half, wide, head, syrup } = one;
          const alone = momentOf(s, [one.alone], 1.5, 0.3);
          const own = i === 1 ? looksAtHisOwn : 0;
          const out = Math.max(all, alone, own);
          const giggles = Math.max(0, ...children.map((other, n) => (n === i ? 0 : momentOf(s, [other.alone + 0.4], 1.2, 0.3)))) + (i === 1 ? 0 : 0.9 * momentOf(s, [14.4], 2.4, 0.4));
          const hop = Math.abs(Math.sin(s * 9)) * 0.9 * Math.min(1, giggles);
          const looks = out > 0.5 && !own ? 0.12 : [0.5, i === 1 && s > 8 ? 0.6 : -0.4, -0.6][i] * Math.min(1, giggles + 0.5);
          stands(g, one, { hips: -one.legs - 2.2 + 0.4 * often(14, i) + hop * 0.4, lean: 0.03 * often(6, i * 2) + 0.05 * out * (i - 1) }, (top) => {
            if (i === 1) for (const y of [0.24, 0.5, 0.76]) line(g, wash([92, 128, 176], 0.8, 0.7), 1.6, `M${-wide * 0.76} ${top * y}H${wide * 0.76}`);
            if (i === 0) inked(g, wash(ink.pink), `M-2.6 ${top + 1.4}L0 ${top + 3}L2.6 ${top + 1.4}V${top + 5.6}L0 ${top + 4}L-2.6 ${top + 5.6}Z`, 0.6);
            arm(g, { from: [-(wide - 1.6), top + 4], to: [-(wide + 3), top + 4 + half * 1.8], half, bends: [-1, 0] }, who.skin.skin, { colour: one.shirt, share: 0.6, wide: 5.4 }, hand(who.skin.skin, true), 3.8);
            at(g, 0.4 * own, top - 11.6 * head, 0.09 * own * often(30) + 0.03 * often(9, i), head, () => front(g, who, { turn: looks * (1 - own), out, tongue: syrup, laughs: Math.max(0.3 + 0.3 * out, Math.min(1, giggles)), isMerry: giggles > 0.6 && out < 0.4, squints: own, open: own > 0.2 ? 1 : blinks(t, one.blinksAt), brows: 0.7 * out + 0.5 * own, gap: i === 2 }));
            // What is left of the ice, and a spoon in it.
            const [gx, gy] = [wide + 6.4, top + 10.4 + 0.4 * often(10, i)];
            at(g, gx, gy, 0.05, 1, () => { ice(g, 0, 0, 0.94, 0.5, syrup); pipe(g, paper, 1.5, "M2 -12L6 -21", 1.2); });
            arm(g, { from: [wide - 1.6, top + 4], to: [gx - 2.6, gy - 1.4], half, bends: [0, 1] }, who.skin.skin, { colour: one.shirt, share: 0.6, wide: 5.4 }, (h) => { round(h, who.skin.skin, 2, 0, 2.9, 2.5, 0, 0.7); }, 3.8);
          });
        });
      },
    },
  };
};
