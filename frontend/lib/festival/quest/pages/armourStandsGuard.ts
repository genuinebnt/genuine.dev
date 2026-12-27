import type { MakeOwnPage } from "../../costume";
import { elbow, jointOf, reachOf } from "../../joints";
import { TAU, seeded, smooth } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { workday, type Place } from "./workday";

/** Where the armour stands, where the spear stands, and where the sleeper has his shoulders. */
const [ARMOUR, SPEAR, SLEEPER] = [28, 53, 77];
/** The middle of the gate they guard. */
const GATE = 192;
/** How long an upper arm is, that of the armour and that of the sleeper, and as long is the lower one. */
const [PLATED, UPPER] = [11.4, 15];
/** Seconds of every twenty: the spear begins to tip over, a hand comes up, and puts it straight. */
const [TIPS, HAND, STRAIGHT] = [6, 9, 10.6];

/** Status: everything is being watched. The armour stands guard at the gate, very straight. Its visor is shut, for there is nobody in it. The one it belongs to lies beside it in the straw, with a pillow, a blanket and a nightcap, and sleeps. */
export const armourStandsGuard: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, inked, round, limb, inside, ground, grass, lantern, burns, pale, near, behind, window: lit, skinOf, hairOf, head, warmEdge } = workday(look);
  const own = skinOf("fair");
  const hair = hairOf([122, 84, 58]);
  const [steel, steelDark, steelLight] = [wash([178, 188, 200], 0.94), wash([134, 146, 162], 0.94), light ? "rgba(255,255,255,.85)" : "rgba(214,226,240,.4)"];
  const [plume, plumeDark, straw, strawDark, wood, iron] = [wash([194, 74, 62], 0.98), wash([156, 54, 50], 0.98), wash([232, 202, 126], 0.96), wash([188, 150, 82], 0.96), wash([166, 122, 82], 0.96), wash([98, 96, 102], 0.96)];
  const [stone, stoneDark, gate, wool, stripe, quilt, quiltDark, patch, linen] = [wash([204, 196, 182], 0.8), wash([170, 162, 152], 0.8), wash([152, 112, 78], 0.9), wash([238, 226, 206], 0.98), wash([104, 136, 176], 0.9), wash([204, 122, 88], 0.98), wash([170, 94, 72], 0.98), wash([236, 200, 132], 0.98), wash([250, 244, 230], 0.98)];

  /** The straw he lies in, and it stands out everywhere. */
  const blades = (seed: number, from: number, to: number, y: number, long: number) => {
    const q = seeded(seed);
    let way = "";
    for (let x = from; x < to; x += 2.6 + 2 * q()) { const a = -0.2 - 2.7 * q(); way += `M${x} ${y - 2 * q()}l${(long * Math.cos(a)).toFixed(1)} ${(long * 0.62 * Math.sin(a)).toFixed(1)}`; }
    return way;
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The town sleeps behind its wall.
          fill(g, pale, "M-330 0V-30H-300V-40L-288 -50L-276 -40V-34H-262V-52L-250 -64L-238 -52V-40H-226V-46L-212 -58L-198 -46V-36H-186V-62H-188L-177 -84L-166 -62H-168V-42H-156V-50L-143 -62L-130 -50V-38H-120V-44L-108 -54L-96 -44V-34H-84V-42L-72 -52L-60 -42V-30L-20 -22Q100 -16 230 -20V0Z");
          let wall = "M-330 0V-26";
          for (let x = -330; x < -40; x += 8) wall += `H${x + 4.4}V-23H${x + 8}V-26`;
          fill(g, near, `${wall}L-34 -20L-20 -10Q90 -6 230 -9V0Z`);
          fill(g, near, "M-226 -20V-36H-222V-33H-218V-36H-214V-33H-210V-36H-206V-20Z");
          fill(g, pale, "M-247 -44V-50H-242V-44ZM-212 -41V-47H-207V-41ZM-110 -36V-41H-105V-36Z");
        });
        ground(g);
        for (const [x, wide, seed] of [[-88, 14, 3], [-22, 12, 8]] as const) grass(g, x, 0.6, wide, seed);

        // The gate, as much of it as there is.
        const [left, right] = [GATE - 33, GATE + 33];
        let top = `M${left} .8V-91`;
        for (let i = 0; i < 4; i++) top += `H${left + i * 18 + 12}${i < 3 ? `V-84H${left + i * 18 + 18}V-91` : ""}`;
        inked(g, stone, `${top}V.8Z`);
        line(g, soft, 0.7, `M${left} -77H${right}M${left + 1} -60h8M${left + 1} -44h6M${left + 1} -28h7M${left + 1} -12h6M${left + 6} -77v17M${left + 4} -44v16M${right - 1} -52h-7M${right - 1} -36h-6M${right - 1} -20h-7M${right - 5} -77v25M${right - 4} -36v16M${GATE - 12} -84v7M${GATE + 8} -84v7`);
        inked(g, stoneDark, `M${GATE - 24} .8V-40Q${GATE - 22} -67 ${GATE} -68Q${GATE + 22} -67 ${GATE + 24} -40V.8Z`);
        const door = `M${GATE - 18.6} .8V-39Q${GATE - 17} -61 ${GATE} -62Q${GATE + 17} -61 ${GATE + 18.6} -39V.8Z`;
        inked(g, gate, door);
        inside(g, door, () => { line(g, soft, 0.8, `M${GATE - 12} 0V-60M${GATE - 6} 0V-62M${GATE} 0V-63M${GATE + 6} 0V-62M${GATE + 12} 0V-60`); line(g, iron, 2, `M${GATE - 19} -14H${GATE + 11}M${GATE - 19} -42H${GATE + 11}`); });
        g.beginPath();
        g.ellipse(GATE + 9, -28, 3, 3.4, 0, 0, TAU);
        g.strokeStyle = iron;
        g.lineWidth = 1.3;
        g.stroke();

        lantern(g, 148);
        // A bed of straw, deeper where his head is.
        inked(g, straw, `M${SLEEPER - 21} .8Q${SLEEPER - 22} -5 ${SLEEPER - 14} -6.4Q${SLEEPER + 10} -6 ${SLEEPER + 34} -4Q${SLEEPER + 50} -4 ${SLEEPER + 55} .8Z`, 0.7);
        line(g, strawDark, 0.8, blades(5, SLEEPER - 20, SLEEPER + 54, -1.4, 6));
        line(g, straw, 1, blades(9, SLEEPER - 22, SLEEPER + 56, 0.4, 7));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // Somebody cannot sleep, and then he can.
          const on = Math.max(smooth((t - 8) / 0.4) * (1 - smooth((t - 25) / 0.4)), smooth((t - 41) / 0.4) * (1 - smooth((t - 52) / 0.4)));
          g.globalAlpha = on;
          fill(g, burns ? lit(inks.lamp, 0.5) : near, "M-144.8 -47.6H-140.6V-42.4H-144.8Z");
          g.globalAlpha = 1;
        });

        /** How far the spear leans: slowly at first, then faster, and then a hand has it. */
        const falls = Math.max(0, Math.min(1, (since - TIPS) / (HAND + 0.5 - TIPS)));
        const pushed = smooth((since - HAND - 0.5) / (STRAIGHT - HAND - 0.5));
        const lean = 0.25 * falls ** 2.2 * (1 - pushed) - 0.03 * momentOf(since, [STRAIGHT], 0.16, 0.2) + 0.006 * often(9);
        const comes = smooth((since - 8) / 1.3) * (1 - smooth((since - STRAIGHT - 0.5) / 1.1));

        // The spear stands on its end, and leans in the glove.
        at(g, SPEAR, 0, lean, 1, () => {
          limb(g, wood, 2, "M0 0V-74");
          inked(g, steel, "M0 -91Q5 -83 3 -76L1.6 -73H-1.6L-3 -76Q-5 -83 0 -91Z");
          line(g, soft, 0.7, "M0 -88V-75");
          line(g, plume, 2, "M-1.8 -72H1.8");
          for (const x of [-1.4, 0.4, 1.8]) line(g, plume, 0.9, `M${x} -71.6q${0.4 + 0.5 * often(18, x)} 2.4 ${x * 0.5} 4.6`);
        });

        // The armour. Nobody is in it, and it stands as nobody else can.
        const creaks = 0.004 * often(9) + 0.012 * falls * (1 - pushed);
        at(g, ARMOUR, 0, creaks, 1, () => {
          for (const side of [-1, 1]) {
            inked(g, side > 0 ? steelDark : steel, `M${side * 1.6 - (side < 0 ? 7 : 0)} -30H${side * 1.6 + (side < 0 ? 0 : 7)}L${side * 5 + 3} -16H${side * 5 - 3}Z`);
            inked(g, side > 0 ? steelDark : steel, `M${side * 5 - 3.2} -15L${side * 5 - 2.6} -3H${side * 5 + 2.6}L${side * 5 + 3.2} -15Z`);
            inked(g, steel, `M${side * 5 - 3} .8V-2.4Q${side * 5} -5 ${side * 5 + 3} -3.4Q${side * 5 + 7.6} -2.4 ${side * 5 + 8.6} .8Z`);
            line(g, soft, 0.6, `M${side * 5 + 3.4} -2.6v3M${side * 5 + 5.6} -1.8v2.4`);
            round(g, steel, side * 5, -15.6, 3.7, 3.3);
          }
          // The arm at its side.
          limb(g, steelDark, 5, "M-12 -48L-15.4 -37");
          limb(g, steel, 4.6, "M-15.4 -37L-13 -26");
          round(g, steel, -15.4, -37, 3.2, 3);
          inked(g, steelDark, "M-16.4 -26.6L-10 -26L-10.4 -21.6Q-13 -19.6 -15.8 -21.6Z", 0.8);
          const plate = "M-12 -53Q0 -58 12 -53C14.6 -46 12.6 -38 9 -34H-9C-12.6 -38 -14.6 -46 -12 -53Z";
          inked(g, steel, plate);
          inside(g, plate, () => { fill(g, steelDark, "M5 -58C9 -48 8 -40 4 -32H16V-58Z"); line(g, steelLight, 1.6, "M-8.6 -50Q-10 -44 -7.4 -38"); line(g, soft, 0.8, "M0 -56V-33"); });
          inked(g, steel, "M-9.6 -35H9.6L12 -26.4Q6 -24.6 .4 -27Q-6 -24.6 -12 -26.4Z");
          line(g, soft, 0.7, "M-10.4 -31.6H10.4M0 -35V-27");
          line(g, edge, 2.6, "M-9.8 -35H9.8");
          line(g, wash(inks.gold, 0.96), 1.3, "M-9.8 -35H9.8");
          // The other arm holds the spear, as well as a glove can that nobody has a hand in.
          const grip = [SPEAR - ARMOUR + 41 * Math.sin(lean) - 0.6, -41 * Math.cos(lean)] as const;
          const wrist = reachOf([12.6, -48.6], [grip[0] - 2.6, grip[1] + 0.8], PLATED * 2);
          const bend = elbow([12.6, -48.6], wrist, PLATED, [-0.3, 1]);
          limb(g, steelDark, 5, `M12.6 -48.6L${bend}`);
          limb(g, steel, 4.6, `M${bend}L${wrist}`);
          round(g, steel, bend[0], bend[1], 3.2, 3);
          for (const side of [-1, 1]) { inked(g, side > 0 ? steelDark : steel, `M${side * 8} -54Q${side * 16} -56.6 ${side * 18.6} -49.4Q${side * 17} -45.6 ${side * 11.4} -46.6Z`); line(g, soft, 0.6, `M${side * 10} -50.6Q${side * 14.6} -52 ${side * 17.6} -48`); }
          inked(g, steelDark, `M${grip[0] - 4.6} ${grip[1] - 2.6}L${grip[0] + 2.6} ${grip[1] - 3.4}Q${grip[0] + 4} ${grip[1]} ${grip[0] + 2.8} ${grip[1] + 3.2}L${grip[0] - 4} ${grip[1] + 3.6}Z`, 0.8);
          line(g, soft, 0.7, `M${grip[0] - 0.6} ${grip[1] - 1}h3.6M${grip[0] - 0.6} ${grip[1] + 1.2}h3.4`);

          // The helmet, with nothing in it.
          at(g, 0, -57, 0.6 * creaks, 1, () => {
            const waves = 1.4 * often(8) + 0.6 * often(19);
            inked(g, plume, `M-1 -17C-4 -22 -10 -24 -16 ${-19 + waves * 0.4}C-22 ${-15 + waves} -21 ${-7 + waves} -24 ${-2 + waves}Q-15 ${-2 + waves} -13 -7Q-12 -13 -5 -14.6Z`);
            line(g, plumeDark, 0.9, `M-5 -18Q-13 -20 -17 ${-13 + waves}M-7 -16.4Q-13 -15 -15.6 ${-8 + waves}`);
            inked(g, steelDark, "M-7 -1.6H7L8.4 3H-8.4Z");
            const helmet = "M-9 -.6C-10.6 -8 -9 -17.4 0 -18C9 -17.4 11 -10 11.6 -6L9 -.6Q0 2 -9 -.6Z";
            inked(g, steel, helmet);
            inside(g, helmet, () => { fill(g, steelDark, "M5 -19C8 -12 7 -6 4 2H14V-19Z"); line(g, steelLight, 1.5, "M-5.6 -13.4Q-7.4 -9 -6.6 -4.6"); });
            line(g, edge, 1.2, "M0 -18.4V-12");
            // The visor is shut. Nobody has to know.
            inked(g, steel, "M-5.4 -11.6Q3 -13.8 9.6 -11.6L16 -5.6L10.4 .2Q3 1.8 -5 -.8Q-8 -6.4 -5.4 -11.6Z");
            fill(g, steelDark, "M-6 -4.6Q4 -3 14.8 -4.8L10.2 -.2Q3 1.2 -4.8 -1.2Z");
            line(g, dark, 1.7, "M-1.4 -8.2Q5 -8.9 11.4 -7.7");
            line(g, soft, 0.8, "M2.6 -3.4v2M5.6 -3.2v2M8.6 -3.4v1.8");
            round(g, wash(inks.gold, 0.96), -5.6, -6.4, 1.6, 1.6, 0, 0.7);
          });
        });

        // The one it belongs to. He has made himself comfortable.
        const breath = 0.5 + 0.5 * often(12);
        const snores = 0.5 + 0.5 * often(12, 1.2);
        at(g, SLEEPER, -4, 0, 1, () => {
          const pillow = "M-29 3.4Q-33 -1 -29.6 -5.4Q-32 -9.4 -27 -10Q-16 -13.4 -5 -10Q-1.6 -9 -3.4 -5Q-1 0 -4 3.6Q-17 5.4 -29 3.4Z";
          inked(g, linen, pillow);
          inside(g, pillow, () => line(g, stripe, 1.1, "M-26 -14V6M-20.6 -14V6M-15.2 -14V6M-9.8 -14V6M-4.4 -14V6"));
          line(g, edge, 0.9, pillow);
          const shoulders = "M-8 -5.4Q-5 -12.6 4 -13.4L16 -13V2H-7Q-10 -2 -8 -5.4Z";
          inked(g, wool, shoulders);
          inside(g, shoulders, () => line(g, stripe, 1.5, "M-4 -14Q-1.6 -4 -3.4 3M2 -15Q4.6 -4 3 3M8 -15Q10.4 -4 9 3"));
          // His head lies back on the pillow, and his mouth is open.
          at(g, -14.6, -11.4 - 0.4 * breath, -0.86 + 0.03 * snores, 1, () => {
            const { x, mouth } = head(g, own, hair, { turn: 0.42, down: 0.4, open: 0, lift: 0.6 + 0.4 * snores, smile: 0.3, blush: 0.4, r: 1.7 });
            oval(g, "#7c332d", x, mouth + 0.7, 1.1 + 0.4 * snores, 0.8 + 1.1 * snores);
            inked(g, hair, `M${x} ${mouth - 1.4}Q${x + 2.4} ${mouth - 2.6} ${x + 5} ${mouth + 0.6}Q${x + 2.6} ${mouth + 0.9} ${x} ${mouth - 0.3}Q${x - 2.6} ${mouth + 0.9} ${x - 5} ${mouth + 0.6}Q${x - 2.4} ${mouth - 2.6} ${x} ${mouth - 1.4}Z`, 0.6);
            inked(g, hair, "M-8.6 -1.6C-8.6 -7 -2 -9.4 7.4 -5.4Q3.6 -5.8 2 -3.8Q-.6 -6 -3.4 -3.4Q-6 -4 -8.6 -1.6Z", 0.7);
            // The nightcap, whose tail hangs down over the pillow.
            const hangs = 0.5 * often(12, 0.8);
            inked(g, stripe, `M-9.6 -3.4C-10.4 -10 -7.4 -15 -9 -17.4C-13 -20.4 -18.6 -17 -21.4 ${-9 + hangs}L-24.6 ${-10.4 + hangs}C-22 -21 -12 -26.6 -4 -21.4C3 -17 7.6 -12 9 -5.8Q0 -9.4 -9.6 -3.4Z`);
            line(g, soft, 0.7, `M-7.6 -14Q-3 -12.6 3.6 -14.6M-11 -19.6Q-9.4 -21.4 -9.6 -23M-17 -16.4Q-18 -18.4 -20 -18.6`);
            line(g, edge, 4.2, "M-9.4 -2.8Q0 -9 8.8 -5.2");
            line(g, linen, 2.8, "M-9.4 -2.8Q0 -9 8.8 -5.2");
            round(g, linen, -23.4, -7.6 + hangs, 2.9, 2.9, 0, 0.8);
            warmEdge(g, 1, 9.2, 9.2, 1);
          });
          // The blanket goes up and down over him, and at its end one sees where his feet are.
          const belly = 13.6 + 3.2 * breath;
          const blanket = `M10 4.2C6 -2 7 ${-belly + 3} 14 ${-belly + 0.6}C19 ${-belly - 0.8} 26 ${-belly + 1.8} 34 -9.4C38 -8.6 41 -13.4 45.4 -13.8C50 -13.6 51 -6 53.4 3.6Q30 5.4 10 4.2Z`;
          inked(g, quilt, blanket);
          inside(g, blanket, () => {
            for (const [x, colour] of [[15, patch], [27, stripe], [38, patch]] as const) fill(g, colour, `M${x} ${-belly * 0.62}L${x + 9} ${-belly * 0.6}L${x + 9.4} -1.4L${x + 0.4} -1.2Z`);
            fill(g, quiltDark, "M0 6V1.4Q28 3.6 56 1V7Z");
            line(g, soft, 0.8, `M15 ${-belly * 0.62}h9v7.4M27 ${-belly * 0.62}h9v7.4M38 ${-belly * 0.62}h9v7.4M25.4 ${-belly}Q26.6 -6 25.6 4M37 -11Q38 -4 37 4M48 -13Q50 -4 49 4`);
          });
          line(g, edge, 0.9, blanket);
          const hem = `M10.6 4C6 -2 7 ${-belly + 3} 14 ${-belly + 0.6}`;
          line(g, edge, 5, hem);
          line(g, linen, 3.4, hem);
          // The arm knows what to do without him: from the shoulder over his head, where he does not feel it.
          const [sx, sy] = mix([5, -8.6], [2, -10.4], comes);
          const shoulder: Place = [sx, sy];
          const rest = [24, -belly + 0.4] as const;
          const shaft = 28;
          const held = [SPEAR + shaft * Math.sin(lean) + 1.6 - SLEEPER, -shaft * Math.cos(lean) + 4] as const;
          const lifted = 3.4 * Math.sin(Math.PI * comes);
          const wish = mix(rest, held, comes);
          const hand = reachOf(shoulder, [wish[0], wish[1] - lifted], UPPER * 2);
          const joint = jointOf(shoulder, hand, UPPER, UPPER, 1);
          limb(g, wool, 5, `M${shoulder}L${joint}L${hand}`);
          // The cuff, across the arm where it is.
          const [[ax, ay], [bx, by]] = [mix(joint, hand, 0.6), mix(joint, hand, 0.7)];
          const long = Math.hypot(bx - ax, by - ay) / 2.4;
          line(g, stripe, 1.4, `M${ax - (by - ay) / long} ${ay + (bx - ax) / long}L${ax + (by - ay) / long} ${ay - (bx - ax) / long}`);
          round(g, own.skin, hand[0], hand[1], 2.8, 2.6);
          for (const spread of [-1, 0.4, 1.8]) limb(g, own.skin, 1, `M${hand[0] + mix([1], [-1.4], comes)[0]} ${hand[1] + spread - 0.8}l${mix([2.6], [-2.2], comes)[0]} ${0.8 * (1 - comes)}`);
        });
        // What one hears of him.
        for (let i = 0; i < 3; i++) {
          const up = (t / 7.5 + i / 3) % 1;
          g.globalAlpha = smooth(up / 0.16) * (1 - smooth((up - 0.7) / 0.3));
          at(g, SLEEPER + 1 + 27 * up + 1.6 * Math.sin(up * 9), -26 - 40 * up, 0.12, 0.6 + 0.6 * up, () => line(g, edge, 1.7, "M-3.4 -4H3.2L-3.4 4H3.4"));
          g.globalAlpha = 1;
        }
        // Some of the straw lies over him.
        line(g, straw, 1.1, blades(21, SLEEPER - 24, SLEEPER + 52, 0.6, 5.6));
        line(g, strawDark, 0.7, blades(27, SLEEPER - 20, SLEEPER + 48, 0.8, 4.4));
      },
    },
  };
};
