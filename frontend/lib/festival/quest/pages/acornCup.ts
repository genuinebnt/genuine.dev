import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { workday } from "./workday";

/** Where the ogre sits, where the pixie stands, how high the table is, and where the lantern is on it. */
const [OGRE, PIXIE, TABLE, LANTERN] = [8, 80, -25, 106];
/** Seconds of every twenty: they drink to each other from the first to the second, and that is when the foam goes over. */
const [LIFTS, CLINKS] = [16.2, 18.8];
/** Where the ogre's hand is: at the mug, held out flat and a hand's breadth away from the pixie, and at the mug again. */
const HAND = waypoints([[0, 40, -40], [1.4, 37, -37], [3.4, 37, -37], [4.6, 48.4, -43], [5.2, 49, -40.4], [5.8, 48.4, -43.4], [6.4, 49, -40.4], [7, 48.4, -43.4], [7.6, 49, -40.4], [8.2, 48.4, -43], [9.6, 37, -37], [LIFTS, 37, -37], [17.8, 42, -51], [CLINKS, 52, -49], [19.3, 48, -47], [20, 40, -40]]);

/** How long his upper arm is, and as long is the lower one. */
const UPPER = 19.5;
/** The same of the pixie. */
const SMALL = 5.3;
/** A window in a hollow tree, round its middle. Never a circle: a warm round light would be a sun. */
const windowAt = (x: number, y: number, r: number) => `M${x - r} ${y + r}V${y}Q${x - r} ${y - r} ${x} ${y - r}T${x + r} ${y}V${y + r}Z`;

