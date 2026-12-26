import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { jointOf, reachOf } from "../../joints";
import { seabed } from "./seabed";

/** The window from its left edge to its right one, and its sill. It is as high as the room. */
const [LEFT, RIGHT, SILL] = [28, 216, -12];
const PANE = `M${LEFT} -126H${RIGHT}V${SILL}H${LEFT}Z`;
/** Where on the glass the hand lies, and behind it the flipper; and the middle of the large face. */
const [HANDS, FACE]: [Place, Place] = [[68, -49], [115, -56]];
/** So far the child stands into the picture. */
const CHILD = 27;
/** How long its upper arm is, and as long is the lower one. */
const UPPER = 8.6;
/** The second of every twenty at which somebody has to breathe out. */
const BREATHES = 11;

/** Guestbook: good morning through the glass. On this side lies a small hand, and flat behind it, on that side, a large flipper. */
export const handToFlipper: MakeOwnPage = (look) => {
  const { light, wash, rim, outlined, ball, tube, within, sea, bubble, blade, shine, burns, pale, near, behind, skins, head, dark, ...ink } = seabed(look);
  const [hide, hideDark, hideLight] = [wash([132, 158, 178], 0.8, 0.7), wash([90, 118, 144], 0.86, 0.54), wash([196, 210, 216], 0.9, 0.7)];
  const [cotton, cottonDark] = [wash(ink.coral, 0.9, 0.78), wash([188, 76, 80], 0.94, 0.62)];
  const [wood, woodDark] = [wash([196, 150, 100], 0.9, 0.7), wash([150, 108, 70], 0.9, 0.54)];
  const child = { skin: skins.brown, hair: "tail", ink: wash([72, 52, 48], 0.94, 0.62) } as const;

  /** The manatee behind the glass, from the front. `lift` is how far its flipper has gone up; `puffs` is 1 while it holds its breath and `glad` while it shuts its eyes. */
  const manatee = (g: Pen, { lift, puffs, glad, open, wag, breath }: Record<"lift" | "puffs" | "glad" | "open" | "wag" | "breath", number>) => {
    at(g, FACE[0] - 124, 0, 0, 1, () => {
      outlined(g, hideDark, `M190 ${-56 + wag * 0.4}C202 ${-70 + wag} 226 ${-74 + wag * 1.5} 236 ${-58 + wag * 1.6}C232 ${-42 + wag * 1.5} 208 ${-38 + wag} 190 ${-46 + wag * 0.4}Z`);
      const body = `M104 -72C118 ${-93 - breath} 158 ${-95 - breath} 180 ${-76 + wag * 0.2}C194 ${-66 + wag * 0.4} 202 ${-56 + wag * 0.5} 196 ${-46 + wag * 0.5}C184 -30 152 ${-19 + breath} 126 ${-20 + breath}C110 -20 102 -30 104 -72Z`;
      outlined(g, hide, body, 1);
      within(g, body, () => {
        fill(g, hideLight, "M110 -10C124 -27 164 -31 206 -46V-8H110Z");
        line(g, hideDark, 0.9, "M160 -84q5 5 4 11M174 -76q5 5 4 10M186 -66q4 4 3 8");
      });
      line(g, rim, 1, body);
    });
    // The flipper comes from the chest, under the head: a short, broad paddle that lies flat on the glass.
    const [hx, hy] = [HANDS[0] + 1, HANDS[1] - 3 + lift];
    const flipper = `M104 -36C96 -42 ${hx + 15} ${hy - 6} ${hx + 6} ${hy - 11.4}C${hx - 3} ${hy - 16.6} ${hx - 13.4} ${hy - 12} ${hx - 13.4} ${hy - 1}C${hx - 13.4} ${hy + 9} ${hx - 5} ${hy + 14.6} ${hx + 8} ${hy + 18}C${hx + 20} ${hy + 21.4} 100 ${-20 + breath} 117 ${-20 + breath}`;
    fill(g, hide, `${flipper}Z`);
    line(g, rim, 1, flipper);
    line(g, hideDark, 0.9, `M${hx + 15} ${hy - 1}Q${hx + 17} ${hy + 6} ${hx + 13.4} ${hy + 13}M${hx + 19.6} ${hy + 3}Q${hx + 21} ${hy + 9} ${hx + 18} ${hy + 14.6}`);
    for (const [x, y, turn] of [[-6.6, -10.4, 1.1], [-1.2, -11.8, 1.5], [4.2, -10.2, 2]] as const) ball(g, hideLight, hx + x, hy + y, 2.4, 1.5, turn, 0.6);
    at(g, FACE[0], FACE[1], 0.03 * wag * 0.3, 1, () => {
      outlined(g, hide, "M-28 -2C-29 -21 -15 -31 0 -31C15 -31 29 -21 28 -2C31 16 18 27 0 27C-18 27 -31 16 -28 -2Z", 1.1);
      line(g, hideDark, 0.9, "M-9 -27Q0 -24 9 -27M-6 -22.4Q0 -20.6 6 -22.4");
      for (const side of [-1, 1] as const) {
        oval(g, light ? "rgba(226,120,110,.36)" : "rgba(226,120,110,.28)", side * 21, 1, 4.4, 2.8);
        const x = side * 16.6;
        ball(g, hideLight, x, -8.6, 4.6, 4.4, 0, 0.7);
        if (glad < 0.6) eyes(g, [[x - 1, -8.4]], 2.6, open * (1 - glad), dark);
        else line(g, dark, 1.5, `M${x - 3} -7.4Q${x} -11.4 ${x + 3} -7.4`);
        line(g, rim, 0.9, `M${x - 4} ${-15 - puffs}q4 -2.4 8 0`);
      }
      // The nose is as broad as the whole of it, and flat on the glass.
      at(g, 0, 8, 0, 1 + 0.12 * puffs, () => {
        outlined(g, hideLight, "M0 -11C10 -14 21 -8 20.6 2C20 11.6 9 14 0 9.4C-9 14 -20 11.6 -20.6 2C-21 -8 -10 -14 0 -11Z", 1);
        line(g, hideDark, 0.9, "M0 -4V8.6");
        for (const side of [-1, 1] as const) {
          ball(g, dark, side * 5.4, -6.6, 2.1 * (1 - 0.5 * puffs), 1.3 * (1 - 0.8 * puffs), side * 0.4, 0.5);
          for (const [x, y] of [[8, 0], [13, -2.4], [12.6, 3.6], [7.4, 5.4], [16.6, 1.4]] as const) oval(g, hideDark, side * x, y, 0.85);
        }
      });
      line(g, rim, 1.2, `M-11 ${20.6 - 1.4 * puffs}Q0 ${25.4 - 5 * puffs} 11 ${20.6 - 1.4 * puffs}`);
    });
  };
  /** The child on its stool, on the tips of its toes, and its hand on the glass. */
  const small = (g: Pen, { hand, merry, open, breath }: Record<"hand" | "merry" | "open" | "breath", number>) => {
    for (const [x, late] of [[13, 0], [20, 1]] as const) {
      tube(g, late ? cotton : cottonDark, 5.4, `M${x} -41L${x + 0.6} -24`);
      ball(g, child.skin.skin, x + 2.4, -20.8, 3.4, 1.8, 0.24, 0.7);
    }
    tube(g, cottonDark, 4.6, `M20 -56L${jointOf([20, -56], [7.4, -45.4], UPPER, UPPER, 1)}L7.4 -45.4`);
    ball(g, child.skin.skin, 6.8, -44.4, 2.4, 2.4, 0, 0.7);
    const shirt = `M9.4 -39C8.6 -48 10.6 -56 15 -${59.6 + breath}H22C26.4 -56 26 -46 25.4 -39Z`;
    outlined(g, cotton, shirt);
    within(g, shirt, () => line(g, light ? "#ffe9e2" : wash([255, 224, 214], 1, 0.7), 1.4, "M6 -54H30M6 -49H30M6 -44H30"));
    line(g, rim, 0.9, shirt);
    at(g, 21, -61.4, 0.03 + 0.04 * merry, 1.2, () => head(g, child, { gaze: [0.6, -0.1], open, laughs: merry, brows: 0.8 + merry, isMerry: false }));
    const shoulder: Place = [23.4, -53.4];
    const wrist = reachOf(shoulder, [HANDS[0] - CHILD - 4, HANDS[1] + hand + 1], UPPER * 2);
    const palm: Place = [wrist[0] + 4, wrist[1] - 1];
    tube(g, cotton, 4.8, `M${shoulder}L${jointOf(shoulder, wrist, UPPER, UPPER, 1)}L${wrist}`);
    // The back of a hand, and all five fingers spread.
    const fingers = ([[-1.9, -1.9, -3.4, -6.2], [-0.1, -2.5, -0.4, -8], [1.5, -2.2, 2.7, -7.5], [2.6, -1, 5.6, -5.3], [1.8, 1.5, 5.8, 1.9]] as const).map(([ax, ay, bx, by]) => `M${palm[0] + ax} ${palm[1] + ay}L${palm[0] + bx} ${palm[1] + by}`).join("");
    line(g, rim, 3.6, fingers);
    line(g, rim, 4.8, `M${wrist}L${palm}`);
    ball(g, child.skin.skin, palm[0], palm[1], 3.6, 3.5, 0, 1.2);
    line(g, child.skin.skin, 3.4, `M${wrist[0] + 0.6} ${wrist[1]}L${palm}`);
    line(g, child.skin.skin, 2, fingers);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => within(g, PANE, () => {
          sea(g, [[84, 24], [150, 30], [240, 26]]);
          // Trees that stand with their feet in the water.
          for (const [x, wide, colour] of [[96, 40, pale], [200, 46, near]] as const) {
            fill(g, colour, `M${x - 5} -124L${x - 4} -84H${x + 6}L${x + 7} -124Z`);
            for (const k of [-1, -0.62, -0.26, 0.2, 0.6, 1]) line(g, colour, 3.2 - Math.abs(k), `M${x + k * 3} -88C${x + k * wide * 0.6} -84 ${x + k * wide * 0.92} -52 ${x + k * wide} 0`);
          }
        }));
        // The room: boards, and a wall that is lost towards the words.
        const beside = (colour: string, alpha: number) => {
          const fades = g.createLinearGradient(-190, 0, LEFT, 0);
          for (const [share, much] of [[0, 0], [0.5, 0.55], [1, 1]] as const) fades.addColorStop(share, `rgba(${colour},${much * alpha})`);
          return fades;
        };
        fill(g, beside(light ? "240,214,170" : "196,150,110", light ? 0.34 : 0.13), `M-190 -124H${LEFT}V${SILL}H${RIGHT}V-124H276V0H-190Z`);
        fill(g, beside(light ? "196,150,100" : "124,92,68", 0.8), "M-190 1V-2.6H276V1Z");
        // A small table with a lamp, a picture, and two slippers.
        shine(g, -38, -35, 54);
        outlined(g, woodDark, "M-50 .6L-47 -20H-29L-26 .6H-29.4L-32 -17H-44L-46.6 .6Z", 0.8);
        outlined(g, wood, "M-53 -23H-23V-19H-53Z", 0.9);
        outlined(g, wash(ink.brass, 0.84, 0.7), "M-41 -23V-26H-39V-31H-37V-26H-35V-23Z", 0.7);
        outlined(g, burns ? "#ffe2a0" : wash([236, 206, 150], 0.7, 0.5), "M-48 -31L-43.4 -44H-32.6L-28 -31Z", 0.9);
        outlined(g, wash([246, 240, 226], 1, 0.6), "M-20 -74H6V-54H-20Z", 0.9);
        // A boat, and never anything round over the sea: that would be a sun.
        outlined(g, wash([246, 240, 226], 1, 0.6), "M-6 -70L-6 -63.4H.6Z", 0.6);
        outlined(g, wash([226, 92, 78], 0.8, 0.66), "M-11.4 -63.4H-1.6L-3.4 -60.4H-9.6Z", 0.6);
        line(g, wash(ink.water, 0.9, 0.7), 1, "M-16 -58.6q2.4 -2.4 4.8 0t4.8 0t4.8 0t3.4 -.4");
        for (const x of [-8, 3]) outlined(g, wash(ink.violet, 0.8, 0.66), `M${x} .4Q${x - 0.6} -3.4 ${x + 3} -3.8Q${x + 9} -3 ${x + 9.6} .4Z`, 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        // The hand goes up, and the flipper goes with it.
        const up = (late: number) => -9 * (momentOf(s - late, [2.6], 2.4, 0.9) + 0.8 * momentOf(s - late, [15.6], 1.8, 0.9)) + 5 * momentOf(s - late, [7.2], 1.6, 0.8);
        const puffs = momentOf(s, [BREATHES - 1], 0.9, 0.5);
        const glad = Math.max(momentOf(s, [BREATHES], 2.6, 0.3), momentOf(s, [18], 1, 0.3));
        within(g, PANE, () => {
          behind(g, () => {
            for (const [x, high, late] of [[44, 34, 0], [52, 44, 0.8], [200, 40, 2], [208, 30, 2.8]] as const) blade(g, near, x, SILL + 2, high, 5 * often(5, late), 3.6);
          });
          manatee(g, { lift: up(0.4), puffs, glad, open: blinks(t, 4.6), wag: 4 * often(6), breath: 1.2 * often(8) + 2 * puffs });
          // What it has breathed out goes up beside its face.
          for (let i = 0; i < 22; i++) {
            const late = s - BREATHES - (i % 11) * 0.14;
            if (late <= 0 || late > 3.6) continue;
            bubble(g, FACE[0] + 30 + ((i * 7) % 11) * 2.6 * Math.min(1, 0.3 + late * 0.8) + 2 * Math.sin(late * 4 + i), FACE[1] + 17 + ((i * 5) % 9) - 20 * late - (i % 4) * 3 * late, 1.6 + ((i * 3) % 7) * 0.62, smooth(late / 0.2) * (1 - smooth((late - 2.6) / 1)));
          }
          // The glass itself: one only sees it where it shines.
          fill(g, light ? "rgba(255,255,255,.3)" : "rgba(190,214,240,.07)", "M196 -126H208L176 -12H164ZM190 -126H193L161 -12H158Z");
        });
        // The frame.
        outlined(g, wood, `M${LEFT - 5} -128H${LEFT}V${SILL}H${LEFT - 5}ZM${RIGHT} -128H${RIGHT + 5}V${SILL}H${RIGHT}Z`, 0.9);
        outlined(g, wood, `M${LEFT - 8} ${SILL}H${RIGHT + 8}V${SILL + 4.6}H${LEFT - 8}Z`, 0.9);
        at(g, CHILD, 0, 0, 1, () => {
          outlined(g, woodDark, "M9 -18L4 .6H8L13 -18ZM23 -18L28 .6H24L19 -18Z", 0.8);
          line(g, rim, 3, "M7.6 -7H24.6");
          line(g, woodDark, 1.4, "M7.6 -7H24.6");
          outlined(g, wood, "M5 -22H28Q29 -18.4 27 -17.6H6Q4 -18.4 5 -22Z", 0.9);
          small(g, { hand: up(0), merry: 0.35 + 0.65 * momentOf(s, [BREATHES + 0.4], 3, 0.4), open: blinks(t, 8.8), breath: 0.5 * often(16) });
        });
      },
    },
  };
};
