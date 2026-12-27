import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth } from "../../look";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Who } from "./onBoard";

/** She cannot leave it alone four times a minute. */
const ROUND = 15;
/** The minute begins when she has just been caught. */
const BEGINS = 3.4;
/** The sheet, folded and stood up like a tent, seen from in front: its left and right edge, its fold and where it touches the ground. */
const SHEET = { left: -68, right: 64, top: -88, low: FLOOR + 1.4 };
/** Where its corner is when she lifts it, and where the edge still lies on the ground then. */
const [LIFTED, LIES_FROM]: [Place, number] = [[74, -39.4], 6];
/** Where she stands, and where the reader sits. */
const [STANDS, SITS] = [91, 42];

/** Wiki: it says DO NOT OPEN on it. She lifts the corner all the same, and in there somebody sits and wants to read in peace. */
export const underTheManual: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, falls, glass, burns, printed, person, faces, often, pale, near, behind, pick, paper } = onBoard(look);
  const curious: Who = { size: 0.94, head: faces.perm, coat: ink.red, legs: ink.denim };
  const reader: Who = { size: 0.78, head: faces.beard, coat: ink.dimm, legs: ink.slate };
  const [outside, inside, type, faint, crease] = [pick("#fcf8ee", "#c9c6bd"), pick("#cfcabd", "#45484c"), pick("#4d5665", "#262b33"), tone(light ? 0.34 : 0.4, ink.slate), pick("#dcd7c9", "#aaa79e")];

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A hill of cable that has been rolled up, and its end hangs down over it.
          const coil = (x: number, y: number, r: number, flat: number, rings: number) => {
            for (let i = 0; i < rings; i++) {
              g.strokeStyle = i % 2 ? near : pale;
              g.lineWidth = 6.4;
              g.beginPath();
              g.ellipse(x, y, r - 8 * i, (r - 8 * i) * flat, 0, Math.PI, TAU);
              g.stroke();
            }
            // What holds it together.
            for (const turn of [-2.3, -0.9]) line(g, near, 8, `M${x + (r + 5) * Math.cos(turn)} ${y + (r + 5) * flat * Math.sin(turn)}L${x + (r - 8 * rings) * Math.cos(turn)} ${y + (r - 8 * rings) * flat * Math.sin(turn)}`);
          };
          coil(-206, -7, 92, 0.74, 9);
          coil(-92, -7, 58, 0.66, 5);
          coil(188, -7, 66, 0.86, 6);
          rays(g, [[-172, 15], [-64, 21], [72, 13], [168, 17]]);
        });
        board(g, 21);
        // The bent key from the same bag.
        const y = FLOOR - 1.6;
        const steel = wash(ink.slate, 0.72, 0.9);
        rod(g, steel, 6, `M-176 ${y - 30}V${y - 7}Q-176 ${y - 1} -169 ${y - 1}H-104`);
        line(g, tone(light ? 0.5 : 0.3, [255, 255, 255]), 1.1, `M-177.6 ${y - 29}V${y - 8}M-168 ${y - 2.8}H-106`);
      },
      moves: (g, t) => {
        const u = (t + BEGINS) % ROUND;
        const since = (at: number, long = 0.4) => smooth((u - at) / long);
        const open = since(0.9, 1.1) * (1 - since(6.6, 0.4));
        /** How it still swings after she has let go. */
        const swings = u > 6.9 ? 0.07 * Math.sin((u - 6.9) * 7) * Math.exp(-(u - 6.9) * 1.3) * since(6.9) : 0;
        const lift = Math.max(0, open + swings + 0.012 * (1 + often(t, 12)));
        const isSeen = since(2.6, 0.5) * (1 - since(6.4, 0.5));
        const isInnocent = since(7, 0.5) * (1 - since(13.6, 0.7));

        // The other half of the sheet, and in between the reader on a cushion with a lamp of their own.
        const { left, right, top, low } = SHEET;
        plate(g, inside, `M${left + 4} ${top + 1}H${right - 1}V${low - 4}H${left + 4}Z`, 0.7);
        const lamp: Place = [SITS - 21, FLOOR - 21];
        if (light) falls(g, lamp[0], [lamp[1] + 1, 5.4], FLOOR - 0.6);
        else glow(g, lamp[0] + 8, lamp[1] + 6, 34, ink.lamp, 0.6);
        rod(g, wash(ink.tin, 0.96, 0.7), 1.2, `M${lamp[0]} ${lamp[1]}V${FLOOR - 0.6}`);
        plate(g, glass(tone(light ? 0.4 : 0.24, ink.yellow), `rgb(${ink.lamp})`), `M${lamp[0] - 3} ${lamp[1] - 6}H${lamp[0] + 3}L${lamp[0] + 5.4} ${lamp[1] + 1}H${lamp[0] - 5.4}Z`, 0.6);
        plate(g, wash(ink.gold, 0.8, 0.7), `M${SITS - 11} ${FLOOR - 0.4}Q${SITS - 14} ${FLOOR - 3} ${SITS - 11} ${FLOOR - 5.4}H${SITS + 10}Q${SITS + 13} ${FLOOR - 3} ${SITS + 10} ${FLOOR - 0.4}Z`, 0.6);
        const scolds = isSeen * smooth((u - 3.6) / 0.3) * (1 - smooth((u - 6) / 0.3));
        person(g, SITS, FLOOR - 1, reader, {
          hips: [0, -5.6], lean: 0.05, tilt: 0.1 * isSeen,
          feet: [[-10, 0], [-14.4, 0]], knees: [-0.5, -1],
          hands: [[-9, -15.4], [mix([2, 0], [4, 0], isSeen)[0], -14.6]], elbows: [[-1, 1], [1, 0.8]],
          mood: { gaze: mix([-0.5, 0.8], [1, -0.4], isSeen), open: blinks(t, 9), says: scolds * (0.4 + 0.3 * Math.sin(u * 9)), brows: -1.2 * isSeen },
        }, ([a, b]) => {
          // Their book, open towards them.
          const [bx, by] = mix(a, b, 0.5);
          plate(g, paper, `M${bx - 7} ${by - 8}Q${bx - 3.4} ${by - 9.4} ${bx} ${by - 7.6}Q${bx + 3.4} ${by - 9.4} ${bx + 7} ${by - 8}V${by + 2}Q${bx + 3.4} ${by + 0.6} ${bx} ${by + 2.2}Q${bx - 3.4} ${by + 0.6} ${bx - 7} ${by + 2}Z`, 0.6);
          line(g, rim, 0.6, `M${bx} ${by - 7.6}V${by + 2.2}`);
        });

        // The sheet. Its corner goes up with her hand, and its lower edge with the corner.
        const corner = mix([right, low], LIFTED, lift);
        const lies = right + (LIES_FROM - right) * Math.min(1, lift * 1.15);
        const bend = mix([(lies + corner[0]) / 2, low], [LIES_FROM + 15, LIFTED[1] - 3.6], Math.min(1, lift));
        const bow = 5 * lift;
        const front = `M${left} ${top}H${right}Q${right + bow} ${(top + corner[1]) / 2} ${corner}Q${bend} ${lies} ${low}H${left}Z`;
        plate(g, outside, front, 0.9);
        g.save();
        g.clip(new Path2D(front));
        // By night the lamp in there shines through the paper.
        if (burns && !light) glow(g, SITS - 8, FLOOR - 20, 40, ink.lamp, 0.34 * (1 - 0.5 * lift));
        // Where it was folded before, and where it bends now.
        line(g, crease, 0.8, `M${left} -45H${right + 8}M-2 ${top}V${low}`);
        if (open > 0.05) line(g, crease, 4 * open, `M${corner[0] - 1} ${corner[1] - 1}Q${bend[0]} ${bend[1] - 2} ${lies - 1} ${low}`);
        // A warning, and what it is about.
        at(g, -48, -58, 0, 1, () => {
          line(g, pick("#e0a92e", "#a88434"), 5, "M0 -12.4L13 9H-13Z");
          fill(g, pick("#f6c84c", "#c29a40"), "M0 -12.4L13 9H-13Z");
          line(g, type, 2.8, "M0 -5V2");
          line(g, type, 3, "M0 6.2V6.3");
        });
        printed(g, "DO NOT", 12, -69, 23, type);
        printed(g, "OPEN", -2, -46.4, 23, type);
        line(g, faint, 1.7, "M-60 -34H-20M-60 -27H-26M-60 -20H-18M-60 -13H-34");
        g.restore();
        line(g, tone(light ? 0.7 : 0.3, [255, 255, 255]), 1.2, `M${left + 3} ${top + 2}H${right - 3}`);
        if (burns) shine(g, corner[0] - 20 * open, corner[1] + 26 * open, 26, 0.5 * open);

        // She lifts it, looks, is seen, and has never been here.
        const seesUs = isInnocent * (1 - momentOf(u, [9.4, 12], 0.8, 0.25));
        const rocks = isInnocent * Math.sin(((u - 7) / 6) * TAU * 2);
        const [x, size] = [STANDS, curious.size ?? 1];
        const held: Place = [(corner[0] - x) / size, (corner[1] - FLOOR + 1) / size];
        const holds = since(0.4, 0.5) * (1 - since(6.5, 0.25));
        const stoops = since(1.1, 0.9) * (1 - since(6.6, 0.5));
        const down: Place = mix(held, [-13, -12], lift < 0.3 ? 1 - lift / 0.3 : 0);
        const caught = isSeen * smooth((u - 3) / 0.2) * (1 - smooth((u - 6.4) / 0.4));
        person(g, x, FLOOR - 1, curious, {
          // No further down than this, or her own arm would be in front of her face.
          hips: [0, -14 + stoops + 0.7 * Math.abs(rocks)], lean: -0.12 * stoops - 0.06 * holds + 0.03 * rocks, tilt: -0.04 * stoops + 0.08 * rocks,
          way: -0.8 * (1 - isInnocent),
          hands: [mix([-6, -13], down, holds), mix([8.6, -13], [3, -14], stoops)], elbows: [[-1, -0.6], [1, 0.5]],
          mood: {
            gaze: mix(mix([-0.8, 0.3], [-0.9, 0.5], stoops), [mix([-0.9, 0], [0.1, 0], seesUs)[0], -0.1], isInnocent), open: blinks(t, 12) * (1 + 0.2 * caught),
            laughs: 0.5 * isInnocent + 0.3 * (1 - caught), says: 0.75 * caught, brows: 1.5 * caught + 0.6 * isInnocent,
          },
        });
      },
    },
  };
};
