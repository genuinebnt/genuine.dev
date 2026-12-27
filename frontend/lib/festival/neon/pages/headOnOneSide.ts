import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import type { Place } from "../../people";
import { stillAwake } from "./stillAwake";

/** Where the robot stands, and the middle of its head, that is as wide as it is high. */
const [ROBOT, HEAD] = [52, { y: -60, half: 22 }];
/** Three times a minute: when the head comes up, and when it goes to one side again. */
const [ROUND, COMES_UP, TURNS] = [20, 6.6, 14.2];
/** The first thing one sees are the two signs, and that it does not understand them. */
const BEGINS = 8.6;
/** The scaffolding far away, and how high its lift goes. */
const [POLES, FLOORS, LIFT] = [[-184, -158, -132, -106], [-15, -30, -45, -60, -75], { x: -92, low: -6, high: -68 }] as const;

/** Glossary: what :) means. Nothing at all, until one puts one's head on one side. */
export const headOnOneSide: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, wash, rim, shell, steel, steelDark, screen, plate, street, rain, shimmer, shade, shine, burns, pale, near, farSign, hint, window: farLamp, behind, TAU } = kit;
  const [body, bodyDark] = [wash(ink.lime, 0.62, 0.6), wash(ink.lime, 0.9, 0.42)];
  const signInk = light ? "#ffd27a" : "#ffe2a6";
  const drop = light ? tone(0.42, [84, 104, 178]) : tone(0.62, [190, 204, 255]);
  const housing = (() => {
    const { half } = HEAD;
    return `M${-half + 6} ${-half}H${half - 6}Q${half} ${-half} ${half} ${-half + 6}V${half - 6}Q${half} ${half} ${half - 6} ${half}H${-half + 6}Q${-half} ${half} ${-half} ${half - 6}V${-half + 6}Q${-half} ${-half} ${-half + 6} ${-half}Z`;
  })();

  /** The head, and on its screen the two signs as one types them, side by side. Turned by a quarter they are two eyes and a mouth. */
  const head = (g: Pen, open: number) => {
    // An aerial, so that one sees which side of it is the top.
    line(g, rim, 2.2, "M0 -21V-31");
    oval(g, rim, 0, -32.4, 3.9);
    oval(g, wash(ink.pink, 0.9, 0.8), 0, -32.4, 3.1);
    plate(g, bodyDark, "M-6 -21V-25H6V-21Z", 0.8);
    plate(g, shell, housing, 1.1);
    plate(g, screen, "M-17 -13Q-17 -17 -13 -17H13Q17 -17 17 -13V13Q17 17 13 17H-13Q-17 17 -17 13Z", 0.8);
    for (const y of [-6.4, 6.4]) oval(g, signInk, -7, y, 3.1 * Math.max(0.24, open), 3.1);
    line(g, signInk, 3.6, "M4.6 -9.6Q12 0 4.6 9.6");
  };
  const trunk = (g: Pen, taps: number) => {
    for (const side of [-1, 1]) {
      const up = side > 0 ? 1.8 * taps : 0;
      line(g, rim, 5.6, `M${side * 7} -14V-5`);
      line(g, steel, 4, `M${side * 7} -14V-5`);
      at(g, side * 7 - 4, 0, side > 0 ? -0.1 * up : 0, 1, () => plate(g, steelDark, "M-2 0V-2.6Q-1 -5.6 4 -5.6T11 -2.4V0Z", 0.8));
    }
    plate(g, steelDark, "M-4 -30H4V-42H-4Z", 0.8);
    plate(g, body, "M-14 -34Q-14 -37 -11 -37H11Q14 -37 14 -34L16 -15Q16 -12 13 -12H-13Q-16 -12 -16 -15Z", 1);
    line(g, bodyDark, 1.4, "M-8 -20H8M-8 -16.6H8");
    oval(g, wash(ink.pink, 0.9, 0.8), 8, -29, 1.8);
  };
  const limb = (g: Pen, side: 1 | -1, hand: Place, opens: number) => {
    const from: Place = [side * 14, -32];
    const bent = elbow(from, hand, 14.4, [side, 0.5]);
    line(g, rim, 4.6, `M${from}L${bent}L${hand}`);
    line(g, shell, 3.2, `M${from}L${bent}L${hand}`);
    for (const place of [from, bent]) { oval(g, rim, ...place, 3.5); oval(g, body, ...place, 2.7); }
    at(g, ...hand, Math.atan2(hand[1] - bent[1], hand[0] - bent[0]) + Math.PI / 2, 1, () => {
      for (const dx of [-2.8, 0, 2.8]) line(g, rim, 2.2, `M0 0L${dx * (0.7 + 0.7 * opens)} ${-5.6 + Math.abs(dx) * 0.3 * opens}`);
      oval(g, rim, 0, 0, 3.2);
      oval(g, bodyDark, 0, 0, 2.4);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-176 0V-80H-112V0ZM-330 0V-30H-262V-44H-176V0ZM-112 0V-26H-10V-38H46V-18H120V-34H172V-22H230V0Z");
          line(g, near, 1.7, `${POLES.map((x) => `M${x} 0V-86`).join("")}${FLOORS.map((y) => `M-188 ${y}H-100`).join("")}`);
          line(g, near, 0.9, POLES.slice(0, 3).map((x, i) => `M${x} ${FLOORS[i]}l26 -15`).join(""));
          line(g, near, 1.4, `M${LIFT.x - 6} 0V-84M${LIFT.x + 6} 0V-84`);
          farSign(g, ink.pink, "M-252 -38V-20M-247.6 -38V-20");
          farSign(g, ink.cyan, "M140 -26a5.6 5.6 0 1 0 11.2 0a5.6 5.6 0 1 0 -11.2 0");
          farSign(g, ink.amber, "M-68 -14a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M-60 -14h13v4.4M-52 -14v3.4");
        });
        street(g, 6);
        shade(g, ROBOT, -1.4, 24);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = (t + BEGINS) % ROUND;
        behind(g, () => {
          const y = LIFT.low + (LIFT.high - LIFT.low) * (0.5 - 0.5 * Math.cos((t / 60) * TAU));
          fill(g, near, `M${LIFT.x - 7} ${y}v-13h14v13Z`);
          fill(g, burns ? farLamp(ink.lamp, 0.42) : hint(ink.amber, 0.3), `M${LIFT.x - 4} ${y - 5}v-5h8v5Z`);
        });

        // It goes over a little too far, and comes to rest.
        const since = s - TURNS;
        const over = smooth(since / 1.3) + (since > 1.1 ? 0.045 * Math.sin((since - 1.1) * 7) * Math.exp(-(since - 1.1) * 2.4) * smooth((since - 1.1) / 0.2) : 0);
        const tried = 0.09 * momentOf(s, [8.6], 0.5, 0.35) - 0.08 * momentOf(s, [10, 12.2], 0.6, 0.35);
        const side = s < TURNS ? 1 - smooth((s - COMES_UP) / 1.2) + tried : over;
        const a = side * (TAU / 4);
        const smiles = Math.max(0, Math.min(1, side));
        const thinks = smooth((s - COMES_UP - 1.3) / 0.6) * (1 - smooth((s - TURNS + 0.5) / 0.5));
        const bob = 0.7 * often(12) * (1 - 0.7 * smiles);

        shimmer(g, ink.amber, ROBOT, 16, [-4.6, 0], t, burns ? 0.9 : 0.25);
        rain(g, t, 26, 9, [-150, 226], (x) => (Math.abs(x - ROBOT) < HEAD.half ? HEAD.y - HEAD.half - 1.4 : -3 - 2 * Math.abs(Math.sin(x))));
        at(g, ROBOT, -1.2, 0, 1, () => {
          trunk(g, thinks * Math.max(0, Math.sin((t / 60) * TAU * 54)));
          // So as not to frighten it away, it keeps its hands quite still.
          const hold: Place = [25, -20 + bob];
          limb(g, -1, [-hold[0], hold[1]], smiles);
          shine(g, 0, HEAD.y, 46, 0.72 + 0.28 * smiles);
          at(g, 0, HEAD.y + bob, a, 1, () => head(g, s > 2 && s < 6 ? 1 - 0.9 * momentOf(s, [3.6], 0.12, 0.1) : 1 - 0.9 * momentOf(s, [16.8], 0.12, 0.1)));
          const scratches: Place = [24, -54 + 1.8 * Math.sin(s * 8)];
          limb(g, 1, [hold[0] + (scratches[0] - hold[0]) * thinks, hold[1] + (scratches[1] - hold[1]) * thinks], Math.max(smiles, 0.4 * thinks));
          // The rain runs down over it.
          g.save();
          g.translate(0, HEAD.y + bob);
          g.rotate(a);
          g.clip(new Path2D(housing));
          g.rotate(-a);
          for (let i = 0; i < 7; i++) {
            const p = ((t / 60) * (9 + (i % 3) * 2) + i * 0.31) % 1;
            const x = -18 + i * 6 + 1.6 * Math.sin(p * 9 + i);
            g.globalAlpha = 0.85 * smooth(p / 0.1) * (1 - smooth((p - 0.9) / 0.1));
            line(g, drop, 1.3, `M${x} ${-26 + 50 * p * p}v${-2 - 4 * p}`);
          }
          g.restore();
        });
      },
    },
  };
};