/** Guestbook: whoever comes gets something to drink. The ogre has a mug like a barrel and the pixie an acorn cup. Clink, and all the foam has gone over the pixie. */
export const acornCup: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, white, inked, round, limb, inside, ground, grass, lantern, burns, pale, near, behind, window: lit, skinOf, hairOf, head, warmEdge } = workday(look);
  const [hide, hideDark, lip] = [wash([188, 178, 172], 0.96), wash([158, 148, 144], 0.96), wash([196, 146, 122], 0.96)];
  const [shirt, shirtDark, leather, stave, staveDark, hoop] = [wash([142, 154, 112], 0.94), wash([116, 128, 90], 0.94), wash([112, 82, 62], 0.96), wash([196, 148, 96], 0.98), wash([158, 112, 70], 0.98), wash([118, 124, 134], 0.98)];
  const [plank, plankDark, acorn, cap] = [wash([190, 148, 102], 0.96), wash([150, 112, 76], 0.96), wash([206, 160, 92], 0.98), wash([140, 100, 64], 0.98)];
  const [foam, foamDark] = [light ? "#fffaf0" : "#cbc3b4", light ? "#eadfc8" : "#a89f90"];
  const own = skinOf("light");
  const [petal, petalDark, hair] = [wash([194, 92, 110], 0.96), wash([160, 70, 92], 0.96), hairOf([206, 120, 60])];
  const shade = light ? "rgba(84,62,44,.18)" : "rgba(0,0,0,.4)";

  /** Foam: `heaps` are round things that belong together. */
  const froth = (g: Pen, heaps: readonly (readonly [x: number, y: number, r: number])[], much: number) => {
    if (much <= 0.03) return;
    for (const [x, y, r] of heaps) oval(g, edge, x, y, r * much + 0.9);
    for (const [x, y, r] of heaps) oval(g, foam, x, y, r * much);
    for (const [x, y, r] of heaps) line(g, foamDark, 0.7, `M${x - 0.3 * r} ${y + 0.5 * r * much}q${0.4 * r} ${0.2 * r} ${0.7 * r} ${-0.3 * r}`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The edge of the wood. Two of its trees are lived in.
          const trees = [[-262, 62, 13], [-238, 74, 15], [-204, 66, 14], [-178, 74, 14], [-60, 58, 12], [150, 52, 12], [176, 64, 15], [204, 58, 13]] as const;
          for (const [x, high, r] of trees) {
            line(g, pale, 3, `M${x} 0V${-high + r}`);
            fill(g, pale, `M${x - r} ${-high + r * 1.4}C${x - r * 1.5} ${-high + r * 0.5} ${x - r} ${-high - r * 0.5} ${x - r * 0.2} ${-high - r * 0.6}C${x + r * 0.9} ${-high - r * 0.8} ${x + r * 1.5} ${-high + r * 0.4} ${x + r} ${-high + r * 1.4}Q${x} ${-high + r * 2} ${x - r} ${-high + r * 1.4}Z`);
          }
          for (const [x, s] of [[-140, 1], [-92, 0.86]] as const) at(g, x, 0, 0, s, () => fill(g, near, "M-15 0Q-9 -6 -10 -22Q-12 -38 -20 -46L-16 -48Q-10 -42 -7 -44Q-6 -52 -9 -60L-5 -61Q-2 -52 0 -52Q4 -56 5 -66L9 -65Q8 -54 8 -46Q12 -46 18 -54L21 -51Q13 -40 11 -30Q9 -8 16 0Z"));
          fill(g, near, "M-330 0V-6Q-160 -10 0 -6Q120 -4 230 -7V0Z");
          fill(g, pale, windowAt(-140, -28, 4.4) + windowAt(-92, -24, 3.8));
          if (burns) fill(g, lit(inks.lamp, 0.3), windowAt(-92, -24, 3));
        });
        ground(g);
        for (const [x, wide, seed] of [[-70, 14, 3], [128, 14, 5]] as const) grass(g, x, 0.6, wide, seed);
        // What he sits on, and his legs under the table.
        inked(g, plankDark, `M${OGRE - 27} .8L${OGRE - 25} -14H${OGRE + 25}L${OGRE + 27} .8Z`);
        for (const x of [-15, 15]) { limb(g, shirtDark, 11, `M${OGRE + x * 0.8} -16L${OGRE + x} -7`); inked(g, leather, `M${OGRE + x - 8} .8Q${OGRE + x - 9} -8 ${OGRE + x} -8Q${OGRE + x + 9} -8 ${OGRE + x + 8} .8Z`); }
        lantern(g, LANTERN, TABLE - 1.4);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // Somebody comes home, and later goes to bed.
          const isHome = smooth((t - 12) / 0.6) * (1 - smooth((t - 44) / 0.6));
          if (isHome > 0.02 && burns) { g.globalAlpha = isHome; fill(g, lit(inks.lamp, 0.62), windowAt(-140, -28, 3.6)); g.globalAlpha = 1; }
          // By day it is somebody who looks out.
          if (!burns) fill(g, near, `M-143 -24.6V${-25 - 4 * isHome}Q-140 ${-26 - 5.4 * isHome} -137 ${-25 - 4 * isHome}V-24.6Z`);
          line(g, near, 0.8, "M-140 -32V-24M-144 -28H-136");
        });

        const [handX, handY] = HAND(since);
        const holds = since < 1.5 || since > 9.6;
        const [mugX, mugY] = holds ? [handX - 1, handY + 12] : [36, TABLE];
        const sorry = smooth(since < 10 ? 1 - (since - 8.6) / 1 : (since - CLINKS - 0.1) / 0.3);
        const pours = smooth((since - CLINKS) / 0.5);
        const breath = 0.7 * often(12);
        const dabs = momentOf(since, [5.2, 6.4, 7.6], 0.1, 0.24);
        const cheer = momentOf(since, [LIFTS + 0.4], 1.9, 0.5);

        // The ogre, as far as he is over the table.
        at(g, OGRE, 0, 0, 1, () => {
          const body = `M-23 -16C-29 -30 -28 -52 -19 -${58 - breath}Q-8 -64 4 -63.4Q18 -62 23 -${54 - breath}C30 -44 28 -28 23 -16Z`;
          inked(g, shirt, body);
          inside(g, body, () => { fill(g, shirtDark, "M14 -64C16 -46 18 -30 14 -14H32V-60Z"); line(g, soft, 0.8, "M-14 -50Q-17 -36 -14 -26M3 -48V-30M3 -44l3 1M3 -38l3 1"); });
          at(g, 2 + 0.03 * (handX - 34), -65.8 + breath * 1.2 - 1.4 * cheer, 0.03 * often(9) + 0.05 * sorry, 1, () => {
            const looks = 1.5;
            for (const side of [-1, 1]) at(g, side * 13.4, 0, side * (0.1 + 0.34 * sorry), 1, () => { inked(g, hideDark, `M${side * -3} -4.6Q${side * 5} -8.4 ${side * 9.6} -5.4Q${side * 7} 1.6 ${side * -2} 4Z`); });
            inked(g, hide, "M-14.6 1C-15.6 -11 -11 -20.4 0 -20.4C11 -20.4 15.6 -11 14.6 1C14 10.4 8 14.4 0 14.4C-8 14.4 -14 10.4 -14.6 1Z");
            fill(g, hideDark, "M9 -17C11 -8 11.6 4 7 13.4Q13.6 10.6 14.4 1C15 -8 13 -14 9 -17Z");
            // Three hairs, combed.
            line(g, edge, 1.1, "M-3 -20Q-5 -24.4 -10 -23.6M.6 -20.4Q0 -25.6 -5 -26.4M4 -20Q4.6 -24.4 1 -27");
            for (const x of [-5, 6.6]) {
              const open = blinks(t, 8.8) * blinks(t, 15.2) * (1 - 0.8 * cheer);
              if (open < 0.3) { line(g, dark, 1, `M${x - 2.6} -4.6q2.6 -2.4 5.2 0`); continue; }
              oval(g, light ? "#fffaf0" : "#d8cfbe", x, -5, 2.9, 3 * open);
              oval(g, dark, x + looks * 0.8, -4.2, 1.5, 1.7 * open);
              oval(g, "#ffffff", x + looks * 0.8 - 0.4, -4.8, 0.45);
            }
            // One brow over both of his eyes: it goes up in the middle when he is sorry.
            line(g, edge, 2, `M-9.6 ${-9.6 + 1.6 * sorry}Q-3 ${-12 - 1.6 * sorry} .8 ${-10.6 - 2.4 * sorry}Q6 ${-12 - 1.6 * sorry} 12 ${-9.4 + 1.6 * sorry}`);
            inked(g, hide, "M-1 -3Q-4 3.4 -2.4 4.6Q1 6.6 4.8 4.6Q6 3 3.4 -3", 0.8);
            line(g, dark, 1.1, `M-6.6 ${8.8 + 0.8 * sorry}Q1 ${8.6 + 7 * (1 - sorry)} 9 ${8.4 + 0.8 * sorry}`);
            for (const [x, lean] of [[-4.6, -0.2], [7, 0.2]] as const) at(g, x, 9.8, lean, 1, () => inked(g, white, "M-1.3 .6L0 -3.6L1.3 .6Z", 0.6));
            oval(g, `rgba(214,110,90,${0.3 + 0.2 * sorry})`, -9, 3.6, 2.6, 1.7);
            oval(g, `rgba(214,110,90,${0.3 + 0.2 * sorry})`, 11, 3.6, 2, 1.7);
            line(g, lip, 0.8, "M-1 12.2H3.6");
          });
        });

        // The table.
        for (const x of [-26, 112]) inked(g, plankDark, `M${x - 3} ${TABLE + 4}L${x - 5} .8H${x + 3}L${x + 4} ${TABLE + 4}Z`);
        inked(g, plank, `M-40 ${TABLE - 2}Q40 ${TABLE - 3.4} 126 ${TABLE - 2}L127 ${TABLE + 4}Q40 ${TABLE + 5} -41 ${TABLE + 4}Z`);
        line(g, soft, 0.7, `M-30 ${TABLE + 1.4}Q0 ${TABLE + 0.2} 24 ${TABLE + 1.4}M44 ${TABLE + 1.6}Q70 ${TABLE + 0.4} 92 ${TABLE + 1.4}`);
        // His other hand lies on it.
        limb(g, shirtDark, 12, `M${OGRE - 19} ${-52 + breath}Q${OGRE - 42} -43 ${OGRE - 27} -32.4`);
        inked(g, hide, `M${OGRE - 28} ${TABLE - 3}Q${OGRE - 29} ${TABLE - 10} ${OGRE - 20} ${TABLE - 9.6}Q${OGRE - 11} ${TABLE - 8.6} ${OGRE - 11} ${TABLE - 2.4}Z`);
        line(g, soft, 0.8, `M${OGRE - 17} ${TABLE - 3}v-3M${OGRE - 21.6} ${TABLE - 3}v-3.4`);

        // His mug, and what foam there is left in it: it comes back by itself, as it does.
        const full = since < CLINKS ? smooth((since - 9) / 6) : 1 - pours;
        const tips = 0.3 * momentOf(since, [CLINKS - 0.1], 0.5, 0.2);
        oval(g, shade, mugX, TABLE - 1.6, 11, 1.3);
        at(g, mugX, mugY - 1.8, tips, 1, () => {
          line(g, edge, 4.2, "M-9 -17Q-17 -17 -16 -9.6Q-15.4 -4.4 -9 -4.6");
          line(g, staveDark, 2.4, "M-9 -17Q-17 -17 -16 -9.6Q-15.4 -4.4 -9 -4.6");
          froth(g, [[-6, -22.6, 3], [6, -22.6, 3], [-2.4, -24.6, 3.6], [2.6, -24.8, 3.4]], 0.3 + 0.7 * full);
          const mug = "M-10 0Q-12 -11 -9.6 -22.4H9.6Q12 -11 10 0Q0 1.6 -10 0Z";
          inked(g, stave, mug);
          inside(g, mug, () => { fill(g, staveDark, "M5 -24Q8 -11 5 2H14V-24Z"); line(g, soft, 0.7, "M-5.4 -22Q-6.6 -11 -5.4 1M0 -22V1M5.4 -22Q6.6 -11 5.4 1"); line(g, edge, 3.4, "M-12 -17.4Q0 -15.8 12 -17.4M-12 -4.6Q0 -3 12 -4.6"); line(g, hoop, 2, "M-12 -17.4Q0 -15.8 12 -17.4M-12 -4.6Q0 -3 12 -4.6"); });
          line(g, edge, 0.9, mug);
        });

        // The pixie on the table, who is not much higher than the mug.
        const wipes = momentOf(since, [1.6], 2.4, 0.4);
        const covered = since < CLINKS + 0.35 ? 1 - smooth((since - 5) / 3) : smooth((since - CLINKS - 0.35) / 0.25);
        const eyesFree = since < CLINKS ? smooth((since - 3.2) / 0.8) : 1 - smooth((since - CLINKS - 0.35) / 0.2);
        const laughs = momentOf(since, [4], 4.6, 0.5);
        const lifted = momentOf(since, [LIFTS + 0.5], 2.1, 0.5);
        const shaken = laughs * Math.abs(often(130)) * 0.8;
        oval(g, shade, PIXIE, TABLE - 1.8, 9, 1.2);
        at(g, PIXIE, TABLE - 2 - 1.2 * lifted, 0.02 * often(11) - 0.06 * dabs, 1.18, () => {
          for (const side of [-1, 1]) at(g, side * 1.6, -11, side * (0.1 + 0.14 * Math.abs(often(side > 0 ? 64 : 61))), 1, () => {
            g.scale(side, 1);
            inked(g, light ? "rgba(196,220,226,.7)" : "rgba(120,146,156,.6)", "M0 0C5 -9 12 -10 13.6 -6C14 -1 7 1.6 0 1.4ZM0 1.2C6 1 10 4 9 6.6C6 8.6 1.6 5 0 2Z", 0.6);
          });
          for (const x of [-2, 2.2]) { line(g, edge, 2.6, `M${x} -5V-1`); line(g, own.shade, 1.2, `M${x} -5V-1`); oval(g, leather, x + 0.4, -0.4, 1.8, 1); }
          inked(g, petal, "M-3 -13H3C5 -10 7 -7 6.6 -4L4.4 -5.4L2.2 -3.4L0 -5.2L-2.2 -3.4L-4.4 -5.4L-6.6 -4C-7 -7 -5 -10 -3 -13Z", 0.7);
          line(g, petalDark, 0.7, "M-1.4 -11Q-3 -8 -2.6 -5M1.4 -11Q3 -8 2.6 -5");
          at(g, 0, -17.6 - shaken * 0.4, -0.1 - 0.06 * laughs + 0.05 * often(16), 0.72, () => {
            inked(g, hair, "M-9.4 -2C-11 -12 9 -13.6 10 -2Q12 6 8 9Q0 5 -8 9Q-12 6 -9.4 -2Z");
            for (const side of [-1, 1]) inked(g, own.skin, `M${side * 7.6} -1Q${side * 13} -5.4 ${side * 15.4} -9Q${side * 14.6} 0 ${side * 8} 3.4Z`, 0.8);
            head(g, own, hair, { turn: -0.5, down: -0.4, open: Math.min(eyesFree, 1 - laughs) * blinks(t, 12.4), lift: 0.6 + 0.6 * laughs, smile: 1, blush: 0.3 + 0.3 * laughs, r: 1.7 });
            if (laughs > 0.1) oval(g, "#7c332d", -2.6, 5.4, 2.6 * laughs, 2.4 * laughs);
            inked(g, hair, "M-8.6 -3C-7 -11.4 5 -13.4 9 -4Q9.8 0 9 2Q5 -5.4 -1 -6.4Q-5 -6 -8.6 -3Z", 0.8);
            line(g, wash(inks.leaf, 0.96), 1.3, "M1 -10Q2 -14 5.6 -16");
            inked(g, wash(inks.leaf, 0.96), "M4 -14.6Q6 -20 11.4 -18.6Q9.6 -14 4 -14.6Z", 0.7);
            // Hat, hair, eyes: everything is foam. The rest of it runs down.
            const run = 2.4 * smooth(since < 8 ? since / 6 : 0);
            froth(g, [[-7, -7 + run, 3.6], [8, -5 + run, 3.8], [4.6, -11 + run, 4.4], [-2.4, -12 + run, 5.2], [9.4, 1.4 + 1.6 * run, 2.2]], covered);
            froth(g, [[-3.4, 2.4 + 0.6 * run, 1.7]], covered);
            warmEdge(g, 1, 9.2, 9.2, 0);
          });
          // One hand has the cup, and both wipe.
          const cupAt = mix([-8.6, -8.4], [-12, -16.6], lifted);
          const cup = mix(cupAt, [-8.6, -4], wipes);
          const handAt = mix(cupAt, [-4.6, -17.6 + 0.8 * often(90)], wipes);
          const other = mix([5.6 - 3 * laughs, -6 - 2 * laughs], [2.4, -17.6 - 0.8 * often(90)], wipes);
          for (const [side, hand] of [[-1, handAt], [1, other]] as const) {
            const arm = `M${side * 3} -11.6L${elbow([side * 3, -11.6], [hand[0], hand[1]], SMALL, [side, 0.6])}L${hand}`;
            line(g, edge, 2.8, arm);
            line(g, own.skin, 1.5, arm);
          }
          at(g, cup[0] - 1.4, cup[1] + (wipes > 0.5 ? 0.6 : 0), -0.1 + 0.2 * lifted, 1, () => {
            inked(g, acorn, "M-3 -2.6Q-3 2.4 0 3.4Q3 2.4 3 -2.6Z", 0.7);
            inked(g, cap, "M-3.6 -2.2Q0 -3.4 3.6 -2.2L3.2 -.6Q0 -1.6 -3.2 -.6Z", 0.6);
          });
        });

        // All the foam goes over at once, in one high arc.
        const flies = (since - CLINKS) / 0.42;
        if (flies > 0 && flies < 1) {
          const heaps = [[0, 3.4], [0.16, 4.6], [0.32, 4], [0.5, 2.6]].map(([late, r]) => { const k = Math.max(0, Math.min(1, flies * 1.5 - late)); return [60 + 20 * k, -66 - 26 * k * (1 - k) + 16 * k, 1.25 * r * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, k + 0.2)))] as const; });
          froth(g, heaps, 1);
        }

        // The arm that does all this comes from the shoulder, beside the head.
        const [shoulderX, shoulderY] = [OGRE + 21, -51 + breath];
        const [x, y] = [handX - shoulderX, handY - shoulderY];
        const far = Math.hypot(x, y);
        // The elbow hangs down, and rests on the table when the hand is near.
        const bends = Math.sqrt(Math.max(0, UPPER ** 2 - (far / 2) ** 2)) / far;
        const [elbowX, elbowY] = [shoulderX + x / 2 - y * bends, shoulderY + y / 2 + x * bends];
        const cuff = mix([elbowX, elbowY], [handX, handY], 0.62);
        limb(g, hide, 7.6, `M${cuff[0]} ${cuff[1]}L${handX} ${handY}`);
        limb(g, shirt, 12, `M${shoulderX} ${shoulderY}Q${mix([shoulderX], [elbowX], 0.5)[0] - 1} ${mix([shoulderY], [elbowY], 0.5)[0]} ${elbowX} ${elbowY}L${cuff[0]} ${cuff[1]}`);
        const points = holds ? 0 : smooth((since - 1.5) / 0.5) * (1 - smooth((since - 9) / 0.5));
        // An open hand, its palm up: he is so sorry.
        const fingers = [[-2.6, -5.4], [-1, -2.2], [0.8, 0.8], [2.4, 3.6]] as const;
        if (points > 0.3) {
          limb(g, hide, 3.4, `M${handX - 2} ${handY - 2.4}Q${handX - 1} ${handY - 5 - 2 * points} ${handX + 3 * points} ${handY - 5 - 3.6 * points}`);
          for (const [from, to] of fingers) limb(g, hide, 2.8, `M${handX + 2} ${handY + from}L${handX + 4 + 6.6 * points - 0.16 * to * to * points} ${handY + mix([from], [to], points)[0]}`);
        }
        round(g, hide, handX, handY, 6.2, 5.6 - 0.8 * points);
        if (points < 0.5) line(g, soft, 0.8, `M${handX - 1} ${handY + 3}q3 1 5 -1M${handX} ${handY - 0.4}q3 .8 5 -.6M${handX} ${handY - 3}q2.6 .4 4 -.6`);
        else for (const [from, to] of fingers) line(g, hide, 1.9, `M${handX + 2} ${handY + from}L${handX + 7} ${handY + (from + to) / 2}`);
      },
    },
  };
};
