import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { holidays } from "./holidays";
import { neighbours, type Neighbour } from "./neighbours";

/** One of the three, by age: where, how tall, and when the back of the hand goes over the mouth. */
type Bather = { x: number; who: Neighbour; legs: number; trunk: number; arm: number; head: number; robe: string; dots: string; towel: string; wipes: number; empties: number };

/** Status: after the bath. Grandfather, father, child, one hand on the hip, heads back, and drink their milk: three times the same elbow. */
export const threeBottlesOfMilk: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, soft, inked, round, inside, arm, ground, shine, glass, white, skins, pick, pale, near, behind, smoke } = kit;
  const { side } = neighbours(kit);
  const grey = pick("#d5d8df", "#b0b4c6");
  const milk = pick("#ffffff", "#f1eee8");
  const bathers: readonly Bather[] = [
    { x: 44, who: { skin: skins.warm, hair: "bald", ink: grey }, legs: 23, trunk: 23, arm: 10.4, head: 1.04, robe: wash([110, 146, 190], 0.8, 0.66), dots: white, towel: white, wipes: 12.2, empties: 7.4 },
    { x: 104, who: { skin: skins.warm, hair: "short", ink: pick("#3b3846", "#5a5670") }, legs: 28, trunk: 25, arm: 11.4, head: 1.04, robe: wash([82, 104, 148], 0.9, 0.72), dots: wash([170, 190, 220], 1, 0.8), towel: wash(ink.yellow, 0.7, 0.62), wipes: 13.5, empties: 6.4 },
    { x: 156, who: { skin: skins.warm, hair: "bowl", ink: pick("#3b3846", "#5a5670") }, legs: 14, trunk: 16, arm: 7.8, head: 0.98, robe: wash([150, 190, 200], 0.9, 0.7), dots: wash(ink.red), towel: wash(ink.pink, 0.8, 0.7), wipes: 14.8, empties: 8.6 },
  ];

  /** A bottle of milk whose mouth is at 0, 0 and which goes up from there. `full` is how much is in it, `turn` how it is held, for the milk always lies level. */
  const bottle = (g: Pen, size: number, full: number, turn: number) => at(g, 0, 0, 0, size, () => {
    const shape = "M-2.4 0V4.4Q-5 6.4 -5 9.4V21.6Q-5 23 -3.6 23H3.6Q5 23 5 21.6V9.4Q5 6.4 2.4 4.4V0Z";
    fill(g, light ? "rgba(196,224,238,.95)" : "rgba(150,170,210,.6)", shape);
    inside(g, shape, () => at(g, 0, 11, -turn, 1, () => fill(g, milk, `M-20 ${15 - 28 * full}H20V26H-20Z`)));
    line(g, rim, 0.9, shape);
    line(g, wash(ink.sky, 0.9, 0.8), 1.5, "M-4.6 13.4H4.6M-4.6 16.4H4.6");
    inked(g, light ? "rgba(255,255,255,.9)" : "rgba(200,210,236,.7)", "M-3 -1H3V1.4H-3Z", 0.7);
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The bath house: a high curved gable over the door, and the one tall chimney of the town.
          fill(g, pale, "M-330 0V-18Q-230 -26 -130 -18T60 -20T230 -16V0Z");
          fill(g, near, "M-86 0L-82.6 -82H-73.4L-70 0ZM-84.6 -85H-71.4V-81H-84.6Z");
          fill(g, near, "M-206 0V-42H-96V0Z");
          fill(g, near, "M-216 -40L-196 -56H-106L-86 -40ZM-190 -46Q-168 -48 -151 -66Q-134 -48 -112 -46L-116 -41H-186Z");
          fill(g, light ? "rgba(255,255,255,.55)" : "rgba(10,12,22,.4)", "M-172 0V-31H-130V0Z");
          for (const x of [-171, -160.6, -150.2, -139.8]) fill(g, wash(ink.sky, 0.32, 0.3), `M${x} -31H${x + 9}V-16H${x}Z`);
          for (const x of [-198, -122]) fill(g, light ? "rgba(255,255,255,.55)" : kit.window(ink.lamp, 0.5), `M${x} -30H${x + 18}V-20H${x}Z`);
        });
        ground(g, "street");
        // The lamp over the door through which they have come, and a crate with more of it.
        shine(g, 196, -70, 88, -3, [-71.4, 10]);
        inked(g, wash(ink.wood, 0.76, 0.62), "M206 0V-130H234V0Z", 0.9);
        line(g, soft, 0.7, "M214 -130V0M224 -130V0");
        line(g, rim, 2.6, "M206 -86Q198 -88 197 -80"); line(g, wash(ink.roof, 0.9, 0.7), 1.3, "M206 -86Q198 -88 197 -80");
        round(g, glass("#fffbe8", "#ffe9b4"), 197, -72, 7, 7.6, 0, 0.9);
        inked(g, wash(ink.roof, 0.86, 0.7), "M185.6 -71.4Q187 -80 194 -81.6V-83.4H200V-81.6Q207 -80 208.4 -71.4Z", 0.9);
        for (const x of [184, 194, 204]) at(g, 0, -6, 0, 1, () => { inked(g, light ? "rgba(255,255,255,1)" : "rgba(214,214,224,1)", `M${x - 3.6} -10V-15Q${x - 3.6} -17 ${x - 1.8} -18V-20.4H${x + 1.8}V-18Q${x + 3.6} -17 ${x + 3.6} -15V-10Z`, 0.8); fill(g, wash(ink.sky, 0.9, 0.8), `M${x - 2.4} -21.6H${x + 2.4}V-19.8H${x - 2.4}Z`); });
        inked(g, wash(ink.yellow, 0.86, 0.7), "M176 -19H212V0H176Z", 0.9);
        // It says what is in it: nobody shall think of anything stronger.
        inked(g, white, "M181 -16.4H207V-2H181Z", 0.7);
        at(g, 194, -9.4, 0, 1, () => {
          const black = pick("#4a4756", "#4c4a62");
          for (const x of [-7, -3.6, 3, 6]) inked(g, x === -3.6 || x === 6 ? black : white, `M${x - 1} 1H${x + 1}V6.4H${x - 1}Z`, 0.5);
          inked(g, white, "M-8.6 -3Q-8.4 -4.6 -6 -4.6H6Q8 -4.6 8 -2V2Q0 4 -8 2.4Z", 0.7);
          fill(g, black, "M-5 -4.4H-.6Q0 -.6 -2.6 -.6Q-5.4 -.8 -5 -4.4ZM2.4 .8Q3 -2 6.6 -1.4L7.6 2.2L2.6 2.7Z");
          line(g, rim, 0.8, "M8 -3.6Q10 -2 9.4 2");
          fill(g, wash(ink.pink), "M1.4 3H5V4.6Q3.2 5.6 1.4 4.6Z");
          inked(g, black, "M-12.6 -6L-9.8 -5.6L-10 -3.6Z", 0.5);
          inked(g, white, "M-13 -4.6Q-12.6 -6.4 -10 -6.4Q-7.4 -6.4 -7.4 -4L-8.4 .4H-12.4Z", 0.7);
          fill(g, wash(ink.pink), "M-13 -1.6H-8L-8.4 .6H-12.4Z");
          for (const x of [-11.8, -9]) oval(g, rim, x, -3.6, 0.6);
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => smoke(g, -78, -86, t, 30));

        for (const [i, one] of bathers.entries()) {
          const { x, who, legs, trunk, arm: half, head, robe, dots, towel, wipes, empties } = one;
          // Drink, down with it and aah, wipe, a new one, and up again.
          const lowers = 9.4 + 0.24 * i;
          const lifts = 18.1 + 0.1 * i;
          const back = 1 - smooth((s - lowers) / 0.9) + smooth((s - lifts) / 0.9);
          const wipe = momentOf(s, [wipes], 1.1, 0.35);
          const aah = momentOf(s, [lowers + 0.8], 1.5, 0.35);
          // The empty one goes behind his back, and it is a full one that comes out again.
          const hides = smooth((s - 16.1 - 0.1 * i) / 0.7) * (1 - smooth((s - 17.1 - 0.1 * i) / 0.7));
          const full = s > 17 ? 0.92 - 0.9 * smooth((s - 18.6) / (empties + 1.4)) : 0.92 - 0.9 * smooth((s + 1.4) / (empties + 1.4));
          const milky = smooth((s - lowers) / 0.3) * (1 - smooth((s - wipes - 0.5) / 0.6));
          const gulp = back > 0.9 ? 0.5 + 0.5 * Math.sin(s * 5.4 + i * 0.7) : 0;
          at(g, x, 0, 0, 1, () => {
            const hips = -legs - 1.6;
            const lean = -0.13 * back + 0.05 * wipe + 0.015 * often(9, i);
            // Bare feet in slippers.
            for (const dx of [-3.4, 4]) {
              line(g, rim, 5.6, `M${dx * 0.7} ${hips}L${dx} -4`); line(g, who.skin.skin, 3.9, `M${dx * 0.7} ${hips}L${dx} -4`);
              inked(g, who.skin.skin, `M${dx - 2.4} -4.6H${dx + 2}Q${dx + 7} -4.2 ${dx + 7.4} -2H${dx - 2.6}Z`, 0.8);
              inked(g, wash(ink.wood, 0.86, 0.7), `M${dx - 4} -2.2H${dx + 8}Q${dx + 9} .4 ${dx + 7} .4H${dx - 3}Q${dx - 4.6} .4 ${dx - 4} -2.2ZM${dx + 1} -2.2Q${dx + 2} -5 ${dx + 4.6} -4.6Q${dx + 7} -4 ${dx + 7.6} -2.2Z`, 0.7);
            }
            at(g, 0, hips, lean, 1, () => {
              const top = -trunk;
              const w = trunk * 0.36;
              const robeShape = `M${-w} ${legs * 0.56}L${-w * 1.02} -2Q${-w * 1.24} ${top * 0.6} ${-w} ${top + 3}Q${-w * 0.7} ${top - 0.6} 0 ${top}H3Q${w * 1.06} ${top + 1} ${w * 1.04} ${top * 0.56}L${w} -1L${w * 1.24} ${legs * 0.56}Q0 ${legs * 0.62} ${-w} ${legs * 0.56}Z`;
              const headTurn = -0.62 * back + 0.05 * aah;
              const headAt: Place = [1.4 - 2 * back, top - 10.4 * head];
              const turned = ([px, py]: Place): Place => [headAt[0] + head * (px * Math.cos(headTurn) - py * Math.sin(headTurn)), headAt[1] + head * (px * Math.sin(headTurn) + py * Math.cos(headTurn))];
              const held = Math.max(back, 0);
              // The bottle goes in between the lips.
              const lips = turned([6.6, 5.7]);
              const size = 0.62 + 0.012 * trunk;
              // Its mouth is at his, or it is held before him.
              // Behind him it is held so high that nothing of it hangs out below the robe.
              const rises = Math.max(0, 27 * size - 0.38 * trunk - 0.5 * legs) * smooth(hides * 2);
              const down: Place = [w + 8.4 - (w + 9) * hides, top + trunk * 0.62 - rises];
              const bottleAt: Place = [down[0] + (lips[0] - down[0]) * held, down[1] + (lips[1] - down[1]) * held - 5 * Math.sin(held * Math.PI)];
              const bottleTurn = -2.24 * held;
              // While drinking the hand holds it further up, so that the wrist does not lie over the neck of the bottle.
              const gripAt = (13 + 3 * held) * size;
              const grip: Place = [bottleAt[0] - Math.sin(bottleTurn) * gripAt, bottleAt[1] + Math.cos(bottleTurn) * gripAt];
              const drinks = () => {
                at(g, bottleAt[0], bottleAt[1], bottleTurn, 1, () => bottle(g, size, full, bottleTurn + lean));
                arm(g, { from: [2.6, top + 5], to: [grip[0] - 1.6, grip[1] + 1], half, bends: [1, 0.7] }, who.skin.skin, { colour: robe, share: 0.86, wide: trunk * 0.34 }, (h) => { inked(h, who.skin.skin, "M-1.6 -2.6Q4 -3.6 4.6 0Q4 3.4 -1.6 2.6Z", 0.8); line(h, who.skin.shade, 0.7, "M2.4 -2.2V2.4"); }, trunk * 0.17 + 0.4);
              };
              // The far arm drinks, the near one is on the hip.
              drinks();
              inked(g, robe, robeShape, 1);
              inside(g, robeShape, () => {
                for (let n = 0; n < 16; n++) oval(g, dots, -w + ((n * 7) % (w * 2.2)), top + 6 + ((n * 11) % (trunk + legs * 0.5)), 1, 1);
                inked(g, wash([70, 78, 106], 0.9, 0.7), `M${-w * 2} -6H${w * 2}V-1.6H${-w * 2}Z`, 0.7);
                line(g, soft, 1, `M${w * 0.6} ${top}L${-1} -6M${w * 0.4} -1V${legs}`);
              });
              line(g, rim, 1, robeShape);
              inked(g, who.skin.shade, `M-3 ${top - 3}H3.4V${top + 1}Q0 ${top + 3} -3 ${top + 1}Z`, 0);
              // The towel round the neck.
              inked(g, towel, `M${-w * 0.8} ${top + 1.6}Q0 ${top - 3.4} ${w * 0.9} ${top + 1.4}L${w * 0.96} ${top + trunk * 0.5}H${w * 0.4}L${w * 0.3} ${top + 4.4}Q0 ${top + 3} ${-w * 0.7} ${top + 5}Z`, 0.8);
              at(g, headAt[0], headAt[1], headTurn, head, () => side(g, who, { opens: Math.max(0.55 * aah, 1.1 * smooth((held - 0.7) / 0.25)), open: back > 0.5 || aah > 0.3 ? 0.1 : blinks(t, 12.4 + i * 0.3), isMerry: back > 0.5 || aah > 0.3, smile: 1.4, hasMilk: milky, brows: 0.4 * aah }));
              // The neck of the bottle is in the open mouth, before the chin and the nose; the rest of it stays behind the hand.
              if (held > 0.3) at(g, bottleAt[0], bottleAt[1], bottleTurn, 1, () => { inside(g, `M-9 -4H9V${4.3 * size}H-9Z`, () => bottle(g, size, full, bottleTurn + lean)); });
              // It goes down his throat.
              if (gulp) oval(g, who.skin.shade, 3.4, top - 1.6 + 2 * gulp, 1.2, 1);
              // The hand on the hip, three times the same.
              const free = wipe;
              const hip: Place = [1.6, -4.4];
              const over = turned([8.6 + 1.6 * Math.sin(s * 9) * wipe, 4.6]);
              const to: Place = [hip[0] + (over[0] - 1 - hip[0]) * free, hip[1] + (over[1] - hip[1]) * free];
              arm(g, { from: [-1.6, top + 5], to, half, bends: [-1 + 1.9 * free, 0.2 + 0.6 * free] }, who.skin.skin, { colour: robe, share: 0.86, wide: trunk * 0.36 }, (h) => inked(h, who.skin.skin, "M-1.6 -2.4Q4.4 -3.4 5 0Q4.4 3.2 -1.6 2.4Z", 0.8), trunk * 0.17 + 0.4);
            });
          });
        }
      },
    },
  };
};
