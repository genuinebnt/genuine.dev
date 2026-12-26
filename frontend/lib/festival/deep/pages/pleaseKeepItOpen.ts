import type { MakeOwnPage } from "../../costume";
import { flowing, tapered } from "../../flowing";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { seabed } from "./seabed";

/** Where the jaws of the shark meet, and how far they are open: the upper one looks up to the ceiling, the lower one is something to stand on. */
const HINGE: Place = [112, -44];
/** The eight teeth above, from the front to the back, five of which are done. */
const TEETH = Array.from({ length: 8 }, (_, i) => i);
const DONE = 5;
/** Seconds of every twenty at which the next tooth is white, and when the shark takes a mouthful. */
const [SHINES, DRINKS] = [[3.6, 7.6, 11.6], 13.6] as const;
/** Where the shrimp stands on the lower jaw: at the sixth tooth, at the seventh and at the eighth, and on the edge while the shark drinks. */
const STANDS = waypoints([[0, 72, 0], [4, 72, 0], [5, 77, 0], [8, 77, 0], [9, 82, 0], [12.2, 82, 0], [13.2, 60, 0], [17.6, 60, 0], [18.8, 72, 0]]);
/** Where the mug stands on its fin while it waits, and where it is while the shark drinks. */
const MUG: [Place, Place] = [[112, -10.6], [103, -23]];
/** How large the shrimp is. */
const SMALL = 0.86;

