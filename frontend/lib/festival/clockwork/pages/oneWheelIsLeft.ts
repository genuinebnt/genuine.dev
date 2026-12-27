import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { woundUp } from "./woundUp";

/** Three times a minute the small wheel goes under the cloth, and three times it comes out again. A page opens when it lies there, and all else is done. */
const ROUND = 20;
const [REACHES, PUSHES, IS_UNDER, STOPS, LOOKS_UP, LIFTS, OUT, GOES_ON] = [2.4, 3.6, 7, 7.4, 8.2, 9.6, 12, 12.6];
/** The top of the table. What stands on it stands at 0 of its own. */
const TABLE = -26;
/** The clock that has been mended, and its pendulum. */
const CLOCK = { x: 74, dial: -58, r: 13.6, hangs: -34 };
/** Where the wheel lies in the open, and where under the cloth. */
const [OPEN, HIDDEN] = [116, 150] as const;
/** He who mended it. */
const HIM = { x: 178, chin: -52 };
/** Both halves of each of his arms. */
const HALF = 18;
const WINDOW = { left: -86, right: -14, top: -92, sill: -36 };

/** Changelog: the clock is mended. It goes, it strikes, and everything is right. On the table lies one small wheel. */
export const oneWheelIsLeft: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, pick, wash, cloths, plate, disc, floor, shade, shine, falls, dial, hands, wheel, rivets, glass, burns, pale, near, dusk, behind, wood, brass, brassDark, brassLight, steel, metal, skins, head } = kit;
  const him: Head = { skin: skins.brown, hair: "short", ink: pick("#e4dfdc", "#c4bfbf"), glasses: brassDark, beard: pick("#efebe7", "#cec9c8") };
  const [apron, shirt, shirtDark] = [cloths.green.cloth, wash(ink.LINEN, 1, 0.8), wash([214, 200, 176], 1, 0.74)];
  const pane = `M${WINDOW.left} ${WINDOW.sill}V${WINDOW.top}H${WINDOW.right}V${WINDOW.sill}Z`;

  const table = (g: Pen) => {
    for (const x of [40, 212]) plate(g, wood, `M${x - 3} 0L${x - 4} ${TABLE + 4}H${x + 4}L${x + 3} 0Z`);
    plate(g, wood, `M36 ${TABLE + 9}V${TABLE + 3}H216V${TABLE + 9}Z`);
    plate(g, wood, `M26 ${TABLE + 4}V${TABLE}H236V${TABLE + 4}Z`);
    // A drawer, a little open: he has looked there as well.
    plate(g, wood, `M98 ${TABLE + 10.6}V${TABLE + 3.4}H132V${TABLE + 10.6}Z`);
    oval(g, brass, 115, TABLE + 7, 1.4);
  };
  /** The mantel clock without its pendulum. */
  const clock = (g: Pen) => at(g, CLOCK.x, 0, 0, 1, () => {
    const case_ = pick("#a8684a", "#8a573f");
    plate(g, wash([120, 74, 52], 1, 0.72), `M-25 ${TABLE}V${TABLE - 4}H25V${TABLE}Z`);
    plate(g, case_, `M-21 ${TABLE - 4}V-60C-21 -88 21 -88 21 -60V${TABLE - 4}Z`, 1);
    line(g, pick("#c98a66", "#a87155"), 1.4, "M-17.6 -34V-60C-17.6 -83 17.6 -83 17.6 -60V-34");
    plate(g, burns ? pick("#fbe3b2", "#6b4c39") : pick("#efe6d6", "#3b3238"), "M-9 -32.6V-42.4H9V-32.6Z", 0.7);
    dial(g, 0, CLOCK.dial, CLOCK.r);
    disc(g, brass, 0, -82, 2.4);
  });
  /** What lies about because it has been needed: a row of small screws, tweezers, the pot of oil. */
  const tools = (g: Pen) => {
    disc(g, metal.steel, 40, TABLE - 1.6, 1.6, 0.5);
    line(g, steel, 1.7, `M41 ${TABLE - 1}L51 ${TABLE - 2.6}M41 ${TABLE - 1}L51 ${TABLE - 0.6}`);
  };
  /** The lamp on the table, with a shade of green glass, its foot at 0, 0. */
  const lamp = (g: Pen) => {
    plate(g, brass, "M-8 0Q-7 -3 -2 -3.4V-27H2V-3.4Q7 -3 8 0Z", 0.7);
    fill(g, glass(pick("#f4efe2", "#d9d0c0"), "#ffe7b4"), "M-5 -27Q-5 -34 0 -34Q5 -34 5 -27Q0 -24.6 -5 -27Z");
    plate(g, pick("#6fae98", burns ? "#5d9a86" : "#4c7d70"), "M-13.4 -28C-13 -39 -5 -41 -3 -41.6H3C5 -41 13 -39 13.4 -28Q0 -31.4 -13.4 -28Z", 0.8);
    line(g, brassLight, 1, "M-13 -28.4Q0 -31.6 13 -28.4");
  };
  /** The cloth: a heap with two folds. `lifts` is how high its left corner is, and `under` how much of something is under it. */
  const cloth = (g: Pen, lifts: number, under: number) => {
    const bump = 2.6 * under;
    plate(g, cloths.plum.cloth, `M133 ${TABLE - 10 * lifts}Q${138 - 2 * lifts} ${TABLE - 7 - bump * 0.6 - 9 * lifts} 146 ${TABLE - 6 - bump - 5 * lifts}Q152 ${TABLE - 9.6 - bump} 158 ${TABLE - 6.4 - bump * 0.4}Q165 ${TABLE - 8} 169 ${TABLE}H${141 + 4 * lifts}Q${138 + 3 * lifts} ${TABLE - 5 * lifts} 133 ${TABLE - 10 * lifts}Z`, 0.7);
    line(g, cloths.plum.shade, 1, `M146 ${TABLE - 5.4 - bump - 5 * lifts}Q147 ${TABLE - 3} 150 ${TABLE - 1}M158 ${TABLE - 6}Q157 ${TABLE - 3} 160 ${TABLE - 1}`);
    line(g, pick("#e6cfe6", "#a98cae"), 0.9, `M${138 + 0 * lifts} ${TABLE - 3 - 8 * lifts}Q141 ${TABLE - 5 - bump * 0.6 - 7 * lifts} 146 ${TABLE - 4 - bump - 4 * lifts}`);
  };

  /** A sleeve of his shirt, from the shoulder to just below the elbow, where it is rolled up. */
  const sleeve = (g: Pen, shoulder: Place, joint: Place, hand: Place) => {
    const end = mix(joint, hand, 0.4);
    for (const [colour, wide] of [[shirtDark, 10.2], [shirt, 8.2]] as const) line(g, colour, wide, `M${shoulder}L${joint}`);
    // The forearm comes out of the sleeve, and is the nearer one of the two halves.
    line(g, him.skin.skin, 5.8, `M${end}L${mix(joint, hand, 0.9)}`);
    for (const [colour, wide] of [[shirtDark, 9.6], [shirt, 7.6]] as const) line(g, colour, wide, `M${joint}L${end}`);
    line(g, shirt, 8.2, `M${mix(joint, shoulder, 0.3)}L${joint}`);
    const [ax, ay] = [hand[0] - joint[0], hand[1] - joint[1]].map((way) => (way / (Math.hypot(hand[0] - joint[0], hand[1] - joint[1]) || 1)) * 4);
    // The fold in the bend of the elbow.
    const inner = Math.sign((shoulder[0] - joint[0]) * -ay + (shoulder[1] - joint[1]) * ax) * 1.1;
    const fold = mix(joint, end, 0.42);
    line(g, shirtDark, 1.1, `M${end[0] - ay * inner} ${end[1] + ax * inner}L${fold[0] - ay * inner} ${fold[1] + ax * inner}`);
    line(g, shirtDark, 2.4, `M${end[0] + ax * 0.8 - ay} ${end[1] + ay * 0.8 + ax}L${end[0] + ax * 0.8 + ay} ${end[1] + ay * 0.8 - ax}`);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, light ? pick("#f3f6fb", "") : "#131826", pane);
          g.save();
          g.clip(new Path2D(pane));
          // The house across the courtyard, and its outside stair.
          fill(g, pale, `M-90 -30V-80H-34V-30ZM-34 -30V-66H-10V-30Z`);
          for (const [x, y] of [[-80, -72], [-62, -72], [-80, -54], [-26, -58]]) fill(g, near, `M${x} ${y}h7v9h-7Z`);
          fill(g, near, "M-46 -48H-34V-46H-46ZM-34 -30L-46 -48L-43 -48L-29 -30Z");
          line(g, near, 1, "M-46 -57H-37L-24 -36M-46 -48V-57M-40 -48V-57M-35 -42V-52");
          fill(g, near, "M-44.6 -48.4v-11.6h7v11.6Z");
          g.restore();
          dusk(g, pane, [WINDOW.top, WINDOW.sill]);
          line(g, wood, 2.6, `${pane}M-50 ${WINDOW.top}V${WINDOW.sill}M${WINDOW.left} -70H${WINDOW.right}`);
          fill(g, wood, `M${WINDOW.left - 5} ${WINDOW.sill}H${WINDOW.right + 5}V${WINDOW.sill + 3.4}H${WINDOW.left - 5}Z`);
        });
        floor(g);
        shade(g, 126, -0.6, 100, 0.8);
        shine(g, 212, TABLE - 30, 74);
        falls(g, 212, [TABLE - 29, 13], TABLE);
        clock(g);
        tools(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // The lamp in the courtyard hangs from its bracket and swings.
          g.save();
          g.clip(new Path2D(pane));
          line(g, near, 1, "M-72 -83H-60M-62 -83V-80");
          at(g, -62, -80, 0.22 * often(12), 1, () => {
            line(g, near, 0.8, "M0 0V4");
            fill(g, burns ? kit.window(ink.LAMP, 0.6) : near, "M-3 11L-2.2 4H2.2L3 11Z");
          });
          g.restore();
          line(g, wood, 2.6, `M-50 ${WINDOW.top}V${WINDOW.sill}M${WINDOW.left} -70H${WINDOW.right}`);
        });

        // Its heart stops for as long as the wheel is under the cloth.
        const misses = smooth((s - STOPS) / 0.25) * (1 - smooth((s - GOES_ON) / 0.3));
        const swings = Math.sin((t / 60) * TAU * 45);
        // One beat that is not there: it hangs out to the side, and trembles.
        const pendulum = (1 - misses) * 0.5 * swings + misses * (0.42 + 0.03 * Math.sin(s * 26));
        g.save();
        g.clip(new Path2D(`M${CLOCK.x - 8.6} -33V-42H${CLOCK.x + 8.6}V-33Z`));
        at(g, CLOCK.x, -47, -pendulum, 1, () => {
          line(g, brassDark, 1.1, "M0 0V9");
          disc(g, brass, 0, 10.6, 3, 0.6);
        });
        g.restore();
        hands(g, CLOCK.x, CLOCK.dial, CLOCK.r);

        const wheelAt = waypoints([[0, OPEN, 0], [PUSHES, OPEN, 0], [IS_UNDER, HIDDEN, 0], [LIFTS + 0.7, HIDDEN, 0], [OUT, OPEN, 0], [ROUND, OPEN, 0]])(s)[0];
        const lifts = smooth((s - LIFTS) / 0.7) * (1 - smooth((s - OUT + 0.7) / 0.7)) + 0.5 * smooth((s - PUSHES - 1) / 0.6) * (1 - smooth((s - IS_UNDER) / 0.5));
        const rolls = (wheelAt - OPEN) / 8.6;

        // He himself, behind the table.
        const looks = waypoints([
          [0, -0.85, 0.85], [REACHES, -0.85, 0.85], [PUSHES, -0.7, 0.7], [IS_UNDER, -0.5, 0.9], [STOPS + 0.2, -0.5, 0.9], [LOOKS_UP, -1, -0.1], [LIFTS - 0.3, -1, -0.1], [LIFTS + 0.4, -0.5, 0.9], [OUT, -0.85, 0.85],
          [OUT + 1.2, -0.85, 0.85], [OUT + 1.8, -1, -0.2], [OUT + 3.6, -1, -0.2], [OUT + 4.2, 0, 0.1], [ROUND - 1.6, 0, 0.1], [ROUND - 1, -0.85, 0.85], [ROUND, -0.85, 0.85],
        ])(s);
        const isSly = smooth((s - PUSHES) / 0.5) * (1 - smooth((s - IS_UNDER) / 0.4));
        const isCaught = smooth((s - STOPS) / 0.3) * (1 - smooth((s - LIFTS - 0.4) / 0.5));
        const breath = 0.4 * often(14);
        // For the wheel he has to lean over, his arm is no longer than anybody's.
        const leans = smooth((s - REACHES) / (PUSHES - 0.6 - REACHES)) * (1 - smooth((s - PUSHES - 0.4) / 1.8));
        const x = HIM.x - 6 * leans;
        const trunk = `M${x - 24} ${TABLE}C${x - 24} -36 ${x - 27} -49 ${x - 18} -50.4H${x + 18}C${x + 27} -49 ${x + 24} -36 ${x + 24} ${TABLE}Z`;
        fill(g, shirt, trunk);
        line(g, shirtDark, 1.1, trunk);
        fill(g, apron, `M${x - 14} ${TABLE}V-40Q${x} -37 ${x + 14} -40V${TABLE}Z`);
        line(g, apron, 2.6, `M${x - 12} -39L${x - 9} -50M${x + 12} -39L${x + 9} -50`);
        // The other arm: his chin has to rest on something, and its elbow on the table.
        const rest: Place = [x + 12.4 + 1.6 * looks[0], HIM.chin + 2.4 + breath];
        const [far, prop]: Place[] = [[x + 20.6, -45], [x + 23.4, TABLE - 3.6]];
        at(g, x - 1 + 1.6 * looks[0], HIM.chin + breath + 1.4 * Math.max(0, looks[1]), 0.05 * looks[0] - 0.05, 1.5, () =>
          head(g, him, { gaze: looks, open: Math.min(blinks(t, 4.4), 1 - 0.3 * isSly), brows: 1.8 * isCaught - 0.4 * isSly, says: 0.7 * isCaught, laughs: 0 }));
        sleeve(g, far, prop, rest);
        // The hand is as large as the one that wipes, and lies against his beard.
        at(g, ...rest, 0.12, 1, () => {
          oval(g, him.skin.skin, -0.8, -1.6, 4.6, 4.2);
          line(g, him.skin.shade, 0.7, "M-4.8 -2.6L-1.4 -2.2M-4.8 -.4L-1.4 -.3");
        });

        table(g);
        g.save();
        g.translate(212, TABLE);
        lamp(g);
        g.restore();
        // The wheel stands on its edge, and rolls under his hand. Before it gets to the cloth it lies down.
        const high = 1 - 0.8 * smooth((wheelAt - 126) / 17);
        if (wheelAt < HIDDEN - 0.5 || lifts > 0.2) {
          g.save();
          g.translate(wheelAt, TABLE);
          g.scale(1, high);
          wheel(g, 0, -8.6, { teeth: 15, m: 1.02, turn: rolls });
          oval(g, brassDark, 0, -8.6, 5.7);
          oval(g, brass, 0, -8.6, 4.9);
          rivets(g, brassDark, 1.1, [0, 1, 2, 3].map((i) => [3 * Math.cos(rolls + (i * TAU) / 4), -8.6 + 3 * Math.sin(rolls + (i * TAU) / 4)] as const));
          oval(g, metal.ruby, 0, -8.6, 1.3);
          g.restore();
        }
        cloth(g, lifts, smooth((wheelAt - 136) / 10));

        // The hand that wipes, pushes, stops, and fetches it back.
        const hand = waypoints([
          [0, 135, TABLE - 10], [REACHES, 135, TABLE - 10], [PUSHES - 0.6, 119, TABLE - 24], [PUSHES, 119, TABLE - 19.6], [IS_UNDER, 151, TABLE - 19.6], [LOOKS_UP, 149, TABLE - 13], [LIFTS, 134, TABLE - 5], [LIFTS + 0.7, 134.6, TABLE - 14],
          [OUT - 0.7, 134.6, TABLE - 14], [OUT, 133, TABLE - 6], [OUT + 1.2, 135, TABLE - 10], [ROUND, 135, TABLE - 10],
        ])(s);
        const wipes = smooth((s - OUT - 2) / 0.6) * (1 - smooth((s - ROUND + 1.6) / 0.6));
        const from: Place = [x - 20.6, -45];
        const [hx, hy] = reachOf(from, [hand[0] + wipes * (6 + 7 * Math.sin((s - OUT - 2) * 5)), hand[1] + (s > PUSHES && s < LIFTS ? 13 * (1 - high) * (1 - smooth((s - IS_UNDER) / 0.8)) : 0)], 2 * HALF);
        const bend = elbow(from, [hx, hy], HALF, [0.15, 1]);
        sleeve(g, from, bend, [hx, hy]);
        const closes = smooth((s - REACHES) / 0.8) * (1 - smooth((s - IS_UNDER) / 0.8));
        at(g, hx, hy, 0.25 - 0.55 * closes - 0.5 * lifts, 1, () => {
          oval(g, him.skin.skin, 0, 0, 4.6, 3.7);
          fill(g, him.skin.skin, `M1 -3.4C-4 -4.6 -9 -3.4 -10.4 ${-1 + 2 * closes}Q-10.6 1.2 -8 1.4C-5 1.4 -3 3.6 1 3.4Z`);
          line(g, him.skin.shade, 0.7, "M-9.6 -.6L-4 -.4M-8.6 -2.2L-3.6 -2");
          line(g, him.skin.skin, 2.5, "M-1 -2.4L-4.4 -5.6");
        });
      },
    },
  };
};