/** Changelog: the shark is having its teeth done. Its mouth has been open for an hour; five are white already. Please keep it open. */
export const pleaseKeepItOpen: MakeOwnPage = (look) => {
  const { light, wash, rim, soft, outlined, ball, within, sea, bed, pebbles, bubble, starfish, shine, burns, pale, near, behind, dark, ...ink } = seabed(look);
  const [hide, hideMid, hideDark, belly] = [wash([126, 156, 182], 0.84, 0.72), wash([108, 139, 168], 0.87, 0.65), wash([84, 116, 148], 0.9, 0.56), wash([238, 244, 246], 0.98, 0.8)];
  const [gum, throat] = [wash([226, 128, 128], 0.84, 0.7), wash([150, 66, 78], 0.92, 0.7)];
  const [shell, shellDark, apron] = [wash([240, 128, 104], 0.94, 0.86), wash([200, 84, 74], 0.94, 0.68), light ? "#ffffff" : wash([234, 240, 246], 1, 0.9)];
  const [white, yellow] = [light ? "#ffffff" : wash([240, 246, 250], 1, 0.96), wash([222, 186, 96], 0.86, 0.74)];

  /** How high the upper jaw is over the hinge line at x, `gape` being how far the mouth is open. */
  const upper = (x: number, gape: number) => HINGE[1] - 2 - (HINGE[0] - x) * (0.1 + 0.52 * gape) + ((HINGE[0] - x) / 62) ** 2 * 6;
  const lower = (x: number, gape: number) => HINGE[1] + 2 + (HINGE[0] - x) * (0.16 + 0.16 * gape) - ((HINGE[0] - x) / 62) ** 2 * 4;

  /** The shark, seen from the side: large, round, and very good. */
  const shark = (g: Pen, { gape, up, open, wag, breath, whites }: { gape: number; up: number; open: number; wag: number; breath: number; whites: readonly number[] }) => {
    // What one sees of the inside of the mouth.
    const lips = (jaw: typeof upper, from: number, to: number) => Array.from({ length: 9 }, (_, i): Place => { const x = from + ((to - from) * i) / 8; return [x, jaw(x, gape)]; });
    outlined(g, throat, `${flowing(lips(upper, 60, HINGE[0]))}${flowing(lips(lower, HINGE[0], 62)).replace("M", "L")}Q${66 + 18 * gape} ${(upper(60, gape) + lower(62, gape)) / 2} 60 ${upper(60, gape)}Z`, 0.9);
    line(g, gum, 5, flowing(lips((x, k) => lower(x, k) - 1.4, 60, 106)));
    outlined(g, hideDark, `M196 ${-24 + wag * 0.4}C202 ${-34 + wag} 210 ${-48 + wag} 219 ${-55 + wag}C214 ${-40 + wag} 211 ${-28 + wag} 219 ${-6 + wag}C210 ${-7 + wag} 203 ${-10 + wag} 196 ${-14 + wag * 0.4}Z`);
    outlined(g, hideDark, "M146 -72C152 -86 164 -94 174 -95C170 -84 170 -76 172 -66Z");
    const [ux, uy, lx, ly] = [48, upper(52, gape), 51, lower(54, gape)];
    const body = `M${ux} ${uy + 1}C${ux - 5} ${uy - 5} ${ux + 1} ${uy - 13} ${ux + 12} ${uy - 13}C${ux + 34} ${uy - 15 * (0.5 + 0.5 * gape)} 98 -${74 + breath} 122 -${76 + breath}C156 -${78 + breath} 182 -44 200 ${-24 + wag * 0.4}C202 -20 202 -16 198 ${-13 + wag * 0.3}C176 -4 150 .6 122 .4C98 .4 80 -8 ${lx + 12} ${ly + 11}C${lx + 2} ${ly + 9} ${lx - 4} ${ly + 5} ${lx} ${ly}`;
    const jawIn = `${flowing(lips(lower, 54, HINGE[0])).replace("M", "L")}${flowing(lips(upper, HINGE[0], 52)).replace("M", "L")}Z`;
    outlined(g, hide, body + jawIn, 1);
    within(g, body + jawIn, () => {
      fill(g, belly, `M40 ${ly - 6}C66 ${ly + 6} 84 -30 116 -26C150 -22 180 -16 204 -16V6H40Z`);
      line(g, hideDark, 1.3, `M128 -50q-3 8 0 17M134 -51q-3 8 0 18M140 -51q-3 8 0 18M146 -50q-3 8 0 17`);
    });
    line(g, rim, 1, body + jawIn);
    // Teeth: five are done.
    const tooth = (x: number, y: number, side: 1 | -1, colour: string, s = 1) => outlined(g, colour, `M${x - 2.9 * s} ${y}C${x - 2.9 * s} ${y + side * 4 * s} ${x - 1.7 * s} ${y + side * 6 * s} ${x} ${y + side * 6 * s}C${x + 1.7 * s} ${y + side * 6 * s} ${x + 2.9 * s} ${y + side * 4 * s} ${x + 2.9 * s} ${y}Z`, 0.7);
    for (const i of TEETH) {
      const x = 57 + i * 6.2;
      const y = upper(x, gape) - 0.4;
      tooth(x, y, 1, yellow, 1.1 - i * 0.03);
      if (whites[i] > 0.02) { g.globalAlpha = whites[i]; tooth(x, y, 1, white, 1.1 - i * 0.03); g.globalAlpha = 1; }
    }
    for (let i = 0; i < 7; i++) tooth(60 + i * 6.4, lower(60 + i * 6.4, gape) + 0.6, -1, white, 0.72);
    // The eye that looks at the ceiling, and a brow that bears it.
    const [ex, ey] = [104, upper(80, gape) * 0.6 - 27.6];
    ball(g, "#ffffff", ex, ey, 5.4, 5.8, 0, 0.8);
    eyes(g, [[ex - 1.2, ey - 2.6 * up]], 2.5, open, dark);
    line(g, rim, 1.2, `M${ex - 7} ${ey - 8.6}Q${ex - 1} ${ey - 12.4} ${ex + 6} ${ey - 8}`);
    oval(g, hideDark, ux + 8, uy - 7, 1.4, 1);
    // A paper bib on a chain: one does not want anything on one's chest.
    line(g, rim, 0.8, "M84 -13Q100 -24 118 -22");
    outlined(g, apron, "M75 -15Q92 -15.6 105 -10L101 .4Q86 -3 72 -1.6Z", 0.8);
    line(g, soft, 0.7, "M78 -11.6Q91 -12 101 -7.6M76.6 -7.6Q89 -8.2 100 -4");
  };
  /** The shrimp, 27 high, in an apron. `reach` is where the brush is. */
  const shrimp = (g: Pen, x: number, y: number, brush: Place, { open, waits, step }: { open: number; waits: number; step: number }) => {
    const hold: Place = [x + 9 - 3 * waits, y - 19 + 6 * waits];
    // Its back is bent, as everybody's is in that trade.
    const spine: Place[] = [[x + 1, y - 22], [x - 4.4, y - 18], [x - 6.4, y - 12], [x - 5, y - 6], [x - 1.6, y - 3], [x + 2.4, y - 2.6]];
    for (const [dx, late] of [[-3.4, 0], [-0.4, 2], [2.4, 4]] as const) line(g, shellDark, 1.1, `M${x + dx - 1} ${y - 5}L${x + dx + 1.4 + Math.sin(step + late)} ${y + 0.4}`);
    outlined(g, shell, tapered(spine, (k) => 4.6 - 2.8 * k), 0.8);
    line(g, shellDark, 0.8, `M${x - 7.4} ${y - 18}L${x - 1.6} ${y - 16}M${x - 9.4} ${y - 12.6}L${x - 3.4} ${y - 11.6}M${x - 8} ${y - 7}L${x - 3} ${y - 8}`);
    outlined(g, shellDark, `M${x + 1.4} ${y - 4.6}L${x + 7} ${y - 6}L${x + 6} ${y - 2.6}L${x + 7.4} ${y + 0.4}L${x + 1.4} ${y - 1}Z`, 0.6);
    outlined(g, apron, `M${x - 1} ${y - 18.6}L${x + 4.4} ${y - 18}Q${x + 6} ${y - 10} ${x + 4.6} ${y - 5}L${x - 2.4} ${y - 5.6}Q${x - 3.6} ${y - 12} ${x - 1} ${y - 18.6}Z`, 0.7);
    line(g, soft, 0.6, `M${x - 0.4} ${y - 10}h3.8`);
    outlined(g, shell, `M${x - 3.6} ${y - 21}C${x - 4} ${y - 27} ${x + 3} ${y - 28.6} ${x + 7} ${y - 25}L${x + 10.4} ${y - 23.6}L${x + 6.6} ${y - 21.6}C${x + 3.6} ${y - 19} ${x - 2} ${y - 18.6} ${x - 3.6} ${y - 21}Z`, 0.8);
    line(g, shellDark, 0.6, `M${x + 8} ${y - 24.6}Q${x + 6} ${y - 34} ${x - 3} ${y - 35}M${x + 8} ${y - 23}Q${x + 14} ${y - 28} ${x + 13} ${y - 33}`);
    ball(g, "#ffffff", x + 3.4, y - 24.4, 2, 2, 0, 0.6);
    eyes(g, [[x + 3.9, y - 24.6]], 1.1, open, dark);
    ball(g, burns ? "#fff0c4" : wash(ink.brass, 0.8, 0.7), x + 4.6, y - 28.4, 1.5, 1.5, 0, 0.6);
    // Two arms: one for the brush, one for the hip.
    line(g, rim, 2.8, `M${x + 1} ${y - 15}L${x + 4.6 - 9 * waits} ${y - 11}L${x + 1 - 2 * waits} ${y - 9}`);
    line(g, shell, 1.5, `M${x + 1} ${y - 15}L${x + 4.6 - 9 * waits} ${y - 11}L${x + 1 - 2 * waits} ${y - 9}`);
    line(g, rim, 2.4, `M${hold}L${brush}`);
    line(g, wash(ink.water, 0.94, 0.86), 1.2, `M${hold}L${brush}`);
    const turn = Math.atan2(brush[1] - hold[1], brush[0] - hold[0]);
    at(g, brush[0], brush[1], turn, 1, () => outlined(g, white, "M-3.4 -.6H1.6V-3.6H-3.4Z", 0.6));
    line(g, rim, 2.9, `M${x + 2} ${y - 16}L${x + 7} ${y - 13.6}L${hold}`);
    line(g, shell, 1.6, `M${x + 2} ${y - 16}L${x + 7} ${y - 13.6}L${hold}`);
    ball(g, shell, hold[0], hold[1], 1.9, 1.9, 0, 0.6);
  };
  /** Whoever is next: nothing but outlines. */
  const waiting = (g: Pen, colour: string, x: number, y: number, s: number, faces: number, wag: number) => at(g, x, y, 0, s, () => {
    g.scale(faces, 1);
    fill(g, colour, `M36 0C30 -12 8 -16 -16 -6L-26 ${-2 + wag * 0.4}L-40 ${-13 + wag}Q-36 ${wag} -40 ${11 + wag}L-26 ${3 + wag * 0.4}C-8 12 26 14 36 0ZM2 -12Q4 -22 -6 -26Q-8 -18 -12 -10ZM10 8Q6 18 -4 20Q0 12 0 6Z`);
  });

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-116, 28], [24, 22], [146, 32]]);
          fill(g, pale, "M-345 0V-10C-240 -20 -140 -14 -60 -8S180 -10 276 -6V0Z");
        });
        bed(g, 17);
        pebbles(g, -30, 0.6, 50, 12);
        starfish(g, 216, -1.8, 3.4, ink.violet, 0.2);
        // What the instruments lie on.
        outlined(g, wash([176, 190, 198], 0.7, 0.5), "M20 .6V-19H24V.6ZM9 -22.6H35V-19H9Z", 0.8);
        line(g, rim, 0.9, "M13 -23V-31M18 -23L19.6 -29.6M12 -31h2.4");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The last of them has just remembered something. It is back when the minute is over.
          const goes = smooth((t - 14) / 20) - smooth((t - 44) / 14);
          const turns = Math.cos(Math.PI * smooth((t - 12.6) / 1.6)) + 2 * smooth((t - 41) / 1.6);
          waiting(g, pale, -166 - 190 * goes, -47 + 2 * often(3, 2), 0.72, Math.abs(turns) < 0.2 ? 0.2 : Math.max(-1, Math.min(1, turns)), 3 * often(12, 1));
          waiting(g, pale, -108, -40 + 2 * often(3, 1), 0.86, 1, 2.4 * often(8, 2));
          waiting(g, near, -44, -45 + 2 * often(3), 1, 1, 2.4 * often(9));
        });
        // The mouth closes round the straw for as long as it drinks. Then one can begin again.
        const drinks = smooth((s - DRINKS) / 0.8) * (1 - smooth((s - DRINKS - 3) / 0.9));
        const swallows = momentOf(s, [6.2], 0.5, 0.3);
        const gape = 1 - 0.9 * drinks - 0.2 * swallows + 0.02 * often(12);
        const rinsed = smooth((s - DRINKS - 1.4) / 0.6);
        const whites = TEETH.map((i) => (i < DONE ? 1 : smooth((s - SHINES[i - DONE]) / 0.4) * (1 - rinsed)));
        const [sx] = STANDS(s);
        const step = sx * 0.9;
        // It scrubs until the tooth is white, and then takes the brush to the next one.
        const scrubs = SHINES.reduce((sum, when, i) => sum + smooth((s - (i ? SHINES[i - 1] + 1.3 : 0)) / 0.3) * (1 - smooth((s - when - 0.1) / 0.3)), 0);
        const wag = 2.4 * often(9);
        shark(g, { gape, up: 1 - 0.5 * momentOf(s, [6, 16.6], 1.4, 0.3), open: blinks(t, 2.4) * blinks(t, 15) * (1 - 0.6 * drinks), wag, breath: 0.7 * often(10), whites });

        const which = DONE + (s < DRINKS + 2 ? smooth((s - SHINES[0] - 0.4) / 0.9) + smooth((s - SHINES[1] - 0.4) / 0.9) : 0);
        const tx = 57 + which * 6.2;
        // While the mouth is shut it waits outside, on the table.
        const [ax, ay] = [sx, lower(sx, 1) - 1.4];
        const outX = smooth((s - 12.6) / 0.9) * (1 - smooth((s - 17.7) / 0.9));
        const [px, py] = [ax + (20 - ax) * outX, ay + (-23 - ay) * outX - 14 * Math.sin(outX * Math.PI)];
        const rubs = scrubs * Math.sin(s * 15);
        const brush: Place = outX > 0 ? [px + 10 * (1 - outX) + 6 * outX, py - 30 + 4 * outX] : [tx - 2 + 1.6 * rubs, upper(tx, gape) + 6 + 1.4 * rubs];
        const steady = smooth(1 - outX * 2);
        const near6: Place = [px + (brush[0] - px) * steady + (6 * (1 - steady)), py + (brush[1] - py) * steady - 30 * (1 - steady)];
        if (burns) shine(g, px + 8, py - 28, 46);
        at(g, px, py, 0, SMALL, () => shrimp(g, 0, 0, [(near6[0] - px) / SMALL, (near6[1] - py) / SMALL], { open: blinks(t, 9.6), waits: outX, step }));
        if (outX < 0.02 && scrubs > 0.02) for (let i = 0; i < 3; i++) {
          const up = ((t / 60) * 60 + i / 3) % 1;
          bubble(g, tx - 2 + (i - 1) * 3.4 * up, upper(tx, gape) + 7 + 6 * up, 1 + 0.5 * up, scrubs * Math.sin(up * Math.PI));
        }
        // A small glint: done.
        SHINES.forEach((when, i) => {
          const glint = momentOf(s, [when + 0.3], 0.3, 0.25);
          if (glint < 0.02) return;
          const x = 57 + (DONE + i) * 6.2;
          at(g, x, upper(x, gape) + 4, 0, glint, () => fill(g, light ? "#f2b84a" : "#fff2cc", "M0 -7Q.8 -.8 7 0Q.8 .8 0 7Q-.8 .8 -7 0Q-.8 -.8 0 -7Z"));
        });
        // The mug, in a fin that has been waiting for this. It grows out of the side behind the gills, as broad as it is long.
        const [mx, my] = mix(MUG[0], MUG[1], drinks);
        const [gx, gy] = [mx + 12.6, my - 2];
        const fin = `M${147 + drinks} ${-37 + 2 * drinks}C${151 - 9 * drinks} ${-27 - 6 * drinks} ${gx + 14} ${gy - 8 + 1.4 * drinks} ${gx + 1} ${gy - 3.6}C${gx - 3} ${gy - 1.6} ${gx - 2} ${gy + 4} ${gx + 2} ${gy + 5}C${gx + 12} ${gy + 9} ${gx + 25} ${gy + 11.6} ${gx + 36} ${gy + 8.6}C${gx + 38.6} ${gy + 7.6} ${gx + 38} ${gy + 5.6} ${gx + 38} ${gy + 3}C${gx + 39 + 6 * drinks} ${gy - 5 + 4 * drinks} ${170 + 2 * drinks} -26 ${178 + 4 * drinks} -32`;
        const skin = g.createLinearGradient(162, -34, gx + 6, gy + 4);
        for (const [share, colour] of [[0.1, hide], [1, hideMid]] as const) skin.addColorStop(share, colour);
        fill(g, skin, `${fin}Z`);
        line(g, rim, 1, fin);
        line(g, hideDark, 1, `M${gx + 12} ${gy + 1.6}Q${gx + 24} ${gy - 1} 154 ${-23 - 3 * drinks}M${gx + 17} ${gy + 6}Q${gx + 30 - 4 * drinks} ${gy + 3 + drinks} ${161 - 10 * drinks} ${-20 - 3 * drinks}`);
        at(g, mx, my, 0, 1, () => {
          line(g, rim, 2.6, "M1.6 -7L-5 -17.4L-21 -18.6");
          line(g, white, 1.4, "M1.6 -7L-5 -17.4L-21 -18.6");
          for (const [colour, wide] of [[rim, 3.4], [wash(ink.water, 0.94, 0.86), 1.8]] as const) line(g, colour, wide, "M5 -6.6H8.4Q12.6 -6.6 12.6 -2T8.4 2.6H5");
          outlined(g, wash(ink.water, 0.8, 0.7), "M-5 -8H5.4V4H-5Z", 0.8);
          line(g, light ? "#6d4527" : "#8a6242", 1.6, "M-4 -7H4.4");
        });
        // Its tip lies round the handle.
        const tip = `M${gx + 6} ${gy - 3.6}C${gx + 1} ${gy - 3.8} ${gx - 4.4} ${gy - 3.4} ${gx - 4.4} ${gy}C${gx - 4.4} ${gy + 3.4} ${gx + 1} ${gy + 3.6} ${gx + 6} ${gy + 3.4}`;
        fill(g, hideMid, `${tip}Z`);
        line(g, rim, 0.9, tip);
        if (drinks > 0.6) for (let i = 0; i < 5; i++) {
          const up = ((t / 60) * 66 + i / 5) % 1;
          bubble(g, 44 - 5 * up + 3 * Math.sin(up * 7 + i), upper(50, gape) + 4 - 34 * up, 1.4 + 0.9 * up, drinks * Math.sin(up * Math.PI));
        }
      },
    },
  };
};
